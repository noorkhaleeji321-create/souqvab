import { dispatchCustomEvent } from '../utils/eventBus.js';
import { safeFetchJson } from '../utils/api.js';
import {
  getClientAuthHeaders,
  saveGuestTicketToken,
  SUPPORT_TICKETS_STORAGE_KEY
} from '../utils/auth.js';

export interface SupportTicketMessage {
  id: string;
  sender: 'user' | 'admin';
  senderName: string;
  text: string;
  timestamp: number;
  date: string;
}

export interface SupportTicket {
  id: string;
  senderName: string;
  senderEmail: string;
  senderRole: 'BUYER' | 'VENDOR' | 'VISITOR';
  subject: string;
  category: 'escrow' | 'verification' | 'order' | 'technical' | 'general' | 'dispute';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  createdAt: string;
  updatedAt: string;
  messages: SupportTicketMessage[];
  adminNotes?: string;
}

const STORAGE_KEY = SUPPORT_TICKETS_STORAGE_KEY;

// Automatically purge legacy test tickets on client startup
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('aiwebcrafter_support_tickets_v5');
    localStorage.removeItem('aiwebcrafter_support_tickets_v4');
    localStorage.removeItem('aiwebcrafter_support_tickets_v3');
    localStorage.removeItem('aiwebcrafter_support_tickets_v2');
    localStorage.removeItem('aiwebcrafter_support_tickets_v1');
    localStorage.removeItem('aiwebcrafter_support_tickets');
  } catch (e) {}
}

export const dedupeTicketMessages = (messages: SupportTicketMessage[] = []): SupportTicketMessage[] => {
  const seenIds = new Set<string>();
  const clean: SupportTicketMessage[] = [];
  for (const m of messages) {
    if (!m || typeof m.text !== 'string') continue;
    const id = String(m.id || '').trim();
    if (id && seenIds.has(id)) continue;
    const trimmed = m.text.trim();
    const isNearDup = clean.some(
      (existing) =>
        existing.sender === m.sender &&
        existing.text.trim() === trimmed &&
        Math.abs((existing.timestamp || 0) - (m.timestamp || 0)) < 5000
    );
    if (isNearDup) continue;
    if (id) seenIds.add(id);
    clean.push({ ...m, text: trimmed });
  }
  return clean.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
};

const normalizeTicket = (ticket: SupportTicket): SupportTicket => ({
  ...ticket,
  senderEmail: (ticket.senderEmail || '').trim().toLowerCase(),
  messages: dedupeTicketMessages(Array.isArray(ticket.messages) ? ticket.messages : [])
});

export const clearLocalSupportTickets = (): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    dispatchCustomEvent('support-tickets-updated');
  } catch {}
};

export const getStoredSupportTickets = (): SupportTicket[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: SupportTicket[] = [];
    for (const item of parsed) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      result.push(normalizeTicket(item));
    }
    return result;
  } catch (e) {
    console.error('Error reading support tickets', e);
    return [];
  }
};

export const saveSupportTickets = (tickets: SupportTicket[]): void => {
  if (typeof window === 'undefined') return;
  try {
    const seen = new Set<string>();
    const deduped = tickets
      .filter((t) => {
        if (!t || !t.id || seen.has(t.id)) return false;
        seen.add(t.id);
        return true;
      })
      .map(normalizeTicket);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(deduped));
    dispatchCustomEvent('support-tickets-updated');
  } catch (e) {
    console.error('Error saving support tickets', e);
  }
};

const mergeTicketIntoLocal = (serverTicket: SupportTicket) => {
  const local = getStoredSupportTickets();
  const normalized = normalizeTicket(serverTicket);
  const idx = local.findIndex((l) => l.id === normalized.id);
  if (idx === -1) {
    local.unshift(normalized);
  } else {
    local[idx] = {
      ...local[idx],
      ...normalized,
      messages: dedupeTicketMessages([...(local[idx].messages || []), ...(normalized.messages || [])])
    };
  }
  saveSupportTickets(local);
};

// Fetch latest support tickets from server with verified auth headers & deduplication
export const fetchServerSupportTickets = async (email?: string, isAdmin = false): Promise<SupportTicket[]> => {
  try {
    const params = new URLSearchParams();
    if (isAdmin) params.append('isAdmin', 'true');
    const queryStr = params.toString();
    const headers = await getClientAuthHeaders();

    const res = await safeFetchJson(`/api/support/tickets${queryStr ? `?${queryStr}` : ''}`, {
      headers
    });

    if (res.ok && res.data?.success && Array.isArray(res.data?.tickets)) {
      const serverTickets: SupportTicket[] = res.data.tickets.map(normalizeTicket);
      const now = Date.now();
      const local = getStoredSupportTickets();

      if (isAdmin) {
        // Keep only brand-new optimistic unsynced tickets created in last 8 seconds + authoritative server list
        const recentUnsynced = local.filter(
          (l) =>
            !serverTickets.some((s) => s.id === l.id) &&
            now - new Date(l.createdAt || 0).getTime() < 8000
        );
        const merged = [...recentUnsynced, ...serverTickets].map((t) => {
          const localMatch = local.find((l) => l.id === t.id);
          return localMatch
            ? {
                ...t,
                messages: dedupeTicketMessages([...(localMatch.messages || []), ...(t.messages || [])])
              }
            : t;
        });
        saveSupportTickets(merged);
        return merged;
      }

      const normalizedEmail = (email || '').trim().toLowerCase();
      if (serverTickets.length > 0) {
        const serverMap = new Map(serverTickets.map((st) => [st.id, st]));
        // Remove stale tickets belonging to this email that were cleared/deleted on server,
        // while keeping very recent optimistic sends (<8s)
        const keptLocal = local.filter((l) => {
          if (serverMap.has(l.id)) return true;
          const isRecent = now - new Date(l.createdAt || 0).getTime() < 8000;
          if (isRecent) return true;
          if (normalizedEmail && (l.senderEmail || '').toLowerCase() === normalizedEmail) {
            return false;
          }
          return false;
        });

        const updatedList: SupportTicket[] = [...serverTickets];
        keptLocal.forEach((kl) => {
          if (!serverMap.has(kl.id)) {
            updatedList.unshift(kl);
          } else {
            const idx = updatedList.findIndex((u) => u.id === kl.id);
            if (idx >= 0) {
              updatedList[idx] = {
                ...updatedList[idx],
                messages: dedupeTicketMessages([...(kl.messages || []), ...(updatedList[idx].messages || [])])
              };
            }
          }
        });

        saveSupportTickets(updatedList);
        return updatedList;
      } else if (normalizedEmail) {
        const cleaned = local.filter(
          (t) =>
            (t.senderEmail || '').toLowerCase() !== normalizedEmail ||
            now - new Date(t.createdAt || 0).getTime() < 8000
        );
        if (cleaned.length !== local.length) {
          saveSupportTickets(cleaned);
        }
        return cleaned;
      }
    }
  } catch (err) {
    console.warn('Error fetching server support tickets:', err);
  }
  return getStoredSupportTickets();
};

// Create a new support ticket (User to Admin) with unified client/server IDs
export const createSupportTicket = async (ticketData: {
  senderName: string;
  senderEmail: string;
  senderRole?: 'BUYER' | 'VENDOR' | 'VISITOR';
  subject: string;
  category?: 'escrow' | 'verification' | 'order' | 'technical' | 'general' | 'dispute';
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  message: string;
}): Promise<SupportTicket> => {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const dateStr = new Date(now).toLocaleString();
  const randSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  const ticketId = `TICK-${now.toString().slice(-4)}${randSuffix.slice(0, 2)}`;
  const initialMsgId = `msg-${now}-${Math.random().toString(36).substring(2, 6)}`;

  const cleanSubject = ticketData.subject.trim();
  const cleanMessage = ticketData.message.trim();
  const cleanEmail = ticketData.senderEmail.trim().toLowerCase();

  // Guard against double-submission in local cache
  const existingLocal = getStoredSupportTickets().find(
    (t) =>
      (t.senderEmail || '').toLowerCase() === cleanEmail &&
      (t.subject || '').trim().toLowerCase() === cleanSubject.toLowerCase() &&
      t.messages?.[0]?.text.trim() === cleanMessage &&
      Math.abs(now - new Date(t.createdAt || 0).getTime()) < 10_000
  );
  if (existingLocal) {
    return existingLocal;
  }

  const newTicket: SupportTicket = {
    id: ticketId,
    senderName: ticketData.senderName.trim(),
    senderEmail: cleanEmail,
    senderRole: ticketData.senderRole || 'BUYER',
    subject: cleanSubject,
    category: ticketData.category || 'general',
    priority: ticketData.priority || 'medium',
    status: 'OPEN',
    createdAt: nowIso,
    updatedAt: nowIso,
    messages: [
      {
        id: initialMsgId,
        sender: 'user',
        senderName: ticketData.senderName.trim(),
        text: cleanMessage,
        timestamp: now,
        date: dateStr
      }
    ]
  };

  // Save locally immediately
  const local = getStoredSupportTickets();
  local.unshift(newTicket);
  saveSupportTickets(local);

  // Sync to server backend with unified IDs and auth headers
  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await safeFetchJson('/api/support/tickets', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...ticketData,
        id: ticketId,
        clientMessageId: initialMsgId
      })
    });
    if (res.ok && res.data?.ticket) {
      if (res.data.ticketToken) {
        saveGuestTicketToken(res.data.ticket.id, res.data.ticketToken);
      }
      mergeTicketIntoLocal(res.data.ticket);
      return normalizeTicket(res.data.ticket);
    }
  } catch (e) {
    console.warn('Backend ticket sync error:', e);
  }

  return newTicket;
};

// Reply to an existing support ticket with unified messageId & deduplication
export const replyToSupportTicket = async (
  ticketId: string,
  sender: 'user' | 'admin',
  senderName: string,
  text: string
): Promise<SupportTicket | null> => {
  const cleanText = text.trim();
  if (!cleanText) return null;

  const local = getStoredSupportTickets();
  const index = local.findIndex((t) => t.id === ticketId);
  if (index === -1) return null;

  const now = Date.now();
  const duplicateMsg = (local[index].messages || []).find(
    (m) => m.sender === sender && m.text.trim() === cleanText && Math.abs(now - (m.timestamp || 0)) < 5000
  );
  if (duplicateMsg) {
    return local[index];
  }

  const msgId = `msg-${now}-${Math.random().toString(36).substring(2, 6)}`;
  const newMsg: SupportTicketMessage = {
    id: msgId,
    sender,
    senderName,
    text: cleanText,
    timestamp: now,
    date: new Date(now).toLocaleString()
  };

  local[index].messages = dedupeTicketMessages([...(local[index].messages || []), newMsg]);
  local[index].updatedAt = new Date(now).toISOString();
  if (sender === 'admin' && local[index].status === 'OPEN') {
    local[index].status = 'IN_PROGRESS';
  }

  saveSupportTickets(local);

  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await safeFetchJson('/api/support/reply', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ticketId,
        messageId: msgId,
        sender,
        senderName,
        text: cleanText
      })
    });
    if (res.ok && res.data?.ticket) {
      mergeTicketIntoLocal(res.data.ticket);
      return normalizeTicket(res.data.ticket);
    }
  } catch (e) {
    console.warn('Backend ticket reply sync error:', e);
  }

  return local[index];
};

// Update ticket status (Admin action)
export const updateTicketStatus = async (
  ticketId: string,
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED',
  adminNotes?: string
): Promise<SupportTicket | null> => {
  const local = getStoredSupportTickets();
  const index = local.findIndex((t) => t.id === ticketId);
  if (index === -1) return null;

  local[index].status = status;
  if (adminNotes !== undefined) {
    local[index].adminNotes = adminNotes;
  }
  local[index].updatedAt = new Date().toISOString();

  saveSupportTickets(local);

  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await safeFetchJson('/api/support/status', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ticketId,
        status,
        adminNotes
      })
    });
    if (res.ok && res.data?.ticket) {
      mergeTicketIntoLocal(res.data.ticket);
      return normalizeTicket(res.data.ticket);
    }
  } catch (e) {
    console.warn('Backend ticket status sync error:', e);
  }

  return local[index];
};

// Helper to filter tickets strictly for a specific user email
export const getUserSupportTickets = (email: string): SupportTicket[] => {
  if (!email || !email.trim()) return [];
  const lower = email.toLowerCase().trim();
  const all = getStoredSupportTickets();
  return all.filter((t) => (t.senderEmail || '').toLowerCase() === lower);
};

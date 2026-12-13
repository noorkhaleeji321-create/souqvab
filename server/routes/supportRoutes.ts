import { Router, Request, Response } from 'express';
import { SupportTicketRecord, SupportTicketMessage } from '../store.js';
import {
  serverSupabase,
  checkSupabaseAvailability,
  isSupabaseNetworkError,
  issueGuestTicketToken,
  verifyGuestTicketToken
} from '../config.js';
import { resolveAuthenticatedCaller } from '../middleware/authMiddleware.js';

const router = Router();

const serverSupportTicketsStore: SupportTicketRecord[] = [];
let cachedSupportTickets: { tickets: SupportTicketRecord[]; timestamp: number } | null = null;
const SUPPORT_CACHE_TTL_MS = 15_000;

const dedupeTicketMessages = (messages: SupportTicketMessage[] = []): SupportTicketMessage[] => {
  const seenIds = new Set<string>();
  const result: SupportTicketMessage[] = [];
  for (const msg of messages) {
    if (!msg || typeof msg.text !== 'string') continue;
    const msgId = String(msg.id || '').trim();
    if (msgId && seenIds.has(msgId)) continue;
    const cleanText = msg.text.trim();
    const isNearDuplicate = result.some(
      (existing) =>
        existing.sender === msg.sender &&
        existing.text.trim() === cleanText &&
        Math.abs((existing.timestamp || 0) - (msg.timestamp || 0)) < 5000
    );
    if (isNearDuplicate) continue;
    if (msgId) seenIds.add(msgId);
    result.push({ ...msg, text: cleanText });
  }
  return result.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
};

const normalizeTicket = (ticket: SupportTicketRecord): SupportTicketRecord => ({
  ...ticket,
  senderEmail: (ticket.senderEmail || '').trim().toLowerCase(),
  messages: dedupeTicketMessages(Array.isArray(ticket.messages) ? ticket.messages : [])
});

const upsertLocalTicket = (ticket: SupportTicketRecord) => {
  cachedSupportTickets = null;
  const normalized = normalizeTicket(ticket);
  const idx = serverSupportTicketsStore.findIndex((t) => t.id === normalized.id);
  if (idx >= 0) {
    const mergedMessages = dedupeTicketMessages([
      ...(serverSupportTicketsStore[idx].messages || []),
      ...(normalized.messages || [])
    ]);
    serverSupportTicketsStore[idx] = {
      ...serverSupportTicketsStore[idx],
      ...normalized,
      messages: mergedMessages
    };
  } else {
    serverSupportTicketsStore.unshift(normalized);
  }
};

const extractGuestTicketsFromHeaders = (req: Request): Array<{ ticketId: string; senderEmail: string }> => {
  const rawHeader = req.headers['x-ticket-tokens'];
  if (!rawHeader) return [];
  const rawStr = Array.isArray(rawHeader) ? rawHeader[0] : String(rawHeader);
  let tokens: string[] = [];
  try {
    const parsed = JSON.parse(rawStr);
    if (Array.isArray(parsed)) {
      tokens = parsed.filter((t) => typeof t === 'string');
    }
  } catch {
    tokens = rawStr.split(',').map((s) => s.trim()).filter(Boolean);
  }
  const verified: Array<{ ticketId: string; senderEmail: string }> = [];
  for (const token of tokens.slice(0, 50)) {
    const payload = verifyGuestTicketToken(token);
    if (payload) verified.push(payload);
  }
  return verified;
};

// 1. GET /api/support/tickets - Fetch ONLY caller's own tickets (or all tickets ONLY for verified admin)
router.get('/api/support/tickets', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    const wantsAdminView = req.query.isAdmin === 'true';
    const guestTickets = extractGuestTicketsFromHeaders(req);
    const allowedGuestIds = new Set(guestTickets.map((g) => g.ticketId));

    if (wantsAdminView && !caller.isAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: Administrator verification required.'
      });
    }

    if (!caller.authenticated && allowedGuestIds.size === 0) {
      return res.json({
        success: true,
        count: 0,
        tickets: []
      });
    }

    const now = Date.now();
    let tickets: SupportTicketRecord[] = [...serverSupportTicketsStore];

    if (cachedSupportTickets && (now - cachedSupportTickets.timestamp < SUPPORT_CACHE_TTL_MS)) {
      tickets = cachedSupportTickets.tickets;
    } else {
      if (serverSupabase && await checkSupabaseAvailability()) {
        const { data, error } = await serverSupabase
          .from('support_tickets')
          .select('*')
          .order('updated_at', { ascending: false })
          .limit(150);

        if (error) {
          if (!isSupabaseNetworkError(error) && error.code !== 'PGRST205') {
            console.warn('[Supabase Fetch Support Notice]', error.message || error);
          }
        } else if (Array.isArray(data)) {
          const dbTickets: SupportTicketRecord[] = data.map((row: any) => normalizeTicket(row.data || row));
          dbTickets.forEach((t) => upsertLocalTicket(t));
          tickets = [...serverSupportTicketsStore];
        }
      }
      cachedSupportTickets = { tickets, timestamp: now };
    }

    let visibleTickets: SupportTicketRecord[] = [];
    if (caller.isAdmin && wantsAdminView) {
      visibleTickets = tickets;
    } else if (caller.authenticated) {
      const callerEmail = caller.email.toLowerCase().trim();
      visibleTickets = tickets.filter((t) => {
        const isOwner = (t.senderEmail || '').toLowerCase().trim() === callerEmail;
        const hasGuestReceipt = allowedGuestIds.has(t.id);
        return isOwner || hasGuestReceipt;
      });
    } else {
      visibleTickets = tickets.filter((t) => allowedGuestIds.has(t.id));
    }

    const cleanTickets = visibleTickets
      .map(normalizeTicket)
      .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());

    return res.json({
      success: true,
      count: cleanTickets.length,
      tickets: cleanTickets
    });
  } catch (err: any) {
    console.error('Error fetching support tickets:', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to fetch tickets' });
  }
});

// 2. POST /api/support/tickets - Create a new support ticket / inquiry (with idempotency)
router.post('/api/support/tickets', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    const {
      id: clientTicketId,
      clientMessageId,
      senderName,
      senderEmail,
      senderRole,
      subject,
      category,
      priority,
      message
    } = req.body;

    const cleanName = typeof senderName === 'string' ? senderName.trim() : '';
    const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
    const cleanMessage = typeof message === 'string' ? message.trim() : '';
    const requestedEmail = typeof senderEmail === 'string' ? senderEmail.trim().toLowerCase() : '';

    // Verified authenticated non-admins always bind ticket ownership to their verified account email
    const resolvedEmail = caller.authenticated && !caller.isAdmin ? caller.email : requestedEmail;

    if (!cleanName || !resolvedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail) || !cleanSubject || !cleanMessage) {
      return res.status(400).json({
        success: false,
        error: 'Valid senderName, senderEmail, subject, and message are required.'
      });
    }

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const dateStr = new Date(now).toLocaleString();

    const hasValidClientId = typeof clientTicketId === 'string' && /^TICK-[A-Z0-9_-]{3,32}$/i.test(clientTicketId.trim());
    const ticketId = hasValidClientId ? clientTicketId.trim() : `TICK-${Math.floor(10000 + Math.random() * 90000)}`;
    const msgId =
      typeof clientMessageId === 'string' && clientMessageId.trim().length > 0 && clientMessageId.trim().length <= 64
        ? clientMessageId.trim()
        : `msg-${now}-${Math.random().toString(36).substring(2, 6)}`;

    // Idempotency / double-submit check in memory and Supabase
    const duplicateTicket = serverSupportTicketsStore.find((t) => {
      if (t.id === ticketId) return true;
      const sameOwner = (t.senderEmail || '').toLowerCase() === resolvedEmail;
      const sameSubject = (t.subject || '').trim().toLowerCase() === cleanSubject.toLowerCase();
      const firstMsg = t.messages?.[0];
      const sameText = firstMsg && firstMsg.text.trim() === cleanMessage;
      const within15s = Math.abs(now - new Date(t.createdAt).getTime()) < 15_000;
      return sameOwner && sameSubject && sameText && within15s;
    });

    if (duplicateTicket) {
      return res.json({
        success: true,
        ticket: normalizeTicket(duplicateTicket),
        ticketToken: issueGuestTicketToken(duplicateTicket.id, duplicateTicket.senderEmail),
        deduplicated: true,
        message: 'Support ticket already submitted.'
      });
    }

    const canUseSupabase = Boolean(serverSupabase && await checkSupabaseAvailability());
    if (canUseSupabase && serverSupabase && hasValidClientId) {
      const { data: existingDb } = await serverSupabase
        .from('support_tickets')
        .select('*')
        .eq('id', ticketId)
        .maybeSingle();
      if (existingDb) {
        const existingTicket = normalizeTicket(existingDb.data || existingDb);
        upsertLocalTicket(existingTicket);
        return res.json({
          success: true,
          ticket: existingTicket,
          ticketToken: issueGuestTicketToken(existingTicket.id, existingTicket.senderEmail),
          deduplicated: true,
          message: 'Support ticket already submitted.'
        });
      }
    }

    const initialMessage: SupportTicketMessage = {
      id: msgId,
      sender: 'user',
      senderName: cleanName,
      text: cleanMessage,
      timestamp: now,
      date: dateStr
    };

    const allowedRoles = new Set(['BUYER', 'VENDOR', 'VISITOR']);
    const safeRole = allowedRoles.has(String(senderRole || '').toUpperCase())
      ? (String(senderRole).toUpperCase() as 'BUYER' | 'VENDOR' | 'VISITOR')
      : 'BUYER';

    const newTicket: SupportTicketRecord = {
      id: ticketId,
      senderName: cleanName,
      senderEmail: resolvedEmail,
      senderRole: safeRole,
      subject: cleanSubject,
      category: category || 'general',
      priority: priority || 'medium',
      status: 'OPEN',
      createdAt: nowIso,
      updatedAt: nowIso,
      messages: [initialMessage]
    };

    upsertLocalTicket(newTicket);

    if (canUseSupabase && serverSupabase) {
      const { error: sbErr } = await serverSupabase.from('support_tickets').upsert({
        id: newTicket.id,
        sender_name: newTicket.senderName,
        sender_email: newTicket.senderEmail,
        sender_role: newTicket.senderRole,
        subject: newTicket.subject,
        category: newTicket.category,
        priority: newTicket.priority,
        status: newTicket.status,
        created_at: newTicket.createdAt,
        updated_at: newTicket.updatedAt,
        data: newTicket
      });

      if (sbErr && !isSupabaseNetworkError(sbErr)) {
        console.warn('[Supabase Support Tickets Notice]', sbErr.message || sbErr);
      }
    }

    const ticketToken = issueGuestTicketToken(newTicket.id, newTicket.senderEmail);
    console.log(`[Support Ticket] Created new ticket #${ticketId} from ${cleanName} (${resolvedEmail})`);
    return res.json({
      success: true,
      ticket: newTicket,
      ticketToken,
      message: 'Support ticket successfully submitted.'
    });
  } catch (err: any) {
    console.error('Error creating support ticket:', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to create ticket' });
  }
});

// 3. POST /api/support/reply - Add a message to an existing ticket (Strictly Owner or Verified Admin)
router.post('/api/support/reply', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    const guestTickets = extractGuestTicketsFromHeaders(req);
    const { ticketId, messageId, sender, senderName, text } = req.body;

    if (!ticketId || typeof ticketId !== 'string' || !text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ success: false, error: 'ticketId and message text are required.' });
    }

    const cleanTicketId = ticketId.trim();
    let ticket: SupportTicketRecord | undefined = serverSupportTicketsStore.find((t) => t.id === cleanTicketId);

    const canUseSupabase = Boolean(serverSupabase && await checkSupabaseAvailability());
    if (!ticket && canUseSupabase && serverSupabase) {
      const { data, error } = await serverSupabase
        .from('support_tickets')
        .select('*')
        .eq('id', cleanTicketId)
        .maybeSingle();
      if (!error && data) {
        ticket = normalizeTicket(data.data || data);
      }
    }

    if (!ticket) {
      return res.status(404).json({ success: false, error: 'Support ticket not found.' });
    }

    // Strict ownership verification
    const ticketOwnerEmail = (ticket.senderEmail || '').toLowerCase().trim();
    const isVerifiedOwner = caller.authenticated && caller.email === ticketOwnerEmail;
    const hasValidGuestReceipt = guestTickets.some(
      (g) => g.ticketId === ticket!.id && g.senderEmail === ticketOwnerEmail
    );

    if (!caller.isAdmin && !isVerifiedOwner && !hasValidGuestReceipt) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: You can only reply to your own support tickets.'
      });
    }

    // Only verified admins can post messages with sender === 'admin'
    const resolvedSender: 'user' | 'admin' = caller.isAdmin && sender === 'admin' ? 'admin' : 'user';
    const cleanText = text.trim();
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const dateStr = new Date(now).toLocaleString();
    const resolvedMsgId =
      typeof messageId === 'string' && messageId.trim().length > 0 && messageId.trim().length <= 64
        ? messageId.trim()
        : `msg-${now}-${Math.random().toString(36).substring(2, 6)}`;

    if (!Array.isArray(ticket.messages)) ticket.messages = [];

    // Deduplicate by messageId or identical message within 5s
    const alreadyExists = ticket.messages.some(
      (m) =>
        (m.id && m.id === resolvedMsgId) ||
        (m.sender === resolvedSender &&
          (m.text || '').trim() === cleanText &&
          Math.abs(now - (m.timestamp || 0)) < 5000)
    );

    if (!alreadyExists) {
      const newMsg: SupportTicketMessage = {
        id: resolvedMsgId,
        sender: resolvedSender,
        senderName:
          resolvedSender === 'admin'
            ? (typeof senderName === 'string' && senderName.trim() ? senderName.trim() : 'Super Admin')
            : (typeof senderName === 'string' && senderName.trim() ? senderName.trim() : ticket.senderName),
        text: cleanText,
        timestamp: now,
        date: dateStr
      };

      ticket.messages.push(newMsg);
      ticket.messages = dedupeTicketMessages(ticket.messages);
      ticket.updatedAt = nowIso;

      if (resolvedSender === 'admin' && ticket.status === 'OPEN') {
        ticket.status = 'IN_PROGRESS';
      }

      upsertLocalTicket(ticket);

      if (canUseSupabase && serverSupabase) {
        const { error: saveErr } = await serverSupabase.from('support_tickets').upsert({
          id: ticket.id,
          sender_name: ticket.senderName,
          sender_email: ticket.senderEmail,
          sender_role: ticket.senderRole,
          subject: ticket.subject,
          category: ticket.category,
          priority: ticket.priority,
          status: ticket.status,
          created_at: ticket.createdAt,
          updated_at: ticket.updatedAt,
          data: ticket
        });

        if (saveErr && !isSupabaseNetworkError(saveErr)) {
          console.warn('[Supabase Support Reply Notice]', saveErr.message || saveErr);
        }
      }
      console.log(`[Support Ticket] Reply added to #${cleanTicketId} by ${resolvedSender}`);
    }

    return res.json({ success: true, ticket: normalizeTicket(ticket) });
  } catch (err: any) {
    console.error('Error replying to support ticket:', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to reply to ticket' });
  }
});

// 4. POST /api/support/status - Change ticket status or add admin internal notes (Admin ONLY)
router.post('/api/support/status', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.isAdmin) {
      return res.status(403).json({ success: false, error: 'Forbidden: Only administrators can update ticket status.' });
    }

    const { ticketId, status, adminNotes } = req.body;
    const validStatuses = new Set(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']);
    if (!ticketId || !status || !validStatuses.has(String(status))) {
      return res.status(400).json({ success: false, error: 'Valid ticketId and status are required.' });
    }

    let ticket: SupportTicketRecord | undefined = serverSupportTicketsStore.find((t) => t.id === ticketId);

    const canUseSupabase = Boolean(serverSupabase && await checkSupabaseAvailability());
    if (!ticket && canUseSupabase && serverSupabase) {
      const { data, error } = await serverSupabase
        .from('support_tickets')
        .select('*')
        .eq('id', ticketId)
        .maybeSingle();
      if (!error && data) {
        ticket = normalizeTicket(data.data || data);
      }
    }

    if (!ticket) {
      return res.status(404).json({ success: false, error: 'Support ticket not found.' });
    }

    ticket.status = status;
    if (adminNotes !== undefined) {
      ticket.adminNotes = adminNotes;
    }
    ticket.updatedAt = new Date().toISOString();

    upsertLocalTicket(ticket);

    if (canUseSupabase && serverSupabase) {
      const { error: saveErr } = await serverSupabase.from('support_tickets').upsert({
        id: ticket.id,
        sender_name: ticket.senderName,
        sender_email: ticket.senderEmail,
        sender_role: ticket.senderRole,
        subject: ticket.subject,
        category: ticket.category,
        priority: ticket.priority,
        status: ticket.status,
        created_at: ticket.createdAt,
        updated_at: ticket.updatedAt,
        data: ticket
      });

      if (saveErr && !isSupabaseNetworkError(saveErr)) {
        console.warn('[Supabase Support Status Notice]', saveErr.message || saveErr);
      }
    }

    console.log(`[Support Ticket] Status updated for #${ticketId} -> ${status}`);
    return res.json({ success: true, ticket: normalizeTicket(ticket) });
  } catch (err: any) {
    console.error('Error updating support status:', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to update ticket status' });
  }
});

// 5. POST /api/support/clear-all - DELETE ALL support tickets (Verified Admin ONLY)
router.post('/api/support/clear-all', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.isAdmin) {
      return res.status(403).json({ success: false, error: 'Unauthorized. Verified Admin only.' });
    }

    serverSupportTicketsStore.length = 0;
    cachedSupportTickets = null;

    if (serverSupabase && await checkSupabaseAvailability()) {
      const { error } = await serverSupabase.from('support_tickets').delete().not('id', 'is', null);
      if (error && !isSupabaseNetworkError(error)) {
        console.warn('[Supabase Clear All Support Notice]', error.message || error);
      }
    }

    console.log(`[Support Ticket] ALL tickets cleared by verified admin (${caller.email}).`);
    return res.json({
      success: true,
      message: 'All support tickets have been successfully cleared.'
    });
  } catch (err: any) {
    console.error('Error clearing support tickets:', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to clear tickets' });
  }
});

export default router;

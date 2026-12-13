import { dispatchCustomEvent } from '../utils/eventBus.js';
import { safeFetchJson } from '../utils/api.js';
import { getClientAuthHeaders, DIRECT_CHATS_STORAGE_KEY } from '../utils/auth.js';

export interface DirectChatMessage {
  id: string;
  sender: 'buyer' | 'seller' | 'admin';
  senderName?: string;
  text: string;
  time: string;
  timestamp: number;
}

export interface DirectChatSession {
  id: string;
  listingId?: string;
  projectName: string;
  sellerName: string;
  sellerEmail?: string;
  sellerAvatar: string;
  buyerEmail?: string;
  lastMessage: string;
  time: string;
  lastActivity: number;
  unread: boolean;
  messages: DirectChatMessage[];
}

const STORAGE_KEY = DIRECT_CHATS_STORAGE_KEY;

// Automatically purge legacy and stale direct chats on client startup
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('aiwebcrafter_direct_chats_v6');
    localStorage.removeItem('aiwebcrafter_direct_chats_v5');
    localStorage.removeItem('aiwebcrafter_direct_chats_v4');
    localStorage.removeItem('aiwebcrafter_direct_chats_v3');
    localStorage.removeItem('aiwebcrafter_direct_chats_v2');
    localStorage.removeItem('aiwebcrafter_direct_chats_v1');
    localStorage.removeItem('aiwebcrafter_direct_chats');
  } catch (e) {}
}

export const buildDirectChatId = (
  listingId?: string,
  buyerEmail?: string,
  sellerEmail?: string
): string => {
  const b = (buyerEmail || '').trim().toLowerCase();
  const s = (sellerEmail || '').trim().toLowerCase();
  const l = (listingId || 'general').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  if (b && s) {
    return `chat_${l}_${b.replace(/[^a-z0-9._-]/g, '_')}__${s.replace(/[^a-z0-9._-]/g, '_')}`;
  }
  return `chat-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
};

export const dedupeDirectMessages = (messages: DirectChatMessage[] = []): DirectChatMessage[] => {
  const seenIds = new Set<string>();
  const clean: DirectChatMessage[] = [];
  for (const msg of messages) {
    if (!msg || typeof msg.text !== 'string') continue;
    const trimmed = msg.text.trim();
    if (!trimmed) continue;
    const msgId = String(msg.id || '').trim();
    if (msgId && seenIds.has(msgId)) continue;
    const isNearDuplicate = clean.some(
      (existing) =>
        existing.sender === msg.sender &&
        existing.text.trim() === trimmed &&
        Math.abs((existing.timestamp || 0) - (msg.timestamp || 0)) < 5000
    );
    if (isNearDuplicate) continue;
    if (msgId) seenIds.add(msgId);
    clean.push({ ...msg, text: trimmed });
  }
  return clean.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
};

const normalizeChatSession = (chat: DirectChatSession): DirectChatSession => {
  const dedupedMsgs = dedupeDirectMessages(Array.isArray(chat.messages) ? chat.messages : []);
  const latest = dedupedMsgs[dedupedMsgs.length - 1];
  return {
    ...chat,
    buyerEmail: (chat.buyerEmail || '').trim().toLowerCase(),
    sellerEmail: (chat.sellerEmail || '').trim().toLowerCase(),
    messages: dedupedMsgs,
    lastMessage: latest ? latest.text : (chat.lastMessage || ''),
    time: latest ? latest.time : (chat.time || ''),
    lastActivity: latest ? latest.timestamp : (chat.lastActivity || 0)
  };
};

let isFetchingServerMessages = false;

export const fetchServerMessages = async (_filterEmail?: string, userRole?: string): Promise<DirectChatSession[]> => {
  if (isFetchingServerMessages) {
    return getStoredDirectChats();
  }
  isFetchingServerMessages = true;

  try {
    const params = new URLSearchParams();
    if (userRole === 'SUPER_ADMIN') params.append('userRole', 'SUPER_ADMIN');
    const queryStr = params.toString();

    const headers = await getClientAuthHeaders();
    const res = await safeFetchJson(`/api/messages${queryStr ? `?${queryStr}` : ''}`, {
      headers
    });

    if (res.ok && res.data?.success && Array.isArray(res.data?.chats)) {
      const serverChats: DirectChatSession[] = res.data.chats.map(normalizeChatSession);
      const local = getStoredDirectChats();
      const now = Date.now();
      const mergedMap = new Map<string, DirectChatSession>();

      // Preserve brand-new optimistic local messages/chats created within the last 8s
      for (const lc of local) {
        const recentLocal = now - (lc.lastActivity || 0) < 8000;
        const matchedServer = serverChats.find((sc) => sc.id === lc.id);
        if (matchedServer) {
          mergedMap.set(
            lc.id,
            normalizeChatSession({
              ...matchedServer,
              messages: [...(lc.messages || []), ...(matchedServer.messages || [])]
            })
          );
        } else if (recentLocal) {
          mergedMap.set(lc.id, lc);
        }
      }

      for (const sc of serverChats) {
        if (!mergedMap.has(sc.id)) {
          mergedMap.set(sc.id, sc);
        }
      }

      const nextChats = Array.from(mergedMap.values()).sort(
        (a, b) => (b.lastActivity || 0) - (a.lastActivity || 0)
      );
      saveDirectChats(nextChats);
      return nextChats;
    }
  } catch (err) {
    // Silently handle fetch error during background polling
  } finally {
    isFetchingServerMessages = false;
  }
  return getStoredDirectChats();
};

// Automatic background polling for messages (skipped for guests & paused when tab is hidden)
if (typeof window !== 'undefined') {
  const syncMessages = () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    const userJson = localStorage.getItem('aiwebcrafter_local_user');
    let email = '';
    let role = '';
    if (userJson) {
      try {
        const parsed = JSON.parse(userJson);
        email = parsed.email || '';
        role = parsed.role || '';
      } catch {}
    }
    if (!email || email === 'guest@aiwebcrafter.local') return;
    fetchServerMessages(email, role).catch(() => {});
  };

  setInterval(syncMessages, 45000);

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        syncMessages();
      }
    });
  }
}

/**
 * Pure synchronous selector returning stored direct chats filtered strictly for the given user.
 * Never leaks other users' chats when filterEmail is empty.
 */
export const getUserDirectChats = (filterEmail?: string, userRole?: string): DirectChatSession[] => {
  const allChats = getStoredDirectChats();

  if (userRole === 'SUPER_ADMIN') {
    return allChats;
  }
  const email = (filterEmail || '').trim().toLowerCase();
  if (!email) {
    return [];
  }
  return allChats.filter((c) => {
    const isBuyer = Boolean(c.buyerEmail && c.buyerEmail.toLowerCase() === email);
    const isSeller = Boolean(c.sellerEmail && c.sellerEmail.toLowerCase() === email);
    return isBuyer || isSeller;
  });
};

export const getStoredDirectChats = (): DirectChatSession[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seenIds = new Set<string>();
    const result: DirectChatSession[] = [];
    for (const chat of parsed) {
      if (!chat || !chat.id || seenIds.has(chat.id)) continue;
      seenIds.add(chat.id);
      result.push(normalizeChatSession(chat));
    }
    return result;
  } catch (e) {
    console.error('Error reading direct chats from storage:', e);
    return [];
  }
};

export const saveDirectChats = (chats: DirectChatSession[]): void => {
  if (typeof window === 'undefined') return;
  try {
    const seenIds = new Set<string>();
    const cleanChats = chats
      .filter((c) => {
        if (!c || !c.id || seenIds.has(c.id)) return false;
        seenIds.add(c.id);
        return true;
      })
      .map(normalizeChatSession);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanChats));
    dispatchCustomEvent('direct-chats-updated');
  } catch (e) {
    console.error('Error saving direct chats:', e);
  }
};

export const formatChatTime = (timestamp: number): string => {
  const date = new Date(timestamp);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();

  if (isToday) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

export interface CreateChatParams {
  listingId?: string;
  projectName: string;
  sellerName: string;
  sellerEmail?: string;
  sellerAvatar?: string;
  initialMessage?: string;
  buyerEmail?: string;
}

const syncDirectMessageToServer = async (payload: {
  chatId: string;
  messageId: string;
  timestamp: number;
  listingId?: string;
  projectName: string;
  sellerName: string;
  sellerEmail?: string;
  buyerEmail?: string;
  sender: 'buyer' | 'seller' | 'admin';
  senderName?: string;
  text: string;
  sellerAvatar?: string;
}) => {
  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await safeFetchJson('/api/messages/send', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    if (res.ok && res.data?.chat) {
      const serverChat = normalizeChatSession(res.data.chat);
      const latestChats = getStoredDirectChats();
      const idx = latestChats.findIndex((c) => c.id === serverChat.id || c.id === payload.chatId);
      if (idx >= 0) {
        latestChats[idx] = normalizeChatSession({
          ...latestChats[idx],
          ...serverChat,
          messages: [...(latestChats[idx].messages || []), ...(serverChat.messages || [])]
        });
      } else {
        latestChats.unshift(serverChat);
      }
      saveDirectChats(latestChats);
    }
  } catch (err) {
    console.warn('Server message sync warning:', err);
  }
};

export const createOrGetDirectChat = (params: CreateChatParams): DirectChatSession => {
  const chats = getStoredDirectChats();
  const now = Date.now();
  const timeStr = formatChatTime(now);

  const cleanProjectName = params.projectName || 'Listed Project';
  const cleanSellerName = params.sellerName || 'Verified Seller';
  const cleanBuyerEmail = (params.buyerEmail || '').trim().toLowerCase();
  const cleanSellerEmail = (params.sellerEmail || '').trim().toLowerCase();
  const rawAvatar = params.sellerAvatar || '';
  const avatar = (!rawAvatar || rawAvatar.includes('photo-1534528741775-53994a69daeb')) ? '' : rawAvatar;

  const canonicalId = buildDirectChatId(params.listingId, cleanBuyerEmail, cleanSellerEmail);

  // Check if a chat already exists for this specific buyer and listing/seller
  const existing = chats.find((c) => {
    if (canonicalId && c.id === canonicalId) return true;
    const isSameListing = (params.listingId && c.listingId === params.listingId) || c.projectName === cleanProjectName;
    const isSameBuyer = Boolean(cleanBuyerEmail && c.buyerEmail && c.buyerEmail.toLowerCase() === cleanBuyerEmail);
    const isSameSeller = Boolean(cleanSellerEmail && c.sellerEmail && c.sellerEmail.toLowerCase() === cleanSellerEmail);
    return isSameListing && isSameBuyer && isSameSeller;
  });

  if (existing) {
    if (cleanBuyerEmail) existing.buyerEmail = cleanBuyerEmail;
    if (cleanSellerEmail) existing.sellerEmail = cleanSellerEmail;

    if (params.initialMessage && params.initialMessage.trim()) {
      const cleanInitMsg = params.initialMessage.trim();
      const alreadySentRecently = existing.messages.some(
        (m) => m.sender === 'buyer' && m.text.trim() === cleanInitMsg && Math.abs(now - m.timestamp) < 5000
      );

      if (!alreadySentRecently) {
        const msgId = `msg-${now}-${Math.random().toString(36).substring(2, 6)}`;
        const newMsg: DirectChatMessage = {
          id: msgId,
          sender: 'buyer',
          senderName: cleanBuyerEmail || 'Buyer',
          text: cleanInitMsg,
          time: timeStr,
          timestamp: now
        };
        existing.messages = dedupeDirectMessages([...existing.messages, newMsg]);
        existing.lastMessage = cleanInitMsg;
        existing.time = timeStr;
        existing.lastActivity = now;
        existing.unread = false;
        saveDirectChats(chats);

        syncDirectMessageToServer({
          chatId: existing.id,
          messageId: msgId,
          timestamp: now,
          listingId: existing.listingId,
          projectName: existing.projectName,
          sellerName: existing.sellerName,
          sellerEmail: existing.sellerEmail,
          buyerEmail: existing.buyerEmail,
          sender: 'buyer',
          senderName: cleanBuyerEmail || 'Buyer',
          text: cleanInitMsg,
          sellerAvatar: existing.sellerAvatar
        });
      }
    }
    return existing;
  }

  // Create brand new deterministic chat
  const newChatId = canonicalId;
  const initialMessages: DirectChatMessage[] = [];
  let initialMsgId = '';

  if (params.initialMessage && params.initialMessage.trim()) {
    initialMsgId = `msg-${now}-${Math.random().toString(36).substring(2, 6)}`;
    initialMessages.push({
      id: initialMsgId,
      sender: 'buyer',
      senderName: cleanBuyerEmail || 'Buyer',
      text: params.initialMessage.trim(),
      time: timeStr,
      timestamp: now
    });
  }

  const newSession: DirectChatSession = {
    id: newChatId,
    listingId: params.listingId,
    projectName: cleanProjectName,
    sellerName: cleanSellerName,
    sellerEmail: cleanSellerEmail,
    sellerAvatar: avatar,
    buyerEmail: cleanBuyerEmail,
    lastMessage: params.initialMessage?.trim() || 'Chat initialized',
    time: timeStr,
    lastActivity: now,
    unread: false,
    messages: initialMessages
  };

  chats.unshift(newSession);
  saveDirectChats(chats);

  if (params.initialMessage && params.initialMessage.trim() && initialMsgId) {
    syncDirectMessageToServer({
      chatId: newChatId,
      messageId: initialMsgId,
      timestamp: now,
      listingId: params.listingId,
      projectName: cleanProjectName,
      sellerName: cleanSellerName,
      sellerEmail: cleanSellerEmail,
      buyerEmail: cleanBuyerEmail,
      sender: 'buyer',
      senderName: cleanBuyerEmail || 'Buyer',
      text: params.initialMessage.trim(),
      sellerAvatar: avatar
    });
  }

  return newSession;
};

export const addDirectChatMessage = (
  chatId: string,
  sender: 'buyer' | 'seller' | 'admin',
  text: string,
  senderName?: string
): DirectChatSession | null => {
  const cleanText = text.trim();
  if (!cleanText) return null;

  const chats = getStoredDirectChats();
  const chatIndex = chats.findIndex((c) => c.id === chatId);
  if (chatIndex === -1) return null;

  const now = Date.now();
  const timeStr = formatChatTime(now);
  const targetChat = chats[chatIndex];

  // Guard against identical message submitted within 5 seconds
  const duplicateRecent = targetChat.messages.find(
    (m) => m.sender === sender && m.text.trim() === cleanText && Math.abs(now - (m.timestamp || 0)) < 5000
  );
  if (duplicateRecent) {
    return targetChat;
  }

  const msgId = `msg-${now}-${Math.random().toString(36).substring(2, 6)}`;
  const newMsg: DirectChatMessage = {
    id: msgId,
    sender,
    senderName,
    text: cleanText,
    time: timeStr,
    timestamp: now
  };

  targetChat.messages = dedupeDirectMessages([...targetChat.messages, newMsg]);
  targetChat.lastMessage = cleanText;
  targetChat.time = timeStr;
  targetChat.lastActivity = now;

  // Move updated chat to top
  chats.splice(chatIndex, 1);
  chats.unshift(targetChat);

  saveDirectChats(chats);

  syncDirectMessageToServer({
    chatId: targetChat.id,
    messageId: msgId,
    timestamp: now,
    listingId: targetChat.listingId,
    projectName: targetChat.projectName,
    sellerName: targetChat.sellerName,
    sellerEmail: targetChat.sellerEmail,
    buyerEmail: targetChat.buyerEmail,
    sender,
    senderName,
    text: cleanText,
    sellerAvatar: targetChat.sellerAvatar
  });

  return targetChat;
};

export const deleteDirectChat = (chatId: string): void => {
  const chats = getStoredDirectChats();
  const filtered = chats.filter((c) => c.id !== chatId);
  saveDirectChats(filtered);
};

export const clearAllDirectChats = (): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    dispatchCustomEvent('direct-chats-updated');
  } catch {}
};

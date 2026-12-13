import { Router, Request, Response } from 'express';
import { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError } from '../config.js';
import { findSupabaseUserUUID } from './listingRoutes.js';
import { resolveAuthenticatedCaller } from '../middleware/authMiddleware.js';

const router = Router();

// In-memory store and cache for direct chats (acts as seamless offline fallback too)
const serverMessagesStore: any[] = [];

interface MessageCache {
  chats: any[];
  timestamp: number;
}
let cachedChats: MessageCache | null = null;
const MESSAGES_CACHE_TTL_MS = 15000;

const EMAIL_SAFE_REGEX = /^[^\s@(),'"\\]+@[^\s@(),'"\\]+\.[^\s@(),'"\\]+$/;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_.:@+-]{2,180}$/;

export function invalidateMessagesCache() {
  cachedChats = null;
}

const buildDeterministicChatId = (listingId?: string | null, buyerEmail?: string, sellerEmail?: string): string | null => {
  const b = (buyerEmail || '').trim().toLowerCase();
  const s = (sellerEmail || '').trim().toLowerCase();
  if (!b || !s) return null;
  const l = (listingId || 'general').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  return `chat_${l}_${b.replace(/[^a-z0-9._-]/g, '_')}__${s.replace(/[^a-z0-9._-]/g, '_')}`;
};

const dedupeMessagesList = (messages: any[] = []): any[] => {
  const seenIds = new Set<string>();
  const result: any[] = [];
  for (const m of messages) {
    if (!m || typeof m.text !== 'string') continue;
    const cleanText = m.text.trim();
    if (!cleanText) continue;
    const msgId = String(m.id || '').trim();
    if (msgId && seenIds.has(msgId)) continue;
    const isNearDuplicate = result.some(
      (existing) =>
        existing.sender === m.sender &&
        String(existing.text || '').trim() === cleanText &&
        Math.abs((Number(existing.timestamp) || 0) - (Number(m.timestamp) || 0)) < 5000
    );
    if (isNearDuplicate) continue;
    if (msgId) seenIds.add(msgId);
    result.push({ ...m, text: cleanText });
  }
  return result.sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0));
};

const upsertLocalChat = (session: any) => {
  const cleanSession = {
    ...session,
    buyerEmail: (session.buyerEmail || '').trim().toLowerCase(),
    sellerEmail: (session.sellerEmail || '').trim().toLowerCase(),
    messages: dedupeMessagesList(session.messages || [])
  };
  const lastMsg = cleanSession.messages[cleanSession.messages.length - 1];
  if (lastMsg) {
    cleanSession.lastMessage = lastMsg.text;
    cleanSession.time = lastMsg.time || cleanSession.time;
    cleanSession.lastActivity = lastMsg.timestamp || cleanSession.lastActivity;
  }
  const idx = serverMessagesStore.findIndex((c) => c.id === cleanSession.id);
  if (idx >= 0) {
    const merged = dedupeMessagesList([
      ...(serverMessagesStore[idx].messages || []),
      ...(cleanSession.messages || [])
    ]);
    const latest = merged[merged.length - 1];
    serverMessagesStore[idx] = {
      ...serverMessagesStore[idx],
      ...cleanSession,
      messages: merged,
      lastMessage: latest ? latest.text : cleanSession.lastMessage,
      time: latest ? latest.time : cleanSession.time,
      lastActivity: latest ? latest.timestamp : cleanSession.lastActivity
    };
  } else {
    serverMessagesStore.unshift(cleanSession);
  }
};

// Send/Save Direct Chat Message API (Strictly Authenticated & Participant-Scoped)
router.post('/api/messages/send', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to send messages.' });
    }

    const {
      chatId,
      messageId,
      timestamp: clientTimestamp,
      listingId,
      projectName,
      sellerName,
      sellerEmail,
      buyerEmail,
      sender,
      text,
      senderName,
      sellerAvatar
    } = req.body;

    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ success: false, error: 'Message text required' });
    }

    let cleanBuyerEmail = typeof buyerEmail === 'string' ? buyerEmail.trim().toLowerCase() : '';
    let cleanSellerEmail = typeof sellerEmail === 'string' ? sellerEmail.trim().toLowerCase() : '';

    const cleanRequestedChatId =
      typeof chatId === 'string' && SAFE_ID_REGEX.test(chatId.trim()) ? chatId.trim() : '';

    // Check local store for existing session to resolve missing participant emails
    const localExisting = serverMessagesStore.find((c) => {
      if (cleanRequestedChatId && c.id === cleanRequestedChatId) return true;
      if (listingId && cleanBuyerEmail && cleanSellerEmail) {
        return (
          String(c.listingId || '') === String(listingId) &&
          (c.buyerEmail || '').toLowerCase() === cleanBuyerEmail &&
          (c.sellerEmail || '').toLowerCase() === cleanSellerEmail
        );
      }
      return false;
    });

    if (!cleanBuyerEmail && localExisting?.buyerEmail) {
      cleanBuyerEmail = String(localExisting.buyerEmail).trim().toLowerCase();
    }
    if (!cleanSellerEmail && localExisting?.sellerEmail) {
      cleanSellerEmail = String(localExisting.sellerEmail).trim().toLowerCase();
    }

    if (!EMAIL_SAFE_REGEX.test(cleanBuyerEmail) || !EMAIL_SAFE_REGEX.test(cleanSellerEmail)) {
      return res.status(400).json({ success: false, error: 'Valid buyerEmail and sellerEmail are required.' });
    }

    // Strict ownership/participant check: caller must be the buyer, the seller, or a verified admin
    const isBuyerParticipant = caller.email === cleanBuyerEmail;
    const isSellerParticipant = caller.email === cleanSellerEmail;
    if (!caller.isAdmin && !isBuyerParticipant && !isSellerParticipant) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: You are not a participant in this conversation.'
      });
    }

    // Prevent sender role spoofing (allow SOUQVAB Order Bot / Escrow Guardian Bot system alerts initiated by buyer checkout)
    const isSystemOrderNotice =
      senderName === 'SOUQVAB Order Bot' || senderName === 'Escrow Guardian Bot';
    let resolvedSender: 'buyer' | 'seller' = sender === 'seller' ? 'seller' : 'buyer';
    if (!caller.isAdmin && !isSystemOrderNotice) {
      if (isBuyerParticipant && !isSellerParticipant) {
        resolvedSender = 'buyer';
      } else if (isSellerParticipant && !isBuyerParticipant) {
        resolvedSender = 'seller';
      }
    }

    const now = typeof clientTimestamp === 'number' && Number.isFinite(clientTimestamp)
      ? clientTimestamp
      : Date.now();
    const timeStr = new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const cleanText = text.trim();
    const resolvedMsgId =
      typeof messageId === 'string' && SAFE_ID_REGEX.test(messageId.trim())
        ? messageId.trim()
        : `msg-${now}-${Math.random().toString(36).substring(2, 6)}`;

    const deterministicChatId = buildDeterministicChatId(listingId, cleanBuyerEmail, cleanSellerEmail);
    const resolvedChatId =
      cleanRequestedChatId ||
      localExisting?.id ||
      deterministicChatId ||
      `chat-${now}-${Math.random().toString(36).substring(2, 6)}`;

    const newMsg = {
      id: resolvedMsgId,
      sender: resolvedSender,
      senderName:
        (typeof senderName === 'string' && senderName.trim()) ||
        (resolvedSender === 'seller' ? (sellerName || 'Seller') : 'Buyer'),
      text: cleanText,
      time: timeStr,
      timestamp: now
    };

    let session: any = null;
    let existingThreadMessages: any[] = [];
    const canUseSupabase = Boolean(serverSupabase && await checkSupabaseAvailability());

    if (canUseSupabase && serverSupabase) {
      const orClauses: string[] = [];
      if (SAFE_ID_REGEX.test(resolvedChatId)) {
        orClauses.push(`data->>chat_id.eq.${resolvedChatId}`);
      }
      if (deterministicChatId && SAFE_ID_REGEX.test(deterministicChatId) && deterministicChatId !== resolvedChatId) {
        orClauses.push(`data->>chat_id.eq.${deterministicChatId}`);
      }
      orClauses.push(`and(sender_email.eq.${cleanBuyerEmail},recipient_email.eq.${cleanSellerEmail})`);
      orClauses.push(`and(sender_email.eq.${cleanSellerEmail},recipient_email.eq.${cleanBuyerEmail})`);

      const { data: threadRows, error: threadErr } = await serverSupabase
        .from('messages')
        .select('*')
        .or(orClauses.join(','))
        .order('created_at', { ascending: true });

      if (!threadErr && threadRows && threadRows.length > 0) {
        // Filter precisely by listingId if multiple products exist between same pair, unless chat_id matched directly
        const matchingRows = threadRows.filter((r: any) => {
          const rowChatId = r.data?.chat_id;
          if (rowChatId && (rowChatId === resolvedChatId || (deterministicChatId && rowChatId === deterministicChatId))) {
            return true;
          }
          if (listingId && r.project_id && String(r.project_id) !== String(listingId)) {
            return false;
          }
          return true;
        });

        if (matchingRows.length > 0) {
          const firstRow = matchingRows[0];
          const threadData = firstRow.data || {};
          const canonicalId = threadData.chat_id || resolvedChatId;

          existingThreadMessages = matchingRows.map((r: any) => ({
            id: (r.data && r.data.client_msg_id) ? r.data.client_msg_id : r.id,
            sender: (r.data && r.data.sender) ? r.data.sender : (String(r.sender_email || '').toLowerCase() === cleanSellerEmail ? 'seller' : 'buyer'),
            senderName: (r.data && r.data.senderName) ? r.data.senderName : (String(r.sender_email || '').toLowerCase() === cleanSellerEmail ? (sellerName || 'Seller') : 'Buyer'),
            text: r.content,
            time: (r.data && r.data.time) ? r.data.time : new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            timestamp: (r.data && r.data.timestamp) ? r.data.timestamp : new Date(r.created_at).getTime()
          }));

          session = {
            id: canonicalId,
            listingId: listingId || firstRow.project_id || threadData.listing_id || null,
            projectName: projectName || threadData.project_name || 'Listed Product',
            sellerName: sellerName || threadData.seller_name || 'Verified Seller',
            sellerEmail: cleanSellerEmail,
            sellerAvatar: sellerAvatar || threadData.seller_avatar || '/souqvab-default-product.jpg',
            buyerEmail: cleanBuyerEmail,
            lastMessage: cleanText,
            time: timeStr,
            lastActivity: now,
            unread: false,
            messages: existingThreadMessages
          };
        }
      }
    }

    if (!session) {
      if (localExisting) {
        session = {
          ...localExisting,
          buyerEmail: cleanBuyerEmail,
          sellerEmail: cleanSellerEmail,
          lastMessage: cleanText,
          time: timeStr,
          lastActivity: now,
          messages: [...(localExisting.messages || [])]
        };
      } else {
        session = {
          id: resolvedChatId,
          listingId: listingId || null,
          projectName: projectName || 'Listed Product',
          sellerName: sellerName || 'Verified Seller',
          sellerEmail: cleanSellerEmail,
          sellerAvatar: sellerAvatar || '/souqvab-default-product.jpg',
          buyerEmail: cleanBuyerEmail,
          lastMessage: cleanText,
          time: timeStr,
          lastActivity: now,
          unread: false,
          messages: []
        };
      }
    }

    session.messages = dedupeMessagesList(session.messages || []);

    // Strict idempotency check by messageId or identical message within 5s
    const alreadyExists = session.messages.some(
      (m: any) =>
        m.id === resolvedMsgId ||
        (m.sender === resolvedSender &&
          String(m.text || '').trim() === cleanText &&
          Math.abs(now - (Number(m.timestamp) || 0)) < 5000)
    );

    if (!alreadyExists) {
      session.messages.push(newMsg);
      session.messages = dedupeMessagesList(session.messages);
      session.lastMessage = cleanText;
      session.time = timeStr;
      session.lastActivity = now;

      upsertLocalChat(session);

      const senderEmailVal = resolvedSender === 'seller' ? cleanSellerEmail : cleanBuyerEmail;
      const recipientEmailVal = resolvedSender === 'seller' ? cleanBuyerEmail : cleanSellerEmail;

      if (canUseSupabase && serverSupabase) {
        const senderUuid = await findSupabaseUserUUID(senderEmailVal);
        const recipientUuid = await findSupabaseUserUUID(recipientEmailVal);

        const messageRecord = {
          sender_id: senderUuid,
          receiver_id: recipientUuid,
          sender_email: senderEmailVal,
          recipient_email: recipientEmailVal,
          project_id: listingId || null,
          content: cleanText,
          read: false,
          data: {
            chat_id: session.id,
            client_msg_id: resolvedMsgId,
            listing_id: session.listingId,
            project_name: session.projectName,
            seller_name: session.sellerName,
            seller_avatar: session.sellerAvatar,
            buyer_email: cleanBuyerEmail,
            seller_email: cleanSellerEmail,
            sender: resolvedSender,
            senderName: newMsg.senderName,
            time: timeStr,
            timestamp: now
          }
        };

        const { error: msgErr } = await serverSupabase.from('messages').insert(messageRecord);

        if (msgErr && !isSupabaseNetworkError(msgErr)) {
          console.warn('[Supabase Messages Insert Notice]:', msgErr.message);
        }
      }

      invalidateMessagesCache();
      console.log(`[Server Messages] Message saved for chat ${session.id} (${senderEmailVal} ➔ ${recipientEmailVal})`);
    }

    return res.json({ success: true, chat: session, deduplicated: alreadyExists });
  } catch (err: any) {
    console.error('Error in /api/messages/send:', err);
    return res.status(500).json({ success: false, error: err.message || 'Server error sending message' });
  }
});

// Fetch Direct Messages API (Strictly Authenticated & Scoped to Verified Caller)
router.get('/api/messages', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    const wantsAdminView = req.query.userRole === 'SUPER_ADMIN';

    if (!caller.authenticated) {
      return res.status(401).json({
        success: false,
        chats: [],
        error: 'Authentication required to access direct messages.'
      });
    }

    if (wantsAdminView && !caller.isAdmin) {
      return res.status(403).json({
        success: false,
        chats: [],
        error: 'Forbidden: Administrator privileges required.'
      });
    }

    const now = Date.now();
    let allChats: any[] = [];

    if (cachedChats && (now - cachedChats.timestamp < MESSAGES_CACHE_TTL_MS)) {
      allChats = cachedChats.chats;
    } else {
      allChats = [...serverMessagesStore];

      const canUseSupabase = Boolean(serverSupabase && await checkSupabaseAvailability());
      if (canUseSupabase && serverSupabase) {
        const { data: rawMessageRows, error: msgError } = await serverSupabase
          .from('messages')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(250);

        const messageRows = Array.isArray(rawMessageRows) ? [...rawMessageRows].reverse() : null;

        if (msgError) {
          if (!isSupabaseNetworkError(msgError)) {
            console.warn('[Supabase Fetch Messages Notice]', msgError.message);
          }
          const { data: chatRows, error: dcErr } = await serverSupabase
            .from('direct_chats')
            .select('*')
            .order('updated_at', { ascending: false })
            .limit(50);
          if (!dcErr && chatRows && Array.isArray(chatRows)) {
            const dcList = chatRows.map((r: any) => r.data || r);
            dcList.forEach((c: any) => upsertLocalChat(c));
            allChats = [...serverMessagesStore];
          }
        } else if (messageRows && Array.isArray(messageRows)) {
          const chatMap = new Map<string, any>();

          for (const row of messageRows) {
            const threadData = row.data || {};
            const isSellerSender = threadData.sender === 'seller';
            const inferredSellerEmail = (threadData.seller_email || (isSellerSender ? row.sender_email : row.recipient_email) || '').trim().toLowerCase();
            const inferredBuyerEmail = (threadData.buyer_email || (isSellerSender ? row.recipient_email : row.sender_email) || '').trim().toLowerCase();
            const chatId =
              threadData.chat_id ||
              buildDeterministicChatId(row.project_id || threadData.listing_id, inferredBuyerEmail, inferredSellerEmail) ||
              `chat-${row.id}`;

            if (!chatMap.has(chatId)) {
              chatMap.set(chatId, {
                id: chatId,
                listingId: row.project_id || threadData.listing_id || null,
                projectName: threadData.project_name || 'Listed Product',
                sellerName: threadData.seller_name || 'Verified Seller',
                sellerEmail: inferredSellerEmail,
                sellerAvatar: threadData.seller_avatar || '/souqvab-default-product.jpg',
                buyerEmail: inferredBuyerEmail,
                lastMessage: row.content || '',
                time: threadData.time || new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                lastActivity: threadData.timestamp || new Date(row.created_at).getTime(),
                unread: false,
                messages: []
              });
            }

            const currentChat = chatMap.get(chatId);
            const msgTs = threadData.timestamp || new Date(row.created_at).getTime();
            const msgTime = threadData.time || new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const msgId = threadData.client_msg_id || row.id;

            currentChat.messages.push({
              id: msgId,
              sender: threadData.sender || (String(row.sender_email || '').toLowerCase() === currentChat.sellerEmail ? 'seller' : 'buyer'),
              senderName: threadData.senderName || (String(row.sender_email || '').toLowerCase() === currentChat.sellerEmail ? currentChat.sellerName : 'Buyer'),
              text: row.content,
              time: msgTime,
              timestamp: msgTs
            });
          }

          // Deduplicate messages and keep metadata fresh for each chat
          for (const chat of chatMap.values()) {
            chat.messages = dedupeMessagesList(chat.messages);
            const last = chat.messages[chat.messages.length - 1];
            if (last) {
              chat.lastMessage = last.text;
              chat.time = last.time;
              chat.lastActivity = last.timestamp;
            }
          }

          serverMessagesStore.forEach((localChat) => {
            if (!chatMap.has(localChat.id)) {
              chatMap.set(localChat.id, {
                ...localChat,
                messages: dedupeMessagesList(localChat.messages || [])
              });
            } else {
              const mergedChat = chatMap.get(localChat.id);
              mergedChat.messages = dedupeMessagesList([
                ...(mergedChat.messages || []),
                ...(localChat.messages || [])
              ]);
              const last = mergedChat.messages[mergedChat.messages.length - 1];
              if (last) {
                mergedChat.lastMessage = last.text;
                mergedChat.time = last.time;
                mergedChat.lastActivity = last.timestamp;
              }
            }
          });

          allChats = Array.from(chatMap.values()).sort((a, b) => (b.lastActivity || 0) - (a.lastActivity || 0));
        }
      }

      cachedChats = {
        chats: allChats,
        timestamp: now
      };
    }

    if (caller.isAdmin && wantsAdminView) {
      return res.json({ success: true, chats: allChats });
    }

    const callerEmail = caller.email.toLowerCase().trim();
    const filtered = allChats.filter((c: any) => {
      const isBuyer = Boolean(c.buyerEmail && String(c.buyerEmail).trim().toLowerCase() === callerEmail);
      const isSeller = Boolean(c.sellerEmail && String(c.sellerEmail).trim().toLowerCase() === callerEmail);
      return isBuyer || isSeller;
    });

    return res.json({ success: true, chats: filtered });
  } catch (err: any) {
    console.error('Error in /api/messages:', err);
    return res.status(500).json({ success: false, error: err.message || 'Server error fetching messages' });
  }
});

// Clear all Direct Messages API (Verified Admin ONLY)
router.post('/api/messages/clear', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.isAdmin) {
      return res.status(403).json({ success: false, error: 'Unauthorized. Verified Admin only.' });
    }

    invalidateMessagesCache();
    serverMessagesStore.length = 0;
    if (serverSupabase && await checkSupabaseAvailability()) {
      await serverSupabase.from('messages').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      try {
        await serverSupabase.from('direct_chats').delete().neq('id', '0');
      } catch {}
    }
    return res.json({ success: true, message: 'All messages cleared' });
  } catch (err: any) {
    console.error('Error in /api/messages/clear:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

export default router;

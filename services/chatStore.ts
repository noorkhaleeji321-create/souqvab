import { dispatchCustomEvent } from '../utils/eventBus.js';

export interface ChatMessageItem {
  role: 'user' | 'model' | 'admin';
  text: string;
  timestamp: number;
}

export interface ChatSession {
  sessionId: string;
  visitorName: string;
  visitorEmail?: string;
  messages: ChatMessageItem[];
  aiBotActive: boolean; // true = AI bot replies, false = Human admin takeover (AI paused)
  lastActivity: number;
}

const CHAT_STORAGE_KEY = 'souqvab_chat_sessions_v5';

// Automatically purge legacy chat sessions on client startup
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('aiwebcrafter_chat_sessions_v1');
    localStorage.removeItem('aiwebcrafter_admin_chat_sessions_v2');
    localStorage.removeItem('aiwebcrafter_admin_chat_sessions_v4');
  } catch (e) {}
}

export const getStoredChatSessions = (): ChatSession[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    return JSON.parse(raw);
  } catch (e) {
    console.error('Error reading chat sessions', e);
    return [];
  }
};

export const saveChatSessions = (sessions: ChatSession[]): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(sessions));
    dispatchCustomEvent('storage-chat-updated');
  } catch (e) {
    console.error('Error saving chat sessions', e);
  }
};

export const getOrCreateVisitorSession = (sessionId: string, visitorName = 'Visitor'): ChatSession => {
  const sessions = getStoredChatSessions();
  let session = sessions.find((s) => s.sessionId === sessionId);
  if (!session) {
    session = {
      sessionId,
      visitorName,
      messages: [
        {
          role: 'model',
          text: 'مرحباً بك في SOUQVAB! أنا مساعدك الذكي للتسوق والبيع. يمكنك سؤالي عن أي منتج جديد أو مستعمل، الشحن والتوصيل لمدينتك، الدفع عند الاستلام (COD)، أو كيفية فتح متجرك الخاص وعرض منتجاتك للبيع.',
          timestamp: Date.now()
        }
      ],
      aiBotActive: true,
      lastActivity: Date.now()
    };
    sessions.push(session);
    saveChatSessions(sessions);
  }
  return session;
};

export const addMessageToSession = (sessionId: string, role: 'user' | 'model' | 'admin', text: string): ChatSession[] => {
  const sessions = getStoredChatSessions();
  const index = sessions.findIndex((s) => s.sessionId === sessionId);
  if (index !== -1) {
    sessions[index].messages.push({ role, text, timestamp: Date.now() });
    sessions[index].lastActivity = Date.now();
  } else {
    sessions.push({
      sessionId,
      visitorName: 'Visitor #' + sessionId.slice(-4),
      messages: [{ role, text, timestamp: Date.now() }],
      aiBotActive: true,
      lastActivity: Date.now()
    });
  }
  saveChatSessions(sessions);
  return sessions;
};

export const setAiBotActiveStatus = (sessionId: string, aiBotActive: boolean): ChatSession[] => {
  const sessions = getStoredChatSessions();
  const index = sessions.findIndex((s) => s.sessionId === sessionId);
  if (index !== -1) {
    sessions[index].aiBotActive = aiBotActive;
    saveChatSessions(sessions);
  }
  return sessions;
};

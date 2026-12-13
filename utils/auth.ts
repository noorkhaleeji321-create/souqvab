import { supabase, isSupabaseConfigured } from '../services/supabaseClient.js';
import { dispatchCustomEvent } from './eventBus.js';

export const AUTH_TOKEN_KEY = 'aiwebcrafter_auth_token';
export const GUEST_TICKET_TOKENS_KEY = 'aiwebcrafter_guest_ticket_tokens';
export const SUPPORT_TICKETS_STORAGE_KEY = 'aiwebcrafter_support_tickets_v6';
export const DIRECT_CHATS_STORAGE_KEY = 'aiwebcrafter_direct_chats_v7';
export const SELLER_PROJECTS_KEY_PREFIX = 'aiwebcrafter_seller_projects_v7_';
export const LEGACY_SELLER_PROJECTS_KEY = 'aiwebcrafter_seller_projects_v6';
export const DELIVERY_ORDERS_STORAGE_KEY = 'aiwebcrafter_delivery_orders_v5';
export const LEGACY_VAULT_CREDS_KEY = 'aiwebcrafter_last_vault_creds';
export const CACHE_OWNER_KEY = 'aiwebcrafter_cache_owner_email';

export const getSellerProjectsStorageKey = (email?: string | null): string => {
  const normalized = (email || '').toLowerCase().trim();
  const safeEmail = normalized && normalized.includes('@') ? normalized : 'guest@aiwebcrafter.local';
  return `${SELLER_PROJECTS_KEY_PREFIX}${safeEmail}`;
};

export interface GuestTicketTokenEntry {
  ticketId: string;
  token: string;
}

export const getGuestTicketTokens = (): GuestTicketTokenEntry[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(GUEST_TICKET_TOKENS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((t) => t && t.ticketId && t.token) : [];
  } catch {
    return [];
  }
};

export const saveGuestTicketToken = (ticketId: string, token: string): void => {
  if (typeof window === 'undefined' || !ticketId || !token) return;
  try {
    const existing = getGuestTicketTokens().filter((t) => t.ticketId !== ticketId);
    existing.unshift({ ticketId, token });
    // Keep up to 50 recent guest ticket receipts
    localStorage.setItem(GUEST_TICKET_TOKENS_KEY, JSON.stringify(existing.slice(0, 50)));
  } catch {}
};

export const purgePrivateClientCaches = (): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(SUPPORT_TICKETS_STORAGE_KEY);
    localStorage.removeItem(DIRECT_CHATS_STORAGE_KEY);
    localStorage.removeItem(GUEST_TICKET_TOKENS_KEY);
    localStorage.removeItem(LEGACY_SELLER_PROJECTS_KEY);
    localStorage.removeItem(DELIVERY_ORDERS_STORAGE_KEY);
    localStorage.removeItem(LEGACY_VAULT_CREDS_KEY);
    localStorage.removeItem(CACHE_OWNER_KEY);

    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (
        k &&
        (k.startsWith(SELLER_PROJECTS_KEY_PREFIX) || k.startsWith('aiwebcrafter_seller_payout_settings_'))
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));

    dispatchCustomEvent('support-tickets-updated');
    dispatchCustomEvent('direct-chats-updated');
    dispatchCustomEvent('orders-updated');
    dispatchCustomEvent('projects_updated');
    dispatchCustomEvent('aiwebcrafter_projects_updated');
    dispatchCustomEvent('seller-projects-updated');
  } catch {}
};

/**
 * Ensures client-cached support tickets, direct chats, seller projects, payouts, and orders
 * belong ONLY to the active user email. Switching accounts clears shared/previous-account caches.
 */
export const ensureClientCacheIsolatedForUser = (activeEmail?: string | null): void => {
  if (typeof window === 'undefined') return;
  const normalized = (activeEmail || '').toLowerCase().trim();
  try {
    const previousOwner = (localStorage.getItem(CACHE_OWNER_KEY) || '').toLowerCase().trim();
    if (previousOwner && normalized && previousOwner !== normalized) {
      localStorage.removeItem(SUPPORT_TICKETS_STORAGE_KEY);
      localStorage.removeItem(DIRECT_CHATS_STORAGE_KEY);
      localStorage.removeItem(LEGACY_SELLER_PROJECTS_KEY);
      localStorage.removeItem(DELIVERY_ORDERS_STORAGE_KEY);
      localStorage.removeItem(LEGACY_VAULT_CREDS_KEY);
      localStorage.removeItem(`${SELLER_PROJECTS_KEY_PREFIX}${previousOwner}`);
      localStorage.removeItem(`aiwebcrafter_seller_payout_settings_${previousOwner}`);
      dispatchCustomEvent('support-tickets-updated');
      dispatchCustomEvent('direct-chats-updated');
      dispatchCustomEvent('orders-updated');
      dispatchCustomEvent('projects_updated');
      dispatchCustomEvent('aiwebcrafter_projects_updated');
      dispatchCustomEvent('seller-projects-updated');
    }
    if (normalized) {
      localStorage.setItem(CACHE_OWNER_KEY, normalized);
    }
  } catch {}
};

export const getClientAuthHeaders = async (
  extraHeaders?: Record<string, string>
): Promise<Record<string, string>> => {
  const headers: Record<string, string> = { ...(extraHeaders || {}) };

  if (typeof window === 'undefined') return headers;

  let bearerToken = '';

  if (isSupabaseConfigured()) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        bearerToken = session.access_token;
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }
    } catch {}
  }

  try {
    const localToken = localStorage.getItem(AUTH_TOKEN_KEY);
    if (localToken && localToken.trim()) {
      headers['x-user-token'] = localToken.trim();
      if (!bearerToken) {
        headers['Authorization'] = `Bearer ${localToken.trim()}`;
      }
    }

    const localUser = localStorage.getItem('aiwebcrafter_local_user');
    if (localUser) {
      try {
        const parsed = JSON.parse(localUser);
        if (parsed?.email && !headers['x-user-email']) {
          headers['x-user-email'] = parsed.email.toLowerCase().trim();
        }
      } catch {}
    }
    const adminToken = sessionStorage.getItem('aiwebcrafter_admin_token') || localStorage.getItem('aiwebcrafter_admin_token');
    if (adminToken && adminToken.includes('@') && !headers['x-user-email']) {
      headers['x-user-email'] = adminToken.toLowerCase().trim();
    }

    const explicitAdminSecret =
      sessionStorage.getItem('aiwebcrafter_admin_key') ||
      localStorage.getItem('aiwebcrafter_admin_key') ||
      '';
    if (explicitAdminSecret && explicitAdminSecret.trim() && !explicitAdminSecret.includes('@')) {
      headers['x-admin-key'] = explicitAdminSecret.trim();
    }

    const guestTokens = getGuestTicketTokens();
    if (guestTokens.length > 0) {
      headers['x-ticket-tokens'] = JSON.stringify(guestTokens.map((t) => t.token));
    }
  } catch {}

  return headers;
};

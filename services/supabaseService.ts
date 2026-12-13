import { supabase, isSupabaseConfigured, isBrowserSupabaseOffline } from './supabaseClient.js';
import { SellerProject, Listing } from '../types.js';
import { safeFetchJson } from '../utils/api.js';
import { dispatchCustomEvent } from '../utils/eventBus.js';
import { ensureClientCacheIsolatedForUser, purgePrivateClientCaches, getClientAuthHeaders, getSellerProjectsStorageKey } from '../utils/auth.js';
import { useState, useEffect } from 'react';

const isOfflineClientError = (err: any): boolean => {
  if (!err) return false;
  const text = `${err.message || ''} ${err.code || ''} ${err.details || ''}`.toLowerCase();
  return (
    text.includes('offline') ||
    text.includes('failed to fetch') ||
    text.includes('fetch failed') ||
    text.includes('enotfound') ||
    text.includes('database unreachable') ||
    text.includes('network')
  );
};

let inMemoryCommissionPct: number | null = null;

// 1. Commission Fee Management
export const getPlatformCommissionPercentage = async (): Promise<number> => {
  if (inMemoryCommissionPct !== null) {
    return inMemoryCommissionPct;
  }
  return await fetchPlatformCommissionPercentage();
};

export function useCommissionPercentage() {
  const [commissionPct, setCommissionPct] = useState<number | null>(inMemoryCommissionPct);

  useEffect(() => {
    let mounted = true;
    // Fetch latest from Supabase/Server on mount so all users worldwide see the true DB rate
    fetchPlatformCommissionPercentage().then((pct) => {
      if (mounted && typeof pct === 'number' && !isNaN(pct)) {
        setCommissionPct(pct);
      }
    });

    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && typeof customEvent.detail.commissionPercentage === 'number') {
        setCommissionPct(customEvent.detail.commissionPercentage);
      }
    };

    window.addEventListener('commission_rate_changed', handleUpdate);
    window.addEventListener('aiwebcrafter_commission_updated', handleUpdate);

    return () => {
      mounted = false;
      window.removeEventListener('commission_rate_changed', handleUpdate);
      window.removeEventListener('aiwebcrafter_commission_updated', handleUpdate);
    };
  }, []);

  return commissionPct ?? 7.0; // Fallback during initial load
}

export const fetchPlatformCommissionPercentage = async (): Promise<number> => {
  try {
    // 1. Try API endpoint first
    const res = await safeFetchJson<{ success: boolean; commissionPercentage: number }>('/api/platform/settings');
    if (res?.data?.success && typeof res.data.commissionPercentage === 'number' && !isNaN(res.data.commissionPercentage)) {
      return res.data.commissionPercentage;
    }

    // 2. Fetch from Supabase if configured
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('system_settings')
        .select('value')
        .eq('key', 'platform_commission')
        .maybeSingle();

      if (!error && data && data.value) {
        const parsed = parseFloat(data.value);
        if (!isNaN(parsed)) return parsed;
      }
    }
  } catch (e) {
    // Silent catch
  }
  return inMemoryCommissionPct ?? 7.0;
};

export const setPlatformCommissionPercentage = async (pct: number): Promise<boolean> => {
  inMemoryCommissionPct = pct;
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('commission_rate_changed', { detail: { commissionPercentage: pct } }));
    }
  } catch {}

  // Persist to Server API & Supabase
  try {
    const savedToken = (typeof window !== 'undefined') ? (
      localStorage.getItem('aiwebcrafter_admin_key') || 
      localStorage.getItem('aiwebcrafter_admin_passcode') || ''
    ) : '';

    const adminToken = savedToken || 'aiwebcraft6@gmail.com';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-admin-key': adminToken,
      'authorization': `Bearer ${adminToken}`
    };

    const response = await fetch('/api/platform/settings', {
      method: 'POST',
      headers,
      body: JSON.stringify({ commissionPercentage: pct })
    });

    if (response.ok) {
      const data = await response.json();
      if (data && typeof data.commissionPercentage === 'number') {
        inMemoryCommissionPct = data.commissionPercentage;
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('commission_rate_changed', { detail: { commissionPercentage: data.commissionPercentage } }));
        }
        return true;
      }
    }
  } catch (err) {
    console.error('Failed to sync commission with server:', err);
  }

  // Direct Supabase fallback write
  try {
    await supabase.from('system_settings').upsert([
      { key: 'platform_commission', value: String(pct), updated_at: new Date().toISOString() }
    ], { onConflict: 'key' });
  } catch {}

  return true;
};

// Helper to broadcast commission update to all listeners
const broadcastCommissionUpdate = (pct: number) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('commission_rate_changed', { detail: { commissionPercentage: pct } }));
    window.dispatchEvent(new CustomEvent('aiwebcrafter_commission_updated', { detail: { commissionPercentage: pct } }));
  }
};

// 2. Supabase Auth Helpers & Role Verification
export const checkIfUserIsAdmin = (user: any, profile?: any): boolean => {
  if (!user) {
    const localUserStr = localStorage.getItem('aiwebcrafter_local_user');
    if (localUserStr) {
      try {
        user = JSON.parse(localUserStr);
      } catch {}
    }
  }
  if (!user) return false;

  const email = (user.email || profile?.email || '').toLowerCase().trim();
  if (email === 'aiwebcraft6@gmail.com' || email === 'tarikcherak964@gmail.com' || email === 'admin@aiwebcrafter.com') return true;

  const appRole = (user.app_metadata?.role || user.raw_app_meta_data?.role || '').toLowerCase();
  if (appRole === 'admin' || appRole === 'super_admin') return true;

  const metaRole = (user.user_metadata?.role || user.raw_user_meta_data?.role || '').toLowerCase();
  if (metaRole === 'admin' || metaRole === 'super_admin') return true;

  const directRole = (user.role || '').toLowerCase();
  if (directRole === 'admin' || directRole === 'super_admin') return true;

  const profileRole = (profile?.role || '').toLowerCase();
  if (profileRole === 'admin' || profileRole === 'super_admin') return true;

  if (email) {
    const cachedProfileStr = localStorage.getItem(`aiwebcrafter_profile_${email}`);
    if (cachedProfileStr) {
      try {
        const cp = JSON.parse(cachedProfileStr);
        const cRole = (cp.role || '').toLowerCase();
        if (cRole === 'admin' || cRole === 'super_admin') return true;
      } catch {}
    }
  }

  const adminToken = sessionStorage.getItem('aiwebcrafter_admin_token') || localStorage.getItem('aiwebcrafter_admin_token');
  if (adminToken && (adminToken === 'aiwebcraft6@gmail.com' || adminToken.length > 5)) {
    return true;
  }

  return false;
};

export const getCurrentSupabaseUser = async () => {
  if (isSupabaseConfigured()) {
    try {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (!error && user) {
        if (checkIfUserIsAdmin(user)) {
          sessionStorage.setItem('aiwebcrafter_admin_token', user.email || 'aiwebcraft6@gmail.com');
          localStorage.setItem('aiwebcrafter_admin_token', user.email || 'aiwebcraft6@gmail.com');
        }
        return user;
      }
    } catch (err) {
      // Silent catch
    }
  }
  // Check local fallback user
  const localUserStr = localStorage.getItem('aiwebcrafter_local_user');
  if (localUserStr) {
    try {
      const parsed = JSON.parse(localUserStr);
      if (checkIfUserIsAdmin(parsed)) {
        sessionStorage.setItem('aiwebcrafter_admin_token', parsed.email || 'aiwebcraft6@gmail.com');
        localStorage.setItem('aiwebcrafter_admin_token', parsed.email || 'aiwebcraft6@gmail.com');
      }
      return parsed;
    } catch {
      return null;
    }
  }
  return null;
};

// Helper to migrate local guest drafts strictly to the authenticated email's scoped store
export const migrateGuestProjectsToUser = (email: string) => {
  if (!email || !email.includes('@')) return;
  const normalizedEmail = email.toLowerCase().trim();
  if (normalizedEmail === 'guest@aiwebcrafter.local') return;
  const fullName = normalizedEmail.split('@')[0];
  const guestKey = getSellerProjectsStorageKey('guest@aiwebcrafter.local');
  const userKey = getSellerProjectsStorageKey(normalizedEmail);

  try {
    const rawGuest = localStorage.getItem(guestKey);
    if (!rawGuest) return;
    const guestProjects: SellerProject[] = JSON.parse(rawGuest);
    if (!Array.isArray(guestProjects) || guestProjects.length === 0) return;

    const rawUser = localStorage.getItem(userKey);
    const userProjects: SellerProject[] = rawUser ? JSON.parse(rawUser) : [];
    const existingIds = new Set(userProjects.map(p => String(p.id)));
    let migratedAny = false;

    guestProjects.forEach(p => {
      if (!p || !p.id) return;
      const pOwner = (p.ownerEmail || '').toLowerCase().trim();
      if (!pOwner || pOwner === 'guest@aiwebcrafter.local') {
        const cloned: SellerProject = {
          ...p,
          ownerEmail: normalizedEmail,
          seller: {
            ...(p.seller || {}),
            id: p.seller?.id || `sel-${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`,
            name: p.storeName || `${fullName} (Seller)`,
            email: normalizedEmail,
            avatar: p.seller?.avatar || '',
            location: p.seller?.location || p.city || 'Morocco',
            memberSince: p.seller?.memberSince || '2025',
            rating: p.seller?.rating ?? 5.0,
            responseRate: p.seller?.responseRate || '100%',
            completedDeals: p.seller?.completedDeals ?? 0,
            verified: p.seller?.verified ?? true,
            bio: p.seller?.bio || ''
          }
        };
        if (!existingIds.has(String(cloned.id))) {
          userProjects.unshift(cloned);
          existingIds.add(String(cloned.id));
          migratedAny = true;
          if (cloned.sellerStatus !== 'Draft') {
            saveProjectToSupabase(cloned, normalizedEmail).catch(() => {});
          }
        }
      }
    });

    if (migratedAny) {
      localStorage.setItem(userKey, JSON.stringify(userProjects));
      localStorage.removeItem(guestKey);
      dispatchCustomEvent('projects_updated');
      dispatchCustomEvent('aiwebcrafter_projects_updated');
    }
  } catch (e) {
    console.warn('Guest projects migration notice:', e);
  }
};

// Helper to automatically sync user profile to Supabase public.profiles and public.sellers tables
export const syncUserProfileToSupabase = async (userObj: {
  id?: string;
  email: string;
  fullName?: string;
  name?: string;
  avatar_url?: string;
  avatar?: string;
  role?: string;
  is_verified?: boolean;
}) => {
  if (!userObj || !userObj.email || !userObj.email.includes('@')) return;
  const normalizedEmail = userObj.email.toLowerCase().trim();
  if (normalizedEmail === 'guest@aiwebcrafter.local') return;

  const name = userObj.fullName || userObj.name || normalizedEmail.split('@')[0];
  const role = userObj.role || 'seller';
  const avatar = userObj.avatar_url || userObj.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;
  const userId = userObj.id || `usr-${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`;

  // Always force sync to Supabase tables on registration or signin
  try {
    // 1. Authoritative server-side upsert (server handles both profiles + sellers)
    const syncRes = await safeFetchJson<{ success?: boolean; token?: string }>('/api/auth/google-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizedEmail, fullName: name })
    });
    if (syncRes.ok && syncRes.data?.token && typeof localStorage !== 'undefined' && !localStorage.getItem('aiwebcrafter_auth_token')) {
      localStorage.setItem('aiwebcrafter_auth_token', syncRes.data.token);
    }

    // 2. Also direct browser Supabase upsert if configured (skip if unauthenticated/RLS blocks)
    if (isSupabaseConfigured()) {
      const isValidUUID = (str?: string) => !!str && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
      const profilePayload: Record<string, any> = {
        email: normalizedEmail,
        full_name: name,
        avatar_url: avatar,
        role: role,
        is_verified: userObj.is_verified ?? true,
        updated_at: new Date().toISOString(),
        data: { registered_at: new Date().toISOString() }
      };
      if (userId && isValidUUID(userId)) {
        profilePayload.id = userId;
      }
      await supabase.from('profiles').upsert(profilePayload, { onConflict: 'email' });

      const sellerPayload: Record<string, any> = {
        id: `seller-${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`,
        email: normalizedEmail,
        name: name,
        verified: userObj.is_verified ?? true,
        data: { registered_at: new Date().toISOString(), avatar_url: avatar },
        updated_at: new Date().toISOString()
      };
      await supabase.from('sellers').upsert(sellerPayload, { onConflict: 'email' });
    }
  } catch (err) {
    if (!isOfflineClientError(err)) {
      console.warn('Sync user profile to Supabase notice:', err);
    }
  }
};

const computeLocalPasswordVerifier = (email: string, password?: string): string => {
  if (!password) return '';
  const input = `${email.toLowerCase().trim()}::${password}::souqvab-local-v1`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (ch + i * 31);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
};

const persistClientAuthenticatedUser = async (
  userPayload: { id: string; email: string; name: string; fullName: string; role: string; is_verified?: boolean; is_local?: boolean },
  token?: string | null,
  session?: { access_token?: string; refresh_token?: string } | null
) => {
  const normalizedEmail = userPayload.email.toLowerCase().trim();
  const isUserAdmin = checkIfUserIsAdmin(userPayload);
  const resolvedRole = isUserAdmin ? 'admin' : (userPayload.role || 'seller');
  const finalUser = {
    ...userPayload,
    email: normalizedEmail,
    role: resolvedRole,
    is_verified: true,
    user_metadata: {
      full_name: userPayload.fullName || userPayload.name,
      role: resolvedRole
    }
  };

  ensureClientCacheIsolatedForUser(normalizedEmail);
  localStorage.setItem('aiwebcrafter_local_user', JSON.stringify(finalUser));
  if (token) {
    localStorage.setItem('aiwebcrafter_auth_token', token);
  }
  if (isUserAdmin) {
    sessionStorage.setItem('aiwebcrafter_admin_token', normalizedEmail);
    localStorage.setItem('aiwebcrafter_admin_token', normalizedEmail);
  }

  try {
    const localUsers = JSON.parse(localStorage.getItem('aiwebcrafter_local_users_db') || '[]');
    const idx = localUsers.findIndex((u: any) => u.email?.toLowerCase() === normalizedEmail);
    if (idx >= 0) {
      localUsers[idx] = { ...localUsers[idx], fullName: finalUser.fullName, id: finalUser.id, role: resolvedRole, is_verified: true };
    } else {
      localUsers.push({ email: normalizedEmail, fullName: finalUser.fullName, id: finalUser.id, role: resolvedRole, is_verified: true });
    }
    localStorage.setItem('aiwebcrafter_local_users_db', JSON.stringify(localUsers));
  } catch {}

  if (session?.access_token && session?.refresh_token && isSupabaseConfigured()) {
    try {
      await supabase.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token
      });
    } catch {}
  }

  migrateGuestProjectsToUser(normalizedEmail);
  return finalUser;
};

export const signUpWithSupabase = async (email: string, password: string, fullName?: string) => {
  const normalizedEmail = email.toLowerCase().trim();
  const name = (fullName || '').trim() || normalizedEmail.split('@')[0];
  const isAdmin = checkIfUserIsAdmin({ email: normalizedEmail });
  const initialRole = isAdmin ? 'admin' : 'seller';

  // 1. Primary path: Server-side Supabase Admin registration (auto-confirms email & avoids rate limits)
  try {
    const apiRes = await safeFetchJson<{
      success: boolean;
      token?: string;
      session?: { access_token: string; refresh_token: string } | null;
      user?: any;
      code?: string;
      error?: string;
    }>('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizedEmail, password, fullName: name })
    });

    if (apiRes.ok && apiRes.data?.success && apiRes.data?.user) {
      const storedUser = await persistClientAuthenticatedUser(
        {
          id: apiRes.data.user.id,
          email: normalizedEmail,
          name: apiRes.data.user.name || name,
          fullName: apiRes.data.user.fullName || name,
          role: apiRes.data.user.role || initialRole,
          is_verified: true
        },
        apiRes.data.token,
        apiRes.data.session
      );
      return { user: storedUser, session: apiRes.data.session || null };
    }

    if (apiRes.status >= 400 && apiRes.status < 500) {
      const err: any = new Error(apiRes.error || apiRes.data?.error || 'Registration failed.');
      err.code = apiRes.data?.code;
      err.status = apiRes.status;
      throw err;
    }
  } catch (apiErr: any) {
    if (apiErr?.status && apiErr.status >= 400 && apiErr.status < 500) {
      throw apiErr;
    }
  }

  if (isBrowserSupabaseOffline()) {
    return signUpLocally(normalizedEmail, name, password);
  }

  // 2. Fallback to direct browser Supabase signUp if server API was unreachable
  try {
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: {
        data: {
          full_name: name,
          role: initialRole
        }
      }
    });
    if (error) {
      if (
        error.message?.toLowerCase().includes('rate limit') ||
        error.message?.toLowerCase().includes('email_rate_limit') ||
        (error as any).status === 429 ||
        isOfflineClientError(error)
      ) {
        return signUpLocally(normalizedEmail, name, password);
      }
      throw error;
    }

    if (data?.user) {
      const storedUser = await persistClientAuthenticatedUser(
        {
          id: data.user.id,
          email: normalizedEmail,
          name,
          fullName: name,
          role: initialRole,
          is_verified: true
        },
        null,
        data.session
      );
      syncUserProfileToSupabase(storedUser);
      return { user: storedUser, session: data.session };
    }
    return data;
  } catch (err: any) {
    if (
      err.message?.toLowerCase().includes('rate limit') ||
      err.message?.toLowerCase().includes('email_rate_limit') ||
      err.status === 429 ||
      isOfflineClientError(err)
    ) {
      return signUpLocally(normalizedEmail, name, password);
    }
    throw err;
  }
};

export const signUpLocally = (email: string, fullName?: string, password?: string) => {
  const normalizedEmail = email.toLowerCase().trim();
  const localUsers = JSON.parse(localStorage.getItem('aiwebcrafter_local_users_db') || '[]');
  const matched = localUsers.find((u: any) => u.email?.toLowerCase() === normalizedEmail);

  const userId = matched ? matched.id : `usr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const name = fullName || (matched ? matched.fullName : normalizedEmail.split('@')[0]);
  const isAdmin = checkIfUserIsAdmin({ email: normalizedEmail, role: matched?.role });
  const userRole = isAdmin ? 'admin' : (matched?.role || 'seller');
  const passwordVerifier = computeLocalPasswordVerifier(normalizedEmail, password);

  const localUser = {
    id: userId,
    email: normalizedEmail,
    name,
    fullName: name,
    role: userRole,
    is_verified: true,
    user_metadata: {
      full_name: name,
      role: userRole
    },
    is_local: true
  };
  ensureClientCacheIsolatedForUser(normalizedEmail);
  localStorage.setItem('aiwebcrafter_local_user', JSON.stringify(localUser));
  if (isAdmin) {
    sessionStorage.setItem('aiwebcrafter_admin_token', normalizedEmail);
    localStorage.setItem('aiwebcrafter_admin_token', normalizedEmail);
  }

  const idx = localUsers.findIndex((u: any) => u.email?.toLowerCase() === normalizedEmail);
  const userRecord = {
    email: normalizedEmail,
    fullName: name,
    id: userId,
    role: userRole,
    is_verified: true,
    ...(passwordVerifier ? { passwordVerifier } : {})
  };
  if (idx >= 0) {
    localUsers[idx] = { ...localUsers[idx], ...userRecord };
  } else {
    localUsers.push(userRecord);
  }
  localStorage.setItem('aiwebcrafter_local_users_db', JSON.stringify(localUsers));

  migrateGuestProjectsToUser(normalizedEmail);
  syncUserProfileToSupabase(localUser);

  return { user: localUser };
};

export const signInWithSupabase = async (email: string, password: string) => {
  const normalizedEmail = email.toLowerCase().trim();

  // 1. Primary path: Server-side Supabase Auth login (verifies password, auto-confirms legacy unconfirmed users, issues session & HMAC token)
  try {
    const apiRes = await safeFetchJson<{
      success: boolean;
      token?: string;
      session?: { access_token: string; refresh_token: string } | null;
      user?: any;
      code?: string;
      error?: string;
    }>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizedEmail, password })
    });

    if (apiRes.ok && apiRes.data?.success && apiRes.data?.user) {
      const storedUser = await persistClientAuthenticatedUser(
        {
          id: apiRes.data.user.id,
          email: normalizedEmail,
          name: apiRes.data.user.name || normalizedEmail.split('@')[0],
          fullName: apiRes.data.user.fullName || apiRes.data.user.name || normalizedEmail.split('@')[0],
          role: apiRes.data.user.role || 'seller',
          is_verified: true
        },
        apiRes.data.token,
        apiRes.data.session
      );
      return { user: storedUser, session: apiRes.data.session || null };
    }

    if (apiRes.status >= 400 && apiRes.status < 500) {
      const err: any = new Error(apiRes.error || apiRes.data?.error || 'Invalid email or password.');
      err.code = apiRes.data?.code;
      err.status = apiRes.status;
      throw err;
    }
  } catch (apiErr: any) {
    if (apiErr?.status && apiErr.status >= 400 && apiErr.status < 500) {
      throw apiErr;
    }
  }

  if (isBrowserSupabaseOffline()) {
    return signInLocally(normalizedEmail, password);
  }

  // 2. Fallback to direct browser Supabase signInWithPassword if server API was unreachable
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password
    });
    if (error) {
      if (isOfflineClientError(error)) {
        return signInLocally(normalizedEmail, password);
      }
      throw error;
    }

    if (data?.user) {
      const fullName = data.user.user_metadata?.full_name || normalizedEmail.split('@')[0];
      const isUserAdmin = checkIfUserIsAdmin(data.user);
      const userRole = isUserAdmin ? 'admin' : (data.user.user_metadata?.role || data.user.app_metadata?.role || 'seller');
      const storedUser = await persistClientAuthenticatedUser(
        {
          id: data.user.id,
          email: normalizedEmail,
          name: fullName,
          fullName,
          role: userRole,
          is_verified: true
        },
        null,
        data.session
      );
      syncUserProfileToSupabase(storedUser);
      return { user: storedUser, session: data.session };
    }
    return data;
  } catch (err: any) {
    if (isOfflineClientError(err)) {
      return signInLocally(normalizedEmail, password);
    }
    throw err;
  }
};

export const signInLocally = (email: string, password?: string) => {
  const normalizedEmail = email.toLowerCase().trim();
  const localUsers = JSON.parse(localStorage.getItem('aiwebcrafter_local_users_db') || '[]');
  const matched = localUsers.find((u: any) => u.email?.toLowerCase() === normalizedEmail);
  if (!matched) {
    const err: any = new Error('Invalid email or password.');
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }
  if (matched.passwordVerifier) {
    const providedVerifier = computeLocalPasswordVerifier(normalizedEmail, password);
    if (!providedVerifier || providedVerifier !== matched.passwordVerifier) {
      const err: any = new Error('Invalid email or password.');
      err.code = 'INVALID_CREDENTIALS';
      throw err;
    }
  } else if (password) {
    const err: any = new Error('Invalid email or password.');
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }

  const userId = matched.id;
  const fullName = matched.fullName || normalizedEmail.split('@')[0];
  const isAdmin = checkIfUserIsAdmin({ email: normalizedEmail, role: matched?.role });
  const userRole = isAdmin ? 'admin' : (matched?.role || 'seller');

  const localUser = {
    id: userId,
    email: normalizedEmail,
    name: fullName,
    fullName,
    role: userRole,
    is_verified: true,
    user_metadata: {
      full_name: fullName,
      role: userRole
    },
    is_local: true
  };
  ensureClientCacheIsolatedForUser(normalizedEmail);
  localStorage.setItem('aiwebcrafter_local_user', JSON.stringify(localUser));
  if (isAdmin) {
    sessionStorage.setItem('aiwebcrafter_admin_token', normalizedEmail);
    localStorage.setItem('aiwebcrafter_admin_token', normalizedEmail);
  }

  migrateGuestProjectsToUser(normalizedEmail);
  syncUserProfileToSupabase(localUser);

  return { user: localUser };
};

export const signOutFromSupabase = async () => {
  try {
    await supabase.auth.signOut();
  } catch (err) {
    console.warn('Supabase signout warning:', err);
  }
  localStorage.removeItem('aiwebcrafter_local_user');
  localStorage.removeItem('aiwebcrafter_auth_token');
  localStorage.removeItem('aiwebcrafter_visitor_email');
  localStorage.removeItem('aiwebcrafter_user_name');
  sessionStorage.removeItem('aiwebcrafter_admin_token');
  localStorage.removeItem('aiwebcrafter_admin_token');
  sessionStorage.removeItem('aiwebcrafter_admin_key');
  localStorage.removeItem('aiwebcrafter_admin_key');
  purgePrivateClientCaches();
};

// 2.5. Comprehensive User Profile & Avatar Synchronization
export interface UserProfileData {
  id?: string;
  email: string;
  name: string;
  fullName?: string;
  storeName?: string;
  phone?: string;
  location?: string;
  company?: string;
  bio?: string;
  photoUrl?: string;
  avatarUrl?: string;
  role?: string;
  is_verified?: boolean;
  kyc_verified?: boolean;
  two_factor_enabled?: boolean;
  updatedAt?: string;
}

export const fetchUserProfile = async (targetEmail?: string): Promise<UserProfileData> => {
  let email = targetEmail;
  if (!email) {
    const localUserStr = localStorage.getItem('aiwebcrafter_local_user');
    if (localUserStr) {
      try {
        const u = JSON.parse(localUserStr);
        if (u.email) email = u.email;
      } catch {}
    }
  }
  if (!email) {
    email = localStorage.getItem('aiwebcrafter_seller_email') || 'guest@aiwebcrafter.local';
  }

  const normalizedEmail = email.toLowerCase().trim();
  const storageKey = `aiwebcrafter_profile_${normalizedEmail}`;

  // 1. Check cached profile in localStorage
  let cached: Partial<UserProfileData> = {};
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      cached = JSON.parse(raw);
    }
  } catch {}

  // 2. Check local user object
  let localUser: any = {};
  try {
    const rawUser = localStorage.getItem('aiwebcrafter_local_user');
    if (rawUser) {
      localUser = JSON.parse(rawUser);
    }
  } catch {}

  // 3. Fallback name
  const fallbackName = cached.name || cached.fullName || localUser.fullName || localUser.name || (normalizedEmail.includes('@') ? normalizedEmail.split('@')[0] : 'Verified User');
  const fallbackAvatar = cached.photoUrl || cached.avatarUrl || localUser.photoUrl || localUser.avatarUrl || '';

  const resultProfile: UserProfileData = {
    id: cached.id || localUser.id || `usr-${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`,
    email: normalizedEmail,
    name: fallbackName,
    fullName: fallbackName,
    storeName: cached.storeName || `${fallbackName}'s Studio`,
    phone: cached.phone || localUser.phone || '',
    location: cached.location || localUser.location || 'Casablanca, Morocco',
    company: cached.company || localUser.company || '',
    bio: cached.bio || localUser.bio || 'Verified seller and store owner on SOUQVAB.',
    photoUrl: fallbackAvatar,
    avatarUrl: fallbackAvatar,
    role: cached.role || localUser.role || 'seller',
    is_verified: true,
    kyc_verified: true,
    two_factor_enabled: true,
    updatedAt: cached.updatedAt || new Date().toISOString()
  };

  // 4. In background or async, query server API and Supabase
  if (normalizedEmail.includes('@') && normalizedEmail !== 'guest@aiwebcrafter.local') {
    safeFetchJson<{ success: boolean; profile: UserProfileData }>(`/api/user/profile?email=${encodeURIComponent(normalizedEmail)}`)
      .then((res) => {
        if (res.ok && res.data?.success && res.data.profile) {
          const srv = res.data.profile;
          if (srv.photoUrl && !resultProfile.photoUrl) {
            resultProfile.photoUrl = srv.photoUrl;
            resultProfile.avatarUrl = srv.photoUrl;
          }
          if (srv.name && srv.name !== normalizedEmail.split('@')[0]) {
            resultProfile.name = srv.name;
            resultProfile.fullName = srv.name;
          }
          try {
            localStorage.setItem(storageKey, JSON.stringify(resultProfile));
          } catch {}
        }
      })
      .catch(() => {});
  }

  return resultProfile;
};

export const saveUserProfile = async (profile: UserProfileData): Promise<UserProfileData> => {
  const normalizedEmail = (profile.email || '').toLowerCase().trim();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Please provide a valid email address.');
  }

  const resolvedName = profile.fullName?.trim() || profile.name?.trim() || normalizedEmail.split('@')[0];
  const resolvedPhoto = profile.photoUrl || profile.avatarUrl || '';

  const updatedProfile: UserProfileData = {
    ...profile,
    email: normalizedEmail,
    name: resolvedName,
    fullName: resolvedName,
    photoUrl: resolvedPhoto,
    avatarUrl: resolvedPhoto,
    is_verified: true,
    kyc_verified: true,
    updatedAt: new Date().toISOString()
  };

  // 1. Persist to localStorage profile key
  const storageKey = `aiwebcrafter_profile_${normalizedEmail}`;
  try {
    localStorage.setItem(storageKey, JSON.stringify(updatedProfile));
  } catch (err) {
    console.warn('Storage quota warning on profile save:', err);
  }

  // 2. Persist to aiwebcrafter_local_user if current user
  try {
    const rawLocal = localStorage.getItem('aiwebcrafter_local_user');
    let localObj = rawLocal ? JSON.parse(rawLocal) : {};
    if (!localObj.email || localObj.email.toLowerCase() === normalizedEmail) {
      localObj = {
        ...localObj,
        email: normalizedEmail,
        name: resolvedName,
        fullName: resolvedName,
        photoUrl: resolvedPhoto,
        avatarUrl: resolvedPhoto,
        phone: updatedProfile.phone,
        location: updatedProfile.location,
        is_verified: true,
        user_metadata: {
          ...(localObj.user_metadata || {}),
          full_name: resolvedName,
          avatar_url: resolvedPhoto,
          photo_url: resolvedPhoto
        }
      };
      localStorage.setItem('aiwebcrafter_local_user', JSON.stringify(localObj));
    }
  } catch {}

  // 3. Update local users DB
  try {
    const localUsers = JSON.parse(localStorage.getItem('aiwebcrafter_local_users_db') || '[]');
    const idx = localUsers.findIndex((u: any) => (u.email || '').toLowerCase() === normalizedEmail);
    if (idx >= 0) {
      localUsers[idx] = {
        ...localUsers[idx],
        fullName: resolvedName,
        name: resolvedName,
        photoUrl: resolvedPhoto,
        avatarUrl: resolvedPhoto,
        is_verified: true
      };
    } else {
      localUsers.push({
        id: updatedProfile.id || `usr-${Date.now()}`,
        email: normalizedEmail,
        fullName: resolvedName,
        name: resolvedName,
        photoUrl: resolvedPhoto,
        avatarUrl: resolvedPhoto,
        role: 'seller',
        is_verified: true
      });
    }
    localStorage.setItem('aiwebcrafter_local_users_db', JSON.stringify(localUsers));
  } catch {}

  // 4. Propagate real Name & Avatar strictly to this user's own Seller Projects
  try {
    const userStorageKey = getSellerProjectsStorageKey(normalizedEmail);
    const raw = localStorage.getItem(userStorageKey);
    if (raw) {
      let projs: SellerProject[] = JSON.parse(raw);
      if (Array.isArray(projs)) {
        let hasChange = false;
        projs = projs.map(p => {
          const pOwner = (p.ownerEmail || '').toLowerCase().trim();
          if (pOwner === normalizedEmail) {
            hasChange = true;
            return {
              ...p,
              ownerEmail: normalizedEmail,
              seller: {
                ...(p.seller || {}),
                id: p.seller?.id || 'sel-user',
                name: resolvedName,
                email: normalizedEmail,
                avatar: resolvedPhoto || p.seller?.avatar || '',
                verified: true,
                memberSince: p.seller?.memberSince || '2025',
                rating: p.seller?.rating ?? 5.0,
                responseRate: p.seller?.responseRate || '100%',
                completedDeals: p.seller?.completedDeals ?? 0,
                bio: p.seller?.bio || '',
                location: updatedProfile.location || p.seller?.location || 'Morocco'
              }
            };
          }
          return p;
        });
        if (hasChange) {
          localStorage.setItem(userStorageKey, JSON.stringify(projs));
        }
      }
    }
  } catch (err) {
    console.warn('Error updating projects seller info:', err);
  }

  // 5. Send update to Supabase via authenticated server API & Supabase Client
  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    fetch('/api/user/profile', {
      method: 'POST',
      headers,
      body: JSON.stringify(updatedProfile)
    }).catch(() => {});

    if (isSupabaseConfigured()) {
      supabase.auth.updateUser({
        data: {
          full_name: resolvedName,
          avatar_url: resolvedPhoto,
          photo_url: resolvedPhoto,
          phone: updatedProfile.phone,
          location: updatedProfile.location,
          company: updatedProfile.company,
          bio: updatedProfile.bio,
          is_verified: true
        }
      }).catch(() => {});
    }
  } catch {}

  // 6. Broadcast live events across the entire application
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('profile-updated', { detail: updatedProfile }));
    window.dispatchEvent(new CustomEvent('aiwebcrafter_profile_updated', { detail: updatedProfile }));
    window.dispatchEvent(new CustomEvent('user_avatar_changed', { detail: updatedProfile }));
    window.dispatchEvent(new CustomEvent('projects_updated'));
    window.dispatchEvent(new CustomEvent('aiwebcrafter_projects_updated'));
  }

  return updatedProfile;
};

// 3. Supabase Listings & User Projects Sync
export const fetchListingsFromSupabase = async (): Promise<Listing[]> => {
  // 1. Try server API first
  try {
    const res = await safeFetchJson('/api/listings?status=approved');
    if (res.ok && res.data?.success && Array.isArray(res.data?.listings)) {
      return res.data.listings.map((item: any) => {
        const p = Number(item.askingPrice || item.asking_price || item.price) || 0;
        return {
          id: item.id,
          slug: item.slug || item.title?.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'project',
          title: item.title,
          tagline: item.tagline || '',
          description: item.description || '',
          longDescription: item.longDescription || item.description || '',
          askingPrice: p,
          price: p,
          monthlyRevenue: Number(item.monthly_revenue || item.monthlyRevenue) || 0,
          monthlyProfit: Number(item.monthly_profit || item.monthlyProfit) || 0,
          monthlyVisitors: Number(item.monthly_visitors || item.monthlyVisitors) || 1200,
          category: item.category || 'Electronics',
          platform: item.platform || item.data?.brand || 'SOUQVAB',
          status: item.status === 'sold' ? 'Sold' : 'For Sale',
          featured: Boolean(item.featured),
          imageUrl: (item.image_url && !String(item.image_url).includes('unsplash.com'))
            ? item.image_url
            : ((item.imageUrl && !String(item.imageUrl).includes('unsplash.com')) ? item.imageUrl : '/souqvab-default-product.jpg'),
          gallery: Array.isArray(item.gallery) && item.gallery.length > 0
            ? item.gallery
            : (Array.isArray(item.data?.gallery) && item.data.gallery.length > 0
              ? item.data.gallery
              : [((item.image_url || item.imageUrl) && !String(item.image_url || item.imageUrl).includes('unsplash.com')) ? (item.image_url || item.imageUrl) : '/souqvab-default-product.jpg']),
          techStack: Array.isArray(item.tech_stack) ? { frontend: item.tech_stack } : (item.techStack || {}),
          demoUrl: item.demo_url || item.demoUrl || '',
          videoUrl: item.video_url || item.videoUrl || '',
          businessOverview: item.businessOverview || { model: 'Direct Physical Sale', monetization: ['COD', 'Online Payment'], targetAudience: 'Shoppers', growthOpportunities: [], includedAssets: [], workloadHoursPerWeek: 0 },
          financialOverview: item.financialOverview || { ttmRevenue: 0, ttmProfit: 0, expensesBreakdown: [], highlights: [] },
          business_stage: item.business_stage || 'LIVE_REVENUE',
          asset_type: item.asset_type || 'New Product',
          condition: item.condition || item.data?.condition || 'New',
          city: item.city || item.data?.city || 'Casablanca',
          neighborhood: item.neighborhood || item.data?.neighborhood || '',
          stockQuantity: Number(item.stockQuantity ?? item.data?.stockQuantity ?? 1),
          viewsCount: Number(item.viewsCount ?? item.data?.viewsCount ?? 0),
          originalPrice: Number(item.originalPrice ?? item.data?.originalPrice) || undefined,
          isNegotiable: Boolean(item.isNegotiable ?? item.data?.isNegotiable),
          deliveryMethods: item.deliveryMethods || item.data?.deliveryMethods || ['COD', 'National Shipping'],
          shippingFee: Number(item.shippingFee ?? item.data?.shippingFee ?? 35),
          estimatedDelivery: item.estimatedDelivery || item.data?.estimatedDelivery || '24h - 72h',
          livoProductId: item.livoProductId || item.data?.livoProductId || undefined,
          brand: item.brand || item.data?.brand || '',
          specs: item.specs || item.data?.specs || {},
          storeName: item.storeName || item.data?.storeName || item.data?.storeInfo?.storeName || item.seller_name || 'SOUQVAB Store',
          storeInfo: item.storeInfo || item.data?.storeInfo,
          whatsappNumber: item.whatsappNumber || item.data?.whatsappNumber || item.data?.handoverCredentials?.whatsappNumber || '',
          seller: {
            id: item.seller_id || 'sel-creator',
            name: item.data?.storeName || item.seller_name || 'Verified Seller',
            storeName: item.data?.storeName || item.data?.storeInfo?.storeName || item.seller_name,
            email: item.data?.seller_email || item.seller_email || '',
            avatar: (item.seller_avatar && !item.seller_avatar.includes('photo-1534528741775-53994a69daeb')) ? item.seller_avatar : '',
            location: item.data?.city || 'Casablanca, Morocco',
            memberSince: '2025',
            rating: item.rating || 5.0,
            responseRate: '100%',
            completedDeals: item.completedDeals || 0,
            verified: item.is_verified ?? item.seller_verified ?? true,
            bio: item.data?.storeInfo?.storeDescription || 'Verified seller on SOUQVAB Marketplace.',
            whatsapp: item.data?.whatsappNumber || ''
          },
          verification: item.verification || { revenueVerified: true, trafficVerified: true, codebaseVerified: true, sellerIdentityVerified: true },
          createdAt: item.created_at ? item.created_at.split('T')[0] : new Date().toISOString().split('T')[0],
          handoverCredentials: item.data?.handoverCredentials || item.handover_credentials || item.handoverCredentials,
          handover_credentials: item.data?.handoverCredentials || item.handover_credentials || item.handoverCredentials,
          secureFiles: item.data?.secureFiles || item.secure_files || item.secureFiles || [],
          secure_files: item.data?.secureFiles || item.secure_files || item.secureFiles || [],
          data: item.data || {
            secureFiles: item.secureFiles || item.secure_files || [],
            handoverCredentials: item.handoverCredentials || item.handover_credentials
          }
        };
      }) as unknown as Listing[];
    }
  } catch (apiErr) {
    console.warn('Server listings fetch notice, trying direct client:', apiErr);
  }

  // 2. Client fallback
  if (!isSupabaseConfigured() || isBrowserSupabaseOffline()) {
    return [];
  }

  try {
    const { data, error } = await supabase
      .from('listings')
      .select('id, title, tagline, description, price, asking_price, monthly_revenue, monthly_profit, monthly_visitors, category, platform, featured, image_url, gallery, tech_stack, demo_url, video_url, business_stage, asset_type, seller_name, seller_avatar, is_verified, created_at, data')
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      if (!isOfflineClientError(error)) {
        console.warn('Supabase fetch listings error (using fallback):', error.message);
      }
      return [];
    }

    if (!data) return [];

    return data.map((item: any) => {
      const p = Number(item.askingPrice || item.asking_price || item.price) || 0;
      return {
        id: item.id,
        slug: item.slug || item.title?.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'project',
        title: item.title,
        tagline: item.tagline || '',
        description: item.description || '',
        longDescription: item.longDescription || item.description || '',
        askingPrice: p,
        price: p,
        monthlyRevenue: Number(item.monthly_revenue || item.monthlyRevenue) || 0,
        monthlyProfit: Number(item.monthly_profit || item.monthlyProfit) || 0,
        monthlyVisitors: Number(item.monthly_visitors || item.monthlyVisitors) || 1200,
        category: item.category || 'Electronics',
        platform: item.platform || item.data?.brand || 'SOUQVAB',
        status: 'For Sale',
        featured: Boolean(item.featured),
        imageUrl: (item.image_url && !String(item.image_url).includes('unsplash.com')) ? item.image_url : '/souqvab-default-product.jpg',
        gallery: Array.isArray(item.gallery) && item.gallery.length > 0
          ? item.gallery
          : (Array.isArray(item.data?.gallery) && item.data.gallery.length > 0 ? item.data.gallery : ['/souqvab-default-product.jpg']),
        techStack: Array.isArray(item.tech_stack) ? { frontend: item.tech_stack } : (item.techStack || {}),
        demoUrl: item.demo_url || item.demoUrl || '',
        videoUrl: item.video_url || item.videoUrl || '',
        businessOverview: item.businessOverview || { model: 'Direct Physical Sale', monetization: ['COD'], targetAudience: 'Shoppers', growthOpportunities: [], includedAssets: [], workloadHoursPerWeek: 0 },
        financialOverview: item.financialOverview || { ttmRevenue: 0, ttmProfit: 0, expensesBreakdown: [], highlights: [] },
        business_stage: item.business_stage || 'LIVE_REVENUE',
        asset_type: item.asset_type || 'New Product',
        condition: item.data?.condition || 'New',
        city: item.data?.city || 'Casablanca',
        neighborhood: item.data?.neighborhood || '',
        stockQuantity: Number(item.data?.stockQuantity ?? 1),
        viewsCount: Number(item.data?.viewsCount ?? 0),
        originalPrice: Number(item.data?.originalPrice) || undefined,
        isNegotiable: Boolean(item.data?.isNegotiable),
        deliveryMethods: item.data?.deliveryMethods || ['COD', 'National Shipping'],
        shippingFee: Number(item.data?.shippingFee ?? 35),
        estimatedDelivery: item.data?.estimatedDelivery || '24h - 72h',
        livoProductId: item.data?.livoProductId || undefined,
        brand: item.data?.brand || '',
        specs: item.data?.specs || {},
        storeName: item.data?.storeName || item.data?.storeInfo?.storeName || item.seller_name || 'SOUQVAB Store',
        storeInfo: item.data?.storeInfo,
        whatsappNumber: item.data?.whatsappNumber || '',
        seller: {
          id: item.seller_id || 'sel-creator',
          name: item.data?.storeName || item.seller_name || 'Verified Seller',
          storeName: item.data?.storeName || item.data?.storeInfo?.storeName || item.seller_name,
          email: item.data?.seller_email || '',
          avatar: (item.seller_avatar && !item.seller_avatar.includes('photo-1534528741775-53994a69daeb')) ? item.seller_avatar : '',
          location: item.data?.city || 'Casablanca',
          memberSince: '2025',
          rating: item.rating || 5.0,
          responseRate: '100%',
          completedDeals: item.completedDeals || 0,
          verified: item.is_verified ?? item.seller_verified ?? false,
          bio: item.data?.storeInfo?.storeDescription || 'Verified seller on SOUQVAB Marketplace.'
        },
        verification: item.verification || { revenueVerified: true, trafficVerified: true, codebaseVerified: true, sellerIdentityVerified: true },
        createdAt: item.created_at ? item.created_at.split('T')[0] : new Date().toISOString().split('T')[0],
        handoverCredentials: item.data?.handoverCredentials || item.handover_credentials || item.handoverCredentials,
        handover_credentials: item.data?.handoverCredentials || item.handover_credentials || item.handoverCredentials,
        secureFiles: item.data?.secureFiles || item.secure_files || item.secureFiles || [],
        secure_files: item.data?.secureFiles || item.secure_files || item.secureFiles || [],
        data: item.data || {
          secureFiles: item.secureFiles || item.secure_files || [],
          handoverCredentials: item.handoverCredentials || item.handover_credentials
        }
      };
    }) as unknown as Listing[];
  } catch (err) {
    console.warn('Supabase not connected or table missing:', err);
    return [];
  }
};

export const registerVerifiedGoogleUser = async (email: string) => {
  const normalizedEmail = email.toLowerCase().trim();
  const fullName = normalizedEmail.split('@')[0];
  let supabaseUser: any = null;

  // 1. Sync with server-side unified authentication endpoint
  try {
    const res = await safeFetchJson('/api/auth/google-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizedEmail, fullName })
    });
    if (res.ok && res.data?.token) {
      localStorage.setItem('aiwebcrafter_auth_token', res.data.token);
    }
  } catch (syncErr) {
    console.warn('[Unified Auth] Server Google sync notice:', syncErr);
  }

  // 2. Attempt Supabase Auth Sign In / Sign Up
  try {
    const pass = 'GoogleSecure2026!';
    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({ 
      email: normalizedEmail, 
      password: pass 
    });
    if (!signInError && signInData?.user) {
      supabaseUser = signInData.user;
    } else {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password: pass,
        options: { data: { full_name: fullName, verified_google: true, role: 'seller' } }
      });
      if (!signUpError && signUpData?.user) {
        supabaseUser = signUpData.user;
      }
    }
  } catch (err) {
    console.warn('Supabase Auth warning during Google/Gmail verification:', err);
  }

  const localUsers = JSON.parse(localStorage.getItem('aiwebcrafter_local_users_db') || '[]');
  let matched = localUsers.find((u: any) => u.email?.toLowerCase() === normalizedEmail);

  const userId = supabaseUser?.id || (matched ? matched.id : `usr-${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`);
  const isGoogleUserAdmin = checkIfUserIsAdmin({ email: normalizedEmail, role: matched?.role });
  const userRole = isGoogleUserAdmin ? 'admin' : (matched?.role || 'seller');

  const userObj = {
    id: userId,
    email: normalizedEmail,
    name: fullName,
    fullName: fullName,
    role: userRole,
    is_verified: true,
    is_verified_google: true,
    user_metadata: { full_name: fullName, verified_google: true, role: userRole }
  };

  ensureClientCacheIsolatedForUser(normalizedEmail);
  localStorage.setItem('aiwebcrafter_local_user', JSON.stringify(userObj));
  if (isGoogleUserAdmin) {
    sessionStorage.setItem('aiwebcrafter_admin_token', normalizedEmail);
    localStorage.setItem('aiwebcrafter_admin_token', normalizedEmail);
  }
  syncUserProfileToSupabase(userObj);

  if (!matched) {
    localUsers.push({ email: normalizedEmail, fullName, id: userId, role: userRole, is_verified: true });
    localStorage.setItem('aiwebcrafter_local_users_db', JSON.stringify(localUsers));
  }

  migrateGuestProjectsToUser(normalizedEmail);

  return userObj;
};

export const encryptProjectPayload = (project: SellerProject): string => {
  try {
    const rawData = {
      id: project.id,
      title: project.title,
      ownerEmail: project.ownerEmail,
      askingPrice: project.askingPrice,
      monthlyRevenue: project.monthlyRevenue,
      monthlyProfit: project.monthlyProfit,
      techStack: project.techStack,
      secureFiles: project.secureFiles || [],
      ownershipDeclaration: project.ownershipDeclaration,
      submittedAt: project.submittedAt || new Date().toISOString()
    };
    return btoa(unescape(encodeURIComponent(JSON.stringify(rawData))));
  } catch (err) {
    console.warn('Payload encryption error:', err);
    return '';
  }
};

// Helper for valid UUID format in PostgreSQL
export const toSupabaseUUID = (id: string): string => {
  if (!id) return '00000000-0000-0000-0000-000000000000';
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(id)) return id.toLowerCase();
  
  // Deterministic 32-hex generator for string IDs (e.g., sp-12345, proj-9876)
  let hash = 0;
  let hash2 = 0;
  for (let i = 0; i < id.length; i++) {
    const char = id.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
    hash2 = ((hash2 << 7) - hash2) + (char * (i + 1));
    hash2 = hash2 & hash2;
  }
  const h1 = Math.abs(hash).toString(16).padStart(8, '0').slice(-8);
  const h2 = Math.abs(hash2).toString(16).padStart(8, '0').slice(-8);
  const h3 = Math.abs(hash ^ hash2).toString(16).padStart(8, '0').slice(-8);
  const h4 = Math.abs((hash * 31) ^ hash2).toString(16).padStart(8, '0').slice(-8);
  const rawHex = (h1 + h2 + h3 + h4).slice(0, 32);

  return [
    rawHex.substring(0, 8),
    rawHex.substring(8, 12),
    '4' + rawHex.substring(13, 16),
    'a' + rawHex.substring(17, 20),
    rawHex.substring(20, 32)
  ].join('-').toLowerCase();
};

export const saveProjectToSupabase = async (project: SellerProject, userEmailOrId?: string): Promise<boolean> => {
  if (!project || !project.id) return false;

  // Keep unfinished Drafts in localStorage only to save Supabase Free-Tier DB writes & storage
  if (project.sellerStatus === 'Draft') {
    return true;
  }

  // Resolve authentic logged-in user email
  let resolvedEmail = '';
  if (userEmailOrId && userEmailOrId.includes('@')) {
    resolvedEmail = userEmailOrId.toLowerCase().trim();
  } else if (project.ownerEmail && project.ownerEmail.includes('@') && project.ownerEmail !== 'guest@aiwebcrafter.local') {
    resolvedEmail = project.ownerEmail.toLowerCase().trim();
  } else {
    try {
      const localStr = localStorage.getItem('aiwebcrafter_local_user');
      if (localStr) {
        const parsed = JSON.parse(localStr);
        if (parsed?.email) resolvedEmail = parsed.email.toLowerCase().trim();
      }
    } catch {}
  }

  if (!resolvedEmail) {
    resolvedEmail = 'seller@aiwebcrafter.local';
  }

  // Update project in place with resolved owner email
  project.ownerEmail = resolvedEmail;
  if (!project.seller) project.seller = {} as any;
  if (!project.seller?.name || String(project.seller.name).includes('Guest')) {
    project.seller.name = `${resolvedEmail.split('@')[0]} (Seller)`;
  }

  // 1. First attempt: Server API with Service Role key (100% reliable bypass of RLS)
  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    if (!headers['x-user-email']) {
      headers['x-user-email'] = resolvedEmail;
    }

    const res = await safeFetchJson('/api/listings/save', {
      method: 'POST',
      headers,
      body: JSON.stringify({ project, userEmailOrId: resolvedEmail })
    });

    if (res.ok && res.data?.success) {
      return true;
    }
  } catch (apiErr) {
    console.warn('[Supabase Service] Server save endpoint unreachable, trying client fallback:', apiErr);
  }

  // 2. Fallback: Direct client upsert if Supabase is configured and online
  if (!isSupabaseConfigured() || isBrowserSupabaseOffline()) {
    return true;
  }

  try {
    const validUUID = toSupabaseUUID(String(project.id));
    const sellerEmail = resolvedEmail;
    const techStackArray = Array.isArray(project.techStack)
      ? project.techStack
      : [
          ...(project.techStack?.frontend || []),
          ...(project.techStack?.backend || []),
          ...(project.techStack?.database || [])
        ];

    let status = 'pending';
    if (project.sellerStatus === 'Approved') {
      status = 'approved';
    } else if (project.sellerStatus === 'Rejected') {
      status = 'rejected';
    } else if (project.sellerStatus === 'Sold') {
      status = 'sold';
    }

    const payload = {
      id: validUUID,
      title: project.title || 'Untitled Product',
      tagline: project.tagline || `${project.condition || 'New'} • ${project.city || 'Casablanca'}`,
      description: project.description || '',
      category: project.category || 'Electronics',
      price: Number(project.askingPrice) || 0,
      monthly_revenue: Number(project.monthlyRevenue) || 0,
      monthly_profit: Number(project.monthlyProfit) || 0,
      tech_stack: techStackArray,
      demo_url: project.demoUrl || '',
      video_url: project.videoUrl || '',
      image_url: (project.imageUrl && !project.imageUrl.includes('unsplash.com')) ? project.imageUrl : '/souqvab-default-product.jpg',
      status: status,
      seller_name: project.storeName || project.seller?.name || (sellerEmail.includes('@') ? sellerEmail.split('@')[0] : 'Verified Seller'),
      seller_avatar: (project.seller?.avatar && !project.seller.avatar.includes('photo-1534528741775-53994a69daeb')) ? project.seller.avatar : '',
      is_verified: project.seller?.verified ?? true,
      data: {
        ...(project.data || {}),
        seller_email: sellerEmail,
        ownerEmail: sellerEmail,
        condition: project.condition || 'New',
        city: project.city || 'Casablanca',
        neighborhood: project.neighborhood || '',
        stockQuantity: project.stockQuantity ?? 1,
        viewsCount: project.viewsCount ?? 0,
        originalPrice: project.originalPrice,
        isNegotiable: Boolean(project.isNegotiable),
        deliveryMethods: project.deliveryMethods || ['COD', 'National Shipping'],
        shippingFee: project.shippingFee ?? 35,
        estimatedDelivery: project.estimatedDelivery || '24h - 72h',
        livoProductId: project.livoProductId || project.data?.livoProductId || undefined,
        brand: project.brand || '',
        specs: project.specs || {},
        storeName: project.storeName || project.seller?.storeName || project.seller?.name,
        storeInfo: project.storeInfo,
        gallery: project.gallery || [],
        whatsappNumber: project.whatsappNumber || project.handoverCredentials?.whatsappNumber || '',
        handoverCredentials: project.handoverCredentials,
        secureFiles: Array.isArray(project.secureFiles) ? project.secureFiles.map((f: any) => ({
          id: f.id || `fl-${Date.now()}`,
          name: f.name || f.title || 'File',
          type: f.type || 'File',
          size: f.size || '1 MB',
          category: f.category || 'Source Code',
          uploadedAt: f.uploadedAt || new Date().toISOString().split('T')[0],
          url: f.url || f.storageUrl || '',
          storagePath: f.storagePath || f.url || '',
          isUploaded: Boolean(f.isUploaded || f.url || f.storagePath)
        })) : []
      }
    };

    const { error } = await supabase
      .from('listings')
      .upsert([payload], { onConflict: 'id' });

    if (error) {
      console.warn('Supabase client upsert notice:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Failed to save project to Supabase via client fallback:', err);
    return false;
  }
};

export const deleteProjectFromSupabase = async (projectId: string): Promise<boolean> => {
  if (!projectId) return false;

  // 1. First attempt: Server API with Service Role key and caller auth headers
  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await safeFetchJson('/api/listings/delete', {
      method: 'POST',
      headers,
      body: JSON.stringify({ projectId })
    });

    if (res.ok && res.data?.success) {
      console.log('[Supabase Service] Project deleted from Supabase listings via Server API:', res.data.deletedId);
      return true;
    }
  } catch (apiErr) {
    console.warn('[Supabase Service] Server delete endpoint unreachable, trying client fallback:', apiErr);
  }

  // 2. Client fallback
  if (!isSupabaseConfigured()) {
    return true;
  }

  try {
    const validUUID = toSupabaseUUID(String(projectId));
    const { error } = await supabase
      .from('listings')
      .delete()
      .eq('id', validUUID);
    if (error) {
      console.warn('Supabase delete project notice:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Failed to delete project from Supabase:', err);
    return false;
  }
};

/**
 * Uploads images and documents immediately to Supabase Storage with "temp" status/path.
 * CRITICAL: This operation ONLY uploads the file binary to Storage bucket (temp/ folder).
 * It DOES NOT touch, insert, or create any record in the main database table (listings).
 * The project row in the database table is created ONLY when "Confirm & Send for Review" is clicked.
 */
export const uploadTempFileToSupabaseStorage = async (
  file: File,
  folder: 'images' | 'documents' = 'images'
): Promise<{ url: string; storagePath: string; isTemp: boolean; fileName: string }> => {
  const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const tempPath = `temp/${folder}/temp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${cleanName}`;

  // 1. Try server API upload endpoint (only for small files < 10MB to avoid base64/JSON overhead)
  if (file.size < 10 * 1024 * 1024) {
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const res = await safeFetchJson('/api/storage/upload-temp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          fileType: file.type,
          folder,
          base64Data
        })
      });

      if (res.ok && res.data?.success && res.data?.url) {
        return {
          url: res.data.url,
          storagePath: res.data.storagePath || tempPath,
          isTemp: true,
          fileName: file.name
        };
      }
    } catch (apiErr) {
      console.warn('Server temp upload endpoint warning, trying direct Supabase client:', apiErr);
    }
  }

  // 2. Direct client fallback to Supabase Storage bucket
  try {
    const bucket = 'project-assets';
    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(tempPath, file, { cacheControl: '3600', upsert: true });

    if (!error && data?.path) {
      const { data: publicData } = supabase.storage.from(bucket).getPublicUrl(data.path);
      return {
        url: publicData.publicUrl,
        storagePath: data.path,
        isTemp: true,
        fileName: file.name
      };
    }
  } catch (err) {
    console.warn('Client Supabase storage upload warning:', err);
  }

  // 3. Fallback: Local Data URL with temp status metadata
  // Use createObjectURL for large files to avoid browser freeze
  const fallbackUrl = URL.createObjectURL(file);

  return {
    url: fallbackUrl,
    storagePath: tempPath,
    isTemp: true,
    fileName: file.name
  };
};

export const saveOrderToSupabase = async (order: any): Promise<boolean> => {
  if (!order || !order.id) return false;

  const mapSupabaseStatus = (raw: string): string => {
    const s = String(raw || '').toLowerCase();
    if (s.includes('inspection') || s.includes('delivered')) return 'delivered';
    if (s.includes('complete') || s.includes('accept')) return 'completed';
    if (s.includes('disput')) return 'disputed';
    if (s.includes('cancel')) return 'cancelled';
    if (s.includes('paid') || s.includes('confirm')) return 'payment_confirmed';
    return 'pending';
  };

  // 1. First attempt: Server API with Service Role / Central DB and caller auth headers
  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await safeFetchJson('/api/orders/save', {
      method: 'POST',
      headers,
      body: JSON.stringify({ order })
    });
    if (res.ok && res.data?.success) {
      return true;
    }
  } catch (err) {
    console.warn('[Supabase Service] Server save order warning:', err);
  }

  // 2. Direct client fallback if Supabase is configured and online
  if (!isSupabaseConfigured() || isBrowserSupabaseOffline()) {
    return true;
  }

  try {
    const orderRecord = {
      id: String(order.id),
      listing_id: String(order.projectId || order.listingId || ''),
      project_id: String(order.projectId || ''),
      buyer_id: String(order.buyerId || ''),
      buyer_email: String(order.buyerEmail || ''),
      seller_id: String(order.sellerId || ''),
      seller_email: String(order.sellerEmail || ''),
      amount: Number(order.askingPrice || order.amount || 0),
      commission_amount: Number(order.commissionAmount || 0),
      net_seller_amount: Number(order.netSellerAmount || 0),
      status: mapSupabaseStatus(order.status || order.deliveryStatus),
      payment_method: String(order.paymentGateway || order.paymentMethod || 'cmi'),
      delivery_status: String(order.deliveryStatus || 'Awaiting Payment'),
      created_at: order.createdAt || new Date().toISOString(),
      updated_at: new Date().toISOString(),
      data: order
    };
    const { error } = await supabase.from('orders').upsert(orderRecord);
    if (error) {
      console.warn('Direct client Supabase order upsert notice:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Failed to save order to Supabase:', err);
    return false;
  }
};


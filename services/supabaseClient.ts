import { createClient } from '@supabase/supabase-js';

const getEnv = (key: string): string | undefined => {
  // 1. Try Node.js process.env first (safe check for server environment)
  if (typeof process !== 'undefined' && process.env) {
    if (process.env[key]) return process.env[key];
    const viteKey = `VITE_${key}`;
    if (process.env[viteKey]) return process.env[viteKey];
  }
  
  // 2. Try Vite's import.meta.env (for browser environment)
  try {
    // @ts-ignore
    const metaEnv = import.meta.env;
    if (metaEnv) {
      if (metaEnv[key]) return metaEnv[key];
      const viteKey = `VITE_${key}`;
      if (metaEnv[viteKey]) return metaEnv[viteKey];
    }
  } catch {
    // Fail silently in environments where import.meta is not defined
  }

  return undefined;
};

const DEFAULT_SUPABASE_URL = 'https://eiddqppbdjkupzrfnfdd.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_sZjQOQzIVCZnBZodD_kV2Q_0p9XgqSn';
const LEGACY_SUPABASE_REF = 'uledrrvjqkllfcgodzoy';

const rawUrl =
  getEnv('NEXT_PUBLIC_SUPABASE_URL') ||
  getEnv('SUPABASE_URL') ||
  getEnv('PUBLIC_SUPABASE_URL');
const supabaseUrl = (
  rawUrl &&
  typeof rawUrl === 'string' &&
  rawUrl.startsWith('http') &&
  !rawUrl.includes('placeholder-project') &&
  !rawUrl.includes(LEGACY_SUPABASE_REF)
)
  ? rawUrl.trim()
  : DEFAULT_SUPABASE_URL;

const rawKey =
  getEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
  getEnv('PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
  getEnv('SUPABASE_PUBLISHABLE_KEY') ||
  getEnv('SUPABASE_ANON_KEY');
const supabaseAnonKey = (
  rawKey &&
  typeof rawKey === 'string' &&
  rawKey.length > 20 &&
  !rawKey.includes('placeholder') &&
  !rawKey.includes(LEGACY_SUPABASE_REF)
)
  ? rawKey.trim()
  : DEFAULT_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = (): boolean => {
  return Boolean(
    supabaseUrl && 
    typeof supabaseUrl === 'string' && 
    supabaseUrl.startsWith('http') && 
    !supabaseUrl.includes('placeholder-project.supabase.co') &&
    supabaseAnonKey && 
    typeof supabaseAnonKey === 'string' && 
    supabaseAnonKey.length > 20 && 
    !supabaseAnonKey.includes('placeholder')
  );
};

let browserOfflineUntil = 0;

export const isBrowserSupabaseOffline = (): boolean => Date.now() < browserOfflineUntil;

const createBrowserOfflineResponse = () =>
  new Response(
    JSON.stringify({
      message: 'Database unreachable (offline fallback active)',
      code: 'OFFLINE',
      details: ''
    }),
    {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    }
  );

const safeBrowserFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  if (Date.now() < browserOfflineUntil) {
    return createBrowserOfflineResponse();
  }
  try {
    return await fetch(input, init);
  } catch {
    browserOfflineUntil = Date.now() + 60_000;
    return createBrowserOfflineResponse();
  }
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
  global: {
    fetch: safeBrowserFetch
  }
});


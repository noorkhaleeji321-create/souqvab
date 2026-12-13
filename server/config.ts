import crypto from 'crypto';
import dns from 'dns';
import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import { createClient } from '@supabase/supabase-js';
import { GoogleGenAI } from '@google/genai';

// Manually load .env variables into process.env (always override container defaults)
try {
  const envPath = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    for (const line of envContent.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx > 0) {
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        val = val.replace(/^['"]|['"]$/g, '');
        if (key && val) {
          process.env[key] = val;
        }
      }
    }
  }
} catch (e) {
  console.warn('Failed to load .env file manually:', e);
}

if (!process.env.ADMIN_SECRET_KEY) {
  console.warn('[Security Notice] ADMIN_SECRET_KEY environment variable is not explicitly set. System will verify admin credentials via encrypted Supabase storage or runtime configuration.');
}
export const ADMIN_SECRET_KEY = 
  process.env.ADMIN_SECRET_KEY || 
  process.env.ADMIN_PASSCODE || 
  process.env.ADMIN_KEY || 
  '';
export const otpStore = new Map<string, { code: string; expiresAt: number; attempts: number }>();

// Encryption helpers
const IV_LENGTH = 16;

const getKeyBuffer = () => {
  const secret = process.env.ENCRYPTION_KEY;
  if (!secret || secret.length < 16) {
    // Fallback key for missing ENCRYPTION_KEY
    return crypto.createHash('sha256').update(secret || 'aiwebcrafter-secure-encryption-key-32bytes').digest();
  }
  return crypto.createHash('sha256').update(secret).digest();
};

export const encrypt = (text: string) => {
  try {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-cbc', getKeyBuffer(), iv);
    let encrypted = cipher.update(text);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    return iv.toString('hex') + ':' + encrypted.toString('hex');
  } catch (e: any) {
    console.error('Encryption error:', e);
    throw new Error('Failed to encrypt data safely.');
  }
};

export const decrypt = (text: string) => {
  try {
    if (!text || typeof text !== 'string') return '';
    const textParts = text.split(':');
    if (textParts.length !== 2) {
      return text;
    }
    const iv = Buffer.from(textParts[0], 'hex');
    const encryptedText = Buffer.from(textParts[1], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', getKeyBuffer(), iv);
    let decrypted = decipher.update(encryptedText);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted.toString();
  } catch (e: any) {
    // Return empty string on invalid/old ciphertext to avoid exposing encrypted blobs
    return '';
  }
};

// Signed Server Session & Scoped Ticket Token Helpers (HMAC-SHA256)
const getSessionSigningKey = (): Buffer => {
  const rawSecret =
    process.env.JWT_SECRET ||
    process.env.ENCRYPTION_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.ADMIN_SECRET_KEY ||
    'souqvab-server-session-signing-fallback-key';
  return crypto.createHash('sha256').update(`session-hmac:${rawSecret}`).digest();
};

const signHmacPayload = (prefix: string, payloadObj: Record<string, any>): string => {
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSigningKey()).update(`${prefix}_${payloadB64}`).digest('base64url');
  return `${prefix}_${payloadB64}.${sig}`;
};

const verifyHmacPayload = (token: string, expectedPrefix: string): Record<string, any> | null => {
  try {
    if (!token || typeof token !== 'string') return null;
    const trimmed = token.trim();
    const prefixMarker = `${expectedPrefix}_`;
    if (!trimmed.startsWith(prefixMarker)) return null;
    const dotIdx = trimmed.indexOf('.');
    if (dotIdx <= prefixMarker.length) return null;

    const unsignedPart = trimmed.slice(0, dotIdx);
    const providedSig = trimmed.slice(dotIdx + 1);
    const payloadB64 = unsignedPart.slice(prefixMarker.length);
    if (!payloadB64 || !providedSig) return null;

    const expectedSig = crypto.createHmac('sha256', getSessionSigningKey()).update(unsignedPart).digest('base64url');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded !== 'object') return null;
    if (typeof decoded.exp === 'number' && Date.now() > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
};

export const issueUserSessionToken = (email: string, role: string = 'seller'): string => {
  const normalizedEmail = String(email || '').toLowerCase().trim();
  return signHmacPayload('usr', {
    email: normalizedEmail,
    role: String(role || 'seller').toLowerCase().trim(),
    iat: Date.now(),
    exp: Date.now() + 14 * 24 * 60 * 60 * 1000
  });
};

export const verifyUserSessionToken = (token: string): { email: string; role: string } | null => {
  const payload = verifyHmacPayload(token, 'usr');
  if (!payload || typeof payload.email !== 'string' || !payload.email.includes('@')) {
    return null;
  }
  return {
    email: payload.email.toLowerCase().trim(),
    role: String(payload.role || 'seller').toLowerCase().trim()
  };
};

export const issueGuestTicketToken = (ticketId: string, senderEmail: string): string => {
  return signHmacPayload('tkt', {
    ticketId: String(ticketId || '').trim(),
    senderEmail: String(senderEmail || '').toLowerCase().trim(),
    iat: Date.now(),
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000
  });
};

export const verifyGuestTicketToken = (token: string): { ticketId: string; senderEmail: string } | null => {
  const payload = verifyHmacPayload(token, 'tkt');
  if (!payload || typeof payload.ticketId !== 'string' || typeof payload.senderEmail !== 'string') {
    return null;
  }
  return {
    ticketId: payload.ticketId.trim(),
    senderEmail: payload.senderEmail.toLowerCase().trim()
  };
};

export const getEmailTransporter = () => {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  if (!user || !pass) {
    console.warn('EMAIL_USER or EMAIL_PASS not set in environment variables.');
    return null;
  }
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: user.trim(),
      pass: pass.trim().replace(/\s+/g, '')
    }
  });
};

export const getEmailTransporterAsync = async (): Promise<{ transporter: nodemailer.Transporter; user: string } | null> => {
  let user = process.env.EMAIL_USER || '';
  let pass = process.env.EMAIL_PASS || '';
  if (!user || !pass) {
    try {
      const { getDecryptedBotConfig } = await import('./routes/botRoutes.js');
      const fraudCfg = await getDecryptedBotConfig('fraud');
      if (fraudCfg) {
        user = user || fraudCfg.emailUser || '';
        pass = pass || fraudCfg.emailPass || '';
      }
    } catch {}
  }
  if (!user || !pass) {
    return null;
  }
  return {
    user: user.trim(),
    transporter: nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: user.trim(),
        pass: pass.trim().replace(/\s+/g, '')
      }
    })
  };
};

const DEFAULT_SUPABASE_URL = 'https://eiddqppbdjkupzrfnfdd.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_sZjQOQzIVCZnBZodD_kV2Q_0p9XgqSn';
const LEGACY_SUPABASE_REF = 'uledrrvjqkllfcgodzoy';

const SUPABASE_CHECK_TTL_MS = 60_000;
let supabaseAvailabilityCache: { url: string; available: boolean; checkedAt: number } | null = null;

export const resolveSupabaseUrl = (): string => {
  const rawServerUrl = 
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL || 
    process.env.VITE_SUPABASE_URL || 
    process.env.PUBLIC_SUPABASE_URL;

  return (
    rawServerUrl &&
    typeof rawServerUrl === 'string' &&
    rawServerUrl.startsWith('http') &&
    !rawServerUrl.includes('test') &&
    !rawServerUrl.includes(LEGACY_SUPABASE_REF)
  )
    ? rawServerUrl.trim()
    : DEFAULT_SUPABASE_URL;
};

export const resolveSupabaseAnonKey = (): string => {
  const publishable =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY;

  if (publishable && publishable.trim().length > 20 && !publishable.includes(LEGACY_SUPABASE_REF)) {
    return publishable.trim();
  }
  return DEFAULT_SUPABASE_PUBLISHABLE_KEY;
};

export const isSupabaseNetworkError = (err: any): boolean => {
  if (!err) return false;
  if (typeof err === 'string') {
    const upper = err.toUpperCase();
    return upper.includes('OFFLINE') || upper.includes('ENOTFOUND') || upper.includes('EAI_AGAIN') || upper.includes('FETCH FAILED') || upper.includes('ECONNREFUSED') || upper.includes('ETIMEDOUT');
  }
  const code = String(err.code || err.cause?.code || '').toUpperCase();
  if (['OFFLINE', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT'].includes(code)) {
    return true;
  }
  const combined = `${err.message || ''} ${err.details || ''} ${err.hint || ''} ${err.cause?.message || ''}`.toUpperCase();
  return (
    combined.includes('OFFLINE') ||
    combined.includes('ENOTFOUND') ||
    combined.includes('EAI_AGAIN') ||
    combined.includes('ECONNREFUSED') ||
    combined.includes('ETIMEDOUT') ||
    combined.includes('FETCH FAILED') ||
    combined.includes('FAILED TO FETCH') ||
    combined.includes('DATABASE UNREACHABLE')
  );
};

export const markSupabaseUnavailable = (err?: any, url?: string) => {
  const targetUrl = url || resolveSupabaseUrl();
  if (!err || isSupabaseNetworkError(err)) {
    supabaseAvailabilityCache = {
      url: targetUrl,
      available: false,
      checkedAt: Date.now()
    };
  }
};

export const checkSupabaseAvailability = async (): Promise<boolean> => {
  const url = resolveSupabaseUrl();
  return Boolean(url && url.startsWith('http'));
};

const createOfflineResponse = () =>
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

// Initialize Supabase Server Client safely
export const getServerSupabase = () => {
  const supabaseUrl = resolveSupabaseUrl();

  const resolveServerSupabaseKey = (): string => {
    let envServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!envServiceKey || envServiceKey.includes(LEGACY_SUPABASE_REF) || envServiceKey.length < 20) {
      try {
        const envPath = path.resolve(process.cwd(), '.env');
        if (fs.existsSync(envPath)) {
          const content = fs.readFileSync(envPath, 'utf8');
          for (const line of content.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (trimmed.startsWith('SUPABASE_SERVICE_ROLE_KEY=')) {
              const raw = trimmed.slice('SUPABASE_SERVICE_ROLE_KEY='.length).trim().replace(/^['"]|['"]$/g, '');
              if (raw && raw.length > 20 && !raw.includes(LEGACY_SUPABASE_REF)) {
                envServiceKey = raw;
                process.env.SUPABASE_SERVICE_ROLE_KEY = raw;
                break;
              }
            }
          }
        }
      } catch {}
    }

    if (envServiceKey && envServiceKey.trim().length > 20) {
      const trimmed = envServiceKey.trim();
      if (trimmed.startsWith('sb_secret_')) {
        return trimmed;
      }
      try {
        const parts = trimmed.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
          if (payload && payload.ref !== LEGACY_SUPABASE_REF && payload.role === 'service_role') {
            return trimmed;
          }
        }
      } catch {
        // invalid jwt format, ignore
      }
    }

    const publishable =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_ANON_KEY;

    if (publishable && publishable.trim().length > 20 && !publishable.includes(LEGACY_SUPABASE_REF)) {
      return publishable.trim();
    }

    return DEFAULT_SUPABASE_PUBLISHABLE_KEY;
  };

  const supabaseKey = resolveServerSupabaseKey();

  if (supabaseUrl && supabaseKey) {
    try {
      const safeSupabaseFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const reachable = await checkSupabaseAvailability();
        if (!reachable) {
          return createOfflineResponse();
        }
        try {
          return await fetch(input, init);
        } catch (err: any) {
          if (isSupabaseNetworkError(err)) {
            markSupabaseUnavailable(err, supabaseUrl);
            return createOfflineResponse();
          }
          throw err;
        }
      };

      return createClient(supabaseUrl, supabaseKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        },
        global: {
          fetch: safeSupabaseFetch
        }
      });
    } catch (e) {
      console.warn('Warning: Could not initialize serverSupabase client:', e);
      return null;
    }
  }
  return null;
};

export const serverSupabase = getServerSupabase();

// Lazy initialize Gemini Client
export const getAiClient = () => {
  const apiKey = 
    process.env.GEMINI_API_KEY || 
    process.env.VITE_GEMINI_API_KEY || 
    process.env.VITE_PUBLIC_GEMINI_API_KEY || 
    process.env.NEXT_PUBLIC_GEMINI_API_KEY ||
    process.env.PUBLIC_GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("GEMINI_API_KEY environment variable is not set. Gemini features will be limited.");
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
};

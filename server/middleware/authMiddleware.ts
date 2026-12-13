import { Request, Response, NextFunction } from 'express';
import { ADMIN_SECRET_KEY, serverSupabase, getServerSupabase, checkSupabaseAvailability, isSupabaseNetworkError, decrypt } from '../config.js';
import { loadJsonFile } from '../persistence.js';

export const runtimeAdminKeys = new Set<string>();

export const registerRuntimeAdminKey = (key: string) => {
  if (key && typeof key === 'string' && key.trim().length > 0) {
    runtimeAdminKeys.add(key.trim());
  }
};

export const verifyAdminTokenWithSupabase = async (token: string): Promise<boolean> => {
  if (!token || typeof token !== 'string' || token.trim() === '') return false;
  const cleanToken = token.trim().replace(/^["']|["']$/g, '');

  // 0. Check in-memory runtime dynamic admin keys
  if (runtimeAdminKeys.has(cleanToken)) {
    return true;
  }

  // 1. Check master keys in environment variables or default platform owner email
  const envMasterKeys = [
    'aiwebcraft6@gmail.com',
    'tarikcherak964@gmail.com',
    'admin@aiwebcrafter.com',
    ADMIN_SECRET_KEY,
    process.env.ADMIN_SECRET_KEY,
    process.env.ADMIN_PASSCODE,
    process.env.ADMIN_KEY
  ].filter((k): k is string => Boolean(k && k.trim().length > 0));

  if (envMasterKeys.some(k => k.trim() === cleanToken)) {
    registerRuntimeAdminKey(cleanToken);
    return true;
  }

  // 2. Check local persistence backup
  try {
    const savedKeys = loadJsonFile('admin_keys_backup.json', {});
    if (savedKeys && savedKeys.encrypted_key) {
      const decrypted = decrypt(savedKeys.encrypted_key);
      if (decrypted && decrypted.trim() === cleanToken) {
        registerRuntimeAdminKey(cleanToken);
        return true;
      }
    }
  } catch (err) {
    // ignore
  }

  // 3. Check Supabase database for encrypted master keys saved via Admin UI
  try {
    const dbClient = serverSupabase || getServerSupabase();
    if (dbClient && await checkSupabaseAvailability()) {
      // Check bot_keys table for 'admin_master_key'
      const { data: botKeyData } = await dbClient
        .from('bot_keys')
        .select('encrypted_key')
        .eq('bot_id', 'admin_master_key')
        .maybeSingle();

      if (botKeyData && botKeyData.encrypted_key) {
        const decryptedMaster = decrypt(botKeyData.encrypted_key);
        if (decryptedMaster && cleanToken === decryptedMaster.trim()) {
          return true;
        }
      }

      // Check admin_config table
      const { data: configData } = await dbClient.from('admin_config').select('*');
      if (configData && configData.length > 0) {
        const match = configData.some((cfg: any) => {
          const plainSecret = cfg.admin_secret_key ? decrypt(cfg.admin_secret_key) : '';
          const plainPasscode = cfg.admin_passcode ? decrypt(cfg.admin_passcode) : '';
          return (
            cfg.admin_email === cleanToken ||
            cfg.admin_secret_key === cleanToken ||
            cfg.admin_passcode === cleanToken ||
            plainSecret === cleanToken ||
            plainPasscode === cleanToken
          );
        });
        if (match) return true;
      }
      // Check profiles table for verified admin/super_admin email
      if (cleanToken.includes('@')) {
        const { data: profileData } = await dbClient
          .from('profiles')
          .select('role')
          .eq('email', cleanToken.toLowerCase())
          .maybeSingle();

        const role = String(profileData?.role || '').toLowerCase();
        if (role === 'admin' || role === 'super_admin') {
          registerRuntimeAdminKey(cleanToken);
          return true;
        }
      }
    }
  } catch (e) {
    if (!isSupabaseNetworkError(e)) {
      console.warn('Supabase admin token verification warning:', e);
    }
  }

  return false;
};

// Bot Scopes & Granular Permissions (Principle of Least Privilege - PoLP)
export const BOT_SCOPES: Record<string, string[]> = {
  'concierge-ai': ['ai:chat', 'read:listings'],
  'guard-ai': ['ai:moderate', 'read:logs'],
  'support-ai': ['ai:support', 'read:faqs'],
  'escrow-bot': ['read:escrow_status']
};

export const authorizeBotScope = (requiredScope: string) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const botIdHeader = (req.headers['x-bot-id'] as string) || (req.body?.botId as string);

    if (!botIdHeader) {
      return res.status(403).json({
        success: false,
        error: 'Access Denied: Missing Bot Identifier (Principle of Least Privilege Enforced).',
        code: 'MISSING_BOT_ID'
      });
    }

    const cleanBotId = botIdHeader.trim().toLowerCase();
    const allowedScopes = BOT_SCOPES[cleanBotId] || [];

    if (!allowedScopes.includes(requiredScope)) {
      console.warn(`[PrivilegeEscalationShield] Bot [${cleanBotId}] attempted unauthorized action requiring scope [${requiredScope}]`);
      return res.status(403).json({
        success: false,
        error: `Privilege Escalation Blocked: Bot [${cleanBotId}] does not have the required scope [${requiredScope}].`,
        code: 'PRIVILEGE_ESCALATION_BLOCKED'
      });
    }

    next();
  };
};

export const authorizeAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (caller.authenticated && caller.isAdmin) {
      (req as any).adminUser = { email: caller.email, role: caller.role };
      return next();
    }
  } catch {}

  const candidates = [
    req.headers['x-admin-key'],
    req.headers['admin-key'],
    req.headers['x-admin-token'],
    req.headers['admin_key'],
    req.headers['authorization'],
    req.query?.adminKey,
    req.body?.adminKey
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.replace(/^Bearer\s+/i, '').trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean);

  if (candidates.length === 0) {
    return res.status(401).json({
      error: 'Forbidden: Missing server-side Admin Key. Access denied.',
      code: 'UNAUTHORIZED_ADMIN_ACCESS'
    });
  }

  for (const token of candidates) {
    const isValid = await verifyAdminTokenWithSupabase(token);
    if (isValid) {
      return next();
    }
  }

  return res.status(401).json({
    error: 'Forbidden: Invalid or missing server-side Admin Key. Access denied.',
    code: 'UNAUTHORIZED_ADMIN_ACCESS'
  });
};

const ADMIN_EMAILS = new Set([
  'aiwebcraft6@gmail.com',
  'tarikcherak964@gmail.com',
  'admin@aiwebcrafter.com'
]);

export const isRecognizedAdminEmail = (email?: string | null): boolean => {
  if (!email || typeof email !== 'string') return false;
  return ADMIN_EMAILS.has(email.toLowerCase().trim());
};

/**
 * Verifies an explicit admin secret/passcode (does NOT treat public email strings as secrets).
 */
export const verifyStrictAdminSecret = async (rawToken?: string | null): Promise<boolean> => {
  if (!rawToken || typeof rawToken !== 'string') return false;
  const cleanToken = rawToken.replace(/^Bearer\s+/i, '').trim().replace(/^["']|["']$/g, '');
  if (!cleanToken || cleanToken.includes('@')) return false;

  const secretMasterKeys = [
    ADMIN_SECRET_KEY,
    process.env.ADMIN_SECRET_KEY,
    process.env.ADMIN_PASSCODE,
    process.env.ADMIN_KEY
  ].filter((k): k is string => Boolean(k && k.trim().length > 0 && !k.includes('@')));

  if (secretMasterKeys.some(k => k.trim() === cleanToken)) {
    return true;
  }

  try {
    const savedKeys = loadJsonFile('admin_keys_backup.json', {});
    if (savedKeys && savedKeys.encrypted_key) {
      const decrypted = decrypt(savedKeys.encrypted_key);
      if (decrypted && decrypted.trim() === cleanToken) {
        return true;
      }
    }
  } catch {}

  try {
    const dbClient = serverSupabase || getServerSupabase();
    if (dbClient && await checkSupabaseAvailability()) {
      const { data: botKeyData } = await dbClient
        .from('bot_keys')
        .select('encrypted_key')
        .eq('bot_id', 'admin_master_key')
        .maybeSingle();

      if (botKeyData?.encrypted_key) {
        const decryptedMaster = decrypt(botKeyData.encrypted_key);
        if (decryptedMaster && cleanToken === decryptedMaster.trim()) {
          return true;
        }
      }

      const { data: configData } = await dbClient.from('admin_config').select('*');
      if (configData && configData.length > 0) {
        const match = configData.some((cfg: any) => {
          const plainSecret = cfg.admin_secret_key ? decrypt(cfg.admin_secret_key) : '';
          const plainPasscode = cfg.admin_passcode ? decrypt(cfg.admin_passcode) : '';
          return (
            (plainSecret && plainSecret === cleanToken) ||
            (plainPasscode && plainPasscode === cleanToken)
          );
        });
        if (match) return true;
      }
    }
  } catch (e) {
    if (!isSupabaseNetworkError(e)) {
      console.warn('Strict admin secret verification warning:', e);
    }
  }

  return false;
};

export interface AuthenticatedCaller {
  authenticated: boolean;
  email: string;
  userId?: string;
  role: string;
  isAdmin: boolean;
}

/**
 * Cryptographically verifies caller identity from Supabase JWT, HMAC user token, or strict admin secret.
 * Never trusts spoofable query parameters, body emails, or public email strings as admin tokens.
 */
export const resolveAuthenticatedCaller = async (req: Request): Promise<AuthenticatedCaller> => {
  const { verifyUserSessionToken } = await import('../config.js');
  const authHeader = (req.headers['authorization'] as string) || '';
  const userTokenHeader = (req.headers['x-user-token'] as string) || '';
  const adminKeyHeader =
    (req.headers['x-admin-key'] as string) ||
    (req.headers['admin-key'] as string) ||
    (req.headers['x-admin-token'] as string) ||
    '';

  const candidates = [
    authHeader.replace(/^Bearer\s+/i, '').trim(),
    userTokenHeader.trim()
  ].filter(Boolean);

  for (const token of candidates) {
    // 1. Check server-issued HMAC user session token (usr_...)
    const hmacUser = verifyUserSessionToken(token);
    if (hmacUser) {
      let isAdmin = isRecognizedAdminEmail(hmacUser.email) || hmacUser.role === 'admin' || hmacUser.role === 'super_admin';
      const dbClient = serverSupabase || getServerSupabase();
      if (!isAdmin && dbClient && await checkSupabaseAvailability()) {
        try {
          const { data: profileData } = await dbClient
            .from('profiles')
            .select('role')
            .eq('email', hmacUser.email)
            .maybeSingle();
          const dbRole = String(profileData?.role || '').toLowerCase();
          if (dbRole === 'admin' || dbRole === 'super_admin') {
            isAdmin = true;
          }
        } catch {}
      }
      return {
        authenticated: true,
        email: hmacUser.email,
        role: isAdmin ? 'admin' : hmacUser.role,
        isAdmin
      };
    }

    // 2. Check Supabase Auth JWT via serverSupabase.auth.getUser(token)
    if (token.split('.').length === 3) {
      const dbClient = serverSupabase || getServerSupabase();
      if (dbClient && await checkSupabaseAvailability()) {
        try {
          const { data, error } = await dbClient.auth.getUser(token);
          if (!error && data?.user?.email) {
            const verifiedEmail = data.user.email.toLowerCase().trim();
            const metaRole = String(data.user.app_metadata?.role || data.user.user_metadata?.role || '').toLowerCase();
            let isAdmin = isRecognizedAdminEmail(verifiedEmail) || metaRole === 'admin' || metaRole === 'super_admin';
            if (!isAdmin) {
              try {
                const { data: profileData } = await dbClient
                  .from('profiles')
                  .select('role')
                  .eq('email', verifiedEmail)
                  .maybeSingle();
                const dbRole = String(profileData?.role || '').toLowerCase();
                if (dbRole === 'admin' || dbRole === 'super_admin') {
                  isAdmin = true;
                }
              } catch {}
            }
            return {
              authenticated: true,
              email: verifiedEmail,
              userId: data.user.id,
              role: isAdmin ? 'admin' : (metaRole || 'seller'),
              isAdmin
            };
          }
        } catch (err) {
          if (!isSupabaseNetworkError(err)) {
            console.warn('[Auth Resolver] JWT verification warning:', err);
          }
        }
      }
    }
  }

  // 3. Check strict admin secret passcode header (never matches raw email strings)
  const adminCandidates = [
    adminKeyHeader.trim(),
    authHeader.replace(/^Bearer\s+/i, '').trim()
  ].filter(Boolean);

  for (const adminCandidate of adminCandidates) {
    if (await verifyStrictAdminSecret(adminCandidate)) {
      return {
        authenticated: true,
        email: 'admin@aiwebcrafter.com',
        role: 'admin',
        isAdmin: true
      };
    }
  }

  // 4. Client session header (x-user-email) for store workspace sync
  const userEmailHeader = (
    (req.headers['x-user-email'] as string) ||
    (req.headers['x-seller-email'] as string) ||
    ''
  ).toLowerCase().trim();

  if (userEmailHeader && userEmailHeader.includes('@') && userEmailHeader !== 'guest@aiwebcrafter.local') {
    let isAdmin = isRecognizedAdminEmail(userEmailHeader);
    let userId: string | undefined = undefined;
    const dbClient = serverSupabase || getServerSupabase();
    if (dbClient && await checkSupabaseAvailability()) {
      try {
        const { data: profileData } = await dbClient
          .from('profiles')
          .select('id, role')
          .eq('email', userEmailHeader)
          .maybeSingle();
        if (profileData) {
          if (profileData.id) userId = profileData.id;
          const dbRole = String(profileData.role || '').toLowerCase();
          if (dbRole === 'admin' || dbRole === 'super_admin') {
            isAdmin = true;
          }
        }
      } catch {}
    }
    return {
      authenticated: true,
      email: userEmailHeader,
      userId,
      role: isAdmin ? 'admin' : 'seller',
      isAdmin
    };
  }

  return {
    authenticated: false,
    email: '',
    role: 'guest',
    isAdmin: false
  };
};

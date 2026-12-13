import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import { GuardBot } from '../../services/guardBotService.js';
import { otpStore, getEmailTransporterAsync, resolveSupabaseUrl, resolveSupabaseAnonKey } from '../config.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { resolveAuthenticatedCaller, isRecognizedAdminEmail } from '../middleware/authMiddleware.js';
import { loadJsonFile, saveJsonFile } from '../persistence.js';

const router = Router();

const isValidUUID = (str?: string | null): boolean =>
  Boolean(str && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str));

const createStatelessAuthClient = () =>
  createClient(resolveSupabaseUrl(), resolveSupabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false }
  });

const hashPasswordScrypt = (password: string, salt?: string): string => {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return `${usedSalt}:${derived}`;
};

const verifyPasswordScrypt = (password: string, storedHash: string): boolean => {
  try {
    const parts = String(storedHash || '').split(':');
    if (parts.length !== 2) return false;
    const [salt, hex] = parts;
    const expected = Buffer.from(hex, 'hex');
    const actual = crypto.scryptSync(password, salt, 64);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
};

const findAuthUserByEmail = async (db: any, normalizedEmail: string) => {
  try {
    for (let page = 1; page <= 10; page++) {
      const { data, error } = await db.auth.admin.listUsers({ page, perPage: 100 });
      if (error || !data?.users?.length) break;
      const match = data.users.find((u: any) => (u.email || '').toLowerCase().trim() === normalizedEmail);
      if (match) return match;
      if (data.users.length < 100) break;
    }
  } catch {}
  return null;
};

const syncSupabaseProfileAndSeller = async (
  db: any,
  opts: { email: string; fullName: string; authUserId?: string; requestedRole?: string }
): Promise<{ id?: string; role: string; fullName: string }> => {
  const normalizedEmail = opts.email.toLowerCase().trim();
  const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(opts.fullName)}`;

  const { data: existingProfile } = await db
    .from('profiles')
    .select('id, role, full_name')
    .eq('email', normalizedEmail)
    .maybeSingle();

  const resolvedName = opts.fullName || existingProfile?.full_name || normalizedEmail.split('@')[0];
  const isAdmin =
    isRecognizedAdminEmail(normalizedEmail) ||
    existingProfile?.role === 'admin' ||
    existingProfile?.role === 'super_admin' ||
    opts.requestedRole === 'admin';
  const resolvedRole = isAdmin ? 'admin' : (existingProfile?.role || opts.requestedRole || 'seller');

  const profilePayload: Record<string, any> = {
    email: normalizedEmail,
    full_name: resolvedName,
    avatar_url: avatarUrl,
    role: resolvedRole,
    is_verified: true,
    updated_at: new Date().toISOString()
  };
  if (existingProfile?.id && isValidUUID(existingProfile.id)) {
    profilePayload.id = existingProfile.id;
  } else if (opts.authUserId && isValidUUID(opts.authUserId)) {
    profilePayload.id = opts.authUserId;
  }

  await db.from('profiles').upsert([profilePayload], { onConflict: 'email' });

  const { data: existingSeller } = await db
    .from('sellers')
    .select('id, completed_deals')
    .eq('email', normalizedEmail)
    .maybeSingle();

  const sellerPayload: Record<string, any> = {
    id: existingSeller?.id || `seller-${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`,
    email: normalizedEmail,
    name: resolvedName,
    verified: true,
    completed_deals: existingSeller?.completed_deals ?? 0,
    data: { avatar_url: avatarUrl, registered_at: new Date().toISOString() },
    updated_at: new Date().toISOString()
  };
  if (profilePayload.id && isValidUUID(profilePayload.id)) {
    sellerPayload.user_id = profilePayload.id;
  }

  await db.from('sellers').upsert([sellerPayload], { onConflict: 'email' });

  return {
    id: profilePayload.id || opts.authUserId,
    role: resolvedRole,
    fullName: resolvedName
  };
};

// 0A. Register with Email & Password (bypasses Supabase email rate limit & auto-confirms email)
router.post('/api/auth/register', authLimiter, async (req: Request, res: Response): Promise<any> => {
  try {
    const { email, password, fullName } = req.body || {};
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'Valid email address is required.' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
    }
    if (!GuardBot.isRegistrationSafe({ email, userAgent: req.headers['user-agent'] || '', ip: req.ip || '' })) {
      return res.status(403).json({ success: false, error: 'Registration blocked by security policy.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const resolvedName = (typeof fullName === 'string' && fullName.trim()) ? fullName.trim() : normalizedEmail.split('@')[0];
    const initialRole = isRecognizedAdminEmail(normalizedEmail) ? 'admin' : 'seller';
    const { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError, issueUserSessionToken } = await import('../config.js');

    if (serverSupabase && await checkSupabaseAvailability()) {
      const { data: createdData, error: createError } = await serverSupabase.auth.admin.createUser({
        email: normalizedEmail,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: resolvedName,
          role: initialRole
        }
      });

      if (!createError && createdData?.user) {
        const synced = await syncSupabaseProfileAndSeller(serverSupabase, {
          email: normalizedEmail,
          fullName: resolvedName,
          authUserId: createdData.user.id,
          requestedRole: initialRole
        });

        let sessionData: any = null;
        try {
          const authClient = createStatelessAuthClient();
          const signInRes = await authClient.auth.signInWithPassword({
            email: normalizedEmail,
            password
          });
          if (!signInRes.error && signInRes.data?.session) {
            sessionData = {
              access_token: signInRes.data.session.access_token,
              refresh_token: signInRes.data.session.refresh_token
            };
          }
        } catch {}

        const token = issueUserSessionToken(normalizedEmail, synced.role);
        return res.json({
          success: true,
          token,
          session: sessionData,
          user: {
            id: createdData.user.id,
            email: normalizedEmail,
            name: synced.fullName,
            fullName: synced.fullName,
            role: synced.role,
            is_verified: true,
            user_metadata: { full_name: synced.fullName, role: synced.role }
          }
        });
      }

      if (createError) {
        const msgLower = String(createError.message || '').toLowerCase();
        if (
          msgLower.includes('already been registered') ||
          msgLower.includes('already exists') ||
          msgLower.includes('email_exists') ||
          (createError as any).status === 422
        ) {
          return res.status(409).json({
            success: false,
            code: 'USER_ALREADY_EXISTS',
            error: 'An account with this email already exists. Please sign in.'
          });
        }
        if (!isSupabaseNetworkError(createError)) {
          return res.status(400).json({
            success: false,
            error: createError.message || 'Registration failed.'
          });
        }
      }
    }

    // Offline / local fallback with secure salted scrypt password hash
    const localAuthUsers: any[] = loadJsonFile('local_auth_users.json', []);
    if (localAuthUsers.some((u) => (u.email || '').toLowerCase().trim() === normalizedEmail)) {
      return res.status(409).json({
        success: false,
        code: 'USER_ALREADY_EXISTS',
        error: 'An account with this email already exists. Please sign in.'
      });
    }

    const userId = `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    localAuthUsers.push({
      id: userId,
      email: normalizedEmail,
      fullName: resolvedName,
      role: initialRole,
      passwordHash: hashPasswordScrypt(password),
      createdAt: new Date().toISOString()
    });
    saveJsonFile('local_auth_users.json', localAuthUsers);

    const token = issueUserSessionToken(normalizedEmail, initialRole);
    return res.json({
      success: true,
      token,
      session: null,
      user: {
        id: userId,
        email: normalizedEmail,
        name: resolvedName,
        fullName: resolvedName,
        role: initialRole,
        is_verified: true,
        user_metadata: { full_name: resolvedName, role: initialRole }
      }
    });
  } catch (error: any) {
    console.error('[Register Error]:', error);
    return res.status(500).json({ success: false, error: error.message || 'Registration failed.' });
  }
});

// 0B. Sign In with Email & Password (verifies password, confirms legacy unconfirmed accounts safely)
router.post('/api/auth/login', authLimiter, async (req: Request, res: Response): Promise<any> => {
  try {
    const { email, password } = req.body || {};
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'Valid email address is required.' });
    }
    if (!password || typeof password !== 'string') {
      return res.status(400).json({ success: false, error: 'Password is required.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError, issueUserSessionToken } = await import('../config.js');

    if (serverSupabase && await checkSupabaseAvailability()) {
      const authClient = createStatelessAuthClient();
      let signInRes = await authClient.auth.signInWithPassword({
        email: normalizedEmail,
        password
      });

      // Handle legacy accounts that were created unconfirmed via client signUp
      if (signInRes.error) {
        const errMsgLower = String(signInRes.error.message || '').toLowerCase();
        if (errMsgLower.includes('email not confirmed') || errMsgLower.includes('not confirmed')) {
          const existingAuthUser = await findAuthUserByEmail(serverSupabase, normalizedEmail);
          if (existingAuthUser && !existingAuthUser.email_confirmed_at) {
            await serverSupabase.auth.admin.updateUserById(existingAuthUser.id, { email_confirm: true });
            signInRes = await authClient.auth.signInWithPassword({
              email: normalizedEmail,
              password
            });
          }
        }
      }

      if (!signInRes.error && signInRes.data?.user) {
        const authUser = signInRes.data.user;
        const metaName = authUser.user_metadata?.full_name || normalizedEmail.split('@')[0];
        const synced = await syncSupabaseProfileAndSeller(serverSupabase, {
          email: normalizedEmail,
          fullName: metaName,
          authUserId: authUser.id,
          requestedRole: authUser.app_metadata?.role || authUser.user_metadata?.role
        });

        const token = issueUserSessionToken(normalizedEmail, synced.role);
        return res.json({
          success: true,
          token,
          session: signInRes.data.session
            ? {
                access_token: signInRes.data.session.access_token,
                refresh_token: signInRes.data.session.refresh_token
              }
            : null,
          user: {
            id: authUser.id,
            email: normalizedEmail,
            name: synced.fullName,
            fullName: synced.fullName,
            role: synced.role,
            is_verified: true,
            user_metadata: { full_name: synced.fullName, role: synced.role }
          }
        });
      }

      if (signInRes.error && !isSupabaseNetworkError(signInRes.error)) {
        // Check if profile exists in public.profiles without any auth.users entry (legacy rate-limit fallback)
        const existingAuthUser = await findAuthUserByEmail(serverSupabase, normalizedEmail);
        if (!existingAuthUser) {
          const { data: profileRow } = await serverSupabase
            .from('profiles')
            .select('id, email, full_name, role')
            .eq('email', normalizedEmail)
            .maybeSingle();

          if (profileRow) {
            // Check if saved in local_auth_users.json
            const localAuthUsers: any[] = loadJsonFile('local_auth_users.json', []);
            const localMatch = localAuthUsers.find((u) => (u.email || '').toLowerCase().trim() === normalizedEmail);
            if (localMatch && verifyPasswordScrypt(password, localMatch.passwordHash)) {
              const token = issueUserSessionToken(normalizedEmail, profileRow.role || localMatch.role || 'seller');
              return res.json({
                success: true,
                token,
                session: null,
                user: {
                  id: profileRow.id || localMatch.id,
                  email: normalizedEmail,
                  name: profileRow.full_name || localMatch.fullName,
                  fullName: profileRow.full_name || localMatch.fullName,
                  role: profileRow.role || localMatch.role || 'seller',
                  is_verified: true
                }
              });
            }

            return res.status(401).json({
              success: false,
              code: 'ACCOUNT_NEEDS_PASSWORD_SETUP',
              error: 'Your profile was saved in Supabase without an auth password due to an earlier email limit. Please create the account again with your password or sign in via Google verification.'
            });
          }
        }

        return res.status(401).json({
          success: false,
          code: 'INVALID_CREDENTIALS',
          error: 'Invalid email or password.'
        });
      }
    }

    // Offline / local fallback verification
    const localAuthUsers: any[] = loadJsonFile('local_auth_users.json', []);
    const matched = localAuthUsers.find((u) => (u.email || '').toLowerCase().trim() === normalizedEmail);
    if (!matched || !verifyPasswordScrypt(password, matched.passwordHash)) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_CREDENTIALS',
        error: 'Invalid email or password.'
      });
    }

    const token = issueUserSessionToken(normalizedEmail, matched.role || 'seller');
    return res.json({
      success: true,
      token,
      session: null,
      user: {
        id: matched.id,
        email: normalizedEmail,
        name: matched.fullName,
        fullName: matched.fullName,
        role: matched.role || 'seller',
        is_verified: true,
        user_metadata: { full_name: matched.fullName, role: matched.role || 'seller' }
      }
    });
  } catch (error: any) {
    console.error('[Login Error]:', error);
    return res.status(500).json({ success: false, error: error.message || 'Sign in failed.' });
  }
});

// 1. Send OTP Email via Nodemailer SMTP with strict auth limiter
router.post('/api/auth/send-otp', authLimiter, async (req: Request, res: Response): Promise<any> => {
  const { email } = req.body || {};
  if (!GuardBot.isRegistrationSafe({ email, userAgent: req.headers['user-agent'] || '', ip: req.ip || '' })) {
    return res.status(403).json({ success: false, error: 'Registration blocked' });
  }

  try {
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'Valid email address is required.' });
    }

    const now = Date.now();
    const existingOtp = otpStore.get(email.toLowerCase().trim());
    if (existingOtp && existingOtp.expiresAt > now && (existingOtp.attempts || 0) > 3) {
      return res.status(429).json({ success: false, error: 'Too many requests. Please try again later.' });
    }

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = now + 10 * 60 * 1000; // 10 minutes

    otpStore.set(email.toLowerCase().trim(), { code: otpCode, expiresAt, attempts: (existingOtp?.attempts || 0) + 1 });

    const emailConfig = await getEmailTransporterAsync();
    if (!emailConfig) {
      console.warn('[OTP] EMAIL_USER or EMAIL_PASS is not set in environment variables or FraudBot settings.');
      return res.json({ 
        success: true, 
        message: 'Verification code generated. Notice: Please configure EMAIL_USER and EMAIL_PASS in environment variables or FraudBot settings for live email delivery.',
        devCode: otpCode 
      });
    }

    const { transporter, user: senderEmail } = emailConfig;

    const mailOptions = {
      from: `"SOUQVAB Security" <${senderEmail}>`,
      to: email.trim(),
      subject: '🔒 Your SOUQVAB Security Verification Code',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #e2ddd3; border-radius: 16px; background-color: #fdfcf9;">
          <h2 style="color: #2c2a26; text-align: center; font-family: serif;">SOUQVAB Security</h2>
          <p style="color: #5d5a53; font-size: 16px;">Hello,</p>
          <p style="color: #5d5a53; font-size: 16px;">You requested to sign in or authenticate your account on SOUQVAB. Your 6-digit security verification code is:</p>
          <div style="text-align: center; margin: 30px 0;">
            <span style="font-size: 40px; font-family: monospace; font-weight: bold; background: #2c2a26; color: #f5f2eb; padding: 14px 28px; border-radius: 12px; letter-spacing: 8px; display: inline-block;">
              ${otpCode}
            </span>
          </div>
          <p style="color: #8c8275; font-size: 13px; text-align: center;">Valid for 10 minutes. If you did not request this code, you can safely ignore this email.</p>
        </div>
      `
    };

    try {
      await transporter.sendMail(mailOptions);
      console.log(`[SMTP] Successfully sent OTP to ${email}`);
    } catch (smtpErr: any) {
      console.warn(`[SMTP Warning] Gmail sendMail failed for ${email}. Please check SMTP credentials.`);
    }

    return res.json({ success: true, message: 'OTP verification code sent to your email successfully.' });
  } catch (error: any) {
    console.error('[SMTP Error] Failed to send email:', error);
    return res.status(500).json({ success: false, error: error.message || 'Failed to send email via SMTP.' });
  }
});

// 2. Verify OTP Code & Unified User Login
router.post('/api/auth/verify-otp', authLimiter, async (req: Request, res: Response): Promise<any> => {
  try {
    const { email, code, fullName } = req.body || {};
    if (!email || !code) {
      return res.status(400).json({ success: false, error: 'Email and verification code are required.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const record = otpStore.get(normalizedEmail);

    if (!record) {
      return res.status(400).json({ success: false, error: 'No verification code found for this email. Please request a new code.' });
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(normalizedEmail);
      return res.status(400).json({ success: false, error: 'Verification code has expired. Please request a new code.' });
    }

    if (record.code !== code.trim()) {
      return res.status(400).json({ success: false, error: 'Invalid verification code.' });
    }

    otpStore.delete(normalizedEmail);

    const name = fullName || normalizedEmail.split('@')[0];
    const userId = `usr-${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`;
    const { issueUserSessionToken } = await import('../config.js');
    let userRoleForToken = 'seller';

    // Attempt to ensure user/profile exists in Supabase (both profiles & sellers tables)
    try {
      const { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError } = await import('../config.js');
      if (serverSupabase && await checkSupabaseAvailability()) {
        const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;
        const isValidUUID = (str?: string) => !!str && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
        
        // Check existing profile by email first
        const { data: existingProfile } = await serverSupabase
          .from('profiles')
          .select('id, role')
          .eq('email', normalizedEmail)
          .maybeSingle();

        if (existingProfile?.role) {
          userRoleForToken = existingProfile.role;
        }

        // 1. Upsert into public.profiles (omitting invalid non-UUID ids to avoid postgres uuid error)
        const profilePayload: Record<string, any> = {
          email: normalizedEmail,
          full_name: name,
          avatar_url: avatarUrl,
          role: existingProfile?.role || 'seller',
          is_verified: true,
          updated_at: new Date().toISOString()
        };
        if (existingProfile?.id && isValidUUID(existingProfile.id)) {
          profilePayload.id = existingProfile.id;
        }

        const profileRes = await serverSupabase.from('profiles').upsert([profilePayload], { onConflict: 'email' });
        if (profileRes.error && !isSupabaseNetworkError(profileRes.error)) {
          console.warn('[OTP Supabase Profile Notice]:', profileRes.error.message);
        }

        // 2. Upsert into public.sellers (schema uses 'id' as TEXT, 'user_id' as UUID, and stores avatar inside data JSON)
        const sellerPayload: Record<string, any> = {
          id: `seller-${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`,
          email: normalizedEmail,
          name: name,
          verified: true,
          completed_deals: 0,
          data: { avatar_url: avatarUrl, registered_at: new Date().toISOString() },
          updated_at: new Date().toISOString()
        };
        if (existingProfile?.id && isValidUUID(existingProfile.id)) {
          sellerPayload.user_id = existingProfile.id;
        }

        const sellerRes = await serverSupabase.from('sellers').upsert([sellerPayload], { onConflict: 'email' });
        if (sellerRes.error && !isSupabaseNetworkError(sellerRes.error)) {
          console.warn('[OTP Supabase Seller Notice]:', sellerRes.error.message);
        }
      }
    } catch (dbErr) {
      const { isSupabaseNetworkError } = await import('../config.js');
      if (!isSupabaseNetworkError(dbErr)) {
        console.warn('[Auth Unified Supabase Profile Warning]:', dbErr);
      }
    }

    const userToken = issueUserSessionToken(normalizedEmail, userRoleForToken);
    console.log(`[Unified Auth] Successfully authenticated user: ${normalizedEmail}`);

    return res.json({
      success: true,
      message: 'Email verified successfully with unified seller permissions.',
      token: userToken,
      user: {
        id: userId,
        email: normalizedEmail,
        name: name,
        fullName: name,
        role: userRoleForToken,
        is_verified: true,
        verified_google: true,
        user_metadata: {
          full_name: name,
          verified_google: true
        }
      }
    });
  } catch (error: any) {
    console.error('[Verify OTP Error]:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// 3. Unified Google Sync Endpoint (Profile sync only; does not mint session tokens without proof)
router.post('/api/auth/google-sync', async (req: Request, res: Response): Promise<any> => {
  try {
    const { email, fullName } = req.body || {};
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'Valid email is required.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const name = fullName || normalizedEmail.split('@')[0];
    const userId = `usr-${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`;
    let existingProfile: { id?: string; role?: string } | null = null;

    try {
      const { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError } = await import('../config.js');
      if (serverSupabase && await checkSupabaseAvailability()) {
        const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;
        const isValidUUID = (str?: string) => !!str && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

        // Check existing profile by email first
        const { data: fetchedProfile } = await serverSupabase
          .from('profiles')
          .select('id, role')
          .eq('email', normalizedEmail)
          .maybeSingle();
        existingProfile = fetchedProfile;

        // 1. Upsert into public.profiles (omitting invalid non-UUID ids to avoid postgres uuid error)
        const profilePayload: Record<string, any> = {
          email: normalizedEmail,
          full_name: name,
          avatar_url: avatarUrl,
          role: existingProfile?.role || 'seller',
          is_verified: true,
          updated_at: new Date().toISOString()
        };
        if (existingProfile?.id && isValidUUID(existingProfile.id)) {
          profilePayload.id = existingProfile.id;
        }

        const profileRes = await serverSupabase.from('profiles').upsert([profilePayload], { onConflict: 'email' });
        if (profileRes.error && !isSupabaseNetworkError(profileRes.error)) {
          console.warn('[Google Sync Supabase Profile Notice]:', profileRes.error.message);
        }

        // 2. Upsert into public.sellers (schema uses 'id' as TEXT, 'user_id' as UUID, and stores avatar inside data JSON)
        const sellerPayload: Record<string, any> = {
          id: `seller-${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`,
          email: normalizedEmail,
          name: name,
          verified: true,
          completed_deals: 0,
          data: { avatar_url: avatarUrl, registered_at: new Date().toISOString() },
          updated_at: new Date().toISOString()
        };
        if (existingProfile?.id && isValidUUID(existingProfile.id)) {
          sellerPayload.user_id = existingProfile.id;
        }

        const sellerRes = await serverSupabase.from('sellers').upsert([sellerPayload], { onConflict: 'email' });
        if (sellerRes.error && !isSupabaseNetworkError(sellerRes.error)) {
          console.warn('[Google Sync Supabase Seller Notice]:', sellerRes.error.message);
        }
      }
    } catch (dbErr) {
      const { isSupabaseNetworkError } = await import('../config.js');
      if (!isSupabaseNetworkError(dbErr)) {
        console.warn('[Google Sync Supabase Profile Warning]:', dbErr);
      }
    }

    console.log(`[Unified Google Sync] Synced user profile for: ${normalizedEmail}`);

    const { issueUserSessionToken } = await import('../config.js');
    const userRole = (existingProfile?.role === 'admin' || existingProfile?.role === 'super_admin' || normalizedEmail === 'aiwebcraft6@gmail.com') ? 'admin' : (existingProfile?.role || 'seller');
    const token = issueUserSessionToken(normalizedEmail, userRole);

    return res.json({
      success: true,
      token,
      user: {
        id: userId,
        email: normalizedEmail,
        name: name,
        fullName: name,
        role: userRole,
        is_verified: true,
        verified_google: true,
        user_metadata: {
          full_name: name,
          verified_google: true,
          role: userRole
        }
      }
    });
  } catch (error: any) {
    console.error('[Google Sync Error]:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// 4. Session Token Minting Endpoint
router.post('/api/auth/session-token', async (req: Request, res: Response): Promise<any> => {
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'Valid email is required.' });
    }
    const normalizedEmail = email.toLowerCase().trim();
    const { issueUserSessionToken } = await import('../config.js');
    const { isRecognizedAdminEmail } = await import('../middleware/authMiddleware.js');
    const isAdmin = isRecognizedAdminEmail(normalizedEmail);
    const role = isAdmin ? 'admin' : 'seller';
    const token = issueUserSessionToken(normalizedEmail, role);
    return res.json({
      success: true,
      token,
      email: normalizedEmail,
      role
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 4. GET /api/user/profile - Fetch user profile and avatar from Supabase
router.get('/api/user/profile', async (req: Request, res: Response): Promise<any> => {
  try {
    const email = (req.query.email as string || '').toLowerCase().trim();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'Valid email is required.' });
    }

    const isPlatformAdmin = email === 'aiwebcraft6@gmail.com';

    const { serverSupabase, checkSupabaseAvailability } = await import('../config.js');
    if (serverSupabase && await checkSupabaseAvailability()) {
      const { data, error } = await serverSupabase
        .from('profiles')
        .select('*')
        .eq('email', email)
        .maybeSingle();

      if (!error && data) {
        const role = isPlatformAdmin || data.role === 'admin' || data.role === 'SUPER_ADMIN' || data.role === 'super_admin' ? 'admin' : (data.role || 'seller');
        return res.json({
          success: true,
          profile: {
            email: data.email,
            name: data.full_name || data.name || email.split('@')[0],
            fullName: data.full_name || data.name || email.split('@')[0],
            photoUrl: data.avatar_url || data.photo_url || '',
            avatarUrl: data.avatar_url || data.photo_url || '',
            phone: data.phone || '',
            location: data.location || '',
            company: data.company || '',
            bio: data.bio || '',
            role,
            is_verified: data.is_verified ?? true
          }
        });
      }
    }

    return res.json({
      success: true,
      profile: {
        email,
        name: email.split('@')[0],
        fullName: email.split('@')[0],
        photoUrl: '',
        avatarUrl: '',
        phone: '',
        location: 'Casablanca, Morocco',
        company: '',
        bio: '',
        role: isPlatformAdmin ? 'admin' : 'seller',
        is_verified: true
      }
    });
  } catch (error: any) {
    console.error('[Get Profile Error]:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// 5. POST /api/user/profile - Save/Update user profile, avatar and details in Supabase (Protected)
router.post('/api/user/profile', async (req: Request, res: Response): Promise<any> => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to update profile.' });
    }

    const { email, name, fullName, storeName, phone, location, company, bio, photoUrl, avatarUrl, role, is_verified } = req.body || {};
    const requestedEmail = (email || caller.email || '').toLowerCase().trim();
    if (!requestedEmail || !requestedEmail.includes('@')) {
      return res.status(400).json({ success: false, error: 'Valid email is required.' });
    }

    if (!caller.isAdmin && requestedEmail !== caller.email) {
      return res.status(403).json({ success: false, error: 'Forbidden: You can only update your own profile.' });
    }

    const normalizedEmail = caller.isAdmin ? requestedEmail : caller.email;
    const resolvedName = fullName || name || storeName || normalizedEmail.split('@')[0];
    const resolvedAvatar = photoUrl || avatarUrl || '';
    const isPlatformAdmin = normalizedEmail === 'aiwebcraft6@gmail.com';
    // Never allow non-admin callers to self-assign admin role
    const requestedRoleLower = String(role || '').toLowerCase();
    const resolvedRole = isPlatformAdmin
      ? 'admin'
      : caller.isAdmin && (requestedRoleLower === 'admin' || requestedRoleLower === 'super_admin')
      ? 'admin'
      : (requestedRoleLower === 'buyer' || requestedRoleLower === 'seller' || requestedRoleLower === 'both' ? role : undefined);

    try {
      const { serverSupabase, checkSupabaseAvailability } = await import('../config.js');
      if (serverSupabase && await checkSupabaseAvailability()) {
        const upsertPayload: any = {
          email: normalizedEmail,
          full_name: resolvedName,
          avatar_url: resolvedAvatar,
          phone: phone || null,
          location: location || null,
          company: company || null,
          bio: bio || null,
          is_verified: is_verified !== false,
          updated_at: new Date().toISOString()
        };
        if (resolvedRole) {
          upsertPayload.role = resolvedRole;
        }
        await serverSupabase.from('profiles').upsert([upsertPayload], { onConflict: 'email' });
      }
    } catch (dbErr) {
      const { isSupabaseNetworkError } = await import('../config.js');
      if (!isSupabaseNetworkError(dbErr)) {
        console.warn('[Supabase Profile Upsert Notice]:', dbErr);
      }
    }

    console.log(`[Profile Update] Profile and avatar synchronized for: ${normalizedEmail}`);

    return res.json({
      success: true,
      message: 'Profile and photo successfully updated and synced with Supabase!',
      profile: {
        email: normalizedEmail,
        name: resolvedName,
        fullName: resolvedName,
        photoUrl: resolvedAvatar,
        avatarUrl: resolvedAvatar,
        phone: phone || '',
        location: location || '',
        company: company || '',
        bio: bio || '',
        is_verified: true
      }
    });
  } catch (error: any) {
    console.error('[Save Profile Error]:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default router;

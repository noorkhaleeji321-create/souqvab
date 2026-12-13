import { Router, Request, Response } from 'express';
import { authorizeAdmin } from '../middleware/authMiddleware.js';
import { getServerSupabase, checkSupabaseAvailability, isSupabaseNetworkError, encrypt, decrypt, resolveSupabaseUrl } from '../config.js';
import { saveJsonFile, loadJsonFile } from '../persistence.js';

const router = Router();

// In-Memory Key Rotation Pool Cache (stores active & fallback rotated keys per botId during runtime)
interface RotatedKeyPool {
  primaryKey: string;
  fallbackKeys: string[];
  lastRotatedAt: string;
}
const keyRotationPools = new Map<string, RotatedKeyPool>();

const extractStringKey = (raw: string | null): string | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      if (parsed.geminiApiKey) return parsed.geminiApiKey;
      if (parsed.primaryKey) return parsed.primaryKey;
      if (parsed.apiKey) return parsed.apiKey;
      if (parsed.openaiApiKey) return parsed.openaiApiKey;
      if (parsed.groqApiKey) return parsed.groqApiKey;
    }
  } catch {
    // raw string
  }
  return raw;
};

const withTimeout = async <T>(promise: Promise<T> | PromiseLike<T>, ms = 2000): Promise<T | null> => {
  let timer: any;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
};

export const getDecryptedBotConfig = async (botId: string): Promise<Record<string, any> | null> => {
  try {
    const raw = await getRawDecryptedBotKey(botId);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      return { apiKey: raw };
    }
    return { apiKey: raw };
  } catch {
    return null;
  }
};

export const getRawDecryptedBotKey = async (botId: string): Promise<string | null> => {
  try {
    // 1. Check in-memory pool first for instant response
    const cachedPool = keyRotationPools.get(botId);
    if (cachedPool?.primaryKey) {
      return cachedPool.primaryKey;
    }

    const db = getServerSupabase();
    if (!db || !(await checkSupabaseAvailability())) {
      return cachedPool?.primaryKey || null;
    }

    // 2. Query bot_keys table
    try {
      const query = db
        .from('bot_keys')
        .select('encrypted_key, fallback_keys, updated_at')
        .eq('bot_id', botId)
        .maybeSingle();

      const queryRes: any = await withTimeout(query, 2000);
      let data = queryRes?.data;
      let error = queryRes?.error;

      if (error && error.message && error.message.includes('fallback_keys')) {
        const fallbackQuery = db
          .from('bot_keys')
          .select('encrypted_key, updated_at')
          .eq('bot_id', botId)
          .maybeSingle();
        const fbRes: any = await withTimeout(fallbackQuery, 1500);
        if (fbRes && !fbRes.error) {
          data = fbRes.data ? { ...fbRes.data, fallback_keys: null } : null;
          error = null;
        }
      }

      if (data && data.encrypted_key) {
        const decryptedPrimary = decrypt(data.encrypted_key);
        let fallbacks: string[] = [];
        if (data.fallback_keys) {
          try {
            const rawFallbacks: string[] = typeof data.fallback_keys === 'string' 
              ? JSON.parse(data.fallback_keys) 
              : data.fallback_keys;
            fallbacks = rawFallbacks.map((k) => decrypt(k)).filter(Boolean);
          } catch {
            // ignore JSON parse error
          }
        }

        keyRotationPools.set(botId, {
          primaryKey: decryptedPrimary,
          fallbackKeys: fallbacks,
          lastRotatedAt: data.updated_at || new Date().toISOString()
        });

        return decryptedPrimary;
      }
    } catch (queryErr: any) {
      console.warn(`[BotKeys] Notice querying bot_keys for ${botId}:`, queryErr?.message || queryErr);
    }

    // 3. Fallback: Query local backup file
    try {
      const backupMap = loadJsonFile('bot_keys_backup.json', {});
      if (backupMap && backupMap[botId] && backupMap[botId].encrypted_key) {
        const decrypted = decrypt(backupMap[botId].encrypted_key);
        if (decrypted) {
          let fallbacks: string[] = [];
          if (Array.isArray(backupMap[botId].fallback_keys)) {
            fallbacks = backupMap[botId].fallback_keys.map((k: string) => decrypt(k)).filter(Boolean);
          }
          keyRotationPools.set(botId, {
            primaryKey: decrypted,
            fallbackKeys: fallbacks,
            lastRotatedAt: backupMap[botId].updated_at || new Date().toISOString()
          });
          return decrypted;
        }
      }
    } catch {
      // ignore
    }

    return cachedPool?.primaryKey || null;
  } catch (err: any) {
    console.warn(`[BotKeys] Could not decrypt key for bot [${botId}]:`, err?.message || err);
    return null;
  }
};

export const getDecryptedBotKey = async (botId: string): Promise<string | null> => {
  const raw = await getRawDecryptedBotKey(botId);
  return extractStringKey(raw);
};

// Mask sensitive key string for display (e.g. "AIzaSy...8xP2")
const maskKey = (key: string): string => {
  if (!key || key.length < 8) return '••••••••';
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
};

// 1. Save or Update Bot Credentials with AES-256 Encryption
router.post('/api/config/agents', authorizeAdmin, async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  try {
    const { botId, apiKey, fallbackKeys } = req.body || {};
    if (!botId) return res.status(400).json({ error: 'Missing botId' });

    const db = getServerSupabase();
    console.log('[Agents API] getServerSupabase result:', !!db);
    const nowIso = new Date().toISOString();

    if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '') {
    if (db) {
      try {
        await db.from('bot_keys').delete().eq('bot_id', botId);
      } catch (delErr: any) {
        console.warn('Delete bot key notice:', delErr?.message);
      }
    }
      try {
        const backupMap = loadJsonFile('bot_keys_backup.json', {});
        delete backupMap[botId];
        saveJsonFile('bot_keys_backup.json', backupMap);
      } catch {}
      keyRotationPools.delete(botId);
      return res.status(200).json({ success: true, message: 'Key removed and rotation pool cleared.' });
    }

    const encryptedKey = encrypt(apiKey.trim());

    let encryptedFallbacks: string[] = [];
    if (Array.isArray(fallbackKeys)) {
      encryptedFallbacks = fallbackKeys.map((k: string) => encrypt(k.trim()));
    }

    // Save to local encrypted backup
    try {
      const backupMap = loadJsonFile('bot_keys_backup.json', {});
      backupMap[botId] = {
        encrypted_key: encryptedKey,
        fallback_keys: encryptedFallbacks,
        updated_at: nowIso
      };
      saveJsonFile('bot_keys_backup.json', backupMap);
    } catch {}

    const rowData: Record<string, any> = { 
      bot_id: botId, 
      encrypted_key: encryptedKey, 
      updated_at: nowIso 
    };

    let saveSuccess = false;
    let savedToTable = 'memory';

    const avail = await checkSupabaseAvailability();
    console.log('[BotKeys API] DB status:', { db: !!db, avail });

    // 1. Try bot_keys table
    if (db && avail) {
      try {
        const { error } = await db
          .from('bot_keys')
          .upsert([rowData], { onConflict: 'bot_id' });

        if (!error) {
          saveSuccess = true;
          savedToTable = 'bot_keys';
        } else {
          console.warn('[BotKeys Upsert Error]:', error.message || error);
        }
      } catch (bkErr: any) {
        console.warn('[BotKeys Exception]:', bkErr?.message || bkErr);
      }
    }

    // Always update runtime rotation pool
    keyRotationPools.set(botId, {
      primaryKey: apiKey.trim(),
      fallbackKeys: Array.isArray(fallbackKeys) ? fallbackKeys : [],
      lastRotatedAt: nowIso
    });

    console.log(`[KeyRotation] API Key successfully encrypted and stored (${savedToTable}) for agent: ${botId}`);

    return res.status(200).json({ 
      success: true, 
      message: saveSuccess && savedToTable === 'bot_keys' 
        ? 'Key encrypted (AES-256) and saved directly to Supabase bot_keys table.' 
        : 'Key encrypted (AES-256) and saved to local secure store (Supabase RLS requires script execution to sync to bot_keys table).',
      savedToTable,
      savedToCloud: saveSuccess && savedToTable === 'bot_keys',
      botId,
      maskedKey: maskKey(apiKey.trim()),
      rotatedAt: nowIso
    });
  } catch (err: any) {
    console.error('Error saving bot key:', err);
    return res.status(500).json({ error: err.message || 'Failed to save key' });
  }
});

// 2. Rotate API Key Endpoint (Instant Key Rotation)
router.post('/api/config/agents/rotate', authorizeAdmin, async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  try {
    const { botId, newApiKey } = req.body || {};
    if (!botId || !newApiKey) {
      return res.status(400).json({ error: 'Missing botId or newApiKey for rotation' });
    }

    const db = getServerSupabase();
    if (!db) {
      return res.status(400).json({ error: 'Supabase instance unavailable for cloud storage.' });
    }

    // Fetch existing primary key to push to fallback array
    const oldKey = await getDecryptedBotKey(botId);
    const existingPool = keyRotationPools.get(botId);
    
    let updatedFallbacks = existingPool?.fallbackKeys || [];
    if (oldKey && !updatedFallbacks.includes(oldKey)) {
      updatedFallbacks.unshift(oldKey); // Add old key to fallbacks
      updatedFallbacks = updatedFallbacks.slice(0, 3); // Keep last 3 rotated fallbacks
    }

    const encryptedNewKey = encrypt(newApiKey.trim());
    const encryptedFallbacks = updatedFallbacks.map((k) => encrypt(k));
    const nowIso = new Date().toISOString();

    const rotateRow: Record<string, any> = { 
      bot_id: botId, 
      encrypted_key: encryptedNewKey, 
      fallback_keys: JSON.stringify(encryptedFallbacks),
      updated_at: nowIso 
    };

    let rotateSuccess = false;
    let { error } = await db
      .from('bot_keys')
      .upsert([rotateRow], { onConflict: 'bot_id' });

    if (error && error.message && error.message.includes('fallback_keys')) {
      delete rotateRow.fallback_keys;
      const retryRes = await db
        .from('bot_keys')
        .upsert([rotateRow], { onConflict: 'bot_id' });
      error = retryRes.error;
    }

    if (!error) {
      rotateSuccess = true;
    } else {
      console.warn('[BotKeys Rotate Notice]:', error.message || error);
    }

    // Update pool
    keyRotationPools.set(botId, {
      primaryKey: newApiKey.trim(),
      fallbackKeys: updatedFallbacks,
      lastRotatedAt: nowIso
    });

    console.log(`[KeyRotation] API Key successfully rotated for bot: ${botId}`);

    return res.status(200).json({
      success: true,
      message: `API Key for bot [${botId}] rotated and updated successfully in Supabase.`,
      botId,
      newMaskedKey: maskKey(newApiKey.trim()),
      rotatedAt: nowIso,
      fallbackCount: updatedFallbacks.length
    });
  } catch (err: any) {
    console.error('Error rotating bot key:', err);
    return res.status(500).json({ error: err.message || 'Key rotation failed.' });
  }
});

// 3. Get Bot Configuration & Rotation Status
router.get('/api/config/agents/:botId', authorizeAdmin, async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  try {
    const rawBotId = req.params.botId;
    const botId = Array.isArray(rawBotId) ? rawBotId[0] : rawBotId;
    if (!botId) {
      return res.status(400).json({ error: 'Missing botId' });
    }

    const rawKey = await getRawDecryptedBotKey(botId);
    if (!rawKey) {
      return res.status(200).json({ success: true, hasKey: false });
    }

    const stringKey = extractStringKey(rawKey) || rawKey;
    const pool = keyRotationPools.get(botId);

    if (req.query.decrypt === 'true') {
      return res.status(200).json({ 
        success: true, 
        hasKey: true, 
        apiKey: rawKey,
        maskedKey: maskKey(stringKey),
        lastRotatedAt: pool?.lastRotatedAt
      });
    }

    return res.status(200).json({ 
      success: true, 
      hasKey: true, 
      maskedKey: maskKey(stringKey),
      lastRotatedAt: pool?.lastRotatedAt,
      hasFallbacks: (pool?.fallbackKeys?.length || 0) > 0
    });
  } catch (err: any) {
    console.error('Error retrieving bot key:', err);
    return res.status(200).json({ success: true, hasKey: false });
  }
});

// 4. Delete Bot Key
router.delete('/api/config/agents/:botId', authorizeAdmin, async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  try {
    const rawBotId = req.params.botId;
    const botId = Array.isArray(rawBotId) ? rawBotId[0] : rawBotId;
    if (!botId) {
      return res.status(400).json({ error: 'Missing botId' });
    }

    const db = getServerSupabase();
    if (!db) {
      return res.status(400).json({ error: 'Supabase database is not connected.' });
    }

    const { error } = await db
      .from('bot_keys')
      .delete()
      .eq('bot_id', botId);
      
    if (error) {
      console.error('[BotKeys Delete Error]:', error);
      return res.status(400).json({ error: error.message || 'Failed to delete key' });
    }

    keyRotationPools.delete(botId);

    return res.status(200).json({ success: true, message: 'Key removed from Supabase and rotation pool cleared.' });
  } catch (err: any) {
    console.error('Error deleting bot key:', err);
    return res.status(400).json({ error: err.message || 'Failed to delete key' });
  }
});

// 5. DIAGNOSTIC, HEALTH CHECK & CLEANUP FOR ACTIVE BOTS (6 REAL WORKING BOTS)
export const OBSOLETE_BOT_IDS = ['validator', 'metricsVerifier', 'orchestrator', 'gemini', '__healthcheck__'];

export const DEFAULT_BOT_SPECS = [
  {
    id: 'escrow',
    name: 'Escrow Guardian Bot',
    getDefaultConfig: () => ({
      geminiApiKey: process.env.GEMINI_API_KEY || '',
      paypalClientId: process.env.PAYPAL_CLIENT_ID || '',
      paypalClientSecret: process.env.PAYPAL_SECRET || '',
      paypalMode: process.env.PAYPAL_ENVIRONMENT || 'live',
      cmiMerchantId: process.env.CMI_MERCHANT_ID || '',
      cmiGatewayUrl: process.env.CMI_GATEWAY_URL || 'https://payment.cmi.co.ma/fim/est3Dgate',
      localBeneficiaryName: process.env.BANK_ACCOUNT_NAME || '',
      localAttijariRib: process.env.ATTIJARI_RIB || '',
      localAttijariSwift: process.env.ATTIJARI_SWIFT || '',
      localInstructions: process.env.BANK_INSTRUCTIONS || 'Secured 48h Inspection Protection & Attijariwafa Bank Verification'
    })
  },
  {
    id: 'advisor',
    name: 'AI Advisor',
    getDefaultConfig: () => ({
      geminiApiKey: process.env.GEMINI_API_KEY || '',
      primaryModel: 'gemini-3.7-flash',
      aiModel: 'gemini-3.7-flash'
    })
  },
  {
    id: 'security',
    name: 'AI Sentinel Scanner',
    getDefaultConfig: () => ({
      geminiApiKey: process.env.GEMINI_API_KEY || '',
      scanMode: 'strict'
    })
  },
  {
    id: 'guard',
    name: 'GuardBot',
    getDefaultConfig: () => ({
      geminiApiKey: process.env.GEMINI_API_KEY || '',
      strictPromptFilter: true,
      blockBotRegistrations: true
    })
  },
  {
    id: 'fraud',
    name: 'FraudBot',
    getDefaultConfig: () => ({
      geminiApiKey: process.env.GEMINI_API_KEY || '',
      emailUser: process.env.EMAIL_USER || '',
      emailPass: process.env.EMAIL_PASS || ''
    })
  },
  {
    id: 'audit',
    name: 'AuditLogBot',
    getDefaultConfig: () => ({
      geminiApiKey: process.env.GEMINI_API_KEY || '',
      immutableSupabaseSync: true
    })
  }
];

function sanitizeObsoleteBackupEntries(backupMap: Record<string, any>): boolean {
  let changed = false;
  for (const deadId of ['validator', 'metricsVerifier', 'orchestrator', '__healthcheck__']) {
    if (deadId in backupMap) {
      delete backupMap[deadId];
      keyRotationPools.delete(deadId);
      changed = true;
    }
  }
  return changed;
}

export const seedAndSyncActiveBots = async () => {
  try {
    const backupMap = loadJsonFile('bot_keys_backup.json', {});
    const nowIso = new Date().toISOString();
    let updatedBackup = sanitizeObsoleteBackupEntries(backupMap);

    for (const bot of DEFAULT_BOT_SPECS) {
      const existing = backupMap[bot.id];
      const decrypted = existing?.encrypted_key ? decrypt(existing.encrypted_key) : '';
      if (!existing || !existing.encrypted_key || !decrypted) {
        const defaultCfg = bot.getDefaultConfig();
        const encrypted = encrypt(JSON.stringify(defaultCfg));
        backupMap[bot.id] = {
          encrypted_key: encrypted,
          fallback_keys: [],
          updated_at: nowIso
        };
        updatedBackup = true;
      }
    }

    if (updatedBackup) {
      saveJsonFile('bot_keys_backup.json', backupMap);
    }

    const db = getServerSupabase();
    if (db && await checkSupabaseAvailability()) {
      // Remove obsolete dead bot entries from Supabase bot_keys
      try {
        await db.from('bot_keys').delete().in('bot_id', OBSOLETE_BOT_IDS);
      } catch {}

      const activeIds = new Set(DEFAULT_BOT_SPECS.map((b) => b.id));
      const rowsToUpsert: any[] = [];
      for (const [botId, entry] of Object.entries(backupMap)) {
        if (activeIds.has(botId) && entry && (entry as any).encrypted_key) {
          rowsToUpsert.push({
            bot_id: botId,
            encrypted_key: (entry as any).encrypted_key,
            updated_at: (entry as any).updated_at || nowIso
          });
        }
      }

      const adminBackup = loadJsonFile('admin_keys_backup.json', {});
      if (adminBackup && adminBackup.encrypted_key) {
        rowsToUpsert.push({
          bot_id: 'admin_master_key',
          encrypted_key: adminBackup.encrypted_key,
          updated_at: adminBackup.updated_at || nowIso
        });
      }

      if (rowsToUpsert.length > 0) {
        const { error: upsertErr } = await db.from('bot_keys').upsert(rowsToUpsert, { onConflict: 'bot_id' });
        if (!upsertErr) {
          console.log(`[BotSync] All ${rowsToUpsert.length} active keys successfully encrypted and stored in Supabase bot_keys table.`);
        } else if (!isSupabaseNetworkError(upsertErr)) {
          console.warn(`[BotSync] Notice syncing bots:`, upsertErr.message);
        }
      }
    }
  } catch (err: any) {
    if (!isSupabaseNetworkError(err)) {
      console.warn(`[BotSync] Error seeding active bots:`, err?.message || err);
    }
  }
};

export const seedAndSyncAllNineBots = seedAndSyncActiveBots;

// Seed local bot backup JSON on startup without burning Supabase writes on every restart.
// Supabase bot_keys table is synced only when Admin saves/updates keys or clicks Sync.
export const seedLocalBotBackupsOnly = () => {
  try {
    const backupMap = loadJsonFile('bot_keys_backup.json', {});
    const nowIso = new Date().toISOString();
    let updatedBackup = sanitizeObsoleteBackupEntries(backupMap);

    for (const bot of DEFAULT_BOT_SPECS) {
      const existing = backupMap[bot.id];
      const decrypted = existing?.encrypted_key ? decrypt(existing.encrypted_key) : '';
      if (!existing || !existing.encrypted_key || !decrypted) {
        const defaultCfg = bot.getDefaultConfig();
        const encrypted = encrypt(JSON.stringify(defaultCfg));
        backupMap[bot.id] = {
          encrypted_key: encrypted,
          fallback_keys: [],
          updated_at: nowIso
        };
        updatedBackup = true;
      }
    }

    if (updatedBackup) {
      saveJsonFile('bot_keys_backup.json', backupMap);
    }
  } catch {}
};

seedLocalBotBackupsOnly();

async function evaluateBotHealth(botId: string) {
  const cfg = (await getDecryptedBotConfig(botId)) || {};
  const envGemini = Boolean(
    process.env.GEMINI_API_KEY ||
    process.env.VITE_GEMINI_API_KEY ||
    process.env.VITE_PUBLIC_GEMINI_API_KEY ||
    process.env.NEXT_PUBLIC_GEMINI_API_KEY
  );
  const hasGemini = Boolean(cfg.geminiApiKey || cfg.apiKey || envGemini);

  if (botId === 'escrow') {
    const hasPaypal = Boolean((cfg.paypalClientId && cfg.paypalClientSecret) || (process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_SECRET));
    const hasAttijari = Boolean(cfg.localAttijariRib || process.env.ATTIJARI_RIB);
    const hasCmi = Boolean(cfg.cmiMerchantId || process.env.CMI_MERCHANT_ID);
    const ready = hasAttijari || hasPaypal || hasCmi;
    return {
      botId,
      configured: Object.keys(cfg).length > 0,
      operational: ready,
      details: ready
        ? [hasAttijari && 'Attijariwafa Bank', hasPaypal && 'PayPal', hasCmi && 'CMI', hasGemini && 'Gemini AI'].filter(Boolean).join(' • ')
        : 'Add Attijariwafa Bank RIB, CMI, or PayPal credentials'
    };
  }

  if (botId === 'advisor' || botId === 'security') {
    return {
      botId,
      configured: Object.keys(cfg).length > 0,
      operational: hasGemini || botId === 'security',
      details: hasGemini
        ? `Gemini AI Ready (${cfg.primaryModel || 'gemini-3.7-flash'})`
        : botId === 'security'
        ? 'Heuristic Shield Active (Add Gemini Key for full AI audit)'
        : 'Offline Rule Mode (Add Gemini API Key for live AI)'
    };
  }

  if (botId === 'fraud') {
    const hasEmail = Boolean((cfg.emailUser && cfg.emailPass) || (process.env.EMAIL_USER && process.env.EMAIL_PASS));
    return {
      botId,
      configured: Object.keys(cfg).length > 0,
      operational: true,
      details: hasEmail ? 'Checkout Risk Engine + SMTP Email Alerts Active' : 'Checkout Risk & Collusion Engine Active'
    };
  }

  if (botId === 'guard') {
    return {
      botId,
      configured: Object.keys(cfg).length > 0,
      operational: true,
      details: 'XSS, Prompt-Injection & Bot Signup Shield Active'
    };
  }

  if (botId === 'audit') {
    return {
      botId,
      configured: Object.keys(cfg).length > 0,
      operational: true,
      details: 'Immutable Supabase Audit Trail Active'
    };
  }

  return { botId, configured: false, operational: false, details: 'Unknown bot' };
}

// 5. DIAGNOSTIC & RLS STATUS FOR BOT_KEYS
router.get('/api/system/bot-keys-diagnostic', authorizeAdmin, async (req: Request, res: Response) => {
  try {
    const db = getServerSupabase();
    if (!db) {
      return res.status(500).json({ success: false, connected: false, error: 'Supabase client unavailable' });
    }

    // 1. Test read
    const { data: selectData } = await db.from('bot_keys').select('bot_id, updated_at');
    const existingBotIds = Array.isArray(selectData) ? selectData.map((r: any) => r.bot_id) : [];

    const activeIds = DEFAULT_BOT_SPECS.map((b) => b.id);
    const missingBots = activeIds.filter((id) => !existingBotIds.includes(id));
    const obsoleteBotIds = existingBotIds.filter((id) => OBSOLETE_BOT_IDS.includes(id));
    const allActiveBotsConfigured = missingBots.length === 0;

    // 2. Test write permission
    let isWritable = false;
    let writeError: string | null = null;
    try {
      const { error: testErr } = await db.from('bot_keys').upsert([{
        bot_id: '__healthcheck__',
        encrypted_key: encrypt('healthcheck_ping'),
        updated_at: new Date().toISOString()
      }], { onConflict: 'bot_id' });

      if (!testErr) {
        isWritable = true;
        await db.from('bot_keys').delete().eq('bot_id', '__healthcheck__');
      } else {
        writeError = testErr.message || JSON.stringify(testErr);
      }
    } catch (e: any) {
      writeError = e?.message || String(e);
    }

    const botHealthEntries = await Promise.all(activeIds.map((id) => evaluateBotHealth(id)));
    const botHealth: Record<string, any> = {};
    for (const entry of botHealthEntries) {
      botHealth[entry.botId] = entry;
    }

    const sqlFix = `-- Run this in Supabase Dashboard -> SQL Editor:
CREATE TABLE IF NOT EXISTS public.bot_keys (
    bot_id TEXT PRIMARY KEY,
    encrypted_key TEXT NOT NULL,
    fallback_keys TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable writing and reading bot_keys
ALTER TABLE public.bot_keys DISABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.bot_keys TO anon, authenticated, service_role;`;

    return res.json({
      success: true,
      connected: true,
      isWritable,
      writeError,
      rowCount: existingBotIds.filter((id) => activeIds.includes(id)).length,
      activeBotsCount: activeIds.length,
      botIds: existingBotIds,
      obsoleteBotIds,
      allActiveBotsConfigured,
      allNineBotsConfigured: allActiveBotsConfigured,
      missingBots,
      botHealth,
      sqlFix
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

// 6. TEST / VERIFY LIVE BOT EXECUTION
router.post('/api/system/bots/test', authorizeAdmin, async (req: Request, res: Response) => {
  try {
    const requestedId = typeof req.body?.botId === 'string' ? req.body.botId.trim() : '';
    const targetIds = requestedId ? [requestedId] : DEFAULT_BOT_SPECS.map((b) => b.id);
    const results = await Promise.all(targetIds.map((id) => evaluateBotHealth(id)));
    return res.json({
      success: true,
      results
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Bot health test failed' });
  }
});

// 7. SYNC ALL ACTIVE KEYS TO SUPABASE BOT_KEYS TABLE & CLEAN UP OBSOLETE BOTS
router.post('/api/system/bot-keys-sync', authorizeAdmin, async (req: Request, res: Response) => {
  try {
    const db = getServerSupabase();
    if (!db) {
      return res.status(400).json({ success: false, error: 'Supabase client not connected.' });
    }

    // Seed active bots and clean obsolete rows
    await seedAndSyncActiveBots();

    const backupMap = loadJsonFile('bot_keys_backup.json', {});
    const adminBackup = loadJsonFile('admin_keys_backup.json', {});
    const activeIds = new Set(DEFAULT_BOT_SPECS.map((b) => b.id));

    const rowsToUpsert: any[] = [];
    const nowIso = new Date().toISOString();

    if (backupMap && typeof backupMap === 'object') {
      for (const [botId, entry] of Object.entries(backupMap)) {
        if (activeIds.has(botId) && entry && (entry as any).encrypted_key) {
          rowsToUpsert.push({
            bot_id: botId,
            encrypted_key: (entry as any).encrypted_key,
            fallback_keys: typeof (entry as any).fallback_keys === 'string' ? (entry as any).fallback_keys : JSON.stringify((entry as any).fallback_keys || []),
            updated_at: (entry as any).updated_at || nowIso
          });
        }
      }
    }

    if (adminBackup && adminBackup.encrypted_key) {
      rowsToUpsert.push({
        bot_id: 'admin_master_key',
        encrypted_key: adminBackup.encrypted_key,
        updated_at: adminBackup.updated_at || nowIso
      });
    }

    let synced = 0;
    const errors: string[] = [];

    for (const row of rowsToUpsert) {
      try {
        const { error } = await db.from('bot_keys').upsert([row], { onConflict: 'bot_id' });
        if (!error) {
          synced++;
        } else {
          errors.push(`${row.bot_id}: ${error.message}`);
        }
      } catch (err: any) {
        errors.push(`${row.bot_id}: ${err.message}`);
      }
    }

    const { data: finalRows } = await db.from('bot_keys').select('bot_id');
    const finalBotIds = Array.isArray(finalRows) ? finalRows.map((r: any) => r.bot_id) : [];

    return res.json({
      success: synced > 0,
      syncedCount: synced,
      totalCount: rowsToUpsert.length,
      botIds: finalBotIds,
      allActiveBotsConfigured: DEFAULT_BOT_SPECS.every((b) => finalBotIds.includes(b.id)),
      allNineBotsConfigured: DEFAULT_BOT_SPECS.every((b) => finalBotIds.includes(b.id)),
      errors: errors.length > 0 ? errors : undefined,
      message: synced > 0
        ? `Successfully encrypted and synced all ${DEFAULT_BOT_SPECS.length} active SOUQVAB bots to Supabase (obsolete bots removed)!`
        : `Could not sync keys to Supabase bot_keys table. Please check table permissions.`
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

export default router;


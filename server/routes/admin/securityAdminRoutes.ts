import { Router, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { authorizeAdmin, verifyAdminTokenWithSupabase, registerRuntimeAdminKey, runtimeAdminKeys } from '../../middleware/authMiddleware.js';
import { authLimiter } from '../../middleware/rateLimiter.js';
import { GuardBot } from '../../../services/guardBotService.js';
import { serverSupabase, getServerSupabase, encrypt, decrypt } from '../../config.js';
import { saveJsonFile, loadJsonFile } from '../../persistence.js';
import { serverProjectsStore } from '../../store.js';
import { toSupabaseUUID } from '../listingRoutes.js';

const router = Router();

// 1. Security Scan Route (Powered by GuardBot real static/content scanner)
router.post('/api/system/security-scan', authorizeAdmin, async (req: Request, res: Response) => {
  const { projectId, repoUrl, content, title, description } = req.body || {};
  
  let proj = serverProjectsStore.find(p => p.id === projectId || toSupabaseUUID(String(p.id)) === toSupabaseUUID(String(projectId)));
  if (!proj) {
    proj = {
      id: projectId,
      title: title || 'Listing',
      tagline: '',
      category: 'Electronics',
      askingPrice: 0, currency: 'MAD',
      monthlyRevenue: 0,
      monthlyProfit: 0,
      sellerStatus: 'Pending Review',
      createdAt: new Date().toISOString(),
      escrowStatus: 'Inactive',
      escrowSteps: { domainTransferred: false, codeTransferred: false, accountsTransferred: false }
    };
  }

  const textToScan = [repoUrl || '', title || proj.title || '', description || '', content || ''].filter(Boolean).join('\n');
  const inputSafety = GuardBot.isInputSafe(textToScan);
  const malwareScan = GuardBot.scanCodeForMalware(proj.title || 'listing', textToScan);
  const leakedSecrets = malwareScan.threats.filter((t) => t.toLowerCase().includes('key') || t.toLowerCase().includes('token'));
  const vulnerabilities = [
    ...(!inputSafety.safe && inputSafety.reason ? [inputSafety.reason] : []),
    ...malwareScan.threats
  ];

  proj.securityScan = {
    isSafe: Boolean(inputSafety.safe && malwareScan.isSafe),
    vulnerabilities,
    leakedSecrets,
    lastScanned: new Date().toISOString()
  };

  res.json({ success: true, securityScan: proj.securityScan });
});

// 3. Admin Verify Passcode Route
router.post('/api/system/verify', authLimiter, async (req: Request, res: Response) => {
  const { adminKey } = req.body;
  if (!adminKey) {
    return res.status(400).json({ success: false, error: 'Admin key or passcode is required' });
  }

  const isValid = await verifyAdminTokenWithSupabase(adminKey);
  if (isValid) {
    return res.json({
      success: true,
      token: adminKey.trim(),
      message: 'Server-side Admin authentication successful (Verified with Supabase encrypted storage)'
    });
  }

  return res.status(401).json({
    success: false,
    error: 'Invalid Admin Passcode or Key. Access denied.'
  });
});

// 4. Save / Update Admin Master Key Encrypted in Supabase
router.post('/api/system/save-admin-key', authorizeAdmin, async (req: Request, res: Response) => {
  const { newAdminKey } = req.body;
  if (!newAdminKey || typeof newAdminKey !== 'string' || newAdminKey.trim().length < 6) {
    return res.status(400).json({ success: false, error: 'New admin key must be at least 6 characters long.' });
  }

  const cleanKey = newAdminKey.trim();

  try {
    const encryptedKey = encrypt(cleanKey);
    const now = new Date().toISOString();

    // 0. Register in runtime memory immediately for uninterrupted admin operations
    registerRuntimeAdminKey(cleanKey);

    // 1. Save to local encrypted backup file
    saveJsonFile('admin_keys_backup.json', {
      encrypted_key: encryptedKey,
      updated_at: now
    });

    const db = getServerSupabase() || serverSupabase;
    let savedToCloud = false;

    if (db) {
      // Try bot_keys table as 'admin_master_key'
      try {
        const { error: botKeyErr } = await db
          .from('bot_keys')
          .upsert([{ bot_id: 'admin_master_key', encrypted_key: encryptedKey, updated_at: now }], { onConflict: 'bot_id' });
        if (!botKeyErr) savedToCloud = true;
      } catch (e) {
        // ignore
      }

      // Try admin_config table
      try {
        const adminEmail = req.body.adminEmail || 'admin@aiwebcrafter.com';
        await db
          .from('admin_config')
          .upsert([{
            admin_email: adminEmail,
            admin_secret_key: encryptedKey,
            admin_passcode: encryptedKey,
            updated_at: now
          }], { onConflict: 'admin_email' });
        savedToCloud = true;
      } catch (e) {
        // ignore
      }
    }

    return res.json({
      success: true,
      message: 'Admin master passcode successfully encrypted (AES-256) and saved.',
      savedToCloud
    });
  } catch (err: any) {
    console.error('Error saving encrypted admin key to Supabase:', err);
    return res.status(500).json({
      success: false,
      error: 'An error occurred while encrypting and saving the admin key.',
      details: err?.message || err
    });
  }
});

// 4.1 Check Admin Key Status Endpoint
router.get('/api/system/admin-key-status', authorizeAdmin, async (req: Request, res: Response) => {
  try {
    let isSet = runtimeAdminKeys.size > 0 || Boolean(process.env.ADMIN_SECRET_KEY);
    const backup = loadJsonFile('admin_keys_backup.json', {});
    if (backup && backup.encrypted_key) {
      isSet = true;
    }
    const db = getServerSupabase() || serverSupabase;
    if (db && !isSet) {
      try {
        const { data: bData } = await db.from('bot_keys').select('encrypted_key').eq('bot_id', 'admin_master_key').maybeSingle();
        if (bData?.encrypted_key) isSet = true;
      } catch {}
    }
    return res.json({ success: true, isConfigured: isSet });
  } catch {
    return res.json({ success: true, isConfigured: false });
  }
});

// 5. DOWNLOAD DATA BACKUP (Admins Only)
router.get('/api/admin/download/:filename', authorizeAdmin, (req: Request, res: Response) => {
  const rawFilename = req.params.filename;
  const filename = Array.isArray(rawFilename) ? rawFilename[0] : (rawFilename || '');
  const allowedFiles = [
    'platform_settings.json', 'projects.json', 'users.json', 
    'sellers.json', 'audit_logs.json', 'orders.json', 
    'messages.json', 'custom_requests.json'
  ];
  
  if (!allowedFiles.includes(filename)) {
    return res.status(403).json({ success: false, error: 'File download not allowed or invalid file.' });
  }

  const filePath = path.join(process.cwd(), 'data', filename);
  if (fs.existsSync(filePath)) {
    res.download(filePath);
  } else {
    res.status(404).json({ success: false, error: 'File not found on server.' });
  }
});

export default router;

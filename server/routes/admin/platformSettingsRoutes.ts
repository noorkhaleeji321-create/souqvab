import { Router, Request, Response } from 'express';
import { authorizeAdmin } from '../../middleware/authMiddleware.js';
import { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError } from '../../config.js';
import { serverPlatformSettingsStore, persistAllStores } from '../../store.js';

const router = Router();

// Load platform commission setting from Supabase on startup
export async function loadPlatformCommissionFromDB() {
  if (!serverSupabase || !(await checkSupabaseAvailability())) return;
  try {
    // Platform commission is a public business setting, strictly in system_settings
    const { data: sysData, error: sysErr } = await serverSupabase
      .from('system_settings')
      .select('value')
      .eq('key', 'platform_commission')
      .maybeSingle();

    if (!sysErr && sysData && sysData.value) {
      const val = parseFloat(sysData.value);
      if (!isNaN(val) && val >= 0 && val <= 100) {
        serverPlatformSettingsStore.commissionPercentage = val;
        console.log(`[PlatformSettings] Successfully loaded commission rate from system_settings DB: ${val}%`);
        return;
      }
    }
    
    console.log(`[PlatformSettings] No commission found in DB, using default memory value: ${serverPlatformSettingsStore.commissionPercentage}%`);
  } catch (err: any) {
    if (!isSupabaseNetworkError(err)) {
      console.warn('[PlatformSettings] Notice:', err?.message || err);
    }
  }
}

// Initial DB load on launch
loadPlatformCommissionFromDB();

// 1. Public GET Platform Settings (Accessible to all visitors, buyers, sellers, and browsers)
router.get('/api/platform/settings', async (req: Request, res: Response) => {
  res.json({
    success: true,
    commissionPercentage: serverPlatformSettingsStore.commissionPercentage,
    updatedAt: serverPlatformSettingsStore.updatedAt
  });
});

router.get('/api/platform/commission', async (req: Request, res: Response) => {
  res.json({
    success: true,
    commissionPercentage: serverPlatformSettingsStore.commissionPercentage,
    updatedAt: serverPlatformSettingsStore.updatedAt
  });
});

// 2. Admin POST Platform Settings (Authorized admin modifies global commission for all users)
const savePlatformSettingsHandler = async (req: Request, res: Response) => {
  const { commissionPercentage, commissionPct } = req.body;
  const rawPct = commissionPercentage !== undefined ? commissionPercentage : commissionPct;
  const numPct = parseFloat(String(rawPct));

  if (isNaN(numPct) || numPct < 0 || numPct > 100) {
    return res.status(400).json({
      success: false,
      error: 'Invalid commission percentage. Must be a number between 0 and 100.'
    });
  }

  const now = new Date().toISOString();
  serverPlatformSettingsStore.commissionPercentage = numPct;
  serverPlatformSettingsStore.updatedAt = now;
  serverPlatformSettingsStore.updatedBy = (req as any).adminUser?.email || 'admin';
  persistAllStores();

  // Persist to Supabase if connected (non-blocking in background)
  if (serverSupabase && await checkSupabaseAvailability()) {
    (async () => {
      try {
        const { error } = await serverSupabase
          .from('system_settings')
          .upsert([
            { key: 'platform_commission', value: String(numPct), is_public: true, updated_at: now }
          ], { onConflict: 'key' });
        if (!error) {
          console.log(`[PlatformSettings] Commission rate synced to Supabase system_settings: ${numPct}%`);
        } else if (!isSupabaseNetworkError(error)) {
          console.warn('[PlatformSettings] Notice while syncing to Supabase:', error.message);
        }
      } catch (e: any) {
        if (!isSupabaseNetworkError(e)) {
          console.warn('[PlatformSettings] Warning while saving commission to Supabase:', e?.message || e);
        }
      }
    })();
  }

  console.log(`[PlatformSettings] Global commission percentage updated to ${numPct}% by Admin in Supabase & Server.`);

  res.json({
    success: true,
    commissionPercentage: serverPlatformSettingsStore.commissionPercentage,
    updatedAt: serverPlatformSettingsStore.updatedAt,
    message: `Global platform commission rate updated successfully to ${numPct}%.`
  });
};

router.post('/api/platform/settings', authorizeAdmin, savePlatformSettingsHandler);
router.post('/api/platform/commission', authorizeAdmin, savePlatformSettingsHandler);

export default router;

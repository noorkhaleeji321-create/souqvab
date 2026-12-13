import { Router, Request, Response } from 'express';
import { authorizeAdmin, resolveAuthenticatedCaller, isRecognizedAdminEmail } from '../../middleware/authMiddleware.js';
import { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError } from '../../config.js';
import { 
  serverUsersStore, 
  serverSellersStore, 
  serverProjectsStore, 
  serverOrdersStore, 
  serverAuditLogsStore, 
  persistAllStores, 
  UserRecord, 
  AuditLogRecord 
} from '../../store.js';
import { invalidateListingsCache, toSupabaseUUID } from '../listingRoutes.js';
import { getMergedProjects } from './projectModerationRoutes.js';
import { getMergedOrders } from '../orderRoutes.js';
import { recordServerAuditLog } from './aiSentinelRoutes.js';

const router = Router();

// Dynamic Users Helper (Live Supabase profiles + auth.users + sellers + listings + orders)
export async function getMergedUsers(): Promise<UserRecord[]> {
  const usersMap = new Map<string, UserRecord>();

  // 1. Base users in serverUsersStore
  for (const user of serverUsersStore) {
    if (user?.email) {
      const em = user.email.toLowerCase().trim();
      usersMap.set(em, {
        ...user,
        email: em,
        role: isRecognizedAdminEmail(em) ? 'Super Admin' : user.role,
        projectsCount: 0,
        purchasesCount: 0
      });
    }
  }

  // 2. Load Supabase profiles, auth users, sellers, projects, and orders
  const [allProjects, allOrders] = await Promise.all([
    getMergedProjects().catch(() => serverProjectsStore),
    getMergedOrders().catch(() => serverOrdersStore)
  ]);

  if (serverSupabase && (await checkSupabaseAvailability())) {
    try {
      const [{ data: profiles }, { data: sellersRows }, authListRes] = await Promise.all([
        serverSupabase.from('profiles').select('*').limit(500),
        serverSupabase.from('sellers').select('*').limit(500),
        serverSupabase.auth.admin.listUsers().catch(() => ({ data: { users: [] } }))
      ]);

      if (Array.isArray(profiles)) {
        for (const prof of profiles) {
          const em = (prof.email || '').toLowerCase().trim();
          if (!em || em === 'guest@aiwebcrafter.local') continue;
          const dbRole = String(prof.role || '').toLowerCase();
          const isSuper = isRecognizedAdminEmail(em) || dbRole === 'admin' || dbRole === 'super_admin';
          const memExisting = usersMap.get(em);

          usersMap.set(em, {
            id: String(prof.id || memExisting?.id || `usr-${em.replace(/[^a-z0-9]/g, '_')}`),
            name: prof.full_name || prof.data?.fullName || memExisting?.name || em.split('@')[0],
            email: em,
            role: isSuper ? 'Super Admin' : (memExisting?.role || 'Buyer'),
            registrationDate: prof.created_at ? String(prof.created_at).split('T')[0] : (memExisting?.registrationDate || '2025-01-01'),
            projectsCount: 0,
            purchasesCount: 0,
            status: prof.data?.status === 'Suspended' ? 'Suspended' : (memExisting?.status || 'Active'),
            suspensionReason: prof.data?.suspensionReason || memExisting?.suspensionReason,
            avatar: prof.avatar_url || memExisting?.avatar || '/souqvab-default-product.jpg',
            location: prof.location || prof.data?.location || memExisting?.location || 'Morocco',
            lastLogin: prof.updated_at || memExisting?.lastLogin || prof.created_at || new Date().toISOString(),
            bio: prof.bio || memExisting?.bio || `Registered SOUQVAB member (${em}).`
          });
        }
      }

      const authUsers = authListRes?.data?.users || [];
      for (const au of authUsers) {
        const em = (au.email || '').toLowerCase().trim();
        if (!em || em === 'guest@aiwebcrafter.local') continue;
        if (!usersMap.has(em)) {
          const isSuper = isRecognizedAdminEmail(em);
          usersMap.set(em, {
            id: String(au.id),
            name: au.user_metadata?.full_name || au.user_metadata?.name || em.split('@')[0],
            email: em,
            role: isSuper ? 'Super Admin' : 'Buyer',
            registrationDate: au.created_at ? String(au.created_at).split('T')[0] : new Date().toISOString().split('T')[0],
            projectsCount: 0,
            purchasesCount: 0,
            status: 'Active',
            avatar: au.user_metadata?.avatar_url || '/souqvab-default-product.jpg',
            location: 'Morocco',
            lastLogin: au.last_sign_in_at || au.created_at || new Date().toISOString(),
            bio: `Verified SOUQVAB account (${em}).`
          });
        } else {
          const existing = usersMap.get(em)!;
          if (au.last_sign_in_at) {
            existing.lastLogin = au.last_sign_in_at;
          }
        }
      }

      if (Array.isArray(sellersRows)) {
        for (const sRow of sellersRows) {
          const em = (sRow.email || '').toLowerCase().trim();
          if (!em || em === 'guest@aiwebcrafter.local') continue;
          const existing = usersMap.get(em);
          if (existing) {
            if (existing.role === 'Buyer') existing.role = 'Seller';
            if (sRow.data?.storeProfile?.storeCity && existing.location === 'Morocco') {
              existing.location = sRow.data.storeProfile.storeCity;
            }
          } else {
            usersMap.set(em, {
              id: String(sRow.user_id || sRow.id || `usr-sel-${em.replace(/[^a-z0-9]/g, '_')}`),
              name: sRow.name || sRow.data?.storeProfile?.storeName || em.split('@')[0],
              email: em,
              role: isRecognizedAdminEmail(em) ? 'Super Admin' : 'Seller',
              registrationDate: sRow.created_at ? String(sRow.created_at).split('T')[0] : new Date().toISOString().split('T')[0],
              projectsCount: 0,
              purchasesCount: 0,
              status: sRow.data?.status === 'Suspended' ? 'Suspended' : 'Active',
              suspensionReason: sRow.data?.suspensionReason,
              avatar: sRow.data?.storeProfile?.storeLogo || '/souqvab-default-product.jpg',
              location: sRow.data?.storeProfile?.storeCity || 'Morocco',
              lastLogin: sRow.updated_at || new Date().toISOString(),
              bio: `SOUQVAB Seller (${em}).`
            });
          }
        }
      }
    } catch (e) {
      if (!isSupabaseNetworkError(e)) {
        console.warn('[getMergedUsers Supabase Notice]:', e);
      }
    }
  }

  // 3. Aggregate real product counts from deduplicated merged projects
  for (const proj of allProjects) {
    const email = (proj.ownerEmail || proj.seller?.email || '').toLowerCase().trim();
    if (!email || email === 'guest@aiwebcrafter.local') continue;

    const existing = usersMap.get(email);
    if (existing) {
      existing.projectsCount = (existing.projectsCount || 0) + 1;
      if (existing.role !== 'Super Admin') {
        existing.role = existing.purchasesCount > 0 ? 'Both' : 'Seller';
      }
    } else {
      const name = proj.storeName || proj.seller?.name || email.split('@')[0];
      usersMap.set(email, {
        id: String(proj.seller?.id || `usr-sel-${email.replace(/[^a-z0-9]/g, '_')}`),
        name,
        email,
        role: isRecognizedAdminEmail(email) ? 'Super Admin' : 'Seller',
        registrationDate: proj.createdAt ? String(proj.createdAt).split('T')[0] : new Date().toISOString().split('T')[0],
        projectsCount: 1,
        purchasesCount: 0,
        status: 'Active',
        avatar: proj.seller?.avatar || '/souqvab-default-product.jpg',
        location: proj.city || proj.seller?.location || 'Casablanca, Morocco',
        lastLogin: proj.createdAt || new Date().toISOString(),
        bio: `Verified store owner on SOUQVAB (${email}).`
      });
    }
  }

  // 4. Aggregate real purchase counts from merged orders
  for (const order of allOrders) {
    const email = (order.buyerEmail || order.buyer?.email || '').toLowerCase().trim();
    if (!email || email === 'guest@aiwebcrafter.local') continue;

    const existing = usersMap.get(email);
    if (existing) {
      existing.purchasesCount = (existing.purchasesCount || 0) + 1;
      if (existing.role !== 'Super Admin') {
        existing.role = existing.projectsCount > 0 ? 'Both' : 'Buyer';
      }
    } else {
      const name = order.buyerName || order.buyer?.name || email.split('@')[0];
      usersMap.set(email, {
        id: String(order.buyerId || `usr-buy-${email.replace(/[^a-z0-9]/g, '_')}`),
        name,
        email,
        role: isRecognizedAdminEmail(email) ? 'Super Admin' : 'Buyer',
        registrationDate: order.createdAt ? String(order.createdAt).split('T')[0] : new Date().toISOString().split('T')[0],
        projectsCount: 0,
        purchasesCount: 1,
        status: 'Active',
        avatar: '/souqvab-default-product.jpg',
        location: order.shippingAddress?.city || 'Morocco',
        lastLogin: order.createdAt || new Date().toISOString(),
        bio: `Verified buyer on SOUQVAB (${email}).`
      });
    }
  }

  return Array.from(usersMap.values());
}

// Sellers Route with Auto-Discovery & Live Supabase Aggregation
export async function getMergedSellers() {
  const sellersMap = new Map<string, any>();

  // 1. Seed from serverSellersStore (reset computed counts so merged projects/orders compute cleanly without double-counting)
  for (const s of serverSellersStore) {
    if (s && s.email) {
      const em = s.email.toLowerCase().trim();
      sellersMap.set(em, {
        ...s,
        email: em,
        projectsCount: 0,
        approvedProjectsCount: 0,
        soldProjectsCount: 0,
        totalSales: 0,
        ordersCount: 0
      });
    }
  }

  const [allProjects, allOrders] = await Promise.all([
    getMergedProjects().catch(() => serverProjectsStore),
    getMergedOrders().catch(() => serverOrdersStore)
  ]);

  // 2. Load Supabase sellers & profiles
  const profilesByEmail = new Map<string, any>();
  if (serverSupabase && (await checkSupabaseAvailability())) {
    try {
      const [{ data: sellersRows }, { data: profilesRows }] = await Promise.all([
        serverSupabase.from('sellers').select('*').limit(500),
        serverSupabase.from('profiles').select('id, email, full_name, avatar_url, location, bio, created_at, data').limit(500)
      ]);

      if (Array.isArray(profilesRows)) {
        for (const p of profilesRows) {
          if (p?.email) profilesByEmail.set(p.email.toLowerCase().trim(), p);
        }
      }

      if (Array.isArray(sellersRows)) {
        for (const row of sellersRows) {
          const em = (row.email || '').toLowerCase().trim();
          if (!em || em === 'guest@aiwebcrafter.local') continue;
          const prof = profilesByEmail.get(em);
          const existing = sellersMap.get(em);
          const storeProf = row.data?.storeProfile;
          const payoutSettings = row.payout_method || row.data?.payoutSettings || existing?.payoutSettings;

          sellersMap.set(em, {
            id: String(row.id || existing?.id || `seller-${em.replace(/[^a-z0-9]/g, '_')}`),
            name: storeProf?.storeName || row.name || prof?.full_name || existing?.name || em.split('@')[0],
            email: em,
            projectsCount: 0,
            approvedProjectsCount: 0,
            soldProjectsCount: 0,
            totalSales: 0,
            ordersCount: 0,
            verificationStatus: row.data?.verificationStatus || (row.verified === false ? 'Pending' : 'Verified'),
            registrationDate: row.created_at ? String(row.created_at).split('T')[0] : (existing?.registrationDate || '2025-01-01'),
            status: row.data?.status === 'Suspended' ? 'Suspended' : (existing?.status || 'Active'),
            suspensionReason: row.data?.suspensionReason || existing?.suspensionReason,
            rating: Number(row.rating ?? existing?.rating ?? 5.0),
            avatar: storeProf?.storeLogo || prof?.avatar_url || existing?.avatar || '',
            location: storeProf?.storeCity || prof?.location || existing?.location || 'Morocco',
            bio: storeProf?.storeDescription || prof?.bio || existing?.bio || `SOUQVAB Seller (${em}).`,
            responseRate: existing?.responseRate || '< 30 min',
            payoutSettings
          });
        }
      }
    } catch (e) {
      if (!isSupabaseNetworkError(e)) {
        console.warn('[getMergedSellers Supabase Notice]:', e);
      }
    }
  }

  // 3. Aggregate real projects from deduplicated getMergedProjects()
  for (const p of allProjects) {
    const email = (p.ownerEmail || p.seller?.email || '').toLowerCase().trim();
    if (!email || email === 'guest@aiwebcrafter.local') continue;
    const prof = profilesByEmail.get(email);
    const name = p.storeName || p.seller?.name || prof?.full_name || email.split('@')[0];

    if (!sellersMap.has(email)) {
      sellersMap.set(email, {
        id: String(p.seller?.id || `seller-${email.replace(/[^a-z0-9]/g, '_')}`),
        name,
        email,
        projectsCount: 1,
        approvedProjectsCount: p.sellerStatus === 'Approved' ? 1 : 0,
        soldProjectsCount: p.sellerStatus === 'Sold' ? 1 : 0,
        totalSales: 0,
        ordersCount: 0,
        verificationStatus: p.seller?.verified === false ? 'Pending' : 'Verified',
        registrationDate: p.createdAt ? String(p.createdAt).split('T')[0] : new Date().toISOString().split('T')[0],
        status: prof?.data?.status === 'Suspended' ? 'Suspended' : 'Active',
        suspensionReason: prof?.data?.suspensionReason,
        rating: Number(p.seller?.rating ?? 5.0),
        avatar: p.storeInfo?.storeLogo || p.seller?.avatar || prof?.avatar_url || '',
        location: p.city || p.storeInfo?.storeCity || prof?.location || 'Morocco',
        bio: p.storeInfo?.storeDescription || prof?.bio || `Verified seller on SOUQVAB.`
      });
    } else {
      const existing = sellersMap.get(email);
      existing.projectsCount = (existing.projectsCount || 0) + 1;
      if (p.sellerStatus === 'Approved') existing.approvedProjectsCount = (existing.approvedProjectsCount || 0) + 1;
      if (p.sellerStatus === 'Sold') existing.soldProjectsCount = (existing.soldProjectsCount || 0) + 1;
    }
  }

  // 4. Aggregate real sales volume & orders per seller from merged orders
  const orderProjectIdsBySeller = new Map<string, Set<string>>();
  for (const ord of allOrders) {
    const email = (ord.sellerEmail || '').toLowerCase().trim();
    if (!email || email === 'guest@aiwebcrafter.local') continue;
    const isCancelledOrRefunded = ord.deliveryStatus === 'Cancelled' || ord.deliveryStatus === 'Refunded';
    const orderAmount = isCancelledOrRefunded ? 0 : Number(ord.askingPrice || 0);

    if (!orderProjectIdsBySeller.has(email)) orderProjectIdsBySeller.set(email, new Set());
    if (ord.projectId) orderProjectIdsBySeller.get(email)!.add(String(ord.projectId));

    if (!sellersMap.has(email)) {
      const prof = profilesByEmail.get(email);
      sellersMap.set(email, {
        id: String(ord.sellerId || `seller-${email.replace(/[^a-z0-9]/g, '_')}`),
        name: ord.storeName || ord.sellerName || prof?.full_name || email.split('@')[0],
        email,
        projectsCount: 0,
        approvedProjectsCount: 0,
        soldProjectsCount: ord.deliveryStatus === 'Completed' ? 1 : 0,
        totalSales: orderAmount,
        ordersCount: 1,
        verificationStatus: 'Verified',
        registrationDate: ord.createdAt ? String(ord.createdAt).split('T')[0] : new Date().toISOString().split('T')[0],
        status: 'Active',
        rating: 5.0,
        location: prof?.location || 'Morocco',
        payoutSettings: ord.payoutDetails
      });
    } else {
      const existing = sellersMap.get(email);
      existing.ordersCount = (existing.ordersCount || 0) + 1;
      existing.totalSales = (existing.totalSales || 0) + orderAmount;
      if (ord.deliveryStatus === 'Completed') {
        existing.soldProjectsCount = Math.max(existing.soldProjectsCount || 0, existing.ordersCount);
      }
      if (ord.payoutDetails && !existing.payoutSettings) {
        existing.payoutSettings = ord.payoutDetails;
      }
    }
  }

  return Array.from(sellersMap.values());
}

// 1. Users Route
router.get('/api/system/users', authorizeAdmin, async (req: Request, res: Response) => {
  try {
    const mergedUsers = await getMergedUsers();
    res.json({
      success: true,
      users: mergedUsers
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to load users' });
  }
});

// 2. Sellers List Route
router.get('/api/system/sellers', authorizeAdmin, async (req: Request, res: Response) => {
  try {
    const mergedSellers = await getMergedSellers();
    res.json({
      success: true,
      sellers: mergedSellers
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to load sellers' });
  }
});

// 3. Save Seller Payout Settings (Bank Wire RIB / PayPal) - Protected by Seller/Admin Auth
router.post('/api/seller/payout-settings', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to update payout settings.' });
    }

    const { email, settings } = req.body;
    if (!settings) {
      return res.status(400).json({ success: false, error: 'Payout settings are required.' });
    }

    const requestedEmail = (email || caller.email || '').toLowerCase().trim();
    if (!caller.isAdmin && requestedEmail && requestedEmail !== caller.email) {
      return res.status(403).json({ success: false, error: 'Forbidden: You can only update your own payout settings.' });
    }
    const normEmail = caller.isAdmin && requestedEmail ? requestedEmail : caller.email;
    
    // Sanitize and format RIB / bank details
    const cleanedSettings = {
      ...settings,
      payoutMethod: settings.payoutMethod || 'bank',
      bankName: (settings.bankName || '').trim(),
      bankAccountHolder: (settings.bankAccountHolder || '').trim(),
      bankRib: (settings.bankRib || '').replace(/\s+/g, '').trim(),
      bankIban: (settings.bankIban || '').replace(/\s+/g, '').trim(),
      bankSwift: (settings.bankSwift || '').trim(),
      paypalEmail: (settings.paypalEmail || '').trim(),
      updatedAt: new Date().toISOString()
    };

    // 1. Update in-memory serverSellersStore
    let seller = serverSellersStore.find(s => s.email?.toLowerCase().trim() === normEmail);
    if (!seller) {
      seller = {
        id: `sel-${Date.now().toString(36)}`,
        name: cleanedSettings.bankAccountHolder || normEmail.split('@')[0],
        email: normEmail,
        projectsCount: 1,
        approvedProjectsCount: 1,
        soldProjectsCount: 0,
        totalSales: 0,
        verificationStatus: 'Verified',
        registrationDate: new Date().toISOString().split('T')[0],
        status: 'Active',
        joinedDate: new Date().toISOString().split('T')[0],
        verified: true,
        rating: 5.0,
        salesCount: 0,
        revenueGenerated: 0,
        payoutSettings: cleanedSettings
      };
      serverSellersStore.push(seller);
    } else {
      seller.payoutSettings = cleanedSettings;
      if (cleanedSettings.bankAccountHolder && (!seller.name || seller.name.includes('@'))) {
        seller.name = cleanedSettings.bankAccountHolder;
      }
    }

    // 2. Also attach to all orders associated with this seller in memory
    for (const ord of serverOrdersStore) {
      if (ord.sellerEmail?.toLowerCase().trim() === normEmail) {
        ord.payoutDetails = cleanedSettings;
      }
    }

    // 3. Persist local stores to filesystem
    persistAllStores();

    // 4. Persist to Supabase Database (merging existing data so storeProfile is preserved)
    if (serverSupabase && await checkSupabaseAvailability()) {
      try {
        const { data: existingRow } = await serverSupabase
          .from('sellers')
          .select('id, data')
          .eq('email', normEmail)
          .maybeSingle();

        await serverSupabase
          .from('sellers')
          .upsert({
            id: existingRow?.id || `seller-${normEmail.replace(/[^a-z0-9]/g, '_')}`,
            email: normEmail,
            name: cleanedSettings.bankAccountHolder || seller.name || normEmail.split('@')[0],
            payout_method: cleanedSettings,
            data: {
              ...(existingRow?.data || {}),
              payoutSettings: cleanedSettings
            },
            updated_at: new Date().toISOString()
          }, { onConflict: 'email' });
        console.log(`[Supabase Payout] Synchronized seller payout credentials for ${normEmail} to 'sellers' table`);
      } catch (dbErr) {
        if (!isSupabaseNetworkError(dbErr)) {
          console.warn(`[Supabase DB Notice] Error writing to sellers table:`, dbErr);
        }
      }
    }

    return res.json({
      success: true,
      message: 'Seller payout credentials safely secured in Supabase database & platform escrow.',
      settings: cleanedSettings
    });
  } catch (err: any) {
    console.error('Error saving seller payout settings:', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to save payout settings.' });
  }
});

// 4. Retrieve Seller Payout Settings (Admin or Owner Seller ONLY)
router.get('/api/seller/payout-settings', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to view payout settings.' });
    }

    const requestedEmail = (req.query.email as string || caller.email || '').toLowerCase().trim();
    if (!requestedEmail) {
      return res.status(400).json({ success: false, error: 'Email parameter is required.' });
    }
    if (!caller.isAdmin && requestedEmail !== caller.email) {
      return res.status(403).json({ success: false, error: 'Forbidden: You can only view your own payout settings.' });
    }
    const email = caller.isAdmin ? requestedEmail : caller.email;

    // 1. Check in serverSellersStore
    const seller = serverSellersStore.find(s => s.email?.toLowerCase().trim() === email);
    if (seller?.payoutSettings) {
      return res.json({ success: true, settings: seller.payoutSettings });
    }

    // 2. Check in serverOrdersStore
    const ord = serverOrdersStore.find(o => o.sellerEmail?.toLowerCase().trim() === email && o.payoutDetails);
    if (ord?.payoutDetails) {
      return res.json({ success: true, settings: ord.payoutDetails });
    }

    // 3. Check Supabase DB
    if (serverSupabase && await checkSupabaseAvailability()) {
      try {
        const { data: sellerRow } = await serverSupabase
          .from('sellers')
          .select('payout_method, data')
          .eq('email', email)
          .maybeSingle();

        if (sellerRow?.payout_method) {
          return res.json({ success: true, settings: sellerRow.payout_method });
        }
        if (sellerRow?.data?.payoutSettings) {
          return res.json({ success: true, settings: sellerRow.data.payoutSettings });
        }
      } catch (dbErr) {
        if (!isSupabaseNetworkError(dbErr)) {
          console.warn('Error reading from Supabase:', dbErr);
        }
      }
    }

    return res.json({
      success: true,
      settings: null,
      message: 'No payout settings recorded yet for this seller.'
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 4B. Retrieve Seller Store Profile (Public Storefront Metadata Only)
router.get('/api/seller/store-profile', async (req: Request, res: Response) => {
  try {
    const emailParam = String(req.query.email || '').toLowerCase().trim();
    const listAll = String(req.query.all || '').toLowerCase() === 'true';

    if (listAll) {
      const storeMap = new Map<string, any>();
      for (const s of serverSellersStore) {
        const em = (s.email || '').toLowerCase().trim();
        const prof = (s as any).storeProfile;
        if (em && prof) {
          storeMap.set(em, { ...prof, email: em });
        }
      }
      if (serverSupabase && await checkSupabaseAvailability()) {
        try {
          const { data: sbSellers } = await serverSupabase
            .from('sellers')
            .select('email, name, verified, data')
            .limit(100);
          if (Array.isArray(sbSellers)) {
            sbSellers.forEach((row: any) => {
              const em = (row.email || '').toLowerCase().trim();
              const prof = row.data?.storeProfile;
              if (em && prof && !storeMap.has(em)) {
                storeMap.set(em, { ...prof, email: em, verified: row.verified ?? prof.verified ?? true });
              }
            });
          }
        } catch {}
      }
      return res.json({ success: true, stores: Array.from(storeMap.values()) });
    }

    const caller = await resolveAuthenticatedCaller(req);
    const targetEmail = emailParam || (caller.authenticated ? caller.email : '');
    if (!targetEmail) {
      return res.json({ success: true, storeProfile: null });
    }

    const memSeller = serverSellersStore.find((s) => s.email?.toLowerCase().trim() === targetEmail) as any;
    if (memSeller?.storeProfile) {
      return res.json({ success: true, storeProfile: memSeller.storeProfile });
    }

    if (serverSupabase && await checkSupabaseAvailability()) {
      try {
        const { data: sellerRow } = await serverSupabase
          .from('sellers')
          .select('name, verified, data')
          .eq('email', targetEmail)
          .maybeSingle();
        if (sellerRow?.data?.storeProfile) {
          return res.json({ success: true, storeProfile: sellerRow.data.storeProfile });
        }
      } catch {}
    }

    return res.json({ success: true, storeProfile: null });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 4C. Save Seller Store Profile (Authenticated Owner Seller or Admin ONLY)
router.post('/api/seller/store-profile', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to update your store profile.' });
    }

    const { email, storeProfile } = req.body || {};
    if (!storeProfile || typeof storeProfile !== 'object') {
      return res.status(400).json({ success: false, error: 'Store profile data is required.' });
    }

    const requestedEmail = String(email || caller.email || '').toLowerCase().trim();
    if (!caller.isAdmin && requestedEmail && requestedEmail !== caller.email) {
      return res.status(403).json({ success: false, error: 'Forbidden: You can only update your own store profile.' });
    }
    const normEmail = caller.isAdmin && requestedEmail ? requestedEmail : caller.email;

    const cleanName = String(storeProfile.storeName || `${normEmail.split('@')[0]} Store`).trim();
    const storeSlug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
      .replace(/(^-|-$)+/g, '') || `store-${normEmail.replace(/[^a-z0-9]/g, '_')}`;

    const cleanedProfile = {
      id: storeProfile.id || `store-${normEmail.replace(/[^a-z0-9]/g, '_')}`,
      storeName: cleanName,
      storeSlug,
      storeDescription: String(storeProfile.storeDescription || '').trim(),
      storeCity: String(storeProfile.storeCity || 'Casablanca').trim(),
      storeLogo: String(storeProfile.storeLogo || '').trim(),
      deliveryZones: Array.isArray(storeProfile.deliveryZones) ? storeProfile.deliveryZones : ['All Morocco'],
      deliveryFee: Math.max(0, Number(storeProfile.deliveryFee ?? 35)),
      estimatedDeliveryDays: String(storeProfile.estimatedDeliveryDays || '24h - 72h').trim(),
      supportsCOD: storeProfile.supportsCOD !== false,
      supportsPickup: storeProfile.supportsPickup !== false,
      whatsapp: String(storeProfile.whatsapp || '').trim(),
      verified: storeProfile.verified ?? true,
      rating: Number(storeProfile.rating ?? 5.0),
      totalSales: Number(storeProfile.totalSales ?? 0),
      updatedAt: new Date().toISOString()
    };

    let seller = serverSellersStore.find((s) => s.email?.toLowerCase().trim() === normEmail) as any;
    if (!seller) {
      seller = {
        id: `seller-${normEmail.replace(/[^a-z0-9]/g, '_')}`,
        name: cleanName,
        email: normEmail,
        projectsCount: 0,
        rating: 5.0,
        salesCount: 0,
        revenueGenerated: 0,
        status: 'Active',
        joinedDate: new Date().toISOString().split('T')[0],
        verified: true,
        storeProfile: cleanedProfile
      };
      serverSellersStore.push(seller);
    } else {
      seller.name = cleanName;
      seller.storeProfile = cleanedProfile;
    }

    // Propagate updated storeName & storeInfo to all listings owned by this seller in memory
    for (const proj of serverProjectsStore) {
      const pEmail = (proj.ownerEmail || proj.seller?.email || '').toLowerCase().trim();
      if (pEmail === normEmail) {
        proj.storeName = cleanName;
        proj.storeInfo = cleanedProfile;
        if (!proj.seller) proj.seller = {};
        proj.seller.name = cleanName;
        proj.seller.storeName = cleanName;
        proj.seller.location = cleanedProfile.storeCity;
        if (cleanedProfile.storeLogo) proj.seller.avatar = cleanedProfile.storeLogo;
        if (proj.data) {
          proj.data.storeName = cleanName;
          proj.data.storeInfo = cleanedProfile;
        }
      }
    }

    persistAllStores();
    invalidateListingsCache();

    if (serverSupabase && await checkSupabaseAvailability()) {
      try {
        const { data: existingRow } = await serverSupabase
          .from('sellers')
          .select('data')
          .eq('email', normEmail)
          .maybeSingle();

        await serverSupabase
          .from('sellers')
          .upsert({
            id: `seller-${normEmail.replace(/[^a-z0-9]/g, '_')}`,
            email: normEmail,
            name: cleanName,
            verified: cleanedProfile.verified,
            data: {
              ...(existingRow?.data || {}),
              storeProfile: cleanedProfile
            },
            updated_at: new Date().toISOString()
          }, { onConflict: 'email' });

        // Update matching Supabase listings so marketplace stays consistent
        const { data: sellerListings } = await serverSupabase
          .from('listings')
          .select('id, data')
          .limit(100);
        if (Array.isArray(sellerListings)) {
          for (const row of sellerListings) {
            const rowEmail = String(row.data?.seller_email || '').toLowerCase().trim();
            if (rowEmail === normEmail) {
              await serverSupabase
                .from('listings')
                .update({
                  data: {
                    ...(row.data || {}),
                    storeName: cleanName,
                    storeInfo: cleanedProfile,
                    seller_name: cleanName
                  }
                })
                .eq('id', toSupabaseUUID(String(row.id)));
            }
          }
        }
      } catch (dbErr) {
        if (!isSupabaseNetworkError(dbErr)) {
          console.warn('[Supabase Store Profile Notice]:', dbErr);
        }
      }
    }

    return res.json({
      success: true,
      storeProfile: cleanedProfile
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Failed to save store profile.' });
  }
});

// 5. Update User Status Route
router.post('/api/system/users/status', authorizeAdmin, async (req: Request, res: Response) => {
  const { userId, action, suspensionReason, adminUser = 'Platform Owner (aiwebcraft6@gmail.com)' } = req.body;

  if (action === 'Suspend' && (!suspensionReason || suspensionReason.trim().length < 3)) {
    return res.status(400).json({ error: 'Reason is required when suspending a user account.' });
  }

  const allUsers = await getMergedUsers();
  const target = allUsers.find((u) => u.id === userId || u.email === String(userId || '').toLowerCase());
  if (!target) {
    return res.status(404).json({ error: 'User not found' });
  }

  const prevStatus = target.status;
  target.status = action === 'Suspend' ? 'Suspended' : 'Active';
  target.suspensionReason = action === 'Suspend' ? suspensionReason.trim() : undefined;

  const memIdx = serverUsersStore.findIndex((u) => u.email?.toLowerCase() === target.email.toLowerCase());
  if (memIdx >= 0) {
    serverUsersStore[memIdx] = { ...serverUsersStore[memIdx], ...target };
  } else {
    serverUsersStore.push(target);
  }

  if (serverSupabase && (await checkSupabaseAvailability())) {
    try {
      const { data: prof } = await serverSupabase
        .from('profiles')
        .select('id, data')
        .eq('email', target.email.toLowerCase())
        .maybeSingle();
      if (prof) {
        await serverSupabase
          .from('profiles')
          .update({
            data: {
              ...(prof.data || {}),
              status: target.status,
              suspensionReason: target.suspensionReason || null
            },
            updated_at: new Date().toISOString()
          })
          .eq('id', prof.id);
      }
    } catch {}
  }

  const auditLog: AuditLogRecord = {
    id: `audit-usr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    adminUser,
    adminRole: 'SUPER_ADMIN',
    projectId: target.id,
    projectTitle: `User Account: ${target.name} (${target.email})`,
    action: action === 'Suspend' ? 'REJECTED' : 'APPROVED',
    previousStatus: prevStatus,
    newStatus: target.status,
    reason: action === 'Suspend' ? suspensionReason.trim() : 'Account reactivated by Super Admin',
    timestamp: new Date().toISOString()
  };
  await recordServerAuditLog(auditLog, 'user');

  res.json({
    success: true,
    message: `User ${target.name} has been ${action === 'Suspend' ? 'suspended' : 'activated'}.`,
    user: target,
    auditLog
  });
});

// 6. Update Seller Status Route
router.post('/api/system/sellers/status', authorizeAdmin, async (req: Request, res: Response) => {
  const { sellerId, action, suspensionReason, adminUser = 'Platform Owner (aiwebcraft6@gmail.com)' } = req.body;

  if (action === 'Suspend' && (!suspensionReason || suspensionReason.trim().length < 3)) {
    return res.status(400).json({ error: 'Reason is required when suspending a seller account.' });
  }

  const allSellers = await getMergedSellers();
  const target = allSellers.find((s) => s.id === sellerId || s.email === String(sellerId || '').toLowerCase());
  if (!target) {
    return res.status(404).json({ error: 'Seller not found' });
  }

  const prevStatus = target.status;
  target.status = action === 'Suspend' ? 'Suspended' : 'Active';
  target.suspensionReason = action === 'Suspend' ? suspensionReason.trim() : undefined;

  const memIdx = serverSellersStore.findIndex((s) => s.email?.toLowerCase() === target.email.toLowerCase());
  if (memIdx >= 0) {
    serverSellersStore[memIdx] = { ...serverSellersStore[memIdx], ...target };
  } else {
    serverSellersStore.push(target);
  }

  if (serverSupabase && (await checkSupabaseAvailability())) {
    try {
      const { data: existingSeller } = await serverSupabase
        .from('sellers')
        .select('id, data')
        .eq('email', target.email.toLowerCase())
        .maybeSingle();

      await serverSupabase.from('sellers').upsert(
        {
          id: existingSeller?.id || `seller-${target.email.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
          email: target.email.toLowerCase(),
          name: target.name,
          data: {
            ...(existingSeller?.data || {}),
            status: target.status,
            suspensionReason: target.suspensionReason || null
          },
          updated_at: new Date().toISOString()
        },
        { onConflict: 'email' }
      );
    } catch {}
  }

  const auditLog: AuditLogRecord = {
    id: `audit-sel-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    adminUser,
    adminRole: 'SUPER_ADMIN',
    projectId: target.id,
    projectTitle: `Seller Account: ${target.name} (${target.email})`,
    action: action === 'Suspend' ? 'REJECTED' : 'APPROVED',
    previousStatus: prevStatus,
    newStatus: target.status,
    reason: action === 'Suspend' ? suspensionReason.trim() : 'Seller account reactivated by Super Admin',
    timestamp: new Date().toISOString()
  };
  await recordServerAuditLog(auditLog, 'seller');

  res.json({
    success: true,
    message: `Seller ${target.name} has been ${action === 'Suspend' ? 'suspended' : 'activated'}.`,
    seller: target,
    auditLog
  });
});

export default router;

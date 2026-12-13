import { Router, Request, Response } from 'express';
import { authorizeAdmin } from '../../middleware/authMiddleware.js';
import { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError } from '../../config.js';
import { 
  serverProjectsStore, 
  serverOrdersStore, 
  serverCustomRequestsStore, 
  serverSellersStore, 
  serverAuditLogsStore,
  serverPlatformSettingsStore,
  persistAllStores, 
  ProjectRecord, 
  AuditLogRecord 
} from '../../store.js';
import { toSupabaseUUID, invalidateListingsCache, findSupabaseUserUUID } from '../listingRoutes.js';
import { invalidateMessagesCache } from '../messageRoutes.js';
import { invalidateOrdersCache, getMergedOrders } from '../orderRoutes.js';
import { invalidateCustomRequestsCache } from '../customRequestRoutes.js';
import { recordServerAuditLog } from './aiSentinelRoutes.js';

const router = Router();

// Helper to return actual uploaded files or empty array
export function generateDefaultSecureFiles(title: string = 'Digital Project', platform: string = 'React & Node.js') {
  return [];
}

// Helper to load Supabase listings into ProjectRecord format with strict deduplication
export async function getMergedProjects(): Promise<ProjectRecord[]> {
  const projectsMap = new Map<string, ProjectRecord>();

  // 1. Add serverProjectsStore first
  serverProjectsStore.forEach(p => {
    if (!p || !p.id) return;
    const cleanId = String(p.id).trim();
    projectsMap.set(cleanId, { ...p, id: cleanId });
  });

  // 2. Fetch from Supabase listings table if available
  if (serverSupabase && await checkSupabaseAvailability()) {
    try {
      const [{ data: dbListings }, { data: dbProfiles }] = await Promise.all([
        serverSupabase
          .from('listings')
          .select('*')
          .order('created_at', { ascending: false }),
        serverSupabase
          .from('profiles')
          .select('id, email, full_name')
      ]);

      const profileById = new Map<string, { email: string; fullName: string }>();
      if (Array.isArray(dbProfiles)) {
        for (const prof of dbProfiles) {
          if (prof?.id && prof?.email) {
            profileById.set(String(prof.id).toLowerCase().trim(), {
              email: String(prof.email).toLowerCase().trim(),
              fullName: String(prof.full_name || '').trim()
            });
          }
        }
      }

      if (dbListings && Array.isArray(dbListings)) {
        dbListings.forEach((item: any) => {
          const dbId = String(item.id || '').trim();
          if (!dbId) return;

          let mappedStatus: 'Draft' | 'Pending Review' | 'Approved' | 'Rejected' | 'Sold' = 'Pending Review';
          if (item.status === 'approved') mappedStatus = 'Approved';
          else if (item.status === 'rejected') mappedStatus = 'Rejected';
          else if (item.status === 'sold') mappedStatus = 'Sold';
          else if (item.status === 'draft') mappedStatus = 'Draft';
          else if (item.status === 'pending') mappedStatus = 'Pending Review';

          const sellerIdKey = String(item.seller_id || '').toLowerCase().trim();
          const matchedProfile = sellerIdKey ? profileById.get(sellerIdKey) : undefined;
          const itemTitle = (item.title || '').toLowerCase().trim();
          const itemEmail = (
            item.data?.seller_email ||
            item.data?.sellerEmail ||
            item.seller_email ||
            matchedProfile?.email ||
            ''
          ).toLowerCase().trim();

          let matchedKey: string | null = null;

          for (const [key, existing] of projectsMap.entries()) {
            const exTitle = (existing.title || '').toLowerCase().trim();
            const exEmail = (existing.ownerEmail || existing.seller?.email || '').toLowerCase().trim();
            const exUuid = toSupabaseUUID(existing.id);

            if (
              key === dbId ||
              existing.id === dbId ||
              exUuid === dbId ||
              (itemTitle !== '' && exTitle === itemTitle && itemEmail !== '' && exEmail === itemEmail)
            ) {
              matchedKey = key;
              break;
            }
          }

          const existing = matchedKey ? projectsMap.get(matchedKey) : undefined;
          const targetId = existing ? existing.id : dbId;
          const resolvedOwnerEmail = itemEmail || existing?.ownerEmail || existing?.seller?.email || '';
          const resolvedStoreName =
            item.data?.storeName ||
            item.data?.storeInfo?.storeName ||
            existing?.storeName ||
            item.data?.seller_name ||
            item.seller_name ||
            matchedProfile?.fullName ||
            (resolvedOwnerEmail ? resolvedOwnerEmail.split('@')[0] : 'Verified Seller');

          const askingVal = Number(item.price !== undefined && item.price !== null ? item.price : (item.asking_price || 0)) || 0;
          const resolvedStock = Number(item.data?.stockQuantity ?? item.data?.stock ?? item.stock ?? existing?.stockQuantity ?? existing?.stock ?? 1);
          const resolvedGallery =
            Array.isArray(item.gallery) && item.gallery.length > 0
              ? item.gallery
              : Array.isArray(item.data?.gallery) && item.data.gallery.length > 0
              ? item.data.gallery
              : existing?.gallery;

          const projectRecord: ProjectRecord = {
            id: targetId,
            title: item.title || existing?.title || 'Untitled Project',
            tagline: item.tagline || existing?.tagline || '',
            description: item.description || existing?.description || '',
            longDescription: item.long_description || item.description || existing?.longDescription || '',
            category: item.category || existing?.category || 'Electronics',
            platform: item.platform || (Array.isArray(item.tech_stack) ? item.tech_stack.join(', ') : 'Physical Product'),
            askingPrice: askingVal || existing?.askingPrice || 0,
            originalPrice: Number(item.data?.originalPrice ?? existing?.originalPrice) || undefined,
            isNegotiable: Boolean(item.data?.isNegotiable ?? existing?.isNegotiable),
            currency: item.currency || existing?.currency || 'MAD',
            condition: item.data?.condition || item.condition || existing?.condition || 'New',
            city: item.data?.city || item.city || existing?.city || 'Casablanca',
            stock: resolvedStock,
            stockQuantity: resolvedStock,
            shippingFee: Number(item.data?.shippingFee ?? existing?.shippingFee ?? 35),
            estimatedDelivery: item.data?.estimatedDelivery || existing?.estimatedDelivery || '24h - 72h',
            brand: item.data?.brand || existing?.brand || '',
            specs: item.data?.specs || existing?.specs || {},
            deliveryMethods: item.data?.deliveryMethods || existing?.deliveryMethods,
            storeName: resolvedStoreName,
            storeInfo: item.data?.storeInfo || existing?.storeInfo,
            viewsCount: Number(item.data?.viewsCount ?? item.views_count ?? existing?.viewsCount ?? 0),
            monthlyRevenue: Number(item.monthly_revenue) || existing?.monthlyRevenue || 0,
            monthlyProfit: Number(item.monthly_profit) || existing?.monthlyProfit || 0,
            sellerStatus: mappedStatus,
            rejectionReason: item.data?.rejectionReason || existing?.rejectionReason,
            submittedAt: item.created_at || existing?.submittedAt || new Date().toISOString(),
            createdAt: item.created_at || existing?.createdAt || new Date().toISOString(),
            approvedAt: item.data?.approvedAt || existing?.approvedAt || (mappedStatus === 'Approved' ? item.created_at : undefined),
            techStack: item.tech_stack || existing?.techStack || [],
            demoUrl: item.demo_url || existing?.demoUrl || '',
            videoUrl: item.video_url || existing?.videoUrl || '',
            imageUrl: (item.image_url && !String(item.image_url).includes('unsplash.com')) ? item.image_url : ((existing?.imageUrl && !String(existing.imageUrl).includes('unsplash.com')) ? existing.imageUrl : '/souqvab-default-product.jpg'),
            gallery: resolvedGallery,
            seller: {
              id: item.seller_id || resolvedOwnerEmail || existing?.seller?.id || 'sel-creator',
              name: resolvedStoreName,
              storeName: resolvedStoreName,
              email: resolvedOwnerEmail,
              avatar: (item.seller_avatar && !String(item.seller_avatar).includes('unsplash.com')) ? item.seller_avatar : ((existing?.seller?.avatar && !String(existing.seller.avatar).includes('unsplash.com')) ? existing.seller.avatar : ''),
              verified: item.is_verified ?? (existing?.seller?.verified ?? true)
            },
            ownerEmail: resolvedOwnerEmail,
            whatsappNumber: item.data?.handoverCredentials?.whatsappNumber || item.whatsapp_number || existing?.whatsappNumber || existing?.handoverCredentials?.whatsappNumber || item.data?.whatsappNumber || '',
            handoverCredentials: item.data?.handoverCredentials || item.handover_credentials || existing?.handoverCredentials || {},
            data: item.data || existing?.data || {},
            secureFiles: (item.data?.secureFiles && item.data.secureFiles.length > 0)
              ? item.data.secureFiles
              : ((item.secure_files && item.secure_files.length > 0)
                  ? item.secure_files
                  : ((existing?.secureFiles && existing.secureFiles.length > 0)
                      ? existing.secureFiles
                      : [])),
            escrowStatus: existing?.escrowStatus || 'Inactive',
            escrowSteps: existing?.escrowSteps || { domainTransferred: false, codeTransferred: false, accountsTransferred: false },
            isModifiedAfterApproval: Boolean(item.data?.isModifiedAfterApproval || item.is_modified_after_approval || existing?.isModifiedAfterApproval),
            hasPendingChanges: Boolean(item.data?.hasPendingChanges || item.has_pending_changes || existing?.hasPendingChanges),
            lastModifiedAt: item.data?.lastModifiedAt || item.last_modified_at || existing?.lastModifiedAt
          };

          if (matchedKey) {
            projectsMap.set(matchedKey, projectRecord);
          } else {
            projectsMap.set(dbId, projectRecord);
          }
        });
      }
    } catch (e) {
      if (!isSupabaseNetworkError(e)) {
        console.warn('Error fetching Supabase listings for admin:', e);
      }
    }
  }

  // Final strict deduplication pass by ID, UUID, or title+ownerEmail
  const uniqueList: ProjectRecord[] = [];
  const seenKeys = new Set<string>();

  for (const proj of projectsMap.values()) {
    if (!proj || !proj.id) continue;
    const cleanId = String(proj.id).trim();
    const uuid = toSupabaseUUID(cleanId);
    const titleKey = `${(proj.title || '').toLowerCase().trim()}::${(proj.ownerEmail || '').toLowerCase().trim()}`;

    if (seenKeys.has(cleanId) || seenKeys.has(uuid) || (proj.title && seenKeys.has(titleKey))) {
      continue;
    }

    seenKeys.add(cleanId);
    seenKeys.add(uuid);
    if (proj.title) seenKeys.add(titleKey);

    uniqueList.push(proj);
  }

  return uniqueList;
}

// 1. Sync Projects Route
router.post('/api/system/sync-projects', authorizeAdmin, (req: Request, res: Response) => {
  const { projects } = req.body;
  if (Array.isArray(projects)) {
    projects.forEach((proj: ProjectRecord) => {
      if (!proj || !proj.id) return;
      if (!proj.secureFiles || proj.secureFiles.length === 0) {
        proj.secureFiles = generateDefaultSecureFiles(proj.title, proj.platform);
      }
      const projTitle = (proj.title || '').toLowerCase().trim();
      const projEmail = (proj.ownerEmail || proj.seller?.email || '').toLowerCase().trim();
      const projUuid = toSupabaseUUID(String(proj.id));

      const idx = serverProjectsStore.findIndex((p) => {
        const pTitle = (p.title || '').toLowerCase().trim();
        const pEmail = (p.ownerEmail || p.seller?.email || '').toLowerCase().trim();
        return (
          p.id === proj.id ||
          toSupabaseUUID(String(p.id)) === projUuid ||
          (projTitle !== '' && pTitle === projTitle && projEmail !== '' && pEmail === projEmail)
        );
      });

      if (idx >= 0) {
        serverProjectsStore[idx] = { ...serverProjectsStore[idx], ...proj };
      } else {
        serverProjectsStore.push(proj);
      }
    });
    persistAllStores();
  }
  res.json({ success: true, total: serverProjectsStore.length });
});

// 2. Purge All Projects and Messages Route
router.post('/api/system/purge-projects', authorizeAdmin, async (req: Request, res: Response) => {
  try {
    // 1. Clear in-memory server stores
    serverProjectsStore.length = 0;
    serverOrdersStore.length = 0;
    serverCustomRequestsStore.length = 0;
    serverSellersStore.length = 0;
    serverAuditLogsStore.length = 0;
    persistAllStores();

    // 2. Invalidate all route caches
    invalidateListingsCache();
    invalidateMessagesCache();
    invalidateOrdersCache();
    invalidateCustomRequestsCache();

    // 3. Clear Supabase tables if connected
    if (serverSupabase && await checkSupabaseAvailability()) {
      try {
        await serverSupabase.from('listings').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      } catch (e) {
        console.warn('Purge Supabase listings warning:', e);
      }
      try {
        await serverSupabase.from('messages').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      } catch (e) {
        console.warn('Purge Supabase messages warning:', e);
      }
      try {
        await serverSupabase.from('support_tickets').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      } catch (e) {
        console.warn('Purge Supabase support_tickets warning:', e);
      }
      try {
        await serverSupabase.from('orders').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      } catch (e) {
        console.warn('Purge Supabase orders warning:', e);
      }
      try {
        await serverSupabase.from('custom_requests').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      } catch (e) {
        console.warn('Purge Supabase custom_requests warning:', e);
      }
    }

    res.json({
      success: true,
      message: 'All test projects, messages, chats, support tickets, and orders purged successfully.'
    });
  } catch (err: any) {
    console.error('Error purging system data:', err);
    res.status(500).json({
      success: false,
      error: err?.message || 'Failed to purge system data on server.'
    });
  }
});

// 3. Get Projects Route
router.get('/api/system/projects', authorizeAdmin, async (req: Request, res: Response) => {
  const allProjects = await getMergedProjects();
  res.json({
    success: true,
    projects: allProjects
  });
});

// 4. Get Stats Route (Live Aggregated Supabase + Server Metrics)
router.get('/api/system/stats', authorizeAdmin, async (req: Request, res: Response) => {
  try {
    const { getMergedUsers, getMergedSellers } = await import('./userSellerRoutes.js');
    const [allProjects, allUsers, allSellers, allOrders] = await Promise.all([
      getMergedProjects(),
      getMergedUsers(),
      getMergedSellers(),
      getMergedOrders(true)
    ]);

    const total = allProjects.length;
    const pending = allProjects.filter((p) => p.sellerStatus === 'Pending Review').length;
    const approved = allProjects.filter((p) => p.sellerStatus === 'Approved').length;
    const rejected = allProjects.filter((p) => p.sellerStatus === 'Rejected').length;
    const sold = allProjects.filter((p) => p.sellerStatus === 'Sold').length;
    const draft = allProjects.filter((p) => p.sellerStatus === 'Draft').length;
    const totalValuation = allProjects
      .filter((p) => p.sellerStatus === 'Approved')
      .reduce((sum, p) => sum + (Number(p.askingPrice || 0) * Math.max(1, Number(p.stockQuantity ?? p.stock ?? 1))), 0);
    const totalViews = allProjects.reduce((sum, p) => sum + Number(p.viewsCount || 0), 0);

    const activeOrders = allOrders.filter(
      (o) => o.deliveryStatus !== 'Cancelled' && o.deliveryStatus !== 'Refunded'
    );
    const completedOrders = allOrders.filter((o) => o.deliveryStatus === 'Completed');
    const pendingDeliveries = allOrders.filter(
      (o) => o.deliveryStatus === 'Delivery Pending' || o.deliveryStatus === 'Buyer Inspection' || o.deliveryStatus === 'Payment Confirmed'
    );
    const disputedOrders = allOrders.filter((o) => o.deliveryStatus === 'Disputed');
    const escrowOrders = allOrders.filter(
      (o) =>
        o.deliveryStatus !== 'Completed' &&
        o.deliveryStatus !== 'Cancelled' &&
        o.deliveryStatus !== 'Refunded'
    );

    const commissionPct = Number(serverPlatformSettingsStore.commissionPercentage ?? 7);
    const totalOrderValue = activeOrders.reduce((sum, o) => sum + Number(o.askingPrice || 0), 0);
    const completedOrderValue = completedOrders.reduce((sum, o) => sum + Number(o.askingPrice || 0), 0);
    const platformCommission = Math.round(
      completedOrders.reduce((sum, o) => {
        const fee = Number(o.commissionAmount || 0);
        return sum + (fee > 0 ? fee : Number(o.askingPrice || 0) * (commissionPct / 100));
      }, 0) * 100
    ) / 100;
    const escrowLockedFunds = escrowOrders.reduce((sum, o) => sum + Number(o.askingPrice || 0), 0);

    let openTicketsCount = 0;
    let pendingCustomRequestsCount = serverCustomRequestsStore.filter(
      (r) => r.status === 'PENDING_REVIEW'
    ).length;

    if (serverSupabase && (await checkSupabaseAvailability())) {
      try {
        const [{ data: tickets }, { data: customReqs }] = await Promise.all([
          serverSupabase.from('support_tickets').select('id, status'),
          serverSupabase.from('custom_requests').select('id, status')
        ]);
        if (Array.isArray(tickets)) {
          openTicketsCount = tickets.filter((t: any) => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length;
        }
        if (Array.isArray(customReqs)) {
          pendingCustomRequestsCount = customReqs.filter((r: any) => r.status === 'PENDING_REVIEW' || r.status === 'NEW' || r.status === 'IN_REVIEW').length;
        }
      } catch {}
    }

    res.json({
      success: true,
      stats: {
        totalUsers: allUsers.length,
        totalSellers: allSellers.length,
        verifiedSellersCount: allSellers.filter((s: any) => s.verificationStatus === 'Verified').length,
        totalProjects: total,
        pendingCount: pending,
        approvedCount: approved,
        rejectedCount: rejected,
        soldCount: sold,
        draftCount: draft,
        totalMarketplaceValue: totalValuation,
        totalViews,
        totalOrders: allOrders.length,
        totalSalesCount: completedOrders.length,
        totalOrderValue,
        completedOrderValue,
        platformCommission,
        escrowLockedFunds,
        pendingDeliveriesCount: pendingDeliveries.length,
        openDisputesCount: disputedOrders.length,
        openTicketsCount,
        pendingCustomRequestsCount,
        commissionPercentage: commissionPct
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to compute stats' });
  }
});

// 5. Approve Route
router.post('/api/system/approve', authorizeAdmin, async (req: Request, res: Response) => {
  const { projectId, adminUser = 'Platform Owner (aiwebcraft6@gmail.com)', project: incomingProject } = req.body;
  
  let proj = serverProjectsStore.find(
    (p) => p.id === projectId || toSupabaseUUID(String(p.id)) === toSupabaseUUID(String(projectId))
  );

  if (proj && incomingProject?.handoverCredentials) {
    proj.handoverCredentials = {
      ...(proj.handoverCredentials || {}),
      ...incomingProject.handoverCredentials
    };
  }

  if (!proj && incomingProject) {
    proj = {
      ...incomingProject,
      id: incomingProject.id || projectId
    };
    if (!proj.secureFiles || proj.secureFiles.length === 0) {
      proj.secureFiles = generateDefaultSecureFiles(proj.title, proj.platform);
    }
  }

  // If still not found, check Supabase
  if (!proj && serverSupabase && await checkSupabaseAvailability()) {
    try {
      const validUUID = toSupabaseUUID(String(projectId));
      const { data: dbItem } = await serverSupabase
        .from('listings')
        .select('*')
        .eq('id', validUUID)
        .maybeSingle();

      if (dbItem) {
        const dbOwnerEmail = (
          dbItem.data?.seller_email ||
          dbItem.seller_email ||
          incomingProject?.ownerEmail ||
          incomingProject?.seller?.email ||
          ''
        )
          .toLowerCase()
          .trim();
        const dbStoreName =
          dbItem.data?.storeName ||
          dbItem.data?.storeInfo?.storeName ||
          incomingProject?.storeName ||
          dbItem.data?.seller_name ||
          dbItem.seller_name ||
          (dbOwnerEmail ? dbOwnerEmail.split('@')[0] : 'Seller');
        proj = {
          id: projectId,
          title: dbItem.title || 'Untitled Product',
          tagline: dbItem.tagline || '',
          description: dbItem.description || '',
          category: dbItem.category || 'Electronics',
          askingPrice: Number(dbItem.price ?? dbItem.asking_price) || 0,
          currency: dbItem.currency || 'MAD',
          condition: dbItem.data?.condition || 'New',
          city: dbItem.data?.city || 'Casablanca',
          stock: Number(dbItem.data?.stock ?? dbItem.data?.stockQuantity ?? 1),
          stockQuantity: Number(dbItem.data?.stockQuantity ?? dbItem.data?.stock ?? 1),
          deliveryMethods: dbItem.data?.deliveryMethods || incomingProject?.deliveryMethods,
          storeName: dbStoreName,
          storeInfo: dbItem.data?.storeInfo || incomingProject?.storeInfo,
          ownerEmail: dbOwnerEmail,
          monthlyRevenue: Number(dbItem.monthly_revenue) || 0,
          monthlyProfit: Number(dbItem.monthly_profit) || 0,
          sellerStatus: 'Pending Review',
          createdAt: dbItem.created_at || new Date().toISOString(),
          techStack: dbItem.tech_stack || [],
          demoUrl: dbItem.demo_url || '',
          imageUrl: (dbItem.image_url && !String(dbItem.image_url).includes('unsplash.com')) ? dbItem.image_url : '/souqvab-default-product.jpg',
          gallery: dbItem.data?.gallery || incomingProject?.gallery,
          data: dbItem.data || incomingProject?.data || {},
          seller: {
            id: dbItem.seller_id || dbOwnerEmail || 'sel-creator',
            name: dbStoreName,
            storeName: dbStoreName,
            email: dbOwnerEmail,
            avatar: dbItem.data?.seller_avatar || dbItem.seller_avatar || '',
            verified: dbItem.is_verified ?? true
          },
          whatsappNumber: dbItem.data?.whatsappNumber || dbItem.data?.handoverCredentials?.whatsappNumber || incomingProject?.whatsappNumber || '',
          handoverCredentials: dbItem.data?.handoverCredentials || dbItem.handover_credentials || dbItem.handoverCredentials || incomingProject?.handoverCredentials,
          secureFiles: (dbItem.data?.secureFiles && dbItem.data.secureFiles.length > 0)
            ? dbItem.data.secureFiles
            : ((dbItem.secure_files && dbItem.secure_files.length > 0)
                ? dbItem.secure_files
                : generateDefaultSecureFiles(dbItem.title, dbItem.platform)),
          escrowStatus: 'Inactive',
          escrowSteps: { domainTransferred: false, codeTransferred: false, accountsTransferred: false }
        };
      }
    } catch (e) {
      console.warn('Supabase lookup on approve warning:', e);
    }
  }

  if (!proj) {
    proj = {
      id: projectId,
      title: incomingProject?.title || 'Approved Digital Asset',
      tagline: incomingProject?.tagline || '',
      category: (incomingProject?.category === 'SaaS' ? 'Shopify' : incomingProject?.category) || 'Shopify',
      askingPrice: Number(incomingProject?.askingPrice) || 0, currency: incomingProject?.currency || 'MAD',
      monthlyRevenue: Number(incomingProject?.monthlyRevenue) || 0,
      monthlyProfit: Number(incomingProject?.monthlyProfit) || 0,
      ownerEmail: incomingProject?.ownerEmail || incomingProject?.seller?.email || '',
      storeName: incomingProject?.storeName || incomingProject?.seller?.storeName,
      storeInfo: incomingProject?.storeInfo,
      sellerStatus: 'Approved',
      createdAt: new Date().toISOString(),
      escrowStatus: 'Inactive',
      escrowSteps: { domainTransferred: false, codeTransferred: false, accountsTransferred: false },
      handoverCredentials: incomingProject?.handoverCredentials,
      secureFiles: (incomingProject?.secureFiles && incomingProject.secureFiles.length > 0)
        ? incomingProject.secureFiles
        : generateDefaultSecureFiles(incomingProject?.title || 'App', 'Shopify')
    };
  }

  const previousStatus = proj.sellerStatus || 'Pending Review';
  const preservedOwnerEmail = (
    proj.ownerEmail ||
    (proj as any).seller_email ||
    (proj.data as any)?.seller_email ||
    incomingProject?.ownerEmail ||
    incomingProject?.seller?.email ||
    ''
  )
    .toLowerCase()
    .trim();
  const preservedStoreName =
    (proj as any).storeName ||
    (proj.data as any)?.storeName ||
    (proj.data as any)?.storeInfo?.storeName ||
    proj.seller?.storeName ||
    incomingProject?.storeName ||
    proj.seller?.name ||
    (preservedOwnerEmail.includes('@') ? preservedOwnerEmail.split('@')[0] : 'Verified Seller');
  const preservedStoreInfo = (proj as any).storeInfo || (proj.data as any)?.storeInfo || incomingProject?.storeInfo;

  proj.ownerEmail = preservedOwnerEmail;
  (proj as any).seller_email = preservedOwnerEmail;
  (proj as any).storeName = preservedStoreName;
  if (preservedStoreInfo) (proj as any).storeInfo = preservedStoreInfo;
  if (!proj.seller) proj.seller = {} as any;
  proj.seller.email = preservedOwnerEmail;
  proj.seller.storeName = preservedStoreName;
  if (!proj.seller.name || proj.seller.name === 'Creator') {
    proj.seller.name = preservedStoreName;
  }

  proj.sellerStatus = 'Approved';
  proj.approvedAt = new Date().toISOString();
  proj.isModifiedAfterApproval = false;
  proj.hasPendingChanges = false;
  proj.rejectionReason = undefined;
  if (incomingProject?.handoverCredentials) {
    proj.handoverCredentials = { ...(proj.handoverCredentials || {}), ...incomingProject.handoverCredentials };
  }

  // Sync to Supabase listings table with status: approved
  if (serverSupabase && await checkSupabaseAvailability()) {
    try {
      const validUUID = toSupabaseUUID(String(proj.id));
      const matchedUserUuid = await findSupabaseUserUUID(preservedOwnerEmail);
      const techStackArray = Array.isArray(proj.techStack)
        ? proj.techStack
        : [
            ...(proj.techStack?.frontend || []),
            ...(proj.techStack?.backend || []),
            ...(proj.techStack?.database || [])
          ];

      const resolvedHandoverCreds = proj.handoverCredentials || (incomingProject && incomingProject.handoverCredentials) || (proj.data as any)?.handoverCredentials || {};

      const payload = {
        id: validUUID,
        seller_id: matchedUserUuid,
        title: proj.title || 'Untitled Product',
        tagline: proj.tagline || '',
        description: proj.description || '',
        category: proj.category || 'Electronics',
        platform: proj.platform || (techStackArray.length > 0 ? techStackArray.join(', ') : 'Physical Product'),
        price: Number(proj.askingPrice) || 0,
        asking_price: Number(proj.askingPrice) || 0,
        currency: proj.currency || 'MAD',
        monthly_revenue: Number(proj.monthlyRevenue) || 0,
        monthly_profit: Number(proj.monthlyProfit) || 0,
        tech_stack: techStackArray,
        demo_url: proj.demoUrl || '',
        video_url: (proj as any).videoUrl || '',
        image_url: (proj.imageUrl && !String(proj.imageUrl).includes('unsplash.com')) ? proj.imageUrl : '/souqvab-default-product.jpg',
        status: 'approved',
        is_verified: proj.seller?.verified ?? true,
        data: {
          ...(proj.data || {}),
          condition: (proj as any).condition || (proj.data as any)?.condition || 'New',
          city: (proj as any).city || (proj.data as any)?.city || 'Casablanca',
          stock: (proj as any).stock ?? (proj.data as any)?.stock ?? 1,
          stockQuantity: (proj as any).stockQuantity ?? (proj.data as any)?.stockQuantity ?? (proj as any).stock ?? 1,
          deliveryMethods: (proj as any).deliveryMethods || (proj.data as any)?.deliveryMethods,
          storeName: preservedStoreName,
          storeInfo: preservedStoreInfo,
          seller_name: preservedStoreName,
          seller_email: preservedOwnerEmail,
          seller_avatar: (proj.seller?.avatar && !String(proj.seller.avatar).includes('unsplash.com')) ? proj.seller.avatar : '',
          whatsappNumber: (resolvedHandoverCreds as any)?.whatsappNumber || (proj as any).whatsappNumber || '',
          secureFiles: proj.secureFiles || [],
          handoverCredentials: resolvedHandoverCreds,
          approvedAt: proj.approvedAt,
          rejectionReason: null,
          isModifiedAfterApproval: false,
          hasPendingChanges: false
        }
      };

      let upsertRes = await serverSupabase
        .from('listings')
        .upsert([payload], { onConflict: 'id' });

      if (upsertRes.error && !isSupabaseNetworkError(upsertRes.error)) {
        console.warn('Supabase update upon approval notice, retrying minimal payload:', upsertRes.error.message);
        const minimalPayload: any = {
          id: validUUID,
          title: payload.title,
          tagline: payload.tagline,
          description: payload.description,
          category: payload.category,
          price: payload.price,
          asking_price: payload.asking_price,
          status: 'approved',
          image_url: payload.image_url,
          is_verified: true,
          data: payload.data
        };
        const retryRes = await serverSupabase
          .from('listings')
          .upsert([minimalPayload], { onConflict: 'id' });
        if (retryRes.error && !isSupabaseNetworkError(retryRes.error)) {
          console.warn('Supabase retry update upon approval notice:', retryRes.error.message);
        }
      }
    } catch (e) {
      if (!isSupabaseNetworkError(e)) {
        console.warn('Supabase update upon approval warning:', e);
      }
    }
  }

  // Update in-memory server store & persist
  const storeIdx = serverProjectsStore.findIndex(
    p => p.id === proj.id || toSupabaseUUID(String(p.id)) === toSupabaseUUID(String(proj.id))
  );
  if (storeIdx >= 0) {
    serverProjectsStore[storeIdx] = { ...serverProjectsStore[storeIdx], ...proj };
  } else {
    serverProjectsStore.unshift(proj);
  }
  persistAllStores();

  // Immediately invalidate listings cache so Marketplace shows approved project instantly
  invalidateListingsCache();

  const auditLog: AuditLogRecord = {
    id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    adminUser,
    adminRole: 'SUPER_ADMIN',
    projectId: proj.id,
    projectTitle: proj.title,
    action: 'APPROVED',
    previousStatus,
    newStatus: 'Approved',
    timestamp: new Date().toISOString()
  };
  await recordServerAuditLog(auditLog, 'listing');

  res.json({
    success: true,
    message: `Project "${proj.title}" has been approved and is now live in the Marketplace.`,
    project: proj,
    auditLog
  });
});

// 6. Reject Route
router.post('/api/system/reject', authorizeAdmin, async (req: Request, res: Response) => {
  const { projectId, rejectionReason, adminUser = 'Platform Owner (aiwebcraft6@gmail.com)', project: incomingProject } = req.body;

  if (!rejectionReason || rejectionReason.trim().length < 3) {
    return res.status(400).json({
      error: 'Rejection reason is required (at least 3 characters).'
    });
  }

  let proj = serverProjectsStore.find((p) => p.id === projectId || toSupabaseUUID(String(p.id)) === toSupabaseUUID(String(projectId)));

  if (!proj && serverSupabase && await checkSupabaseAvailability()) {
    try {
      const validUUID = toSupabaseUUID(String(projectId));
      const { data: dbItem } = await serverSupabase
        .from('listings')
        .select('*')
        .eq('id', validUUID)
        .maybeSingle();
      if (dbItem) {
        const dbOwnerEmail = (dbItem.data?.seller_email || dbItem.seller_email || incomingProject?.ownerEmail || '').toLowerCase().trim();
        const dbStoreName = dbItem.data?.storeName || dbItem.data?.storeInfo?.storeName || incomingProject?.storeName || dbItem.seller_name || 'Seller';
        proj = {
          id: projectId,
          title: dbItem.title || 'Product Listing',
          tagline: dbItem.tagline || '',
          category: dbItem.category || 'Electronics',
          askingPrice: Number(dbItem.price ?? dbItem.asking_price) || 0,
          currency: dbItem.currency || 'MAD',
          monthlyRevenue: Number(dbItem.monthly_revenue) || 0,
          monthlyProfit: Number(dbItem.monthly_profit) || 0,
          ownerEmail: dbOwnerEmail,
          storeName: dbStoreName,
          storeInfo: dbItem.data?.storeInfo || incomingProject?.storeInfo,
          data: dbItem.data || incomingProject?.data || {},
          sellerStatus: 'Rejected',
          createdAt: dbItem.created_at || new Date().toISOString(),
          escrowStatus: 'Inactive',
          escrowSteps: { domainTransferred: false, codeTransferred: false, accountsTransferred: false }
        };
      }
    } catch {}
  }

  if (!proj && incomingProject) {
    proj = { ...incomingProject, id: incomingProject.id || projectId };
  }

  if (!proj) {
    proj = {
      id: projectId,
      title: incomingProject?.title || 'Product Listing',
      tagline: '',
      category: 'Electronics',
      askingPrice: 0, currency: 'MAD',
      monthlyRevenue: 0,
      monthlyProfit: 0,
      ownerEmail: incomingProject?.ownerEmail || '',
      storeName: incomingProject?.storeName,
      storeInfo: incomingProject?.storeInfo,
      sellerStatus: 'Rejected',
      createdAt: new Date().toISOString(),
      escrowStatus: 'Inactive',
      escrowSteps: { domainTransferred: false, codeTransferred: false, accountsTransferred: false }
    };
  }

  const previousStatus = proj.sellerStatus || 'Pending Review';
  proj.sellerStatus = 'Rejected';
  proj.rejectionReason = rejectionReason.trim();
  proj.isModifiedAfterApproval = false;
  proj.hasPendingChanges = false;

  const rejStoreIdx = serverProjectsStore.findIndex(
    (p) => p.id === proj!.id || toSupabaseUUID(String(p.id)) === toSupabaseUUID(String(proj!.id))
  );
  if (rejStoreIdx >= 0) {
    serverProjectsStore[rejStoreIdx] = { ...serverProjectsStore[rejStoreIdx], ...proj };
  } else {
    serverProjectsStore.unshift(proj);
  }
  persistAllStores();

  // Update Supabase listings table with status: rejected while preserving ownership & store metadata
  if (serverSupabase && await checkSupabaseAvailability()) {
    try {
      const validUUID = toSupabaseUUID(String(projectId));
      const resolvedOwner = (proj.ownerEmail || (proj.data as any)?.seller_email || '').toLowerCase().trim();
      await serverSupabase
        .from('listings')
        .update({
          status: 'rejected',
          data: {
            ...(proj.data || {}),
            seller_email: resolvedOwner,
            storeName: (proj as any).storeName || (proj.data as any)?.storeName,
            storeInfo: (proj as any).storeInfo || (proj.data as any)?.storeInfo,
            rejectionReason: rejectionReason.trim(),
            isModifiedAfterApproval: false,
            hasPendingChanges: false
          }
        })
        .eq('id', validUUID);
    } catch (e) {
      if (!isSupabaseNetworkError(e)) {
        console.warn('Supabase update upon rejection warning:', e);
      }
    }
  }

  // Invalidate cache
  invalidateListingsCache();

  const auditLog: AuditLogRecord = {
    id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    adminUser,
    adminRole: 'SUPER_ADMIN',
    projectId: proj.id,
    projectTitle: proj.title,
    action: 'REJECTED',
    previousStatus,
    newStatus: 'Rejected',
    reason: rejectionReason.trim(),
    timestamp: new Date().toISOString()
  };
  await recordServerAuditLog(auditLog, 'listing');

  res.json({
    success: true,
    message: `Project "${proj.title}" has been rejected. Seller notified with feedback.`,
    project: proj,
    auditLog
  });
});

export default router;

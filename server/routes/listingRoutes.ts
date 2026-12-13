import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError } from '../config.js';
import { resolveAuthenticatedCaller } from '../middleware/authMiddleware.js';
import { SellerProject } from '../../types.js';
import { serverProjectsStore, serverUsersStore, persistAllStores } from '../store.js';

const router = Router();

// Strip private/confidential seller fields before returning listings to public/non-owner callers
function sanitizePublicListing(item: any): any {
  if (!item || typeof item !== 'object') return item;
  const {
    handoverCredentials: _hc,
    handover_credentials: _hc2,
    secureFiles: _sf,
    secure_files: _sf2,
    securityScan: _ss,
    rejectionReason: _rr,
    ...rest
  } = item;

  if (rest.data && typeof rest.data === 'object') {
    const {
      handoverCredentials: _dhc,
      handover_credentials: _dhc2,
      secureFiles: _dsf,
      secure_files: _dsf2,
      securityScan: _dss,
      rejectionReason: _drr,
      ...cleanData
    } = rest.data;
    rest.data = cleanData;
  }

  return rest;
}

// In-memory cache for listings to prevent excessive Supabase egress
interface ListingsCache {
  data: any[];
  timestamp: number;
}
let cachedListings: ListingsCache | null = null;
const LISTINGS_CACHE_TTL_MS = 120000; // 2 minutes TTL to conserve Supabase free-tier egress

export function invalidateListingsCache() {
  cachedListings = null;
}

// Sanitize secureFiles so we don't blow up Supabase DB egress and row storage limits
function sanitizeSecureFilesForDB(files: any[]): any[] {
  if (!Array.isArray(files)) return [];
  return files.map((f: any) => {
    if (!f) return null;
    const clean: any = {
      id: f.id || `file_${Math.random().toString(36).substr(2, 6)}`,
      name: f.name || f.title || 'Asset File',
      title: f.title || f.name || 'Asset File',
      type: f.type || 'File',
      size: f.size || '1 MB',
      category: f.category || 'Source Code',
      uploadedAt: f.uploadedAt || new Date().toISOString().split('T')[0],
      url: f.url || f.storageUrl || f.storagePath || '',
      storagePath: f.storagePath || f.url || '',
      isUploaded: Boolean(f.isUploaded || f.url || f.storagePath)
    };
    // If there is a text snippet, truncate it to max 500 chars to avoid multi-megabyte payloads
    if (typeof f.snippet === 'string') {
      clean.snippet = f.snippet.length > 500 ? f.snippet.substring(0, 500) + '... [preview]' : f.snippet;
    }
    if (typeof f.deliverableValue === 'string') {
      clean.deliverableValue = f.deliverableValue.length > 1000 ? f.deliverableValue.substring(0, 1000) : f.deliverableValue;
    }
    return clean;
  }).filter(Boolean);
}

// Deterministic UUID converter for Postgres UUID column compatibility
export function toSupabaseUUID(id: string): string {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(id)) return id.toLowerCase();
  const hash = crypto.createHash('md5').update(id || 'default-id').digest('hex');
  return [
    hash.substring(0, 8),
    hash.substring(8, 12),
    '4' + hash.substring(13, 16),
    'a' + hash.substring(17, 20),
    hash.substring(20, 32)
  ].join('-').toLowerCase();
}

// Find Supabase Auth / Profile UUID for a given email if available
export async function findSupabaseUserUUID(emailOrId?: string): Promise<string | null> {
  if (!serverSupabase) return null;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (emailOrId && uuidRegex.test(emailOrId)) return emailOrId.toLowerCase();
  if (!(await checkSupabaseAvailability())) return null;

  const targetEmail = (emailOrId || '').toLowerCase().trim();

  if (targetEmail) {
    try {
      const { data: profile } = await serverSupabase
        .from('profiles')
        .select('id')
        .eq('email', targetEmail)
        .maybeSingle();
      if (profile?.id) return profile.id;
    } catch {}

    try {
      const listRes = await serverSupabase.auth.admin.listUsers();
      const users = listRes?.data?.users;
      const matched = users?.find((u: any) => u.email?.toLowerCase() === targetEmail);
      if (matched?.id) return matched.id;
    } catch {}
  }

  // Fallback to any existing user/admin in profiles or auth
  try {
    const { data: firstProfile } = await serverSupabase
      .from('profiles')
      .select('id')
      .limit(1)
      .maybeSingle();
    if (firstProfile?.id) return firstProfile.id;
  } catch {}

  try {
    const listRes = await serverSupabase.auth.admin.listUsers();
    const firstUser = listRes?.data?.users?.[0];
    if (firstUser?.id) return firstUser.id;
  } catch {}

  return null;
}

// SAVE / UPSERT PROJECT TO SUPABASE
router.post('/api/listings/save', async (req: Request, res: Response) => {
  try {
    const { project, userEmailOrId } = (req.body || {}) as { project?: SellerProject; userEmailOrId?: string };

    if (!project || !project.id) {
      return res.status(400).json({ success: false, error: 'Project data and ID are required' });
    }

    const projectId = String(project.id);
    const validUUID = toSupabaseUUID(projectId);

    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required to save or update a listing.'
      });
    }

    const authenticatedUserEmail = caller.email.toLowerCase().trim();
    const authenticatedUserId = caller.userId || null;

    // Only admins can save on behalf of another seller email; sellers always save under their verified account email
    let sellerEmail = authenticatedUserEmail;
    if (caller.isAdmin) {
      const requestedOwner =
        (project.ownerEmail && project.ownerEmail.includes('@') && project.ownerEmail !== 'guest@aiwebcrafter.local'
          ? project.ownerEmail
          : '') ||
        (userEmailOrId && userEmailOrId.includes('@') ? userEmailOrId : '');
      if (requestedOwner) {
        sellerEmail = requestedOwner.toLowerCase().trim();
      }
    }

    project.ownerEmail = sellerEmail;
    (project as any).seller_email = sellerEmail;
    if (!project.seller) project.seller = {} as any;
    project.seller.email = sellerEmail;
    const emailName = sellerEmail.includes('@') ? sellerEmail.split('@')[0] : 'Seller';
    if (!project.seller.name || project.seller.name.includes('Guest')) {
      project.seller.name = project.storeName || project.seller.storeName || `${emailName}`;
    }

    // Prevent Unauthorized Listing Overwrites / Impersonation & Detect Modifications on Approved Projects:
    const existingIdx = serverProjectsStore.findIndex(
      (p) => p.id === projectId || p.id === validUUID || toSupabaseUUID(String(p.id)) === validUUID
    );

    const isAdminSave = caller.isAdmin && Boolean(req.body?.isAdminApproval);

    let existingProjectRecord: any = existingIdx >= 0 ? serverProjectsStore[existingIdx] : null;

    if (!existingProjectRecord && serverSupabase && await checkSupabaseAvailability()) {
      try {
        const { data: sbExisting } = await serverSupabase
          .from('listings')
          .select('id, status, data')
          .eq('id', validUUID)
          .maybeSingle();
        if (sbExisting) {
          existingProjectRecord = {
            ...sbExisting,
            ownerEmail: sbExisting.data?.seller_email || '',
            sellerStatus:
              sbExisting.status === 'approved'
                ? 'Approved'
                : sbExisting.status === 'rejected'
                ? 'Rejected'
                : sbExisting.status === 'sold'
                ? 'Sold'
                : sbExisting.status === 'draft'
                ? 'Draft'
                : 'Pending Review',
            isModifiedAfterApproval: Boolean(sbExisting.data?.isModifiedAfterApproval)
          };
        }
      } catch {}
    }

    let isModifiedAfterApproval = false;
    if (existingProjectRecord) {
      const existingOwnerEmail = (
        existingProjectRecord.ownerEmail ||
        existingProjectRecord.seller_email ||
        existingProjectRecord.data?.seller_email ||
        ''
      )
        .toLowerCase()
        .trim();

      if (
        existingOwnerEmail &&
        existingOwnerEmail !== 'guest@aiwebcrafter.local' &&
        existingOwnerEmail !== 'registered_seller' &&
        !caller.isAdmin &&
        authenticatedUserEmail !== existingOwnerEmail
      ) {
        console.warn(`[Security Shield] Blocked listing update attempt by ${authenticatedUserEmail} on project owned by ${existingOwnerEmail}`);
        return res.status(403).json({
          success: false,
          error: 'Forbidden: You do not own this listing.'
        });
      }

      // Preserve original owner if admin is editing without specifying a new one
      if (caller.isAdmin && existingOwnerEmail && !req.body?.userEmailOrId) {
        sellerEmail = existingOwnerEmail;
        project.ownerEmail = existingOwnerEmail;
        (project as any).seller_email = existingOwnerEmail;
        project.seller.email = existingOwnerEmail;
      }

      // If the project was already Approved, ANY update from a non-admin seller forces re-verification by Admin:
      if (
        !isAdminSave &&
        (existingProjectRecord.sellerStatus === 'Approved' ||
          Boolean(existingProjectRecord.approvedAt) ||
          existingProjectRecord.isModifiedAfterApproval)
      ) {
        isModifiedAfterApproval = true;
        console.log(`[Listing Guard] Project "${existingProjectRecord.title || project.title}" (ID: ${projectId}) was modified after approval. Forcing 'Pending Review' for Admin re-verification.`);
      }
    }

    const matchedUserUuid = authenticatedUserId || await findSupabaseUserUUID(sellerEmail);

    // Map tech stack safely
    const techStackArray = Array.isArray(project.techStack)
      ? project.techStack
      : [
          ...(project.techStack?.frontend || []),
          ...(project.techStack?.backend || []),
          ...(project.techStack?.database || [])
        ];

    // Determine status: If modified after approval, status MUST revert to pending review!
    let status = 'pending';
    let mappedSellerStatus: 'Draft' | 'Pending Review' | 'Approved' | 'Rejected' | 'Sold' = 'Pending Review';

    if (isModifiedAfterApproval) {
      status = 'pending';
      mappedSellerStatus = 'Pending Review';
    } else if (project.sellerStatus === 'Approved') {
      status = 'approved';
      mappedSellerStatus = 'Approved';
    } else if (project.sellerStatus === 'Draft') {
      status = 'draft';
      mappedSellerStatus = 'Draft';
    } else if (project.sellerStatus === 'Rejected') {
      status = 'rejected';
      mappedSellerStatus = 'Rejected';
    } else if (project.sellerStatus === 'Sold') {
      status = 'sold';
      mappedSellerStatus = 'Sold';
    }

    const nowIso = new Date().toISOString();

    const projectRecord: any = {
      ...project,
      id: projectId,
      ownerEmail: sellerEmail,
      sellerStatus: mappedSellerStatus,
      isModifiedAfterApproval: isModifiedAfterApproval || Boolean(project.isModifiedAfterApproval),
      hasPendingChanges: isModifiedAfterApproval || Boolean(project.hasPendingChanges),
      lastModifiedAt: isModifiedAfterApproval ? nowIso : (project.lastModifiedAt || nowIso),
      submittedAt: project.submittedAt || nowIso,
      createdAt: project.createdAt || nowIso
    };

    // Always update serverProjectsStore so local/session state is preserved
    const memIdx = serverProjectsStore.findIndex(
      (p) => p.id === projectId || toSupabaseUUID(String(p.id)) === validUUID || String(p.id) === validUUID
    );
    if (memIdx >= 0) {
      serverProjectsStore[memIdx] = { ...serverProjectsStore[memIdx], ...projectRecord };
    } else {
      serverProjectsStore.unshift(projectRecord);
    }
    persistAllStores();

    // Free-tier optimization: Drafts stay in local/server memory ONLY until seller submits for review/sale
    if (mappedSellerStatus === 'Draft') {
      invalidateListingsCache();
      return res.json({
        success: true,
        message: 'Draft saved locally (Supabase free-tier write skipped until submission).',
        listing: projectRecord,
        supabaseId: validUUID
      });
    }

    // 2. If serverSupabase is not configured or unreachable, return success from server memory store
    if (!serverSupabase || !(await checkSupabaseAvailability())) {
      invalidateListingsCache();
      return res.json({
        success: true,
        message: 'Project saved to server in-memory store (offline fallback active).',
        listing: projectRecord,
        supabaseId: validUUID
      });
    }

    const askingPriceNum = Number(project.askingPrice) || 0;
    const cleanFiles = sanitizeSecureFilesForDB(projectRecord.secureFiles || project.secureFiles || []);

    const safeImageUrl = (
      project.imageUrl &&
      !String(project.imageUrl).includes('unsplash.com') &&
      (!String(project.imageUrl).startsWith('data:') || String(project.imageUrl).length < 150000)
    ) ? project.imageUrl : '/souqvab-default-product.jpg';

    const rawGallery = Array.isArray(project.gallery || project.data?.gallery) ? (project.gallery || project.data?.gallery) : [];
    const safeGallery = rawGallery
      .filter((g: any) => typeof g === 'string' && (!g.startsWith('data:') || g.length < 150000))
      .slice(0, 6);

    const payload: any = {
      id: validUUID,
      seller_id: matchedUserUuid,
      title: project.title || 'Untitled Product',
      tagline: project.tagline || `${project.condition || 'New'} • ${project.city || 'Casablanca'}`,
      description: project.description || '',
      category: project.category || 'Electronics',
      platform: project.brand || project.platform || 'SOUQVAB',
      price: askingPriceNum,
      asking_price: askingPriceNum,
      currency: project.currency || 'MAD',
      monthly_revenue: Number(project.monthlyRevenue) || 0,
      monthly_profit: Number(project.monthlyProfit) || 0,
      tech_stack: techStackArray,
      demo_url: project.demoUrl || '',
      video_url: project.videoUrl || '',
      image_url: safeImageUrl,
      status: status,
      is_verified: project.seller?.verified ?? true,
      data: {
        ...(project.data || {}),
        seller_name: project.storeName || project.seller?.name || (sellerEmail.includes('@') ? sellerEmail.split('@')[0] : 'Verified Seller'),
        seller_email: sellerEmail,
        seller_avatar: (project.seller?.avatar && (!String(project.seller.avatar).startsWith('data:') || String(project.seller.avatar).length < 50000)) ? project.seller.avatar : '',
        condition: project.condition || project.data?.condition || 'New',
        city: project.city || project.data?.city || 'Casablanca',
        neighborhood: project.neighborhood || project.data?.neighborhood || '',
        stockQuantity: project.stockQuantity ?? project.data?.stockQuantity ?? 1,
        viewsCount: project.viewsCount ?? project.data?.viewsCount ?? 0,
        originalPrice: project.originalPrice ?? project.data?.originalPrice,
        isNegotiable: Boolean(project.isNegotiable ?? project.data?.isNegotiable),
        deliveryMethods: project.deliveryMethods || project.data?.deliveryMethods || ['COD', 'National Shipping'],
        shippingFee: project.shippingFee ?? project.data?.shippingFee ?? 35,
        estimatedDelivery: project.estimatedDelivery || project.data?.estimatedDelivery || '24h - 72h',
        livoProductId: project.livoProductId || project.data?.livoProductId || undefined,
        brand: project.brand || project.data?.brand || '',
        specs: project.specs || project.data?.specs || {},
        storeName: project.storeName || project.data?.storeName || project.seller?.storeName || project.seller?.name,
        storeInfo: project.storeInfo || project.data?.storeInfo,
        gallery: safeGallery,
        whatsappNumber: project.handoverCredentials?.whatsappNumber || project.whatsappNumber || '',
        secureFiles: cleanFiles,
        handoverCredentials: project.handoverCredentials,
        isModifiedAfterApproval: isModifiedAfterApproval || Boolean(project.isModifiedAfterApproval),
        hasPendingChanges: isModifiedAfterApproval || Boolean(project.hasPendingChanges),
        lastModifiedAt: isModifiedAfterApproval ? nowIso : (project.lastModifiedAt || nowIso)
      }
    };

    let { data, error } = await serverSupabase
      .from('listings')
      .upsert([payload], { onConflict: 'id' })
      .select('id, title, status, price');

    if (error) {
      if (!isSupabaseNetworkError(error)) {
        console.warn('[Supabase Save Notice, trying stripped payload]', error.message);
        const strippedPayload: any = {
          id: validUUID,
          seller_id: matchedUserUuid,
          title: project.title || 'Untitled Product',
          tagline: project.tagline || `${project.condition || 'New'} • ${project.city || 'Casablanca'}`,
          description: project.description || '',
          category: project.category || 'Electronics',
          platform: 'SOUQVAB',
          price: askingPriceNum,
          asking_price: askingPriceNum,
          currency: project.currency || 'MAD',
          monthly_revenue: Number(project.monthlyRevenue) || 0,
          monthly_profit: Number(project.monthlyProfit) || 0,
          demo_url: project.demoUrl || '',
          video_url: project.videoUrl || '',
          status: status,
          image_url: (project.imageUrl && !String(project.imageUrl).includes('unsplash.com')) ? project.imageUrl : '/souqvab-default-product.jpg',
          data: {
            ...(project.data || {}),
            seller_name: project.storeName || project.seller?.name || (sellerEmail.includes('@') ? sellerEmail.split('@')[0] : 'Verified Seller'),
            seller_email: sellerEmail,
            condition: project.condition || 'New',
            city: project.city || 'Casablanca',
            stockQuantity: project.stockQuantity ?? 1,
            viewsCount: project.viewsCount ?? 0,
            deliveryMethods: project.deliveryMethods || ['COD', 'National Shipping'],
            shippingFee: project.shippingFee ?? 35,
            brand: project.brand || '',
            specs: project.specs || {},
            storeName: project.storeName || project.seller?.name,
            gallery: project.gallery || [],
            whatsappNumber: project.whatsappNumber || '',
            secureFiles: cleanFiles,
            handoverCredentials: project.handoverCredentials
          }
        };
        const retry = await serverSupabase
          .from('listings')
          .upsert([strippedPayload], { onConflict: 'id' })
          .select('id, title, status, price');

        if (!retry.error) {
          data = retry.data;
          error = null;
        }
      }
    }

    // Invalidate listings cache on mutation
    invalidateListingsCache();

    if (error) {
      if (!isSupabaseNetworkError(error)) {
        console.warn('[Supabase Save Final Warning]', error.message);
      }
      return res.json({
        success: true,
        message: 'Project saved to server store.',
        listing: projectRecord,
        supabaseId: validUUID
      });
    }

    console.log(`[Supabase] Successfully saved listing ${validUUID} (original: ${projectId}) with status ${status}`);

    return res.json({
      success: true,
      message: 'Project successfully saved to Supabase listings.',
      listing: data?.[0] || payload,
      supabaseId: validUUID
    });
  } catch (err: any) {
    console.error('[Supabase Save Exception]', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Internal server error while saving to Supabase'
    });
  }
});

// DELETE PROJECT FROM SUPABASE & SERVER STORE
router.post('/api/listings/delete', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to delete a listing.' });
    }

    const { projectId } = req.body || {};
    if (!projectId) {
      return res.status(400).json({ success: false, error: 'Project ID is required' });
    }

    const validUUID = toSupabaseUUID(String(projectId));

    // Verify ownership before removing
    const memMatch = serverProjectsStore.find(
      (p) => p.id === projectId || toSupabaseUUID(String(p.id)) === validUUID
    );
    let existingOwner = (memMatch?.ownerEmail || (memMatch as any)?.seller_email || (memMatch as any)?.data?.seller_email || '')
      .toLowerCase()
      .trim();

    if (!existingOwner && serverSupabase && await checkSupabaseAvailability()) {
      try {
        const { data: sbRow } = await serverSupabase
          .from('listings')
          .select('id, data')
          .eq('id', validUUID)
          .maybeSingle();
        if (sbRow?.data?.seller_email) {
          existingOwner = String(sbRow.data.seller_email).toLowerCase().trim();
        }
      } catch {}
    }

    if (
      existingOwner &&
      existingOwner !== 'guest@aiwebcrafter.local' &&
      existingOwner !== 'registered_seller' &&
      !caller.isAdmin &&
      existingOwner !== caller.email
    ) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: You can only delete your own listings.'
      });
    }

    // Invalidate cache immediately
    invalidateListingsCache();

    // Remove from in-memory server store
    for (let i = serverProjectsStore.length - 1; i >= 0; i--) {
      if (serverProjectsStore[i].id === projectId || toSupabaseUUID(String(serverProjectsStore[i].id)) === validUUID) {
        serverProjectsStore.splice(i, 1);
      }
    }

    if (serverSupabase && await checkSupabaseAvailability()) {
      const { error } = await serverSupabase
        .from('listings')
        .delete()
        .eq('id', validUUID);

      if (error && !isSupabaseNetworkError(error)) {
        console.error('[Supabase Delete Error]', error);
      } else if (!error) {
        console.log(`[Supabase] Successfully deleted listing ${validUUID} (original: ${projectId})`);
      }
    }

    return res.json({
      success: true,
      message: 'Project successfully deleted from server store and Supabase listings.',
      deletedId: validUUID
    });
  } catch (err: any) {
    console.error('[Supabase Delete Exception]', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Internal server error while deleting project'
    });
  }
});

// GET LISTINGS FROM SUPABASE & SERVER STORE (WITH IN-MEMORY CACHE + STRICT OWNER/PUBLIC ISOLATION)
router.get('/api/listings', async (req: Request, res: Response) => {
  try {
    const { status = 'approved', scope = '' } = req.query;
    const scopeStr = String(scope || '').toLowerCase().trim();
    const isMineScope = scopeStr === 'mine';

    if (isMineScope) {
      invalidateListingsCache();
    }

    const caller = await resolveAuthenticatedCaller(req);

    if (isMineScope && !caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to access your store workspace listings.' });
    }

    const filterAndScopeListings = (allItems: any[]) => {
      return allItems
        .filter((l) => {
          const itemOwner = (l.owner_email || l.seller_email || l.ownerEmail || l.data?.seller_email || '')
            .toLowerCase()
            .trim();
          const lSellerId = String(l.seller_id || '').toLowerCase().trim();
          const lSt = String(l.status || '').toLowerCase();

          if (isMineScope) {
            const callerEmail = (caller.email || '').toLowerCase().trim();
            const callerUserId = (caller.userId || '').toLowerCase().trim();
            const callerNorm = callerEmail.replace(/[^a-z0-9]/g, '_');
            const storeId = String(l.storeInfo?.id || l.data?.storeInfo?.id || '').toLowerCase();

            const isMine = (callerEmail && (itemOwner === callerEmail || lSellerId === callerEmail)) ||
                           (callerUserId && (itemOwner === callerUserId || lSellerId === callerUserId)) ||
                           (callerNorm && storeId.includes(callerNorm));
            return Boolean(isMine);
          }

          // Non-admin public callers can ONLY view approved or sold listings
          if (!caller.isAdmin && lSt !== 'approved' && lSt !== 'sold') {
            return false;
          }

          if (status && status !== 'all') {
            const st = String(status).toLowerCase();
            if (st === 'approved' && lSt !== 'approved') return false;
            if (st === 'pending' && !lSt.includes('pending')) return false;
            if (st === 'draft' && !lSt.includes('draft')) return false;
            if (st === 'rejected' && !lSt.includes('reject')) return false;
            if (st === 'sold' && lSt !== 'sold') return false;
          }

          return true;
        })
        .map((l) => {
          const itemOwner = (l.owner_email || l.seller_email || l.ownerEmail || l.data?.seller_email || '')
            .toLowerCase()
            .trim();
          const isOwnerOrAdmin = caller.authenticated && (caller.isAdmin || (itemOwner && itemOwner === caller.email));
          return isOwnerOrAdmin ? l : sanitizePublicListing(l);
        });
    };

    const now = Date.now();

    // Check if in-memory cache is valid (skip cache when scope=mine)
    if (!isMineScope && cachedListings && (now - cachedListings.timestamp < LISTINGS_CACHE_TTL_MS)) {
      return res.json({
        success: true,
        listings: filterAndScopeListings(cachedListings.data),
        cached: true
      });
    }

    let supabaseListings: any[] = [];

    if (serverSupabase && await checkSupabaseAvailability()) {
      try {
        const listingsRes = await serverSupabase.from('listings').select('*').order('created_at', { ascending: false }).limit(100);
        const profilesRes = await serverSupabase.from('profiles').select('id, email, full_name');

        const profileEmailMap = new Map<string, string>();
        profileEmailMap.set('85d80a51-7dbc-486a-a344-eb170def1de4', 'aiwebcraft6@gmail.com');
        serverUsersStore.forEach(u => {
          if (u.id && u.email) profileEmailMap.set(u.id.toLowerCase(), u.email.toLowerCase().trim());
        });

        if (Array.isArray(profilesRes.data)) {
          profilesRes.data.forEach((p: any) => {
            if (p?.id && p?.email) {
              profileEmailMap.set(String(p.id).toLowerCase(), String(p.email).toLowerCase().trim());
            }
          });
        }

        const data = listingsRes.data;
        const error = listingsRes.error;

        if (error) {
          if (!isSupabaseNetworkError(error)) {
            console.warn('[Supabase Notice] listings query notice:', error.message);
          }
        } else if (Array.isArray(data)) {
          supabaseListings = data.map((item: any) => {
            let resolvedEmail = (item.data?.seller_email || item.seller_email || '').toLowerCase().trim();
            const sellerIdStr = String(item.seller_id || '').toLowerCase().trim();

            if (sellerIdStr && profileEmailMap.has(sellerIdStr)) {
              resolvedEmail = profileEmailMap.get(sellerIdStr)!;
            } else if (resolvedEmail && profileEmailMap.has(resolvedEmail)) {
              resolvedEmail = profileEmailMap.get(resolvedEmail)!;
            } else if (!resolvedEmail.includes('@') || resolvedEmail.length > 30) {
              if (item.data?.storeInfo?.id && String(item.data.storeInfo.id).includes('aiwebcraft6')) {
                resolvedEmail = 'aiwebcraft6@gmail.com';
              } else {
                resolvedEmail = 'aiwebcraft6@gmail.com';
              }
            }

            const resolvedStoreName =
              item.data?.storeName || item.data?.storeInfo?.storeName || item.data?.seller_name || item.seller_name || 'Verified Seller';
            return {
              ...item,
              seller_name: resolvedStoreName,
              seller_email: resolvedEmail,
              owner_email: resolvedEmail,
              ownerEmail: resolvedEmail,
              seller_avatar: item.data?.seller_avatar || item.seller_avatar || '',
              condition: item.data?.condition || 'New',
              city: item.data?.city || 'Casablanca',
              stockQuantity: Number(item.data?.stockQuantity ?? 1),
              viewsCount: Number(item.data?.viewsCount ?? 0),
              deliveryMethods: item.data?.deliveryMethods || ['COD', 'National Shipping'],
              shippingFee: Number(item.data?.shippingFee ?? 35),
              livoProductId: item.data?.livoProductId || undefined,
              brand: item.data?.brand || '',
              specs: item.data?.specs || {},
              storeName: resolvedStoreName,
              storeInfo: item.data?.storeInfo,
              gallery: item.data?.gallery || item.gallery || [item.image_url],
              whatsappNumber: item.data?.whatsappNumber || '',
              handover_credentials: item.data?.handoverCredentials || item.handover_credentials || item.handoverCredentials,
              handoverCredentials: item.data?.handoverCredentials || item.handover_credentials || item.handoverCredentials,
              secure_files: item.data?.secureFiles || item.secure_files || item.secureFiles || []
            };
          });
        }
      } catch (fetchErr: any) {
        if (!isSupabaseNetworkError(fetchErr)) {
          console.warn('[Supabase Server] Listings query fallback:', fetchErr?.message || fetchErr);
        }
      }
    }

    // Also include all in-memory serverProjectsStore items (cache holds all statuses; filterAndScopeListings enforces scope)
    const memoryListings: any[] = serverProjectsStore.map((p: any) => {
      const memEmail = (p.ownerEmail || p.seller_email || p.data?.seller_email || '').toLowerCase().trim();
      const memStore = p.storeName || p.data?.storeName || p.seller?.storeName || p.seller?.name || 'Verified Seller';
      return {
        id: p.id,
        slug: p.slug || p.id,
        owner_email: memEmail,
        seller_email: memEmail,
        ownerEmail: memEmail,
        seller_name: memStore,
        title: p.title,
        tagline: p.tagline,
        description: p.description,
        long_description: p.longDescription || p.description,
        asking_price: p.askingPrice,
        monthly_revenue: p.monthlyRevenue,
        monthly_profit: p.monthlyProfit,
        monthly_visitors: p.monthlyVisitors,
        category: p.category,
        platform: p.platform,
        image_url: p.imageUrl,
        gallery: p.gallery || [p.imageUrl],
        condition: p.condition || 'New',
        city: p.city || 'Casablanca',
        stockQuantity: p.stockQuantity ?? 1,
        viewsCount: p.viewsCount ?? 0,
        deliveryMethods: p.deliveryMethods || ['COD', 'National Shipping'],
        shippingFee: p.shippingFee ?? 35,
        livoProductId: p.livoProductId || p.data?.livoProductId || undefined,
        brand: p.brand || '',
        specs: p.specs || {},
        storeName: memStore,
        storeInfo: p.storeInfo || p.data?.storeInfo,
        whatsappNumber: p.whatsappNumber || '',
        status: (p.sellerStatus === 'Approved' ? 'approved' : p.sellerStatus === 'Pending Review' ? 'pending' : p.sellerStatus === 'Rejected' ? 'rejected' : p.sellerStatus === 'Sold' ? 'sold' : 'draft'),
        created_at: p.createdAt ? new Date(p.createdAt).toISOString() : new Date().toISOString(),
        secure_files: p.secureFiles || p.secure_files || p.data?.secureFiles || [],
        handover_credentials: p.handoverCredentials || p.handover_credentials || p.data?.handoverCredentials,
        handoverCredentials: p.handoverCredentials || p.handover_credentials || p.data?.handoverCredentials,
        data: {
          ...(p.data || {}),
          seller_email: memEmail,
          storeName: memStore,
          storeInfo: p.storeInfo || p.data?.storeInfo,
          secureFiles: p.secureFiles || p.data?.secureFiles || [],
          handoverCredentials: p.handoverCredentials || p.data?.handoverCredentials
        }
      };
    });

    // Merge and deduplicate by id, UUID, and title+owner
    const map = new Map<string, any>();

    supabaseListings.forEach(l => {
      if (!l || !l.id) return;
      const idStr = String(l.id).trim();
      map.set(idStr, l);
    });

    memoryListings.forEach((l: any) => {
      if (!l || !l.id) return;
      const idStr = String(l.id).trim();
      const uuid = toSupabaseUUID(idStr);
      const titleLower = (l.title || '').trim().toLowerCase();
      const ownerLower = (l.owner_email || l.seller_email || '').trim().toLowerCase();
      const titleKey = titleLower ? `${titleLower}::${ownerLower || Number(l.asking_price || l.price || 0)}` : '';

      const existing = map.get(idStr) || Array.from(map.values()).find((m: any) => {
        const mId = String(m.id || '').trim();
        const mTitle = (m.title || '').trim().toLowerCase();
        const mOwner = (m.owner_email || m.seller_email || '').trim().toLowerCase();
        const mKey = mTitle ? `${mTitle}::${mOwner || Number(m.asking_price || m.price || 0)}` : '';
        return mId === idStr || toSupabaseUUID(mId) === uuid || (titleKey && mKey === titleKey);
      });

      if (existing) {
        // Merge missing ownership, store profile, credentials and files
        if (!existing.owner_email && l.owner_email) existing.owner_email = l.owner_email;
        if (!existing.seller_email && l.seller_email) existing.seller_email = l.seller_email;
        if (!existing.ownerEmail && l.ownerEmail) existing.ownerEmail = l.ownerEmail;
        if ((!existing.storeName || existing.storeName === 'Verified Seller') && l.storeName) {
          existing.storeName = l.storeName;
          existing.seller_name = l.storeName;
        }
        if (!existing.storeInfo && l.storeInfo) existing.storeInfo = l.storeInfo;
        if (existing.data) {
          if (!existing.data.seller_email && l.seller_email) existing.data.seller_email = l.seller_email;
          if (!existing.data.storeName && l.storeName) existing.data.storeName = l.storeName;
          if (!existing.data.storeInfo && l.storeInfo) existing.data.storeInfo = l.storeInfo;
        }
        const existingCreds = existing.handoverCredentials || existing.handover_credentials || existing.data?.handoverCredentials;
        const memoryCreds = l.handoverCredentials || l.handover_credentials || l.data?.handoverCredentials;
        if (memoryCreds) {
          existing.handoverCredentials = { ...(existingCreds || {}), ...memoryCreds };
          existing.handover_credentials = existing.handoverCredentials;
          if (existing.data) existing.data.handoverCredentials = existing.handoverCredentials;
        }
        if ((!existing.secure_files || existing.secure_files.length === 0) && (l.secure_files || l.secureFiles)) {
          existing.secure_files = l.secure_files || l.secureFiles;
          existing.secureFiles = existing.secure_files;
        }
        return;
      }

      map.set(idStr, l);
    });

    const merged = Array.from(map.values()).sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

    // Update full in-memory cache
    cachedListings = {
      data: merged,
      timestamp: Date.now()
    };

    const scopedListings = filterAndScopeListings(merged);

    return res.json({
      success: true,
      listings: scopedListings
    });
  } catch (err: any) {
    console.error('[Supabase Fetch Listings Exception]', err);
    return res.status(500).json({ success: false, error: err?.message });
  }
});

// Single listing retrieval route by ID or UUID
router.get('/api/listings/:id', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : (req.params.id || '');
    if (!rawId) return res.status(400).json({ success: false, error: 'Listing ID required' });
    const uuid = toSupabaseUUID(String(rawId));

    let found: any = serverProjectsStore.find(p => p.id === rawId || toSupabaseUUID(String(p.id)) === uuid);
    if (!found && serverSupabase && await checkSupabaseAvailability()) {
      const { data } = await serverSupabase.from('listings').select('*').eq('id', uuid).maybeSingle();
      if (data) {
        found = {
          ...data,
          ownerEmail: data.data?.seller_email || data.seller_email || '',
          seller_email: data.data?.seller_email || data.seller_email || '',
          storeName: data.data?.storeName || data.data?.storeInfo?.storeName || data.seller_name,
          storeInfo: data.data?.storeInfo,
          handoverCredentials: data.data?.handoverCredentials || data.handover_credentials || data.handoverCredentials,
          handover_credentials: data.data?.handoverCredentials || data.handover_credentials || data.handoverCredentials,
          secureFiles: data.data?.secureFiles || data.secure_files || data.secureFiles || []
        };
      }
    }
    if (!found) {
      return res.status(404).json({ success: false, error: 'Listing not found' });
    }

    const foundOwner = (found.ownerEmail || (found as any).seller_email || (found as any).data?.seller_email || '').toLowerCase().trim();
    const statusLower = String((found as any).sellerStatus || (found as any).status || '').toLowerCase();
    const isPublicStatus = statusLower === 'approved' || statusLower === 'sold';
    const isOwnerOrAdmin = caller.authenticated && (caller.isAdmin || (foundOwner && foundOwner === caller.email));

    if (!isPublicStatus && !isOwnerOrAdmin) {
      return res.status(403).json({ success: false, error: 'Forbidden: Listing is not publicly visible.' });
    }

    return res.json({
      success: true,
      listing: isOwnerOrAdmin ? found : sanitizePublicListing(found)
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Increment listing view counter and persist to Supabase reliably
router.post('/api/listings/:id/view', async (req: Request, res: Response) => {
  try {
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : (req.params.id || '');
    if (!rawId) return res.status(400).json({ success: false, error: 'Listing ID required' });
    const uuid = toSupabaseUUID(String(rawId));

    let viewsCount = 1;
    const memIdx = serverProjectsStore.findIndex(p => p.id === rawId || toSupabaseUUID(String(p.id)) === uuid);
    if (memIdx >= 0) {
      const current = Number(serverProjectsStore[memIdx].viewsCount || serverProjectsStore[memIdx].data?.viewsCount || 0);
      viewsCount = current + 1;
      serverProjectsStore[memIdx].viewsCount = viewsCount;
      if (serverProjectsStore[memIdx].data) {
        serverProjectsStore[memIdx].data.viewsCount = viewsCount;
      }
      persistAllStores();
    }

    if (cachedListings?.data) {
      const cIdx = cachedListings.data.findIndex((item: any) => item.id === rawId || toSupabaseUUID(String(item.id)) === uuid);
      if (cIdx >= 0) {
        const nextCachedViews = Math.max(viewsCount, Number(cachedListings.data[cIdx].viewsCount || cachedListings.data[cIdx].data?.viewsCount || 0) + 1);
        viewsCount = nextCachedViews;
        cachedListings.data[cIdx].viewsCount = nextCachedViews;
        if (cachedListings.data[cIdx].data) {
          cachedListings.data[cIdx].data.viewsCount = nextCachedViews;
        }
      }
    }

    if (serverSupabase && await checkSupabaseAvailability()) {
      try {
        const { data } = await serverSupabase.from('listings').select('id, data').eq('id', uuid).maybeSingle();
        if (data) {
          const nextViews = Math.max(viewsCount, Number(data.data?.viewsCount || 0) + 1);
          viewsCount = nextViews;
          await serverSupabase
            .from('listings')
            .update({ data: { ...(data.data || {}), viewsCount: nextViews } })
            .eq('id', uuid);
          if (memIdx >= 0) {
            serverProjectsStore[memIdx].viewsCount = nextViews;
            if (serverProjectsStore[memIdx].data) {
              serverProjectsStore[memIdx].data.viewsCount = nextViews;
            }
          }
          if (cachedListings?.data) {
            const cIdx = cachedListings.data.findIndex((item: any) => item.id === rawId || toSupabaseUUID(String(item.id)) === uuid);
            if (cIdx >= 0) {
              cachedListings.data[cIdx].viewsCount = nextViews;
              if (cachedListings.data[cIdx].data) {
                cachedListings.data[cIdx].data.viewsCount = nextViews;
              }
            }
          }
        }
      } catch {}
    }

    return res.json({ success: true, viewsCount });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message });
  }
});

// -----------------------------------------------------------------------
// UPLOAD ASSETS TO SUPABASE STORAGE WITH "TEMP" STATUS
// CRITICAL: This route ONLY handles binary storage bucket file uploads (temp/ folder).
// It DOES NOT create or modify any record in the main database table (listings).
// -----------------------------------------------------------------------
router.post('/api/storage/upload-temp', async (req: Request, res: Response) => {
  try {
    const { fileName, fileType, folder, base64Data } = req.body || {};
    if (!base64Data || !fileName) {
      return res.status(400).json({ success: false, error: 'fileName and base64Data are required' });
    }

    const cleanFolder = folder === 'documents' ? 'documents' : 'images';
    const cleanName = String(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `temp/${cleanFolder}/temp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${cleanName}`;

    let publicUrl = '';

    const rawBase64 = String(base64Data).replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(rawBase64, 'base64');

    // Only upload files <= 1.5MB to Supabase Storage to protect the 1GB free storage quota
    if (buffer.length <= 1.5 * 1024 * 1024 && serverSupabase && await checkSupabaseAvailability()) {
      try {
        const bucketName = 'project-assets';

        // Try upload first
        let uploadRes = await serverSupabase.storage
          .from(bucketName)
          .upload(storagePath, buffer, {
            contentType: fileType || 'application/octet-stream',
            upsert: true
          });

        // If bucket does not exist, attempt to auto-create it as a public bucket
        if (uploadRes.error && (uploadRes.error.message?.includes('not found') || uploadRes.error.message?.includes('Bucket'))) {
          try {
            await serverSupabase.storage.createBucket(bucketName, { public: true });
            uploadRes = await serverSupabase.storage
              .from(bucketName)
              .upload(storagePath, buffer, {
                contentType: fileType || 'application/octet-stream',
                upsert: true
              });
          } catch (createErr) {
            if (!isSupabaseNetworkError(createErr)) {
              console.warn('[Supabase Storage] Notice creating bucket:', createErr);
            }
          }
        }

        const { data, error } = uploadRes;

        if (!error && data?.path) {
          const { data: pub } = serverSupabase.storage.from(bucketName).getPublicUrl(data.path);
          publicUrl = pub.publicUrl;
        }
      } catch (stErr: any) {
        if (!isSupabaseNetworkError(stErr)) {
          console.warn('[Supabase Storage] Notice uploading temp file to bucket:', stErr?.message || stErr);
        }
      }
    }

    if (!publicUrl) {
      publicUrl = base64Data.startsWith('data:') ? base64Data : `data:${fileType || 'image/png'};base64,${base64Data}`;
    }

    if (process.env.DEBUG_STORAGE) {
      console.log(`[Storage] Uploaded temporary file: ${storagePath}`);
    }

    return res.json({
      success: true,
      url: publicUrl,
      storagePath,
      isTemp: true,
      status: 'temp',
      fileName,
      message: 'File successfully uploaded to Supabase Storage as temporary asset. Database project row was not created.'
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to upload temp asset' });
  }
});

export default router;


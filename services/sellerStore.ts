import {
  SellerProject,
  Listing,
  SellerProjectStatus,
  SellerPayoutSettings,
  ProductCondition,
  DeliveryMethod,
  StoreProfile
} from '../types.js';
import { MOCK_LISTINGS } from '../data/mockListings.js';
import { saveProjectToSupabase, toSupabaseUUID } from './supabaseService.js';
import { supabase, isSupabaseConfigured } from './supabaseClient.js';
import { dispatchCustomEvent } from '../utils/eventBus.js';
import { safeFetchJson } from '../utils/api.js';
import {
  getClientAuthHeaders,
  getSellerProjectsStorageKey,
  SELLER_PROJECTS_KEY_PREFIX
} from '../utils/auth.js';

// Initial mock seller projects representing each workflow state (kept empty for clean production data)
const INITIAL_SELLER_PROJECTS: SellerProject[] = [];

// Automatically purge all legacy shared caches on client startup
if (typeof window !== 'undefined') {
  try {
    const legacyKeys = [
      'aiwebcrafter_seller_projects_v6',
      'aiwebcrafter_seller_projects_v5',
      'aiwebcrafter_seller_projects_v4',
      'aiwebcrafter_seller_projects_v3',
      'aiwebcrafter_seller_projects_v2',
      'aiwebcrafter_seller_projects_v1',
      'aiwebcrafter_seller_projects',
      'aiwebcrafter_seller_project_draft',
      'aiwebcrafter_last_vault_creds'
    ];
    legacyKeys.forEach(k => localStorage.removeItem(k));
  } catch (e) {}
}

const DELETED_LISTINGS_KEY = 'aiwebcrafter_deleted_listings_v1';

export const getDeletedListingIds = (): string[] => {
  try {
    const raw = localStorage.getItem(DELETED_LISTINGS_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!list.includes('6b67c62e-9c11-421a-9a9f-e6ae91075ed3')) {
      list.push('6b67c62e-9c11-421a-9a9f-e6ae91075ed3');
    }
    if (!list.includes('644443db-b5b8-43d8-a790-fa18b3f55bd9')) {
      list.push('644443db-b5b8-43d8-a790-fa18b3f55bd9');
    }
    return list;
  } catch {
    return ['6b67c62e-9c11-421a-9a9f-e6ae91075ed3', '644443db-b5b8-43d8-a790-fa18b3f55bd9'];
  }
};

export const addDeletedListingId = (id: string) => {
  try {
    const current = getDeletedListingIds();
    if (!current.includes(id)) {
      current.push(id);
      localStorage.setItem(DELETED_LISTINGS_KEY, JSON.stringify(current));
    }
  } catch (e) {
    console.warn('Error saving deleted listing id:', e);
  }
};

export const clearAllTestProjects = () => {
  try {
    localStorage.removeItem(getSellerProjectsStorageKey(getCurrentLoggedInEmail()));
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(SELLER_PROJECTS_KEY_PREFIX)) {
        localStorage.removeItem(k);
      }
    }
    localStorage.removeItem('aiwebcrafter_seller_projects_v6');
    localStorage.removeItem('aiwebcrafter_seller_projects_v5');
    localStorage.removeItem('aiwebcrafter_seller_projects_v4');
    localStorage.removeItem('aiwebcrafter_seller_projects_v3');
    localStorage.removeItem('aiwebcrafter_seller_projects_v2');
    localStorage.removeItem('aiwebcrafter_seller_projects_v1');
    localStorage.removeItem('aiwebcrafter_seller_projects');
  } catch (e) {
    console.warn('Error clearing seller projects from localStorage:', e);
  }
};

export const getCurrentLoggedInEmail = (): string => {
  try {
    const local = localStorage.getItem('aiwebcrafter_local_user');
    if (local) {
      const parsed = JSON.parse(local);
      if (parsed?.email) return parsed.email.toLowerCase().trim();
    }
    // Check localStorage for Supabase auth tokens
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('sb-') || key.includes('supabase') || key.includes('user'))) {
        try {
          const val = localStorage.getItem(key);
          if (val && val.startsWith('{')) {
            const parsed = JSON.parse(val);
            if (parsed?.user?.email) return parsed.user.email.toLowerCase().trim();
            if (parsed?.email) return parsed.email.toLowerCase().trim();
            if (parsed?.currentSession?.user?.email) return parsed.currentSession.user.email.toLowerCase().trim();
          }
        } catch {}
      }
    }
  } catch {}
  return '';
};

export const getCurrentLoggedInName = (): string => {
  try {
    const local = localStorage.getItem('aiwebcrafter_local_user');
    if (local) {
      const parsed = JSON.parse(local);
      if (parsed?.fullName || parsed?.name) return (parsed.fullName || parsed.name).trim();
      if (parsed?.email) return parsed.email.split('@')[0];
    }
  } catch {}
  return '';
};

export const deduplicateProjects = (projects: SellerProject[]): SellerProject[] => {
  if (!Array.isArray(projects)) return [];
  const seenIds = new Set<string>();
  const seenUuids = new Set<string>();
  const seenKeys = new Set<string>();
  const result: SellerProject[] = [];

  for (const proj of projects) {
    if (!proj || !proj.id) continue;
    const cleanId = String(proj.id).trim();
    const uuid = toSupabaseUUID(cleanId);
    const titleLower = (proj.title || '').toLowerCase().trim();
    const ownerLower = (proj.ownerEmail || proj.seller?.email || '').toLowerCase().trim();
    const key = titleLower && ownerLower ? `${titleLower}::${ownerLower}` : '';
    const titlePriceKey = titleLower ? `${titleLower}::${Number(proj.askingPrice || 0)}` : '';

    if (
      seenIds.has(cleanId) ||
      seenUuids.has(cleanId) ||
      seenUuids.has(uuid) ||
      seenIds.has(uuid) ||
      (key !== '' && seenKeys.has(key)) ||
      (titlePriceKey !== '' && seenKeys.has(titlePriceKey))
    ) {
      continue;
    }

    seenIds.add(cleanId);
    seenUuids.add(uuid);
    if (key !== '') seenKeys.add(key);
    if (titlePriceKey !== '') seenKeys.add(titlePriceKey);
    result.push(proj);
  }

  return result;
};

export const getAllStoredSellerProjects = (explicitEmail?: string): SellerProject[] => {
  try {
    const activeEmail = (explicitEmail || getCurrentLoggedInEmail() || '').toLowerCase().trim();
    const storageKey = getSellerProjectsStorageKey(activeEmail);
    const deletedIds = getDeletedListingIds();
    const raw = localStorage.getItem(storageKey);
    let parsed: SellerProject[] = raw ? JSON.parse(raw) : [];
    let needsPersist = false;

    // Ensure secureFiles and handoverCredentials exist and strictly enforce per-seller isolation
    parsed = parsed.filter(p => {
      if (!p || !p.id || p.id === '6b67c62e-9c11-421a-9a9f-e6ae91075ed3' || deletedIds.includes(p.id)) {
        return false;
      }
      if (activeEmail && activeEmail !== 'guest@aiwebcrafter.local') {
        const pOwner = (p.ownerEmail || '').toLowerCase().trim();
        if (pOwner && pOwner !== 'guest@aiwebcrafter.local' && pOwner !== activeEmail) {
          needsPersist = true;
          return false;
        }
      }
      return true;
    }).map(p => {
      if (!p.secureFiles) {
        p.secureFiles = [];
        needsPersist = true;
      }
      if (!p.handoverCredentials && (p as any).data?.handoverCredentials) {
        p.handoverCredentials = (p as any).data.handoverCredentials;
        needsPersist = true;
      }
      return p;
    });

    const deduped = deduplicateProjects(parsed);

    if (needsPersist || deduped.length !== parsed.length) {
      persistSellerProjects(deduped, activeEmail);
    }

    return deduped;
  } catch (e) {
    console.warn('Error reading all seller projects:', e);
    return [];
  }
};

export const notifyProjectsUpdated = () => {
  dispatchCustomEvent('projects_updated');
  dispatchCustomEvent('aiwebcrafter_projects_updated');
};

let isSyncingSellerProjects = false;

export const syncSellerProjectsWithServer = async (filterEmail?: string) => {
  const activeEmail = (filterEmail || getCurrentLoggedInEmail() || '').toLowerCase().trim();
  if (!activeEmail || activeEmail === 'guest@aiwebcrafter.local') return;
  if (isSyncingSellerProjects) return;
  isSyncingSellerProjects = true;
  try {
    const headers = await getClientAuthHeaders();
    const res = await safeFetchJson('/api/listings?status=all&scope=mine', { headers });
    if (res.ok && res.data?.success && Array.isArray(res.data?.listings)) {
      const serverListings = res.data.listings;
      const deletedIds = getDeletedListingIds();
      const local = getAllStoredSellerProjects(activeEmail);
      let updated = false;

      const syncedIds = new Set<string>();

      serverListings.forEach((sl: any) => {
        if (!sl || !sl.id || deletedIds.includes(sl.id)) return;
        const slOwnerLower = (sl.owner_email || sl.seller_email || sl.ownerEmail || sl.data?.seller_email || '').trim().toLowerCase();
        // Enforce strict per-seller ownership even on client merge
        if (!slOwnerLower || slOwnerLower !== activeEmail) return;

        const slId = String(sl.id);
        const slUuid = toSupabaseUUID(slId);
        const slTitleLower = (sl.title || '').trim().toLowerCase();

        const idx = local.findIndex(p => {
          if (!p || !p.id) return false;
          const pId = String(p.id);
          const pUuid = toSupabaseUUID(pId);
          if (pId === slId || pUuid === slId || pId === slUuid || pUuid === slUuid) {
            return true;
          }
          const pTitleLower = (p.title || '').trim().toLowerCase();
          const pOwnerLower = (p.ownerEmail || p.seller?.email || '').trim().toLowerCase();
          if (pTitleLower && slTitleLower && pTitleLower === slTitleLower) {
            if (pOwnerLower && pOwnerLower === slOwnerLower) return true;
            if (Number(p.askingPrice || 0) === Number(sl.asking_price || sl.price || sl.askingPrice || 0)) return true;
          }
          return false;
        });

        let sellerStatus: SellerProjectStatus = 'Pending Review';
        if (sl.status === 'approved') sellerStatus = 'Approved';
        else if (sl.status === 'draft') sellerStatus = 'Draft';
        else if (sl.status === 'rejected') sellerStatus = 'Rejected';
        else if (sl.status === 'sold') sellerStatus = 'Sold';

        const ownerEmail = slOwnerLower;
        const localExisting = idx >= 0 ? local[idx] : undefined;
        const mergedViews = Math.max(
          Number(sl.viewsCount ?? sl.data?.viewsCount ?? 0),
          Number(localExisting?.viewsCount ?? 0)
        );

        const projObj: SellerProject = {
          id: slId,
          slug: sl.slug || slId,
          ownerEmail,
          sellerStatus,
          rejectionReason: sl.rejectionReason || sl.data?.rejectionReason || localExisting?.rejectionReason,
          approvedAt: sl.approvedAt || sl.data?.approvedAt || localExisting?.approvedAt,
          lastSavedAt: sl.updated_at || sl.created_at || new Date().toISOString(),
          title: sl.title || 'Listed Project',
          tagline: sl.tagline || '',
          description: sl.description || '',
          longDescription: sl.long_description || sl.description || '',
          askingPrice: Number(sl.asking_price || sl.price || sl.askingPrice) || 0,
          currency: sl.currency || 'MAD',
          monthlyRevenue: Number(sl.monthly_revenue || sl.monthlyRevenue) || 0,
          monthlyProfit: Number(sl.monthly_profit || sl.monthlyProfit) || 0,
          monthlyExpenses: Number(sl.monthly_expenses || sl.monthlyExpenses) || 0,
          monthlyVisitors: Number(sl.monthly_visitors || sl.monthlyVisitors) || 0,
          category: sl.category || 'Electronics',
          projectType: sl.project_type || sl.projectType || sl.data?.condition || 'New Product',
          platform: sl.platform || sl.data?.brand || 'SOUQVAB',
          imageUrl: (sl.image_url && !String(sl.image_url).includes('unsplash.com'))
            ? sl.image_url
            : ((sl.imageUrl && !String(sl.imageUrl).includes('unsplash.com')) ? sl.imageUrl : '/souqvab-default-product.jpg'),
          gallery: Array.isArray(sl.gallery) && sl.gallery.length > 0
            ? sl.gallery
            : (Array.isArray(sl.data?.gallery) && sl.data.gallery.length > 0
              ? sl.data.gallery
              : [((sl.image_url || sl.imageUrl) && !String(sl.image_url || sl.imageUrl).includes('unsplash.com')) ? (sl.image_url || sl.imageUrl) : '/souqvab-default-product.jpg']),
          createdAt: sl.created_at ? sl.created_at.split('T')[0] : new Date().toISOString().split('T')[0],
          secureFiles: sl.secure_files || sl.secureFiles || sl.data?.secureFiles || [],
          handoverCredentials: sl.handover_credentials || sl.handoverCredentials || sl.data?.handoverCredentials || sl.data?.handover_credentials || undefined,
          techStack: sl.tech_stack || sl.techStack || { frontend: [], backend: [], database: [] },
          businessOverview: sl.business_overview || sl.businessOverview || {
            model: 'Direct Physical Sale',
            monetization: ['Cash on Delivery', 'Online Payment'],
            targetAudience: 'General Shoppers',
            growthOpportunities: [],
            includedAssets: [],
            workloadHoursPerWeek: 0
          },
          financialOverview: sl.financial_overview || sl.financialOverview || {
            ttmRevenue: 0,
            ttmProfit: 0,
            expensesBreakdown: [],
            highlights: []
          },
          condition: (sl.condition || sl.data?.condition || 'New') as ProductCondition,
          city: sl.city || sl.data?.city || sl.seller?.location || 'Casablanca',
          neighborhood: sl.neighborhood || sl.data?.neighborhood || '',
          stockQuantity: Number(sl.stockQuantity ?? sl.data?.stockQuantity ?? 1),
          viewsCount: mergedViews,
          originalPrice: Number(sl.originalPrice ?? sl.data?.originalPrice) || undefined,
          isNegotiable: Boolean(sl.isNegotiable ?? sl.data?.isNegotiable),
          deliveryMethods: (sl.deliveryMethods || sl.data?.deliveryMethods || ['COD', 'National Shipping']) as DeliveryMethod[],
          shippingFee: Number(sl.shippingFee ?? sl.data?.shippingFee ?? 35),
          estimatedDelivery: sl.estimatedDelivery || sl.data?.estimatedDelivery || '24h - 72h',
          brand: sl.brand || sl.data?.brand || '',
          specs: sl.specs || sl.data?.specs || {},
          storeName: sl.storeName || sl.data?.storeName || sl.seller?.storeName || sl.data?.storeInfo?.storeName || sl.seller?.name || 'SOUQVAB Store',
          storeInfo: sl.storeInfo || sl.data?.storeInfo,
          whatsappNumber: sl.whatsappNumber || sl.data?.whatsappNumber || sl.handoverCredentials?.whatsappNumber,
          seller: sl.seller || {
            id: 'seller-1',
            name: sl.data?.seller_name || sl.seller_name || 'Seller',
            storeName: sl.data?.storeName || sl.data?.storeInfo?.storeName,
            avatar: sl.data?.seller_avatar || sl.seller_avatar || '',
            location: sl.city || sl.data?.city || 'Casablanca, Morocco',
            memberSince: '2025',
            rating: 5,
            responseRate: '100%',
            completedDeals: 0,
            verified: Boolean(sl.is_verified && sl.status === 'approved'),
            bio: 'Verified seller on SOUQVAB Marketplace.'
          },
          verification: sl.verification || {
            revenueVerified: Boolean(sl.is_verified && sl.status === 'approved'),
            trafficVerified: Boolean(sl.is_verified && sl.status === 'approved'),
            codebaseVerified: Boolean(sl.is_verified && sl.status === 'approved')
          },
          business_stage: sl.business_stage || 'LIVE_REVENUE',
          isModifiedAfterApproval: Boolean(sl.is_modified_after_approval || sl.data?.isModifiedAfterApproval),
          hasPendingChanges: Boolean(sl.has_pending_changes || sl.data?.hasPendingChanges),
          lastModifiedAt: sl.last_modified_at || sl.data?.lastModifiedAt
        };

        syncedIds.add(slId);
        syncedIds.add(slUuid);

        if (idx === -1) {
          local.unshift(projObj);
          updated = true;
        } else {
          const isLocalNewer = localExisting?.lastSavedAt && projObj.lastSavedAt && new Date(localExisting.lastSavedAt).getTime() > new Date(projObj.lastSavedAt).getTime();

          if (localExisting?.sellerStatus === 'Draft' && projObj.sellerStatus !== 'Draft') {
            local[idx] = { ...localExisting, ...projObj, viewsCount: mergedViews };
          } else if (localExisting?.sellerStatus === 'Draft' || isLocalNewer) {
            local[idx] = {
              ...projObj,
              ...localExisting,
              viewsCount: mergedViews,
              ownerEmail: activeEmail,
              sellerStatus: projObj.sellerStatus === 'Approved' || projObj.sellerStatus === 'Rejected' || projObj.sellerStatus === 'Sold'
                ? projObj.sellerStatus
                : (localExisting?.sellerStatus || projObj.sellerStatus),
              verification: projObj.verification || localExisting?.verification
            };
          } else {
            local[idx] = { ...localExisting, ...projObj, viewsCount: mergedViews, ownerEmail: activeEmail };
          }
          updated = true;
        }
      });

      // Keep local drafts or items created within the last 15 seconds if not yet in server list; drop stale deleted server items
      const nowMs = Date.now();
      const cleanedLocal = local.filter((p) => {
        if (!p || !p.id) return false;
        const pId = String(p.id);
        const pUuid = toSupabaseUUID(pId);
        if (syncedIds.has(pId) || syncedIds.has(pUuid)) return true;
        if (p.sellerStatus === 'Draft') return true;
        const savedAtMs = p.lastSavedAt ? new Date(p.lastSavedAt).getTime() : 0;
        if (savedAtMs && (nowMs - savedAtMs) < 15000) return true;
        updated = true;
        return false;
      });

      if (updated) {
        persistSellerProjects(deduplicateProjects(cleanedLocal), activeEmail);
        notifyProjectsUpdated();
      }
    }
  } catch (err) {
    console.warn('Sync seller projects warning:', err);
  } finally {
    isSyncingSellerProjects = false;
  }
};

export const getStoredSellerProjects = (filterEmail?: string): SellerProject[] => {
  try {
    const currentEmail = (filterEmail || getCurrentLoggedInEmail() || '').toLowerCase().trim();
    if (currentEmail && currentEmail !== 'guest@aiwebcrafter.local') {
      // Trigger background sync with server / Supabase
      syncSellerProjectsWithServer(currentEmail).catch(() => {});
    }

    const allProjects = getAllStoredSellerProjects(currentEmail);

    if (currentEmail && currentEmail !== 'guest@aiwebcrafter.local') {
      let updated = false;
      const userProjects = allProjects.filter(p => {
        const pOwner = (p.ownerEmail || '').toLowerCase().trim();
        if (!pOwner || pOwner === 'guest@aiwebcrafter.local') {
          p.ownerEmail = currentEmail;
          updated = true;
          return true;
        }
        return pOwner === currentEmail;
      });
      if (updated) {
        persistSellerProjects(userProjects, currentEmail);
      }
      return userProjects;
    }

    return allProjects.filter(p => !p.ownerEmail || p.ownerEmail === 'guest@aiwebcrafter.local');
  } catch (e) {
    console.warn('Error reading seller projects from localStorage:', e);
  }
  return [];
};

export const persistSellerProjects = (projects: SellerProject[], explicitEmail?: string) => {
  try {
    const storageKey = getSellerProjectsStorageKey(explicitEmail || getCurrentLoggedInEmail());
    localStorage.setItem(storageKey, JSON.stringify(projects));
  } catch (e) {
    console.warn('Error saving seller projects to localStorage:', e);
  }
};

export const getSellerProjectById = (id: string): SellerProject | undefined => {
  const currentEmail = getCurrentLoggedInEmail();
  try {
    const allProjects = getAllStoredSellerProjects(currentEmail);
    const proj = allProjects.find((p) => p.id === id);
    if (proj && currentEmail && proj.ownerEmail && proj.ownerEmail.toLowerCase() !== currentEmail.toLowerCase()) {
      return undefined; // Not authorized to view other users' workspace project in seller mode
    }
    return proj;
  } catch {
    return undefined;
  }
};

export const generateDefaultSecureFiles = (title: string = 'Digital Project', platform: string = 'React & Node.js') => {
  return [];
};

export const saveProjectDraft = (projectData: Partial<SellerProject>): SellerProject => {
  let currentEmail = getCurrentLoggedInEmail();
  if (!currentEmail) {
    currentEmail = 'guest@aiwebcrafter.local';
  }

  const allProjects = getAllStoredSellerProjects(currentEmail);
  const now = new Date().toISOString();
  const storeProfile = getSellerStoreProfile(currentEmail);

  let existingIndex = allProjects.findIndex((p) => p.id === projectData.id);

  const title = projectData.title || 'Untitled Product';
  const platform = projectData.brand || projectData.platform || 'SOUQVAB';

  if (existingIndex >= 0) {
    const existing = allProjects[existingIndex];
    if (
      existing.ownerEmail &&
      existing.ownerEmail !== 'guest@aiwebcrafter.local' &&
      currentEmail !== 'guest@aiwebcrafter.local' &&
      existing.ownerEmail.toLowerCase() !== currentEmail.toLowerCase()
    ) {
      throw new Error('Unauthorized: You can only modify listings associated with your own account.');
    }

    const secureFilesToSave = (projectData.secureFiles && projectData.secureFiles.length > 0)
      ? projectData.secureFiles
      : (existing.secureFiles && existing.secureFiles.length > 0)
      ? existing.secureFiles
      : [];

    const credsToSave = projectData.handoverCredentials || existing.handoverCredentials;
    const wasApproved = existing.sellerStatus === 'Approved' || Boolean(existing.approvedAt) || existing.isModifiedAfterApproval;

    const updatedProject: SellerProject = {
      ...existing,
      ...projectData,
      storeName: projectData.storeName || existing.storeName || storeProfile.storeName,
      storeInfo: projectData.storeInfo || existing.storeInfo || storeProfile,
      secureFiles: secureFilesToSave,
      handoverCredentials: credsToSave,
      whatsappNumber: projectData.whatsappNumber || existing.whatsappNumber || credsToSave?.whatsappNumber,
      ownerEmail: existing.ownerEmail && existing.ownerEmail !== 'guest@aiwebcrafter.local' ? existing.ownerEmail : currentEmail,
      sellerStatus: wasApproved ? 'Pending Review' : (projectData.sellerStatus || existing.sellerStatus || 'Draft'),
      isModifiedAfterApproval: wasApproved ? true : existing.isModifiedAfterApproval,
      hasPendingChanges: wasApproved ? true : existing.hasPendingChanges,
      lastModifiedAt: wasApproved ? now : existing.lastModifiedAt,
      lastSavedAt: now
    };
    allProjects[existingIndex] = updatedProject;
    persistSellerProjects(allProjects, currentEmail);

    return updatedProject;
  } else {
    const id = projectData.id || `sp-${Date.now()}`;
    const slug = (projectData.title || 'untitled')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');

    const userName = (currentEmail && currentEmail.includes('@')) ? currentEmail.split('@')[0] : 'Seller User';

    const secureFilesToSave = (projectData.secureFiles && projectData.secureFiles.length > 0)
      ? projectData.secureFiles
      : [];

    const newProject: SellerProject = {
      id,
      slug,
      ownerEmail: currentEmail,
      sellerStatus: 'Draft',
      lastSavedAt: now,
      createdAt: now.split('T')[0],
      business_stage: 'LIVE_REVENUE',
      title,
      tagline: projectData.tagline || `${projectData.condition || 'New'} • ${projectData.city || storeProfile.storeCity || 'Casablanca'}`,
      description: projectData.description || '',
      longDescription: projectData.longDescription || '',
      askingPrice: Number(projectData.askingPrice) || 250,
      originalPrice: projectData.originalPrice ? Number(projectData.originalPrice) : undefined,
      currency: projectData.currency || 'MAD',
      monthlyRevenue: Number(projectData.monthlyRevenue) || 0,
      monthlyProfit: Number(projectData.monthlyProfit) || 0,
      monthlyExpenses: Number(projectData.monthlyExpenses) || 0,
      monthlyVisitors: Number(projectData.monthlyVisitors) || 0,
      category: projectData.category || 'Electronics',
      projectType: projectData.projectType || projectData.condition || 'New Product',
      platform,
      condition: projectData.condition || 'New',
      city: projectData.city || storeProfile.storeCity || 'Casablanca',
      neighborhood: projectData.neighborhood || '',
      stockQuantity: projectData.stockQuantity !== undefined ? Number(projectData.stockQuantity) : 1,
      viewsCount: Number(projectData.viewsCount) || 0,
      isNegotiable: Boolean(projectData.isNegotiable),
      deliveryMethods: projectData.deliveryMethods || (storeProfile.supportsCOD !== false ? ['COD', 'National Shipping'] : ['National Shipping']),
      shippingFee: projectData.shippingFee !== undefined ? Number(projectData.shippingFee) : (storeProfile.deliveryFee ?? 35),
      estimatedDelivery: projectData.estimatedDelivery || storeProfile.estimatedDeliveryDays || '24h - 72h',
      brand: projectData.brand || '',
      specs: projectData.specs || {},
      storeName: projectData.storeName || storeProfile.storeName,
      storeInfo: projectData.storeInfo || storeProfile,
      demoUrl: projectData.demoUrl || '',
      videoUrl: projectData.videoUrl || '',
      imageUrl: projectData.imageUrl || '/souqvab-default-product.jpg',
      gallery: projectData.gallery && projectData.gallery.length > 0
        ? projectData.gallery
        : ['/souqvab-default-product.jpg'],
      secureFiles: secureFilesToSave,
      handoverCredentials: projectData.handoverCredentials,
      techStack: projectData.techStack || {
        frontend: [],
        backend: [],
        database: []
      },
      businessOverview: projectData.businessOverview || {
        model: 'Direct Marketplace Sale',
        monetization: ['Cash on Delivery', 'Online Payment'],
        targetAudience: 'Buyers across Morocco',
        growthOpportunities: [],
        includedAssets: [],
        workloadHoursPerWeek: 0
      },
      financialOverview: projectData.financialOverview || {
        ttmRevenue: 0,
        ttmProfit: 0,
        expensesBreakdown: [],
        highlights: []
      },
      seller: projectData.seller || {
        id: `sel-${Date.now()}`,
        name: storeProfile.storeName || userName,
        storeName: storeProfile.storeName || `${userName} Store`,
        avatar: storeProfile.storeLogo || '',
        location: projectData.city || storeProfile.storeCity || 'Casablanca, Morocco',
        memberSince: '2025',
        rating: 5.0,
        responseRate: '100% (< 30 min)',
        completedDeals: 0,
        verified: false,
        bio: storeProfile.storeDescription || `Verified seller on SOUQVAB (${currentEmail}).`
      },
      verification: projectData.verification || {
        revenueVerified: false,
        trafficVerified: false,
        codebaseVerified: false,
        identityVerified: false
      },
      whatsappNumber: projectData.whatsappNumber || storeProfile.whatsapp || projectData.handoverCredentials?.whatsappNumber || '',
      currentStep: projectData.currentStep || 1
    };

    allProjects.unshift(newProject);
    persistSellerProjects(allProjects, currentEmail);
    dispatchCustomEvent('projects_updated');
    return newProject;
  }
};

export const submitProjectForReview = async (
  idOrProject: string | Partial<SellerProject>
): Promise<{ success: boolean; errors?: string[]; project?: SellerProject }> => {
  const currentEmail = getCurrentLoggedInEmail();
  let targetId: string = '';

  if (typeof idOrProject === 'object' && idOrProject !== null) {
    // If passed a project object directly, guarantee it's drafted first to get an ID and persist fields
    const drafted = saveProjectDraft(idOrProject);
    targetId = drafted.id;
  } else if (typeof idOrProject === 'string') {
    targetId = idOrProject;
  }

  if (!targetId) {
    return { success: false, errors: ['Project ID could not be determined.'] };
  }

  const allProjects = getAllStoredSellerProjects();
  let index = allProjects.findIndex((p) => p.id === targetId);

  if (index === -1 && typeof idOrProject === 'object' && idOrProject !== null) {
    const drafted = saveProjectDraft(idOrProject);
    const refreshed = getAllStoredSellerProjects();
    index = refreshed.findIndex((p) => p.id === drafted.id);
  }

  if (index === -1) {
    return { success: false, errors: ['Project not found'] };
  }

  const proj = allProjects[index];

  if (
    proj.ownerEmail && 
    proj.ownerEmail !== 'guest@aiwebcrafter.local' && 
    currentEmail && 
    proj.ownerEmail.toLowerCase() !== currentEmail.toLowerCase()
  ) {
    return { success: false, errors: ['Unauthorized: You can only submit your own projects.'] };
  }

  const errors: string[] = [];

  // Validation for SOUQVAB Physical Products
  if (!proj.title || proj.title.trim().length < 3) {
    errors.push('Product Title must be at least 3 characters.');
  }
  if (!proj.description || proj.description.trim().length < 10) {
    errors.push('Product Description must be at least 10 characters.');
  }
  if (!proj.askingPrice || proj.askingPrice <= 0) {
    errors.push('Product Price must be greater than 0.');
  }
  if (!proj.city || proj.city.trim().length < 2) {
    errors.push('Product City / Location is required.');
  }

  if (errors.length > 0) {
    return { success: false, errors };
  }

  const creds = proj.handoverCredentials || {};
  const wa = proj.whatsappNumber || creds.whatsappNumber || (proj.seller as any)?.whatsapp || '';

  const sellerEmail = (currentEmail && currentEmail.includes('@') && currentEmail !== 'guest@aiwebcrafter.local') 
    ? currentEmail 
    : (proj.ownerEmail && proj.ownerEmail.includes('@') && proj.ownerEmail !== 'guest@aiwebcrafter.local' ? proj.ownerEmail : 'seller@souqvab.com');
  const registeredName = sellerEmail.includes('@') ? sellerEmail.split('@')[0] : 'Seller User';
  const storeProfile = getSellerStoreProfile(sellerEmail);

  const resolvedWhatsapp = wa?.trim();
  const updatedCreds = {
    ...creds,
    whatsappNumber: resolvedWhatsapp
  };

  const wasApproved = proj.sellerStatus === 'Approved' || Boolean(proj.approvedAt) || proj.isModifiedAfterApproval;
  const nowIso = new Date().toISOString();
  const resolvedSellerName = proj.storeName || storeProfile.storeName || getCurrentLoggedInName() || registeredName;
  const resolvedCity = proj.city || storeProfile.storeCity || 'Casablanca';

  const updated: SellerProject = {
    ...proj,
    ownerEmail: sellerEmail,
    sellerStatus: 'Pending Review',
    isModifiedAfterApproval: wasApproved ? true : false,
    hasPendingChanges: wasApproved ? true : false,
    lastModifiedAt: wasApproved ? nowIso : proj.lastModifiedAt,
    submittedAt: nowIso,
    rejectionReason: undefined,
    whatsappNumber: resolvedWhatsapp,
    handoverCredentials: updatedCreds,
    condition: proj.condition || 'New',
    city: resolvedCity,
    stockQuantity: proj.stockQuantity !== undefined ? Number(proj.stockQuantity) : 1,
    viewsCount: Number(proj.viewsCount) || 0,
    deliveryMethods: proj.deliveryMethods && proj.deliveryMethods.length > 0 ? proj.deliveryMethods : ['COD', 'National Shipping'],
    shippingFee: proj.shippingFee !== undefined ? Number(proj.shippingFee) : (storeProfile.deliveryFee ?? 35),
    storeName: proj.storeName || storeProfile.storeName || `${resolvedSellerName} Store`,
    storeInfo: proj.storeInfo || storeProfile,
    tagline: proj.tagline || `${proj.condition || 'New'} • ${resolvedCity}`,
    seller: {
      ...(proj.seller || {}),
      id: proj.seller?.id || `sel-${Date.now()}`,
      name: resolvedSellerName,
      storeName: proj.storeName || storeProfile.storeName || resolvedSellerName,
      email: sellerEmail,
      avatar: (proj.seller?.avatar && !proj.seller.avatar.includes('photo-1534528741775-53994a69daeb')) ? proj.seller.avatar : (storeProfile.storeLogo || ''),
      location: resolvedCity,
      memberSince: proj.seller?.memberSince || '2025',
      rating: proj.seller?.rating || 5.0,
      responseRate: proj.seller?.responseRate || '100% (< 30 min)',
      completedDeals: proj.seller?.completedDeals || 0,
      verified: false,
      whatsapp: resolvedWhatsapp,
      bio: storeProfile.storeDescription || `Verified seller on SOUQVAB (${sellerEmail}).`
    },
    verification: {
      revenueVerified: false,
      trafficVerified: false,
      codebaseVerified: false,
      identityVerified: false
    }
  };

  allProjects[index] = updated;
  persistSellerProjects(allProjects, sellerEmail);

  // Encrypt and save securely to Supabase and central server catalog NOW (upon Confirm & Send for Review)
  try {
    const res = await saveProjectToSupabase(updated, sellerEmail);
    console.log('Project successfully saved to Supabase upon review submission:', res);
  } catch (err) {
    console.warn('Supabase async save notice upon submit:', err);
  }

  notifyProjectsUpdated();

  return { success: true, project: updated };
};

export const deleteSellerProject = (id: string, filterEmail?: string): boolean => {
  if (!id) return false;
  const cleanId = String(id).trim();
  addDeletedListingId(id);
  addDeletedListingId(cleanId);

  const scopedKey = getSellerProjectsStorageKey(filterEmail || getCurrentLoggedInEmail());
  const keys = [
    scopedKey,
    'aiwebcrafter_seller_projects_v6',
    'aiwebcrafter_seller_projects_v5',
    'aiwebcrafter_seller_projects_v3',
    'aiwebcrafter_seller_projects_v2',
    'aiwebcrafter_seller_projects_v1',
    'aiwebcrafter_seller_projects'
  ];

  try {
    for (const key of keys) {
      const raw = localStorage.getItem(key);
      if (raw) {
        let parsed: SellerProject[] = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed = parsed.filter((p) => p.id !== id && String(p.id).trim() !== cleanId);
          localStorage.setItem(key, JSON.stringify(parsed));
        }
      }
    }
  } catch (e) {
    console.warn('Error removing project from localStorage:', e);
  }

  // Also notify backend server with auth headers to remove from memory store & Supabase database
  getClientAuthHeaders({ 'Content-Type': 'application/json' }).then((headers) => {
    return safeFetchJson('/api/listings/delete', {
      method: 'POST',
      headers,
      body: JSON.stringify({ projectId: id })
    });
  }).catch((err) => {
    console.warn('Backend listing delete request error:', err);
  });

  dispatchCustomEvent('aiwebcrafter_projects_updated');
  dispatchCustomEvent('seller-projects-updated');

  return true;
};

export const deleteAllTestProjectsGlobal = async (): Promise<boolean> => {
  const keys = [
    getSellerProjectsStorageKey(getCurrentLoggedInEmail()),
    'aiwebcrafter_seller_projects_v6',
    'aiwebcrafter_seller_projects_v5',
    'aiwebcrafter_seller_projects_v3',
    'aiwebcrafter_seller_projects_v2',
    'aiwebcrafter_seller_projects_v1',
    'aiwebcrafter_seller_projects'
  ];

  try {
    const allProjects = getAllStoredSellerProjects();
    allProjects.forEach(p => {
      if (p.id) {
        addDeletedListingId(p.id);
        addDeletedListingId(String(p.id).trim());
      }
    });

    for (const key of keys) {
      localStorage.removeItem(key);
    }

    const headers = await getClientAuthHeaders();
    try {
      await safeFetchJson('/api/system/purge-projects', {
        method: 'POST',
        headers
      });
    } catch (e) {
      console.warn('Server purge API call error:', e);
    }

    dispatchCustomEvent('aiwebcrafter_projects_updated');
    dispatchCustomEvent('seller-projects-updated');
  } catch (e) {
    console.warn('Error deleting all test projects globally:', e);
  }

  return true;
};

export const deleteAllUserSellerProjects = (filterEmail?: string): boolean => {
  const currentEmail = filterEmail || getCurrentLoggedInEmail();
  const scopedKey = getSellerProjectsStorageKey(currentEmail);

  try {
    const allProjects = getAllStoredSellerProjects(currentEmail);
    const userProjects = allProjects.filter(p => {
      if (!currentEmail || currentEmail === 'guest@aiwebcrafter.local') {
        return !p.ownerEmail || p.ownerEmail === 'guest@aiwebcrafter.local';
      }
      return !p.ownerEmail || p.ownerEmail === 'guest@aiwebcrafter.local' || p.ownerEmail.toLowerCase() === currentEmail.toLowerCase();
    });

    userProjects.forEach(p => {
      if (p.id) {
        addDeletedListingId(p.id);
        addDeletedListingId(String(p.id).trim());
        getClientAuthHeaders({ 'Content-Type': 'application/json' }).then((headers) => {
          safeFetchJson('/api/listings/delete', {
            method: 'POST',
            headers,
            body: JSON.stringify({ projectId: p.id })
          }).catch(() => {});
        }).catch(() => {});
      }
    });

    localStorage.setItem(scopedKey, JSON.stringify([]));
  } catch (e) {
    console.warn('Error deleting all user seller projects:', e);
  }

  dispatchCustomEvent('aiwebcrafter_projects_updated');
  dispatchCustomEvent('seller-projects-updated');

  return true;
};

export const saveSellerProjectDirectly = (updatedProject: SellerProject) => {
  const targetOwnerEmail = (updatedProject.ownerEmail || getCurrentLoggedInEmail() || 'guest@aiwebcrafter.local').toLowerCase().trim();
  const allProjects = getAllStoredSellerProjects(targetOwnerEmail);
  const targetId = String(updatedProject.id || '');
  const targetUuid = toSupabaseUUID(targetId);
  const targetTitleLower = (updatedProject.title || '').trim().toLowerCase();

  const index = allProjects.findIndex((p) => {
    if (!p || !p.id) return false;
    const pId = String(p.id);
    const pUuid = toSupabaseUUID(pId);
    if (pId === targetId || pUuid === targetId || pId === targetUuid || pUuid === targetUuid) {
      return true;
    }
    const pTitleLower = (p.title || '').trim().toLowerCase();
    const pOwnerLower = (p.ownerEmail || '').trim().toLowerCase();
    if (pTitleLower && targetTitleLower && pTitleLower === targetTitleLower) {
      if (pOwnerLower && targetOwnerEmail && pOwnerLower === targetOwnerEmail) return true;
      if (Number(p.askingPrice || 0) === Number(updatedProject.askingPrice || 0)) return true;
    }
    return false;
  });

  const secureFilesToSave = (updatedProject.secureFiles && updatedProject.secureFiles.length > 0)
    ? updatedProject.secureFiles
    : [];

  const projectToSave: SellerProject = {
    ...updatedProject,
    secureFiles: secureFilesToSave,
    ownerEmail: targetOwnerEmail
  };

  if (index >= 0) {
    allProjects[index] = { ...allProjects[index], ...projectToSave };
  } else {
    allProjects.unshift(projectToSave);
  }

  const deduped = deduplicateProjects(allProjects);
  persistSellerProjects(deduped, targetOwnerEmail);
  return projectToSave;
};

// Simulation helper for testing admin approval
export const simulateAdminApproval = (id: string): SellerProject | undefined => {
  const allProjects = getAllStoredSellerProjects();
  const index = allProjects.findIndex((p) => p.id === id);
  if (index >= 0) {
    const updated: SellerProject = {
      ...allProjects[index],
      sellerStatus: 'Approved',
      approvedAt: new Date().toISOString(),
      seller: {
        ...allProjects[index].seller,
        id: allProjects[index].seller?.id || 'sel-default',
        name: allProjects[index].seller?.name || 'Verified Seller',
        avatar: (allProjects[index].seller?.avatar && !allProjects[index].seller.avatar.includes('photo-1534528741775-53994a69daeb')) ? allProjects[index].seller.avatar : '',
        rating: allProjects[index].seller?.rating ?? 5.0,
        completedDeals: allProjects[index].seller?.completedDeals ?? 2,
        verified: true,
        memberSince: allProjects[index].seller?.memberSince || '2025',
        location: allProjects[index].seller?.location || 'Casablanca, Morocco',
        responseRate: allProjects[index].seller?.responseRate || '< 30 min',
        bio: allProjects[index].seller?.bio || 'Verified merchant & store seller on SOUQVAB.'
      },
      verification: {
        revenueVerified: true,
        trafficVerified: true,
        codebaseVerified: true,
        identityVerified: true
      }
    };
    allProjects[index] = updated;
    persistSellerProjects(allProjects);
    return updated;
  }
  return undefined;
};

// Convert SellerProject to Listing format for rendering with ListingCard or ProjectDetails
export const toPublicListing = (sp: SellerProject): Listing => {
  const safeImage = (sp.imageUrl && !sp.imageUrl.includes('unsplash.com')) ? sp.imageUrl : '/souqvab-default-product.jpg';
  const safeGallery = sp.gallery && sp.gallery.length > 0
    ? sp.gallery.map(img => img && !img.includes('unsplash.com') ? img : '/souqvab-default-product.jpg')
    : [safeImage];

  const resolvedCity = sp.city || sp.data?.city || sp.seller?.location || 'Casablanca';
  const resolvedCondition: ProductCondition = sp.condition || sp.data?.condition || 'New';
  const resolvedStoreName = sp.storeName || sp.data?.storeName || sp.seller?.storeName || sp.seller?.name || 'SOUQVAB Seller';

  return {
    id: sp.id,
    slug: sp.slug,
    title: sp.title,
    tagline: sp.tagline || `${resolvedCondition} • ${resolvedCity}`,
    description: sp.description,
    longDescription: sp.longDescription || sp.description,
    askingPrice: sp.askingPrice,
    originalPrice: sp.originalPrice || sp.data?.originalPrice,
    currency: sp.currency || 'MAD',
    monthlyRevenue: sp.monthlyRevenue || 0,
    monthlyProfit: sp.monthlyProfit || 0,
    monthlyVisitors: sp.monthlyVisitors || 0,
    category: sp.category || 'Electronics',
    platform: sp.brand || sp.platform || 'SOUQVAB',
    status: sp.sellerStatus === 'Sold' ? 'Sold' : 'For Sale',
    featured: false,
    imageUrl: safeImage,
    gallery: safeGallery,
    demoUrl: sp.demoUrl,
    videoUrl: sp.videoUrl,
    techStack: sp.techStack || {},
    businessOverview: sp.businessOverview,
    financialOverview: sp.financialOverview,

    // SOUQVAB Physical Fields
    condition: resolvedCondition,
    city: resolvedCity,
    neighborhood: sp.neighborhood || sp.data?.neighborhood,
    stockQuantity: sp.stockQuantity !== undefined ? Number(sp.stockQuantity) : (sp.data?.stockQuantity ?? 1),
    viewsCount: Number(sp.viewsCount ?? sp.data?.viewsCount ?? 0),
    isNegotiable: Boolean(sp.isNegotiable ?? sp.data?.isNegotiable),
    deliveryMethods: sp.deliveryMethods || sp.data?.deliveryMethods || ['COD', 'National Shipping'],
    shippingFee: sp.shippingFee !== undefined ? Number(sp.shippingFee) : (sp.data?.shippingFee ?? 35),
    estimatedDelivery: sp.estimatedDelivery || sp.data?.estimatedDelivery || '24h - 72h',
    brand: sp.brand || sp.data?.brand || '',
    specs: sp.specs || sp.data?.specs || {},
    storeName: resolvedStoreName,
    storeInfo: sp.storeInfo || sp.data?.storeInfo,

    seller: {
      id: sp.seller?.id || 'sel-default',
      name: sp.seller?.name || (sp.ownerEmail && sp.ownerEmail.includes('@') && sp.ownerEmail !== 'guest@aiwebcrafter.local' ? sp.ownerEmail.split('@')[0] : 'Verified Seller'),
      storeName: resolvedStoreName,
      email: sp.ownerEmail || sp.seller?.email,
      avatar: (sp.seller?.avatar && !sp.seller.avatar.includes('photo-1534528741775-53994a69daeb')) ? sp.seller.avatar : '',
      rating: sp.seller?.rating ?? 5.0,
      completedDeals: sp.seller?.completedDeals ?? 0,
      verified: sp.seller?.verified ?? false,
      memberSince: sp.seller?.memberSince || '2025',
      location: resolvedCity,
      responseRate: sp.seller?.responseRate || '< 1 hour',
      whatsapp: sp.whatsappNumber || sp.seller?.whatsapp,
      bio: sp.seller?.bio || 'Verified store & product seller on SOUQVAB.'
    },
    verification: sp.verification || {
      revenueVerified: false,
      trafficVerified: false,
      codebaseVerified: false,
      sellerIdentityVerified: false
    },
    createdAt: sp.createdAt,
    whatsappNumber: sp.whatsappNumber || sp.handoverCredentials?.whatsappNumber || (sp.seller as any)?.whatsapp,
    handoverCredentials: sp.handoverCredentials,
    handover_credentials: sp.handoverCredentials,
    secureFiles: sp.secureFiles,
    secure_files: sp.secureFiles,
    data: {
      ...(sp as any).data,
      condition: resolvedCondition,
      city: resolvedCity,
      stockQuantity: sp.stockQuantity ?? sp.data?.stockQuantity ?? 1,
      viewsCount: sp.viewsCount ?? sp.data?.viewsCount ?? 0,
      isNegotiable: sp.isNegotiable ?? sp.data?.isNegotiable,
      deliveryMethods: sp.deliveryMethods ?? sp.data?.deliveryMethods,
      shippingFee: sp.shippingFee ?? sp.data?.shippingFee,
      brand: sp.brand ?? sp.data?.brand,
      specs: sp.specs ?? sp.data?.specs,
      storeName: resolvedStoreName,
      storeInfo: sp.storeInfo ?? sp.data?.storeInfo,
      handoverCredentials: sp.handoverCredentials,
      secureFiles: sp.secureFiles,
      whatsappNumber: sp.whatsappNumber || sp.handoverCredentials?.whatsappNumber
    },

    business_stage: sp.business_stage || 'LIVE_REVENUE',
    asset_type: sp.asset_type || 'New Product'
  };
};

// Return approved & sold seller projects as public listings for Marketplace integration
export const getApprovedSellerListings = (): Listing[] => {
  const projects = getAllStoredSellerProjects();
  return projects
    .filter((p) => p.sellerStatus === 'Approved' || p.sellerStatus === 'Sold')
    .map(toPublicListing);
};

// --- SELLER PAYOUT SETTINGS STORE ---
const PAYOUT_SETTINGS_PREFIX = 'aiwebcrafter_seller_payout_settings_';

export const getSellerPayoutSettings = (email: string): SellerPayoutSettings => {
  try {
    const key = `${PAYOUT_SETTINGS_PREFIX}${email.toLowerCase()}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.payoutMethod === 'crypto' || !parsed.payoutMethod) {
        parsed.payoutMethod = 'bank';
      }
      return parsed;
    }
  } catch (e) {
    console.error('Error reading payout settings:', e);
  }
  // Safe default
  return {
    payoutMethod: 'bank',
    bankName: '',
    bankSwift: '',
    bankIban: '',
    bankRib: '',
    bankAccountHolder: '',
    paypalEmail: '',
    paddleEmail: '',
    cryptoWalletAddress: '',
    cryptoNetwork: 'ERC-20',
    updatedAt: new Date().toISOString()
  };
};

export const fetchSellerPayoutSettings = async (email: string): Promise<SellerPayoutSettings> => {
  if (!email) return getSellerPayoutSettings('');
  const normEmail = email.toLowerCase().trim();

  try {
    // 1. Fetch from server API with caller auth headers
    const headers = await getClientAuthHeaders();
    const res = await safeFetchJson<{ success: boolean; settings: SellerPayoutSettings }>(
      `/api/seller/payout-settings?email=${encodeURIComponent(normEmail)}`,
      { headers }
    );
    if (res.ok && res.data?.settings) {
      const key = `${PAYOUT_SETTINGS_PREFIX}${normEmail}`;
      localStorage.setItem(key, JSON.stringify(res.data.settings));
      return res.data.settings;
    }
  } catch (e) {
    console.warn('Could not fetch payout settings from API, falling back:', e);
  }

  // 2. Try client-side Supabase if configured
  if (isSupabaseConfigured()) {
    try {
      const { data } = await supabase
        .from('sellers')
        .select('payout_method, data')
        .eq('email', normEmail)
        .maybeSingle();

      if (data?.payout_method) {
        const key = `${PAYOUT_SETTINGS_PREFIX}${normEmail}`;
        localStorage.setItem(key, JSON.stringify(data.payout_method));
        return data.payout_method as SellerPayoutSettings;
      }
      if (data?.data?.payoutSettings) {
        const key = `${PAYOUT_SETTINGS_PREFIX}${normEmail}`;
        localStorage.setItem(key, JSON.stringify(data.data.payoutSettings));
        return data.data.payoutSettings as SellerPayoutSettings;
      }
    } catch (err) {
      console.warn('Supabase client payout fetch error:', err);
    }
  }

  // 3. Fallback to localStorage
  return getSellerPayoutSettings(normEmail);
};

export const saveSellerPayoutSettings = async (email: string, settings: SellerPayoutSettings): Promise<SellerPayoutSettings> => {
  const normEmail = email.toLowerCase().trim();
  const updated: SellerPayoutSettings = {
    ...settings,
    updatedAt: new Date().toISOString()
  };

  // 1. Immediately cache in localStorage & dispatch local event
  try {
    const key = `${PAYOUT_SETTINGS_PREFIX}${normEmail}`;
    localStorage.setItem(key, JSON.stringify(updated));
    dispatchCustomEvent('seller-payout-settings-updated');
  } catch (e) {
    console.error('Error saving payout settings locally:', e);
  }

  // 2. Synchronize to server API with caller auth headers
  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await safeFetchJson<{ success: boolean; settings: SellerPayoutSettings; message?: string }>('/api/seller/payout-settings', {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: normEmail, settings: updated })
    });
    if (res.ok && res.data?.settings) {
      const key = `${PAYOUT_SETTINGS_PREFIX}${normEmail}`;
      localStorage.setItem(key, JSON.stringify(res.data.settings));
      dispatchCustomEvent('seller-payout-settings-updated');
      return res.data.settings;
    }
  } catch (e) {
    console.warn('Server payout sync notice:', e);
  }

  // 3. Direct client Supabase upsert if configured
  if (isSupabaseConfigured()) {
    try {
      await supabase
        .from('sellers')
        .upsert({
          email: normEmail,
          name: updated.bankAccountHolder || normEmail.split('@')[0],
          payout_method: updated,
          data: { payoutSettings: updated },
          updated_at: new Date().toISOString()
        }, { onConflict: 'email' });
    } catch (supaErr) {
      console.warn('Direct client Supabase upsert notice:', supaErr);
    }
  }

  return updated;
};

// --- SOUQVAB STORE PROFILE & INVENTORY HELPERS ---
const STORE_PROFILE_PREFIX = 'souqvab_store_profile_';

export const getSellerStoreProfile = (email?: string): StoreProfile => {
  const normEmail = (email || getCurrentLoggedInEmail() || 'seller@souqvab.com').toLowerCase().trim();
  const fallbackName = normEmail.includes('@') ? `${normEmail.split('@')[0]} Store` : 'SOUQVAB Seller';
  try {
    const raw = localStorage.getItem(`${STORE_PROFILE_PREFIX}${normEmail}`);
    if (raw) {
      return JSON.parse(raw) as StoreProfile;
    }
  } catch {}
  return {
    id: `store-${normEmail.replace(/[^a-z0-9]/g, '_')}`,
    storeName: fallbackName,
    storeSlug: fallbackName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    storeDescription: 'Trusted seller of new and pre-owned quality products on SOUQVAB.',
    storeCity: 'Casablanca',
    storeLogo: '',
    deliveryZones: ['Casablanca', 'Rabat', 'Marrakech', 'All Morocco'],
    deliveryFee: 35,
    estimatedDeliveryDays: '24h - 72h',
    supportsCOD: true,
    supportsPickup: true,
    whatsapp: '',
    verified: true,
    rating: 5.0,
    totalSales: 0
  };
};

export const fetchSellerStoreProfile = async (email?: string): Promise<StoreProfile> => {
  const normEmail = (email || getCurrentLoggedInEmail() || '').toLowerCase().trim();
  if (!normEmail || normEmail === 'guest@aiwebcrafter.local') {
    return getSellerStoreProfile(normEmail);
  }
  try {
    const res = await safeFetchJson<{ success: boolean; storeProfile?: StoreProfile }>(
      `/api/seller/store-profile?email=${encodeURIComponent(normEmail)}`
    );
    if (res.ok && res.data?.success && res.data?.storeProfile) {
      const fetched = res.data.storeProfile;
      try {
        localStorage.setItem(`${STORE_PROFILE_PREFIX}${normEmail}`, JSON.stringify(fetched));
        const allStoresRaw = localStorage.getItem('souqvab_all_stores_v1');
        const allStores: Record<string, StoreProfile & { email: string }> = allStoresRaw ? JSON.parse(allStoresRaw) : {};
        allStores[normEmail] = { ...fetched, email: normEmail };
        localStorage.setItem('souqvab_all_stores_v1', JSON.stringify(allStores));
        dispatchCustomEvent('souqvab_store_updated', fetched);
      } catch {}
      return fetched;
    }
  } catch {}
  return getSellerStoreProfile(normEmail);
};

export const fetchAllFeaturedStoresFromServer = async (): Promise<Array<StoreProfile & { email: string }>> => {
  try {
    const res = await safeFetchJson<{ success: boolean; stores?: Array<StoreProfile & { email: string }> }>(
      '/api/seller/store-profile?all=true'
    );
    if (res.ok && res.data?.success && Array.isArray(res.data?.stores)) {
      try {
        const allStoresRaw = localStorage.getItem('souqvab_all_stores_v1');
        const allStores: Record<string, StoreProfile & { email: string }> = allStoresRaw ? JSON.parse(allStoresRaw) : {};
        res.data.stores.forEach((st) => {
          if (st?.email) {
            allStores[st.email.toLowerCase().trim()] = st;
          }
        });
        localStorage.setItem('souqvab_all_stores_v1', JSON.stringify(allStores));
      } catch {}
      return res.data.stores;
    }
  } catch {}
  return getAllFeaturedStores();
};

export const saveSellerStoreProfile = async (email: string, profile: StoreProfile): Promise<StoreProfile> => {
  const normEmail = (email || getCurrentLoggedInEmail() || 'seller@souqvab.com').toLowerCase().trim();
  const storeSlug = (profile.storeName || 'souqvab-store')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
  const updated: StoreProfile = {
    ...profile,
    id: profile.id || `store-${normEmail.replace(/[^a-z0-9]/g, '_')}`,
    storeSlug,
    verified: profile.verified ?? true
  };

  try {
    localStorage.setItem(`${STORE_PROFILE_PREFIX}${normEmail}`, JSON.stringify(updated));
    // Also update local store directory cache
    const allStoresRaw = localStorage.getItem('souqvab_all_stores_v1');
    const allStores: Record<string, StoreProfile & { email: string }> = allStoresRaw ? JSON.parse(allStoresRaw) : {};
    allStores[normEmail] = { ...updated, email: normEmail };
    localStorage.setItem('souqvab_all_stores_v1', JSON.stringify(allStores));

    // Propagate store name/city to seller's existing listings in their scoped storage
    const allProjects = getAllStoredSellerProjects(normEmail);
    let changed = false;
    const synced = allProjects.map(p => {
      if ((p.ownerEmail || '').toLowerCase().trim() === normEmail) {
        changed = true;
        return {
          ...p,
          storeName: updated.storeName,
          storeInfo: updated,
          city: p.city || updated.storeCity,
          whatsappNumber: updated.whatsapp || p.whatsappNumber,
          seller: {
            ...(p.seller || {}),
            id: p.seller?.id || updated.id || 'sel-1',
            name: updated.storeName,
            storeName: updated.storeName,
            email: normEmail,
            avatar: updated.storeLogo || p.seller?.avatar || '',
            location: updated.storeCity || p.seller?.location || 'Casablanca',
            memberSince: p.seller?.memberSince || '2025',
            rating: p.seller?.rating ?? 5.0,
            responseRate: p.seller?.responseRate || '100%',
            completedDeals: p.seller?.completedDeals ?? 0,
            verified: p.seller?.verified ?? true,
            bio: updated.storeDescription || p.seller?.bio || '',
            whatsapp: updated.whatsapp || p.seller?.whatsapp
          }
        };
      }
      return p;
    });
    if (changed) {
      persistSellerProjects(synced, normEmail);
      notifyProjectsUpdated();
    }
    dispatchCustomEvent('souqvab_store_updated', updated);
  } catch (err) {
    console.warn('Error saving store profile locally:', err);
  }

  // Sync via authenticated server API (updates memory store, Supabase sellers, and propagates to listings)
  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await safeFetchJson<{ success: boolean; storeProfile?: StoreProfile }>('/api/seller/store-profile', {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: normEmail, profile: updated })
    });
    if (res.ok && res.data?.success && res.data?.storeProfile) {
      localStorage.setItem(`${STORE_PROFILE_PREFIX}${normEmail}`, JSON.stringify(res.data.storeProfile));
      dispatchCustomEvent('souqvab_store_updated', res.data.storeProfile);
      notifyProjectsUpdated();
      return res.data.storeProfile;
    }
  } catch (serverErr) {
    console.warn('Server store profile sync notice:', serverErr);
  }

  // Sync with Supabase sellers / profiles if configured
  if (isSupabaseConfigured()) {
    try {
      await supabase.from('sellers').upsert({
        id: `seller-${normEmail.replace(/[^a-z0-9]/g, '_')}`,
        email: normEmail,
        name: updated.storeName,
        verified: updated.verified ?? true,
        data: { storeProfile: updated },
        updated_at: new Date().toISOString()
      }, { onConflict: 'email' });
    } catch {}
  }

  return updated;
};

export const getAllFeaturedStores = (): Array<StoreProfile & { email: string }> => {
  try {
    const raw = localStorage.getItem('souqvab_all_stores_v1');
    if (raw) {
      return Object.values(JSON.parse(raw));
    }
  } catch {}
  return [];
};

export const incrementListingViews = async (listingId: string): Promise<number> => {
  if (!listingId) return 0;
  let newCount = 1;
  try {
    const viewsKey = 'souqvab_listing_views_v1';
    const raw = localStorage.getItem(viewsKey);
    const map: Record<string, number> = raw ? JSON.parse(raw) : {};
    newCount = (Number(map[listingId]) || 0) + 1;
    map[listingId] = newCount;
    localStorage.setItem(viewsKey, JSON.stringify(map));

    // Update cached project if stored
    const all = getAllStoredSellerProjects();
    const idx = all.findIndex(p => p.id === listingId || toSupabaseUUID(p.id) === listingId);
    if (idx >= 0) {
      all[idx].viewsCount = Math.max(Number(all[idx].viewsCount || 0) + 1, newCount);
      newCount = all[idx].viewsCount!;
      persistSellerProjects(all);
    }
  } catch {}

  try {
    const res = await safeFetchJson<{ success: boolean; viewsCount?: number }>(`/api/listings/${encodeURIComponent(listingId)}/view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    if (res.ok && res.data?.viewsCount) {
      return res.data.viewsCount;
    }
  } catch {}
  return newCount;
};

export const updateProductStockAndPrice = async (
  projectId: string,
  updates: {
    askingPrice?: number;
    stockQuantity?: number;
    condition?: ProductCondition;
    sellerStatus?: SellerProjectStatus;
  }
): Promise<SellerProject | null> => {
  const all = getAllStoredSellerProjects();
  const idx = all.findIndex(p => p.id === projectId);
  if (idx < 0) return null;

  const existing = all[idx];
  const updated: SellerProject = {
    ...existing,
    askingPrice: updates.askingPrice !== undefined ? Number(updates.askingPrice) : existing.askingPrice,
    stockQuantity: updates.stockQuantity !== undefined ? Math.max(0, Number(updates.stockQuantity)) : existing.stockQuantity,
    condition: updates.condition || existing.condition,
    sellerStatus: updates.sellerStatus || existing.sellerStatus,
    lastSavedAt: new Date().toISOString()
  };

  all[idx] = updated;
  persistSellerProjects(all);
  notifyProjectsUpdated();

  // Sync to server / Supabase if it was already submitted/approved
  if (updated.sellerStatus !== 'Draft') {
    saveProjectToSupabase(updated, updated.ownerEmail).catch(() => {});
  }
  return updated;
};


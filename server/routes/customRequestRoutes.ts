import { Router, Request, Response } from 'express';
import { serverCustomRequestsStore, CustomRequestRecord, persistAllStores } from '../store.js';
import { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError } from '../config.js';
import { resolveAuthenticatedCaller } from '../middleware/authMiddleware.js';

const router = Router();

// In-memory cache for custom requests
interface CustomReqsCache {
  requests: any[];
  timestamp: number;
}
let cachedCustomRequests: CustomReqsCache | null = null;
const CUSTOM_REQUESTS_CACHE_TTL_MS = 60000; // 60 seconds TTL

export function invalidateCustomRequestsCache() {
  cachedCustomRequests = null;
}

let hasLazyLoadedCustomRequests = false;
async function ensureCustomRequestsLoadedFromDB() {
  if (hasLazyLoadedCustomRequests) return;
  hasLazyLoadedCustomRequests = true;
  if (!serverSupabase || !(await checkSupabaseAvailability())) return;
  try {
    const { data, error } = await serverSupabase
      .from('custom_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (!error && data && Array.isArray(data)) {
      data.forEach((row: any) => {
        const item: CustomRequestRecord = row.data || {
          id: row.id,
          projectType: row.project_type || 'Web App',
          projectName: row.project_name || 'Custom Build',
          description: row.description || '',
          selectedFeatures: row.selected_features || [],
          budget: row.budget || '$1,000 - $5,000',
          timeline: row.timeline || '1-2 weeks',
          buyerName: row.buyer_name || 'Client',
          buyerEmail: row.buyer_email || '',
          status: row.status || 'PENDING_REVIEW',
          createdAt: row.created_at || new Date().toISOString()
        };

        if (!serverCustomRequestsStore.some(r => r.id === item.id)) {
          serverCustomRequestsStore.push(item);
        }
      });
    }
  } catch (err: any) {
    if (!isSupabaseNetworkError(err)) {
      console.warn('[CustomRequests DB Load Notice]:', err?.message || err);
    }
  }
}

// 1. GET Custom Requests API (Strictly Scoped to Authenticated Caller or Verified Admin)
router.get('/api/custom-requests', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to fetch sourcing requests.' });
    }

    if (String(req.query.isAdmin || '').toLowerCase() === 'true' && !caller.isAdmin) {
      return res.status(403).json({ success: false, error: 'Forbidden: Admin privileges required.' });
    }

    const emailParam = (req.query.email || req.query.buyerEmail || '').toString().trim().toLowerCase();
    const forceFresh = String(req.query.fresh || '').toLowerCase() === 'true';
    const now = Date.now();

    let list: CustomRequestRecord[] = [];

    if (!forceFresh && cachedCustomRequests && (now - cachedCustomRequests.timestamp < CUSTOM_REQUESTS_CACHE_TTL_MS)) {
      list = cachedCustomRequests.requests;
    } else {
      await ensureCustomRequestsLoadedFromDB();
      list = [...serverCustomRequestsStore];

      if (serverSupabase && await checkSupabaseAvailability()) {
        try {
          const { data, error } = await serverSupabase
            .from('custom_requests')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(100);

          if (!error && data && Array.isArray(data)) {
            data.forEach((row: any) => {
              const item: CustomRequestRecord = row.data || {
                id: row.id,
                projectType: row.project_type || 'Product Sourcing',
                projectName: row.project_name || 'Custom Request',
                description: row.description || '',
                selectedFeatures: row.selected_features || [],
                budget: row.budget || '',
                timeline: row.timeline || '',
                buyerName: row.buyer_name || 'Client',
                buyerEmail: row.buyer_email || '',
                buyerPhone: row.buyer_phone || '',
                status: row.status || 'PENDING_REVIEW',
                createdAt: row.created_at || new Date().toISOString()
              };
              if (item && item.id && !list.some(r => r.id === item.id)) {
                list.push(item);
              }
            });
          }
        } catch {}
      }

      cachedCustomRequests = {
        requests: list,
        timestamp: now
      };
    }

    if (caller.isAdmin) {
      const adminList = emailParam
        ? list.filter(r => (r.buyerEmail || '').toLowerCase().trim() === emailParam)
        : list;
      return res.json({ success: true, requests: adminList });
    }

    const callerFiltered = list.filter(r => (r.buyerEmail || '').toLowerCase().trim() === caller.email);
    return res.json({
      success: true,
      requests: callerFiltered
    });
  } catch (err: any) {
    console.error('Error in GET /api/custom-requests:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Failed to fetch custom requests' });
  }
});

// 2. POST Save/Create Custom Request API
router.post('/api/custom-requests', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    const { request } = req.body || {};
    if (!request || !request.id || !request.projectName || !request.buyerEmail) {
      return res.status(400).json({ success: false, error: 'Valid custom build request details (id, projectName, buyerEmail) required.' });
    }

    if (caller.authenticated && !caller.isAdmin) {
      request.buyerEmail = caller.email;
    }

    invalidateCustomRequestsCache();

    const existingIdx = serverCustomRequestsStore.findIndex(r => r.id === request.id);
    if (existingIdx >= 0) {
      serverCustomRequestsStore[existingIdx] = { ...serverCustomRequestsStore[existingIdx], ...request };
    } else {
      serverCustomRequestsStore.unshift(request);
    }
    persistAllStores();

    if (serverSupabase && await checkSupabaseAvailability()) {
      try {
        await serverSupabase.from('custom_requests').upsert({
          id: request.id,
          project_name: request.projectName,
          project_type: request.projectType,
          buyer_email: String(request.buyerEmail || '').toLowerCase().trim(),
          buyer_name: request.buyerName,
          buyer_phone: request.buyerPhone,
          status: request.status || 'PENDING_REVIEW',
          budget: request.budget,
          timeline: request.timeline,
          created_at: request.createdAt || new Date().toISOString(),
          data: request
        }, { onConflict: 'id' });
      } catch (sbErr: any) {
        if (!isSupabaseNetworkError(sbErr)) {
          console.warn('[CustomRequests Supabase Sync Notice]:', sbErr?.message || sbErr);
        }
      }
    }

    console.log(`[CustomRequests] Successfully saved request #${request.id} for buyer: ${request.buyerEmail}`);
    return res.json({
      success: true,
      request,
      requests: caller.isAdmin
        ? serverCustomRequestsStore
        : serverCustomRequestsStore.filter(r => (r.buyerEmail || '').toLowerCase().trim() === String(request.buyerEmail || '').toLowerCase().trim()),
      message: 'Custom request saved to central platform server memory and Supabase.'
    });
  } catch (err: any) {
    console.error('Error in POST /api/custom-requests:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Failed to save custom request' });
  }
});

// 3. PUT Update Custom Request Status/Quote API (Admin or Owner ONLY)
router.put('/api/custom-requests/:id', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to update request.' });
    }

    const { id } = req.params;
    const updates = req.body || {};

    await ensureCustomRequestsLoadedFromDB();
    let idx = serverCustomRequestsStore.findIndex(r => r.id === id);
    if (idx === -1 && serverSupabase && (await checkSupabaseAvailability())) {
      try {
        const { data: row } = await serverSupabase.from('custom_requests').select('*').eq('id', id).maybeSingle();
        if (row) {
          const item: CustomRequestRecord = row.data || { ...row, buyerEmail: row.buyer_email, projectName: row.project_name };
          serverCustomRequestsStore.unshift(item);
          idx = 0;
        }
      } catch {}
    }

    if (idx === -1) {
      return res.status(404).json({ success: false, error: 'Custom request not found' });
    }

    const ownerEmail = (serverCustomRequestsStore[idx].buyerEmail || '').toLowerCase().trim();
    if (!caller.isAdmin && ownerEmail !== caller.email) {
      return res.status(403).json({ success: false, error: 'Forbidden: You cannot modify another user\'s request.' });
    }

    const updated = {
      ...serverCustomRequestsStore[idx],
      ...updates,
      lastUpdated: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    };
    serverCustomRequestsStore[idx] = updated;
    persistAllStores();
    invalidateCustomRequestsCache();

    if (serverSupabase && await checkSupabaseAvailability()) {
      try {
        await serverSupabase.from('custom_requests').upsert({
          id: updated.id,
          project_name: updated.projectName,
          project_type: updated.projectType,
          buyer_email: updated.buyerEmail,
          buyer_name: updated.buyerName,
          buyer_phone: updated.buyerPhone,
          status: updated.status,
          budget: updated.budget,
          timeline: updated.timeline,
          created_at: updated.createdAt,
          data: updated
        }, { onConflict: 'id' });
      } catch (sbErr: any) {
        if (!isSupabaseNetworkError(sbErr)) {
          console.warn('[CustomRequests Supabase Update Notice]:', sbErr?.message || sbErr);
        }
      }
    }

    return res.json({
      success: true,
      request: updated,
      requests: caller.isAdmin
        ? serverCustomRequestsStore
        : serverCustomRequestsStore.filter(r => (r.buyerEmail || '').toLowerCase().trim() === caller.email)
    });
  } catch (err: any) {
    console.error('Error in PUT /api/custom-requests:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Failed to update custom request' });
  }
});

// 4. DELETE Custom Request API (Admin or Owner ONLY)
router.delete('/api/custom-requests/:id', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to delete request.' });
    }

    const { id } = req.params;
    await ensureCustomRequestsLoadedFromDB();
    const idx = serverCustomRequestsStore.findIndex(r => r.id === id);
    if (idx >= 0) {
      const ownerEmail = (serverCustomRequestsStore[idx].buyerEmail || '').toLowerCase().trim();
      if (!caller.isAdmin && ownerEmail !== caller.email) {
        return res.status(403).json({ success: false, error: 'Forbidden: You cannot delete another user\'s request.' });
      }
      serverCustomRequestsStore.splice(idx, 1);
      persistAllStores();
    } else if (!caller.isAdmin) {
      return res.status(404).json({ success: false, error: 'Custom request not found.' });
    }

    invalidateCustomRequestsCache();

    if (serverSupabase && await checkSupabaseAvailability()) {
      try {
        await serverSupabase.from('custom_requests').delete().eq('id', id);
      } catch (sbErr: any) {
        if (!isSupabaseNetworkError(sbErr)) {
          console.warn('[CustomRequests Supabase Delete Notice]:', sbErr?.message || sbErr);
        }
      }
    }

    return res.json({
      success: true,
      requests: caller.isAdmin
        ? serverCustomRequestsStore
        : serverCustomRequestsStore.filter(r => (r.buyerEmail || '').toLowerCase().trim() === caller.email),
      message: 'Custom request deleted successfully.'
    });
  } catch (err: any) {
    console.error('Error in DELETE /api/custom-requests:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Failed to delete custom request' });
  }
});

export default router;

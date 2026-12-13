import { dispatchCustomEvent } from '../utils/eventBus';
import { getClientAuthHeaders } from '../utils/auth';
import { supabase } from './supabaseClient';

export type CustomRequestStatus = 
  | 'PENDING_REVIEW' 
  | 'QUOTE_SENT' 
  | 'ACCEPTED' 
  | 'IN_DEVELOPMENT' 
  | 'DELIVERED' 
  | 'REJECTED';

export interface AttachedFileItem {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl?: string;
}

export interface OnDemandRequest {
  id: string;
  projectType: string;
  projectName: string;
  description: string;
  selectedFeatures: string[];
  budget: string;
  timeline: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string; // Mandatory Phone / WhatsApp
  referenceUrls?: string;
  // Advanced e-commerce customization fields
  niche?: string;
  targetMarket?: string;
  storeLanguage?: string;
  preferredPlatform?: string;
  paymentMethods?: string[];
  productCatalogSize?: string;
  brandAssetsStatus?: string;
  designStyle?: string;
  attachedFiles?: AttachedFileItem[];
  status: CustomRequestStatus;
  createdAt: string;
  adminNotes?: string;
  quotedPrice?: number;
  assignedEngineer?: string;
  lastUpdated?: string;
}

const STORAGE_KEY = 'aiwebcrafter_custom_build_requests_v2';
const DEMO_REQUEST_IDS = ['REQ-2026-0892', 'REQ-2026-0914', 'REQ-2026-0925'];

let isFetchingInitial = false;

const getCustomRequestHeaders = async (extra?: Record<string, string>): Promise<Record<string, string>> => {
  const headers = await getClientAuthHeaders(extra);
  const adminKey =
    sessionStorage.getItem('aiwebcrafter_admin_key') ||
    localStorage.getItem('aiwebcrafter_admin_key') ||
    sessionStorage.getItem('aiwebcrafter_admin_token') ||
    localStorage.getItem('aiwebcrafter_admin_token') ||
    localStorage.getItem('aiwebcrafter_admin_passcode') ||
    '';
  if (adminKey && !headers['x-admin-key']) {
    headers['x-admin-key'] = adminKey;
  }
  return headers;
};

// Async function to fetch custom requests from server & Supabase
export async function fetchCustomRequestsFromServer(userEmail?: string): Promise<OnDemandRequest[]> {
  try {
    const headers = await getCustomRequestHeaders();
    const queryParam = userEmail
      ? `?buyerEmail=${encodeURIComponent(userEmail)}&fresh=true`
      : '?isAdmin=true&fresh=true';
    const response = await fetch(`/api/custom-requests${queryParam}`, { headers });
    
    if (response.ok) {
      const data = await response.json();
      if (data && data.success && Array.isArray(data.requests)) {
        const serverList: OnDemandRequest[] = data.requests;
        // Merge with local storage
        const localList = getLocalCustomRequests();
        const mergedMap = new Map<string, OnDemandRequest>();
        
        serverList.forEach(r => mergedMap.set(r.id, r));
        localList.forEach(r => {
          if (!mergedMap.has(r.id)) mergedMap.set(r.id, r);
        });

        const merged = Array.from(mergedMap.values());
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        dispatchCustomEvent('aiwebcrafter_custom_requests_updated', merged);
        return merged;
      }
    }
  } catch (e) {
    // Silently handle fetch error to avoid console spam during 3s polling
  }

  // Fallback to Supabase client directly if express route not reachable
  try {
    const { data, error } = await supabase.from('custom_requests').select('*');
    if (!error && data && Array.isArray(data)) {
      const sbList: OnDemandRequest[] = data.map((row: any) => row.data || row);
      const localList = getLocalCustomRequests();
      const mergedMap = new Map<string, OnDemandRequest>();

      sbList.forEach(r => mergedMap.set(r.id, r));
      localList.forEach(r => {
        if (!mergedMap.has(r.id)) mergedMap.set(r.id, r);
      });

      const merged = Array.from(mergedMap.values());
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      dispatchCustomEvent('aiwebcrafter_custom_requests_updated', merged);
      return merged;
    }
  } catch (e) {
    // ignore
  }

  return getLocalCustomRequests();
}

// Automatic background polling for custom requests (visibility-aware & skipped for guests to save free-tier egress)
if (typeof window !== 'undefined') {
  const syncCustomRequests = () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    const userJson = localStorage.getItem('aiwebcrafter_local_user');
    let email = '';
    if (userJson) {
      try {
        const parsed = JSON.parse(userJson);
        email = parsed.email || '';
      } catch {}
    }
    const isAdminUser = Boolean(
      localStorage.getItem('aiwebcrafter_admin_key') || 
      localStorage.getItem('aiwebcrafter_admin_passcode') || 
      (email && (email.includes('admin') || email.includes('aiwebcraft')))
    );
    if (!isAdminUser && (!email || email === 'guest@aiwebcrafter.local')) return;
    fetchCustomRequestsFromServer(isAdminUser ? undefined : email).catch(() => {});
  };

  setInterval(syncCustomRequests, 120000);

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        syncCustomRequests();
      }
    });
  }
}

function getLocalCustomRequests(): OnDemandRequest[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const cleaned = parsed.filter(item => item && item.id && !DEMO_REQUEST_IDS.includes(item.id));
      if (cleaned.length !== parsed.length) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
      }
      return cleaned;
    }
    return [];
  } catch (err) {
    console.error('Failed to load custom requests from storage:', err);
    return [];
  }
}

export function getCustomRequests(): OnDemandRequest[] {
  const local = getLocalCustomRequests();
  
  // Trigger background sync only for authenticated buyers or admins
  if (!isFetchingInitial && typeof window !== 'undefined') {
    let email = '';
    try {
      const userJson = localStorage.getItem('aiwebcrafter_local_user');
      if (userJson) email = JSON.parse(userJson).email || '';
    } catch {}
    const isAdminUser = Boolean(
      sessionStorage.getItem('aiwebcrafter_admin_key') ||
      localStorage.getItem('aiwebcrafter_admin_key') ||
      sessionStorage.getItem('aiwebcrafter_admin_token') ||
      localStorage.getItem('aiwebcrafter_admin_token') ||
      (email && (email.includes('admin') || email.includes('aiwebcraft')))
    );
    if (isAdminUser || (email && email !== 'guest@aiwebcrafter.local')) {
      isFetchingInitial = true;
      fetchCustomRequestsFromServer(isAdminUser ? undefined : email).finally(() => {
        isFetchingInitial = false;
      });
    }
  }

  return local;
}

export function saveCustomRequest(newRequest: OnDemandRequest): OnDemandRequest[] {
  try {
    const current = getLocalCustomRequests();
    const updated = [newRequest, ...current.filter(r => r.id !== newRequest.id)];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    dispatchCustomEvent('aiwebcrafter_custom_request_created', newRequest);
    dispatchCustomEvent('aiwebcrafter_custom_requests_updated', updated);

    // Sync to Express Backend Server & Supabase asynchronously (fallback to direct Supabase only if server fails)
    fetch('/api/custom-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request: newRequest })
    }).then(res => {
      if (!res.ok) throw new Error('Server save failed');
      return res.json();
    }).then(data => {
      if (data && data.success && Array.isArray(data.requests)) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data.requests));
        dispatchCustomEvent('aiwebcrafter_custom_requests_updated', data.requests);
      }
      Promise.resolve(
        supabase.from('custom_requests').upsert({
          id: newRequest.id,
          project_name: newRequest.projectName,
          project_type: newRequest.projectType,
          buyer_email: newRequest.buyerEmail,
          buyer_name: newRequest.buyerName,
          buyer_phone: newRequest.buyerPhone,
          status: newRequest.status || 'PENDING_REVIEW',
          budget: newRequest.budget,
          timeline: newRequest.timeline,
          created_at: newRequest.createdAt || new Date().toISOString(),
          data: newRequest
        }, { onConflict: 'id' })
      ).catch(() => {});
    });

    return updated;
  } catch (err) {
    console.error('Failed to save custom request:', err);
    return [];
  }
}

export function updateCustomRequest(
  id: string, 
  updates: Partial<OnDemandRequest>
): OnDemandRequest[] {
  try {
    const current = getLocalCustomRequests();
    let updatedItem: OnDemandRequest | null = null;
    const updated = current.map(req => {
      if (req.id === id) {
        updatedItem = {
          ...req,
          ...updates,
          lastUpdated: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        };
        return updatedItem;
      }
      return req;
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    dispatchCustomEvent('aiwebcrafter_custom_requests_updated', updated);

    // Sync update with Express server (fallback to direct Supabase only if server fails)
    getCustomRequestHeaders({ 'Content-Type': 'application/json' }).then((headers) =>
      fetch(`/api/custom-requests/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(updates)
      })
    ).then(res => {
      if (!res.ok) throw new Error('Server update failed');
      return res.json();
    }).then(data => {
      if (data && data.success && Array.isArray(data.requests)) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data.requests));
        dispatchCustomEvent('aiwebcrafter_custom_requests_updated', data.requests);
      }
    }).catch(() => {
      if (updatedItem) {
        const itemToSave = updatedItem as OnDemandRequest;
        Promise.resolve(
          supabase.from('custom_requests').upsert({
            id: itemToSave.id,
            project_name: itemToSave.projectName,
            project_type: itemToSave.projectType,
            buyer_email: itemToSave.buyerEmail,
            buyer_name: itemToSave.buyerName,
            buyer_phone: itemToSave.buyerPhone,
            status: itemToSave.status,
            budget: itemToSave.budget,
            timeline: itemToSave.timeline,
            created_at: itemToSave.createdAt,
            data: itemToSave
          }, { onConflict: 'id' })
        ).catch(() => {});
      }
    });

    return updated;
  } catch (err) {
    console.error('Failed to update custom request:', err);
    return [];
  }
}

export function deleteCustomRequest(id: string): OnDemandRequest[] {
  try {
    const current = getLocalCustomRequests();
    const updated = current.filter(r => r.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    dispatchCustomEvent('aiwebcrafter_custom_requests_updated', updated);

    // Sync delete to server (fallback to direct Supabase only if server fails)
    getCustomRequestHeaders().then((headers) =>
      fetch(`/api/custom-requests/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers
      })
    ).then(res => {
      if (!res.ok) throw new Error('Server delete failed');
      return res.json();
    }).then(data => {
      if (data && data.success && Array.isArray(data.requests)) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data.requests));
        dispatchCustomEvent('aiwebcrafter_custom_requests_updated', data.requests);
      }
    }).catch(() => {
      Promise.resolve(supabase.from('custom_requests').delete().eq('id', id)).catch(() => {});
    });

    return updated;
  } catch (err) {
    console.error('Failed to delete custom request:', err);
    return [];
  }
}

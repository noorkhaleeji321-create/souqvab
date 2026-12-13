import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { serverOrdersStore, serverProjectsStore, serverPlatformSettingsStore } from '../store.js';
import { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError } from '../config.js';
import { authorizeAdmin, resolveAuthenticatedCaller } from '../middleware/authMiddleware.js';
import { getMergedOrders, invalidateOrdersCache } from './orderRoutes.js';
import { toSupabaseUUID } from './listingRoutes.js';
import { AuditLogBot } from '../../services/auditLogBotService.js';

const router = Router();

const LIVO_BASE_URL = 'https://rest.livo.ma';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes for cities & public fees

interface LivoCity {
  _id?: string;
  name: string;
  canOrder?: boolean;
  canPickup?: boolean;
  orderCutoffHour?: number;
  warehouseComment?: string;
}

interface LivoFeeEntry {
  city: string;
  fee: number;
}

let cachedCities: { data: LivoCity[]; timestamp: number } | null = null;
let cachedFees: { data: LivoFeeEntry[]; timestamp: number } | null = null;
const processedWebhookDeliveries = new Set<string>();

function getLivoApiKey(): string {
  return (process.env.LIVO_API_KEY || '').trim();
}

function getLivoWebhookSecret(): string {
  return (process.env.LIVO_WEBHOOK_SECRET || '').trim();
}

function getDefaultLivoProductId(): string {
  return (process.env.LIVO_DEFAULT_PRODUCT_ID || '').trim();
}

function normalizeCityToken(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CITY_ALIASES: Record<string, string> = {
  casa: 'casablanca',
  'dar el beida': 'casablanca',
  sale: 'sale',
  'sale al jadida': 'sale al jadida',
  fes: 'fes',
  fez: 'fes',
  tangier: 'tanger',
  tanger: 'tanger',
  marrakesh: 'marrakech',
  marrakech: 'marrakech',
  meknes: 'meknes',
  kenitra: 'kenitra',
  tetouan: 'tetouan',
  beni: 'beni mellal',
  'beni mellal': 'beni mellal',
  laayoune: 'laayoune',
  kelaa: 'kelaat sraghna',
  khmissat: 'khemisset',
  mohamedia: 'mohammedia'
};

function matchCityName<T extends { name?: string; city?: string }>(
  inputCity: string,
  entries: T[]
): T | undefined {
  const token = normalizeCityToken(inputCity);
  if (!token || !Array.isArray(entries) || entries.length === 0) return undefined;

  const aliased = CITY_ALIASES[token] || token;

  // 1. Exact normalized match
  const exact = entries.find((e) => normalizeCityToken(e.name || e.city || '') === aliased);
  if (exact) return exact;

  // 2. Prefix or substring match (e.g. "sale" -> "sale al jadida" if exact "sale" absent)
  return entries.find((e) => {
    const candidate = normalizeCityToken(e.name || e.city || '');
    return candidate && (candidate.startsWith(aliased) || aliased.startsWith(candidate));
  });
}

export function normalizeMoroccanPhoneForLivo(rawPhone: string): { valid: boolean; phone: string } {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.startsWith('00212')) {
    digits = '0' + digits.slice(5);
  } else if (digits.startsWith('212') && digits.length >= 11) {
    digits = '0' + digits.slice(3);
  } else if (digits.length === 9 && /^[567]/.test(digits)) {
    digits = '0' + digits;
  }

  const valid = /^(05|06|07)\d{8}$/.test(digits);
  return { valid, phone: digits };
}

function unwrapLivoData(payload: any): any {
  if (!payload || typeof payload !== 'object') return payload;
  if (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
    if ('data' in payload.data) {
      return payload.data.data;
    }
    return payload.data;
  }
  return payload.data ?? payload;
}

async function livoRequest(
  path: string,
  options: {
    method?: string;
    body?: any;
    requireAuth?: boolean;
  } = {}
): Promise<{ ok: boolean; status: number; data: any; raw: any; error?: string; code?: string; type?: string }> {
  const method = options.method || 'GET';
  const requireAuth = options.requireAuth !== false;
  const apiKey = getLivoApiKey();

  if (requireAuth && !apiKey) {
    return {
      ok: false,
      status: 503,
      data: null,
      raw: null,
      error: 'Livo API key is not configured on the server (LIVO_API_KEY).'
    };
  }

  const headers: Record<string, string> = {
    Accept: 'application/json'
  };
  if (requireAuth) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const response = await fetch(`${LIVO_BASE_URL}${path}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(9000)
    });

    let parsed: any = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }

    if (!response.ok || parsed?.success === false) {
      const errMsg =
        parsed?.en_message ||
        parsed?.fr_message ||
        parsed?.message ||
        parsed?.error ||
        `Livo request failed (${response.status})`;
      return {
        ok: false,
        status: response.status,
        data: unwrapLivoData(parsed),
        raw: parsed,
        error: errMsg,
        code: parsed?.code,
        type: parsed?.type
      };
    }

    return {
      ok: true,
      status: response.status,
      data: unwrapLivoData(parsed),
      raw: parsed
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 502,
      data: null,
      raw: null,
      error: err?.message || 'Unable to reach Livo delivery servers.'
    };
  }
}

async function fetchLivoCitiesCached(): Promise<LivoCity[]> {
  const now = Date.now();
  if (cachedCities && now - cachedCities.timestamp < CACHE_TTL_MS && cachedCities.data.length > 0) {
    return cachedCities.data;
  }

  const res = await livoRequest('/cities', { requireAuth: false });
  if (res.ok && Array.isArray(res.data)) {
    const normalized: LivoCity[] = res.data
      .filter((c: any) => c && typeof c.name === 'string')
      .map((c: any) => ({
        _id: c._id,
        name: c.name,
        canOrder: c.canOrder !== false,
        canPickup: Boolean(c.canPickup),
        orderCutoffHour: c.orderCutoffHour,
        warehouseComment: c.warehouseComment
      }));
    cachedCities = { data: normalized, timestamp: now };
    return normalized;
  }

  return cachedCities?.data || [];
}

async function fetchLivoFeesCached(): Promise<LivoFeeEntry[]> {
  const now = Date.now();
  if (cachedFees && now - cachedFees.timestamp < CACHE_TTL_MS && cachedFees.data.length > 0) {
    return cachedFees.data;
  }

  const res = await livoRequest('/fees/public', { requireAuth: false });
  const list = res.data?.order_fees || (Array.isArray(res.data) ? res.data : []);
  if (res.ok && Array.isArray(list) && list.length > 0) {
    const fees: LivoFeeEntry[] = list
      .filter((f: any) => f && typeof f.city === 'string' && typeof f.fee === 'number')
      .map((f: any) => ({ city: f.city, fee: Number(f.fee) }));
    cachedFees = { data: fees, timestamp: now };
    return fees;
  }

  return cachedFees?.data || [];
}

async function persistUpdatedOrder(order: any): Promise<void> {
  if (!order || !order.id) return;

  const idx = serverOrdersStore.findIndex((o) => o.id === order.id);
  if (idx >= 0) {
    serverOrdersStore[idx] = order;
  } else {
    serverOrdersStore.unshift(order);
  }
  invalidateOrdersCache();

  if (serverSupabase && (await checkSupabaseAvailability())) {
    try {
      const rawSt = String(order.deliveryStatus || order.status || '').toLowerCase();
      let mappedStatus = 'pending';
      if (rawSt.includes('complete') || rawSt.includes('accept')) mappedStatus = 'completed';
      else if (rawSt.includes('disput')) mappedStatus = 'disputed';
      else if (rawSt.includes('cancel') || rawSt.includes('refund')) mappedStatus = 'cancelled';
      else if (rawSt.includes('inspection') || rawSt.includes('delivered')) mappedStatus = 'delivered';
      else if (rawSt.includes('paid') || rawSt.includes('confirm')) mappedStatus = 'payment_confirmed';

      const grossAmount = Number(order.askingPrice || order.amount || 0);
      const pct = Number(serverPlatformSettingsStore.commissionPercentage ?? 7);
      const commissionAmount = Number(
        order.commissionAmount ?? Math.round(grossAmount * (pct / 100) * 100) / 100
      );
      const netSellerAmount = Number(
        order.netSellerAmount ?? Math.round((grossAmount - commissionAmount) * 100) / 100
      );

      await serverSupabase.from('orders').upsert({
        id: String(order.id),
        listing_id: String(order.projectId || order.listingId || ''),
        project_id: String(order.projectId || ''),
        buyer_id: String(order.buyerId || ''),
        buyer_email: String(order.buyerEmail || '').toLowerCase().trim(),
        seller_id: String(order.sellerId || ''),
        seller_email: String(order.sellerEmail || '').toLowerCase().trim(),
        amount: grossAmount,
        commission_amount: commissionAmount,
        net_seller_amount: netSellerAmount,
        status: mappedStatus,
        payment_method: String(order.paymentGateway || order.paymentMethod || 'cod'),
        delivery_status: String(order.deliveryStatus || 'Delivery Pending'),
        created_at: order.createdAt || new Date().toISOString(),
        updated_at: order.updatedAt || new Date().toISOString(),
        data: order
      });
    } catch (sbErr) {
      if (!isSupabaseNetworkError(sbErr)) {
        console.warn('[Livo Sync Supabase Order Notice]', sbErr);
      }
    }
  }
}

async function findOrderByAnyRef(orderRef: {
  orderId?: string;
  clientOrderId?: string;
  livoOrderId?: string;
}): Promise<any | null> {
  const allOrders = await getMergedOrders(true);
  const found = allOrders.find((o) => {
    if (!o) return false;
    if (orderRef.orderId && String(o.id) === String(orderRef.orderId)) return true;
    if (orderRef.clientOrderId && String(o.id) === String(orderRef.clientOrderId)) return true;
    if (orderRef.livoOrderId && String(o.livoOrderId || '') === String(orderRef.livoOrderId)) return true;
    if (orderRef.livoOrderId && String(o.trackingNumber || '') === String(orderRef.livoOrderId)) return true;
    return false;
  });
  return found ? { ...found } : null;
}

function applyLivoOrderSnapshot(order: any, livoOrder: any, eventLabel?: string): any {
  if (!livoOrder || typeof livoOrder !== 'object') return order;
  const nowIso = new Date().toISOString();
  const livoStatusRaw = String(livoOrder.status || '').toLowerCase().trim();
  const livoReturnRaw = String(livoOrder.return_status || '').toLowerCase().trim();

  let nextDeliveryStatus = order.deliveryStatus;
  let inspectionStartedAt = order.inspectionStartedAt;
  let inspectionExpiresAt = order.inspectionExpiresAt;
  let actionTitle = `Livo Courier Update (${livoOrder.status || 'sync'})`;
  let actionDetails = `Livo order ${livoOrder._id || order.livoOrderId} status: ${livoOrder.status || 'updated'}.`;

  if (livoStatusRaw === 'fulfilled') {
    if (order.deliveryStatus !== 'Completed' && order.deliveryStatus !== 'Disputed') {
      nextDeliveryStatus = 'Buyer Inspection';
    }
    inspectionStartedAt = inspectionStartedAt || nowIso;
    inspectionExpiresAt = inspectionExpiresAt || new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    actionTitle = 'Delivered by Livo — 48h Inspection Started';
    actionDetails = `Package delivered to recipient via Livo (${livoOrder._id || order.livoOrderId}). 48-hour buyer inspection window is active before seller RIB payout.`;
  } else if (
    livoStatusRaw === 'in progress' ||
    livoStatusRaw === 'programmed' ||
    livoStatusRaw === 'awaiting transfer' ||
    livoStatusRaw === 'pending'
  ) {
    if (order.deliveryStatus === 'Awaiting Payment' || order.deliveryStatus === 'Payment Confirmed' || order.deliveryStatus === 'Delivery Pending') {
      nextDeliveryStatus = 'Delivered';
    }
    actionTitle = `Livo Transit: ${livoOrder.status}`;
    if (livoOrder.deliverer?.name) {
      actionDetails = `Courier ${livoOrder.deliverer.name} (${livoOrder.deliverer.phone || 'Livo'}) handling parcel ${livoOrder._id || ''}.`;
    }
  } else if (livoStatusRaw === 'cancelled' || livoStatusRaw === 'deleted' || livoStatusRaw === 'refused') {
    if (order.deliveryStatus !== 'Completed') {
      nextDeliveryStatus = 'Cancelled';
    }
    actionTitle = `Livo Order ${livoOrder.status}`;
    actionDetails = `Livo marked shipment ${livoOrder._id || order.livoOrderId} as "${livoOrder.status}".`;
  } else if (livoStatusRaw === 'problem' || livoStatusRaw === 'reported') {
    actionTitle = `Livo Delivery Issue (${livoOrder.status})`;
    actionDetails = `Livo flagged a delivery exception on parcel ${livoOrder._id || order.livoOrderId}.`;
  }

  if (livoReturnRaw && livoReturnRaw !== 'none') {
    actionDetails += ` Return status: ${livoReturnRaw}.`;
  }

  const delivererName = livoOrder.deliverer?.name || order.livoDelivererName;
  const delivererPhone = livoOrder.deliverer?.phone || order.livoDelivererPhone;
  const livoId = livoOrder._id || order.livoOrderId;

  const updatedAssets = (Array.isArray(order.assets) ? order.assets : []).map((ast: any) => {
    if (ast.type === 'Shipping & Tracking') {
      return {
        ...ast,
        status: 'Delivered',
        deliveredAt: ast.deliveredAt || nowIso,
        deliverableValue: `CARRIER: Livo Express\nTRACKING_NUMBER: ${livoId}\nLIVO_STATUS: ${livoOrder.status || 'pending'}${delivererName ? `\nCOURIER: ${delivererName}${delivererPhone ? ` (${delivererPhone})` : ''}` : ''}`,
        notes: `Live tracked via Livo Express (${livoOrder.status || 'pending'})`
      };
    }
    return ast;
  });

  const newAuditLog = {
    id: `log-livo-${Date.now()}`,
    timestamp: nowIso,
    actor: 'SOUQVAB Courier Bot',
    action: eventLabel ? `${actionTitle} [${eventLabel}]` : actionTitle,
    details: actionDetails
  };

  return {
    ...order,
    carrierName: order.carrierName || 'Livo Express',
    trackingNumber: order.trackingNumber || livoId,
    livoOrderId: livoId,
    livoStatus: livoOrder.status || order.livoStatus,
    livoReturnStatus: livoOrder.return_status || order.livoReturnStatus,
    livoDelivererName: delivererName,
    livoDelivererPhone: delivererPhone,
    livoSyncedAt: nowIso,
    shippedAt: order.shippedAt || nowIso,
    deliveryStatus: nextDeliveryStatus,
    inspectionStartedAt,
    inspectionExpiresAt,
    assets: updatedAssets,
    updatedAt: nowIso,
    auditLogs: [newAuditLog, ...(Array.isArray(order.auditLogs) ? order.auditLogs : [])]
  };
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// ---------------------------------------------------------------------------
// PUBLIC CACHED ROUTES: Livo Cities & Delivery Fees
// ---------------------------------------------------------------------------

router.get('/api/shipping/livo/cities', async (_req: Request, res: Response) => {
  try {
    const cities = await fetchLivoCitiesCached();
    return res.json({
      success: true,
      carrier: 'Livo Express',
      cities: cities.filter((c) => c.canOrder !== false),
      total: cities.length
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to load Livo cities' });
  }
});

router.get('/api/shipping/livo/fees', async (req: Request, res: Response) => {
  try {
    const fees = await fetchLivoFeesCached();
    const cityParam = String(req.query.city || '').trim();
    const matched = cityParam ? matchCityName(cityParam, fees) : undefined;

    return res.json({
      success: true,
      carrier: 'Livo Express',
      fees,
      matchedCity: matched?.city || null,
      matchedFee: typeof matched?.fee === 'number' ? matched.fee : null
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to load Livo fees' });
  }
});

// ---------------------------------------------------------------------------
// AUTHENTICATED SELLER / ADMIN LIVO OPERATIONS
// ---------------------------------------------------------------------------

router.get('/api/shipping/livo/products', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to fetch Livo products.' });
    }

    const apiKey = getLivoApiKey();
    if (!apiKey) {
      return res.json({
        success: true,
        configured: false,
        defaultProductId: getDefaultLivoProductId() || null,
        products: []
      });
    }

    const result = await livoRequest('/products?_limit=100');
    if (!result.ok) {
      return res.status(result.status >= 400 ? result.status : 502).json({
        success: false,
        configured: true,
        error: result.error || 'Failed to load Livo products',
        products: []
      });
    }

    const rawList = Array.isArray(result.data)
      ? result.data
      : Array.isArray(result.raw?.data)
      ? result.raw.data
      : [];

    const products = rawList.map((p: any) => ({
      _id: p._id,
      name: p.name || p.title || p._id,
      price: typeof p.price === 'number' ? p.price : undefined,
      refr: p.refr,
      stock: p.stock ?? p.quantity
    }));

    return res.json({
      success: true,
      configured: true,
      defaultProductId: getDefaultLivoProductId() || null,
      products
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to load Livo products' });
  }
});

router.get('/api/shipping/livo/config-status', authorizeAdmin, async (_req: Request, res: Response) => {
  try {
    const hasApiKey = Boolean(getLivoApiKey());
    const hasWebhookSecret = Boolean(getLivoWebhookSecret());
    const defaultProductId = getDefaultLivoProductId() || null;

    let apiReachable = false;
    let webhookConfig: any = null;
    let apiError: string | null = null;

    if (hasApiKey) {
      const [keysRes, whRes] = await Promise.all([
        livoRequest('/auth/keys'),
        livoRequest('/client_webhooks/me')
      ]);
      apiReachable = keysRes.ok;
      if (!keysRes.ok) {
        apiError = keysRes.error || 'Unable to verify Livo API key';
      }
      if (whRes.ok) {
        webhookConfig = whRes.data?.webhook ?? whRes.data ?? null;
      }
    }

    return res.json({
      success: true,
      hasApiKey,
      hasWebhookSecret,
      defaultProductId,
      apiReachable,
      apiError,
      webhook: webhookConfig
        ? {
            url: webhookConfig.url || null,
            active: Boolean(webhookConfig.active),
            events: webhookConfig.events || []
          }
        : null
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to inspect Livo config' });
  }
});

router.post('/api/shipping/livo/configure-webhook', authorizeAdmin, async (req: Request, res: Response) => {
  try {
    const { webhookUrl, secret, events } = req.body || {};
    const targetUrl = String(webhookUrl || '').trim();
    const bearerSecret = String(secret || getLivoWebhookSecret()).trim();

    if (!targetUrl.startsWith('https://')) {
      return res.status(400).json({ success: false, error: 'Webhook URL must use HTTPS (e.g. https://souqvab.vercel.app/api/webhooks/livo).' });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(targetUrl);
    } catch {
      return res.status(400).json({ success: false, error: 'Invalid webhook URL format.' });
    }
    const hostname = parsedUrl.hostname.toLowerCase();
    if (hostname === 'localhost' || hostname.startsWith('127.') || hostname.startsWith('10.') || hostname.startsWith('192.168.')) {
      return res.status(400).json({ success: false, error: 'Webhook URL must point to a public HTTPS endpoint.' });
    }

    if (bearerSecret.length < 24) {
      return res.status(400).json({ success: false, error: 'Webhook secret must be at least 24 characters.' });
    }

    const selectedEvents = Array.isArray(events) && events.length > 0
      ? events
      : ['orders', 'pickups', 'returns', 'messages'];

    const result = await livoRequest('/client_webhooks/me', {
      method: 'PUT',
      body: {
        url: targetUrl,
        secret: bearerSecret,
        events: selectedEvents,
        active: true
      }
    });

    if (!result.ok) {
      return res.status(result.status >= 400 ? result.status : 502).json({
        success: false,
        error: result.error || 'Failed to register webhook with Livo'
      });
    }

    return res.json({
      success: true,
      message: 'Livo webhook configured successfully.',
      webhook: {
        url: targetUrl,
        active: true,
        events: selectedEvents
      }
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to configure Livo webhook' });
  }
});

router.post('/api/shipping/livo/create-order', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to dispatch orders via Livo.' });
    }

    const {
      orderId,
      livoProductId,
      confirmDuplicate,
      comment
    } = req.body || {};

    if (!orderId) {
      return res.status(400).json({ success: false, error: 'Order ID is required.' });
    }

    const order = await findOrderByAnyRef({ orderId: String(orderId) });
    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }

    const sellerEmail = String(order.sellerEmail || '').toLowerCase().trim();
    if (!caller.isAdmin && caller.email !== sellerEmail) {
      return res.status(403).json({ success: false, error: 'Forbidden: Only the order seller or admin can dispatch via Livo.' });
    }

    if (order.livoOrderId) {
      return res.json({
        success: true,
        alreadyDispatched: true,
        order,
        livoOrderId: order.livoOrderId,
        message: `Order already dispatched via Livo (${order.livoOrderId}).`
      });
    }

    if (!getLivoApiKey()) {
      return res.status(503).json({
        success: false,
        error: 'Livo Express API key (LIVO_API_KEY) is not configured on the server.'
      });
    }

    // Look up matching listing to check if a livoProductId was pre-linked
    const projId = String(order.projectId || '');
    const projUuid = projId ? toSupabaseUUID(projId) : '';
    let matchedListing: any = projId
      ? serverProjectsStore.find((p) => p.id === projId || toSupabaseUUID(String(p.id)) === projUuid)
      : null;

    if (!matchedListing && projUuid && serverSupabase && (await checkSupabaseAvailability())) {
      try {
        const { data: sbListing } = await serverSupabase.from('listings').select('*').eq('id', projUuid).maybeSingle();
        if (sbListing) matchedListing = sbListing;
      } catch {}
    }

    const resolvedProductId = String(
      livoProductId ||
      order.livoProductId ||
      matchedListing?.livoProductId ||
      matchedListing?.data?.livoProductId ||
      getDefaultLivoProductId() ||
      ''
    ).trim();

    if (!resolvedProductId) {
      return res.status(400).json({
        success: false,
        requiresLivoProduct: true,
        error: 'Please select a registered Livo Stock Product before dispatching via Livo Express.'
      });
    }

    const rawPhone = order.shippingAddress?.phone || order.buyerPhone || '';
    const phoneCheck = normalizeMoroccanPhoneForLivo(rawPhone);
    if (!phoneCheck.valid) {
      return res.status(400).json({
        success: false,
        error: `Recipient phone "${rawPhone || 'missing'}" must be a valid Moroccan mobile number starting with 05, 06, or 07 for Livo courier delivery.`
      });
    }

    const rawCity = order.shippingAddress?.city || order.data?.city || 'Casablanca';
    const cities = await fetchLivoCitiesCached();
    const matchedCity = matchCityName(rawCity, cities.filter((c) => c.canOrder !== false));
    const livoCity = matchedCity ? matchedCity.name : normalizeCityToken(rawCity);

    const recipientName = String(order.shippingAddress?.fullName || order.buyerName || 'Client SOUQVAB').trim().slice(0, 80);
    const recipientAddress = String(order.shippingAddress?.address || order.shippingAddress?.streetAddress || `${rawCity}, Morocco`).trim();
    const qty = Math.max(1, Number(order.quantity || order.data?.quantity || 1));

    // If order is COD, Livo collects full askingPrice; if already prepaid (CMI/PayPal), COD cost is 0.
    const isCod = (order.paymentGateway || 'cod') === 'cod';
    const codAmount = isCod ? Math.max(0, Number(order.askingPrice || 0)) : 0;

    const payload: Record<string, any> = {
      cost: codAmount,
      openable: true,
      status: 'pending',
      client_order_id: String(order.id).slice(0, 100),
      comment: String(
        comment ||
        `SOUQVAB #${order.id} — ${order.projectTitle || 'Product'}${order.shippingAddress?.notes ? ` | ${order.shippingAddress.notes}` : ''}`
      ).slice(0, 500),
      target: {
        name: recipientName,
        phone: phoneCheck.phone,
        city: livoCity,
        address: recipientAddress
      },
      products: [
        {
          product_id: resolvedProductId,
          quantity: qty
        }
      ]
    };

    if (confirmDuplicate) {
      payload.confirm_text = 'duplicate_target';
    }

    const livoRes = await livoRequest('/orders', {
      method: 'POST',
      body: payload
    });

    if (!livoRes.ok) {
      return res.status(livoRes.status >= 400 ? livoRes.status : 502).json({
        success: false,
        error: livoRes.error || 'Livo rejected the order creation request.',
        code: livoRes.code,
        requiresDuplicateConfirmation: livoRes.type === 'prompt' || livoRes.code === 'duplicate_target'
      });
    }

    const createdLivoOrder = livoRes.data;
    const syncedOrder = applyLivoOrderSnapshot(
      { ...order, livoProductId: resolvedProductId },
      createdLivoOrder,
      'Dispatched via Livo API'
    );
    if (syncedOrder.deliveryStatus === 'Delivery Pending' || syncedOrder.deliveryStatus === 'Payment Confirmed') {
      syncedOrder.deliveryStatus = 'Delivered';
    }

    await persistUpdatedOrder(syncedOrder);

    AuditLogBot.log('LIVO_ORDER_CREATED', {
      orderId: syncedOrder.id,
      livoOrderId: syncedOrder.livoOrderId,
      city: livoCity,
      codAmount,
      actor: caller.email
    });

    return res.json({
      success: true,
      order: syncedOrder,
      livoOrder: createdLivoOrder,
      livoOrderId: syncedOrder.livoOrderId
    });
  } catch (err: any) {
    console.error('[Livo Create Order Error]', err);
    return res.status(500).json({ success: false, error: err?.message || 'Failed to dispatch order via Livo' });
  }
});

router.post('/api/shipping/livo/sync-order/:orderId', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to sync shipping status.' });
    }

    const rawOrderId = Array.isArray(req.params.orderId) ? req.params.orderId[0] : req.params.orderId;
    const order = await findOrderByAnyRef({ orderId: rawOrderId });
    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }

    const bEmail = String(order.buyerEmail || '').toLowerCase().trim();
    const sEmail = String(order.sellerEmail || '').toLowerCase().trim();
    if (!caller.isAdmin && caller.email !== bEmail && caller.email !== sEmail) {
      return res.status(403).json({ success: false, error: 'Forbidden: You do not participate in this order.' });
    }

    const livoId = String(order.livoOrderId || (String(order.trackingNumber || '').startsWith('or-') ? order.trackingNumber : '')).trim();
    if (!livoId) {
      return res.status(400).json({ success: false, error: 'This order has not been dispatched via Livo yet.' });
    }

    const livoRes = await livoRequest(`/orders/${encodeURIComponent(livoId)}`);
    if (!livoRes.ok || !livoRes.data) {
      return res.status(livoRes.status >= 400 ? livoRes.status : 502).json({
        success: false,
        error: livoRes.error || 'Failed to retrieve Livo order status.'
      });
    }

    const syncedOrder = applyLivoOrderSnapshot(order, livoRes.data, 'Manual Sync');
    await persistUpdatedOrder(syncedOrder);

    return res.json({
      success: true,
      order: syncedOrder,
      livoOrder: livoRes.data
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to sync Livo order status' });
  }
});

// ---------------------------------------------------------------------------
// SIGNED LIVO WEBHOOK RECEIVER
// ---------------------------------------------------------------------------

router.post(['/api/webhooks/livo', '/api/livo/webhook'], async (req: Request, res: Response) => {
  try {
    const webhookSecret = getLivoWebhookSecret();
    if (!webhookSecret) {
      return res.status(503).json({ success: false, error: 'Webhook secret not configured on server.' });
    }

    // 1. Verify Authorization: Bearer <LIVO_WEBHOOK_SECRET>
    const authHeader = String(req.headers.authorization || '').trim();
    const bearerPrefix = 'Bearer ';
    if (!authHeader.startsWith(bearerPrefix)) {
      return res.status(401).json({ success: false, error: 'Missing webhook Bearer authorization.' });
    }
    const providedToken = authHeader.slice(bearerPrefix.length).trim();
    if (!timingSafeStringEqual(providedToken, webhookSecret)) {
      return res.status(401).json({ success: false, error: 'Invalid webhook Bearer secret.' });
    }

    // 2. Verify X-Livo-Signature & X-Livo-Timestamp when provided by Livo
    const signatureHeader = String(req.headers['x-livo-signature'] || '').trim();
    const timestampHeader = String(req.headers['x-livo-timestamp'] || '').trim();
    const rawBody = typeof (req as any).rawBody === 'string'
      ? (req as any).rawBody
      : JSON.stringify(req.body || {});

    if (timestampHeader) {
      const tsSec = Number(timestampHeader);
      const nowSec = Math.floor(Date.now() / 1000);
      if (!Number.isFinite(tsSec) || Math.abs(nowSec - tsSec) > 300) {
        return res.status(401).json({ success: false, error: 'Stale webhook timestamp.' });
      }
    }

    if (signatureHeader) {
      const expectedHex = crypto
        .createHmac('sha256', webhookSecret)
        .update(`${timestampHeader}.${rawBody}`)
        .digest('hex');
      const expectedHeader = `sha256=${expectedHex}`;
      if (!timingSafeStringEqual(signatureHeader, expectedHeader)) {
        return res.status(401).json({ success: false, error: 'Invalid Livo HMAC signature.' });
      }
    }

    // 3. Deduplicate webhook deliveries idempotently
    const deliveryId = String(req.headers['x-livo-delivery'] || req.body?.id || '').trim();
    if (deliveryId && processedWebhookDeliveries.has(deliveryId)) {
      return res.status(200).json({ received: true, duplicate: true });
    }
    if (deliveryId) {
      if (processedWebhookDeliveries.size > 5000) {
        processedWebhookDeliveries.clear();
      }
      processedWebhookDeliveries.add(deliveryId);
    }

    const eventName = String(req.headers['x-livo-event'] || req.body?.event || '').trim();
    const payloadData = req.body?.data;

    if (eventName === 'ping') {
      return res.status(200).json({ received: true, pong: true });
    }

    if (
      payloadData &&
      (eventName === 'order.created' ||
        eventName === 'order.status_changed' ||
        eventName === 'order.return_status_changed' ||
        String(payloadData._id || '').startsWith('or-'))
    ) {
      const matchedOrder = await findOrderByAnyRef({
        clientOrderId: payloadData.client_order_id ? String(payloadData.client_order_id) : undefined,
        livoOrderId: payloadData._id ? String(payloadData._id) : undefined
      });

      if (matchedOrder) {
        const updatedOrder = applyLivoOrderSnapshot(matchedOrder, payloadData, eventName || 'webhook');
        await persistUpdatedOrder(updatedOrder);
        AuditLogBot.log('LIVO_WEBHOOK_APPLIED', {
          orderId: updatedOrder.id,
          livoOrderId: payloadData._id,
          event: eventName,
          livoStatus: payloadData.status
        });
      }
    }

    return res.status(200).json({ received: true, event: eventName || 'unknown' });
  } catch (err: any) {
    console.error('[Livo Webhook Error]', err);
    return res.status(500).json({ success: false, error: 'Webhook processing error.' });
  }
});

export default router;

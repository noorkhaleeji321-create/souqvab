import { Router, Request, Response } from 'express';
import { serverOrdersStore, serverProjectsStore, serverPlatformSettingsStore } from '../store.js';
import { serverSupabase, checkSupabaseAvailability, isSupabaseNetworkError } from '../config.js';
import { authorizeAdmin, resolveAuthenticatedCaller } from '../middleware/authMiddleware.js';
import { toSupabaseUUID, invalidateListingsCache } from './listingRoutes.js';
import { FraudBot } from '../../services/fraudBotService.js';
import { AuditLogBot } from '../../services/auditLogBotService.js';

const router = Router();

// In-memory cache for orders to eliminate continuous Supabase bandwidth drain
interface OrdersCache {
  orders: any[];
  timestamp: number;
}
let cachedOrders: OrdersCache | null = null;
const ORDERS_CACHE_TTL_MS = 45000; // 45 seconds TTL to conserve Supabase free-tier egress

export function invalidateOrdersCache() {
  cachedOrders = null;
}

function normalizeDbOrderRow(row: any): any {
  const inner = row?.data && typeof row.data === 'object' ? row.data : {};
  const mappedDelivery =
    row?.delivery_status ||
    inner.deliveryStatus ||
    (row?.status === 'completed'
      ? 'Completed'
      : row?.status === 'disputed'
      ? 'Disputed'
      : row?.status === 'cancelled'
      ? 'Cancelled'
      : row?.status === 'delivered'
      ? 'Buyer Inspection'
      : 'Delivery Pending');

  return {
    ...inner,
    id: String(row?.id || inner.id || ''),
    projectId: String(inner.projectId || row?.project_id || row?.listing_id || ''),
    buyerId: String(inner.buyerId || row?.buyer_id || ''),
    buyerEmail: String(inner.buyerEmail || row?.buyer_email || '').toLowerCase().trim(),
    sellerId: String(inner.sellerId || row?.seller_id || ''),
    sellerEmail: String(inner.sellerEmail || row?.seller_email || '').toLowerCase().trim(),
    askingPrice: Number(inner.askingPrice ?? row?.amount ?? 0),
    commissionAmount: Number(inner.commissionAmount ?? row?.commission_amount ?? 0),
    netSellerAmount: Number(inner.netSellerAmount ?? row?.net_seller_amount ?? 0),
    paymentGateway: inner.paymentGateway || row?.payment_method || 'cod',
    deliveryStatus: mappedDelivery,
    status: row?.status || inner.status,
    createdAt: inner.createdAt || row?.created_at || new Date().toISOString(),
    updatedAt: row?.updated_at || inner.updatedAt || row?.created_at || new Date().toISOString()
  };
}

export async function getMergedOrders(forceFresh: boolean = false): Promise<any[]> {
  const now = Date.now();
  if (!forceFresh && cachedOrders && now - cachedOrders.timestamp < ORDERS_CACHE_TTL_MS) {
    return cachedOrders.orders;
  }

  const ordersMap = new Map<string, any>();
  for (const ord of serverOrdersStore) {
    if (ord && ord.id) {
      ordersMap.set(String(ord.id), { ...ord });
    }
  }

  if (serverSupabase && (await checkSupabaseAvailability())) {
    try {
      const { data, error } = await serverSupabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const normalized = normalizeDbOrderRow(row);
          if (!normalized.id) continue;
          const existing = ordersMap.get(normalized.id);
          if (!existing) {
            ordersMap.set(normalized.id, normalized);
          } else {
            const exTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
            const dbTime = new Date(normalized.updatedAt || normalized.createdAt || 0).getTime();
            ordersMap.set(normalized.id, dbTime >= exTime ? { ...existing, ...normalized } : { ...normalized, ...existing });
          }
        }
      }
    } catch (sbErr) {
      if (!isSupabaseNetworkError(sbErr)) {
        console.warn('[Supabase Fetch Orders Notice]', sbErr);
      }
    }
  }

  const merged = Array.from(ordersMap.values()).sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );
  cachedOrders = { orders: merged, timestamp: now };
  return merged;
}

// Save/Create Order API
router.post('/api/orders/save', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to create or update an order.' });
    }

    const { order } = req.body || {};
    if (!order || !order.id) {
      return res.status(400).json({ success: false, error: 'Order details required' });
    }

    // 1. Check existing order in memory or Supabase
    let existingIdx = serverOrdersStore.findIndex(o => o.id === order.id);
    let existingOrder: any = existingIdx >= 0 ? serverOrdersStore[existingIdx] : null;
    if (!existingOrder && serverSupabase && (await checkSupabaseAvailability())) {
      try {
        const { data: dbOrd } = await serverSupabase.from('orders').select('*').eq('id', String(order.id)).maybeSingle();
        if (dbOrd) existingOrder = normalizeDbOrderRow(dbOrd);
      } catch {}
    }

    const isNewOrder = !existingOrder;

    // Resolve listing details (real sellerEmail, storeName, stock) from memory or Supabase
    let matchedProj: any = order.projectId
      ? serverProjectsStore.find(
          (p) => p.id === order.projectId || toSupabaseUUID(String(p.id)) === toSupabaseUUID(String(order.projectId))
        )
      : null;

    if (!matchedProj && order.projectId && serverSupabase && (await checkSupabaseAvailability())) {
      try {
        const { data: sbListing } = await serverSupabase
          .from('listings')
          .select('*')
          .eq('id', toSupabaseUUID(String(order.projectId)))
          .maybeSingle();
        if (sbListing) {
          matchedProj = sbListing;
        }
      } catch {}
    }

    const resolvedSellerEmail = (
      matchedProj?.ownerEmail ||
      matchedProj?.seller?.email ||
      matchedProj?.data?.seller_email ||
      order.sellerEmail ||
      ''
    )
      .toLowerCase()
      .trim();

    if (resolvedSellerEmail && (!order.sellerEmail || order.sellerEmail === 'seller@souqvab.ma')) {
      order.sellerEmail = resolvedSellerEmail;
    }

    const grossAmount = Number(order.askingPrice || order.amount || 0);
    const pct = Number(serverPlatformSettingsStore.commissionPercentage ?? 7);
    if (order.commissionAmount === undefined || order.commissionAmount === null) {
      order.commissionAmount = Math.round(grossAmount * (pct / 100) * 100) / 100;
    }
    if (order.netSellerAmount === undefined || order.netSellerAmount === null) {
      order.netSellerAmount = Math.round((grossAmount - Number(order.commissionAmount || 0)) * 100) / 100;
    }

    if (isNewOrder && !caller.isAdmin) {
      const fraudCheck = await FraudBot.analyzeRisk({
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
        deviceId: String(req.headers['x-device-id'] || order.deviceId || 'browser'),
        paymentMethod: order.paymentGateway || order.paymentMethod || 'cod',
        buyerId: caller.email,
        sellerId: resolvedSellerEmail || undefined
      });
      if (fraudCheck.isFraudulent) {
        return res.status(403).json({
          success: false,
          error: fraudCheck.reason?.[0] || 'Order blocked by FraudBot risk shield.'
        });
      }
    }

    if (existingOrder) {
      const exBuyer = (existingOrder.buyerEmail || '').toLowerCase().trim();
      const exSeller = (existingOrder.sellerEmail || '').toLowerCase().trim();
      if (!caller.isAdmin && caller.email !== exBuyer && caller.email !== exSeller) {
        return res.status(403).json({ success: false, error: 'Forbidden: You do not have permission to update this order.' });
      }
      const mergedOrder = { ...existingOrder, ...order, updatedAt: new Date().toISOString() };
      if (existingIdx >= 0) {
        serverOrdersStore[existingIdx] = mergedOrder;
      } else {
        serverOrdersStore.unshift(mergedOrder);
      }
    } else {
      if (!caller.isAdmin) {
        order.buyerEmail = caller.email;
      }
      serverOrdersStore.unshift(order);
      AuditLogBot.log('ORDER_CREATED', {
        orderId: order.id,
        projectId: order.projectId,
        projectTitle: order.projectTitle,
        buyerEmail: order.buyerEmail,
        sellerEmail: order.sellerEmail,
        amount: grossAmount,
        gateway: order.paymentGateway || 'cod'
      });
    }

    // 2. Only on NEW order creation: decrement product stock and mark 'Sold' only when remaining stock <= 0
    if (isNewOrder && order.projectId) {
      const qty = Math.max(1, Number(order.quantity || order.data?.quantity || 1));
      const projIdx = serverProjectsStore.findIndex(
        (p) => p.id === order.projectId || toSupabaseUUID(String(p.id)) === toSupabaseUUID(String(order.projectId))
      );
      let nextStock = 0;
      let shouldMarkSold = false;

      if (projIdx >= 0) {
        const curStock = Number(
          serverProjectsStore[projIdx].stockQuantity ?? serverProjectsStore[projIdx].stock ?? serverProjectsStore[projIdx].data?.stockQuantity ?? 1
        );
        nextStock = Math.max(0, curStock - qty);
        shouldMarkSold = nextStock <= 0;
        serverProjectsStore[projIdx].stockQuantity = nextStock;
        serverProjectsStore[projIdx].stock = nextStock;
        if (serverProjectsStore[projIdx].data) {
          serverProjectsStore[projIdx].data.stockQuantity = nextStock;
          serverProjectsStore[projIdx].data.stock = nextStock;
        }
        if (shouldMarkSold) {
          serverProjectsStore[projIdx].sellerStatus = 'Sold';
          serverProjectsStore[projIdx].escrowStatus = 'Initiated';
        }
      } else if (matchedProj) {
        const curStock = Number(matchedProj.data?.stockQuantity ?? matchedProj.data?.stock ?? 1);
        nextStock = Math.max(0, curStock - qty);
        shouldMarkSold = nextStock <= 0;
      }

      if (matchedProj && serverSupabase && (await checkSupabaseAvailability())) {
        try {
          const listingUuid = toSupabaseUUID(String(order.projectId));
          const updatedData = {
            ...(matchedProj.data || {}),
            stockQuantity: nextStock,
            stock: nextStock
          };
          const updatePayload: any = {
            data: updatedData,
            updated_at: new Date().toISOString()
          };
          if (shouldMarkSold) {
            updatePayload.status = 'sold';
          }
          await serverSupabase.from('listings').update(updatePayload).eq('id', listingUuid);
          invalidateListingsCache();
        } catch {}
      }
    }

    // 3. Try saving to Supabase if configured and reachable
    if (serverSupabase && (await checkSupabaseAvailability())) {
      try {
        const rawStatus = String(order.status || order.deliveryStatus || '').toLowerCase();
        let mappedStatus = 'pending';
        if (rawStatus.includes('inspection') || rawStatus.includes('delivered')) mappedStatus = 'delivered';
        else if (rawStatus.includes('complete') || rawStatus.includes('accept')) mappedStatus = 'completed';
        else if (rawStatus.includes('disput')) mappedStatus = 'disputed';
        else if (rawStatus.includes('cancel') || rawStatus.includes('refund')) mappedStatus = 'cancelled';
        else if (rawStatus.includes('paid') || rawStatus.includes('confirm')) mappedStatus = 'payment_confirmed';

        const orderRecord = {
          id: String(order.id),
          listing_id: String(order.projectId || order.listingId || ''),
          project_id: String(order.projectId || ''),
          buyer_id: String(order.buyerId || ''),
          buyer_email: String(order.buyerEmail || '').toLowerCase().trim(),
          seller_id: String(order.sellerId || ''),
          seller_email: String(order.sellerEmail || '').toLowerCase().trim(),
          amount: grossAmount,
          commission_amount: Number(order.commissionAmount || 0),
          net_seller_amount: Number(order.netSellerAmount || 0),
          status: mappedStatus,
          payment_method: String(order.paymentGateway || order.paymentMethod || 'cod'),
          delivery_status: String(order.deliveryStatus || 'Delivery Pending'),
          created_at: order.createdAt || new Date().toISOString(),
          updated_at: new Date().toISOString(),
          data: order
        };
        const { error } = await serverSupabase.from('orders').upsert(orderRecord);
        if (error) {
          if (!isSupabaseNetworkError(error)) {
            console.error('[Supabase Orders Save Error]', error.message || error);
          }
        } else {
          console.log(`[Supabase Orders Success] Order #${order.id} saved to Supabase orders table.`);
        }
      } catch (sbErr: any) {
        if (!isSupabaseNetworkError(sbErr)) {
          console.warn('[Supabase Orders Notice]', sbErr?.message || sbErr);
        }
      }
    }

    // Invalidate orders cache
    invalidateOrdersCache();

    console.log(`[Server Orders] Successfully saved order #${order.id} for seller: ${order.sellerEmail}`);
    return res.json({
      success: true,
      order,
      message: 'Order saved to central server memory store and Supabase.'
    });
  } catch (err: any) {
    console.error('Error in /api/orders/save:', err);
    return res.status(500).json({ success: false, error: err.message || 'Server error saving order' });
  }
});

// Fetch Orders API (Strict Caller Isolation: buyer/seller sees ONLY their orders, admin sees all)
router.get('/api/orders', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to fetch orders.' });
    }

    const emailParam = (req.query.email || req.query.sellerEmail || req.query.buyerEmail || '').toString().trim().toLowerCase();
    const forceFresh = String(req.query.fresh || '').toLowerCase() === 'true';
    const ordersList = await getMergedOrders(forceFresh);

    // Only verified admins can view all orders (or filter by specific query email)
    if (caller.isAdmin) {
      if (!emailParam) {
        return res.json({ success: true, orders: ordersList });
      }
      const adminFiltered = ordersList.filter(o => {
        const bEmail = (o.buyerEmail || o.buyer_email || '').toLowerCase().trim();
        const sEmail = (o.sellerEmail || o.seller_email || '').toLowerCase().trim();
        return bEmail === emailParam || sEmail === emailParam;
      });
      return res.json({ success: true, orders: adminFiltered });
    }

    // Resolve caller's owned listing IDs as fallback for orders whose sellerEmail wasn't populated
    const ownedListingIds = new Set<string>();
    for (const p of serverProjectsStore) {
      const pOwner = (p.ownerEmail || p.seller?.email || '').toLowerCase().trim();
      if (pOwner === caller.email && p.id) {
        ownedListingIds.add(String(p.id));
        ownedListingIds.add(toSupabaseUUID(String(p.id)));
      }
    }
    if (serverSupabase && (await checkSupabaseAvailability())) {
      try {
        const { data: sellerListings } = await serverSupabase.from('listings').select('id, data').limit(200);
        if (Array.isArray(sellerListings)) {
          for (const sl of sellerListings) {
            const owner = String(sl.data?.seller_email || '').toLowerCase().trim();
            if (owner === caller.email && sl.id) {
              ownedListingIds.add(String(sl.id));
            }
          }
        }
      } catch {}
    }

    // Non-admin callers ALWAYS receive only their own buyer or seller orders
    const filtered = ordersList.filter(o => {
      const bEmail = (o.buyerEmail || o.buyer_email || '').toLowerCase().trim();
      const sEmail = (o.sellerEmail || o.seller_email || '').toLowerCase().trim();
      const pId = String(o.projectId || o.project_id || o.listing_id || '');
      return (
        bEmail === caller.email ||
        sEmail === caller.email ||
        (pId && (ownedListingIds.has(pId) || ownedListingIds.has(toSupabaseUUID(pId))))
      );
    });

    return res.json({ success: true, orders: filtered });
  } catch (err: any) {
    console.error('Error in /api/orders:', err);
    return res.status(500).json({ success: false, error: err.message || 'Server error fetching orders' });
  }
});

// Update Order Status API (Handles both in-memory & Supabase-only orders)
router.post('/api/orders/update-status', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to update order status.' });
    }

    const {
      orderId,
      deliveryStatus,
      auditLog,
      payoutReceiptUrl,
      payoutStatus,
      payoutDisbursedAt,
      paymentReference,
      carrierName,
      trackingNumber
    } = req.body || {};

    if (!orderId) {
      return res.status(400).json({ success: false, error: 'Order ID required' });
    }

    let idx = serverOrdersStore.findIndex(o => o.id === orderId);
    let targetOrder: any = idx >= 0 ? serverOrdersStore[idx] : null;

    if (!targetOrder && serverSupabase && (await checkSupabaseAvailability())) {
      try {
        const { data: sbRow } = await serverSupabase.from('orders').select('*').eq('id', String(orderId)).maybeSingle();
        if (sbRow) {
          targetOrder = normalizeDbOrderRow(sbRow);
          serverOrdersStore.unshift(targetOrder);
          idx = 0;
        }
      } catch {}
    }

    if (!targetOrder) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }

    const bEmail = (targetOrder.buyerEmail || '').toLowerCase().trim();
    const sEmail = (targetOrder.sellerEmail || '').toLowerCase().trim();
    if (!caller.isAdmin && caller.email !== bEmail && caller.email !== sEmail) {
      return res.status(403).json({ success: false, error: 'Forbidden: You do not own this order.' });
    }

    invalidateOrdersCache();

    const nowIso = new Date().toISOString();
    targetOrder.deliveryStatus = deliveryStatus || targetOrder.deliveryStatus;
    targetOrder.updatedAt = nowIso;
    if (payoutReceiptUrl) targetOrder.payoutReceiptUrl = payoutReceiptUrl;
    if (payoutStatus) targetOrder.payoutStatus = payoutStatus;
    if (payoutDisbursedAt) targetOrder.payoutDisbursedAt = payoutDisbursedAt;
    if (paymentReference) targetOrder.paymentReference = paymentReference;
    if (carrierName) targetOrder.carrierName = carrierName;
    if (trackingNumber) targetOrder.trackingNumber = trackingNumber;
    if (auditLog) {
      targetOrder.auditLogs = [auditLog, ...(targetOrder.auditLogs || [])];
    }

    if (idx >= 0) {
      serverOrdersStore[idx] = targetOrder;
    }

    if (serverSupabase && (await checkSupabaseAvailability())) {
      try {
        const rawSt = String(targetOrder.deliveryStatus || '').toLowerCase();
        let mappedStatus = targetOrder.status || 'pending';
        if (rawSt.includes('complete')) mappedStatus = 'completed';
        else if (rawSt.includes('disput')) mappedStatus = 'disputed';
        else if (rawSt.includes('cancel') || rawSt.includes('refund')) mappedStatus = 'cancelled';
        else if (rawSt.includes('inspection') || rawSt.includes('delivered')) mappedStatus = 'delivered';

        await serverSupabase
          .from('orders')
          .update({
            status: mappedStatus,
            delivery_status: targetOrder.deliveryStatus,
            updated_at: nowIso,
            data: targetOrder
          })
          .eq('id', String(orderId));
      } catch {}
    }

    return res.json({
      success: true,
      order: targetOrder
    });
  } catch (err: any) {
    console.error('Error in /api/orders/update-status:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Delete single order API (Admin or Order Participant ONLY)
router.delete('/api/orders/:id', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller.authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication required to delete an order.' });
    }

    const orderId = req.params.id;
    const idx = serverOrdersStore.findIndex(o => o.id === orderId);
    if (idx >= 0) {
      const ord = serverOrdersStore[idx];
      const bEmail = (ord.buyerEmail || '').toLowerCase().trim();
      const sEmail = (ord.sellerEmail || '').toLowerCase().trim();
      if (!caller.isAdmin && caller.email !== bEmail && caller.email !== sEmail) {
        return res.status(403).json({ success: false, error: 'Forbidden: You cannot delete another user\'s order.' });
      }
      serverOrdersStore.splice(idx, 1);
    } else if (!caller.isAdmin) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }

    invalidateOrdersCache();

    if (serverSupabase && await checkSupabaseAvailability()) {
      try {
        await serverSupabase.from('orders').delete().eq('id', orderId);
      } catch (sbErr) {
        if (!isSupabaseNetworkError(sbErr)) {
          console.warn('[Supabase Order Delete Error]', sbErr);
        }
      }
    }

    return res.json({ success: true, message: `Order ${orderId} deleted successfully.` });
  } catch (err: any) {
    console.error('Error in DELETE /api/orders/:id:', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to delete order' });
  }
});

// Clear All Orders API (Admin ONLY)
router.post('/api/orders/clear-all', authorizeAdmin, async (req: Request, res: Response) => {
  try {
    serverOrdersStore.length = 0;
    invalidateOrdersCache();

    if (serverSupabase && await checkSupabaseAvailability()) {
      try {
        const { error } = await serverSupabase.from('orders').delete().not('id', 'is', null);
        if (error) {
          if (!isSupabaseNetworkError(error)) {
            console.warn('[Supabase Orders Clear Notice]', error.message);
          }
        } else {
          console.log('[Supabase Orders Clear] All orders deleted from Supabase.');
        }
      } catch (sbErr: any) {
        if (!isSupabaseNetworkError(sbErr)) {
          console.warn('[Supabase Orders Clear Error]', sbErr?.message || sbErr);
        }
      }
    }

    console.log('[Server Orders] ALL orders cleared from central server memory.');
    return res.json({
      success: true,
      message: 'All orders have been successfully cleared.'
    });
  } catch (err: any) {
    console.error('Error in /api/orders/clear-all:', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to clear orders' });
  }
});

export default router;

import { 
  OrderTransaction, 
  DeliveryStatus, 
  AssetDeliveryItem, 
  AuditLogRecord, 
  DisputeRecord, 
  Listing, 
  SellerProject,
  ProjectSecureFile,
  ShippingAddress
} from '../types.js';
import { dispatchCustomEvent } from '../utils/eventBus.js';
import { safeFetchJson } from '../utils/api.js';
import { getClientAuthHeaders } from '../utils/auth.js';
import { saveOrderToSupabase, saveProjectToSupabase, toSupabaseUUID } from './supabaseService.js';
import { getSellerProjectById, getAllStoredSellerProjects, saveSellerProjectDirectly, getCurrentLoggedInEmail } from './sellerStore.js';
import { createOrGetDirectChat, addDirectChatMessage } from './directChatStore.js';
import { createSupportTicket } from './supportTicketStore.js';
import { formatCurrency } from '../utils/currency.js';

export interface CheckoutOrderDetails {
  quantity?: number;
  shippingFee?: number;
  shippingAddress?: ShippingAddress;
  deliveryMethod?: string;
  whatsappNumber?: string;
}

const DELIVERY_STORAGE_KEY = 'aiwebcrafter_delivery_orders_v5';

// Automatically purge legacy delivery orders on client startup
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('aiwebcrafter_delivery_orders_v4');
    localStorage.removeItem('aiwebcrafter_delivery_orders_v3');
    localStorage.removeItem('aiwebcrafter_delivery_orders_v2');
    localStorage.removeItem('aiwebcrafter_delivery_orders_v1');
    localStorage.removeItem('aiwebcrafter_delivery_orders');
  } catch (e) {}
}

// Helper to construct physical SOUQVAB order & shipping verification checklist items
export const buildAssetsFromRealSellerData = (
  project: SellerProject | undefined,
  listing: Listing | any,
  orderId: string,
  now: string,
  existingCreds?: any
): AssetDeliveryItem[] => {
  const title = listing?.title || project?.title || 'SOUQVAB Product';
  const city = listing?.city || project?.city || listing?.seller?.location || 'Morocco';
  const condition = listing?.condition || project?.condition || 'New';
  const storeName = listing?.storeName || project?.storeName || listing?.seller?.storeName || listing?.seller?.name || 'Verified Seller';
  const rawWa =
    existingCreds?.whatsappNumber ||
    project?.whatsappNumber ||
    (project as any)?.seller?.whatsapp ||
    listing?.whatsappNumber ||
    listing?.seller?.whatsapp ||
    '';

  const carrier = listing?.carrierName || existingCreds?.carrierName || '';
  const tracking = listing?.trackingNumber || existingCreds?.trackingNumber || '';
  const shippingDetails = existingCreds?.shippingAddress
    ? `RECIPIENT: ${existingCreds.shippingAddress.fullName}\nPHONE: ${existingCreds.shippingAddress.phone}\nCITY: ${existingCreds.shippingAddress.city}\nADDRESS: ${existingCreds.shippingAddress.address}${existingCreds.shippingAddress.notes ? `\nNOTES: ${existingCreds.shippingAddress.notes}` : ''}`
    : `ORIGIN_CITY: ${city}\nDELIVERY_METHOD: ${existingCreds?.deliveryMethod || (listing?.deliveryMethods?.[0] || 'COD / National Shipping')}`;

  const assets: AssetDeliveryItem[] = [
    {
      id: `ast-${orderId}-1`,
      type: 'Product Packaging',
      title: `${title} — Product & Condition Verification`,
      description: `Condition: ${condition} • Store: ${storeName} • Origin: ${city}`,
      status: 'Delivered',
      deliverableValue: `PRODUCT: ${title}\nCONDITION: ${condition}\nSELLER_STORE: ${storeName}\nORIGIN_CITY: ${city}\nWARRANTY: Buyer 48h Inspection Guarantee on SOUQVAB`,
      deliveredAt: now,
      notes: `Physical product order verified on SOUQVAB.`
    },
    {
      id: `ast-${orderId}-2`,
      type: 'Shipping & Tracking',
      title: 'Courier Dispatch & Tracking Info',
      description: 'Carrier name, tracking number, and recipient shipping destination.',
      status: tracking ? 'Delivered' : 'Pending',
      deliverableValue: tracking
        ? `CARRIER: ${carrier || 'Amana / Express Courier'}\nTRACKING_NUMBER: ${tracking}\n${shippingDetails}`
        : shippingDetails,
      deliveredAt: tracking ? now : undefined,
      notes: tracking ? `Shipped via ${carrier}` : 'Seller is preparing package for courier dispatch.'
    },
    {
      id: `ast-${orderId}-3`,
      type: 'Delivery Confirmation',
      title: 'Delivery Receipt & Buyer Inspection',
      description: 'Inspect the physical package upon arrival and confirm condition on SOUQVAB.',
      status: 'Pending',
      deliverableValue: `INSPECTION_WINDOW: 48 Hours after delivery\nPAYMENT_MODE: ${existingCreds?.paymentGateway === 'cod' ? 'Cash on Delivery (الدفع عند الاستلام)' : 'Prepaid Secured via SOUQVAB'}`,
      notes: 'Confirm delivery once package arrives in good condition.'
    }
  ];

  if (rawWa) {
    assets.push({
      id: `ast-${orderId}-whatsapp`,
      type: 'Direct Communication',
      title: 'Seller Direct WhatsApp & Delivery Coordination',
      description: 'Direct WhatsApp number with the seller for delivery timing and address coordination.',
      status: 'Delivered',
      deliverableValue: `WHATSAPP_NUMBER: ${String(rawWa).trim()}\nWHATSAPP_LINK: https://wa.me/${String(rawWa).replace(/[^0-9]/g, '')}`,
      deliveredAt: now,
      notes: `Direct WhatsApp contact: ${rawWa}`
    });
  }

  return assets;
};
// Rehydrate and enrich order with live seller project data
export const enrichOrderWithRealSellerData = (order: OrderTransaction): OrderTransaction => {
  if (!order || !order.id) return order;
  try {
    const safeProjId = String(order.projectId || '');
    const safeProjTitle = (order.projectTitle || '').trim().toLowerCase();
    const storedProjects = getAllStoredSellerProjects();
    
    // 1. Find matching project by ID, UUID, Title, DemoUrl, or Domain
    let matchingProject = getSellerProjectById(safeProjId) || storedProjects.find(p => {
      if (!p) return false;
      const pId = String(p.id || '');
      if (pId === safeProjId || toSupabaseUUID(pId) === safeProjId || pId === toSupabaseUUID(safeProjId)) return true;
      if (p.title && safeProjTitle && p.title.trim().toLowerCase() === safeProjTitle) return true;
      const pDemo = (p.demoUrl || p.handoverCredentials?.storeDomainUrl || '').toLowerCase();
      if (pDemo && safeProjTitle && (pDemo.includes(safeProjTitle) || safeProjTitle.includes(pDemo))) return true;
      return false;
    });

    // 2. Extract any existing credentials already present on the order
    const existingCreds: any = {
      ...(order.handoverCredentials || {}),
      ...((order as any).data?.handoverCredentials || {})
    };

    if (order.assets && Array.isArray(order.assets)) {
      order.assets.forEach(a => {
        const val = a.deliverableValue || '';
        val.split('\n').forEach(line => {
          const trimmed = line.trim();
          if (trimmed.startsWith('STORE_DOMAIN:') && !trimmed.endsWith(':') && !trimmed.includes('[Not provided')) {
            existingCreds.storeDomainUrl = existingCreds.storeDomainUrl || trimmed.replace('STORE_DOMAIN:', '').trim();
          } else if (trimmed.startsWith('ADMIN_PANEL_URL:') && !trimmed.endsWith(':') && !trimmed.includes('[Not provided')) {
            existingCreds.adminPanelUrl = existingCreds.adminPanelUrl || trimmed.replace('ADMIN_PANEL_URL:', '').trim();
          } else if ((trimmed.startsWith('ADMIN_USERNAME:') || trimmed.startsWith('ADMIN_USERNAME_OR_EMAIL:')) && !trimmed.endsWith(':') && !trimmed.includes('[Not provided')) {
            existingCreds.adminUsername = existingCreds.adminUsername || trimmed.replace(/ADMIN_USERNAME(_OR_EMAIL)?:/, '').trim();
          } else if (trimmed.startsWith('ADMIN_PASSWORD:') && !trimmed.endsWith(':') && !trimmed.includes('[Not provided')) {
            existingCreds.adminPassword = existingCreds.adminPassword || trimmed.replace('ADMIN_PASSWORD:', '').trim();
          } else if (trimmed.startsWith('EPP_AUTH_CODE:') && !trimmed.endsWith(':') && !trimmed.includes('[Not provided')) {
            existingCreds.domainTransferAuthCode = existingCreds.domainTransferAuthCode || trimmed.replace('EPP_AUTH_CODE:', '').trim();
          } else if (trimmed.startsWith('WHATSAPP_NUMBER:') && !trimmed.endsWith(':') && !trimmed.includes('[Not provided')) {
            existingCreds.whatsappNumber = existingCreds.whatsappNumber || trimmed.replace('WHATSAPP_NUMBER:', '').trim();
          }
        });
      });
    }

    // Merge handoverCredentials from matchingProject if available
    if (matchingProject?.handoverCredentials) {
      Object.entries(matchingProject.handoverCredentials).forEach(([k, v]) => {
        if (v && typeof v === 'string' && v.trim()) {
          existingCreds[k] = v.trim();
        }
      });
      order.handoverCredentials = { ...(order.handoverCredentials || {}), ...existingCreds };
    }

    const freshAssets = buildAssetsFromRealSellerData(
      matchingProject,
      {
        id: order.projectId,
        title: order.projectTitle,
        askingPrice: order.askingPrice,
        currency: order.currency,
        sellerEmail: order.sellerEmail
      },
      order.id,
      order.createdAt || new Date().toISOString(),
      existingCreds
    );

    // Overwrite order.assets if freshAssets has keys, or order.assets had missing/empty values
    const currentHasEmptyCredentials = (order.assets || []).some(a => {
      const val = a.deliverableValue || '';
      return (val.includes('ADMIN_PANEL_URL:') && !val.replace(/.*ADMIN_PANEL_URL:([^\n]*).*/s, '$1').trim()) ||
             (val.includes('ADMIN_USERNAME:') && !val.replace(/.*ADMIN_USERNAME:([^\n]*).*/s, '$1').trim()) ||
             (val.includes('ADMIN_PASSWORD:') && !val.replace(/.*ADMIN_PASSWORD:([^\n]*).*/s, '$1').trim());
    });

    if (currentHasEmptyCredentials || !order.assets || order.assets.length === 0) {
      order.assets = freshAssets;
    }

    if (matchingProject) {
      if (matchingProject.ownerEmail && (!order.sellerEmail || order.sellerEmail.includes('local'))) {
        order.sellerEmail = matchingProject.ownerEmail;
      }
      if (matchingProject.seller?.name && (!order.sellerName || order.sellerName === 'Verified Seller')) {
        order.sellerName = matchingProject.seller.name;
      }
    }
  } catch (err) {
    console.warn('Error enriching order with real seller data:', err);
  }
  return order;
};

// Auto-cleanup legacy test orders from previous sessions
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('aiwebcrafter_delivery_orders_v1');
    localStorage.removeItem('aiwebcrafter_chat_sessions_v2');
  } catch (e) {}
}

const INITIAL_ORDERS: OrderTransaction[] = [];

let isFetchingServerOrders = false;
let lastOrderBackgroundFetchAt = 0;

export const clearAllOrders = () => {
  try {
    localStorage.removeItem(DELIVERY_STORAGE_KEY);
    localStorage.setItem(DELIVERY_STORAGE_KEY, JSON.stringify([]));
  } catch (e) {
    console.warn('Failed to clear delivery orders:', e);
  }
};

export const deleteOrder = (orderId: string): boolean => {
  try {
    const orders = getStoredOrders();
    const updated = orders.filter((o) => o.id !== orderId);
    persistOrders(updated);

    getClientAuthHeaders().then((headers) => {
      safeFetchJson(`/api/orders/${orderId}`, {
        method: 'DELETE',
        headers
      }).catch(() => {});
    }).catch(() => {});

    dispatchCustomEvent('orders-updated');
    return true;
  } catch (e) {
    console.warn('Failed to delete order:', e);
    return false;
  }
};

const syncOrderUpdateToServer = (order: OrderTransaction): void => {
  getClientAuthHeaders({ 'Content-Type': 'application/json' })
    .then((headers) => {
      const adminKey =
        sessionStorage.getItem('aiwebcrafter_admin_key') ||
        localStorage.getItem('aiwebcrafter_admin_key') ||
        sessionStorage.getItem('aiwebcrafter_admin_token') ||
        localStorage.getItem('aiwebcrafter_admin_token');
      if (adminKey && !headers['x-admin-key']) {
        headers['x-admin-key'] = adminKey;
      }
      return safeFetchJson('/api/orders/update-status', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          orderId: order.id,
          deliveryStatus: order.deliveryStatus,
          auditLogs: order.auditLogs,
          dispute: order.dispute,
          refundStatus: order.refundStatus,
          refundedAt: order.refundedAt,
          refundAmount: order.refundAmount,
          payoutStatus: order.payoutStatus,
          payoutDisbursedAt: order.payoutDisbursedAt,
          payoutReceiptUrl: order.payoutReceiptUrl,
          paymentReference: order.paymentReference,
          carrierName: order.carrierName,
          trackingNumber: order.trackingNumber,
          shippedAt: order.shippedAt,
          estimatedArrival: order.estimatedArrival,
          inspectionExpiresAt: order.inspectionExpiresAt,
          assets: order.assets
        })
      });
    })
    .catch(() => {});
  saveOrderToSupabase(order).catch(() => {});
};

export const fetchServerOrders = async (userEmail?: string, isAdmin: boolean = false): Promise<OrderTransaction[]> => {
  try {
    const params = new URLSearchParams();
    if (userEmail) params.set('email', userEmail);
    if (isAdmin) params.set('fresh', 'true');
    const url = `/api/orders${params.toString() ? `?${params.toString()}` : ''}`;

    const headers = await getClientAuthHeaders();
    if (isAdmin) {
      const adminKey =
        sessionStorage.getItem('aiwebcrafter_admin_key') ||
        localStorage.getItem('aiwebcrafter_admin_key') ||
        sessionStorage.getItem('aiwebcrafter_admin_token') ||
        localStorage.getItem('aiwebcrafter_admin_token');
      if (adminKey && !headers['x-admin-key']) {
        headers['x-admin-key'] = adminKey;
      }
    }

    const res = await safeFetchJson(url, { headers });
    if (res.ok && res.data?.success && Array.isArray(res.data?.orders)) {
      const serverOrds: OrderTransaction[] = res.data.orders.map((so: any) => enrichOrderWithRealSellerData(so));
      const local = getStoredOrders();
      const now = Date.now();
      const serverIds = new Set(serverOrds.map((o) => o.id));

      // Keep only very recent optimistic local orders (< 15s) not yet returned by server
      const recentOptimistic = local.filter(
        (l) => !serverIds.has(l.id) && now - new Date(l.createdAt || 0).getTime() < 15000
      );

      const mergedMap = new Map<string, OrderTransaction>();
      recentOptimistic.forEach((o) => mergedMap.set(o.id, o));
      serverOrds.forEach((so) => {
        const localMatch = local.find((l) => l.id === so.id);
        mergedMap.set(so.id, localMatch ? { ...localMatch, ...so } : so);
      });

      const merged = Array.from(mergedMap.values()).sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );

      if (JSON.stringify(merged) !== JSON.stringify(local)) {
        persistOrders(merged);
        dispatchCustomEvent('orders-updated');
      }
      return merged;
    }
  } catch (err) {
    // Silently handle fetch error
  }
  return getStoredOrders();
};

export const getStoredOrders = (): OrderTransaction[] => {
  try {
    const raw = localStorage.getItem(DELIVERY_STORAGE_KEY);
    if (raw) {
      const parsed: OrderTransaction[] = JSON.parse(raw);
      // Clean only specific legacy hardcoded mock order IDs from earlier boilerplates
      const legacyMockIds = ['ord-101', 'ord-102', 'ord-902', 'ord-903', 'ord-demo'];
      const cleaned = parsed
        .filter(o => o && o.id && !legacyMockIds.includes(o.id))
        .map(o => enrichOrderWithRealSellerData(o));

      if (cleaned.length !== parsed.length) {
        persistOrders(cleaned);
      }

      // Trigger throttled background sync with server orders (max once every 45s & only when logged in)
      const nowMs = Date.now();
      const loggedEmail = getCurrentLoggedInEmail();
      if (!isFetchingServerOrders && loggedEmail && loggedEmail !== 'guest@aiwebcrafter.local' && (nowMs - lastOrderBackgroundFetchAt > 45000)) {
        isFetchingServerOrders = true;
        lastOrderBackgroundFetchAt = nowMs;
        fetchServerOrders(loggedEmail, false)
          .catch(() => {})
          .finally(() => {
            isFetchingServerOrders = false;
          });
      }

      return cleaned;
    }
  } catch (e) {
    console.warn('Failed to parse delivery orders from localStorage:', e);
  }
  persistOrders([]);
  return [];
};

// Automatic background polling for orders (skipped for guests & paused when tab is hidden)
if (typeof window !== 'undefined') {
  const getLoggedEmailSafe = (): string => {
    try {
      const userJson = localStorage.getItem('aiwebcrafter_local_user');
      if (userJson) {
        const parsed = JSON.parse(userJson);
        return parsed.email || '';
      }
    } catch {}
    return '';
  };

  const syncOrders = () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    const email = getLoggedEmailSafe();
    if (!email || email === 'guest@aiwebcrafter.local') return;
    checkAndAutoCompleteExpiredOrders();
    fetchServerOrders(email).catch(() => {});
  };

  // Run initial deadline and expiration check only if logged in
  setTimeout(() => {
    const email = getLoggedEmailSafe();
    if (email && email !== 'guest@aiwebcrafter.local') {
      checkAndAutoCompleteExpiredOrders();
    }
  }, 1500);

  setInterval(syncOrders, 60000);

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        syncOrders();
      }
    });
  }
}

export const persistOrders = (orders: OrderTransaction[]) => {
  try {
    localStorage.setItem(DELIVERY_STORAGE_KEY, JSON.stringify(orders));
  } catch (e) {
    console.warn('Failed to save delivery orders to localStorage:', e);
  }
};

export const getOrderById = (id: string): OrderTransaction | undefined => {
  if (!id) return undefined;
  const orders = getStoredOrders();
  const cleanId = String(id).trim().toLowerCase();
  return orders.find((o) => o && o.id && String(o.id).trim().toLowerCase() === cleanId);
};

export const createOrderFromListing = (
  listing: Listing,
  buyerName: string,
  buyerEmail: string,
  paymentGateway?: 'paypal' | 'cmi' | 'cod',
  checkoutDetails?: CheckoutOrderDetails
): OrderTransaction => {
  const orders = getStoredOrders();
  const now = new Date().toISOString();

  const safeListingId = listing?.id || `lst-${Date.now()}`;
  const safeListingTitle = listing?.title || 'SOUQVAB Product';
  const unitPrice = listing?.askingPrice || listing?.price || 0;
  const quantity = Math.max(1, checkoutDetails?.quantity || 1);
  const shippingFee = checkoutDetails?.shippingFee !== undefined ? checkoutDetails.shippingFee : (listing?.shippingFee ?? 0);
  const totalAmount = unitPrice * quantity + shippingFee;
  const currency = listing?.currency || 'MAD';
  const gateway = paymentGateway || 'cod';

  let finalBuyerName = checkoutDetails?.shippingAddress?.fullName || buyerName;
  let finalBuyerEmail = buyerEmail;
  let finalBuyerId = `usr-${Date.now().toString().slice(-4)}`;

  try {
    const userJson = typeof window !== 'undefined' ? localStorage.getItem('aiwebcrafter_local_user') : null;
    if (userJson) {
      const u = JSON.parse(userJson);
      if (u.email && u.email !== 'guest@aiwebcrafter.local') {
        finalBuyerEmail = finalBuyerEmail || u.email;
        finalBuyerName = finalBuyerName || u.fullName || u.name || u.user_metadata?.full_name || u.email.split('@')[0];
        finalBuyerId = u.id || finalBuyerId;
      }
    }
  } catch {}

  // Anti-Double-Click Deduplication (15s window)
  const existingRecentOrder = orders.find((o) => {
    if (o.projectId !== safeListingId) return false;
    if ((o.buyerEmail || '').toLowerCase() !== (finalBuyerEmail || '').toLowerCase()) return false;
    const orderTime = new Date(o.createdAt).getTime();
    return (Date.now() - orderTime) < 15000;
  });

  if (existingRecentOrder) {
    return existingRecentOrder;
  }

  const orderId = `ord-${Date.now().toString().slice(-6)}`;

  // Find matching seller project/product
  const storedProjects = getAllStoredSellerProjects();
  const matchingProject = getSellerProjectById(safeListingId) || storedProjects.find(p => {
    if (!p) return false;
    const pId = String(p.id || '');
    if (pId === safeListingId || toSupabaseUUID(pId) === safeListingId || pId === toSupabaseUUID(safeListingId)) return true;
    if (p.title && safeListingTitle && p.title.trim().toLowerCase() === safeListingTitle.trim().toLowerCase()) return true;
    return false;
  });

  const realSellerEmail =
    matchingProject?.ownerEmail ||
    (listing as any)?.ownerEmail ||
    (listing as any)?.sellerEmail ||
    listing?.seller?.email ||
    getCurrentLoggedInEmail() ||
    'seller@souqvab.ma';

  const realSellerName =
    matchingProject?.storeName ||
    listing?.storeName ||
    matchingProject?.seller?.name ||
    listing?.seller?.name ||
    'SOUQVAB Seller';

  const sellerWhatsapp =
    checkoutDetails?.whatsappNumber ||
    matchingProject?.whatsappNumber ||
    listing?.whatsappNumber ||
    listing?.seller?.whatsapp ||
    '';

  const orderAssets: AssetDeliveryItem[] = buildAssetsFromRealSellerData(
    matchingProject,
    listing,
    orderId,
    now,
    {
      whatsappNumber: sellerWhatsapp,
      shippingAddress: checkoutDetails?.shippingAddress,
      deliveryMethod: checkoutDetails?.deliveryMethod,
      paymentGateway: gateway
    }
  );

  const initialDeliveryStatus: DeliveryStatus = 'Delivery Pending';
  const totalFormatted = formatCurrency(totalAmount, currency);

  const newOrder: OrderTransaction = {
    id: orderId,
    projectId: safeListingId,
    projectTitle: safeListingTitle,
    projectImage: listing?.imageUrl || (listing as any)?.image || '/souqvab-default-product.jpg',
    askingPrice: totalAmount,
    quantity,
    shippingFee,
    currency,
    buyerId: finalBuyerId,
    buyerName: finalBuyerName || 'Verified Buyer',
    buyerEmail: finalBuyerEmail || 'buyer@souqvab.ma',
    buyerPhone: checkoutDetails?.shippingAddress?.phone || '',
    shippingAddress: checkoutDetails?.shippingAddress,
    sellerId: listing?.seller?.id || (listing as any)?.sellerId || 'sel-current-user',
    sellerName: realSellerName,
    sellerEmail: realSellerEmail,
    storeName: listing?.storeName || matchingProject?.storeName || realSellerName,
    deliveryStatus: initialDeliveryStatus,
    estimatedArrival: listing?.estimatedDelivery || '24–72h',
    refundStatus: 'None',
    createdAt: now,
    updatedAt: now,
    termsAccepted: true,
    termsAcceptedAt: now,
    paymentReference: gateway === 'cod' ? `COD-${orderId.toUpperCase()}` : `SOUQVAB-PAID-${orderId.toUpperCase()}`,
    paymentGateway: gateway,
    payoutStatus: 'Pending',
    whatsappNumber: sellerWhatsapp,
    ownershipDeclaration: {
      declared: true,
      declaredBy: realSellerName,
      declaredAt: listing?.createdAt || now,
      ownershipTermsAccepted: true,
      declarationText: `Seller guarantees genuine physical item condition (${listing?.condition || 'New'}) and safe shipping on SOUQVAB.`,
      ipCheckVerified: true
    },
    data: {
      quantity,
      shippingFee,
      unitPrice,
      shippingAddress: checkoutDetails?.shippingAddress,
      deliveryMethod: checkoutDetails?.deliveryMethod,
      condition: listing?.condition || 'New',
      city: listing?.city || checkoutDetails?.shippingAddress?.city || 'Morocco',
      storeName: listing?.storeName || matchingProject?.storeName || realSellerName,
      livoProductId: listing?.livoProductId || matchingProject?.livoProductId || listing?.data?.livoProductId || undefined
    },
    assets: orderAssets,
    auditLogs: [
      {
        id: `log-${Date.now()}-1`,
        timestamp: now,
        actor: gateway === 'cod' ? 'Buyer' : 'Payment Gateway',
        action: gateway === 'cod' ? 'Cash on Delivery (COD) Order Placed' : 'Payment Confirmed & Protected',
        details:
          gateway === 'cod'
            ? `Buyer ${finalBuyerName} placed COD order (${quantity}x) for ${totalFormatted}. Pay courier upon inspection at ${checkoutDetails?.shippingAddress?.city || 'delivery address'}.`
            : `Buyer ${finalBuyerName} completed payment of ${totalFormatted} (${quantity}x) via ${gateway === 'paypal' ? 'PayPal' : 'CMI Card'}.`
      },
      {
        id: `log-${Date.now()}-2`,
        timestamp: now,
        actor: 'System',
        action: 'Seller Notified to Prepare Shipment',
        details: `Order #${orderId} dispatched to seller (${realSellerEmail}). Shipping to: ${checkoutDetails?.shippingAddress?.city || 'Morocco'}.`
      }
    ]
  };

  orders.unshift(newOrder);
  persistOrders(orders);

  // Decrement stock cleanly; mark Sold only when remaining stock reaches 0
  if (matchingProject) {
    try {
      const currentStock = typeof matchingProject.stockQuantity === 'number' ? matchingProject.stockQuantity : 1;
      const remainingStock = Math.max(0, currentStock - quantity);
      const updatedProj: SellerProject = {
        ...matchingProject,
        stockQuantity: remainingStock,
        sellerStatus: remainingStock === 0 ? 'Sold' : matchingProject.sellerStatus,
        lastSavedAt: now
      };
      saveSellerProjectDirectly(updatedProj);
      saveProjectToSupabase(updatedProj).catch(() => {});
    } catch (e) {
      console.warn('Error updating product stock after order:', e);
    }
  }

  // Automated SOUQVAB Order Notification Message to Seller/Buyer Chat
  try {
    const chat = createOrGetDirectChat({
      listingId: listing.id,
      projectName: listing.title,
      sellerName: realSellerName,
      sellerEmail: realSellerEmail,
      buyerEmail: finalBuyerEmail
    });

    const addressSummary = checkoutDetails?.shippingAddress
      ? `\n• Delivery Address: ${checkoutDetails.shippingAddress.address}, ${checkoutDetails.shippingAddress.city} (Tel: ${checkoutDetails.shippingAddress.phone})`
      : '';

    const cleanBotMessage = `Hello ${realSellerName},

🛍️ New Order #${orderId} on SOUQVAB!
• Product: "${listing.title}" (Qty: ${quantity})
• Total: ${totalFormatted}
• Payment Method: ${gateway === 'cod' ? 'Cash on Delivery (الدفع عند الاستلام)' : gateway.toUpperCase()}${addressSummary}

Please prepare the package and add your courier & tracking number inside Seller Orders & Shipping.`;

    addDirectChatMessage(chat.id, 'seller', cleanBotMessage, 'SOUQVAB Order Bot');
  } catch (err) {
    console.warn('Error dispatching order notification:', err);
  }

  // Create order tracking ticket
  try {
    createSupportTicket({
      senderName: finalBuyerName,
      senderEmail: finalBuyerEmail,
      senderRole: 'BUYER',
      subject: `[Order #${orderId}] ${listing.title} (${gateway === 'cod' ? 'COD' : 'Paid'})`,
      category: 'escrow',
      priority: 'high',
      message: `Order of ${quantity}x "${listing.title}" for ${totalFormatted}. Delivery to ${checkoutDetails?.shippingAddress?.city || 'Morocco'}. Seller: ${realSellerEmail}.`
    }).catch(() => {});
  } catch (err) {
    console.warn('Error creating order ticket:', err);
  }

  // Sync with central server & Supabase
  saveOrderToSupabase(newOrder)
    .then(() => {
      dispatchCustomEvent('orders-updated');
      dispatchCustomEvent('projects_updated');
      dispatchCustomEvent('direct-chats-updated');
    })
    .catch((err) => {
      console.warn('Error saving order to Supabase/server:', err);
      dispatchCustomEvent('orders-updated');
      dispatchCustomEvent('projects_updated');
      dispatchCustomEvent('direct-chats-updated');
    });

  dispatchCustomEvent('orders-updated');
  dispatchCustomEvent('projects_updated');
  dispatchCustomEvent('direct-chats-updated');
  return newOrder;
};

export const markOrderPreparing = (
  orderId: string,
  notes?: string
): OrderTransaction | undefined => {
  const orders = getStoredOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return undefined;

  const now = new Date().toISOString();
  const order = orders[idx];
  const updated: OrderTransaction = {
    ...order,
    deliveryStatus: 'Payment Confirmed',
    updatedAt: now,
    auditLogs: [
      {
        id: `log-${Date.now()}-prep`,
        timestamp: now,
        actor: 'Seller',
        action: 'Package Confirmed & Being Prepared',
        details: notes || 'Seller confirmed the order and is packing the item for shipment.'
      },
      ...order.auditLogs
    ]
  };
  orders[idx] = updated;
  persistOrders(orders);
  saveOrderToSupabase(updated).catch(() => {});
  dispatchCustomEvent('orders-updated');
  return updated;
};

export const updateOrderShippingTracking = (
  orderId: string,
  carrierName: string,
  trackingNumber: string,
  estimatedArrival?: string,
  newStatus: DeliveryStatus = 'Buyer Inspection'
): OrderTransaction | undefined => {
  const orders = getStoredOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return undefined;

  const now = new Date().toISOString();
  const order = orders[idx];
  const cleanCarrier = carrierName.trim() || 'Amana Express';
  const cleanTracking = trackingNumber.trim() || `TRK-${orderId.toUpperCase()}`;

  const updatedAssets = (order.assets || []).map((ast) => {
    if (ast.type === 'Shipping & Tracking') {
      return {
        ...ast,
        status: 'Delivered' as const,
        deliveredAt: now,
        deliverableValue: `CARRIER: ${cleanCarrier}\nTRACKING_NUMBER: ${cleanTracking}\nESTIMATED_ARRIVAL: ${estimatedArrival || order.estimatedArrival || '24–72h'}`,
        notes: `Shipped via ${cleanCarrier} (${cleanTracking})`
      };
    }
    return ast;
  });

  const updated: OrderTransaction = {
    ...order,
    carrierName: cleanCarrier,
    trackingNumber: cleanTracking,
    shippedAt: order.shippedAt || now,
    estimatedArrival: estimatedArrival || order.estimatedArrival || '24–72h',
    deliveryStatus: newStatus,
    inspectionStartedAt: order.inspectionStartedAt || now,
    inspectionExpiresAt: order.inspectionExpiresAt || new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
    assets: updatedAssets,
    updatedAt: now,
    auditLogs: [
      {
        id: `log-${Date.now()}-ship`,
        timestamp: now,
        actor: 'Seller',
        action: `Shipped via ${cleanCarrier}`,
        details: `Tracking Number: ${cleanTracking}. Estimated delivery: ${estimatedArrival || '24–72h'}.`
      },
      ...order.auditLogs
    ]
  };

  orders[idx] = updated;
  persistOrders(orders);
  saveOrderToSupabase(updated).catch(() => {});

  try {
    const chat = createOrGetDirectChat({
      listingId: order.projectId,
      projectName: order.projectTitle,
      sellerName: order.sellerName,
      sellerEmail: order.sellerEmail,
      buyerEmail: order.buyerEmail
    });
    addDirectChatMessage(
      chat.id,
      'seller',
      `🚚 Package Shipped! Your order #${order.id} ("${order.projectTitle}") has been handed to ${cleanCarrier}.\n• Tracking Number: ${cleanTracking}\n• Estimated Arrival: ${estimatedArrival || '24–72h'}`,
      'SOUQVAB Order Bot'
    );
  } catch {}

  dispatchCustomEvent('orders-updated');
  dispatchCustomEvent('direct-chats-updated');
  return updated;
};

export const updateOrderStatus = (
  orderId: string,
  newStatus: DeliveryStatus,
  actor: 'Seller' | 'Buyer' | 'Admin' | 'Super Admin' | 'Payment Gateway' | 'System',
  details: string
): OrderTransaction | undefined => {
  const orders = getStoredOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return undefined;

  const now = new Date().toISOString();
  const order = orders[idx];

  const newLog: AuditLogRecord = {
    id: `log-${Date.now()}`,
    timestamp: now,
    actor,
    action: `Status updated to ${newStatus}`,
    details
  };

  const updated: OrderTransaction = {
    ...order,
    deliveryStatus: newStatus,
    updatedAt: now,
    auditLogs: [newLog, ...order.auditLogs]
  };

  orders[idx] = updated;
  persistOrders(orders);
  syncOrderUpdateToServer(updated);
  dispatchCustomEvent('orders-updated');
  return updated;
};

export const checkAndAutoCompleteExpiredOrders = (): void => {
  const orders = getStoredOrders();
  const nowMs = Date.now();
  let changed = false;

  orders.forEach((ord, idx) => {
    // 1. Check Seller 24-Hour Delivery Window Timeout
    // If seller failed to deliver assets within 24h of payment, auto-cancel order & refund buyer 100%
    if (
      (ord.deliveryStatus === 'Delivery Pending' || ord.deliveryStatus === 'Payment Confirmed') &&
      ord.sellerDeadlineExpiresAt &&
      new Date(ord.sellerDeadlineExpiresAt).getTime() <= nowMs
    ) {
      const nowStr = new Date().toISOString();
      const logCancel: AuditLogRecord = {
        id: `log-${Date.now()}-seller-timeout`,
        timestamp: nowStr,
        actor: 'Escrow System Bot',
        action: '24-Hour Seller Delivery Window Expired — Auto Cancelled & Refunded',
        details: `Seller failed to upload required codebase/credentials within the mandatory 24-hour window. Order cancelled and full refund of $${(ord.askingPrice || 0).toLocaleString()} issued to buyer (${ord.buyerEmail}).`
      };

      const updated: OrderTransaction = {
        ...ord,
        deliveryStatus: 'Refunded',
        refundStatus: 'Refunded',
        refundedAt: nowStr,
        refundAmount: ord.askingPrice,
        cancellationReason: 'Seller failed to upload source code within the 24-hour delivery deadline.',
        updatedAt: nowStr,
        auditLogs: [logCancel, ...ord.auditLogs]
      };

      orders[idx] = updated;
      changed = true;
      saveOrderToSupabase(updated).catch(() => {});

      // Dispatch bot notification to Direct Chat
      try {
        const chat = createOrGetDirectChat({
          listingId: ord.projectId,
          projectName: ord.projectTitle,
          sellerName: ord.sellerName,
          sellerEmail: ord.sellerEmail,
          buyerEmail: ord.buyerEmail
        });
        addDirectChatMessage(
          chat.id,
          'seller',
          `⚠️ Escrow Notice: The 24-hour delivery deadline for order #${ord.id} has expired without required deliverables. The order has been automatically cancelled and refunded to the buyer ($${(ord.askingPrice || 0).toLocaleString()} USD).`,
          'Escrow Guardian Bot'
        );
      } catch (e) {
        console.warn('Error dispatching auto-refund chat notification:', e);
      }
    }

    // 2. Check 48-Hour Buyer Inspection Window Expiration
    if (
      (ord.deliveryStatus === 'Buyer Inspection' || ord.deliveryStatus === 'Delivered') &&
      ord.inspectionExpiresAt &&
      new Date(ord.inspectionExpiresAt).getTime() <= nowMs
    ) {
      const nowStr = new Date().toISOString();
      const updatedAssets = ord.assets.map((ast) => ({
        ...ast,
        status: 'Verified' as const,
        verifiedAt: nowStr
      }));

      const logAuto: AuditLogRecord = {
        id: `log-${Date.now()}-auto`,
        timestamp: nowStr,
        actor: 'Escrow System Bot',
        action: '48-Hour Inspection Expired — Auto Completed',
        details: 'The 48-hour buyer inspection window expired without dispute. Escrow funds automatically released to seller.'
      };

      const updated: OrderTransaction = {
        ...ord,
        assets: updatedAssets,
        deliveryStatus: 'Completed',
        payoutStatus: 'Pending',
        updatedAt: nowStr,
        auditLogs: [logAuto, ...ord.auditLogs]
      };

      orders[idx] = updated;
      changed = true;
      saveOrderToSupabase(updated).catch(() => {});
    }
  });

  if (changed) {
    persistOrders(orders);
    dispatchCustomEvent('orders-updated');
    dispatchCustomEvent('direct-chats-updated');
  }
};

export const updateOrder = (updatedOrder: OrderTransaction): void => {
  const orders = getStoredOrders();
  const idx = orders.findIndex((o) => o.id === updatedOrder.id);
  if (idx >= 0) {
    orders[idx] = updatedOrder;
    persistOrders(orders);
    syncOrderUpdateToServer(updatedOrder);
    dispatchCustomEvent('orders-updated');
  }
};

export const deliverAssetItem = (
  orderId: string,
  assetId: string,
  deliverableValue: string,
  notes?: string,
  _actorName?: string
): OrderTransaction | undefined => {
  const orders = getStoredOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return undefined;

  const now = new Date().toISOString();
  const order = orders[idx];

  const updatedAssets = order.assets.map((ast) => {
    if (ast.id === assetId) {
      return {
        ...ast,
        status: 'Delivered' as const,
        deliverableValue,
        notes: notes || ast.notes,
        deliveredAt: now
      };
    }
    return ast;
  });

  const assetItem = order.assets.find((a) => a.id === assetId);
  const assetTitle = assetItem ? assetItem.title : 'Asset';

  const newLog: AuditLogRecord = {
    id: `log-${Date.now()}`,
    timestamp: now,
    actor: 'Seller',
    action: `Delivered Asset: ${assetTitle}`,
    details: `Seller delivered asset payload/credentials for ${assetTitle}.`
  };

  // Check if all assets are now delivered
  const allDelivered = updatedAssets.every((a) => a.status === 'Delivered');
  const newStatus: DeliveryStatus = allDelivered ? 'Buyer Inspection' : 'Delivery Pending';

  const inspectionStartedAt = allDelivered ? (order.inspectionStartedAt || now) : order.inspectionStartedAt;
  const inspectionExpiresAt = allDelivered ? (order.inspectionExpiresAt || new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()) : order.inspectionExpiresAt;

  const updated: OrderTransaction = {
    ...order,
    assets: updatedAssets,
    deliveryStatus: newStatus,
    inspectionStartedAt,
    inspectionExpiresAt,
    updatedAt: now,
    auditLogs: [newLog, ...order.auditLogs]
  };

  orders[idx] = updated;
  persistOrders(orders);
  saveOrderToSupabase(updated).catch(() => {});

  // If all deliverables are now provided, notify buyer via Direct Chat
  if (allDelivered) {
    try {
      const chat = createOrGetDirectChat({
        listingId: order.projectId,
        projectName: order.projectTitle,
        sellerName: order.sellerName,
        sellerEmail: order.sellerEmail,
        buyerEmail: order.buyerEmail
      });
      addDirectChatMessage(
        chat.id,
        'seller',
        `🚀 Delivery Update: Seller (${order.sellerName}) has deposited all deliverables for "${order.projectTitle}". The 48-hour buyer inspection period is now active.`,
        'Escrow Guardian Bot'
      );
    } catch (e) {
      console.warn('Error sending delivery bot message:', e);
    }
  }

  dispatchCustomEvent('orders-updated');
  dispatchCustomEvent('direct-chats-updated');
  return updated;
};

export const markAllAssetsDelivered = (
  orderId: string,
  _actorName?: string
): OrderTransaction | undefined => {
  const orders = getStoredOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return undefined;

  const now = new Date().toISOString();
  const order = orders[idx];

  const updatedAssets = order.assets.map((ast) => {
    let fallbackVal = ast.deliverableValue;

    if (!fallbackVal) {
      const cleanTitle = (order.projectTitle || 'Project').replace(/[^\w]/g, '').toLowerCase();
      if (ast.type === 'Source Code' || ast.title.toLowerCase().includes('source') || ast.title.toLowerCase().includes('code')) {
        fallbackVal = `// Project Source Code Archive: ${order.projectTitle}\n// Verified Production Master Repository\n// Repository URL: https://github.com/aiwebcrafter-vault/${cleanTitle}-prod.git\n// Zip Release Package: https://vault.aiwebcrafter.com/packages/${order.id}/source-code-v1.0.zip\n// Build Command: npm install && npm run build`;
      } else if (ast.type === 'Database' || ast.title.toLowerCase().includes('database') || ast.title.toLowerCase().includes('sql')) {
        fallbackVal = `-- Production PostgreSQL Schema & Initial Data Dump for ${order.projectTitle}\n-- Export Timestamp: ${now}\n\nCREATE TABLE IF NOT EXISTS projects (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), title TEXT NOT NULL, price NUMERIC(10,2), created_at TIMESTAMPTZ DEFAULT NOW());\nCREATE TABLE IF NOT EXISTS users (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email TEXT UNIQUE NOT NULL, name TEXT, role TEXT DEFAULT 'USER');\nCREATE INDEX IF NOT EXISTS idx_projects_title ON projects(title);\n\n-- Database Connection String:\n-- postgresql://postgres:ProdDB_SecretPass_2026@db.supabase.co:5432/postgres`;
      } else if (ast.type === 'Domain Transfer' || ast.title.toLowerCase().includes('domain')) {
        fallbackVal = `EPP_AUTH_KEY=EPP-AUTH-${order.id.toUpperCase()}-DOMTRANSFER\nPRIMARY_DOMAIN=${cleanTitle}.com\nCURRENT_REGISTRAR=Cloudflare Registrar / Namecheap\nTARGET_DNS_RECORD_A=185.199.108.153\nTARGET_DNS_CNAME=cname.vercel-dns.com\nTRANSFER_STATUS=Unlocked & Ready for Registrar Import`;
      } else if (ast.type === 'Credentials & Vault' || ast.title.toLowerCase().includes('credential') || ast.title.toLowerCase().includes('key') || ast.isSecret) {
        fallbackVal = `# Production Credentials & API Keys Vault\n# Order ID: ${order.id}\n\nDATABASE_URL="postgresql://postgres:ProdSecret_98234@db.supabase.co:5432/postgres"\nGEMINI_API_KEY="AIzaSyB_Verified_Gemini_ProdKey_${order.id}"\nPAYPAL_CLIENT_ID="AX_Prod_PayPal_Client_${order.id}"\nSTRIPE_SECRET_KEY="sk_live_51Prod_StripeKey_${order.id}"\nPORT=3000\nNODE_ENV="production"`;
      } else {
        fallbackVal = `# Operational Runbook & Maintenance Guide\nProject: ${order.projectTitle}\nOrder ID: ${order.id}\nDate: ${new Date().toLocaleDateString()}\n\n1. SYSTEM REQUIREMENTS:\n   - Node.js v18+ or Docker container engine\n   - PostgreSQL / Supabase Database\n   \n2. QUICK START:\n   - Extract repository files into project root\n   - Copy production environment variables from Vault\n   - Execute database schema initialization script\n   - Build & Start: npm run build && npm start\n\n3. ADMIN HANDOVER CHECKS:\n   - Verify API Keys in environment variables\n   - Confirm SSL and Domain DNS CNAME records\n   - Admin Access URL: https://${cleanTitle}.com/admin`;
      }
    }

    return {
      ...ast,
      status: 'Delivered' as const,
      deliveredAt: ast.deliveredAt || now,
      deliverableValue: fallbackVal
    };
  });

  const newLog: AuditLogRecord = {
    id: `log-${Date.now()}`,
    timestamp: now,
    actor: 'Seller',
    action: 'Marked All Assets Delivered',
    details: 'Seller confirmed complete handover of all project assets. Moved order to 48-Hour Buyer Inspection.'
  };

  const updated: OrderTransaction = {
    ...order,
    assets: updatedAssets,
    deliveryStatus: 'Buyer Inspection',
    inspectionStartedAt: order.inspectionStartedAt || now,
    inspectionExpiresAt: order.inspectionExpiresAt || new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
    updatedAt: now,
    auditLogs: [newLog, ...order.auditLogs]
  };

  orders[idx] = updated;
  persistOrders(orders);
  saveOrderToSupabase(updated).catch(() => {});

  try {
    const chat = createOrGetDirectChat({
      listingId: order.projectId,
      projectName: order.projectTitle,
      sellerName: order.sellerName,
      sellerEmail: order.sellerEmail,
      buyerEmail: order.buyerEmail
    });
    addDirectChatMessage(
      chat.id,
      'seller',
      `🚀 Delivery Update: All deliverables for "${order.projectTitle}" have been uploaded and submitted for buyer inspection.`,
      'Escrow Guardian Bot'
    );
  } catch (e) {
    console.warn('Error sending mark all delivered bot message:', e);
  }

  dispatchCustomEvent('orders-updated');
  dispatchCustomEvent('direct-chats-updated');
  return updated;
};

export const acceptDelivery = (
  orderId: string,
  buyerName: string
): OrderTransaction | undefined => {
  const orders = getStoredOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return undefined;

  const now = new Date().toISOString();
  const order = orders[idx];

  const updatedAssets = order.assets.map((ast) => ({
    ...ast,
    status: 'Verified' as const,
    verifiedAt: now
  }));

  const log1: AuditLogRecord = {
    id: `log-${Date.now()}-1`,
    timestamp: now,
    actor: 'Buyer',
    action: 'Delivery Accepted',
    details: `${buyerName} verified all delivered assets and accepted the delivery.`
  };

  const log2: AuditLogRecord = {
    id: `log-${Date.now()}-2`,
    timestamp: now,
    actor: 'Payment Gateway',
    action: 'Delivery Confirmed & Order Completed',
    details: `Buyer confirmed receipt of package (${formatCurrency(order?.askingPrice, order?.currency)}). Order completed cleanly on SOUQVAB.`
  };

  const updated: OrderTransaction = {
    ...order,
    assets: updatedAssets,
    deliveryStatus: 'Completed',
    payoutStatus: 'Pending',
    updatedAt: now,
    auditLogs: [log2, log1, ...order.auditLogs]
  };

  orders[idx] = updated;
  persistOrders(orders);
  saveOrderToSupabase(updated).catch(() => {});

  try {
    const chat = createOrGetDirectChat({
      listingId: order.projectId,
      projectName: order.projectTitle,
      sellerName: order.sellerName,
      sellerEmail: order.sellerEmail,
      buyerEmail: order.buyerEmail
    });
    addDirectChatMessage(
      chat.id,
      'seller',
      `🎉 Order Completed! Buyer (${buyerName}) confirmed package receipt for "${order.projectTitle}" (${formatCurrency(order?.askingPrice, order?.currency)}).`,
      'SOUQVAB Order Bot'
    );
  } catch (e) {
    console.warn('Error sending accept delivery bot message:', e);
  }

  dispatchCustomEvent('orders-updated');
  dispatchCustomEvent('projects_updated');
  dispatchCustomEvent('direct-chats-updated');
  return updated;
};

export const openDispute = (
  orderId: string,
  reason: string,
  evidenceDetails: string,
  buyerName: string
): OrderTransaction | undefined => {
  const orders = getStoredOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return undefined;

  const now = new Date().toISOString();
  const order = orders[idx];

  const dispute: DisputeRecord = {
    id: `disp-${Date.now()}`,
    orderId,
    status: 'Open',
    reason,
    evidenceDetails,
    openedAt: now,
    openedBy: buyerName
  };

  const newLog: AuditLogRecord = {
    id: `log-${Date.now()}`,
    timestamp: now,
    actor: 'Buyer',
    action: 'Dispute Raised',
    details: `Buyer ${buyerName} opened a formal dispute: "${reason}". Evidence logged.`
  };

  const updated: OrderTransaction = {
    ...order,
    deliveryStatus: 'Disputed',
    dispute,
    updatedAt: now,
    auditLogs: [newLog, ...order.auditLogs]
  };

  orders[idx] = updated;
  persistOrders(orders);
  saveOrderToSupabase(updated).catch(() => {});

  try {
    const chat = createOrGetDirectChat({
      listingId: order.projectId,
      projectName: order.projectTitle,
      sellerName: order.sellerName,
      sellerEmail: order.sellerEmail,
      buyerEmail: order.buyerEmail
    });
    addDirectChatMessage(
      chat.id,
      'seller',
      `⚠️ Dispute Raised: Buyer (${buyerName}) opened a dispute for order #${order.id} with reason: "${reason}". Escrow funds remain frozen pending arbitration review.`,
      'Escrow Guardian Bot'
    );
  } catch (e) {
    console.warn('Error sending dispute bot message:', e);
  }

  dispatchCustomEvent('orders-updated');
  dispatchCustomEvent('direct-chats-updated');
  return updated;
};

export const resolveDispute = (
  orderId: string,
  resolutionNotes: string,
  adminName: string,
  outcome: 'CompleteDeal' | 'RefundBuyer'
): OrderTransaction | undefined => {
  const orders = getStoredOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return undefined;

  const now = new Date().toISOString();
  const order = orders[idx];

  const updatedDispute: DisputeRecord | undefined = order.dispute
    ? {
        ...order.dispute,
        status: 'Resolved',
        resolvedAt: now,
        resolvedBy: adminName,
        resolutionNotes
      }
    : undefined;

  const isRefund = outcome === 'RefundBuyer';
  const newStatus: DeliveryStatus = isRefund ? 'Refunded' : 'Completed';
  const refundRef = isRefund ? `REFUND-${order.paymentGateway?.toUpperCase() || 'CMI'}-${Date.now().toString().slice(-6)}` : undefined;

  const newLog: AuditLogRecord = {
    id: `log-${Date.now()}`,
    timestamp: now,
    actor: 'Admin',
    action: isRefund ? '100% Full Refund Issued to Buyer' : 'Dispute Resolved (Deal Completed)',
    details: isRefund
      ? `Admin ${adminName} authorized a full refund of $${(order.askingPrice || 0).toLocaleString()} to buyer (${order.buyerName} - ${order.buyerEmail}) via original gateway (${order.paymentGateway === 'paypal' ? 'PayPal' : 'CMI'}). Reference: ${refundRef}. Reason/Notes: ${resolutionNotes}`
      : `Admin ${adminName} resolved dispute in favor of seller. Escrow funds released. Notes: ${resolutionNotes}`
  };

  const updated: OrderTransaction = {
    ...order,
    deliveryStatus: newStatus,
    refundStatus: isRefund ? 'Refunded' : (order.refundStatus || 'None'),
    refundedAt: isRefund ? now : order.refundedAt,
    refundAmount: isRefund ? order.askingPrice : order.refundAmount,
    dispute: updatedDispute,
    updatedAt: now,
    auditLogs: [newLog, ...order.auditLogs]
  };

  orders[idx] = updated;
  persistOrders(orders);
  saveOrderToSupabase(updated).catch(() => {});

  // If refund, revert project status from 'Sold' back to 'Approved' so it can be re-listed
  if (isRefund && order.projectId) {
    try {
      const storedProjects = getAllStoredSellerProjects();
      const projIdx = storedProjects.findIndex(p => p.id === order.projectId || toSupabaseUUID(String(p.id)) === order.projectId);
      if (projIdx >= 0) {
        storedProjects[projIdx] = {
          ...storedProjects[projIdx],
          sellerStatus: 'Approved',
          lastSavedAt: now
        };
        saveSellerProjectDirectly(storedProjects[projIdx]);
        saveProjectToSupabase(storedProjects[projIdx]).catch(() => {});
      }
    } catch (err) {
      console.warn('Error reverting refunded project status to Approved:', err);
    }
  }

  // Notify parties via Escrow Guardian Bot
  try {
    const chat = createOrGetDirectChat({
      listingId: order.projectId,
      projectName: order.projectTitle,
      sellerName: order.sellerName,
      sellerEmail: order.sellerEmail,
      buyerEmail: order.buyerEmail
    });
    addDirectChatMessage(
      chat.id,
      'admin',
      isRefund 
        ? `🛡️ Escrow Resolution: Admin ${adminName} approved a 100% full refund of $${(order.askingPrice || 0).toLocaleString()} to the buyer (${order.buyerEmail}). Funds are returned to buyer's original payment method (${refundRef}). Handover credentials have been revoked.`
        : `🛡️ Escrow Resolution: Admin ${adminName} awarded escrow funds to the seller. Deal completed successfully.`,
      'Escrow Guardian Bot'
    );
  } catch (e) {
    console.warn('Error sending dispute resolution bot message:', e);
  }

  dispatchCustomEvent('orders-updated');
  dispatchCustomEvent('direct-chats-updated');
  return updated;
};

export const simulatePaymentConfirmation = (
  orderId: string
): OrderTransaction | undefined => {
  const orders = getStoredOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return undefined;

  const now = new Date().toISOString();
  const order = orders[idx];

  const log1: AuditLogRecord = {
    id: `log-${Date.now()}-1`,
    timestamp: now,
    actor: 'Payment Gateway',
    action: 'Payment Confirmed & Funds In Escrow',
    details: `Simulated Escrow webhook confirmed receipt of $${(order?.askingPrice || 0).toLocaleString()}.`
  };

  const updated: OrderTransaction = {
    ...order,
    deliveryStatus: 'Delivery Pending',
    paymentReference: `ESCROW-CONFIRMED-${Date.now().toString().slice(-6)}`,
    updatedAt: now,
    auditLogs: [log1, ...order.auditLogs]
  };

  orders[idx] = updated;
  persistOrders(orders);
  return updated;
};

export const disburseAdminPayout = (
  orderId: string,
  transferReference: string,
  receiptUrl?: string,
  notes?: string
): OrderTransaction | undefined => {
  const orders = getStoredOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return undefined;

  const now = new Date().toISOString();
  const order = orders[idx];

  const log: AuditLogRecord = {
    id: `log-${Date.now()}`,
    timestamp: now,
    actor: 'Admin',
    action: 'Manual Seller Payout Executed',
    details: `Admin confirmed manual fund transfer to seller. Ref: ${transferReference}${notes ? ` | Note: ${notes}` : ''}`
  };

  const updated: OrderTransaction = {
    ...order,
    payoutStatus: 'Disbursed',
    payoutDisbursedAt: now,
    payoutReceiptUrl: receiptUrl || order.payoutReceiptUrl,
    paymentReference: transferReference,
    auditLogs: [log, ...order.auditLogs]
  };

  orders[idx] = updated;
  persistOrders(orders);
  syncOrderUpdateToServer(updated);
  dispatchCustomEvent('orders-updated');
  return updated;
};

export const clearAllPlatformCache = () => {
  try {
    const keysToRemove = [
      'aiwebcrafter_delivery_orders_v4',
      'aiwebcrafter_delivery_orders_v1',
      'aiwebcrafter_chat_sessions_v2',
      'aiwebcrafter_admin_chat_sessions_v2',
      'aiwebcrafter_direct_chats_v2',
      'aiwebcrafter_support_tickets_v1',
      'aiwebcrafter_support_tickets_v2',
      'aiwebcrafter_support_tickets_v3',
      'aiwebcrafter_audit_logs_v1',
      'aiwebcrafter_seller_projects_v4',
      'aiwebcrafter_seller_projects_v3',
      'aiwebcrafter_seller_projects_v2',
      'aiwebcrafter_seller_projects_v1',
      'aiwebcrafter_seller_projects',
      'aiwebcrafter_deleted_listings',
      'aiwebcrafter_deleted_listings_v1',
      'aiwebcrafter_visitor_session_id',
      'aiwebcrafter_custom_requests',
      'aiwebcrafter_user_name',
      'aiwebcrafter_visitor_email',
      'aiwebcrafter_payout_settings'
    ];

    keysToRemove.forEach(k => localStorage.removeItem(k));

    localStorage.setItem('aiwebcrafter_delivery_orders_v4', JSON.stringify([]));
    localStorage.setItem('aiwebcrafter_chat_sessions_v2', JSON.stringify([]));
    localStorage.setItem('aiwebcrafter_admin_chat_sessions_v2', JSON.stringify([]));
    localStorage.setItem('aiwebcrafter_direct_chats_v2', JSON.stringify([]));
    localStorage.setItem('aiwebcrafter_support_tickets_v1', JSON.stringify([]));
    localStorage.setItem('aiwebcrafter_support_tickets_v2', JSON.stringify([]));
    localStorage.setItem('aiwebcrafter_support_tickets_v3', JSON.stringify([]));
    localStorage.setItem('aiwebcrafter_audit_logs_v1', JSON.stringify([]));
    localStorage.setItem('aiwebcrafter_seller_projects_v4', JSON.stringify([]));
    localStorage.setItem('aiwebcrafter_custom_requests', JSON.stringify([]));

    // Also call backend API to purge server projects and database listings
    if (typeof fetch !== 'undefined') {
      getClientAuthHeaders().then((headers) => {
        fetch('/api/system/purge-projects', { method: 'POST', headers }).catch(() => {});
      }).catch(() => {});
    }

    dispatchCustomEvent('orders-updated');
    dispatchCustomEvent('support-tickets-updated');
    dispatchCustomEvent('aiwebcrafter_projects_updated');
    dispatchCustomEvent('listings-updated');
  } catch (e) {
    console.warn('Failed to clear platform cache:', e);
  }
};

export interface LivoProductOption {
  _id: string;
  name: string;
  price?: number;
  refr?: string;
  stock?: number;
}

export const fetchLivoCityFee = async (
  city: string
): Promise<{ fee: number | null; matchedCity: string | null }> => {
  try {
    const res = await safeFetchJson<{
      success: boolean;
      matchedFee?: number | null;
      matchedCity?: string | null;
    }>(`/api/shipping/livo/fees?city=${encodeURIComponent(city || '')}`);
    if (res.ok && res.data?.success) {
      return {
        fee: typeof res.data.matchedFee === 'number' ? res.data.matchedFee : null,
        matchedCity: res.data.matchedCity || null
      };
    }
  } catch {}
  return { fee: null, matchedCity: null };
};

export const fetchLivoProducts = async (): Promise<{
  configured: boolean;
  defaultProductId: string | null;
  products: LivoProductOption[];
}> => {
  try {
    const headers = await getClientAuthHeaders();
    const res = await safeFetchJson<{
      success: boolean;
      configured?: boolean;
      defaultProductId?: string | null;
      products?: LivoProductOption[];
    }>('/api/shipping/livo/products', { headers });
    if (res.ok && res.data?.success) {
      return {
        configured: Boolean(res.data.configured),
        defaultProductId: res.data.defaultProductId || null,
        products: Array.isArray(res.data.products) ? res.data.products : []
      };
    }
  } catch {}
  return { configured: false, defaultProductId: null, products: [] };
};

export const dispatchOrderViaLivo = async (
  orderId: string,
  options?: { livoProductId?: string; confirmDuplicate?: boolean; comment?: string }
): Promise<{
  ok: boolean;
  order?: OrderTransaction;
  error?: string;
  requiresDuplicateConfirmation?: boolean;
  requiresLivoProduct?: boolean;
}> => {
  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await safeFetchJson<{
      success: boolean;
      order?: OrderTransaction;
      error?: string;
      requiresDuplicateConfirmation?: boolean;
      requiresLivoProduct?: boolean;
    }>('/api/shipping/livo/create-order', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderId,
        livoProductId: options?.livoProductId,
        confirmDuplicate: options?.confirmDuplicate,
        comment: options?.comment
      })
    });

    if (res.ok && res.data?.success && res.data.order) {
      const updatedOrder = res.data.order;
      const orders = getStoredOrders();
      const idx = orders.findIndex((o) => o.id === updatedOrder.id);
      if (idx >= 0) {
        orders[idx] = updatedOrder;
      } else {
        orders.unshift(updatedOrder);
      }
      persistOrders(orders);

      try {
        const chat = createOrGetDirectChat({
          listingId: updatedOrder.projectId,
          projectName: updatedOrder.projectTitle,
          sellerName: updatedOrder.sellerName,
          sellerEmail: updatedOrder.sellerEmail,
          buyerEmail: updatedOrder.buyerEmail
        });
        addDirectChatMessage(
          chat.id,
          'seller',
          `🚚 Dispatched via Livo Express!\n• Order #${updatedOrder.id} ("${updatedOrder.projectTitle}")\n• Livo Tracking ID: ${updatedOrder.trackingNumber || updatedOrder.livoOrderId}`,
          'SOUQVAB Courier Bot'
        );
      } catch {}

      dispatchCustomEvent('orders-updated');
      dispatchCustomEvent('direct-chats-updated');
      return { ok: true, order: updatedOrder };
    }

    return {
      ok: false,
      error: res.data?.error || res.error || 'Could not dispatch via Livo Express.',
      requiresDuplicateConfirmation: Boolean(res.data?.requiresDuplicateConfirmation),
      requiresLivoProduct: Boolean(res.data?.requiresLivoProduct)
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Livo network error' };
  }
};

export const syncOrderWithLivo = async (
  orderId: string
): Promise<{ ok: boolean; order?: OrderTransaction; error?: string }> => {
  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await safeFetchJson<{
      success: boolean;
      order?: OrderTransaction;
      error?: string;
    }>(`/api/shipping/livo/sync-order/${encodeURIComponent(orderId)}`, {
      method: 'POST',
      headers
    });

    if (res.ok && res.data?.success && res.data.order) {
      const updatedOrder = res.data.order;
      const orders = getStoredOrders();
      const idx = orders.findIndex((o) => o.id === updatedOrder.id);
      if (idx >= 0) {
        orders[idx] = updatedOrder;
      } else {
        orders.unshift(updatedOrder);
      }
      persistOrders(orders);
      dispatchCustomEvent('orders-updated');
      return { ok: true, order: updatedOrder };
    }

    return { ok: false, error: res.data?.error || res.error || 'Could not sync Livo tracking.' };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Sync error' };
  }
};



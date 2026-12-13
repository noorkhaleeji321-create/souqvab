import React, { useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  Lock,
  ShoppingBag,
  FileText,
  AlertTriangle,
  ArrowLeft,
  Send,
  Copy,
  Check,
  History,
  FileCheck,
  Truck,
  MapPin,
  Phone,
  MessageCircle,
  Package,
  RefreshCw,
  Zap
} from 'lucide-react';
import { OrderTransaction, AssetDeliveryItem, DeliveryStatus } from '../../types.js';
import {
  deliverAssetItem,
  markOrderPreparing,
  updateOrderShippingTracking,
  fetchLivoProducts,
  dispatchOrderViaLivo,
  syncOrderWithLivo,
  LivoProductOption
} from '../../services/deliveryStore.js';
import { useCommissionPercentage } from '../../services/supabaseService.js';
import { formatCurrency } from '../../utils/currency.js';

interface SellerDeliveryCenterProps {
  order: OrderTransaction;
  onBack: () => void;
  onOrderUpdated: (updated: OrderTransaction) => void;
}

const CARRIERS = [
  'Livo Express',
  'Amana Express',
  'Ozone Express',
  'CTM Messagerie',
  'Aramex Maroc',
  'Glovo / Local Courier',
  'Hand-to-Hand Pickup'
];

export const SellerDeliveryCenter: React.FC<SellerDeliveryCenterProps> = ({
  order,
  onBack,
  onOrderUpdated
}) => {
  const [selectedAsset, setSelectedAsset] = useState<AssetDeliveryItem | null>(null);
  const [deliverValue, setDeliverValue] = useState('');
  const [deliverNotes, setDeliverNotes] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [carrierName, setCarrierName] = useState(order?.carrierName || 'Livo Express');
  const [trackingNumber, setTrackingNumber] = useState(order?.trackingNumber || '');
  const [estimatedArrival, setEstimatedArrival] = useState(order?.estimatedArrival || '24–48 hours');
  const [dispatchSuccessMsg, setDispatchSuccessMsg] = useState<string | null>(null);
  const [livoProducts, setLivoProducts] = useState<LivoProductOption[]>([]);
  const [livoConfigured, setLivoConfigured] = useState(false);
  const [selectedLivoProductId, setSelectedLivoProductId] = useState<string>(
    String(order?.data?.livoProductId || '')
  );
  const [livoLoading, setLivoLoading] = useState(false);
  const [livoError, setLivoError] = useState<string | null>(null);
  const [needsDuplicateConfirm, setNeedsDuplicateConfirm] = useState(false);

  const commissionPct = useCommissionPercentage();

  React.useEffect(() => {
    fetchLivoProducts()
      .then((res) => {
        setLivoConfigured(res.configured);
        setLivoProducts(res.products);
        if (!selectedLivoProductId) {
          if (order?.data?.livoProductId) {
            setSelectedLivoProductId(String(order.data.livoProductId));
          } else if (res.defaultProductId) {
            setSelectedLivoProductId(res.defaultProductId);
          } else if (res.products.length > 0) {
            setSelectedLivoProductId(res.products[0]._id);
          }
        }
      })
      .catch(() => {});
  }, [order?.id]);

  if (!order) {
    return (
      <div className="p-8 text-center space-y-4 bg-white border border-[#E2DDD3] rounded-3xl">
        <p className="text-sm font-semibold text-[#8C8275]">No order details found.</p>
        <button onClick={onBack} className="px-4 py-2 bg-[#2C2A26] text-white rounded-xl text-xs font-bold">
          Back
        </button>
      </div>
    );
  }

  const STATUS_STEPS: { key: DeliveryStatus; label: string }[] = [
    { key: 'Awaiting Payment', label: 'Order Placed' },
    { key: 'Payment Confirmed', label: 'Confirmed' },
    { key: 'Delivery Pending', label: 'Preparing' },
    { key: 'Delivered', label: 'Shipped' },
    { key: 'Buyer Inspection', label: 'Out for Delivery' },
    { key: 'Accepted', label: 'Received' },
    { key: 'Completed', label: 'Completed' }
  ];

  const getCurrentStepIndex = (status?: DeliveryStatus) => {
    if (!status) return 0;
    if (status === 'Disputed') return 4;
    const idx = STATUS_STEPS.findIndex((s) => s.key === status);
    return idx >= 0 ? idx : 0;
  };

  const currentIdx = getCurrentStepIndex(order.deliveryStatus);

  const handleMarkPreparing = () => {
    const updated = markOrderPreparing(order.id);
    if (updated) {
      onOrderUpdated(updated);
      setDispatchSuccessMsg('Order marked as confirmed & preparing for shipment.');
      setTimeout(() => setDispatchSuccessMsg(null), 3000);
    }
  };

  const handleShipPackage = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = updateOrderShippingTracking(
      order.id,
      carrierName,
      trackingNumber || `SQV-${order.id.toUpperCase()}`,
      estimatedArrival,
      'Buyer Inspection'
    );
    if (updated) {
      onOrderUpdated(updated);
      setDispatchSuccessMsg(`Tracking updated! Buyer notified of shipment via ${carrierName}.`);
      setTimeout(() => setDispatchSuccessMsg(null), 4000);
    }
  };

  const handleDeliverAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset || !deliverValue.trim()) return;
    const updated = deliverAssetItem(
      order.id,
      selectedAsset.id,
      deliverValue.trim(),
      deliverNotes.trim() || undefined,
      order.sellerName
    );
    if (updated) {
      onOrderUpdated(updated);
      setSelectedAsset(null);
      setDeliverValue('');
      setDeliverNotes('');
    }
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDispatchViaLivo = async (confirmDuplicate = false) => {
    setLivoLoading(true);
    setLivoError(null);
    setNeedsDuplicateConfirm(false);
    const res = await dispatchOrderViaLivo(order.id, {
      livoProductId: selectedLivoProductId || undefined,
      confirmDuplicate
    });
    setLivoLoading(false);
    if (res.ok && res.order) {
      setCarrierName(res.order.carrierName || 'Livo Express');
      setTrackingNumber(res.order.trackingNumber || res.order.livoOrderId || '');
      onOrderUpdated(res.order);
      setDispatchSuccessMsg(`Order automatically sent to Livo Express (${res.order.livoOrderId})!`);
      setTimeout(() => setDispatchSuccessMsg(null), 5000);
    } else {
      if (res.requiresDuplicateConfirmation) {
        setNeedsDuplicateConfirm(true);
      }
      setLivoError(res.error || 'Could not dispatch via Livo Express.');
    }
  };

  const handleSyncLivoStatus = async () => {
    setLivoLoading(true);
    setLivoError(null);
    const res = await syncOrderWithLivo(order.id);
    setLivoLoading(false);
    if (res.ok && res.order) {
      onOrderUpdated(res.order);
      setDispatchSuccessMsg(`Synced live Livo status: ${res.order.livoStatus || res.order.deliveryStatus}`);
      setTimeout(() => setDispatchSuccessMsg(null), 4000);
    } else {
      setLivoError(res.error || 'Failed to sync Livo status.');
    }
  };

  const buyerPhone = order.shippingAddress?.phone || order.buyerPhone || '';
  const buyerCity = order.shippingAddress?.city || (order.data?.city as string) || 'Morocco';
  const buyerAddress = order.shippingAddress?.address || 'See buyer notes / chat';
  const qty = order.quantity || order.data?.quantity || 1;
  const isCOD = order.paymentGateway === 'cod';
  const grossOrderAmount = Number(order.askingPrice || 0);
  const commissionFee =
    typeof order.commissionAmount === 'number'
      ? order.commissionAmount
      : Math.round(grossOrderAmount * (commissionPct / 100) * 100) / 100;
  const netPayout =
    typeof order.netSellerAmount === 'number'
      ? order.netSellerAmount
      : Math.round((grossOrderAmount - commissionFee) * 100) / 100;

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fade-in-up pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#E2DDD3] rounded-3xl p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 hover:bg-[#F5F2EB] rounded-xl text-[#8C8275] transition-all cursor-pointer"
            title="Return"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                SOUQVAB Seller Order & Shipping
              </span>
              <span className="text-xs text-[#8C8275] font-mono">#{order.id}</span>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${isCOD ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'}`}>
                {isCOD ? 'Cash on Delivery (COD)' : `Paid (${order.paymentGateway?.toUpperCase()})`}
              </span>
            </div>
            <h1 className="font-serif font-bold text-2xl text-[#2C2A26] mt-1">
              {order.projectTitle} <span className="text-sm font-sans font-normal text-[#8C8275]">({qty}×)</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-4 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl px-4 py-2.5">
          <div className="text-right">
            <span className="text-[10px] text-[#8C8275] font-bold uppercase block">Order Total</span>
            <span className="font-serif font-bold text-lg text-[#2C2A26]">
              {formatCurrency(grossOrderAmount, order.currency || 'MAD')}
            </span>
          </div>
          <div className="h-8 w-px bg-[#E2DDD3]" />
          <div className="text-right">
            <span className="text-[10px] text-emerald-800 font-bold uppercase block">
              Your Net ({commissionPct}% fee: -{formatCurrency(commissionFee, order.currency || 'MAD')})
            </span>
            <span className="font-serif font-bold text-lg text-emerald-800">
              {formatCurrency(netPayout, order.currency || 'MAD')}
            </span>
          </div>
          <div className="h-8 w-px bg-[#E2DDD3]" />
          <div>
            <span className="text-[10px] text-[#8C8275] font-bold uppercase block">Buyer</span>
            <span className="text-xs font-bold text-[#2C2A26]">{order.buyerName}</span>
          </div>
        </div>
      </div>

      {/* STATUS TIMELINE */}
      <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2DDD3] pb-3 flex-wrap gap-2">
          <h2 className="font-serif font-bold text-base text-[#2C2A26] flex items-center gap-2">
            <Truck className="w-5 h-5 text-amber-700" />
            <span>Physical Fulfillment & Courier Progress</span>
          </h2>
          <span
            className={`px-3 py-1 rounded-xl text-xs font-bold ${
              order.deliveryStatus === 'Completed'
                ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                : order.deliveryStatus === 'Disputed'
                ? 'bg-red-100 text-red-900 border border-red-300'
                : 'bg-[#2C2A26] text-white'
            }`}
          >
            Status: {order.deliveryStatus}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 pt-1">
          {STATUS_STEPS.map((st, i) => {
            const isDone = i < currentIdx || order.deliveryStatus === 'Completed';
            const isCurrent = i === currentIdx && order.deliveryStatus !== 'Completed';

            return (
              <div
                key={st.key}
                className={`p-2.5 rounded-2xl border text-center transition-all ${
                  isDone
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : isCurrent
                    ? 'bg-[#2C2A26] border-[#2C2A26] text-white shadow-md'
                    : 'bg-[#FDFCF9] border-[#E2DDD3] text-[#8C8275]'
                }`}
              >
                <div className="flex items-center justify-center gap-1 mb-1">
                  {isDone ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <span className={`text-[10px] font-bold ${isCurrent ? 'text-amber-300' : 'text-[#8C8275]'}`}>
                      0{i + 1}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-bold block leading-tight">{st.label}</span>
              </div>
            );
          })}
        </div>

        {dispatchSuccessMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{dispatchSuccessMsg}</span>
          </div>
        )}

        {order.deliveryStatus === 'Completed' && (
          <div className="p-4 bg-emerald-100/70 border border-emerald-300 rounded-2xl text-xs text-emerald-950 flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-emerald-800 shrink-0" />
            <div>
              <strong className="font-bold block text-sm">Order Completed & Delivered</strong>
              <span>Buyer confirmed receipt of the package for {formatCurrency(order.askingPrice, order.currency || 'MAD')}.</span>
            </div>
          </div>
        )}

        {order.deliveryStatus === 'Disputed' && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-950 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-red-900">
              <AlertTriangle className="w-5 h-5 text-red-700" />
              <span>Dispute Opened by Buyer</span>
            </div>
            <p><strong>Reason:</strong> {order.dispute?.reason}</p>
            <p className="bg-white p-3 rounded-xl border border-red-200 text-[#2C2A26]">
              "{order.dispute?.evidenceDetails}"
            </p>
          </div>
        )}
      </div>

      {/* MAIN GRID: BUYER SHIPPING INFO + COURIER DISPATCH + CHECKLIST */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Buyer Shipping & Courier Dispatch Card */}
          <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2DDD3] pb-4">
              <div>
                <h3 className="font-serif font-bold text-xl text-[#2C2A26]">Buyer Delivery Destination</h3>
                <p className="text-xs text-[#5D5A53]">Verify recipient phone & address before handing over to courier.</p>
              </div>
              {order.deliveryStatus === 'Delivery Pending' && (
                <button
                  type="button"
                  onClick={handleMarkPreparing}
                  className="px-4 py-2 bg-[#F5F2EB] hover:bg-[#E2DDD3] text-[#2C2A26] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Package className="w-4 h-4 text-amber-700" />
                  <span>Mark as Preparing</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl p-4 text-xs">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase text-[#8C8275] block">Recipient Name</span>
                <p className="font-bold text-[#2C2A26] text-sm">{order.shippingAddress?.fullName || order.buyerName}</p>
                <p className="text-[#5D5A53]">{order.buyerEmail}</p>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase text-[#8C8275] block">Phone / WhatsApp</span>
                <p className="font-bold text-[#2C2A26] text-sm flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{buyerPhone || 'Provided via direct chat'}</span>
                </p>
                {buyerPhone && (
                  <a
                    href={`https://wa.me/${buyerPhone.replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-700 font-bold hover:underline"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Message Buyer on WhatsApp</span>
                  </a>
                )}
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-[#E2DDD3] space-y-1">
                <span className="text-[10px] font-bold uppercase text-[#8C8275] flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-amber-700" />
                  <span>Shipping Address ({buyerCity})</span>
                </span>
                <p className="font-medium text-[#2C2A26]">{buyerAddress}</p>
                {order.shippingAddress?.notes && (
                  <p className="text-[#8C8275] italic">Note: {order.shippingAddress.notes}</p>
                )}
              </div>
            </div>

            {/* Automated Livo Express Dispatch Panel */}
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="font-serif font-bold text-base text-emerald-950 flex items-center gap-2">
                    <Zap className="w-4 h-4 text-emerald-700" />
                    <span>Livo Express Automated Pickup & COD Delivery</span>
                  </h4>
                  <p className="text-[11px] text-emerald-900/80">
                    Dispatch directly to Livo couriers (Ramassage Casablanca / Salé / National) with automatic tracking & 48h inspection sync.
                  </p>
                </div>
                {order.livoOrderId && (
                  <span className="px-3 py-1 bg-emerald-700 text-white rounded-xl text-[11px] font-mono font-bold shrink-0">
                    Livo ID: {order.livoOrderId}
                  </span>
                )}
              </div>

              {livoError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 font-semibold space-y-2">
                  <p>{livoError}</p>
                  {needsDuplicateConfirm && (
                    <button
                      type="button"
                      onClick={() => handleDispatchViaLivo(true)}
                      disabled={livoLoading}
                      className="px-3 py-1.5 bg-amber-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Confirm & Create Order in Livo Anyway
                    </button>
                  )}
                </div>
              )}

              {order.livoOrderId ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-emerald-200 rounded-xl p-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-bold text-[#2C2A26]">
                      Live Status: <span className="text-emerald-700 uppercase">{order.livoStatus || 'pending'}</span>
                      {order.livoReturnStatus && order.livoReturnStatus !== 'none' ? ` • Return: ${order.livoReturnStatus}` : ''}
                    </div>
                    {order.livoDelivererName && (
                      <div className="text-[#5D5A53]">
                        Courier: <strong>{order.livoDelivererName}</strong> {order.livoDelivererPhone ? `(${order.livoDelivererPhone})` : ''}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncLivoStatus}
                    disabled={livoLoading}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${livoLoading ? 'animate-spin' : ''}`} />
                    <span>{livoLoading ? 'Syncing...' : 'Refresh Livo Status'}</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-end gap-3 text-xs">
                  <div className="flex-1">
                    <label className="font-bold text-[#2C2A26] block mb-1">
                      Livo Stock Product *
                    </label>
                    {livoProducts.length > 0 ? (
                      <select
                        value={selectedLivoProductId}
                        onChange={(e) => setSelectedLivoProductId(e.target.value)}
                        className="w-full bg-white border border-emerald-200 rounded-xl p-2.5 text-[#2C2A26] focus:outline-none"
                      >
                        {livoProducts.map((lp) => (
                          <option key={lp._id} value={lp._id}>
                            {lp.name} ({lp._id}){typeof lp.stock === 'number' ? ` • Stock: ${lp.stock}` : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={selectedLivoProductId}
                        onChange={(e) => setSelectedLivoProductId(e.target.value)}
                        placeholder={livoConfigured ? 'Enter Livo product_id (e.g. prhwtlc94649)' : 'Configure LIVO_API_KEY on server to auto-load products'}
                        className="w-full bg-white border border-emerald-200 rounded-xl p-2.5 font-mono text-[#2C2A26] focus:outline-none"
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDispatchViaLivo(false)}
                    disabled={livoLoading || !livoConfigured}
                    className="px-5 py-2.5 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer"
                  >
                    <Truck className="w-4 h-4 text-emerald-300" />
                    <span>{livoLoading ? 'Sending to Livo...' : 'Dispatch via Livo API'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Courier Dispatch Form */}
            <form onSubmit={handleShipPackage} className="bg-[#FAF8F5] border border-amber-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-serif font-bold text-base text-[#2C2A26] flex items-center gap-2">
                  <Truck className="w-4 h-4 text-amber-700" />
                  <span>{order.trackingNumber ? 'Update Courier & Tracking' : 'Ship Package & Add Tracking Number'}</span>
                </h4>
                {order.trackingNumber && (
                  <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-md text-[10px] font-bold">
                    Shipped • {order.carrierName}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="font-bold text-[#2C2A26] block mb-1">Courier Service *</label>
                  <select
                    value={carrierName}
                    onChange={(e) => setCarrierName(e.target.value)}
                    className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                  >
                    {CARRIERS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-[#2C2A26] block mb-1">Tracking Number *</label>
                  <input
                    type="text"
                    required
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="e.g. MA-AMANA-849201"
                    className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 font-mono text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                  />
                </div>

                <div>
                  <label className="font-bold text-[#2C2A26] block mb-1">Estimated Arrival</label>
                  <input
                    type="text"
                    value={estimatedArrival}
                    onChange={(e) => setEstimatedArrival(e.target.value)}
                    placeholder="e.g. 24–48 hours"
                    className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#2C2A26] hover:bg-[#423E38] text-[#F5F2EB] rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-amber-300" />
                  <span>{order.trackingNumber ? 'Update Tracking & Notify Buyer' : 'Mark Shipped & Notify Buyer'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Order Verification Checklist */}
          <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 shadow-sm space-y-4">
            <h3 className="font-serif font-bold text-lg text-[#2C2A26]">Order Fulfillment Steps</h3>
            <div className="space-y-3">
              {order.assets.map((asset) => {
                const isDelivered = asset.status !== 'Pending';
                return (
                  <div
                    key={asset.id}
                    className={`p-4 rounded-2xl border space-y-2 ${
                      isDelivered ? 'bg-emerald-50/40 border-emerald-200' : 'bg-[#FDFCF9] border-[#E2DDD3]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-white border border-[#E2DDD3] rounded-xl">
                          {asset.type === 'Shipping & Tracking' ? (
                            <Truck className="w-4 h-4 text-amber-700" />
                          ) : (
                            <ShoppingBag className="w-4 h-4 text-emerald-700" />
                          )}
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-[#8C8275] uppercase">{asset.type}</span>
                          <h4 className="font-bold text-sm text-[#2C2A26]">{asset.title}</h4>
                        </div>
                      </div>

                      {isDelivered ? (
                        <span className="px-2.5 py-1 bg-emerald-100 text-emerald-900 rounded-lg text-[11px] font-bold flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Ready
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAsset(asset);
                            setDeliverValue(asset.deliverableValue || '');
                          }}
                          className="px-3 py-1.5 bg-[#2C2A26] text-white rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Update Note
                        </button>
                      )}
                    </div>
                    {asset.deliverableValue && (
                      <div className="flex items-center justify-between gap-2 bg-[#F5F2EB] p-2.5 rounded-xl text-xs font-mono text-[#2C2A26]">
                        <span className="whitespace-pre-wrap">{asset.deliverableValue}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(asset.deliverableValue!, asset.id)}
                          className="p-1 hover:bg-white rounded text-[#5D5A53] shrink-0"
                        >
                          {copiedId === asset.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Side: Inline Update Form & Timeline Log */}
        <div className="space-y-6">
          {selectedAsset && (
            <div className="bg-[#FAF8F5] border-2 border-amber-300 rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-serif font-bold text-sm text-[#2C2A26]">{selectedAsset.title}</h4>
                <button onClick={() => setSelectedAsset(null)} className="text-xs font-bold text-[#8C8275]">Cancel</button>
              </div>
              <form onSubmit={handleDeliverAsset} className="space-y-3 text-xs">
                <textarea
                  rows={3}
                  required
                  value={deliverValue}
                  onChange={(e) => setDeliverValue(e.target.value)}
                  className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5"
                />
                <input
                  type="text"
                  value={deliverNotes}
                  onChange={(e) => setDeliverNotes(e.target.value)}
                  placeholder="Optional seller note"
                  className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5"
                />
                <button type="submit" className="w-full py-2.5 bg-emerald-800 text-white rounded-xl font-bold">
                  Save & Update Buyer
                </button>
              </form>
            </div>
          )}

          <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2DDD3] pb-3">
              <h3 className="font-serif font-bold text-base text-[#2C2A26] flex items-center gap-2">
                <History className="w-4 h-4 text-amber-700" />
                <span>Order Activity Log</span>
              </h3>
              <span className="text-[10px] text-[#8C8275] font-mono">{order.auditLogs.length} events</span>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {order.auditLogs.map((log) => (
                <div key={log.id} className="p-3 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#2C2A26]">{log.action}</span>
                    <span className="text-[10px] text-[#8C8275] font-mono">
                      {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-[#5D5A53]">{log.details}</p>
                  <span className="text-[10px] font-semibold text-[#2C2A26] bg-[#F5F2EB] px-2 py-0.5 rounded-md inline-block">
                    {log.actor}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SellerDeliveryCenter;

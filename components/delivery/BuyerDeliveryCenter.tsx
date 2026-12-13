import React, { useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  ShoppingBag,
  AlertTriangle,
  ArrowLeft,
  Copy,
  Check,
  History,
  FileCheck,
  Award,
  Truck,
  MessageCircle,
  MapPin,
  Banknote,
  Store
} from 'lucide-react';
import { OrderTransaction, DeliveryStatus } from '../../types.js';
import { acceptDelivery, simulatePaymentConfirmation, syncOrderWithLivo } from '../../services/deliveryStore.js';
import DisputeModal from './DisputeModal.js';
import { formatCurrency } from '../../utils/currency.js';

interface BuyerDeliveryCenterProps {
  order: OrderTransaction;
  onBack: () => void;
  onOrderUpdated: (updated: OrderTransaction) => void;
}

export const BuyerDeliveryCenter: React.FC<BuyerDeliveryCenterProps> = ({
  order,
  onBack,
  onOrderUpdated
}) => {
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isAccepting, setIsAccepting] = useState(false);
  const [isSyncingLivo, setIsSyncingLivo] = useState(false);
  const [livoSyncNote, setLivoSyncNote] = useState<string | null>(null);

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
    { key: 'Buyer Inspection', label: 'Inspect Item' },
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

  const handleAcceptDelivery = () => {
    setIsAccepting(true);
    setTimeout(() => {
      const updated = acceptDelivery(order.id, order.buyerName);
      if (updated) {
        onOrderUpdated(updated);
      }
      setIsAccepting(false);
    }, 500);
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSyncLivo = async () => {
    setIsSyncingLivo(true);
    setLivoSyncNote(null);
    const res = await syncOrderWithLivo(order.id);
    if (res.ok && res.order) {
      onOrderUpdated(res.order);
      setLivoSyncNote(`Live courier status synced: ${res.order.livoStatus || res.order.deliveryStatus}`);
    } else if (res.error) {
      setLivoSyncNote(res.error);
    }
    setIsSyncingLivo(false);
  };

  const sellerWhatsapp = order.whatsappNumber || '';
  const qty = order.quantity || order.data?.quantity || 1;
  const isCOD = order.paymentGateway === 'cod';
  const buyerCity = order.shippingAddress?.city || (order.data?.city as string) || 'Morocco';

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
              <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                SOUQVAB Order & Delivery Tracker
              </span>
              <span className="text-xs text-[#8C8275] font-mono">#{order.id}</span>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${isCOD ? 'bg-amber-100 text-amber-900' : 'bg-blue-100 text-blue-900'}`}>
                {isCOD ? 'Cash on Delivery' : `Paid via ${order.paymentGateway?.toUpperCase()}`}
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
              {formatCurrency(order.askingPrice, order.currency || 'MAD')}
            </span>
          </div>
          <div className="h-8 w-px bg-[#E2DDD3]" />
          <div>
            <span className="text-[10px] text-[#8C8275] font-bold uppercase block">Store / Seller</span>
            <span className="text-xs font-bold text-[#2C2A26]">{order.storeName || order.sellerName}</span>
          </div>
        </div>
      </div>

      {/* DELIVERY TIMELINE */}
      <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2DDD3] pb-3 flex-wrap gap-2">
          <h2 className="font-serif font-bold text-base text-[#2C2A26] flex items-center gap-2">
            <Truck className="w-5 h-5 text-amber-700" />
            <span>Package Delivery Timeline</span>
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

        {/* Status Banners */}
        {order.deliveryStatus === 'Awaiting Payment' && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold block">Order Confirmation Pending</strong>
                <span>Confirm your order to notify the seller to prepare and ship your item.</span>
              </div>
            </div>
            <button
              onClick={() => {
                const updated = simulatePaymentConfirmation(order.id);
                if (updated) onOrderUpdated(updated);
              }}
              className="px-4 py-2 bg-[#2C2A26] text-white rounded-xl text-xs font-bold cursor-pointer shrink-0"
            >
              Confirm Order
            </button>
          </div>
        )}

        {(order.deliveryStatus === 'Payment Confirmed' || order.deliveryStatus === 'Delivery Pending') && (
          <div className="p-5 bg-sky-50 border border-sky-200 rounded-2xl text-xs text-sky-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
              <div>
                <strong className="text-sm font-bold block">Seller is Preparing Your Package</strong>
                <span>
                  {order.storeName || order.sellerName} has received your order and is packing your item for shipping to {buyerCity}. You will receive your courier tracking number once dispatched.
                </span>
              </div>
            </div>
            {isCOD && (
              <div className="shrink-0 bg-white px-3.5 py-2 rounded-xl border border-sky-200 flex items-center gap-2">
                <Banknote className="w-4 h-4 text-emerald-700" />
                <span className="font-bold text-emerald-900">Pay {formatCurrency(order.askingPrice, order.currency || 'MAD')} on Delivery</span>
              </div>
            )}
          </div>
        )}

        {(order.deliveryStatus === 'Buyer Inspection' || order.deliveryStatus === 'Delivered') && (
          <div className="p-5 bg-emerald-50 border-2 border-emerald-200 rounded-3xl text-xs text-emerald-950 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <FileCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold text-sm text-emerald-950 block">
                  Package Shipped / Ready for Buyer Confirmation
                </strong>
                <p className="text-emerald-900 leading-relaxed mt-0.5">
                  {order.carrierName
                    ? `Shipped via ${order.carrierName} (Tracking: ${order.trackingNumber || 'In Transit'}). `
                    : ''}
                  Once you receive and inspect your item, click <strong>"Confirm Package Received"</strong> to complete your order.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => setShowDisputeModal(true)}
                className="px-3.5 py-2.5 bg-red-50 text-red-800 border border-red-200 rounded-xl text-xs font-bold hover:bg-red-100 flex items-center gap-1.5 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                <span>Report Issue</span>
              </button>

              <button
                type="button"
                onClick={handleAcceptDelivery}
                disabled={isAccepting}
                className="px-5 py-2.5 bg-emerald-800 text-white rounded-xl text-xs font-bold hover:bg-emerald-900 flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                <span>{isAccepting ? 'Confirming...' : 'Confirm Package Received'}</span>
              </button>
            </div>
          </div>
        )}

        {order.deliveryStatus === 'Completed' && (
          <div className="p-4 bg-emerald-100/70 border border-emerald-300 rounded-2xl text-xs text-emerald-950 flex items-center gap-3">
            <Award className="w-6 h-6 text-emerald-800 shrink-0" />
            <div>
              <strong className="font-bold block text-sm">Order Completed — Thank You for Shopping on SOUQVAB</strong>
              <span>You confirmed receipt of your package. Your transaction history and receipt remain saved in My Orders.</span>
            </div>
          </div>
        )}

        {order.deliveryStatus === 'Disputed' && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-950 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-red-900">
              <AlertTriangle className="w-5 h-5 text-red-700" />
              <span>Dispute Active — Under SOUQVAB Review</span>
            </div>
            <p><strong>Reason:</strong> {order.dispute?.reason}</p>
            <p className="bg-white p-3 rounded-xl border border-red-200 text-[#2C2A26]">
              "{order.dispute?.evidenceDetails}"
            </p>
          </div>
        )}
      </div>

      {/* DARK SUMMARY HERO: TRACKING + DELIVERY + WHATSAPP */}
      <div className="bg-[#2C2A26] text-white rounded-3xl p-6 shadow-xl space-y-5 border border-[#423E38]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#423E38] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-amber-500/20 text-amber-400 rounded-2xl border border-amber-500/30">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-amber-300 tracking-wider">Shipping & Courier Tracking</span>
              <h2 className="font-serif font-bold text-xl text-white">Delivery Details & Seller Contact</h2>
            </div>
          </div>

          {sellerWhatsapp && (
            <a
              href={`https://wa.me/${sellerWhatsapp.replace(/[^0-9]/g, '')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp Seller</span>
            </a>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="bg-[#1E1D1A] p-4 rounded-2xl border border-[#423E38] space-y-1.5">
            <span className="text-[10px] font-bold text-[#8C8275] uppercase block">Courier Carrier</span>
            <p className="font-bold text-white text-sm">{order.carrierName || 'Assigning courier...'}</p>
            <span className="text-[11px] text-amber-300 block">
              {order.livoStatus ? `Livo Status: ${order.livoStatus}` : `ETA: ${order.estimatedArrival || '24–72h'}`}
            </span>
            {order.livoDelivererName && (
              <span className="text-[11px] text-emerald-300 block">
                Driver: {order.livoDelivererName}{order.livoDelivererPhone ? ` (${order.livoDelivererPhone})` : ''}
              </span>
            )}
          </div>

          <div className="bg-[#1E1D1A] p-4 rounded-2xl border border-[#423E38] space-y-1.5">
            <span className="text-[10px] font-bold text-[#8C8275] uppercase block">Tracking Number</span>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-amber-300 truncate">{order.trackingNumber || 'Pending dispatch'}</span>
              {order.trackingNumber && (
                <button
                  type="button"
                  onClick={() => handleCopy(order.trackingNumber!, 'trk')}
                  className="p-1 hover:bg-[#2C2A26] rounded text-[#8C8275] hover:text-white cursor-pointer"
                >
                  {copiedId === 'trk' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
            {order.livoOrderId && (
              <button
                type="button"
                onClick={handleSyncLivo}
                disabled={isSyncingLivo}
                className="mt-1 px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 rounded-lg text-[10px] font-bold cursor-pointer"
              >
                {isSyncingLivo ? 'Syncing...' : 'Refresh Livo Tracking'}
              </button>
            )}
            {livoSyncNote && <p className="text-[10px] text-emerald-300">{livoSyncNote}</p>}
          </div>

          <div className="bg-[#1E1D1A] p-4 rounded-2xl border border-[#423E38] space-y-1.5">
            <span className="text-[10px] font-bold text-[#8C8275] uppercase flex items-center gap-1">
              <MapPin className="w-3 h-3 text-amber-400" />
              <span>Delivery Address</span>
            </span>
            <p className="text-white font-semibold">{buyerCity}</p>
            <p className="text-[#A8A29E] text-[11px] truncate">{order.shippingAddress?.address || 'Confirmed address'}</p>
          </div>

          <div className="bg-[#1E1D1A] p-4 rounded-2xl border border-[#423E38] space-y-1.5">
            <span className="text-[10px] font-bold text-[#8C8275] uppercase flex items-center gap-1">
              <Store className="w-3 h-3 text-emerald-400" />
              <span>Seller Contact</span>
            </span>
            <p className="text-white font-semibold">{order.storeName || order.sellerName}</p>
            <p className="text-emerald-300 font-mono text-[11px]">{sellerWhatsapp || order.sellerEmail}</p>
          </div>
        </div>
      </div>

      {/* CHECKLIST & AUDIT HISTORY */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E2DDD3] rounded-3xl p-6 shadow-sm space-y-4">
          <h3 className="font-serif font-bold text-xl text-[#2C2A26]">Order Verification & Shipping Summary</h3>
          <div className="space-y-3">
            {order.assets.map((asset) => (
              <div
                key={asset.id}
                className="p-4 rounded-2xl border border-[#E2DDD3] bg-[#FDFCF9] space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-white border border-[#E2DDD3] rounded-xl">
                      <ShoppingBag className="w-4 h-4 text-amber-700" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-[#8C8275] uppercase">{asset.type}</span>
                      <h4 className="font-bold text-sm text-[#2C2A26]">{asset.title}</h4>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    asset.status !== 'Pending' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-50 text-amber-900'
                  }`}>
                    {asset.status !== 'Pending' ? 'Updated' : 'Pending'}
                  </span>
                </div>
                {asset.deliverableValue && (
                  <div className="bg-[#F5F2EB] p-3 rounded-xl text-xs font-mono text-[#2C2A26] whitespace-pre-wrap">
                    {asset.deliverableValue}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-[#FDFCF9] border border-[#E2DDD3] rounded-3xl p-5 space-y-2">
            <div className="flex items-center gap-2 text-[#2C2A26] font-serif font-bold text-sm">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>SOUQVAB Buyer Protection</span>
            </div>
            <p className="text-xs text-[#5D5A53] leading-relaxed">
              Every order on SOUQVAB includes condition verification and 48-hour delivery inspection support.
            </p>
          </div>

          <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2DDD3] pb-3">
              <h3 className="font-serif font-bold text-base text-[#2C2A26] flex items-center gap-2">
                <History className="w-4 h-4 text-amber-700" />
                <span>Order Timeline</span>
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

      {showDisputeModal && (
        <DisputeModal
          orderId={order.id}
          buyerName={order.buyerName}
          isOpen={showDisputeModal}
          onClose={() => setShowDisputeModal(false)}
          onDisputeSubmitted={(updated) => {
            onOrderUpdated(updated);
            setShowDisputeModal(false);
          }}
        />
      )}
    </div>
  );
};

export default BuyerDeliveryCenter;

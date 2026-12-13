import React, { useState, useEffect } from 'react';
import { 
  Clock, 
  ShieldCheck, 
  CheckCircle2, 
  AlertTriangle, 
  DollarSign, 
  Landmark, 
  Wallet, 
  Receipt, 
  Send, 
  ExternalLink, 
  FileText, 
  Copy, 
  Check, 
  Search, 
  Filter, 
  ArrowRight,
  Sparkles,
  Info,
  ChevronDown,
  ChevronUp,
  CreditCard,
  UserCheck
} from 'lucide-react';
import { OrderTransaction, SellerProject } from '../../types';
import { getStoredOrders, fetchServerOrders, updateOrder, disburseAdminPayout, updateOrderStatus } from '../../services/deliveryStore';
import { getSellerPayoutSettings, fetchSellerPayoutSettings } from '../../services/sellerStore';
import { useCommissionPercentage } from '../../services/supabaseService';
import { formatCurrency } from '../../utils/currency';
import { dispatchCustomEvent } from '../../utils/eventBus';

interface AdminSoldProjectsCountdownProps {
  onRefresh?: () => void;
  onNavigateToTab?: (tab: any) => void;
}

interface TimeRemaining {
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
  isExpired: boolean;
  formatted: string;
  progressPct: number;
}

export const AdminSoldProjectsCountdown: React.FC<AdminSoldProjectsCountdownProps> = ({
  onRefresh,
  onNavigateToTab
}) => {
  const [orders, setOrders] = useState<OrderTransaction[]>(getStoredOrders());
  const [now, setNow] = useState<number>(Date.now());
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'All' | 'ActiveCountdown' | 'ReadyPayout' | 'Disbursed' | 'Disputed'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Payout Modal State
  const [selectedPayoutOrder, setSelectedPayoutOrder] = useState<OrderTransaction | null>(null);
  const [transferRef, setTransferRef] = useState('');
  const [transferReceiptImage, setTransferReceiptImage] = useState<string | null>(null);
  const [transferNotes, setTransferNotes] = useState('');
  const [isDisbursing, setIsDisbursing] = useState(false);
  const [payoutSuccessToast, setPayoutSuccessToast] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [livePayoutSettings, setLivePayoutSettings] = useState<Record<string, any>>({});

  const commissionPct = useCommissionPercentage();

  // Keep live 1-second interval clock ticking
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch live orders from server/Supabase on mount & sync with event bus
  useEffect(() => {
    fetchServerOrders(undefined, true).then((list) => setOrders(list)).catch(() => {});
    const handleSync = () => {
      setOrders(getStoredOrders());
    };
    window.addEventListener('orders-updated', handleSync);
    window.addEventListener('aiwebcrafter_projects_updated', handleSync);
    return () => {
      window.removeEventListener('orders-updated', handleSync);
      window.removeEventListener('aiwebcrafter_projects_updated', handleSync);
    };
  }, []);

  useEffect(() => {
    const targetEmail =
      selectedPayoutOrder?.sellerEmail ||
      orders.find((o) => o.id === expandedOrderId)?.sellerEmail;
    if (targetEmail) {
      const emailKey = targetEmail.toLowerCase().trim();
      fetchSellerPayoutSettings(emailKey).then((settings) => {
        if (settings) {
          setLivePayoutSettings((prev) => ({ ...prev, [emailKey]: settings }));
        }
      }).catch(() => {});
    }
  }, [expandedOrderId, selectedPayoutOrder?.sellerEmail, orders]);

  const calculateTimeRemaining = (order: OrderTransaction): TimeRemaining => {
    const createdMs = order.createdAt ? new Date(order.createdAt).getTime() : now;
    const expiresMs = order.inspectionExpiresAt
      ? new Date(order.inspectionExpiresAt).getTime()
      : createdMs + (48 * 60 * 60 * 1000);

    const totalDurationMs = 48 * 60 * 60 * 1000;
    const diffMs = expiresMs - now;

    const isExplicitlyCompleted = order.deliveryStatus === 'Completed';
    const isExpired = diffMs <= 0 || isExplicitlyCompleted;

    if (isExpired) {
      return {
        hours: 0,
        minutes: 0,
        seconds: 0,
        totalSeconds: 0,
        isExpired: true,
        formatted: '00h 00m 00s',
        progressPct: 100
      };
    }

    const elapsedMs = totalDurationMs - diffMs;
    const progressPct = Math.min(100, Math.max(0, Math.round((elapsedMs / totalDurationMs) * 100)));

    const totalSeconds = Math.max(0, Math.floor(diffMs / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const pad = (n: number) => n.toString().padStart(2, '0');
    const formatted = `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;

    return {
      hours,
      minutes,
      seconds,
      totalSeconds,
      isExpired: false,
      formatted,
      progressPct
    };
  };

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 2500);
  };

  const handleExecutePayout = () => {
    if (!selectedPayoutOrder) return;
    if (!transferRef.trim()) {
      alert('Please enter a bank wire transaction reference ID or crypto transfer hash.');
      return;
    }

    setIsDisbursing(true);

    try {
      // 1. If not yet completed, complete the delivery status
      if (selectedPayoutOrder.deliveryStatus !== 'Completed') {
        updateOrderStatus(
          selectedPayoutOrder.id,
          'Completed',
          'Super Admin',
          '48-Hour Escrow inspection period closed. Super Admin confirmed payout disbursement.'
        );
      }

      // 2. Disburse payout
      const updated = disburseAdminPayout(
        selectedPayoutOrder.id,
        transferRef.trim(),
        transferReceiptImage || undefined,
        transferNotes.trim() || undefined
      );

      setOrders(getStoredOrders());
      setPayoutSuccessToast(`Successfully disbursed funds for "${selectedPayoutOrder.projectTitle}" (Ref: ${transferRef.trim()})`);
      setSelectedPayoutOrder(null);
      setTransferRef('');
      setTransferReceiptImage(null);
      setTransferNotes('');

      if (onRefresh) onRefresh();
      dispatchCustomEvent('orders-updated');

      setTimeout(() => {
        setPayoutSuccessToast(null);
      }, 5000);
    } catch (err) {
      console.error('Failed to disburse payout:', err);
      alert('An error occurred while confirming payout disbursement.');
    } finally {
      setIsDisbursing(false);
    }
  };

  const handleAuthorizeEarlyRelease = (order: OrderTransaction) => {
    const confirmRelease = window.confirm(
      `Authorize immediate early escrow release for "${order.projectTitle}"?\n\nThis will bypass the remaining 48h countdown and mark funds ready for seller disbursement.`
    );
    if (!confirmRelease) return;

    updateOrderStatus(
      order.id,
      'Completed',
      'Super Admin',
      'Super Admin authorized early inspection clearance. Escrow released for seller payout disbursement.'
    );

    const updatedOrders = getStoredOrders();
    setOrders(updatedOrders);
    const target = updatedOrders.find(o => o.id === order.id);
    if (target) {
      setSelectedPayoutOrder(target);
    }
    dispatchCustomEvent('orders-updated');
  };

  // Filter sold projects / orders
  const soldOrders = orders.filter(o => o && o.id);

  const filteredOrders = soldOrders.filter(order => {
    const timeLeft = calculateTimeRemaining(order);
    const isDisbursed = order.payoutStatus === 'Disbursed';
    const isDisputed = order.deliveryStatus === 'Disputed';
    const isReadyPayout = (timeLeft.isExpired || order.deliveryStatus === 'Completed') && !isDisbursed && !isDisputed;
    const isActiveCountdown = !timeLeft.isExpired && !isDisputed && order.deliveryStatus !== 'Completed';

    if (selectedStatusFilter === 'ActiveCountdown' && !isActiveCountdown) return false;
    if (selectedStatusFilter === 'ReadyPayout' && !isReadyPayout) return false;
    if (selectedStatusFilter === 'Disbursed' && !isDisbursed) return false;
    if (selectedStatusFilter === 'Disputed' && !isDisputed) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchTitle = (order.projectTitle || '').toLowerCase().includes(q);
      const matchId = (order.id || '').toLowerCase().includes(q);
      const matchSeller = (order.sellerName || '').toLowerCase().includes(q);
      const matchBuyer = (order.buyerName || '').toLowerCase().includes(q);
      return matchTitle || matchId || matchSeller || matchBuyer;
    }

    return true;
  });

  // Calculate high-level summary metrics
  const activeCountdowns = soldOrders.filter(o => {
    const t = calculateTimeRemaining(o);
    return !t.isExpired && o.deliveryStatus !== 'Disputed' && o.deliveryStatus !== 'Completed';
  });

  const readyForPayoutOrders = soldOrders.filter(o => {
    const t = calculateTimeRemaining(o);
    return (t.isExpired || o.deliveryStatus === 'Completed') && o.payoutStatus !== 'Disbursed' && o.deliveryStatus !== 'Disputed';
  });

  const disbursedOrders = soldOrders.filter(o => o.payoutStatus === 'Disbursed');

  const lockedEscrowTotal = activeCountdowns.reduce((sum, o) => sum + (o.askingPrice || 0), 0);
  const readyPayoutTotal = readyForPayoutOrders.reduce((sum, o) => {
    const net = Math.round((o.askingPrice || 0) * (1 - commissionPct / 100) * 100) / 100;
    return sum + net;
  }, 0);

  return (
    <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 shadow-sm space-y-6">
      {/* Toast Notification */}
      {payoutSuccessToast && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-center justify-between gap-3 text-xs font-bold text-emerald-950 animate-in fade-in slide-in-from-top-2 shadow-md">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{payoutSuccessToast}</span>
          </div>
          <button 
            onClick={() => setPayoutSuccessToast(null)}
            className="text-emerald-700 hover:text-emerald-900 text-xs underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E2DDD3] pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-amber-900 font-bold text-[10px] sm:text-xs bg-amber-100 px-3 py-1 rounded-full border border-amber-300 uppercase tracking-tight mb-2">
            <Clock className="w-3.5 h-3.5 text-amber-700 animate-spin" style={{ animationDuration: '6s' }} />
            <span>48-Hour Escrow Inspection & Payout Engine (عداد 48 ساعة)</span>
          </div>
          <h2 className="font-serif font-bold text-xl sm:text-2xl text-[#2C2A26] tracking-tight">
            Sold Products Live Countdown & Seller Payout Hub
          </h2>
          <p className="text-xs text-[#5D5A53] mt-1 max-w-2xl">
            Live monitoring of all sold SOUQVAB product orders. Once the 48-hour delivery inspection countdown expires (or upon buyer confirmation), disburse net payout funds to the seller's bank account.
          </p>
        </div>

        {/* Quick KPI stats */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-amber-50 border border-amber-200 px-3.5 py-2 rounded-2xl text-center">
            <span className="text-[9px] font-bold uppercase tracking-wider text-amber-900 block">Active 48h Holds</span>
            <span className="font-serif font-bold text-base text-amber-950">
              {activeCountdowns.length} Orders ({formatCurrency(lockedEscrowTotal, 'MAD')})
            </span>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-2xl text-center">
            <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-900 block">Ready to Disburse</span>
            <span className="font-serif font-bold text-base text-emerald-950">
              {readyForPayoutOrders.length} Sellers ({formatCurrency(readyPayoutTotal, 'MAD')})
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FAF8F5] border border-[#E2DDD3] p-3.5 rounded-2xl">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#8C8275] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search sold projects by title, Order ID, buyer or seller..."
            className="w-full pl-9 pr-4 py-2 bg-white border border-[#E2DDD3] rounded-xl text-xs text-[#2C2A26] focus:outline-none focus:border-stone-800"
          />
        </div>

        {/* Status Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'All', label: `All Sold (${soldOrders.length})` },
            { id: 'ActiveCountdown', label: `⏳ In 48h Window (${activeCountdowns.length})` },
            { id: 'ReadyPayout', label: `🟢 Ready for Payout (${readyForPayoutOrders.length})` },
            { id: 'Disbursed', label: `✓ Disbursed (${disbursedOrders.length})` }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setSelectedStatusFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                selectedStatusFilter === tab.id
                  ? 'bg-[#2C2A26] text-white shadow-xs'
                  : 'bg-white border border-[#E2DDD3] text-[#5D5A53] hover:border-[#2C2A26]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sold Projects Cards List */}
      {filteredOrders.length === 0 ? (
        <div className="p-12 text-center space-y-3 bg-[#FDFCF9] border border-[#E2DDD3] rounded-3xl">
          <Clock className="w-12 h-12 text-[#8C8275] mx-auto opacity-60" />
          <h3 className="font-serif font-bold text-lg text-[#2C2A26]">No Sold Products in this Category</h3>
          <p className="text-xs text-[#5D5A53] max-w-md mx-auto">
            {soldOrders.length === 0 
              ? 'When buyers place orders across SOUQVAB, their 48-hour delivery inspection countdowns and seller payout triggers will appear here.'
              : 'Try changing your search query or filter tab to view other orders.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map(order => {
            const timeLeft = calculateTimeRemaining(order);
            const isDisbursed = order.payoutStatus === 'Disbursed';
            const isDisputed = order.deliveryStatus === 'Disputed';
            const isReadyForPayout = (timeLeft.isExpired || order.deliveryStatus === 'Completed') && !isDisbursed && !isDisputed;
            const isExpanded = expandedOrderId === order.id;

            const grossPrice = order.askingPrice || 0;
            const feeAmount = Math.round(grossPrice * (commissionPct / 100) * 100) / 100;
            const netPayoutAmount = Math.round((grossPrice - feeAmount) * 100) / 100;

            const sellerEmailKey = (order.sellerEmail || '').toLowerCase().trim();
            const sellerSettings = order.payoutDetails || livePayoutSettings[sellerEmailKey] || getSellerPayoutSettings(order.sellerEmail || '');
            const payoutMethod = sellerSettings?.payoutMethod || 'bank';

            return (
              <div 
                key={order.id}
                className={`border rounded-3xl transition-all overflow-hidden ${
                  isDisputed
                    ? 'bg-rose-50/40 border-rose-300'
                    : isDisbursed
                    ? 'bg-emerald-50/30 border-emerald-200'
                    : isReadyForPayout
                    ? 'bg-gradient-to-r from-emerald-50/70 via-white to-amber-50/40 border-emerald-400 shadow-md ring-1 ring-emerald-300/50'
                    : 'bg-[#FDFCF9] border-[#E2DDD3] hover:border-amber-400 shadow-xs'
                }`}
              >
                {/* Main Card Header with Project info & Countdown */}
                <div className="p-5 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    {/* Project & Order Details */}
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      {order.projectImage ? (
                        <img 
                          src={order.projectImage} 
                          alt={order.projectTitle}
                          className="w-14 h-14 rounded-2xl object-cover border border-[#E2DDD3] shrink-0 bg-stone-100"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-2xl bg-[#2C2A26] text-amber-300 flex items-center justify-center font-bold text-lg shrink-0 border border-amber-400/20">
                          {order.projectTitle.charAt(0).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-[#8C8275]">Order #{order.id}</span>
                          
                          {/* Live Status Badge */}
                          {isDisbursed ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-950 border border-emerald-300 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>✓ Payout Disbursed</span>
                            </span>
                          ) : isDisputed ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-950 border border-rose-300 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 text-rose-600" />
                              <span>Disputed / Frozen</span>
                            </span>
                          ) : isReadyForPayout ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-950 border border-emerald-400 flex items-center gap-1 animate-pulse">
                              <Sparkles className="w-3 h-3 text-emerald-700" />
                              <span>48h Complete — Ready to Disburse</span>
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-950 border border-amber-300 flex items-center gap-1">
                              <Clock className="w-3 h-3 text-amber-700 animate-spin" style={{ animationDuration: '4s' }} />
                              <span>48h Inspection Window Active</span>
                            </span>
                          )}
                        </div>

                        <h3 className="font-serif font-bold text-base sm:text-lg text-[#2C2A26] mt-1 truncate">
                          {order.projectTitle}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5D5A53] mt-1">
                          <span>Buyer: <strong className="text-[#2C2A26]">{order.buyerName}</strong> ({order.buyerEmail})</span>
                          <span>Seller: <strong className="text-[#2C2A26]">{order.sellerName}</strong> ({order.sellerEmail})</span>
                          <span>Sold On: {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : 'Recent'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Financial Summary & Live Countdown Widget */}
                    <div className="flex flex-col sm:flex-row md:flex-col lg:flex-row items-start sm:items-center md:items-end lg:items-center gap-4 shrink-0 bg-white/80 p-3 rounded-2xl border border-[#E2DDD3]">
                      {/* Live 48h Countdown Clock */}
                      <div className="text-left sm:text-right">
                        <span className="text-[10px] font-bold text-[#8C8275] uppercase block flex items-center gap-1 justify-start sm:justify-end">
                          <Clock className="w-3 h-3 text-amber-700" />
                          <span>48h Inspection Timer</span>
                        </span>
                        
                        <div className="font-mono font-extrabold text-base sm:text-lg text-[#2C2A26] tracking-tight">
                          {isDisbursed ? (
                            <span className="text-emerald-700 text-sm font-sans font-bold">Closed & Paid</span>
                          ) : isDisputed ? (
                            <span className="text-rose-700 text-sm font-sans font-bold">Timer Frozen</span>
                          ) : timeLeft.isExpired ? (
                            <span className="text-emerald-700 text-sm font-sans font-bold">48h Passed (00h 00m)</span>
                          ) : (
                            <span className="text-amber-900 bg-amber-100/90 px-2 py-0.5 rounded-lg border border-amber-300">
                              {timeLeft.formatted}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Financial Figures */}
                      <div className="border-t sm:border-t-0 sm:border-l border-[#E2DDD3] pt-2 sm:pt-0 sm:pl-3 text-left sm:text-right">
                        <span className="text-[10px] font-bold text-[#8C8275] uppercase block">Order Value</span>
                        <span className="font-serif font-bold text-sm text-[#2C2A26] block">
                          {formatCurrency(grossPrice, order.currency || 'MAD')}
                        </span>
                        <span className="text-[10px] font-bold text-emerald-800 block">
                          Net Payout: {formatCurrency(netPayoutAmount, order.currency || 'MAD')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 48-Hour Visual Progress Bar (if countdown active) */}
                  {!isDisbursed && !isDisputed && (
                    <div className="space-y-1.5 bg-white/60 p-3 rounded-2xl border border-[#E2DDD3]/60">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#5D5A53] font-semibold flex items-center gap-1.5">
                          <span>Inspection Progress:</span>
                          <strong className="text-[#2C2A26]">{timeLeft.progressPct}% of 48 Hours Elapsed</strong>
                        </span>
                        <span className="font-mono text-xs font-bold text-amber-900">
                          {timeLeft.isExpired ? '✓ 48 Hours Fully Concluded' : `${timeLeft.hours}h ${timeLeft.minutes}m Remaining to Auto-Release`}
                        </span>
                      </div>

                      <div className="w-full h-2.5 bg-stone-200/80 rounded-full overflow-hidden p-0.5">
                        <div 
                          className={`h-full rounded-full transition-all duration-1000 ${
                            timeLeft.isExpired 
                              ? 'bg-emerald-500' 
                              : 'bg-gradient-to-r from-amber-400 via-amber-500 to-emerald-500'
                          }`}
                          style={{ width: `${timeLeft.progressPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Action Bar & Buttons */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-[#E2DDD3]">
                    {/* Payout method snippet */}
                    <div className="flex items-center gap-2 text-xs text-[#5D5A53]">
                      <Landmark className="w-4 h-4 text-[#8C8275] shrink-0" />
                      <span>
                        Payout Destination: <strong>{payoutMethod === 'bank' ? 'Bank Wire (RIB / SWIFT)' : payoutMethod === 'crypto' ? 'Crypto (USDT / USDC)' : 'PayPal'}</strong>
                      </span>
                    </div>

                    {/* Action Triggers */}
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      <button
                        onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                        className="px-3 py-1.5 bg-white border border-[#E2DDD3] hover:border-stone-800 text-[#2C2A26] rounded-xl text-xs font-bold transition-all flex items-center gap-1"
                      >
                        <span>{isExpanded ? 'Hide Details' : 'Inspect Seller Payout & Vault'}</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>

                      {/* Release Payout Button */}
                      {!isDisbursed && !isDisputed && (
                        <>
                          {!timeLeft.isExpired && order.deliveryStatus !== 'Completed' && (
                            <button
                              onClick={() => handleAuthorizeEarlyRelease(order)}
                              className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1"
                              title="Authorize payout immediately without waiting for remaining hours"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                              <span>Authorize Early Release</span>
                            </button>
                          )}

                          <button
                            onClick={() => {
                              setSelectedPayoutOrder(order);
                              setTransferRef(order.paymentReference || `VIR-${order.id.toUpperCase()}`);
                              setTransferReceiptImage(order.payoutReceiptUrl || null);
                            }}
                            className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:translate-y-0.5"
                          >
                            <DollarSign className="w-3.5 h-3.5 text-emerald-200" />
                            <span>Release Seller Payout ({formatCurrency(netPayoutAmount, order.currency || 'MAD')})</span>
                          </button>
                        </>
                      )}

                      {isDisbursed && (
                        <div className="px-3 py-1.5 bg-emerald-100 text-emerald-950 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Payout Disbursed (Ref: {order.paymentReference})</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Expanded Details Drawer: Seller Bank Account & Vaulted Deliverables */}
                {isExpanded && (
                  <div className="p-5 bg-white border-t border-[#E2DDD3] space-y-4 animate-in fade-in duration-150">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Left: Seller Payout Method Information */}
                      <div className="p-4 bg-[#FAF8F5] border border-[#E2DDD3] rounded-2xl space-y-3">
                        <div className="flex items-center justify-between border-b border-[#E2DDD3] pb-2 text-xs font-bold text-[#2C2A26]">
                          <span className="flex items-center gap-1.5">
                            <Landmark className="w-4 h-4 text-emerald-700" />
                            <span>Seller Receiving Account (Payout Details)</span>
                          </span>
                          <span className="text-[10px] text-[#8C8275]">Verified</span>
                        </div>

                        {payoutMethod === 'bank' && (
                          <div className="space-y-2 text-xs">
                            <div className="flex justify-between">
                              <span className="text-[#8C8275]">Bank Name:</span>
                              <strong className="text-[#2C2A26]">{sellerSettings.bankName || 'Not specified'}</strong>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#8C8275]">Beneficiary Name:</span>
                              <strong className="text-[#2C2A26]">{sellerSettings.bankAccountHolder || order.sellerName}</strong>
                            </div>
                            <div className="p-2.5 bg-white rounded-xl border border-[#E2DDD3] space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold uppercase text-[#8C8275]">24-Digit RIB / IBAN</span>
                                {(sellerSettings.bankRib || sellerSettings.bankIban) && (
                                  <button
                                    onClick={() => handleCopy(sellerSettings.bankRib || sellerSettings.bankIban || '', `iban-${order.id}`)}
                                    className="text-[10px] text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1"
                                  >
                                    {copiedField === `iban-${order.id}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                    <span>{copiedField === `iban-${order.id}` ? 'Copied!' : 'Copy RIB'}</span>
                                  </button>
                                )}
                              </div>
                              <span className={`font-mono font-bold text-xs block break-all ${(sellerSettings.bankRib || sellerSettings.bankIban) ? 'text-emerald-950 select-all' : 'text-[#8C8275] italic'}`}>
                                {sellerSettings.bankRib || sellerSettings.bankIban || 'Not provided by seller yet'}
                              </span>
                            </div>
                            {sellerSettings.bankSwift && (
                              <div className="flex justify-between">
                                <span className="text-[#8C8275]">SWIFT/BIC Code:</span>
                                <strong className="font-mono text-[#2C2A26]">{sellerSettings.bankSwift}</strong>
                              </div>
                            )}
                          </div>
                        )}

                        {payoutMethod === 'crypto' && (
                          <div className="space-y-2 text-xs">
                            <div className="p-2.5 bg-white rounded-xl border border-[#E2DDD3] space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold uppercase text-[#8C8275]">Crypto Wallet Address ({sellerSettings.cryptoNetwork || 'USDT TRC-20'})</span>
                                {sellerSettings.cryptoWalletAddress && (
                                  <button
                                    onClick={() => handleCopy(sellerSettings.cryptoWalletAddress || '', `wallet-${order.id}`)}
                                    className="text-[10px] text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1"
                                  >
                                    {copiedField === `wallet-${order.id}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                    <span>{copiedField === `wallet-${order.id}` ? 'Copied!' : 'Copy Address'}</span>
                                  </button>
                                )}
                              </div>
                              <span className={`font-mono font-bold text-xs block break-all ${sellerSettings.cryptoWalletAddress ? 'text-emerald-950 select-all' : 'text-[#8C8275] italic'}`}>
                                {sellerSettings.cryptoWalletAddress || 'Not provided by seller yet'}
                              </span>
                            </div>
                          </div>
                        )}

                        {payoutMethod === 'paypal' && (
                          <div className="p-2.5 bg-white rounded-xl border border-[#E2DDD3] space-y-1 text-xs">
                            <span className="text-[10px] font-bold uppercase text-[#8C8275]">PayPal Account</span>
                            <span className="font-mono font-bold text-xs text-[#2C2A26] block">
                              {sellerSettings.paypalEmail || order.sellerEmail}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Right: Financial Breakdown & Payout Execution Trigger */}
                      <div className="p-4 bg-[#FAF8F5] border border-[#E2DDD3] rounded-2xl space-y-3">
                        <div className="flex items-center justify-between border-b border-[#E2DDD3] pb-2 text-xs font-bold text-[#2C2A26]">
                          <span className="flex items-center gap-1.5">
                            <DollarSign className="w-4 h-4 text-emerald-700" />
                            <span>Financial Reconciliation</span>
                          </span>
                          <span className="text-[10px] text-emerald-800 font-bold">Platform Fee: {commissionPct}%</span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center bg-white p-2.5 rounded-xl border border-[#E2DDD3] text-xs">
                          <div>
                            <span className="text-[9px] text-[#8C8275] uppercase block font-bold">Gross Sale</span>
                            <span className="font-bold text-[#2C2A26]">{formatCurrency(grossPrice, order.currency || 'MAD')}</span>
                          </div>
                          <div className="border-x border-[#E2DDD3]">
                            <span className="text-[9px] text-[#8C8275] uppercase block font-bold">Fee ({commissionPct}%)</span>
                            <span className="font-bold text-rose-700">-{formatCurrency(feeAmount, order.currency || 'MAD')}</span>
                          </div>
                          <div>
                            <span className="text-[9px] text-emerald-800 uppercase block font-bold">Seller Net</span>
                            <span className="font-bold text-emerald-800">{formatCurrency(netPayoutAmount, order.currency || 'MAD')}</span>
                          </div>
                        </div>

                        {/* If already disbursed, show details */}
                        {isDisbursed ? (
                          <div className="p-3 bg-emerald-100/90 border border-emerald-300 rounded-xl text-xs space-y-1">
                            <div className="font-bold text-emerald-950 flex items-center gap-1">
                              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                              <span>Disbursed by Super Admin</span>
                            </div>
                            <p className="text-[11px] text-emerald-900">
                              Ref ID: <strong className="font-mono">{order.paymentReference}</strong> | Date: {order.payoutDisbursedAt ? new Date(order.payoutDisbursedAt).toLocaleString() : 'Recent'}
                            </p>
                            {order.payoutReceiptUrl && (
                              <a 
                                href={order.payoutReceiptUrl} 
                                target="_blank" 
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-900 underline mt-1"
                              >
                                <FileText className="w-3 h-3" />
                                <span>View Uploaded Bank Receipt</span>
                              </a>
                            )}
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              setSelectedPayoutOrder(order);
                              setTransferRef(order.paymentReference || `VIR-${order.id.toUpperCase()}`);
                            }}
                            className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-xs"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Open Payout Disbursement Form</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ADMIN SELLER PAYOUT DISBURSEMENT MODAL */}
      {selectedPayoutOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5 text-left font-sans">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-[#E2DDD3] pb-3">
              <div>
                <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
                  Disburse Escrow Funds to Seller (تسليم الأموال)
                </span>
                <h3 className="font-serif font-bold text-lg text-[#2C2A26]">
                  Disburse Payout: {selectedPayoutOrder.projectTitle}
                </h3>
              </div>
              <button
                onClick={() => setSelectedPayoutOrder(null)}
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-600 text-xs font-bold"
              >
                ✕
              </button>
            </div>

            {/* Financial Summary */}
            {(() => {
              const gross = selectedPayoutOrder.askingPrice || 0;
              const fee = Math.round(gross * (commissionPct / 100) * 100) / 100;
              const net = Math.round((gross - fee) * 100) / 100;
              const modalEmailKey = (selectedPayoutOrder.sellerEmail || '').toLowerCase().trim();
              const settings = selectedPayoutOrder.payoutDetails || livePayoutSettings[modalEmailKey] || getSellerPayoutSettings(selectedPayoutOrder.sellerEmail || '');
              const method = settings?.payoutMethod || 'bank';
              const modalRibOrIban = settings?.bankRib || settings?.bankIban || '';

              return (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-3 gap-2 text-center bg-[#FAF8F5] p-3 rounded-2xl border border-[#E2DDD3]">
                    <div>
                      <span className="text-[9px] font-bold text-[#8C8275] uppercase block">Sold Price</span>
                      <span className="font-bold text-[#2C2A26]">{formatCurrency(gross, selectedPayoutOrder.currency || 'MAD')}</span>
                    </div>
                    <div className="border-x border-[#E2DDD3]">
                      <span className="text-[9px] font-bold text-[#8C8275] uppercase block">Platform Fee ({commissionPct}%)</span>
                      <span className="font-bold text-rose-700">-{formatCurrency(fee, selectedPayoutOrder.currency || 'MAD')}</span>
                    </div>
                    <div>
                      <span className="text-[9px] font-bold text-emerald-800 uppercase block">Seller Net Payout</span>
                      <span className="font-serif font-extrabold text-sm text-emerald-800">{formatCurrency(net, selectedPayoutOrder.currency || 'MAD')}</span>
                    </div>
                  </div>

                  {/* Seller Payout Details Box */}
                  <div className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-950">
                      <span className="flex items-center gap-1.5">
                        <Landmark className="w-4 h-4 text-emerald-700" />
                        <span>Seller Target Account: {selectedPayoutOrder.sellerName}</span>
                      </span>
                    </div>

                    {method === 'bank' && (
                      <div className="text-[11px] space-y-1 text-emerald-900">
                        <p><strong>Bank:</strong> {settings.bankName || 'Not specified'}</p>
                        <p><strong>Beneficiary:</strong> {settings.bankAccountHolder || selectedPayoutOrder.sellerName}</p>
                        <div className="flex items-center justify-between bg-white p-2 rounded-lg border border-emerald-200">
                          <span className={`font-mono font-bold ${modalRibOrIban ? 'text-emerald-950 select-all' : 'text-[#8C8275] italic'}`}>
                            {modalRibOrIban || 'Not provided by seller yet'}
                          </span>
                          {modalRibOrIban && (
                            <button
                              onClick={() => handleCopy(modalRibOrIban, 'modal-iban')}
                              className="text-[10px] text-emerald-700 font-bold ml-2 underline shrink-0"
                            >
                              {copiedField === 'modal-iban' ? 'Copied!' : 'Copy RIB'}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {method === 'crypto' && (
                      <div className="text-[11px] space-y-1 text-emerald-900">
                        <p><strong>Network:</strong> {settings.cryptoNetwork || 'USDT TRC-20'}</p>
                        <div className="flex items-center justify-between bg-white p-2 rounded-lg border border-emerald-200">
                          <span className={`font-mono font-bold break-all ${settings.cryptoWalletAddress ? 'text-emerald-950 select-all' : 'text-[#8C8275] italic'}`}>
                            {settings.cryptoWalletAddress || 'Not provided by seller yet'}
                          </span>
                          {settings.cryptoWalletAddress && (
                            <button
                              onClick={() => handleCopy(settings.cryptoWalletAddress || '', 'modal-wallet')}
                              className="text-[10px] text-emerald-700 font-bold ml-2 underline shrink-0"
                            >
                              {copiedField === 'modal-wallet' ? 'Copied!' : 'Copy'}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {method === 'paypal' && (
                      <div className="text-[11px] text-emerald-900">
                        <p><strong>PayPal Email:</strong> {settings.paypalEmail || selectedPayoutOrder.sellerEmail}</p>
                      </div>
                    )}
                  </div>

                  {/* Form Inputs: Reference ID & Receipt */}
                  <div className="space-y-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-[#8C8275] uppercase block">
                        Bank Wire / Transfer Transaction Reference ID <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={transferRef}
                        onChange={(e) => setTransferRef(e.target.value)}
                        placeholder="e.g. VIR-CIH-2026-98124 or Crypto TxHash"
                        className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs p-3 font-mono text-[#2C2A26] focus:outline-none focus:border-stone-800"
                      />
                    </div>

                    {/* Receipt upload screenshot */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-[#8C8275] uppercase block">
                        Attach Bank Wire Transfer Receipt / Screenshot
                      </label>
                      <div className="flex items-center gap-3">
                        <label className="flex-1 border border-dashed border-[#E2DDD3] bg-[#FAF8F5] p-3 rounded-xl flex items-center justify-center gap-2 cursor-pointer hover:bg-stone-50 transition-all text-xs text-[#8C8275]">
                          <Receipt className="w-4 h-4 text-emerald-700" />
                          <span>Choose Receipt Image (PNG / JPG)</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onload = () => {
                                  setTransferReceiptImage(reader.result as string);
                                };
                                reader.readAsDataURL(file);
                              }
                            }}
                            className="hidden"
                          />
                        </label>

                        {transferReceiptImage && (
                          <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-[#E2DDD3] bg-stone-100 shrink-0">
                            <img src={transferReceiptImage} alt="Receipt Preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                            <button
                              type="button"
                              onClick={() => setTransferReceiptImage(null)}
                              className="absolute top-0 right-0 bg-black/60 text-white p-0.5 text-[8px]"
                            >
                              ✕
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2DDD3]">
              <button
                type="button"
                onClick={() => setSelectedPayoutOrder(null)}
                className="px-4 py-2.5 bg-[#F5F2EB] hover:bg-[#EAE4D9] text-[#2C2A26] text-xs font-bold rounded-xl transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecutePayout}
                disabled={isDisbursing}
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                <span>{isDisbursing ? 'Recording Payout...' : 'Confirm Payout Sent'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminSoldProjectsCountdown;

import React, { useState, useEffect } from 'react';
import { Package, Trash2, AlertTriangle, CheckCircle2, Clock, DollarSign } from 'lucide-react';
import { OrderTransaction } from '../../../types';
import { clearAllOrders } from '../../../services/deliveryStore';
import { getAdminKey } from '../../../services/adminService';
import { getClientAuthHeaders } from '../../../utils/auth';
import { dispatchCustomEvent } from '../../../utils/eventBus';

interface AdminOrdersTabProps {
  orders: OrderTransaction[];
  setOrders: (orders: OrderTransaction[]) => void;
  loadAdminData: () => void;
  formatCurrency: (val: number) => string;
  totalOrderValue: number;
  onNavigateToTab?: (tab: any) => void;
}

export const AdminOrdersTab: React.FC<AdminOrdersTabProps> = ({
  orders,
  setOrders,
  loadAdminData,
  formatCurrency,
  totalOrderValue,
  onNavigateToTab
}) => {
  const [isConfirmingClear, setIsConfirmingClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  // Real-time ticking for table timers
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const getCountdownString = (ord: OrderTransaction) => {
    if (ord.deliveryStatus === 'Completed' || ord.payoutStatus === 'Disbursed') {
      return { text: '✓ 48h Done', isDone: true };
    }
    if (ord.deliveryStatus === 'Disputed') {
      return { text: 'Frozen (Disputed)', isDone: false, isDisputed: true };
    }

    const createdMs = ord.createdAt ? new Date(ord.createdAt).getTime() : now;
    const expiresMs = ord.inspectionExpiresAt
      ? new Date(ord.inspectionExpiresAt).getTime()
      : createdMs + (48 * 60 * 60 * 1000);

    const diffMs = expiresMs - now;
    if (diffMs <= 0) {
      return { text: '48h Expired (Ready)', isDone: true };
    }

    const totalSecs = Math.floor(diffMs / 1000);
    const h = Math.floor(totalSecs / 3600);
    const m = Math.floor((totalSecs % 3600) / 60);
    const s = totalSecs % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');
    return { text: `${pad(h)}h ${pad(m)}m ${pad(s)}s`, isDone: false };
  };

  const handleClearAllOrders = async () => {
    setIsClearing(true);
    try {
      // 1. Clear from server & Supabase
      try {
        const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
        const adminKey = getAdminKey();
        if (adminKey && !headers['x-admin-key']) headers['x-admin-key'] = adminKey;
        await fetch('/api/orders/clear-all', {
          method: 'POST',
          headers,
          body: JSON.stringify({ adminSecret: adminKey || 'true' })
        });
      } catch (serverErr) {
        console.warn('Server orders clear warning:', serverErr);
      }

      // 2. Clear local storage
      clearAllOrders();

      // 3. Update state & refresh data
      setOrders([]);
      loadAdminData();
      dispatchCustomEvent('orders-updated');

      setIsConfirmingClear(false);
      setNotification('Order logs have been cleared successfully.');
      setTimeout(() => setNotification(null), 4000);
    } catch (err) {
      console.error('Clear orders error:', err);
      alert('An error occurred while clearing order records.');
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 space-y-6 shadow-sm relative">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed bottom-6 right-6 bg-[#2C2A26] text-white px-4 py-3 rounded-2xl shadow-xl z-50 flex items-center gap-2 border border-emerald-500/30 text-xs font-bold animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{notification}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD3] pb-4">
        <div>
          <h2 className="font-serif font-bold text-xl text-[#2C2A26]">Marketplace Orders & COD Log</h2>
          <p className="text-xs text-[#5D5A53]">All Cash-on-Delivery and prepaid purchase orders across SOUQVAB.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="px-3 py-1 bg-emerald-100 text-emerald-900 rounded-full text-xs font-bold border border-emerald-300">
            Total GMV: {formatCurrency(totalOrderValue)}
          </span>

          <div className="relative">
            <button
              onClick={() => setIsConfirmingClear(!isConfirmingClear)}
              className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-xl text-xs font-bold border border-red-200 transition-all flex items-center gap-1.5 shadow-xs active:translate-y-0.5"
              title="Clear Orders Log"
            >
              <Trash2 className="w-3.5 h-3.5 text-red-600" />
              <span>Clear Orders Log</span>
            </button>

            {/* Confirmation Box */}
            {isConfirmingClear && (
              <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-red-200 rounded-2xl shadow-xl p-4 z-50 animate-in fade-in slide-in-from-top-2">
                <div className="flex items-start gap-2.5 mb-3">
                  <div className="p-1.5 bg-red-100 text-red-700 rounded-lg shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[#2C2A26] mb-1">
                      Clear all order records?
                    </h4>
                    <p className="text-[11px] text-[#5D5A53] leading-relaxed">
                      Are you sure you want to completely clear the order log? All transactions will be permanently deleted.
                    </p>
                  </div>
                </div>

                <div className="flex gap-2 pt-1 border-t border-[#E2DDD3]">
                  <button
                    onClick={handleClearAllOrders}
                    disabled={isClearing}
                    className="flex-1 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-[11px] font-bold transition-colors disabled:opacity-50 shadow-xs"
                  >
                    {isClearing ? 'Clearing...' : 'Yes, Clear Log'}
                  </button>
                  <button
                    onClick={() => setIsConfirmingClear(false)}
                    className="flex-1 py-1.5 bg-[#F5F2EB] hover:bg-[#E2DDD3] text-[#5D5A53] rounded-xl text-[11px] font-bold transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {orders.length === 0 ? (
        <div className="p-12 text-center space-y-3 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl">
          <Package className="w-10 h-10 text-[#8C8275] mx-auto" />
          <h3 className="font-serif font-bold text-lg text-[#2C2A26]">No Orders Placed Yet</h3>
          <p className="text-xs text-[#5D5A53]">The orders registry is empty. New purchase orders will be logged here in real-time.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-[#2C2A26]">
            <thead className="bg-[#F5F2EB] border-b border-[#E2DDD3] text-[#8C8275] font-bold uppercase text-[10px]">
              <tr>
                <th className="p-3">Order ID</th>
                <th className="p-3">Product Title</th>
                <th className="p-3">Buyer</th>
                <th className="p-3">Seller</th>
                <th className="p-3">Amount</th>
                <th className="p-3">Shipping Status</th>
                <th className="p-3">48H Inspection Countdown</th>
                <th className="p-3 text-right">Seller Payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2DDD3]">
              {orders.map((ord) => {
                const timerInfo = getCountdownString(ord);
                const isDisbursed = ord.payoutStatus === 'Disbursed';

                return (
                  <tr key={ord.id} className="hover:bg-[#FDFCF9] transition-colors">
                    <td className="p-3 font-mono font-bold text-[#2C2A26]">#{ord?.id}</td>
                    <td className="p-3 font-bold text-[#2C2A26]">{ord?.projectTitle}</td>
                    <td className="p-3 text-[#5D5A53]">{ord?.buyerName}</td>
                    <td className="p-3 text-[#5D5A53]">{ord?.sellerName}</td>
                    <td className="p-3 font-serif font-bold text-[#2C2A26]">{formatCurrency(ord?.askingPrice || 0)}</td>
                    <td className="p-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        ord?.deliveryStatus === 'Completed' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' :
                        ord?.deliveryStatus === 'Disputed' ? 'bg-red-100 text-red-900 border-red-300' :
                        'bg-amber-100 text-amber-900 border-amber-300'
                      }`}>
                        {ord?.deliveryStatus || 'Pending'}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1.5 font-mono text-xs">
                        <Clock className={`w-3.5 h-3.5 ${timerInfo.isDone ? 'text-emerald-600' : 'text-amber-600 animate-spin'}`} style={{ animationDuration: '4s' }} />
                        <span className={`font-bold px-2 py-0.5 rounded-md ${
                          timerInfo.isDone 
                            ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                            : (timerInfo as any).isDisputed
                            ? 'bg-rose-50 text-rose-900 border border-rose-200'
                            : 'bg-amber-50 text-amber-900 border border-amber-200'
                        }`}>
                          {timerInfo.text}
                        </span>
                      </div>
                    </td>
                    <td className="p-3 text-right">
                      {isDisbursed ? (
                        <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-1 rounded-lg border border-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Disbursed</span>
                        </span>
                      ) : (
                        <button
                          onClick={() => onNavigateToTab ? onNavigateToTab('deliveries') : null}
                          className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[10px] font-bold transition-all inline-flex items-center gap-1 shadow-xs"
                        >
                          <DollarSign className="w-3 h-3" />
                          <span>Disburse</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

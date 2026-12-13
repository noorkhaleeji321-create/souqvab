import React, { useState, useEffect } from 'react';
import { 
  Search, 
  UserCheck, 
  Mail, 
  Calendar, 
  TrendingUp, 
  Layers, 
  CheckCircle2, 
  AlertTriangle, 
  X, 
  MapPin, 
  Star, 
  MessageSquare,
  ShieldAlert,
  Clock,
  UserX,
  Sparkles,
  DollarSign,
  Landmark,
  CreditCard,
  Copy,
  Check
} from 'lucide-react';
import { AdminSeller, SellerProject } from '../../types';
import { fetchAdminSellers, fetchAdminProjects, updateSellerStatusServer } from '../../services/adminService';
import { formatCurrency } from '../../utils/currency';

interface AdminSellersManagementProps {
  onRefreshStats?: () => void;
}

export const AdminSellersManagement: React.FC<AdminSellersManagementProps> = ({ onRefreshStats }) => {
  const [sellers, setSellers] = useState<AdminSeller[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [verificationFilter, setVerificationFilter] = useState<'All' | 'Verified' | 'Pending' | 'Unverified'>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Suspended'>('All');

  // Detail Drawer state
  const [selectedSeller, setSelectedSeller] = useState<AdminSeller | null>(null);
  const [sellerProjects, setSellerProjects] = useState<SellerProject[]>([]);

  // Suspend Dialog state
  const [suspendSellerId, setSuspendSellerId] = useState<string | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [submittingStatus, setSubmittingStatus] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyToClipboard = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 2500);
  };

  const [allAdminProjects, setAllAdminProjects] = useState<SellerProject[]>([]);

  useEffect(() => {
    loadSellers();
  }, []);

  const loadSellers = async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, projs] = await Promise.all([
        fetchAdminSellers(),
        fetchAdminProjects().catch(() => [] as SellerProject[])
      ]);
      setSellers(data);
      setAllAdminProjects(projs);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch sellers');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenProfile = async (seller: AdminSeller) => {
    setSelectedSeller(seller);
    const projs = allAdminProjects.length > 0 ? allAdminProjects : await fetchAdminProjects().catch(() => []);
    if (projs.length > 0 && allAdminProjects.length === 0) setAllAdminProjects(projs);
    const sellerEmailLower = (seller.email || '').toLowerCase().trim();
    const owns = projs.filter(p => {
      const ownerEmail = (p.ownerEmail || p.seller?.email || '').toLowerCase().trim();
      return (sellerEmailLower && ownerEmail === sellerEmailLower) || (p.seller?.id && p.seller.id === seller.id);
    });
    setSellerProjects(owns);
  };

  const handleStatusChange = async (sellerId: string, action: 'Activate' | 'Suspend', reason?: string) => {
    setSubmittingStatus(true);
    try {
      const res = await updateSellerStatusServer(sellerId, action, reason);
      if (res.success && res.seller) {
        // Update local state
        setSellers(prev => prev.map(s => s.id === sellerId ? res.seller! : s));
        if (selectedSeller?.id === sellerId) {
          setSelectedSeller(res.seller);
        }
        if (onRefreshStats) onRefreshStats();
        // Reset suspension dialog
        setSuspendSellerId(null);
        setSuspendReason('');
      } else {
        alert(res.message || 'Action failed');
      }
    } catch (err: any) {
      alert(err.message || 'Error executing action');
    } finally {
      setSubmittingStatus(false);
    }
  };

  const triggerSuspend = (sellerId: string) => {
    setSuspendSellerId(sellerId);
    setSuspendReason('');
  };

  // Filtered Sellers
  const filteredSellers = sellers.filter(s => {
    if (!s) return false;
    const query = searchQuery.toLowerCase().trim();
    const matchesSearch = 
      (s.name || '').toLowerCase().includes(query) || 
      (s.email || '').toLowerCase().includes(query) ||
      (s.id || '').toLowerCase().includes(query);
    
    const matchesVerification = verificationFilter === 'All' || s.verificationStatus === verificationFilter;
    const matchesStatus = statusFilter === 'All' || s.status === statusFilter;

    return matchesSearch && matchesVerification && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Search & Filter Toolbar */}
      <div className="bg-[#FAF8F5] border border-[#E2DDD3] p-4 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-4 shadow-sm">
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 text-[#8C8275] absolute left-3.5 top-3.5" />
          <input
            type="text"
            placeholder="Search sellers by store name, email, or ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white border border-[#E2DDD3] text-[#2C2A26] text-xs rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-[#2C2A26] transition-all font-semibold placeholder-[#8C8275]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-[#8C8275] uppercase tracking-wider">KYC Verification:</span>
            <select
              value={verificationFilter}
              onChange={(e) => setVerificationFilter(e.target.value as any)}
              className="bg-white border border-[#E2DDD3] text-[#2C2A26] text-xs rounded-xl py-2 px-3 font-bold focus:outline-none focus:border-[#2C2A26]"
            >
              <option value="All">All Verification</option>
              <option value="Verified">Verified Only</option>
              <option value="Pending">Pending KYC</option>
              <option value="Unverified">Unverified</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-[#8C8275] uppercase tracking-wider">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="bg-white border border-[#E2DDD3] text-[#2C2A26] text-xs rounded-xl py-2 px-3 font-bold focus:outline-none focus:border-[#2C2A26]"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>

          <button 
            onClick={loadSellers}
            className="p-2.5 bg-white border border-[#E2DDD3] hover:bg-[#F5F2EB] rounded-xl text-[#2C2A26] transition-all text-xs font-bold"
            title="Reload Sellers"
          >
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-20 text-center space-y-3 bg-white border border-[#E2DDD3] rounded-3xl">
          <div className="w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-[#5D5A53] font-bold">Fetching verified merchant credentials...</p>
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 text-red-950 p-6 rounded-3xl text-center space-y-2">
          <AlertTriangle className="w-8 h-8 text-red-600 mx-auto" />
          <h4 className="font-serif font-bold text-base">Database Connection Fault</h4>
          <p className="text-xs text-red-800">{error}</p>
          <button onClick={loadSellers} className="mt-2 px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold">
            Retry Connection
          </button>
        </div>
      ) : filteredSellers.length === 0 ? (
        <div className="bg-white border border-[#E2DDD3] rounded-3xl p-16 text-center space-y-3">
          <UserCheck className="w-10 h-10 text-[#8C8275] mx-auto opacity-50" />
          <h3 className="font-serif font-bold text-lg text-[#2C2A26]">No Sellers Found</h3>
          <p className="text-xs text-[#5D5A53]">No seller accounts match your search parameters.</p>
        </div>
      ) : (
        <div className="bg-white border border-[#E2DDD3] rounded-3xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#2C2A26]">
              <thead className="bg-[#F5F2EB] border-b border-[#E2DDD3] text-[#8C8275] font-bold uppercase text-[10px]">
                <tr>
                  <th className="p-4">Seller Store Details</th>
                  <th className="p-4">Bank / Payout Info</th>
                  <th className="p-4 text-center">Products</th>
                  <th className="p-4 text-center">Live</th>
                  <th className="p-4 text-center">Sold</th>
                  <th className="p-4 text-right">Total Sales</th>
                  <th className="p-4">KYC State</th>
                  <th className="p-4">Account Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD3]">
                {filteredSellers.map((seller) => (
                  <tr key={seller.id} className="hover:bg-[#FDFCF9] transition-all">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        {seller.avatar ? (
                          <img 
                            src={seller.avatar} 
                            alt={seller.name} 
                            className="w-9 h-9 rounded-full object-cover border border-[#E2DDD3]"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#E2DDD3] text-[#2C2A26] flex items-center justify-center font-bold text-xs uppercase">
                            {seller.name.substring(0, 2)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h4 className="font-bold text-xs text-[#2C2A26] truncate">{seller.name}</h4>
                          <span className="text-[11px] text-[#5D5A53] block truncate">{seller.email}</span>
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      {seller.payoutSettings ? (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 font-bold text-[11px] text-[#2C2A26]">
                            {seller.payoutSettings.payoutMethod === 'bank' ? (
                              <>
                                <Landmark className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                                <span className="truncate max-w-[120px]">{seller.payoutSettings.bankName || 'Bank Wire'}</span>
                              </>
                            ) : (
                              <>
                                <CreditCard className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                                <span>PayPal</span>
                              </>
                            )}
                          </div>
                          {seller.payoutSettings.payoutMethod === 'bank' && seller.payoutSettings.bankRib && (
                            <span className="text-[10px] font-mono text-emerald-800 font-semibold block bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded w-fit">
                              RIB: ...{seller.payoutSettings.bankRib.slice(-6)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-[#8C8275] italic">Not submitted</span>
                      )}
                    </td>
                    <td className="p-4 text-center font-bold text-[#2C2A26]">
                      {seller.projectsCount}
                    </td>
                    <td className="p-4 text-center">
                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 rounded font-bold text-[11px]">
                        {seller.approvedProjectsCount}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      <span className="px-2 py-0.5 bg-blue-50 text-blue-800 rounded font-bold text-[11px]">
                        {seller.soldProjectsCount}
                      </span>
                    </td>
                    <td className="p-4 text-right font-serif font-bold text-[#2C2A26] text-sm">
                      {formatCurrency(seller.totalSales || 0, 'MAD')}
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                        seller.verificationStatus === 'Verified' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                        seller.verificationStatus === 'Pending' ? 'bg-amber-50 text-amber-800 border-amber-300' :
                        'bg-stone-50 text-stone-700 border-stone-200'
                      }`}>
                        {seller.verificationStatus}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        seller.status === 'Active' 
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-300' 
                          : 'bg-rose-50 text-rose-900 border-rose-300'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${seller.status === 'Active' ? 'bg-emerald-600' : 'bg-rose-600'}`} />
                        {seller.status}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleOpenProfile(seller)}
                          className="px-2.5 py-1.5 bg-[#F5F2EB] hover:bg-[#EAE5D9] text-[#2C2A26] text-[11px] font-bold rounded-lg transition-all"
                        >
                          View Profile
                        </button>
                        
                        {seller.status === 'Active' ? (
                          <button
                            onClick={() => triggerSuspend(seller.id)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 hover:text-rose-900 rounded-lg transition-all"
                            title="Suspend Seller Merchant"
                          >
                            <UserX className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            onClick={() => handleStatusChange(seller.id, 'Activate')}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-900 rounded-lg transition-all"
                            title="Reactivate Merchant"
                          >
                            <UserCheck className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUSPENSION REASON MODAL */}
      {suspendSellerId && (
        <div className="fixed inset-0 bg-[#2C2A26]/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2DDD3] w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-800">
                <ShieldAlert className="w-5 h-5 text-rose-600" />
                <h3 className="font-serif font-bold text-lg text-[#2C2A26]">Suspend Seller Account</h3>
              </div>
              <button 
                onClick={() => setSuspendSellerId(null)}
                className="p-1 hover:bg-[#F5F2EB] rounded-lg text-[#8C8275]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#5D5A53]">
              You are about to suspend this seller account. Suspended sellers' product listings will be hidden, and they won't be able to add new products or receive payouts.
            </p>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider block">
                Suspension Reason <span className="text-rose-600">*</span>
              </label>
              <textarea
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Specify the exact marketplace policy violation or reason..."
                className="w-full bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs p-3 focus:outline-none focus:border-rose-600 min-h-[100px] text-[#2C2A26] font-semibold"
                required
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {['Listing counterfeit or prohibited physical goods.', 'Repeated unfulfilled COD or shipping delays.', 'Misleading product condition or fake photos.', 'Poor buyer communication response rates.'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSuspendReason(preset)}
                    className="px-2 py-1 bg-[#F5F2EB] hover:bg-[#EAE5D9] text-[#2C2A26] text-[10px] rounded font-semibold"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setSuspendSellerId(null)}
                className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={() => handleStatusChange(suspendSellerId, 'Suspend', suspendReason)}
                disabled={submittingStatus || suspendReason.trim().length < 3}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-2"
              >
                {submittingStatus ? 'Suspending...' : 'Suspend Merchant'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SELLER PROFILE DETAIL MODAL */}
      {selectedSeller && (
        <div className="fixed inset-0 bg-[#2C2A26]/80 backdrop-blur-sm z-40 flex items-center justify-end">
          <div className="bg-[#FDFCF9] border-l border-[#E2DDD3] w-full max-w-lg h-full p-6 shadow-2xl overflow-y-auto space-y-6 flex flex-col animate-in slide-in-from-right duration-200">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#E2DDD3] pb-4">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-purple-600" />
                <h3 className="font-serif font-bold text-lg text-[#2C2A26]">Seller Store Details</h3>
              </div>
              <button 
                onClick={() => setSelectedSeller(null)}
                className="p-1.5 hover:bg-[#F5F2EB] rounded-xl text-[#8C8275]"
              >
                <X className="w-5.5 h-5.5" />
              </button>
            </div>

            {/* Profile Hero Card */}
            <div className="bg-white border border-[#E2DDD3] p-4 rounded-3xl flex gap-4">
              {selectedSeller.avatar ? (
                <img 
                  src={selectedSeller.avatar} 
                  alt={selectedSeller.name} 
                  className="w-16 h-16 rounded-2xl object-cover border border-[#E2DDD3] shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-[#E2DDD3] text-[#2C2A26] flex items-center justify-center font-bold text-xl shrink-0 uppercase">
                  {selectedSeller.name.substring(0, 2)}
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <h4 className="font-serif font-bold text-base text-[#2C2A26] flex items-center gap-2">
                  {selectedSeller.name}
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                    selectedSeller.status === 'Active' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' : 'bg-rose-100 text-rose-900 border-rose-300'
                  }`}>
                    {selectedSeller.status}
                  </span>
                </h4>
                <p className="text-xs text-[#5D5A53] flex items-center gap-1.5 font-semibold">
                  <Mail className="w-3.5 h-3.5" />
                  {selectedSeller.email}
                </p>
                {selectedSeller.location && (
                  <p className="text-[11px] text-[#8C8275] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    {selectedSeller.location}
                  </p>
                )}
              </div>
            </div>

            {/* Merchant bio */}
            {selectedSeller.bio && (
              <div className="space-y-1.5">
                <h5 className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider">Merchant Biography</h5>
                <p className="text-xs text-[#2C2A26] bg-white border border-[#E2DDD3] p-3 rounded-2xl leading-relaxed italic">
                  "{selectedSeller.bio}"
                </p>
              </div>
            )}

            {/* KYC Notice if Suspended */}
            {selectedSeller.status === 'Suspended' && (
              <div className="bg-rose-50 border border-rose-200 p-4 rounded-2xl space-y-1">
                <div className="flex items-center gap-2 text-rose-900 font-bold text-xs">
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  <span>Administrative Suspension Notice</span>
                </div>
                <p className="text-xs text-rose-800 font-semibold pl-6">
                  Reason: {selectedSeller.suspensionReason || 'No explicit reason specified.'}
                </p>
              </div>
            )}

            {/* Seller KPI Scores */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#FAF8F5] border border-[#E2DDD3] p-3 rounded-2xl space-y-1 flex flex-col justify-between">
                <span className="text-[9px] font-bold text-[#8C8275] uppercase tracking-wider block">Merchant Rating</span>
                <span className="text-sm font-bold text-[#2C2A26] block flex items-center gap-1">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                  {selectedSeller.rating ? selectedSeller.rating.toFixed(1) : '5.0'} / 5.0
                </span>
              </div>
              <div className="bg-[#FAF8F5] border border-[#E2DDD3] p-3 rounded-2xl space-y-1 flex flex-col justify-between">
                <span className="text-[9px] font-bold text-[#8C8275] uppercase tracking-wider block">Response SLA</span>
                <span className="text-xs font-bold text-[#2C2A26] block flex items-center gap-1">
                  <MessageSquare className="w-4 h-4 text-blue-500" />
                  {selectedSeller.responseRate || '100%'}
                </span>
              </div>
            </div>

            {/* Performance metrics */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-white border border-[#E2DDD3] p-3 rounded-2xl text-center space-y-1">
                <span className="text-[8px] font-bold text-[#8C8275] uppercase tracking-wider block">Total Submissions</span>
                <span className="text-base font-bold text-[#2C2A26] block flex items-center justify-center gap-1.5">
                  <Layers className="w-4 h-4 text-purple-600" />
                  {selectedSeller.projectsCount}
                </span>
              </div>
              <div className="bg-white border border-[#E2DDD3] p-3 rounded-2xl text-center space-y-1">
                <span className="text-[8px] font-bold text-[#8C8275] uppercase tracking-wider block">Approved & Live</span>
                <span className="text-base font-bold text-emerald-700 block flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  {selectedSeller.approvedProjectsCount}
                </span>
              </div>
              <div className="bg-white border border-[#E2DDD3] p-3 rounded-2xl text-center space-y-1">
                <span className="text-[8px] font-bold text-[#8C8275] uppercase tracking-wider block">Sold Count</span>
                <span className="text-base font-bold text-blue-700 block flex items-center justify-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-blue-600" />
                  {selectedSeller.soldProjectsCount}
                </span>
              </div>
            </div>

            {/* Total Financial Sales block */}
            <div className="bg-[#2C2A26] text-[#F5F2EB] p-4 rounded-3xl flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider">Store Sales Volume (GMV)</span>
                <span className="text-xs text-amber-100/70 block">Total gross sales processed on SOUQVAB.</span>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xl font-serif font-bold text-amber-300 block flex items-center justify-end">
                  {formatCurrency(selectedSeller.totalSales || 0, 'MAD')}
                </span>
              </div>
            </div>

            {/* Verified Banking & Payout Information */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h5 className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-amber-800" />
                  <span>Verified Banking & Payout Details (بيانات الحساب البنكي)</span>
                </h5>
                <span className="text-[9px] bg-emerald-50 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-full font-bold">
                  Supabase Synced
                </span>
              </div>

              {selectedSeller.payoutSettings ? (
                <div className="bg-white border border-[#E2DDD3] p-4 rounded-3xl space-y-3 shadow-sm">
                  <div className="flex items-center justify-between border-b border-[#E2DDD3] pb-2 text-xs font-bold text-[#2C2A26]">
                    <span className="flex items-center gap-1.5">
                      {selectedSeller.payoutSettings.payoutMethod === 'bank' ? '🏦 Moroccan & International Bank Wire' : '💳 PayPal Account'}
                    </span>
                    <span className="text-[10px] text-[#8C8275] font-normal">
                      Updated: {selectedSeller.payoutSettings.updatedAt ? new Date(selectedSeller.payoutSettings.updatedAt).toLocaleDateString() : 'Active'}
                    </span>
                  </div>

                  {selectedSeller.payoutSettings.payoutMethod === 'bank' ? (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl">
                          <span className="text-[9px] font-bold text-[#8C8275] block">Bank Name (اسم البنك)</span>
                          <span className="font-bold text-[#2C2A26] text-xs">{selectedSeller.payoutSettings.bankName || 'Not specified'}</span>
                        </div>
                        <div className="p-2.5 bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl">
                          <span className="text-[9px] font-bold text-[#8C8275] block">Beneficiary (صاحب الحساب)</span>
                          <span className="font-bold text-[#2C2A26] text-xs truncate block">{selectedSeller.payoutSettings.bankAccountHolder || selectedSeller.name}</span>
                        </div>
                      </div>

                      {/* Moroccan 24-digit RIB card */}
                      <div className="p-3 bg-amber-50/70 border-2 border-amber-300/80 rounded-2xl space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-amber-950 uppercase">
                            Bank RIB (24 Digits - رقم الحساب البنكي بالمغرب)
                          </span>
                          {selectedSeller.payoutSettings.bankRib && (
                            <button
                              type="button"
                              onClick={() => copyToClipboard(selectedSeller.payoutSettings!.bankRib!, 'drawer-rib')}
                              className="px-2 py-0.5 bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-2xs"
                            >
                              {copiedField === 'drawer-rib' ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span className="text-emerald-700">Copied!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3 text-amber-800" />
                                  <span>Copy RIB</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                        <div className="p-2 bg-white border border-amber-200 rounded-xl font-mono text-xs font-bold text-[#2C2A26] tracking-wider break-all select-all">
                          {selectedSeller.payoutSettings.bankRib || 'No RIB entered by seller'}
                        </div>
                        <p className="text-[10px] text-amber-900/80">
                          Transfer directly to this 24-digit RIB after the 48-hour inspection period.
                        </p>
                      </div>

                      {selectedSeller.payoutSettings.bankIban && (
                        <div className="p-2 bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl flex items-center justify-between text-xs">
                          <div className="min-w-0">
                            <span className="text-[9px] font-bold text-[#8C8275] block">IBAN</span>
                            <span className="font-mono text-[11px] font-bold text-[#2C2A26] truncate block">{selectedSeller.payoutSettings.bankIban}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(selectedSeller.payoutSettings!.bankIban!, 'drawer-iban')}
                            className="p-1 hover:bg-stone-200 rounded text-[#8C8275]"
                          >
                            {copiedField === 'drawer-iban' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-2xl space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-blue-900 uppercase">PayPal Email Address</span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(selectedSeller.payoutSettings?.paypalEmail || selectedSeller.email, 'drawer-paypal')}
                          className="px-2 py-0.5 bg-white hover:bg-blue-100 border border-blue-300 text-blue-900 rounded-lg text-[10px] font-bold flex items-center gap-1"
                        >
                          {copiedField === 'drawer-paypal' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700">Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-blue-800" />
                              <span>Copy Email</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="p-2 bg-white border border-blue-200 rounded-xl font-mono text-xs font-bold text-[#2C2A26]">
                        {selectedSeller.payoutSettings.paypalEmail || selectedSeller.email}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3 bg-amber-50/50 border border-dashed border-amber-200 rounded-2xl text-xs text-amber-900 flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>لم يقم البائع بعد بتسجيل بيانات حسابه البنكي (RIB) في لوحة التحكم الخاصة به.</span>
                </div>
              )}
            </div>

            {/* List of Products Owned by Seller */}
            <div className="space-y-2.5">
              <h5 className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider flex items-center justify-between">
                <span>Store Product Listings ({sellerProjects.length})</span>
                <span className="text-[9px] font-semibold text-purple-600">SOUQVAB Storefront</span>
              </h5>
              {sellerProjects.length === 0 ? (
                <div className="bg-white border border-dashed border-[#E2DDD3] p-6 rounded-2xl text-center text-xs text-[#8C8275]">
                  This seller store has not listed any products yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {sellerProjects.map(proj => (
                    <div key={proj.id} className="bg-white border border-[#E2DDD3] p-3 rounded-2xl flex items-center justify-between text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-[#2C2A26] truncate">{proj.title}</p>
                        <p className="text-[10px] text-[#8C8275] uppercase font-semibold">
                          {proj.category} • {proj.condition || 'Used'} • {formatCurrency(proj.askingPrice || 0, proj.currency || 'MAD')}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                        proj.sellerStatus === 'Approved' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                        proj.sellerStatus === 'Pending Review' ? 'bg-amber-50 text-amber-800 border-amber-300' :
                        'bg-stone-50 text-stone-700 border-stone-200'
                      }`}>
                        {proj.sellerStatus}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Audit / Onboarding Dates */}
            <div className="space-y-2 border-t border-[#E2DDD3] pt-4">
              <h5 className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider font-sans">Merchant Verification Telemetry</h5>
              <div className="bg-[#F5F2EB] p-3 rounded-2xl space-y-1.5 text-[11px] text-[#5D5A53] font-sans">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#8C8275]" />
                  <span>Onboarded to platform: <strong className="text-[#2C2A26]">{selectedSeller.registrationDate}</strong></span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-purple-500" />
                  <span>KYC Level: <strong className="text-emerald-700">{selectedSeller.verificationStatus === 'Verified' ? 'Document & Business Entity Verified' : 'Standard Unverified Profile'}</strong></span>
                </div>
              </div>
            </div>

            {/* Administrative Action Bottom Row */}
            <div className="mt-auto pt-4 border-t border-[#E2DDD3] flex items-center gap-2">
              {selectedSeller.status === 'Active' ? (
                <button
                  onClick={() => {
                    triggerSuspend(selectedSeller.id);
                  }}
                  className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                >
                  <UserX className="w-4 h-4" />
                  Suspend Seller Store
                </button>
              ) : (
                <button
                  onClick={() => handleStatusChange(selectedSeller.id, 'Activate')}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                >
                  <UserCheck className="w-4 h-4" />
                  Reactivate Seller Store
                </button>
              )}
              <button
                onClick={() => setSelectedSeller(null)}
                className="w-full py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all"
              >
                Dismiss Details
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};

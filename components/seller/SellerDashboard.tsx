import React, { useState, useEffect, useMemo } from 'react';
import { 
  getStoredSellerProjects, 
  syncSellerProjectsWithServer,
  deleteSellerProject, 
  deleteAllUserSellerProjects,
  simulateAdminApproval, 
  toPublicListing,
  getCurrentLoggedInEmail,
  getSellerPayoutSettings,
  fetchSellerPayoutSettings,
  saveSellerPayoutSettings,
  getSellerStoreProfile,
  fetchSellerStoreProfile,
  saveSellerStoreProfile
} from '../../services/sellerStore';
import { getCurrentSupabaseUser, saveProjectToSupabase, useCommissionPercentage, fetchUserProfile, saveUserProfile, UserProfileData, uploadTempFileToSupabaseStorage, toSupabaseUUID } from '../../services/supabaseService';
import { SellerProject, Listing, SellerPayoutSettings, StoreProfile, OrderTransaction } from '../../types';
import { MOROCCAN_CITIES } from '../../data/mockListings';
import { formatCurrency } from '../../utils/currency';
import SellerSidebar, { SellerTab } from './SellerSidebar';
import SellerOverview from './SellerOverview';
import ProjectTable from './ProjectTable';
import ProjectForm from './ProjectForm';
import ProjectPreview from './ProjectPreview';
import SellerDeliveryCenter from '../delivery/SellerDeliveryCenter';
import { getStoredOrders, fetchServerOrders } from '../../services/deliveryStore';
import { BuyerMessagesPage } from '../BuyerSubPages';
import { 
  DollarSign, 
  Users, 
  Handshake, 
  Check, 
  X, 
  UploadCloud, 
  HardDrive, 
  Trash2, 
  CheckCircle, 
  CreditCard, 
  ArrowUpRight, 
  Clock, 
  FileCheck,
  MapPin,
  TrendingUp,
  BarChart2,
  Mail,
  User,
  ShieldCheck,
  AlertCircle,
  FileText,
  Lock,
  Layers,
  Globe,
  Sparkles,
  Landmark,
  Store,
  Package,
  Tag,
  Edit3,
  ExternalLink,
  Plus
} from 'lucide-react';

interface SellerDashboardProps {
  onBackToMarketplace: () => void;
  onViewPublicListing?: (listing: Listing) => void;
  initialSubTab?: string;
  projectId?: string;
}

export const SellerDashboard: React.FC<SellerDashboardProps> = ({
  onBackToMarketplace,
  onViewPublicListing,
  initialSubTab = 'overview',
  projectId
}) => {
  const [activeTab, setActiveTab] = useState<any>('dashboard');

  useEffect(() => {
    if (initialSubTab) {
      const cleanTab = initialSubTab.replace('vendor-', '');
      if (cleanTab === 'overview' || cleanTab === 'dashboard') {
        setActiveTab('dashboard');
      } else if (cleanTab === 'store') {
        setActiveTab('store');
      } else if (cleanTab === 'projects') {
        setActiveTab('my-projects');
      } else if (cleanTab === 'sell') {
        setActiveTab('add-project');
      } else if (cleanTab === 'delivery') {
        setActiveTab('deliveries');
      } else if (cleanTab === 'files-vault') {
        setActiveTab('store');
      } else {
        setActiveTab(cleanTab);
      }
      setEditingProjectId(null);
      setPreviewingProject(null);
    }
  }, [initialSubTab]);

  const [sellerProjects, setSellerProjects] = useState<SellerProject[]>([]);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(projectId || null);
  const [previewingProject, setPreviewingProject] = useState<SellerProject | null>(null);
  const commissionPct = useCommissionPercentage();

  // --- INTERACTIVE SUB-TABS EXTRA DATA STATES ---
  // Offers List State
  const [offers, setOffers] = useState<any[]>([]);

  // Files List State
  const [vaultFiles, setVaultFiles] = useState<any[]>([]);

  // Earnings Summary & Withdraw requests
  const [earningsWithdrawals, setEarningsWithdrawals] = useState<any[]>([]);

  // Profile Account settings state
  const [profileForm, setProfileForm] = useState({
    name: '',
    storeName: '',
    email: '',
    location: '',
    bio: '',
    photoUrl: '',
    avatarUrl: '',
    payoutAddress: '',
    notifOffer: true,
    notifStatus: true
  });

  const [savingAccount, setSavingAccount] = useState(false);
  const [showAccountToast, setShowAccountToast] = useState(false);
  const [avatarUploadError, setAvatarUploadError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [newFileName, setNewFileName] = useState('');
  const [withdrawalAmount, setWithdrawalAmount] = useState('');
  const [withdrawStatus, setWithdrawStatus] = useState<string | null>(null);
  const [currentUserEmail, setCurrentUserEmail] = useState<string>('');
  const [projectToDelete, setProjectToDelete] = useState<SellerProject | null>(null);
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);

  const [payoutSettings, setPayoutSettings] = useState<SellerPayoutSettings>({
    payoutMethod: 'bank',
    bankName: '',
    bankSwift: '',
    bankIban: '',
    bankAccountHolder: '',
    paypalEmail: '',
    cryptoWalletAddress: '',
    cryptoNetwork: 'ERC-20',
    updatedAt: ''
  });

  const [savingPayout, setSavingPayout] = useState(false);
  const [showPayoutToast, setShowPayoutToast] = useState(false);
  const [sellerOrders, setSellerOrders] = useState<OrderTransaction[]>([]);
  const [selectedDeliveryOrderId, setSelectedDeliveryOrderId] = useState<string | null>(null);
  const [storeForm, setStoreForm] = useState<StoreProfile>(() => getSellerStoreProfile(getCurrentLoggedInEmail()));
  const [savingStore, setSavingStore] = useState(false);
  const [storeSavedToast, setStoreSavedToast] = useState(false);
  const [deliveryZonesText, setDeliveryZonesText] = useState<string>(() => (getSellerStoreProfile(getCurrentLoggedInEmail()).deliveryZones || []).join(', '));

  // Load seller projects strictly for active account on mount / update
  const reloadProjects = () => {
    const email = getCurrentLoggedInEmail();
    setCurrentUserEmail(email);
    const list = getStoredSellerProjects(email);
    setSellerProjects(list);

    // Load orders strictly belonging to this seller (matching email, id, or listing UUID)
    const allOrders = getStoredOrders();
    const myProjIds = new Set<string>();
    list.forEach((p) => {
      if (p?.id) {
        myProjIds.add(String(p.id));
        myProjIds.add(toSupabaseUUID(String(p.id)));
      }
    });
    const curEmail = (email || '').toLowerCase().trim();

    const matched = allOrders.filter(o => {
      if (!curEmail || curEmail === 'guest@aiwebcrafter.local') return false;
      const sEmail = (o.sellerEmail || '').toLowerCase().trim();
      const sId = (o.sellerId || '').toLowerCase().trim();

      if (sEmail && sEmail === curEmail) return true;
      if (sId && sId === curEmail) return true;
      if (o.projectId && (myProjIds.has(String(o.projectId)) || myProjIds.has(toSupabaseUUID(String(o.projectId))))) return true;
      return false;
    });
    setSellerOrders(matched);
  };

  // Load payout settings, store profile, server products, and server orders on mount
  useEffect(() => {
    const email = getCurrentLoggedInEmail();
    if (email) {
      setPayoutSettings(getSellerPayoutSettings(email));
      fetchSellerPayoutSettings(email).then(settings => {
        if (settings) {
          setPayoutSettings(settings);
        }
      });

      syncSellerProjectsWithServer(email).then(() => {
        reloadProjects();
      }).catch(() => {});

      fetchServerOrders(email).then(() => {
        reloadProjects();
      }).catch(() => {});

      // Load profile info from Supabase & Storage
      fetchUserProfile(email).then(prof => {
        if (prof) {
          setProfileForm(prev => ({
            ...prev,
            name: prof.fullName || prof.name || prev.name,
            storeName: prof.storeName || `${prof.name || 'Merchant'}'s Store`,
            email: prof.email || email,
            location: prof.location || 'Casablanca, Morocco',
            bio: prof.bio || prev.bio,
            photoUrl: prof.photoUrl || prof.avatarUrl || '',
            avatarUrl: prof.photoUrl || prof.avatarUrl || ''
          }));
        }
      }).catch(() => {});
      const latestStore = getSellerStoreProfile(email);
      setStoreForm(latestStore);
      setDeliveryZonesText((latestStore.deliveryZones || []).join(', '));

      fetchSellerStoreProfile(email).then((remoteStore) => {
        if (remoteStore) {
          setStoreForm(remoteStore);
          setDeliveryZonesText((remoteStore.deliveryZones || []).join(', '));
          setProfileForm(prev => ({
            ...prev,
            storeName: remoteStore.storeName || prev.storeName
          }));
        }
      }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    const handleProfileSync = () => {
      const email = getCurrentLoggedInEmail();
      fetchUserProfile(email).then(prof => {
        if (prof) {
          setProfileForm(prev => ({
            ...prev,
            name: prof.fullName || prof.name || prev.name,
            storeName: prof.storeName || prev.storeName,
            email: prof.email || prev.email,
            location: prof.location || prev.location,
            bio: prof.bio || prev.bio,
            photoUrl: prof.photoUrl || prof.avatarUrl || prev.photoUrl,
            avatarUrl: prof.photoUrl || prof.avatarUrl || prev.avatarUrl
          }));
        }
      });
    };
    window.addEventListener('profile-updated', handleProfileSync);
    return () => {
      window.removeEventListener('profile-updated', handleProfileSync);
    };
  }, []);

  useEffect(() => {
    reloadProjects();
    const handleStoreRefresh = () => {
      const email = getCurrentLoggedInEmail();
      if (email) {
        const latestStore = getSellerStoreProfile(email);
        setStoreForm(latestStore);
        setDeliveryZonesText((latestStore.deliveryZones || []).join(', '));
      }
      reloadProjects();
    };
    const handleSwitchTab = (e: any) => {
      if (e.detail) setActiveTab(e.detail);
    };
    window.addEventListener('orders-updated', reloadProjects);
    window.addEventListener('projects_updated', reloadProjects);
    window.addEventListener('aiwebcrafter_projects_updated', reloadProjects);
    window.addEventListener('seller-projects-updated', reloadProjects);
    window.addEventListener('souqvab_store_updated', handleStoreRefresh);
    window.addEventListener('switch-seller-tab', handleSwitchTab);
    return () => {
      window.removeEventListener('orders-updated', reloadProjects);
      window.removeEventListener('projects_updated', reloadProjects);
      window.removeEventListener('aiwebcrafter_projects_updated', reloadProjects);
      window.removeEventListener('seller-projects-updated', reloadProjects);
      window.removeEventListener('souqvab_store_updated', handleStoreRefresh);
      window.removeEventListener('switch-seller-tab', handleSwitchTab);
    };
  }, []);

  // Real Seller Financials & Analytics derived from live sellerProjects + sellerOrders
  const sellerFinancials = useMemo(() => {
    const validOrders = (sellerOrders || []).filter((o) => o && o.deliveryStatus !== 'Refunded');
    const completed = validOrders.filter((o) => o.deliveryStatus === 'Completed');
    const locked = validOrders.filter(
      (o) =>
        o.deliveryStatus === 'Delivery Pending' ||
        o.deliveryStatus === 'Payment Confirmed' ||
        o.deliveryStatus === 'Buyer Inspection' ||
        o.deliveryStatus === 'Delivered' ||
        o.deliveryStatus === 'Disputed'
    );

    const calcNet = (ord: OrderTransaction) =>
      ord.netSellerAmount !== undefined
        ? Number(ord.netSellerAmount)
        : Math.round((ord.askingPrice || 0) * (1 - commissionPct / 100) * 100) / 100;

    const netRevenue = Math.round(completed.reduce((sum, o) => sum + calcNet(o), 0) * 100) / 100;
    const withdrawnAmount = Math.round(
      completed
        .filter((o) => o.payoutStatus === 'Disbursed')
        .reduce((sum, o) => sum + calcNet(o), 0) * 100
    ) / 100;
    const pendingWithdrawalsSum = (earningsWithdrawals || [])
      .filter((w) => w.status === 'In Progress')
      .reduce((sum, w) => sum + Number(w.amount || 0), 0);
    const availableToWithdraw = Math.max(0, Math.round((netRevenue - withdrawnAmount - pendingWithdrawalsSum) * 100) / 100);
    const lockedInEscrow = Math.round(locked.reduce((sum, o) => sum + calcNet(o), 0) * 100) / 100;

    const orderPayoutRows = completed.map((o) => ({
      id: o.paymentReference || `ORD-${o.id}`,
      method: o.payoutStatus === 'Disbursed'
        ? (payoutSettings.payoutMethod === 'paypal' ? 'PayPal Transfer' : 'Bank Wire (RIB)')
        : (o.paymentGateway === 'cod' ? 'COD Settlement' : 'Escrow Payout'),
      date: (o.payoutDisbursedAt || o.updatedAt || o.createdAt || '').split('T')[0] || 'Recent',
      amount: calcNet(o),
      currency: o.currency || 'MAD',
      status: o.payoutStatus === 'Disbursed' ? 'Completed' : 'Pending'
    }));

    return {
      netRevenue,
      withdrawnAmount,
      availableToWithdraw,
      lockedInEscrow,
      payoutHistory: [...(earningsWithdrawals || []), ...orderPayoutRows]
    };
  }, [sellerOrders, commissionPct, earningsWithdrawals, payoutSettings.payoutMethod]);

  const sellerAnalytics = useMemo(() => {
    const totalViews = sellerProjects.reduce((sum, p) => sum + Number(p.viewsCount || 0), 0);
    const validOrders = (sellerOrders || []).filter((o) => o && o.deliveryStatus !== 'Refunded');
    const avgConversionPct = totalViews > 0
      ? Number(Math.min(100, (validOrders.length / totalViews) * 100).toFixed(1))
      : (validOrders.length > 0 ? 100 : 0);

    const nowDate = new Date();
    const monthBuckets: { key: string; label: string; views: number; orders: number; convRate: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(nowDate.getFullYear(), nowDate.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      monthBuckets.push({ key, label, views: 0, orders: 0, convRate: 0 });
    }

    sellerProjects.forEach((p) => {
      const rawDate = p.createdAt || p.lastSavedAt || new Date().toISOString();
      const d = new Date(rawDate);
      const key = !isNaN(d.getTime())
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
        : monthBuckets[monthBuckets.length - 1].key;
      const bucket = monthBuckets.find((m) => m.key === key) || monthBuckets[monthBuckets.length - 1];
      bucket.views += Number(p.viewsCount || 0);
    });

    validOrders.forEach((o) => {
      const d = new Date(o.createdAt || new Date().toISOString());
      const key = !isNaN(d.getTime())
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
        : monthBuckets[monthBuckets.length - 1].key;
      const bucket = monthBuckets.find((m) => m.key === key) || monthBuckets[monthBuckets.length - 1];
      bucket.orders += 1;
    });

    monthBuckets.forEach((b) => {
      b.convRate = b.views > 0
        ? Math.min(100, Math.round((b.orders / b.views) * 1000) / 10)
        : (b.orders > 0 ? 100 : 0);
    });

    const maxViews = Math.max(1, ...monthBuckets.map((m) => m.views));
    const maxConv = Math.max(1, ...monthBuckets.map((m) => m.convRate));

    return {
      totalViews,
      avgConversionPct,
      monthBuckets,
      maxViews,
      maxConv
    };
  }, [sellerProjects, sellerOrders]);

  // Compute counts for sidebar
  const counts = useMemo(() => {
    return {
      total: sellerProjects.length,
      pending: sellerProjects.filter((p) => p.sellerStatus === 'Pending Review').length,
      approved: sellerProjects.filter((p) => p.sellerStatus === 'Approved').length,
      drafts: sellerProjects.filter((p) => p.sellerStatus === 'Draft').length,
      sold: sellerProjects.filter((p) => p.sellerStatus === 'Sold').length,
      deliveries: sellerOrders.length,
      offers: offers.filter(o => o.status === 'Pending').length
    };
  }, [sellerProjects, offers, sellerOrders]);

  // Editing Project Object if any
  const projectBeingEdited = useMemo(() => {
    if (!editingProjectId) return null;
    return sellerProjects.find((p) => p.id === editingProjectId) || null;
  }, [editingProjectId, sellerProjects]);

  // Handlers
  const handleAddNewProject = () => {
    setEditingProjectId(null);
    setPreviewingProject(null);
    setActiveTab('add-project');
  };

  const handleEditProject = (id: string) => {
    setEditingProjectId(id);
    setPreviewingProject(null);
    setActiveTab('add-project');
  };

  const handlePreviewProject = (project: SellerProject) => {
    setPreviewingProject(project);
  };

  const handleDeleteProject = (id: string) => {
    const proj = sellerProjects.find(p => p.id === id);
    if (proj) {
      setProjectToDelete(proj);
    } else {
      deleteSellerProject(id, currentUserEmail);
      if (editingProjectId === id) setEditingProjectId(null);
      if (previewingProject?.id === id) setPreviewingProject(null);
      reloadProjects();
    }
  };

  const confirmDeleteProject = () => {
    if (projectToDelete) {
      deleteSellerProject(projectToDelete.id, currentUserEmail);
      if (editingProjectId === projectToDelete.id) setEditingProjectId(null);
      if (previewingProject?.id === projectToDelete.id) setPreviewingProject(null);
      setProjectToDelete(null);
      reloadProjects();
    }
  };

  const handleDeleteAllProjects = () => {
    setShowDeleteAllConfirm(true);
  };

  const confirmDeleteAllProjects = () => {
    deleteAllUserSellerProjects(currentUserEmail);
    setEditingProjectId(null);
    setPreviewingProject(null);
    setShowDeleteAllConfirm(false);
    reloadProjects();
  };

  const handleSubmissionSuccess = (updatedProject: SellerProject) => {
    // Immediately update UI and state for instant responsive feel
    reloadProjects();
    setEditingProjectId(null);
    setPreviewingProject(null);
    setActiveTab('my-projects');

    // Run remote Supabase synchronization safely in background
    getCurrentSupabaseUser().then((user) => {
      const activeEmail = user?.email || currentUserEmail || getCurrentLoggedInEmail();
      saveProjectToSupabase(updatedProject, activeEmail)
        .then(() => reloadProjects())
        .catch((e) => console.warn('Background Supabase save notice:', e));
    }).catch((e) => console.warn('Background Supabase user check notice:', e));
  };

  // --- SUB-TAB ACTIONS ---
  // Accept / Counter / Decline Offer Handlers
  const handleOfferAction = (offerId: string, action: 'Approved' | 'Declined', counterPrice?: number) => {
    setOffers(prev => prev.map(o => {
      if (o.id === offerId) {
        return { 
          ...o, 
          status: action,
          amount: counterPrice || o.amount
        };
      }
      return o;
    }));
  };

  // Simulate Drag & Drop Vault Upload with active progress
  const handleSimulatedFileUpload = () => {
    if (!newFileName.trim()) return;
    setUploadProgress(0);
    const interval = setInterval(() => {
      setUploadProgress(prev => {
        if (prev === null) return 0;
        if (prev >= 100) {
          clearInterval(interval);
          const newFile = {
            id: `fl-${Date.now()}`,
            name: newFileName.endsWith('.zip') || newFileName.endsWith('.pdf') ? newFileName : `${newFileName}.zip`,
            size: '4.8 MB',
            type: newFileName.includes('.') ? newFileName.split('.').pop()?.toUpperCase() + ' File' : 'ZIP Archive',
            uploadedAt: new Date().toISOString().split('T')[0],
            category: 'Source Code'
          };
          setVaultFiles(prevFiles => [newFile, ...prevFiles]);
          setTimeout(() => setUploadProgress(null), 1000);
          setNewFileName('');
          return 100;
        }
        return prev + 20;
      });
    }, 150);
  };

  // Delete Vault File
  const handleDeleteVaultFile = (fileId: string) => {
    setVaultFiles(prev => prev.filter(f => f.id !== fileId));
  };

  // Request Payout
  const handleRequestPayout = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(withdrawalAmount);
    if (isNaN(amt) || amt <= 0) return;
    if (amt > sellerFinancials.availableToWithdraw) {
      setWithdrawStatus(`Insufficient available balance (max ${formatCurrency(sellerFinancials.availableToWithdraw, 'MAD')}).`);
      return;
    }
    const newWd = {
      id: `wd-${Date.now()}`,
      amount: amt,
      method: payoutSettings.payoutMethod === 'bank' ? 'Bank Wire (RIB)' : 'PayPal Payout',
      status: 'In Progress',
      date: new Date().toISOString().split('T')[0],
      currency: 'MAD'
    };
    setEarningsWithdrawals(prev => [newWd, ...prev]);
    setWithdrawalAmount('');
    setWithdrawStatus('Withdrawal payout request submitted successfully!');
    setTimeout(() => setWithdrawStatus(null), 4000);
  };

  // Handle Avatar photo upload for merchant profile
  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setAvatarUploadError(null);
    if (!file) return;

    const MAX_SIZE_MB = 5;
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setAvatarUploadError('Image size exceeds maximum limit of 5MB.');
      return;
    }

    const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setAvatarUploadError('Please select a valid image format (JPEG, PNG, GIF, WEBP).');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => setAvatarUploadError('Failed to read image file.');
    reader.onload = () => {
      const base64 = reader.result as string;
      if (base64.startsWith('data:image/')) {
        setProfileForm(prev => ({
          ...prev,
          photoUrl: base64,
          avatarUrl: base64
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    setProfileForm(prev => ({
      ...prev,
      photoUrl: '',
      avatarUrl: ''
    }));
  };

  // Save Account profile settings
  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    try {
      const email = profileForm.email || currentUserEmail || getCurrentLoggedInEmail();
      await saveUserProfile({
        email,
        name: profileForm.name,
        fullName: profileForm.name,
        storeName: profileForm.storeName,
        location: profileForm.location,
        bio: profileForm.bio,
        photoUrl: profileForm.photoUrl || profileForm.avatarUrl || '',
        avatarUrl: profileForm.photoUrl || profileForm.avatarUrl || '',
        is_verified: true
      });
      if (profileForm.storeName && profileForm.storeName.trim()) {
        const syncedStore = await saveSellerStoreProfile(email, {
          ...storeForm,
          storeName: profileForm.storeName.trim(),
          storeCity: profileForm.location || storeForm.storeCity,
          storeDescription: profileForm.bio || storeForm.storeDescription,
          storeLogo: profileForm.photoUrl || profileForm.avatarUrl || storeForm.storeLogo
        });
        setStoreForm(syncedStore);
      }
      reloadProjects();
      setShowAccountToast(true);
      setTimeout(() => setShowAccountToast(false), 3500);
    } catch (err: any) {
      console.error('Error saving merchant account:', err);
      setAvatarUploadError(err.message || 'Failed to save profile to Supabase');
    } finally {
      setSavingAccount(false);
    }
  };

  // Save Payout Settings handler (Persists to Supabase, Server Escrow & LocalStorage)
  const handleSavePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPayout(true);
    try {
      const email = currentUserEmail || getCurrentLoggedInEmail();
      const saved = await saveSellerPayoutSettings(email, payoutSettings);
      if (saved) {
        setPayoutSettings(saved);
      }
      setShowPayoutToast(true);
      setTimeout(() => setShowPayoutToast(false), 6000);
    } catch (err) {
      console.error('Error saving payout settings:', err);
    } finally {
      setSavingPayout(false);
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 pt-24 pb-16 space-y-8">
      {/* Top Mobile Bar */}
      <div className="lg:hidden bg-white border border-[#E2DDD3] p-3 rounded-2xl flex items-center justify-between text-xs font-bold">
        <span className="text-[#2C2A26]">Seller Dashboard Workspace</span>
        <button
          onClick={onBackToMarketplace}
          className="text-[#8C8275] underline"
        >
          Back to Market
        </button>
      </div>

      <div className="w-full space-y-6">
        {/* Right Main Content Panel */}
        <div className="flex-1 min-w-0 w-full space-y-6">

          {/* Workspace Security & Store Banner */}
          <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 text-white p-4 sm:p-5 rounded-3xl border border-slate-800 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 bg-amber-500/20 text-amber-400 rounded-2xl flex items-center justify-center shrink-0 border border-amber-500/30">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-sm text-slate-100">
                    SOUQVAB Seller Store Workspace
                  </h3>
                  <span className="text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-400" /> {storeForm.storeName || 'Active Store'}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Account: <strong className="text-amber-300 font-mono">{currentUserEmail || 'Guest Seller'}</strong> • Manage your personal store, new & used products, stock, and buyer orders.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold shrink-0">
              <button
                onClick={() => setActiveTab('store')}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-amber-300 cursor-pointer"
              >
                Edit Store Info
              </button>
              <button
                onClick={handleAddNewProject}
                className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#2C2A26] font-bold cursor-pointer"
              >
                + Add Product
              </button>
            </div>
          </div>

          {!previewingProject && (activeTab === 'store' || activeTab === 'add-project' || activeTab === 'overview' || activeTab === 'dashboard') && (
            <div className="mb-6 bg-gradient-to-l from-[#2C2A26] to-[#3B3731] text-[#F5F2EB] rounded-3xl p-5 sm:p-6 border border-amber-400/30 shadow-md" dir="rtl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-white/15">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                  <h3 className="font-serif font-bold text-sm sm:text-base text-white">
                    ابدأ البيع على SOUQVAB في 3 خطوات بسيطة ومجانية
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-amber-300">
                  بدون اشتراك شهري • بدون إجبارية الواتساب
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4 text-xs">
                <div className="p-3.5 bg-white/10 rounded-2xl border border-white/10 space-y-1">
                  <span className="font-extrabold text-amber-300 block">1. فتح المتجر مجاني 100%</span>
                  <p className="text-[#EAE5D9] leading-relaxed">
                    التسجيل وفتح المتجر مجاني 100% — بدون تعقيد وبدون إجبارية الواتساب.
                  </p>
                </div>
                <div className="p-3.5 bg-white/10 rounded-2xl border border-white/10 space-y-1">
                  <span className="font-extrabold text-amber-300 block">2. أضف منتجك بالدرهم</span>
                  <p className="text-[#EAE5D9] leading-relaxed">
                    انشر صور سلعتك وثمنها بالدرهم في ثوانٍ لتصل لمشترين في جميع المدن.
                  </p>
                </div>
                <div className="p-3.5 bg-white/10 rounded-2xl border border-white/10 space-y-1">
                  <span className="font-extrabold text-amber-300 block">3. عمولة فقط عند البيع</span>
                  <p className="text-[#EAE5D9] leading-relaxed">
                    توصيل وتتبع وطلبات حقيقية — لا تدفع أي عمولة إلا بعد إتمام البيع بنجاح.
                  </p>
                </div>
              </div>
            </div>
          )}

          {previewingProject ? (
            <ProjectPreview
              project={previewingProject}
              onBackToEdit={() => {
                setEditingProjectId(previewingProject.id);
                setPreviewingProject(null);
                setActiveTab('add-project');
              }}
              onSaveDraft={() => reloadProjects()}
              onSuccessSubmitted={handleSubmissionSuccess}
            />
          ) : activeTab === 'store' ? (
            <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm">
              <div className="border-b border-[#E2DDD3] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif font-bold text-2xl text-[#2C2A26]">My Personal Store Setup (متجرك الشخصي)</h2>
                  <p className="text-xs text-[#5D5A53] mt-1">
                    Customize your store name, city, delivery fee, COD rules, and optional contact displayed to SOUQVAB buyers.
                  </p>
                </div>
                {storeSavedToast && (
                  <span className="px-3 py-1.5 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-emerald-600" /> Store Saved & Synced!
                  </span>
                )}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingStore(true);
                  const zones = deliveryZonesText.split(',').map((z) => z.trim()).filter(Boolean);
                  const activeSellerEmail = currentUserEmail || getCurrentLoggedInEmail();
                  const updated = await saveSellerStoreProfile(activeSellerEmail, {
                    ...storeForm,
                    deliveryZones: zones.length > 0 ? zones : ['All Morocco']
                  });
                  setStoreForm(updated);
                  setProfileForm(prev => ({
                    ...prev,
                    storeName: updated.storeName || prev.storeName
                  }));
                  if (activeSellerEmail) {
                    saveUserProfile({
                      name: updated.storeName || profileForm.name || 'Seller',
                      email: activeSellerEmail,
                      storeName: updated.storeName,
                      location: updated.storeCity,
                      bio: updated.storeDescription,
                      photoUrl: updated.storeLogo || profileForm.photoUrl
                    }).catch(() => {});
                  }
                  setSavingStore(false);
                  setStoreSavedToast(true);
                  setTimeout(() => setStoreSavedToast(false), 3500);
                  reloadProjects();
                }}
                className="space-y-5 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="font-bold text-[#2C2A26]">Store Name / اسم المتجر *</label>
                    <input
                      type="text"
                      required
                      value={storeForm.storeName}
                      onChange={(e) => setStoreForm({ ...storeForm, storeName: e.target.value })}
                      placeholder="e.g. Atlas Tech & Deals"
                      className="w-full px-3.5 py-2.5 bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl font-semibold text-[#2C2A26]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#2C2A26]">Main Store City / المدينة *</label>
                    <select
                      value={storeForm.storeCity}
                      onChange={(e) => setStoreForm({ ...storeForm, storeCity: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl font-semibold text-[#2C2A26]"
                    >
                      {MOROCCAN_CITIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#2C2A26]">Store WhatsApp / Phone (Optional / اختياري)</label>
                    <input
                      type="tel"
                      value={storeForm.whatsapp || ''}
                      onChange={(e) => setStoreForm({ ...storeForm, whatsapp: e.target.value })}
                      placeholder="+212 600-000000 (اختياري)"
                      className="w-full px-3.5 py-2.5 bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl font-semibold text-[#2C2A26]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#2C2A26]">Default Delivery Fee (DH)</label>
                    <input
                      type="number"
                      min={0}
                      value={storeForm.deliveryFee ?? 35}
                      onChange={(e) => setStoreForm({ ...storeForm, deliveryFee: Math.max(0, Number(e.target.value)) })}
                      className="w-full px-3.5 py-2.5 bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl font-bold text-[#2C2A26]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#2C2A26]">Delivery Zones (comma separated)</label>
                    <input
                      type="text"
                      value={deliveryZonesText}
                      onChange={(e) => setDeliveryZonesText(e.target.value)}
                      placeholder="All Morocco, Casablanca, Rabat"
                      className="w-full px-3.5 py-2.5 bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-[#2C2A26]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#2C2A26]">Estimated Delivery Speed</label>
                    <input
                      type="text"
                      value={storeForm.estimatedDeliveryDays || '24h - 72h'}
                      onChange={(e) => setStoreForm({ ...storeForm, estimatedDeliveryDays: e.target.value })}
                      placeholder="e.g. 24h - 48h across Morocco"
                      className="w-full px-3.5 py-2.5 bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-[#2C2A26]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center gap-2.5 p-3.5 bg-[#FAF8F5] border border-[#E2DDD3] rounded-2xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={storeForm.supportsCOD !== false}
                      onChange={(e) => setStoreForm({ ...storeForm, supportsCOD: e.target.checked })}
                      className="w-4 h-4 accent-[#2C2A26]"
                    />
                    <span className="font-bold text-[#2C2A26]">Accept Cash on Delivery (الدفع عند الاستلام)</span>
                  </label>
                  <label className="flex items-center gap-2.5 p-3.5 bg-[#FAF8F5] border border-[#E2DDD3] rounded-2xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={storeForm.supportsPickup !== false}
                      onChange={(e) => setStoreForm({ ...storeForm, supportsPickup: e.target.checked })}
                      className="w-4 h-4 accent-[#2C2A26]"
                    />
                    <span className="font-bold text-[#2C2A26]">Allow Local Hand-to-Hand Pickup</span>
                  </label>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-[#2C2A26]">Store Logo (Optional Upload or URL)</label>
                  <div className="flex flex-wrap items-center gap-3">
                    {storeForm.storeLogo && (
                      <img src={storeForm.storeLogo} alt="Store Logo" className="w-12 h-12 rounded-xl object-cover border border-[#E2DDD3]" referrerPolicy="no-referrer" />
                    )}
                    <label className="px-3.5 py-2 bg-[#F5F2EB] border border-[#E2DDD3] rounded-xl font-bold cursor-pointer">
                      <span>Upload Store Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const uploaded = await uploadTempFileToSupabaseStorage(file, 'images').catch(() => null);
                          if (uploaded?.url) {
                            setStoreForm((prev) => ({ ...prev, storeLogo: uploaded.url }));
                          }
                        }}
                      />
                    </label>
                    <input
                      type="url"
                      value={storeForm.storeLogo || ''}
                      onChange={(e) => setStoreForm({ ...storeForm, storeLogo: e.target.value })}
                      placeholder="https://... (or upload logo)"
                      className="flex-1 min-w-[200px] px-3 py-2 bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-[#2C2A26]">Store Description / نبذة عن المتجر</label>
                  <textarea
                    rows={3}
                    value={storeForm.storeDescription || ''}
                    onChange={(e) => setStoreForm({ ...storeForm, storeDescription: e.target.value })}
                    placeholder="Describe what your store specializes in (new electronics, vintage fashion, home appliances...)"
                    className="w-full px-3.5 py-2.5 bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-[#2C2A26]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingStore}
                    className="px-6 py-3 bg-[#2C2A26] hover:bg-black text-white font-bold rounded-xl shadow-sm cursor-pointer"
                  >
                    {savingStore ? 'Saving Store...' : 'Save Store Configuration'}
                  </button>
                </div>
              </form>

              {/* Seller's Dedicated Store Inventory Section */}
              <div className="pt-6 border-t border-[#E2DDD3] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif font-bold text-xl text-[#2C2A26] flex items-center gap-2">
                      <Store className="w-5 h-5 text-amber-700" />
                      <span>منتجات متجري ({storeForm.storeName || currentUserEmail})</span>
                    </h3>
                    <p className="text-xs text-[#5D5A53] mt-0.5">
                      جميع المنتجات المسجلة باسمك وحسابك ({sellerProjects.length} منتج) معروضة هنا بشكل خاص وآمن داخل متجرك.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-bold">
                      {counts.approved} معتمد / Live
                    </span>
                    <span className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-bold">
                      {counts.pending} قيد المراجعة
                    </span>
                    <span className="px-2.5 py-1 bg-stone-100 text-stone-700 border border-stone-200 rounded-lg text-[11px] font-bold">
                      {counts.drafts} مسودة
                    </span>
                    <button
                      type="button"
                      onClick={handleAddNewProject}
                      className="px-3.5 py-2 bg-[#2C2A26] hover:bg-black text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-300" />
                      <span>إضافة منتج جديد</span>
                    </button>
                  </div>
                </div>

                {sellerProjects.length === 0 ? (
                  <div className="p-8 bg-[#FAF8F5] border border-dashed border-[#E2DDD3] rounded-2xl text-center space-y-3">
                    <Package className="w-8 h-8 text-[#8C8275] mx-auto" />
                    <p className="text-sm font-bold text-[#2C2A26]">لا توجد منتجات مسجلة في متجرك حالياً</p>
                    <p className="text-xs text-[#5D5A53]">أضف منتجك الأول ليظهر باسم متجرك ({storeForm.storeName || 'متجري'}) وفي الفئة المناسبة.</p>
                    <button
                      type="button"
                      onClick={handleAddNewProject}
                      className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#2C2A26] font-bold text-xs rounded-xl cursor-pointer"
                    >
                      + إضافة منتج الآن
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {sellerProjects.map((proj) => {
                      const statusStyle =
                        proj.sellerStatus === 'Approved'
                          ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          : proj.sellerStatus === 'Pending Review'
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : proj.sellerStatus === 'Rejected'
                          ? 'bg-rose-100 text-rose-900 border-rose-300'
                          : proj.sellerStatus === 'Sold'
                          ? 'bg-slate-200 text-slate-900 border-slate-300'
                          : 'bg-stone-100 text-stone-700 border-stone-300';

                      return (
                        <div key={proj.id} className="bg-[#FAF8F5] border border-[#E2DDD3] rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#2C2A26] transition-all">
                          <div>
                            <div className="relative h-36 bg-[#EAE5D9]">
                              <img
                                src={proj.imageUrl || '/souqvab-default-product.jpg'}
                                alt={proj.title}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                              <span className={`absolute top-2.5 right-2.5 px-2 py-0.5 text-[10px] font-bold rounded-md border ${statusStyle}`}>
                                {proj.sellerStatus}
                              </span>
                              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 bg-[#2C2A26]/85 text-[#F5F2EB] text-[10px] font-semibold rounded-md inline-flex items-center gap-1">
                                <Tag className="w-2.5 h-2.5 text-amber-300" />
                                {proj.category}
                              </span>
                            </div>
                            <div className="p-3.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-[11px] text-[#8C8275]">
                                <span className="font-semibold text-[#2C2A26] truncate">{proj.storeName || storeForm.storeName}</span>
                                <span className="shrink-0">{proj.city || storeForm.storeCity}</span>
                              </div>
                              <h4 className="font-serif font-bold text-sm text-[#2C2A26] line-clamp-1">{proj.title}</h4>
                              <div className="flex items-center justify-between pt-1">
                                <span className="font-bold text-sm text-emerald-800">{Number(proj.askingPrice || 0).toLocaleString()} {proj.currency || 'MAD'}</span>
                                <span className="text-[11px] text-[#5D5A53]">المخزون: {proj.stockQuantity ?? 1}</span>
                              </div>
                            </div>
                          </div>

                          <div className="px-3.5 pb-3.5 pt-2 border-t border-[#E2DDD3]/70 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleEditProject(proj.id)}
                              className="flex-1 py-1.5 px-2.5 bg-white border border-[#E2DDD3] hover:border-[#2C2A26] rounded-lg text-[11px] font-bold text-[#2C2A26] flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>تعديل</span>
                            </button>
                            {proj.sellerStatus === 'Approved' && onViewPublicListing && (
                              <button
                                type="button"
                                onClick={() => onViewPublicListing(toPublicListing(proj))}
                                className="flex-1 py-1.5 px-2.5 bg-[#2C2A26] hover:bg-black text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3 text-amber-300" />
                                <span>عرض في السوق</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (activeTab === 'overview' || activeTab === 'dashboard') ? (
            <SellerOverview
              projects={sellerProjects}
              orders={sellerOrders}
              onAddNewProject={handleAddNewProject}
              onViewMyProjects={() => setActiveTab('my-projects')}
              onEditProject={handleEditProject}
              onPreviewProject={handlePreviewProject}
              onOpenStoreSetup={() => setActiveTab('store')}
            />
          ) : activeTab === 'my-projects' ? (
            <ProjectTable
              projects={sellerProjects}
              onAddNewProject={handleAddNewProject}
              onEditProject={handleEditProject}
              onPreviewProject={handlePreviewProject}
              onProjectQuickUpdated={reloadProjects}
              onSubmitForReview={(id) => {
                const target = sellerProjects.find((p) => p.id === id);
                if (target) {
                  setEditingProjectId(target.id);
                  setActiveTab('add-project');
                }
              }}
              onDeleteProject={handleDeleteProject}
              onDeleteAllProjects={handleDeleteAllProjects}
              onViewPublicListing={(sp) => {
                if (onViewPublicListing) {
                  onViewPublicListing(toPublicListing(sp));
                }
              }}
              initialFilterStatus="All"
            />
          ) : activeTab === 'add-project' ? (
            <ProjectForm
              initialProject={projectBeingEdited}
              onCancel={() => {
                setEditingProjectId(null);
                setActiveTab('my-projects');
              }}
              onSuccessSubmitted={handleSubmissionSuccess}
            />
          ) : activeTab === 'deliveries' ? (
            sellerOrders.length === 0 ? (
              <div className="p-12 text-center space-y-3 bg-white border border-[#E2DDD3] rounded-3xl shadow-sm">
                <h3 className="font-serif font-bold text-lg text-[#2C2A26]">No Active Orders to Ship</h3>
                <p className="text-xs text-[#5D5A53] max-w-md mx-auto">
                  When buyers order your products via COD or online payment, shipments appear here for tracking.
                </p>
              </div>
            ) : selectedDeliveryOrderId || sellerOrders.length === 1 ? (
              <SellerDeliveryCenter
                order={sellerOrders.find(o => o.id === selectedDeliveryOrderId) || sellerOrders[0]}
                onBack={() => {
                  setSelectedDeliveryOrderId(null);
                  if (sellerOrders.length === 1) setActiveTab('dashboard');
                }}
                onOrderUpdated={() => reloadProjects()}
              />
            ) : (
              <div className="space-y-4">
                <div className="border-b border-[#E2DDD3] pb-4">
                  <h1 className="font-serif font-bold text-3xl text-[#2C2A26]">Your Orders & Shipping</h1>
                  <p className="text-sm text-[#5D5A53] mt-1">Dispatch parcels and update tracking codes for buyers.</p>
                </div>
                {sellerOrders.map(order => (
                  <div key={order.id} className="bg-white border border-[#E2DDD3] rounded-3xl p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-sm">
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-mono font-bold text-[#8C8275] bg-[#F5F2EB] px-2.5 py-0.5 rounded-full">
                          ID: {order.id}
                        </span>
                        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full border bg-amber-100 text-amber-900 border-amber-300">
                          {order.deliveryStatus}
                        </span>
                      </div>
                      <h3 className="font-serif font-bold text-lg text-[#2C2A26]">{order.projectTitle}</h3>
                      <p className="text-xs text-[#8C8275]">
                        Total: <span className="font-bold text-[#2C2A26]">{(order.askingPrice || 0).toLocaleString()} DH</span> • Qty: {order.quantity || 1} • City: {order.shippingAddress?.city || 'Morocco'} • Buyer: {order.buyerEmail}
                      </p>
                    </div>
                    <button
                      onClick={() => setSelectedDeliveryOrderId(order.id)}
                      className="px-5 py-2.5 bg-[#2C2A26] hover:bg-[#423E38] text-[#F5F2EB] text-xs font-bold rounded-xl"
                    >
                      Manage Shipping
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : activeTab === 'sales' ? (
            <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 space-y-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD3] pb-5">
                <div>
                  <h2 className="font-serif font-bold text-xl text-[#2C2A26]">Orders & Sales History</h2>
                  <p className="text-xs text-[#5D5A53]">Track your Cash on Delivery and online sales across SOUQVAB.</p>
                </div>
                <span className="px-3 py-1 bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-bold rounded-xl shrink-0">
                  Total Sales: {sellerOrders.reduce((s, o) => s + Number(o.askingPrice || 0), 0).toLocaleString()} DH
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-[#2C2A26]">
                  <thead className="bg-[#F5F2EB] border-b border-[#E2DDD3] text-[#8C8275] font-bold uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Order ID</th>
                      <th className="p-3">Product</th>
                      <th className="p-3">Buyer / City</th>
                      <th className="p-3">Payment</th>
                      <th className="p-3 text-right">Total</th>
                      <th className="p-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2DDD3]">
                    {sellerOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-[#8C8275] italic">
                          No orders yet. Add products and share your store to start selling.
                        </td>
                      </tr>
                    ) : (
                      sellerOrders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-[#FDFCF9]">
                          <td className="p-3 font-mono font-bold">{ord.id}</td>
                          <td className="p-3 font-semibold">{ord.projectTitle} (x{ord.quantity || 1})</td>
                          <td className="p-3">{ord.buyerName} • {ord.shippingAddress?.city || 'Morocco'}</td>
                          <td className="p-3 uppercase font-bold text-[10px]">{ord.paymentGateway || 'COD'}</td>
                          <td className="p-3 text-right font-bold">{(ord.askingPrice || 0).toLocaleString()} DH</td>
                          <td className="p-3 text-right">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">
                              {ord.deliveryStatus}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : activeTab === 'buyers' ? (
            /* BUYERS & DIRECT MESSAGES TAB FOR VENDORS */
            <div className="bg-white border border-[#E2DDD3] rounded-3xl p-2 sm:p-4 shadow-sm">
              <BuyerMessagesPage userRole="VENDOR" />
            </div>
          ) : activeTab === 'offers' ? (
            /* OFFERS TAB - INCOMING OFFERS AND NEGOTIATIONS */
            <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 space-y-6 shadow-sm">
              <div>
                <h2 className="font-serif font-bold text-xl text-[#2C2A26]">Incoming Offers Log</h2>
                <p className="text-xs text-[#5D5A53]">Track, accept, reject, or negotiate purchase offers from verified buyer accounts.</p>
              </div>

              <div className="space-y-4">
                {offers.length === 0 ? (
                  <div className="p-8 text-center bg-[#FAF8F5] border border-[#E2DDD3] rounded-3xl text-xs text-[#8C8275] italic">
                    No active acquisition offers received yet.
                  </div>
                ) : (
                  offers.map((off) => (
                    <div key={off.id} className="p-4 border border-[#E2DDD3] rounded-2xl bg-[#FAF8F5] flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-amber-100 text-amber-900 text-[9px] font-bold uppercase rounded border border-amber-300">Offer Pending</span>
                          <span className="text-[10px] text-[#8C8275]">{off.timestamp ? new Date(off.timestamp).toLocaleString() : 'N/A'}</span>
                        </div>
                        <h4 className="font-serif font-bold text-sm text-[#2C2A26] truncate">{off.projectTitle}</h4>
                        <div className="text-[11px] text-[#5D5A53]">
                          Proposed by <strong className="text-[#2C2A26]">{off.buyerName}</strong> ({off.buyerEmail})
                        </div>
                      </div>

                      <div className="flex items-center gap-4 justify-between md:justify-end">
                        <div className="text-right">
                          <span className="text-[9px] font-bold text-[#8C8275] uppercase block">Offered Price</span>
                          <span className="text-lg font-serif font-bold text-emerald-800">${(off.amount || 0).toLocaleString()}</span>
                        </div>

                        {off.status === 'Pending' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => handleOfferAction(off.id, 'Approved')}
                              className="p-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
                              title="Accept Offer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleOfferAction(off.id, 'Declined')}
                              className="p-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl"
                              title="Reject Offer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <span className={`px-2.5 py-1 rounded-xl text-[10px] font-bold border ${
                            off.status === 'Approved' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' : 'bg-stone-100 text-stone-800 border-stone-300'
                          }`}>
                            {off.status}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : activeTab === 'files' ? (
            /* FILES & VAULT TAB */
            <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 space-y-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD3] pb-5">
                <div>
                  <h2 className="font-serif font-bold text-xl text-[#2C2A26]">Merchant Assets & Files Vault</h2>
                  <p className="text-xs text-[#5D5A53]">Secure repository for source code archives, metadata, database schemas, and KYC document uploads.</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 bg-purple-50 text-purple-900 border border-purple-200 text-xs font-bold rounded-xl shrink-0">
                    Vault Size: {vaultFiles.length ? (vaultFiles.length * 4.8).toFixed(1) : '0'} MB / 100 MB max
                  </span>
                </div>
              </div>

              {/* Upload Input */}
              <div className="border-2 border-dashed border-[#E2DDD3] hover:border-[#2C2A26] rounded-2xl p-6 text-center space-y-4 bg-[#FAF8F5] transition-all">
                <UploadCloud className="w-10 h-10 text-[#8C8275] mx-auto" />
                <div className="max-w-xs mx-auto space-y-2">
                  <p className="text-xs font-bold text-[#2C2A26]">Simulate Uploading New Deliverable</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="e.g. contentgenie_v1.1_clean.zip"
                      value={newFileName}
                      onChange={(e) => setNewFileName(e.target.value)}
                      className="flex-1 bg-white border border-[#E2DDD3] text-xs px-3 py-2 rounded-xl focus:outline-none focus:border-[#2C2A26]"
                    />
                    <button
                      type="button"
                      onClick={handleSimulatedFileUpload}
                      className="px-3 py-2 bg-[#2C2A26] hover:bg-black text-white text-xs font-bold rounded-xl transition-all shrink-0"
                    >
                      Upload
                    </button>
                  </div>
                </div>

                {uploadProgress !== null && (
                  <div className="max-w-xs mx-auto space-y-1">
                    <div className="w-full bg-stone-100 h-2 rounded-full overflow-hidden">
                      <div className="bg-emerald-600 h-full transition-all duration-150" style={{ width: `${uploadProgress}%` }} />
                    </div>
                    <span className="text-[10px] text-emerald-800 font-bold">Uploading... {uploadProgress}%</span>
                  </div>
                )}
              </div>

              {/* Files list */}
              <div className="space-y-3">
                <h4 className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider block">Uploaded Secure Deliverables</h4>
                {vaultFiles.length === 0 ? (
                  <div className="p-8 border border-dashed border-[#E2DDD3] bg-[#FAF8F5] rounded-2xl text-center text-xs text-[#8C8275] italic">
                    No deliverables uploaded to secure vault yet.
                  </div>
                ) : (
                  vaultFiles.map((file) => (
                    <div key={file.id} className="p-3.5 border border-[#E2DDD3] bg-white rounded-2xl flex items-center justify-between text-xs hover:bg-[#FDFCF9]">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[#FAF8F5] text-[#2C2A26] border border-[#E2DDD3] flex items-center justify-center font-bold">
                          <HardDrive className="w-4 h-4 text-[#8C8275]" />
                        </div>
                        <div>
                          <p className="font-bold text-[#2C2A26]">{file.name}</p>
                          <p className="text-[10px] text-[#8C8275]">{file.size} • {file.type} • Uploaded {file.uploadedAt}</p>
                        </div>
                      </div>

                      <button
                        onClick={() => handleDeleteVaultFile(file.id)}
                        className="p-2 text-rose-600 hover:bg-rose-50 hover:text-rose-900 rounded-lg transition-all"
                        title="Delete Deliverable File"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : activeTab === 'earnings' ? (
            /* EARNINGS TAB - PAYOUTS AND BALANCES */
            <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 space-y-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD3] pb-5">
                <div>
                  <h2 className="font-serif font-bold text-xl text-[#2C2A26]">Available Earnings & Financials</h2>
                  <p className="text-xs text-[#5D5A53]">Direct payouts, escrow hold, and historical withdrawals log.</p>
                </div>
              </div>

              {/* Balances Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="bg-[#FAF8F5] border border-[#E2DDD3] p-4 rounded-2xl space-y-1">
                  <span className="text-[9px] font-bold text-[#8C8275] uppercase tracking-wider block">Net Revenue</span>
                  <span className="text-lg font-serif font-bold text-[#2C2A26] block">{formatCurrency(sellerFinancials.netRevenue, 'MAD')}</span>
                </div>
                <div className="bg-[#FAF8F5] border border-[#E2DDD3] p-4 rounded-2xl space-y-1">
                  <span className="text-[9px] font-bold text-[#8C8275] uppercase tracking-wider block">Withdrawn Amount</span>
                  <span className="text-lg font-serif font-bold text-[#2C2A26] block">{formatCurrency(sellerFinancials.withdrawnAmount, 'MAD')}</span>
                </div>
                <div className="bg-emerald-950 text-emerald-100 p-4 rounded-2xl space-y-1 border border-emerald-800">
                  <span className="text-[9px] font-bold text-emerald-300 uppercase tracking-wider block">Available to Withdraw</span>
                  <span className="text-lg font-serif font-bold text-emerald-300 block">{formatCurrency(sellerFinancials.availableToWithdraw, 'MAD')}</span>
                </div>
                <div className="bg-[#FAF8F5] border border-[#E2DDD3] p-4 rounded-2xl space-y-1">
                  <span className="text-[9px] font-bold text-[#8C8275] uppercase tracking-wider block">Locked in Escrow</span>
                  <span className="text-lg font-serif font-bold text-[#8C8275] block">{formatCurrency(sellerFinancials.lockedInEscrow, 'MAD')}</span>
                </div>
              </div>

              {/* Payout & Withdrawal Settings Management Form */}
              <form onSubmit={handleSavePayout} className="bg-[#FAF8F5] border border-[#E2DDD3] p-6 rounded-3xl space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD3] pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-amber-100/80 border border-amber-300 text-amber-900 flex items-center justify-center shrink-0">
                      <Landmark className="w-5 h-5 text-amber-800" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-serif font-bold text-sm text-[#2C2A26]">Payout & Bank Account Settings (إعدادات استلام الأرباح البنكية)</h4>
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-900 text-[10px] font-bold rounded-full border border-emerald-300 flex items-center gap-1">
                          <Check className="w-3 h-3 text-emerald-700" /> Supabase Synced
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5D5A53]">
                        Configure your verified payout credentials so the admin can disburse your net earnings after the 48-hour escrow window.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Important Escrow & Payout Notice Banner */}
                <div className="p-4 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl text-xs text-amber-950 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-amber-900">
                    <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>نظام حماية الضمان (48H Escrow Protection & Direct Bank Payouts)</span>
                  </div>
                  <p className="text-[11px] text-amber-900/90 leading-relaxed">
                    عند إتمام بيع أي مشروع، تُحتجز أموال المشتري في حساب الضمان التابع للمنصة. بعد انقضاء مهلة الفحص المحددة في <strong>48 ساعة</strong>، تقوم إدارة المنصة بإرسال أرباحك الصافية (بعد اقتطاع العمولة القانونية) مباشرة إلى <strong>رقم حسابك البنكي المغربي RIB (24 رقماً)</strong> أو حساب PayPal الخاص بك المسجل هنا. تُحفظ هذه البيانات بشكل آمن ومشفر في قاعدة البيانات (Supabase).
                  </p>
                </div>

                {showPayoutToast && (
                  <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-center gap-3 text-emerald-900 text-xs font-semibold animate-in fade-in">
                    <Check className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div>
                      <p className="font-bold">✓ تم حفظ وتأمين معلومات الحساب البنكي بنجاح في قاعدة البيانات (Supabase & Escrow Vault)!</p>
                      <p className="text-[11px] text-emerald-800">ستعتمد إدارة المنصة هذه البيانات الرسمية لإرسال مستحقات مبيعاتك فور انتهاء مهلة الـ 48 ساعة المقررة.</p>
                    </div>
                  </div>
                )}

                {/* Payout Method Tabs Selector */}
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider block">Payout Method (طريقة استلام الأرباح)</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { id: 'bank', label: '🏦 Moroccan & International Bank Wire (التحويل البنكي RIB)' },
                      { id: 'paypal', label: '💳 PayPal Express (بايبال)' }
                    ].map((method) => (
                      <button
                        key={method.id}
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setPayoutSettings(prev => ({ ...prev, payoutMethod: method.id as 'bank' | 'paypal' }));
                        }}
                        className={`px-4 py-3 rounded-xl text-xs font-bold border transition-all text-left flex items-center justify-between ${
                          payoutSettings.payoutMethod === method.id
                            ? 'bg-[#2C2A26] border-[#2C2A26] text-[#F5F2EB] shadow-sm'
                            : 'bg-white border-[#E2DDD3] text-[#2C2A26] hover:bg-stone-50'
                        }`}
                      >
                        <span>{method.label}</span>
                        {payoutSettings.payoutMethod === method.id && (
                          <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dynamic Payment Fields depending on active selection */}
                <div className="bg-white border border-[#E2DDD3] p-5 rounded-2xl space-y-4">
                  {payoutSettings.payoutMethod === 'bank' && (
                    <div className="space-y-4">
                      <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
                        <Landmark className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>
                          <strong>التحويل البنكي المباشر:</strong> يرجى إدخال رقم الـ RIB المكون من 24 رقماً والمسجل لدى بنكك المغربي لتتمكن المنصة من تحويل مستحقاتك دون تأخير.
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-[#8C8275] uppercase block">Bank Name (اسم البنك بالمغرب أو دولياً)</label>
                          <input
                            type="text"
                            value={payoutSettings.bankName || ''}
                            onChange={(e) => setPayoutSettings(prev => ({ ...prev, bankName: e.target.value }))}
                            placeholder="e.g. Attijariwafa Bank, CIH, BCP, BMCE, Crédit Agricole..."
                            className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs p-3 focus:outline-none focus:border-[#2C2A26] font-semibold text-[#2C2A26]"
                            required={payoutSettings.payoutMethod === 'bank'}
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-[#8C8275] uppercase block">Account Holder Full Name (الاسم الكامل لصاحب الحساب البنكي)</label>
                          <input
                            type="text"
                            value={payoutSettings.bankAccountHolder || ''}
                            onChange={(e) => setPayoutSettings(prev => ({ ...prev, bankAccountHolder: e.target.value }))}
                            placeholder="Full Legal Name on Identity Card / Bank Account"
                            className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs p-3 focus:outline-none focus:border-[#2C2A26] font-semibold text-[#2C2A26]"
                            required={payoutSettings.payoutMethod === 'bank'}
                          />
                        </div>

                        <div className="sm:col-span-2 space-y-1">
                          <div className="flex items-center justify-between">
                            <label className="text-[10px] font-bold text-[#8C8275] uppercase">
                              Bank RIB (24 Digits - رقم الحساب البنكي المكون من 24 رقماً)
                            </label>
                            <span className="text-[10px] text-amber-800 font-bold bg-amber-100/70 px-2 py-0.5 rounded-md">
                              24 Chiffres (Obligatoire au Maroc)
                            </span>
                          </div>
                          <input
                            type="text"
                            value={payoutSettings.bankRib || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPayoutSettings(prev => ({ 
                                ...prev, 
                                bankRib: val, 
                                bankIban: prev.bankIban || val 
                              }));
                            }}
                            placeholder="e.g. 230 780 0001234567890123 45 (24 Digits)"
                            className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs p-3 font-mono focus:outline-none focus:border-[#2C2A26] font-bold text-[#2C2A26] tracking-wider"
                            required={payoutSettings.payoutMethod === 'bank'}
                          />
                          <p className="text-[10px] text-[#8C8275]">
                            يتكون الـ RIB المغربي من: رمز البنك (3 أرقام) + رمز المدينة (3 أرقام) + رقم الحساب (16 رقماً) + مفتاح RIB (رقمين).
                          </p>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-[#8C8275] uppercase block">IBAN Number (اختياري للتحويل الدولي)</label>
                          <input
                            type="text"
                            value={payoutSettings.bankIban || ''}
                            onChange={(e) => setPayoutSettings(prev => ({ ...prev, bankIban: e.target.value }))}
                            placeholder="MA64 2307 8000 0123..."
                            className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs p-3 font-mono focus:outline-none focus:border-[#2C2A26]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-[#8C8275] uppercase block">SWIFT / BIC Code (اختياري للتحويل الدولي)</label>
                          <input
                            type="text"
                            value={payoutSettings.bankSwift || ''}
                            onChange={(e) => setPayoutSettings(prev => ({ ...prev, bankSwift: e.target.value }))}
                            placeholder="e.g. BCMA MA RXXXX"
                            className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs p-3 font-mono focus:outline-none focus:border-[#2C2A26]"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {payoutSettings.payoutMethod === 'paypal' && (
                    <div className="space-y-3">
                      <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-700 flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-stone-700 shrink-0" />
                        <span>
                          <strong>تحويل بايبال المباشر:</strong> سيتم إرسال مستحقات البيع مباشرة إلى بريدك الإلكتروني المفعل على بايبال بعد انقضاء مهلة الـ 48 ساعة.
                        </span>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-[#8C8275] uppercase block">PayPal Email Address (بريد بايبال)</label>
                        <input
                          type="email"
                          value={payoutSettings.paypalEmail || ''}
                          onChange={(e) => setPayoutSettings(prev => ({ ...prev, paypalEmail: e.target.value }))}
                          placeholder="paypal@yourdomain.com"
                          className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs p-3 focus:outline-none focus:border-[#2C2A26] font-semibold text-[#2C2A26]"
                          required={payoutSettings.payoutMethod === 'paypal'}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row justify-between items-center gap-3 pt-2">
                  <p className="text-[10px] text-[#8C8275] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>تُحفظ وتُشفر جميع البيانات البنكية في Supabase Escrow Storage لضمان سرية وأمان التحويلات.</span>
                  </p>
                  <button
                    type="submit"
                    disabled={savingPayout}
                    className="w-full sm:w-auto px-6 py-3 bg-[#2C2A26] hover:bg-black disabled:opacity-50 text-[#F5F2EB] text-xs font-bold rounded-xl transition-all shadow-sm flex items-center justify-center gap-2"
                  >
                    {savingPayout ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>جاري الحفظ والمزامنة في قاعدة البيانات...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" />
                        <span>حفظ وتأكيد في قاعدة البيانات (Save & Sync to Supabase)</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Optional: Payout / Withdrawal Request Simulator */}
              <div className="bg-[#FAF8F5] border border-[#E2DDD3] p-5 rounded-3xl space-y-4">
                <div className="flex items-center gap-2">
                  <ArrowUpRight className="w-4.5 h-4.5 text-stone-700" />
                  <h4 className="font-serif font-bold text-sm text-[#2C2A26]">Request Custom Payout Withdrawal</h4>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 max-w-md">
                  <input
                    type="number"
                    placeholder="Enter withdrawal amount..."
                    value={withdrawalAmount}
                    onChange={(e) => setWithdrawalAmount(e.target.value)}
                    className="flex-1 bg-white border border-[#E2DDD3] text-xs px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-stone-700 font-semibold text-[#2C2A26]"
                  />
                  <button
                    onClick={handleRequestPayout}
                    className="px-4 py-2.5 bg-stone-700 hover:bg-black text-[#F5F2EB] text-xs font-bold rounded-xl transition-all"
                  >
                    Submit Request
                  </button>
                </div>
                {withdrawStatus && (
                  <p className={`text-[11px] font-bold border p-2 rounded-xl inline-block ${
                    withdrawStatus.toLowerCase().includes('insufficient')
                      ? 'text-rose-800 bg-rose-50 border-rose-200'
                      : 'text-emerald-800 bg-emerald-50 border-emerald-100'
                  }`}>
                    {withdrawStatus}
                  </p>
                )}
              </div>

              {/* Withdrawals Log */}
              <div className="space-y-3">
                <h4 className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider block">Recent Payout Transactions</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-[#2C2A26]">
                    <thead className="bg-[#F5F2EB] border-b border-[#E2DDD3] text-[#8C8275] font-bold uppercase text-[10px]">
                      <tr>
                        <th className="p-3">Reference ID</th>
                        <th className="p-3">Method</th>
                        <th className="p-3">Date</th>
                        <th className="p-3 text-right">Amount</th>
                        <th className="p-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2DDD3]">
                      {sellerFinancials.payoutHistory.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-8 text-center text-[#8C8275] italic">
                            No payout transactions yet. Completed orders and disbursement requests will appear here.
                          </td>
                        </tr>
                      ) : (
                        sellerFinancials.payoutHistory.map((wd) => (
                          <tr key={wd.id} className="hover:bg-[#FDFCF9]">
                            <td className="p-3 font-mono font-bold">{wd.id}</td>
                            <td className="p-3">{wd.method}</td>
                            <td className="p-3">{wd.date}</td>
                            <td className="p-3 text-right font-bold">{formatCurrency(wd.amount || 0, wd.currency || 'MAD')}</td>
                            <td className="p-3 text-right">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                wd.status === 'Completed' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' : 'bg-amber-100 text-amber-900 border-amber-300'
                              }`}>
                                {wd.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : activeTab === 'reports' ? (
            /* REPORTS TAB - VISUAL TRAFFIC STATS */
            <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 space-y-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD3] pb-5">
                <div>
                  <h2 className="font-serif font-bold text-xl text-[#2C2A26]">Traffic & Performance Analytics</h2>
                  <p className="text-xs text-[#5D5A53]">Real product views, marketplace visibility, and order conversion rate.</p>
                </div>
              </div>

              {/* Dynamic SVG Micro-charts and Graphs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-4 border border-[#E2DDD3] bg-[#FAF8F5] rounded-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#2C2A26]">Product Views History (Past 6 Months)</h4>
                    <span className="text-[11px] font-bold text-[#2C2A26]">{sellerAnalytics.totalViews.toLocaleString()} total views</span>
                  </div>
                  <svg viewBox="0 0 300 125" className="w-full h-36 overflow-visible">
                    <defs>
                      <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2C2A26" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#2C2A26" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    <line x1="0" y1="20" x2="300" y2="20" stroke="#E2DDD3" strokeWidth="0.5" strokeDasharray="3 3" />
                    <line x1="0" y1="60" x2="300" y2="60" stroke="#E2DDD3" strokeWidth="0.5" strokeDasharray="3 3" />
                    <line x1="0" y1="100" x2="300" y2="100" stroke="#E2DDD3" strokeWidth="0.8" />
                    {(() => {
                      const pts = sellerAnalytics.monthBuckets.map((m, idx) => {
                        const x = 18 + idx * 52;
                        const y = sellerAnalytics.totalViews > 0
                          ? 100 - Math.round((m.views / sellerAnalytics.maxViews) * 78)
                          : 100;
                        return { x, y, label: m.label, views: m.views };
                      });
                      const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                      const areaPath = `${linePath} L ${pts[pts.length - 1].x} 100 L ${pts[0].x} 100 Z`;
                      return (
                        <>
                          <path d={areaPath} fill="url(#chartGradient)" />
                          <path
                            d={linePath}
                            fill="none"
                            stroke={sellerAnalytics.totalViews > 0 ? '#2C2A26' : '#8C8275'}
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          {pts.map((p) => (
                            <g key={p.label}>
                              <circle cx={p.x} cy={p.y} r="3" fill="#2C2A26" />
                              <text x={p.x - 8} y="118" fontSize="8" fill="#8C8275" fontWeight="bold">{p.label}</text>
                            </g>
                          ))}
                        </>
                      );
                    })()}
                  </svg>
                </div>

                <div className="p-4 border border-[#E2DDD3] bg-[#FAF8F5] rounded-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#2C2A26]">Monthly Order Conversion Rate</h4>
                    <span className="text-[11px] font-bold text-emerald-800">{sellerAnalytics.avgConversionPct}% average</span>
                  </div>
                  <svg viewBox="0 0 300 125" className="w-full h-36 overflow-visible">
                    <line x1="0" y1="100" x2="300" y2="100" stroke="#E2DDD3" strokeWidth="1" />
                    {sellerAnalytics.monthBuckets.map((m, idx) => {
                      const x = 16 + idx * 50;
                      const height = m.convRate > 0 ? Math.max(6, Math.round((m.convRate / sellerAnalytics.maxConv) * 78)) : 2;
                      const y = 100 - height;
                      return (
                        <g key={m.label}>
                          <rect
                            x={x}
                            y={y}
                            width="24"
                            height={height}
                            rx="3"
                            fill={m.convRate > 0 ? '#047857' : '#E2DDD3'}
                          />
                          <text x={x + 2} y="118" fontSize="8" fill="#8C8275" fontWeight="bold">{m.label}</text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            </div>
          ) : activeTab === 'account' ? (
            /* ACCOUNT SETTINGS TAB */
            <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 space-y-6 shadow-sm">
              <div className="border-b border-[#E2DDD3] pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="font-serif font-bold text-xl text-[#2C2A26]">Merchant Account Settings</h2>
                  <p className="text-xs text-[#5D5A53]">Manage your store credentials, live merchant avatar, verified bio, and Supabase cloud sync.</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-full flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Verified Merchant • ID Verified</span>
                  </span>
                </div>
              </div>

              {showAccountToast && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl flex items-center gap-2 text-xs font-semibold animate-in fade-in duration-200">
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Profile photo and account details updated & synchronized with Supabase!</span>
                </div>
              )}

              {avatarUploadError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-900 rounded-2xl flex items-center gap-2 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{avatarUploadError}</span>
                </div>
              )}

              <form onSubmit={handleSaveAccount} className="space-y-6">
                {/* Photo Upload Section */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-5 p-4 bg-[#FAF8F5] border border-[#E2DDD3] rounded-2xl">
                  <div className="relative shrink-0">
                    {profileForm.photoUrl ? (
                      <img
                        src={profileForm.photoUrl}
                        alt="Merchant Avatar"
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-emerald-600 shadow-md ring-4 ring-emerald-50"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-16 h-16 sm:w-20 sm:h-20 bg-[#2C2A26] text-[#F5F2EB] rounded-2xl flex items-center justify-center font-bold font-serif text-2xl border border-[#E2DDD3] shadow-inner">
                        {profileForm.name ? profileForm.name.slice(0, 2).toUpperCase() : 'SE'}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 flex-1 min-w-0">
                    <h4 className="font-bold text-xs text-[#2C2A26] uppercase">Merchant Profile Photo / صورة الحساب</h4>
                    <p className="text-xs text-[#8C8275]">
                      Upload your real avatar to appear across your stores, marketplace project cards, and messages.
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <label className="text-[11px] font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-3 py-1.5 rounded-xl cursor-pointer transition-all flex items-center gap-1.5">
                        <UploadCloud className="w-3.5 h-3.5" />
                        <span>Upload Photo</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/gif,image/webp"
                          onChange={handleAvatarUpload}
                          className="hidden"
                        />
                      </label>
                      {profileForm.photoUrl && (
                        <button
                          type="button"
                          onClick={handleRemoveAvatar}
                          className="text-[11px] font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-xl transition-all"
                        >
                          Remove Photo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider block">Full Legal Name / الاسم الكامل</label>
                    <input
                      type="text"
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs px-3.5 py-3 focus:outline-none focus:border-[#2C2A26] font-semibold text-[#2C2A26]"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider block">Store / Agency Name / اسم المتجر</label>
                    <input
                      type="text"
                      value={profileForm.storeName}
                      onChange={(e) => setProfileForm({ ...profileForm, storeName: e.target.value })}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs px-3.5 py-3 focus:outline-none focus:border-[#2C2A26] font-semibold text-[#2C2A26]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider block">Contact Email / البريد الإلكتروني</label>
                    <input
                      type="email"
                      value={profileForm.email}
                      onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs px-3.5 py-3 focus:outline-none focus:border-[#2C2A26] font-semibold text-[#2C2A26]"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider block">Headquarters Location / المقر</label>
                    <input
                      type="text"
                      value={profileForm.location}
                      onChange={(e) => setProfileForm({ ...profileForm, location: e.target.value })}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs px-3.5 py-3 focus:outline-none focus:border-[#2C2A26] font-semibold text-[#2C2A26]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 bg-[#FAF8F5] border border-[#E2DDD3] p-4 rounded-2xl">
                  <label className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider block">Payout Destination Settings</label>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <p className="text-xs text-[#2C2A26] font-medium leading-relaxed">
                      🏦 Payout destination details (Bank Wire, PayPal, Crypto) are fully managed through the dedicated <strong>Earnings</strong> tab.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('earnings')}
                      className="px-4 py-2 bg-[#2C2A26] hover:bg-black text-[#F5F2EB] text-xs font-bold rounded-xl shrink-0 transition-all shadow-xs"
                    >
                      Configure Payouts
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider block">Merchant Store Bio / نبذة عن المتجر</label>
                  <textarea
                    rows={3}
                    value={profileForm.bio}
                    onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                    className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl text-xs p-3.5 focus:outline-none focus:border-[#2C2A26] font-semibold text-[#2C2A26] resize-none"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={savingAccount}
                    className="px-6 py-3 bg-[#2C2A26] hover:bg-black disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-all shadow-sm flex items-center gap-2"
                  >
                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                    <span>{savingAccount ? 'Saving to Supabase...' : 'Save Profile Settings'}</span>
                  </button>
                </div>
              </form>
            </div>
          ) : null}
        </div>
      </div>

      {/* Delete Single Project Confirmation Modal */}
      {projectToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="p-3 bg-red-100 rounded-2xl">
                <Trash2 className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-slate-900">Delete Project?</h3>
                <p className="text-xs text-slate-500">This action cannot be undone</p>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete <strong className="text-slate-900 font-bold">"{projectToDelete.title}"</strong> from your workspace?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setProjectToDelete(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteProject}
                className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Project</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete All Workspace Projects Confirmation Modal */}
      {showDeleteAllConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="p-3 bg-red-100 rounded-2xl">
                <Trash2 className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-slate-900">Delete All Workspace Projects?</h3>
                <p className="text-xs text-slate-500">This action will clear all your projects</p>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Are you sure you want to delete all <strong className="text-slate-900 font-bold">{sellerProjects.length} projects</strong> in your personal workspace?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteAllConfirm(false)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteAllProjects}
                className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete All Projects</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SellerDashboard;

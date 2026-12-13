import React, { useState, useEffect, useRef } from 'react';
import { 
  Grid, CheckCircle2, ShoppingBag, ArrowRight, ShieldCheck, Mail, Calendar, 
  Download, FileText, Clock, AlertCircle, Sparkles, MessageSquare, Send, 
  User, Check, Settings, Key, HelpCircle, Laptop, CreditCard, ChevronRight, Trash2,
  Inbox, ExternalLink, Camera, Upload, Globe, Truck, Lock, MapPin, Store
} from 'lucide-react';
import { Listing, CategoryType, OrderTransaction } from '../types.js';
import { CATEGORIES_LIST, MOROCCAN_CITIES } from '../data/mockListings.js';
import { getStoredOrders, deleteOrder, clearAllOrders } from '../services/deliveryStore.js';
import { 
  getStoredDirectChats, 
  getUserDirectChats,
  fetchServerMessages,
  addDirectChatMessage, 
  deleteDirectChat, 
  DirectChatSession 
} from '../services/directChatStore.js';
import { getCurrentLoggedInEmail } from '../services/sellerStore.js';
import { dispatchCustomEvent } from '../utils/eventBus.js';
import { fetchUserProfile, saveUserProfile, UserProfileData } from '../services/supabaseService.js';
import { useTranslation } from '../src/context/I18nContext.js';

// ---------------------------------------------------------------------------
// 1. CATEGORIES PAGE
// ---------------------------------------------------------------------------
interface CategoriesPageProps {
  onSelectCategory: (category: CategoryType) => void;
  onNavigateHome: () => void;
}

export const CategoriesPage: React.FC<CategoriesPageProps> = ({
  onSelectCategory,
  onNavigateHome
}) => {
  const { t, isRTL, translateCategory } = useTranslation();

  return (
    <section className="w-full px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8 pb-16 space-y-6">
      <div className="border-b border-[#E2DDD3] pb-4">
        <h1 className="font-serif font-bold text-3xl text-[#2C2A26]">
          {t('catCatalogTitle')}
        </h1>
        <p className="text-sm text-[#5D5A53] mt-1">
          {t('catCatalogSub')}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {CATEGORIES_LIST.map((cat) => {
          if (cat.id === 'All') return null;
          const localizedName = translateCategory(cat.id);
          return (
            <div 
              key={cat.id}
              className="bg-white border border-[#E2DDD3] rounded-3xl p-6 flex flex-col justify-between hover:border-amber-600 transition-all shadow-sm hover:shadow group cursor-pointer"
              onClick={() => {
                onSelectCategory(cat.id as CategoryType);
                onNavigateHome();
              }}
            >
              <div className="space-y-4">
                <div className="w-12 h-12 bg-[#FAF8F5] rounded-2xl flex items-center justify-center border border-[#E2DDD3] group-hover:bg-amber-50 group-hover:border-amber-400 transition-colors">
                  <ShoppingBag className="w-6 h-6 text-amber-700" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-lg text-[#2C2A26] flex items-center gap-2">
                    <span>{localizedName}</span>
                  </h3>
                  <p className="text-xs text-[#8C8275] mt-1.5 leading-relaxed">
                    {t('catCardDescPrefix')} {localizedName}.
                  </p>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#FAF8F5] flex items-center justify-between text-xs font-bold text-amber-800">
                <span>{t('catBrowseBtn')} {localizedName}</span>
                <ArrowRight className={`w-4 h-4 transform transition-transform ${isRTL ? 'rotate-180 group-hover:-translate-x-1' : 'group-hover:translate-x-1'}`} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};


// ---------------------------------------------------------------------------
// 2. PURCHASES PAGE
// ---------------------------------------------------------------------------
export const BuyerPurchasesPage: React.FC = () => {
  const { t } = useTranslation();
  const [completedOrders, setCompletedOrders] = useState<OrderTransaction[]>([]);

  useEffect(() => {
    const handleUpdate = () => {
      const email = getCurrentLoggedInEmail();
      const allOrders = getStoredOrders();
      if (email && email !== 'guest@aiwebcrafter.local') {
        const mine = allOrders.filter(o => 
          (o.buyerEmail && o.buyerEmail.toLowerCase() === email.toLowerCase()) || 
          (o.buyerId && o.buyerId.toLowerCase() === email.toLowerCase())
        );
        setCompletedOrders(mine);
      } else {
        setCompletedOrders([]);
      }
    };
    handleUpdate();
    window.addEventListener('orders-updated', handleUpdate);
    return () => window.removeEventListener('orders-updated', handleUpdate);
  }, []);

  return (
    <section className="w-full px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8 pb-16 space-y-6">
      <div className="border-b border-[#E2DDD3] pb-4">
        <h1 className="font-serif font-bold text-3xl text-[#2C2A26]">
          {t('purchasesTitle')}
        </h1>
        <p className="text-sm text-[#5D5A53] mt-1">
          {t('purchasesSub')}
        </p>
      </div>

      {completedOrders.length === 0 ? (
        <div className="p-12 text-center space-y-3 bg-white border border-[#E2DDD3] rounded-3xl shadow-sm">
          <ShoppingBag className="w-10 h-10 text-[#8C8275] mx-auto" />
          <h3 className="font-serif font-bold text-lg text-[#2C2A26]">{t('noPurchasesTitle')}</h3>
          <p className="text-xs text-[#5D5A53] max-w-md mx-auto">
            {t('noPurchasesDesc')}
          </p>
        </div>
      ) : (
        completedOrders.map((item) => (
          <div key={item.id} className="bg-white border border-[#E2DDD3] rounded-3xl p-6 space-y-6 shadow-sm">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[#FAF8F5] pb-4">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                  {item.paymentGateway === 'cod' ? t('cashOnDelivery') : t('paidOrderLabel')} • {item.deliveryStatus || 'Pending'}
                </span>
                <h2 className="font-serif font-bold text-xl text-[#2C2A26] mt-1">{item.projectTitle}</h2>
                <p className="text-xs text-[#8C8275] mt-0.5">
                  {t('orderedOnLabel')} {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : 'N/A'} • {t('qtyLabel')}: {item.quantity || 1} • {t('totalLabel')}: {(item.askingPrice || 0).toLocaleString()} {t('currencyShort')}
                </p>
              </div>
              <div className="flex items-center gap-2 bg-[#FAF8F5] p-3 rounded-2xl border border-[#E2DDD3]">
                <Truck className="w-4 h-4 text-amber-700" />
                <div>
                  <span className="text-[9px] uppercase font-bold text-[#8C8275] block">{t('orderRefLabel')}</span>
                  <code className="text-xs font-mono font-bold text-[#2C2A26]">{item.paymentReference || item.id}</code>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="md:col-span-2 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5D5A53] flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#8C8275]" />
                  <span>{t('deliveryShippingTitle')}</span>
                </h3>
                <div className="p-4 bg-[#FAF8F5] border border-[#E2DDD3] rounded-2xl text-xs space-y-1.5 text-[#5D5A53]">
                  <p><strong className="text-[#2C2A26]">{t('recipientLabel')}:</strong> {item.shippingAddress?.fullName || item.buyerName}</p>
                  <p><strong className="text-[#2C2A26]">{t('cityAddressLabel')}:</strong> {item.shippingAddress?.city || 'Morocco'} {item.shippingAddress?.streetAddress ? `— ${item.shippingAddress.streetAddress}` : ''}</p>
                  <p><strong className="text-[#2C2A26]">{t('phoneLabel')}:</strong> {item.shippingAddress?.phone || '-'}</p>
                  {item.trackingNumber && (
                    <p><strong className="text-[#2C2A26]">{t('trackingLabel')}:</strong> {item.carrierName || ''} ({item.trackingNumber})</p>
                  )}
                </div>
              </div>

              <div className="bg-[#FAF8F5] border border-[#E2DDD3] p-4 rounded-2xl space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5D5A53]">{t('sellerInfoTitle')}</h3>
                <div className="space-y-2">
                  <div>
                    <span className="text-xs font-bold text-[#2C2A26] block">{item.storeName || item.sellerName}</span>
                    <span className="text-[10px] text-[#8C8275]">{item.sellerEmail}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))
      )}
    </section>
  );
};


// ---------------------------------------------------------------------------
// 3. ORDERS PAGE
// ---------------------------------------------------------------------------
interface BuyerOrdersPageProps {
  onOpenDelivery: (orderId: string) => void;
}

export const BuyerOrdersPage: React.FC<BuyerOrdersPageProps> = ({
  onOpenDelivery
}) => {
  const { t, dir, isRTL } = useTranslation();
  const [activeOrders, setActiveOrders] = useState<OrderTransaction[]>([]);
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    isOpen: boolean;
    orderId?: string;
    isAll?: boolean;
    title?: string;
  } | null>(null);

  const refreshOrders = () => {
    const email = getCurrentLoggedInEmail();
    const allOrders = getStoredOrders();
    if (email) {
      setActiveOrders(allOrders.filter(o => o.buyerEmail === email || o.buyerId === email));
    } else {
      setActiveOrders(allOrders);
    }
  };

  useEffect(() => {
    refreshOrders();
    window.addEventListener('orders-updated', refreshOrders);
    return () => window.removeEventListener('orders-updated', refreshOrders);
  }, []);

  const handleDeleteSingleOrder = (orderId: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleteConfirmModal({
      isOpen: true,
      orderId,
      isAll: false,
      title
    });
  };

  const handleClearAllMyOrders = () => {
    setDeleteConfirmModal({
      isOpen: true,
      isAll: true
    });
  };

  const confirmDeleteAction = () => {
    if (!deleteConfirmModal) return;

    if (deleteConfirmModal.isAll) {
      activeOrders.forEach((o) => deleteOrder(o.id));
      setActiveOrders([]);
    } else if (deleteConfirmModal.orderId) {
      deleteOrder(deleteConfirmModal.orderId);
      refreshOrders();
    }
    setDeleteConfirmModal(null);
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8 pb-16 space-y-6 relative">
      {/* CUSTOM CONFIRMATION MODAL */}
      {deleteConfirmModal?.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className={`bg-white border border-[#E2DDD3] rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5 font-sans ${isRTL ? 'text-right' : 'text-left'}`} dir={dir}>
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto sm:mx-0">
              <AlertCircle className="w-6 h-6" />
            </div>

            <div className="space-y-2">
              <h3 className="font-serif font-bold text-xl text-[#2C2A26]">
                {t('confirmOrderDeletion')}
              </h3>
              <p className="text-xs sm:text-sm text-[#5D5A53] leading-relaxed">
                {deleteConfirmModal.isAll ? t('deleteOrderAllPrompt') : `${t('deleteOrderSinglePrompt')} (${deleteConfirmModal.title || deleteConfirmModal.orderId})`}
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setDeleteConfirmModal(null)}
                className="px-5 py-2.5 bg-[#F5F2EB] hover:bg-[#EAE4D9] text-[#2C2A26] text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                {t('cancelBtn')}
              </button>
              <button
                onClick={confirmDeleteAction}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t('deletePermanentlyBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="border-b border-[#E2DDD3] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif font-bold text-3xl text-[#2C2A26]">
            {t('ordersTitle')}
          </h1>
          <p className="text-sm text-[#5D5A53] mt-1">
            {t('ordersSub')}
          </p>
        </div>
        {activeOrders.length > 0 && (
          <button
            onClick={handleClearAllMyOrders}
            className="px-3.5 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl text-xs font-semibold shrink-0 transition-all flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            title={t('clearAllOrdersBtn')}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('clearAllOrdersBtn')}</span>
          </button>
        )}
      </div>

      {activeOrders.length === 0 ? (
        <div className="p-12 text-center space-y-3 bg-white border border-[#E2DDD3] rounded-3xl shadow-sm">
          <Clock className="w-10 h-10 text-[#8C8275] mx-auto" />
          <h3 className="font-serif font-bold text-lg text-[#2C2A26]">{t('noActiveOrdersTitle')}</h3>
          <p className="text-xs text-[#5D5A53] max-w-md mx-auto">
            {t('noActiveOrdersDesc')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {activeOrders.map((order) => (
            <div key={order.id} className="bg-white border border-[#E2DDD3] rounded-3xl p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-sm hover:shadow transition-all">
              <div className="space-y-3 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-mono font-bold text-[#8C8275] bg-[#F5F2EB] px-2.5 py-0.5 rounded-full">
                    ID: {order.id}
                  </span>
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                    order?.deliveryStatus === 'Completed' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' :
                    order?.deliveryStatus === 'Disputed' ? 'bg-red-100 text-red-900 border-red-300' :
                    'bg-amber-100 text-amber-900 border-amber-300'
                  }`}>
                    {order?.deliveryStatus || 'Pending'}
                  </span>
                  <span className="text-[10px] text-[#8C8275]">{new Date(order.createdAt).toLocaleDateString()}</span>
                </div>
                <div>
                  <h3 className="font-serif font-bold text-lg text-[#2C2A26]">{order.projectTitle}</h3>
                  <p className="text-xs text-[#8C8275] mt-0.5">
                    {t('totalLabel')}: <span className="font-bold text-[#2C2A26]">{(order.askingPrice || 0).toLocaleString()} {t('currencyShort')}</span> • {t('qtyLabel')}: {order.quantity || 1} • {t('sellerLabel')}: {order.storeName || order.sellerName}
                  </p>
                </div>
              </div>

              <div className="flex-shrink-0 w-full md:w-auto flex items-center gap-2">
                <button
                  onClick={() => onOpenDelivery(order.id)}
                  className="flex-1 md:flex-initial px-5 py-2.5 bg-[#2C2A26] hover:bg-[#423E38] text-[#F5F2EB] text-xs font-bold rounded-xl transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>{t('trackManageDelivery')}</span>
                  <ChevronRight className={`w-4 h-4 ${isRTL ? 'rotate-180' : ''}`} />
                </button>
                <button
                  onClick={(e) => handleDeleteSingleOrder(order.id, order.projectTitle, e)}
                  className="p-2.5 text-red-600 hover:text-red-700 hover:bg-red-50 border border-red-200 rounded-xl transition-all shrink-0 cursor-pointer"
                  title={t('confirmOrderDeletion')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};


// ---------------------------------------------------------------------------
// 4. MESSAGES PAGE
// ---------------------------------------------------------------------------
interface BuyerMessagesPageProps {
  onNavigateHome?: () => void;
  userRole?: string;
}

export const BuyerMessagesPage: React.FC<BuyerMessagesPageProps> = ({ onNavigateHome, userRole }) => {
  const { t, isRTL } = useTranslation();
  const currentEmail = getCurrentLoggedInEmail();
  const [chats, setChats] = useState<DirectChatSession[]>(() => getUserDirectChats(currentEmail, userRole) || []);
  const [activeChatId, setActiveChatId] = useState<string | null>(() => (chats && chats[0] ? chats[0].id : null));
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const refreshChats = () => {
    const email = getCurrentLoggedInEmail();
    const updatedList = getUserDirectChats(email, userRole) || [];
    setChats(updatedList);
    setActiveChatId((prev) => {
      if (updatedList.length > 0 && (!prev || !updatedList.some((c) => c.id === prev))) {
        return updatedList[0]?.id || null;
      }
      return prev;
    });
  };

  // Pure lifecycle synchronization with server & custom events
  useEffect(() => {
    let cancelled = false;
    refreshChats();

    const syncFromServer = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const email = getCurrentLoggedInEmail();
      if (!email && userRole !== 'SUPER_ADMIN') return;
      fetchServerMessages(email, userRole).then(() => {
        if (!cancelled) refreshChats();
      });
    };

    syncFromServer();
    const pollInterval = setInterval(syncFromServer, 5000);

    const handleChatsUpdated = () => {
      if (!cancelled) refreshChats();
    };
    const handleVisibility = () => {
      if (!document.hidden) syncFromServer();
    };

    window.addEventListener('direct-chats-updated', handleChatsUpdated);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      cancelled = true;
      clearInterval(pollInterval);
      window.removeEventListener('direct-chats-updated', handleChatsUpdated);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [currentEmail, userRole]);

  const currentChat = chats.find((c) => c.id === activeChatId);

  useEffect(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  }, [activeChatId, currentChat?.messages?.length]);

  // Check if current logged-in user is the Seller for this session
  const isSellerForChat = currentChat && (
    (currentChat.sellerEmail && currentEmail && currentChat.sellerEmail.toLowerCase() === currentEmail.toLowerCase()) ||
    userRole === 'VENDOR'
  );

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSending || !activeChatId || !inputText.trim()) return;

    const messageText = inputText.trim();
    setInputText('');
    setIsSending(true);

    try {
      const senderRole = isSellerForChat ? 'seller' : 'buyer';
      const updatedSession = addDirectChatMessage(
        activeChatId,
        senderRole,
        messageText,
        isSellerForChat ? (currentChat?.sellerName || 'Seller') : (currentChat?.buyerEmail || 'Buyer')
      );
      if (updatedSession) {
        refreshChats();
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8 pb-16 space-y-6">
      <div className="border-b border-[#E2DDD3] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-serif font-bold text-3xl text-[#2C2A26]">
            {t('messagesTitle')}
          </h1>
          <p className="text-sm text-[#5D5A53] mt-1">
            {t('messagesSub')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {currentEmail && (
            <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-3 py-1.5 rounded-full border border-amber-300">
              {currentEmail}
            </span>
          )}
          {chats.length > 0 && (
            <div className="text-xs font-bold text-[#8C8275] bg-[#F5F2EB] px-3 py-1.5 rounded-full border border-[#E2DDD3]">
              {chats.length} {t('activeSessionsLabel')}
            </div>
          )}
        </div>
      </div>

      {chats.length === 0 ? (
        /* Empty State */
        <div className="bg-white border border-[#E2DDD3] rounded-3xl p-8 sm:p-12 text-center max-w-xl mx-auto space-y-5 shadow-sm my-8">
          <div className="w-16 h-16 bg-[#F5F2EB] text-[#2C2A26] border border-[#E2DDD3] rounded-2xl flex items-center justify-center mx-auto shadow-inner">
            <Inbox className="w-8 h-8 text-amber-900" />
          </div>
          <div className="space-y-2">
            <h3 className="font-serif font-bold text-2xl text-[#2C2A26]">
              {t('noPrivateMessagesTitle')}
            </h3>
            <p className="text-xs text-[#5D5A53] leading-relaxed max-w-md mx-auto">
              {t('noPrivateMessagesDesc')} ({currentEmail || 'guest'})
            </p>
          </div>
          {onNavigateHome && (
            <button
              onClick={onNavigateHome}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#2C2A26] hover:bg-[#423E38] text-white font-bold text-xs rounded-xl transition-all shadow-sm mt-2 cursor-pointer"
            >
              <span>{t('browseMarketplaceBtn')}</span>
              <ArrowRight className={`w-4 h-4 text-amber-300 ${isRTL ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
      ) : (
        /* Active Discussions Grid */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 bg-white border border-[#E2DDD3] rounded-3xl overflow-hidden min-h-[520px] shadow-sm">
          {/* Chats list sidebar (1 col wide) */}
          <div className={`lg:col-span-1 ${isRTL ? 'border-l' : 'border-r'} border-[#E2DDD3] bg-[#FAF8F5] flex flex-col`}>
            <div className="p-4 border-b border-[#E2DDD3] bg-white flex items-center justify-between">
              <h3 className="font-bold text-xs uppercase tracking-wider text-[#2C2A26]">{t('discussionsTitle')} ({chats.length})</h3>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#E2DDD3]">
              {chats.map((chat) => {
                const isSellerView = chat.sellerEmail && currentEmail && chat.sellerEmail.toLowerCase() === currentEmail.toLowerCase();
                const displayTitle = isSellerView ? `${t('buyerLabel')}: ${chat.buyerEmail || t('buyerLabel')}` : chat.sellerName;

                return (
                  <div
                    key={chat.id}
                    onClick={() => setActiveChatId(chat.id)}
                    className={`w-full p-4 ${isRTL ? 'text-right' : 'text-left'} flex gap-3 transition-colors cursor-pointer group relative ${
                      activeChatId === chat.id ? 'bg-[#F5F2EB]' : 'hover:bg-white'
                    }`}
                  >
                    <img src={chat.sellerAvatar} alt="" className="w-10 h-10 rounded-full object-cover border border-[#E2DDD3] shrink-0" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#2C2A26] truncate">{displayTitle}</span>
                        <span className="text-[9px] text-[#8C8275]">{chat.time}</span>
                      </div>
                      <span className="text-[10px] text-amber-800 font-medium block truncate">{chat.projectName}</span>
                      <p className="text-[11px] text-[#5D5A53] truncate mt-0.5">{chat.lastMessage || t('noMessagesYetLabel')}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chat window pane (2 cols wide) */}
          {currentChat ? (
            <div className="lg:col-span-2 flex flex-col justify-between h-[520px] bg-white">
              {/* Top chat bar */}
              <div className="p-4 border-b border-[#E2DDD3] flex items-center justify-between bg-[#FDFCF9]">
                <div className="flex items-center gap-3 min-w-0">
                  <img src={currentChat.sellerAvatar} alt="" className="w-10 h-10 rounded-full object-cover border border-[#E2DDD3] shrink-0" />
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-[#2C2A26] truncate">
                      {isSellerForChat ? `${t('buyerLabel')} (${currentChat.buyerEmail || t('buyerLabel')})` : currentChat.sellerName}
                    </h4>
                    <p className="text-[10px] text-[#8C8275] truncate flex items-center gap-1.5 mt-0.5">
                      <span>{t('storeListingLabel')}:</span> 
                      <span className="text-amber-800 font-bold">{currentChat.projectName}</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 text-[9px] font-bold text-emerald-800">
                    <span className="w-1.5 h-1.5 bg-emerald-600 rounded-full animate-pulse"></span>
                    <span>{isSellerForChat ? t('youStoreOwner') : t('youBuyer')}</span>
                  </div>
                </div>
              </div>

              {/* SOUQVAB Order & Delivery Protection Banner */}
              <div className="px-4 py-3 bg-[#FAF8F5] border-b border-[#E2DDD3] flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-bold text-[#2C2A26] text-[11px]">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{t('safePurchaseBanner')}</span>
                  </div>
                  <p className="text-[10px] text-[#6E685F] leading-tight">
                    {isSellerForChat 
                      ? t('safePurchaseSellerDesc')
                      : t('safePurchaseBuyerDesc')}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isSellerForChat ? (
                    <button
                      onClick={() => {
                        if (onNavigateHome) onNavigateHome();
                        window.dispatchEvent(new CustomEvent('switch-seller-tab', { detail: 'deliveries' }));
                      }}
                      className="px-3 py-1.5 bg-[#2C2A26] hover:bg-black text-white text-[10px] font-bold rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 text-amber-300" />
                      <span>{t('sellerShippingCenterBtn')} ↗</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('open-buyer-orders'));
                      }}
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5 text-emerald-200" />
                      <span>{t('trackMyParcelBtn')} ↗</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Messages block */}
              <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#FDFCF9]">
                {currentChat.messages.length === 0 ? (
                  <p className="text-center text-xs text-[#8C8275] py-8">{t('startConversationPrompt')}</p>
                ) : (
                  currentChat.messages.map((msg, idx) => {
                    const isBot = msg.senderName === 'Escrow Guardian Bot' || msg.text.includes('Escrow Guardian Bot');
                    const isMyMessage = !isBot && ((isSellerForChat && msg.sender === 'seller') || (!isSellerForChat && msg.sender === 'buyer'));

                    return (
                      <div
                        key={msg.id || idx}
                        className={`flex flex-col max-w-[85%] ${
                          isBot ? 'mx-auto w-full max-w-lg items-center text-center my-3' : isMyMessage ? 'ml-auto items-end' : 'mr-auto items-start'
                        }`}
                      >
                        <div className="text-[9px] text-[#8C8275] mb-0.5 px-1 font-semibold flex items-center gap-1">
                          {isBot ? (
                            <span className="text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                              🛡️ Escrow Guardian
                            </span>
                          ) : msg.sender === 'seller' ? (
                            `${t('sellerLabel')} (${currentChat.sellerName})`
                          ) : (
                            `${t('buyerLabel')} (${currentChat.buyerEmail || t('buyerLabel')})`
                          )}
                        </div>
                        <div
                          className={`p-3.5 rounded-2xl text-xs leading-relaxed ${
                            isBot
                              ? `bg-amber-50/90 text-amber-950 border border-amber-200 shadow-sm ${isRTL ? 'text-right' : 'text-left'}`
                              : isMyMessage
                              ? 'bg-[#2C2A26] text-[#F5F2EB] rounded-br-none shadow-sm'
                              : 'bg-[#F5F2EB] text-[#2C2A26] border border-[#E2DDD3] rounded-bl-none'
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                        </div>
                        <span className="text-[8px] text-[#8C8275] mt-1 px-1">{msg.time}</span>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Message input footer */}
              <form onSubmit={handleSendMessage} className="p-4 border-t border-[#E2DDD3] flex gap-2 bg-white">
                <input
                  type="text"
                  placeholder={t('startConversationPrompt')}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  className="flex-1 bg-[#FAF8F5] border border-[#E2DDD3] text-xs rounded-xl px-4 py-2.5 text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || isSending}
                  className="px-5 py-2.5 bg-[#2C2A26] hover:bg-[#423E38] disabled:opacity-50 text-white rounded-xl flex items-center justify-center transition-all shadow-sm cursor-pointer"
                >
                  <Send className={`w-4 h-4 ${isRTL ? '-scale-x-100' : ''}`} />
                </button>
              </form>
            </div>
          ) : (
            <div className="lg:col-span-2 flex items-center justify-center h-[520px] text-xs text-[#8C8275]">
              {t('selectConversationPrompt')}
            </div>
          )}
        </div>
      )}
    </section>
  );
};


// ---------------------------------------------------------------------------
// 5. ACCOUNT PAGE
// ---------------------------------------------------------------------------
export const BuyerAccountPage: React.FC = () => {
  const { t, isRTL } = useTranslation();
  const currentEmail = getCurrentLoggedInEmail();
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [supabaseSynced, setSupabaseSynced] = useState(false);

  const [profile, setProfile] = useState<UserProfileData>({
    name: '',
    email: currentEmail || '',
    phone: '',
    location: 'Casablanca, Morocco',
    company: '',
    bio: '',
    photoUrl: '',
    avatarUrl: '',
    is_verified: true,
    kyc_verified: true,
    two_factor_enabled: true
  });

  const [hasSaved, setHasSaved] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Load latest profile from Supabase & Storage on mount
  useEffect(() => {
    let isMounted = true;
    const loadData = async () => {
      setLoadingProfile(true);
      try {
        const data = await fetchUserProfile(currentEmail);
        if (isMounted && data) {
          setProfile(prev => ({
            ...prev,
            ...data,
            email: currentEmail || data.email || prev.email,
            name: data.fullName || data.name || prev.name,
            photoUrl: data.photoUrl || data.avatarUrl || prev.photoUrl
          }));
          setSupabaseSynced(true);
        }
      } catch (err) {
        console.warn('Failed to load profile:', err);
      } finally {
        if (isMounted) setLoadingProfile(false);
      }
    };

    loadData();

    const handleProfileUpdate = () => {
      fetchUserProfile(currentEmail).then(d => {
        if (isMounted && d) {
          setProfile(prev => ({ ...prev, ...d }));
        }
      });
    };

    window.addEventListener('profile-updated', handleProfileUpdate);
    return () => {
      isMounted = false;
      window.removeEventListener('profile-updated', handleProfileUpdate);
    };
  }, [currentEmail]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setUploadError(null);
    if (!file) return;

    // Strict Size Limit Check: 5MB maximum
    const MAX_SIZE_MB = 5;
    const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;
    if (file.size > MAX_SIZE_BYTES) {
      setUploadError(`Image size exceeds the maximum allowed limit of 5MB.`);
      return;
    }

    // Security Verification: prevent unsafe/malicious uploads
    const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setUploadError('Unsupported file type. Please upload a valid image (JPEG, PNG, GIF, WEBP).');
      return;
    }

    const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const extension = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      setUploadError('Invalid file extension. Please use a secure image format.');
      return;
    }

    // Read securely via FileReader
    const reader = new FileReader();
    reader.onerror = () => {
      setUploadError('Failed to securely read the uploaded image.');
    };
    reader.onload = () => {
      const base64Data = reader.result as string;
      if (base64Data.startsWith('data:image/')) {
        setProfile((prev) => ({ 
          ...prev, 
          photoUrl: base64Data,
          avatarUrl: base64Data 
        }));
      } else {
        setUploadError('Unsafe content detected in file payload.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setProfile(prev => ({ ...prev, photoUrl: '', avatarUrl: '' }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const saved = await saveUserProfile(profile);
      if (saved) {
        setProfile(saved);
        setSupabaseSynced(true);
      }
      setHasSaved(true);
      setTimeout(() => setHasSaved(false), 4000);
    } catch (err: any) {
      console.error('Error saving profile to Supabase:', err);
      setUploadError(err.message || 'Failed to sync with Supabase.');
    } finally {
      setSavingProfile(false);
    }
  };

  const nameInitials = profile.name
    ? profile.name.slice(0, 2).toUpperCase()
    : (profile.email ? profile.email.slice(0, 2).toUpperCase() : 'US');

  return (
    <section className="w-full px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8 pb-16 space-y-6">
      <div className="border-b border-[#E2DDD3] pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-serif font-bold text-2xl sm:text-3xl text-[#2C2A26]">
            {t('accountSettingsTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-[#5D5A53] mt-1">
            {t('accountSettingsSub')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-full flex items-center gap-1.5 shadow-sm">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{t('verifiedAccountBadge')}</span>
          </span>
          {supabaseSynced && (
            <span className="hidden sm:flex text-[10px] font-semibold px-2.5 py-1.5 bg-[#FAF8F5] text-[#5D5A53] border border-[#E2DDD3] rounded-full items-center gap-1">
              <Check className="w-3 h-3 text-emerald-600" />
              <span>{t('cloudActiveBadge')}</span>
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left main settings edit form (2 cols wide) */}
        <form onSubmit={handleSave} className="lg:col-span-2 bg-white border border-[#E2DDD3] rounded-3xl p-5 sm:p-7 space-y-6 shadow-sm">
          {/* Avatar & Photo Upload Block */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-6 border-b border-[#F5F2EB]">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <div className="relative group self-start sm:self-auto">
                {profile.photoUrl ? (
                  <img
                    src={profile.photoUrl}
                    alt="Profile Avatar"
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border-2 border-emerald-600 shadow-md ring-4 ring-emerald-50"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-20 h-20 sm:w-24 sm:h-24 bg-[#2C2A26] text-[#F5F2EB] rounded-2xl flex items-center justify-center font-bold font-serif text-3xl border border-[#E2DDD3] shadow-inner">
                    {nameInitials}
                  </div>
                )}
                
                <label className="absolute -bottom-2 -right-2 bg-amber-100 hover:bg-amber-200 text-[#2C2A26] p-2 rounded-xl border border-amber-300 cursor-pointer shadow-md transition-all flex items-center justify-center" title={t('uploadNewPhoto')}>
                  <Camera className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-serif font-bold text-lg text-[#2C2A26] truncate">
                    {profile.name || profile.email?.split('@')[0] || t('accountSettingsTitle')}
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-md shrink-0">
                    {t('liveBadge')}
                  </span>
                </div>
                <p className="text-xs text-[#5D5A53]">
                  {t('accountSettingsSub')}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <label className="text-[11px] font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-lg cursor-pointer transition-all flex items-center gap-1">
                    <Upload className="w-3 h-3" />
                    <span>{t('uploadNewPhoto')}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/gif,image/webp"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {profile.photoUrl && (
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="text-[11px] font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{t('removeBtn')}</span>
                    </button>
                  )}
                </div>
                {uploadError && (
                  <p className="text-[11px] text-red-600 font-bold bg-red-50 px-2.5 py-1 rounded-lg border border-red-200 mt-1">
                    {uploadError}
                  </p>
                )}
              </div>
            </div>

            <div className={`hidden sm:flex flex-col ${isRTL ? 'items-start text-left' : 'items-end text-right'} bg-[#FAF8F5] p-3 rounded-2xl border border-[#E2DDD3] shrink-0`}>
              <span className="text-[10px] font-bold text-[#8C8275] uppercase tracking-wider">{t('accountModeLabel')}</span>
              <span className="text-xs font-bold text-[#2C2A26] flex items-center gap-1 mt-0.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t('verifiedBuyerSeller')}</span>
              </span>
              <span className="text-[10px] text-emerald-700 mt-0.5">{t('cloudActiveBadge')}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <label className="font-bold text-[#2C2A26] uppercase flex items-center justify-between">
                <span>{t('fullNameField')}</span>
              </label>
              <input
                type="text"
                value={profile.name || ''}
                onChange={(e) => setProfile({ ...profile, name: e.target.value, fullName: e.target.value })}
                placeholder="Youssef El Amrani"
                className="w-full bg-[#FAF8F5] border border-[#E2DDD3] text-[#2C2A26] font-medium rounded-xl p-3 focus:outline-none focus:border-[#2C2A26] transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-[#2C2A26] uppercase flex items-center justify-between">
                <span>{t('registeredEmailField')}</span>
                <span className="text-[10px] text-emerald-700 font-normal">{t('verifiedStatus')}</span>
              </label>
              <input
                type="email"
                value={profile.email || ''}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                placeholder="name@domain.com"
                className="w-full bg-[#FAF8F5] border border-[#E2DDD3] text-[#2C2A26] font-medium rounded-xl p-3 focus:outline-none focus:border-[#2C2A26] transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-[#2C2A26] uppercase">{t('phoneNumberField')}</label>
              <input
                type="text"
                value={profile.phone || ''}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                placeholder="+212 600-000000"
                className="w-full bg-[#FAF8F5] border border-[#E2DDD3] text-[#2C2A26] font-medium rounded-xl p-3 focus:outline-none focus:border-[#2C2A26] transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-[#2C2A26] uppercase flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-amber-700" />
                <span>{t('yourCityField')}</span>
              </label>
              <select
                value={MOROCCAN_CITIES.includes(profile.location?.split(',')[0]?.trim() || '') ? profile.location?.split(',')[0]?.trim() : 'Casablanca'}
                onChange={(e) => {
                  const chosenCity = e.target.value;
                  setProfile({ ...profile, location: `${chosenCity}, Morocco` });
                  try {
                    localStorage.setItem('souqvab_buyer_city', chosenCity);
                    window.dispatchEvent(new CustomEvent('souqvab-city-changed', { detail: chosenCity }));
                  } catch {}
                }}
                className="w-full bg-[#FAF8F5] border border-[#E2DDD3] text-[#2C2A26] font-medium rounded-xl p-3 focus:outline-none focus:border-[#2C2A26] transition-colors"
              >
                {MOROCCAN_CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="font-bold text-[#2C2A26] uppercase">{t('storeNameField')}</label>
              <input
                type="text"
                value={profile.company || ''}
                onChange={(e) => setProfile({ ...profile, company: e.target.value })}
                placeholder="Atlas Electronics"
                className="w-full bg-[#FAF8F5] border border-[#E2DDD3] text-[#2C2A26] font-medium rounded-xl p-3 focus:outline-none focus:border-[#2C2A26] transition-colors"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="font-bold text-[#2C2A26] uppercase">{t('bioField')}</label>
              <textarea
                rows={3}
                value={profile.bio || ''}
                onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                placeholder={t('bioPlaceholder')}
                className="w-full bg-[#FAF8F5] border border-[#E2DDD3] text-[#2C2A26] font-medium rounded-xl p-3 focus:outline-none focus:border-[#2C2A26] transition-colors resize-none"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#FAF8F5] flex flex-col sm:flex-row items-center justify-between gap-3">
            {hasSaved ? (
              <span className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-300 px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 animate-pulse">
                <Check className="w-4 h-4 text-emerald-600" />
                <span>{t('profileSavedNotice')}</span>
              </span>
            ) : (
              <span className="text-[11px] text-[#8C8275]">
                {t('profileSyncHint')}
              </span>
            )}
            
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full sm:w-auto px-7 py-3 bg-[#2C2A26] hover:bg-[#423E38] text-white font-bold rounded-xl text-xs transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {savingProfile ? (
                <span>{t('syncingBtn')}</span>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>{t('saveSyncAccountBtn')}</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right side verification & security (1 col wide) */}
        <div className="space-y-6">
          <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#5D5A53]">
                {t('identityVerificationTitle')}
              </h3>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between p-3.5 bg-emerald-50/80 rounded-2xl border border-emerald-200">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-emerald-700" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-emerald-950 block">{t('kycVerificationLabel')}</span>
                    <span className="text-[10px] text-emerald-700 font-semibold">{t('officialVerifiedId')}</span>
                  </div>
                </div>
                <span className="text-[10px] font-extrabold px-2 py-0.5 bg-emerald-200 text-emerald-900 rounded-md uppercase">
                  {t('activeStatus')}
                </span>
              </div>

              <div className="flex items-center justify-between p-3.5 bg-emerald-50/80 rounded-2xl border border-emerald-200">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                    <Mail className="w-5 h-5 text-emerald-700" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-emerald-950 block">{t('emailAuthLabel')}</span>
                    <span className="text-[10px] text-emerald-700 font-semibold">{profile.email || t('verifiedStatus')}</span>
                  </div>
                </div>
                <span className="text-[10px] font-extrabold px-2 py-0.5 bg-emerald-200 text-emerald-900 rounded-md uppercase">
                  {t('verifiedStatus')}
                </span>
              </div>

              <div className="flex items-center justify-between p-3.5 bg-emerald-50/80 rounded-2xl border border-emerald-200">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                    <CreditCard className="w-5 h-5 text-emerald-700" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-emerald-950 block">{t('escrowClearanceLabel')}</span>
                    <span className="text-[10px] text-emerald-700 font-semibold">{t('readyOperationsLabel')}</span>
                  </div>
                </div>
                <span className="text-[10px] font-extrabold px-2 py-0.5 bg-emerald-200 text-emerald-900 rounded-md uppercase">
                  {t('clearedStatus')}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-[#2C2A26] text-[#F5F2EB] rounded-3xl p-6 space-y-4 shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-300 text-[#2C2A26] flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-base text-white">{t('becomeSeller')}</h3>
                <p className="text-[11px] text-[#D6D1C7]">{t('becomeSellerBannerDesc')}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('open-seller-dashboard'))}
              className="w-full py-2.5 bg-amber-300 hover:bg-amber-400 text-[#2C2A26] font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{t('openMySellerStoreBtn')}</span>
              <ArrowRight className={`w-4 h-4 ${isRTL ? 'rotate-180' : ''}`} />
            </button>
          </div>

          <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 space-y-4 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#5D5A53]">{t('securityCloudSyncTitle')}</h3>
            <div className="space-y-3">
              <div className="flex justify-between items-center text-xs p-2.5 bg-[#FAF8F5] rounded-xl border border-[#E2DDD3]">
                <div>
                  <span className="font-bold text-[#2C2A26] block">{t('twoFactorLabel')}</span>
                  <span className="text-[10px] text-[#8C8275]">{t('twoFactorSub')}</span>
                </div>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  {t('enabledStatus')}
                </span>
              </div>

              <div className="flex justify-between items-center text-xs p-2.5 bg-[#FAF8F5] rounded-xl border border-[#E2DDD3]">
                <div>
                  <span className="font-bold text-[#2C2A26] block">{t('remoteStorageLabel')}</span>
                  <span className="text-[10px] text-[#8C8275]">{t('remoteStorageSub')}</span>
                </div>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  {t('synchronizedStatus')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Heart,
  Share2,
  ShieldCheck,
  MessageSquare,
  Check,
  MessageCircle,
  MapPin,
  Eye,
  Package,
  Truck,
  Tag,
  Store,
  ShoppingBag,
  BadgeDollarSign
} from 'lucide-react';
import { Listing } from '../types.js';
import ProjectGallery from './ProjectGallery.js';
import SellerCard from './SellerCard.js';
import ContactModal from './ContactModal.js';
import OfferModal from './OfferModal.js';
import BuyModal from './BuyModal.js';
import { formatCurrency } from '../utils/currency.js';
import { incrementListingViews } from '../services/sellerStore.js';
import { useTranslation } from '../src/context/I18nContext.js';
import { trackViewContent } from '../src/lib/analytics.js';

interface ProjectDetailsProps {
  listing: Listing;
  onBack: () => void;
  isSaved: boolean;
  onToggleSave: (id: string) => void;
  onOpenBuyerDelivery?: (orderId: string) => void;
  onNavigateMessages?: () => void;
  onSelectStore?: (sellerEmail: string) => void;
}

const ProjectDetails: React.FC<ProjectDetailsProps> = ({
  listing,
  onBack,
  isSaved,
  onToggleSave,
  onOpenBuyerDelivery,
  onNavigateMessages,
  onSelectStore
}) => {
  const { t, isRTL, translateCategory, translateCondition } = useTranslation();
  const [activeModal, setActiveModal] = useState<'contact' | 'offer' | 'buy' | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [liveViews, setLiveViews] = useState<number>(
    Number(listing.viewsCount ?? listing.data?.viewsCount ?? 0)
  );

  // Increment product view counter and fire ViewContent pixel event on open
  useEffect(() => {
    if (!listing?.id) return;
    trackViewContent(listing);
    incrementListingViews(listing.id).then((cnt) => {
      if (cnt > 0) setLiveViews(cnt);
    });
  }, [listing?.id]);

  const isSold = useMemo(() => {
    if (
      listing.status === 'Sold' ||
      (listing as any).sellerStatus === 'Sold' ||
      (listing as any).isSold === true ||
      listing.stockQuantity === 0
    ) {
      return true;
    }
    return false;
  }, [listing]);

  const resolvedCondition = listing.condition || listing.data?.condition || 'New';
  const resolvedCity = listing.city || listing.data?.city || listing.seller?.location || 'Casablanca';
  const resolvedStock = listing.stockQuantity !== undefined ? Number(listing.stockQuantity) : (listing.data?.stockQuantity ?? 1);
  const resolvedDelivery = listing.deliveryMethods || listing.data?.deliveryMethods || ['COD', 'National Shipping'];
  const resolvedShippingFee = listing.shippingFee !== undefined ? Number(listing.shippingFee) : (listing.data?.shippingFee ?? 35);
  const resolvedEstimatedDelivery = listing.estimatedDelivery || listing.data?.estimatedDelivery || '24h - 72h';
  const resolvedSpecs = listing.specs || listing.data?.specs || {};
  const resolvedStoreName = listing.storeName || listing.data?.storeName || listing.seller?.storeName || listing.seller?.name || t('footerSellerCardTitle');
  const resolvedOwnerEmail = (listing as any).ownerEmail || (listing as any).seller_email || listing.seller?.email || listing.data?.seller_email || '';

  const resolvedSeller = useMemo(() => {
    const rawAvatar = listing.seller?.avatar || '';
    const safeAvatar = !rawAvatar || rawAvatar.includes('photo-1534528741775-53994a69daeb') ? '' : rawAvatar;

    return {
      ...(listing.seller || {}),
      id: listing.seller?.id || 'seller-1',
      name: resolvedStoreName,
      storeName: resolvedStoreName,
      email: resolvedOwnerEmail,
      avatar: safeAvatar,
      rating: listing.seller?.rating ?? 5.0,
      completedDeals: listing.seller?.completedDeals ?? 0,
      verified: listing.seller?.verified ?? true,
      memberSince: listing.seller?.memberSince || '2025',
      location: resolvedCity,
      responseRate: listing.seller?.responseRate || '< 1 hour',
      bio: listing.seller?.bio || `${t('verifiedSeller')} (${resolvedCity})`
    };
  }, [listing, resolvedStoreName, resolvedOwnerEmail, resolvedCity, t]);

  const resolvedWhatsapp = useMemo(() => {
    const direct =
      listing.whatsappNumber ||
      listing.seller?.whatsapp ||
      (listing.handoverCredentials as any)?.whatsappNumber ||
      (listing.data as any)?.whatsappNumber;
    if (direct && typeof direct === 'string' && direct.trim().length > 0) {
      return direct.trim();
    }
    return null;
  }, [listing]);

  const handleShare = () => {
    try {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {}
  };

  const specEntries = [
    { label: t('specBrand'), value: listing.brand || resolvedSpecs.brand },
    { label: t('specModel'), value: resolvedSpecs.model },
    { label: t('specCondition'), value: translateCondition(resolvedCondition) },
    { label: t('specColor'), value: resolvedSpecs.color },
    { label: t('specSize'), value: resolvedSpecs.size },
    { label: t('specMaterial'), value: resolvedSpecs.material },
    { label: t('specWarranty'), value: resolvedSpecs.warranty },
    { label: t('specYear'), value: resolvedSpecs.year }
  ].filter((item) => item.value && String(item.value).trim().length > 0);

  return (
    <div className="min-h-screen pb-24 pt-20 px-4 sm:px-8 lg:px-12 w-full max-w-[1440px] mx-auto space-y-6" id="project-details-page">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-b border-[#E2DDD3] pb-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#E2DDD3] hover:border-[#2C2A26] text-[#2C2A26] rounded-xl text-sm font-semibold transition-all shadow-2xs cursor-pointer"
          id="back-to-marketplace-btn"
        >
          <ArrowLeft className={`w-4 h-4 ${isRTL ? 'rotate-180' : ''}`} />
          <span>{t('backToMarketplace')}</span>
        </button>

        <div className="flex items-center gap-3">
          <button
            onClick={handleShare}
            className="p-2.5 bg-white border border-[#E2DDD3] hover:border-[#2C2A26] rounded-xl text-[#2C2A26] text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check className="w-4 h-4 text-emerald-600" />
                <span>{t('linkCopied')}</span>
              </>
            ) : (
              <>
                <Share2 className="w-4 h-4" />
                <span className="hidden sm:inline">{t('shareBtn')}</span>
              </>
            )}
          </button>

          <button
            onClick={() => onToggleSave(listing.id)}
            className={`p-2.5 border rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              isSaved
                ? 'bg-red-50 border-red-200 text-red-600'
                : 'bg-white border-[#E2DDD3] text-[#2C2A26] hover:border-[#2C2A26]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isSaved ? 'fill-red-500 text-red-500' : ''}`} />
            <span className="hidden sm:inline">{isSaved ? t('savedProductBtn') : t('saveProductBtn')}</span>
          </button>
        </div>
      </div>

      {/* Sold / Out of Stock Alert */}
      {isSold && (
        <div className="bg-red-600 text-white rounded-2xl p-4 shadow-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Check className="w-5 h-5" />
            <div>
              <h3 className="font-serif font-bold text-base">
                {listing.stockQuantity === 0 ? t('currentlyOutOfStock') : t('itemHasBeenSold')}
              </h3>
              <p className="text-xs text-white/90">
                {t('soldAlertSub')} (<strong>{resolvedStoreName}</strong>)
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Product Header Card */}
      <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 sm:p-8 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-3 py-1 bg-[#2C2A26] text-[#F5F2EB] font-bold rounded-lg">
                {translateCategory(listing.category)}
              </span>
              <span
                className={`px-3 py-1 font-bold rounded-lg ${
                  resolvedCondition === 'New'
                    ? 'bg-emerald-100 text-emerald-800'
                    : resolvedCondition === 'Like New'
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {translateCondition(resolvedCondition)}
              </span>
              <span className="px-3 py-1 bg-[#F5F2EB] text-[#2C2A26] border border-[#E2DDD3] font-semibold rounded-lg inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-rose-600" />
                {resolvedCity}
                {listing.neighborhood ? ` • ${listing.neighborhood}` : ''}
              </span>
            </div>

            <h1 className="font-serif font-bold text-2xl sm:text-4xl text-[#2C2A26] leading-tight">
              {listing.title}
            </h1>
            {listing.tagline && (
              <p className="text-sm sm:text-base text-[#5D5A53]">{listing.tagline}</p>
            )}
          </div>

          {/* Price Box */}
          <div className={`bg-[#FDFCF9] border-2 border-[#2C2A26] rounded-2xl p-5 min-w-[230px] ${isRTL ? 'text-left' : 'text-right'} space-y-2 shadow-sm`}>
            <span className="text-xs font-bold uppercase tracking-wider text-[#8C8275] block">
              {t('productPrice')}
            </span>
            <div className={`flex items-baseline ${isRTL ? 'justify-start' : 'justify-end'} gap-2`}>
              {listing.originalPrice && listing.originalPrice > listing.askingPrice && (
                <span className="text-sm text-[#8C8275] line-through">
                  {formatCurrency(listing.originalPrice, listing.currency)}
                </span>
              )}
              <span className="font-serif font-bold text-3xl text-[#2C2A26]">
                {formatCurrency(listing.askingPrice, listing.currency)}
              </span>
            </div>
            <div className="pt-2 border-t border-[#E2DDD3] text-xs space-y-1 text-[#5D5A53]">
              <div className="flex justify-between gap-4">
                <span>{t('shippingFeeLabel')}:</span>
                <strong className="text-[#2C2A26]">
                  {resolvedShippingFee > 0 ? formatCurrency(resolvedShippingFee, listing.currency) : t('freeShipping')}
                </strong>
              </div>
              <div className="flex justify-between gap-4">
                <span>{t('negotiableLabel')}:</span>
                <strong className={listing.isNegotiable ? 'text-emerald-700' : 'text-[#5D5A53]'}>
                  {listing.isNegotiable ? t('yesOpenToOffers') : t('fixedPriceLabel')}
                </strong>
              </div>
            </div>
          </div>
        </div>

        {/* Highlights Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#E2DDD3] text-xs">
          <div className="p-3 bg-[#F5F2EB] rounded-xl">
            <span className="text-[#8C8275] uppercase font-bold block text-[10px]">{t('stockStatusLabel')}</span>
            <span className="font-bold text-[#2C2A26] text-sm flex items-center gap-1 mt-0.5">
              <Package className="w-3.5 h-3.5 text-amber-700" />
              {resolvedStock > 0 ? `${resolvedStock} ${t('availableLabel')}` : t('soldOutLabel')}
            </span>
          </div>

          <div className="p-3 bg-[#F5F2EB] rounded-xl">
            <span className="text-[#8C8275] uppercase font-bold block text-[10px]">{t('productViewsLabel')}</span>
            <span className="font-bold text-[#2C2A26] text-sm flex items-center gap-1 mt-0.5">
              <Eye className="w-3.5 h-3.5 text-blue-600" />
              {liveViews} {t('viewsLabel')}
            </span>
          </div>

          <div className="p-3 bg-[#F5F2EB] rounded-xl">
            <span className="text-[#8C8275] uppercase font-bold block text-[10px]">{t('deliverySpeedLabel')}</span>
            <span className="font-bold text-[#2C2A26] text-sm flex items-center gap-1 mt-0.5">
              <Truck className="w-3.5 h-3.5 text-emerald-600" />
              {resolvedEstimatedDelivery}
            </span>
          </div>

          <div className="p-3 bg-[#F5F2EB] rounded-xl">
            <span className="text-[#8C8275] uppercase font-bold block text-[10px]">{t('paymentProtectionLabel')}</span>
            <span className="font-bold text-emerald-700 text-sm flex items-center gap-1 mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              {t('codAndEscrow')}
            </span>
          </div>
        </div>
      </div>

      {/* Product Photos Gallery */}
      <ProjectGallery images={listing.gallery} title={listing.title} />

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Full Description */}
          <div className="bg-white border border-[#E2DDD3] rounded-2xl p-6 space-y-3 shadow-sm">
            <h2 className="font-serif font-bold text-xl text-[#2C2A26] border-b border-[#E2DDD3] pb-3">
              {t('productDescriptionTitle')}
            </h2>
            <p className="text-sm text-[#5D5A53] leading-relaxed whitespace-pre-line">
              {listing.longDescription || listing.description || t('noDescriptionProvided')}
            </p>
          </div>

          {/* Specifications Table */}
          {specEntries.length > 0 && (
            <div className="bg-white border border-[#E2DDD3] rounded-2xl p-6 space-y-4 shadow-sm">
              <h2 className="font-serif font-bold text-xl text-[#2C2A26] border-b border-[#E2DDD3] pb-3 flex items-center gap-2">
                <Tag className="w-4 h-4 text-amber-700" />
                <span>{t('productSpecsTitle')}</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {specEntries.map((spec) => (
                  <div
                    key={spec.label}
                    className="p-3 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-[#8C8275] uppercase">{spec.label}</span>
                    <span className="font-semibold text-[#2C2A26]">{spec.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Delivery & Payment Options */}
          <div className="bg-white border border-[#E2DDD3] rounded-2xl p-6 space-y-4 shadow-sm">
            <h2 className="font-serif font-bold text-xl text-[#2C2A26] border-b border-[#E2DDD3] pb-3 flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-600" />
              <span>{t('deliveryPaymentTitle')}</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              {resolvedDelivery.map((method) => (
                <span
                  key={method}
                  className="px-3 py-1.5 bg-[#F5F2EB] border border-[#E2DDD3] text-[#2C2A26] rounded-xl text-xs font-semibold flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {method === 'COD' ? t('codMethodLabel') : method}
                  </span>
                </span>
              ))}
            </div>
            <p className="text-xs text-[#5D5A53]">
              {t('estimatedDeliveryPrefix')} <strong>{resolvedEstimatedDelivery}</strong>. {t('shippingFeePrefix')}{' '}
              <strong>{resolvedShippingFee > 0 ? formatCurrency(resolvedShippingFee, listing.currency) : t('freeLabel')}</strong>.
            </p>
          </div>
        </div>

        {/* Right Sticky Actions Sidebar */}
        <div className="space-y-6">
          <div className="bg-white border-2 border-[#2C2A26] rounded-2xl p-6 space-y-4 shadow-md sticky top-24">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2DDD3]">
              <div>
                <span className="text-xs text-[#8C8275] font-bold uppercase block">
                  {isSold ? t('soldOutLabel') : t('orderNowLabel')}
                </span>
                <span className={`font-serif font-bold text-2xl ${isSold ? 'text-red-700' : 'text-[#2C2A26]'}`}>
                  {formatCurrency(listing.askingPrice, listing.currency)}
                </span>
              </div>
              <span className="px-2.5 py-1 bg-amber-100 text-amber-900 text-xs font-bold rounded-lg">
                {translateCondition(resolvedCondition)}
              </span>
            </div>

            <div className="space-y-2.5">
              {isSold ? (
                <div className="w-full py-3 bg-red-50 text-red-800 border border-red-200 rounded-xl text-sm font-bold text-center">
                  {t('soldOutBanner')}
                </div>
              ) : (
                <button
                  onClick={() => setActiveModal('buy')}
                  className="w-full py-3.5 bg-[#2C2A26] text-[#F5F2EB] rounded-xl text-sm font-bold hover:bg-[#423E38] transition-all flex items-center justify-center gap-2 shadow-md cursor-pointer"
                  id="buy-now-btn"
                >
                  <ShoppingBag className="w-4 h-4 text-amber-300" />
                  <span>{t('orderNowBtn')}</span>
                </button>
              )}

              {resolvedWhatsapp && (
                <a
                  href={`https://wa.me/${resolvedWhatsapp.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 shadow"
                  id="whatsapp-direct-btn"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{t('whatsappSellerBtn')} ({resolvedWhatsapp})</span>
                </a>
              )}

              <button
                onClick={() => setActiveModal('contact')}
                className="w-full py-3 bg-white text-[#2C2A26] border border-[#E2DDD3] hover:border-[#2C2A26] rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer"
                id="contact-seller-btn"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{t('messageSellerBtn')}</span>
              </button>

              {!isSold && (
                <button
                  onClick={() => setActiveModal('offer')}
                  className="w-full py-2.5 bg-[#F5F2EB] text-[#2C2A26] hover:bg-[#EAE5D9] rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  id="make-offer-btn"
                >
                  <BadgeDollarSign className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{t('makeOfferBtn')}</span>
                </button>
              )}
            </div>

            <p className="text-[11px] text-[#8C8275] text-center pt-2 border-t border-[#E2DDD3]">
              {t('buyerGuaranteeNote')}
            </p>
          </div>

          {/* Store Card */}
          <div className="bg-white border border-[#E2DDD3] rounded-2xl p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8C8275]">
                <Store className="w-4 h-4 text-amber-700" />
                <span>{t('sellerStoreLabel')}</span>
              </div>
              {onSelectStore && (resolvedOwnerEmail || resolvedStoreName) && (
                <button
                  type="button"
                  onClick={() => onSelectStore(resolvedOwnerEmail || resolvedStoreName)}
                  className="text-xs font-bold text-amber-800 hover:underline cursor-pointer"
                >
                  {t('viewStoreItems')} {isRTL ? '←' : '→'}
                </button>
              )}
            </div>
            <SellerCard
              seller={resolvedSeller}
              onOpenContactModal={() => setActiveModal('contact')}
              onOpenOfferModal={() => setActiveModal('offer')}
            />
          </div>
        </div>
      </div>

      {/* Modals */}
      <ContactModal
        listing={listing}
        isOpen={activeModal === 'contact'}
        onClose={() => setActiveModal(null)}
        onNavigateToMessages={onNavigateMessages}
      />

      <OfferModal
        listing={listing}
        isOpen={activeModal === 'offer'}
        onClose={() => setActiveModal(null)}
      />

      <BuyModal
        listing={listing}
        isOpen={activeModal === 'buy'}
        onClose={() => setActiveModal(null)}
        onOrderCreated={(ord) => {
          setActiveModal(null);
          if (onOpenBuyerDelivery) {
            onOpenBuyerDelivery(ord.id);
          }
        }}
      />
    </div>
  );
};

export default ProjectDetails;

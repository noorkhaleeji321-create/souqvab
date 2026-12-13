import React from 'react';
import { 
  ShieldCheck, 
  MapPin, 
  Calendar, 
  MessageSquare, 
  DollarSign, 
  Star, 
  Award,
  MessageCircle
} from 'lucide-react';
import { SellerInfo } from '../types.js';
import { useTranslation } from '../src/context/I18nContext.js';

interface SellerCardProps {
  seller: SellerInfo;
  onOpenContactModal: () => void;
  onOpenOfferModal: () => void;
}

const SellerCard: React.FC<SellerCardProps> = ({
  seller,
  onOpenContactModal,
  onOpenOfferModal
}) => {
  const { t, dir } = useTranslation();

  const safeSeller = seller || {
    id: 'sel-default',
    name: t('verifiedSeller'),
    avatar: '',
    rating: 5.0,
    completedDeals: 12,
    verified: true,
    memberSince: '2024',
    location: 'Casablanca, Morocco',
    responseRate: '< 1h',
    bio: ''
  };

  const hasValidCustomAvatar = safeSeller.avatar && 
    !safeSeller.avatar.includes('photo-1534528741775-53994a69daeb') && 
    (safeSeller.avatar.startsWith('data:image/') || safeSeller.avatar.startsWith('http'));

  const sellerName = safeSeller.name || t('verifiedSeller');
  const nameInitials = sellerName.slice(0, 2).toUpperCase();

  return (
    <div dir={dir} className="bg-white border border-[#E2DDD3] rounded-2xl p-6 space-y-6 shadow-sm">
      <div className="flex items-center justify-between pb-4 border-b border-[#E2DDD3]">
        <h3 className="font-serif font-bold text-lg text-[#2C2A26]">
          {t('sellerProfileTitle')}
        </h3>
        {safeSeller.verified && (
          <span className="text-xs font-bold px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t('sellerIdVerifiedBadge')}</span>
          </span>
        )}
      </div>

      {/* Profile Header */}
      <div className="flex items-start gap-4">
        {hasValidCustomAvatar ? (
          <img
            src={safeSeller.avatar}
            alt={sellerName}
            className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-600 shadow-sm shrink-0"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-16 h-16 rounded-2xl bg-[#2C2A26] text-[#F5F2EB] flex items-center justify-center font-bold font-serif text-2xl border border-[#E2DDD3] shadow-inner shrink-0">
            {nameInitials}
          </div>
        )}
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <h4 className="font-bold text-lg text-[#2C2A26]">{sellerName}</h4>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#5D5A53]">
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#8C8275]" />
              <span>{safeSeller.location || 'Morocco'}</span>
            </span>
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#8C8275]" />
              <span>{t('sellerMemberSince')} {safeSeller.memberSince || '2024'}</span>
            </span>
          </div>
          <div className="flex items-center gap-1 text-xs font-bold text-amber-900 pt-0.5">
            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
            <span>{safeSeller.rating ?? 5.0} / 5.0</span>
            <span className="text-[#8C8275] font-normal">
              ({safeSeller.completedDeals ?? 12} {t('sellerCompletedDeals')})
            </span>
          </div>
        </div>
      </div>

      {/* Seller Bio */}
      <p className="text-xs text-[#5D5A53] leading-relaxed bg-[#FDFCF9] p-3 rounded-xl border border-[#E2DDD3]">
        "{safeSeller.bio || t('footerSellerCardDesc')}"
      </p>

      {/* Response Metrics */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="p-2.5 bg-[#F5F2EB] rounded-xl text-center">
          <span className="text-[10px] uppercase font-bold text-[#8C8275] block">
            {t('sellerResponseRate')}
          </span>
          <span className="font-bold text-[#2C2A26] text-sm">{safeSeller.responseRate || '< 1h'}</span>
        </div>
        <div className="p-2.5 bg-[#F5F2EB] rounded-xl text-center">
          <span className="text-[10px] uppercase font-bold text-[#8C8275] block">
            {t('sellerShippingScore')}
          </span>
          <span className="font-bold text-emerald-700 text-sm">{t('sellerFastDispatch')}</span>
        </div>
      </div>

      {/* Actions */}
      <div className="space-y-2 pt-2">
        {safeSeller.whatsapp && (
          <a
            href={`https://wa.me/${safeSeller.whatsapp.replace(/[^0-9]/g, '')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2 shadow"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{t('sellerChatWhatsapp')} ({safeSeller.whatsapp})</span>
          </a>
        )}

        <button
          onClick={onOpenContactModal}
          className="w-full py-3 bg-[#2C2A26] text-[#F5F2EB] rounded-xl text-sm font-semibold hover:bg-[#423E38] transition-all flex items-center justify-center gap-2 shadow"
        >
          <MessageSquare className="w-4 h-4" />
          <span>{t('contactSeller')}</span>
        </button>

        <button
          onClick={onOpenOfferModal}
          className="w-full py-2.5 bg-white text-[#2C2A26] border border-[#E2DDD3] hover:border-[#2C2A26] rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2"
        >
          <DollarSign className="w-4 h-4 text-emerald-600" />
          <span>{t('makeOfferBtn')}</span>
        </button>
      </div>
    </div>
  );
};

export default SellerCard;

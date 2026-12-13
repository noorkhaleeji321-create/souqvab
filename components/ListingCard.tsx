import React, { useState } from 'react';
import {
  Heart,
  Trash2,
  CheckCircle2,
  ShoppingBag,
  Package
} from 'lucide-react';
import { Listing } from '../types.js';
import { formatCurrency } from '../utils/currency.js';
import { useTranslation } from '../src/context/I18nContext.js';
import defaultProductImg from '../src/assets/images/souqvab_default_product_1796898418463.jpg';

interface ListingCardProps {
  listing: Listing;
  isSaved: boolean;
  onToggleSave: (listingId: string) => void;
  onViewDetails: (listing: Listing) => void;
  onBuyNow?: (listing: Listing) => void;
  onDeleteListing?: (listingId: string) => void;
  onSelectSeller?: (sellerEmail: string, storeName: string) => void;
}

const ListingCard: React.FC<ListingCardProps> = ({
  listing,
  isSaved,
  onToggleSave,
  onViewDetails,
  onBuyNow,
  onDeleteListing
}) => {
  const { t, isRTL, translateCategory, translateCondition } = useTranslation();
  const [imgError, setImgError] = useState(false);

  const isSold = React.useMemo(() => {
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
  const resolvedCity = listing.city || listing.data?.city || listing.seller?.location || '';
  const resolvedStock =
    listing.stockQuantity !== undefined ? Number(listing.stockQuantity) : (listing.data?.stockQuantity ?? 1);

  const rawImgUrl = listing.imageUrl && !listing.imageUrl.includes('unsplash.com') ? listing.imageUrl : '';
  const imgSrc = !imgError ? (rawImgUrl || defaultProductImg) : '';

  return (
    <div
      className={`bg-white border rounded-xl sm:rounded-2xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md flex flex-col justify-between group relative ${
        isSold ? 'border-red-200' : 'border-[#E6E1D8] hover:border-[#2C2A26]/35'
      }`}
      id={`listing-card-${listing.id}`}
    >
      <div>
        {/* Image-First Showcase (65–75% of card height) */}
        <div
          onClick={() => onViewDetails(listing)}
          className="relative aspect-square sm:aspect-[4/3] w-full bg-[#F5F2EB] overflow-hidden cursor-pointer"
        >
          {imgSrc ? (
            <img
              src={imgSrc}
              alt={listing.title}
              onError={() => setImgError(true)}
              className={`w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300 ${
                isSold ? 'grayscale-[30%] opacity-80' : ''
              }`}
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#F5F2EB] to-[#EAE5D9] flex flex-col items-center justify-center p-3 text-center gap-1.5">
              <Package className="w-7 h-7 text-[#8C8275]" />
              <span className="text-[11px] font-medium text-[#5D5A53] line-clamp-2">{listing.title}</span>
            </div>
          )}

          {isSold && (
            <div className="absolute inset-0 bg-black/35 flex items-center justify-center pointer-events-none">
              <div className="px-3 py-1 bg-red-600/95 text-white rounded-lg shadow-md flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
                <span className="text-[11px] font-bold tracking-wide uppercase">
                  {listing.stockQuantity === 0 ? t('outOfStockBadge') : t('soldBadge')}
                </span>
              </div>
            </div>
          )}

          {/* Minimal Top-Right Actions (Save & Optional Admin Delete) */}
          <div className={`absolute top-2 ${isRTL ? 'left-2' : 'right-2'} flex items-center gap-1.5 z-10`}>
            {onDeleteListing && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (window.confirm(`${t('confirmDeleteListing')} (${listing.title})`)) {
                    onDeleteListing(listing.id);
                  }
                }}
                className="w-8 h-8 rounded-full bg-red-600/90 hover:bg-red-700 text-white flex items-center justify-center transition-colors shadow-sm cursor-pointer"
                title={t('confirmDeleteListing')}
                aria-label={t('confirmDeleteListing')}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(listing.id);
              }}
              className="w-8 h-8 rounded-full bg-white/95 text-[#2C2A26] hover:bg-white flex items-center justify-center transition-colors shadow-sm cursor-pointer"
              title={isSaved ? t('savedProductBtn') : t('saveProductBtn')}
              aria-label={isSaved ? t('savedProductBtn') : t('saveProductBtn')}
            >
              <Heart
                className={`w-3.5 h-3.5 transition-colors ${
                  isSaved ? 'fill-red-500 text-red-500' : 'text-[#2C2A26]'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Clean Unboxed Product Metadata & Title */}
        <div className="p-2.5 sm:p-3.5 space-y-1">
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-[#8C8275] truncate">
            <span className="truncate">{translateCategory(listing.category)}</span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0">{translateCondition(resolvedCondition)}</span>
            {resolvedCity && (
              <>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="hidden sm:inline truncate">{resolvedCity}</span>
              </>
            )}
          </div>

          <h3
            onClick={() => onViewDetails(listing)}
            className="font-serif font-bold text-[#2C2A26] text-[13px] sm:text-[15px] leading-snug group-hover:text-amber-800 transition-colors cursor-pointer line-clamp-2 min-h-[2.3rem] sm:min-h-[2.6rem]"
          >
            {listing.title}
          </h3>

          <div className="text-[10px] sm:text-[11px] text-[#787166] tabular-nums truncate">
            {resolvedStock > 0 ? `${resolvedStock} ${t('inStockLabel')}` : t('soldOutLabel')}
          </div>
        </div>
      </div>

      {/* Footer: Price & Direct Purchase CTA Only (No WhatsApp) */}
      <div className="px-2.5 py-2 sm:px-3.5 sm:py-2.5 bg-[#FDFCF9] border-t border-[#E6E1D8] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span
              className={`text-[13px] sm:text-[15px] font-serif font-bold tabular-nums whitespace-nowrap ${
                isSold ? 'text-red-700 line-through' : 'text-[#2C2A26]'
              }`}
            >
              {formatCurrency(listing.askingPrice, listing.currency)}
            </span>
            {listing.originalPrice && listing.originalPrice > listing.askingPrice && (
              <span className="text-[10px] text-[#8C8275] line-through tabular-nums hidden sm:inline">
                {formatCurrency(listing.originalPrice, listing.currency)}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!isSold && onBuyNow) {
              onBuyNow(listing);
            } else {
              onViewDetails(listing);
            }
          }}
          className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
            isSold
              ? 'bg-red-50 hover:bg-red-100 text-red-800 border border-red-200'
              : 'bg-[#2C2A26] text-[#F5F2EB] hover:bg-[#423E38]'
          }`}
        >
          {!isSold && <ShoppingBag className="w-3 h-3 shrink-0" />}
          <span>{isSold ? t('soldBtn') : t('buyDirectBtn')}</span>
        </button>
      </div>
    </div>
  );
};

export default ListingCard;

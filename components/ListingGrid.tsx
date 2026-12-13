import React from 'react';
import { SearchX, RotateCcw } from 'lucide-react';
import { Listing } from '../types.js';
import { useTranslation } from '../src/context/I18nContext.js';
import ListingCard from './ListingCard.js';

interface ListingGridProps {
  listings: Listing[];
  isLoading: boolean;
  savedIds: string[];
  onToggleSave: (id: string) => void;
  onViewDetails: (listing: Listing) => void;
  onBuyNow?: (listing: Listing) => void;
  onResetFilters: () => void;
  activeFilterSummary?: string;
  onDeleteListing?: (id: string) => void;
  onSelectSeller?: (sellerEmail: string, storeName: string) => void;
}

const ListingGrid: React.FC<ListingGridProps> = ({
  listings,
  isLoading,
  savedIds,
  onToggleSave,
  onViewDetails,
  onBuyNow,
  onResetFilters,
  activeFilterSummary,
  onDeleteListing
}) => {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div
            key={i}
            className="bg-white border border-[#E2DDD3] rounded-xl sm:rounded-2xl overflow-hidden animate-pulse"
          >
            <div className="aspect-square sm:aspect-[4/3] bg-[#EAE5D9] w-full" />
            <div className="p-3 space-y-2">
              <div className="h-3 bg-[#EAE5D9] rounded w-2/3" />
              <div className="h-4 bg-[#EAE5D9] rounded w-full" />
              <div className="flex justify-between items-center pt-2 border-t border-[#E2DDD3]/60">
                <div className="h-4 w-16 bg-[#EAE5D9] rounded" />
                <div className="h-7 w-16 bg-[#2C2A26]/20 rounded-lg" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (listings.length === 0) {
    return (
      <div className="bg-white border border-[#E2DDD3] rounded-2xl p-8 sm:p-10 text-center max-w-2xl mx-auto my-6 space-y-4">
        <div className="w-14 h-14 bg-[#F5F2EB] rounded-2xl text-[#8C8275] flex items-center justify-center mx-auto">
          <SearchX className="w-7 h-7 text-[#2C2A26]" />
        </div>
        <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#2C2A26]">
          {t('noProductsFound')}
        </h3>
        <div className="pt-2">
          <button
            onClick={onResetFilters}
            className="px-6 py-2.5 bg-[#2C2A26] text-[#F5F2EB] rounded-xl text-sm font-semibold hover:bg-[#423E38] transition-all inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{t('resetFilters')}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-[#E2DDD3]">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#2C2A26] tabular-nums">
          <span>
            {listings.length} {t('productsCount')}
          </span>
          {activeFilterSummary && (
            <span className="text-xs text-[#8C8275] font-normal hidden sm:inline">
              · {activeFilterSummary}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
        {listings.map((listing) => (
          <ListingCard
            key={listing.id}
            listing={listing}
            isSaved={(savedIds || []).includes(listing.id)}
            onToggleSave={onToggleSave}
            onViewDetails={onViewDetails}
            onBuyNow={onBuyNow}
            onDeleteListing={onDeleteListing}
          />
        ))}
      </div>
    </div>
  );
};

export default ListingGrid;

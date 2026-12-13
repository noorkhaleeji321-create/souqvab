import React from 'react';
import {
  Sparkles,
  Tag,
  Eye,
  Clock,
  MapPin,
  ArrowRight
} from 'lucide-react';
import { Listing, FilterOptions } from '../types.js';
import { MOROCCAN_CITIES } from '../data/mockListings.js';
import { useTranslation } from '../src/context/I18nContext.js';
import ListingCard from './ListingCard.js';

interface HomeMarketplaceSectionsProps {
  allListings: Listing[];
  savedIds: string[];
  buyerCity: string;
  onChangeBuyerCity: (city: string) => void;
  onToggleSave: (id: string) => void;
  onViewDetails: (listing: Listing) => void;
  onBuyNow?: (listing: Listing) => void;
  onApplyFilter: (updated: Partial<FilterOptions>) => void;
  onBecomeSeller?: () => void;
  onDeleteListing?: (id: string) => void;
}

const HomeMarketplaceSections: React.FC<HomeMarketplaceSectionsProps> = ({
  allListings,
  savedIds,
  buyerCity,
  onChangeBuyerCity,
  onToggleSave,
  onViewDetails,
  onBuyNow,
  onApplyFilter,
  onDeleteListing
}) => {
  const { t, isRTL } = useTranslation();

  const newProducts = React.useMemo(
    () => allListings.filter((l) => (l.condition || l.data?.condition || 'New') === 'New').slice(0, 4),
    [allListings]
  );

  const usedProducts = React.useMemo(
    () =>
      allListings
        .filter((l) => {
          const cond = l.condition || l.data?.condition;
          return cond === 'Used' || cond === 'Like New';
        })
        .slice(0, 4),
    [allListings]
  );

  const mostViewedProducts = React.useMemo(
    () =>
      [...allListings]
        .sort((a, b) => Number(b.viewsCount ?? b.data?.viewsCount ?? 0) - Number(a.viewsCount ?? a.data?.viewsCount ?? 0))
        .slice(0, 4),
    [allListings]
  );

  const latestListings = React.useMemo(
    () =>
      [...allListings]
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
        .slice(0, 4),
    [allListings]
  );

  const nearCityProducts = React.useMemo(() => {
    const cityNorm = (buyerCity || 'Casablanca').toLowerCase().trim();
    return allListings
      .filter((l) => {
        const lCity = (l.city || l.data?.city || l.seller?.location || '').toLowerCase();
        return lCity.includes(cityNorm);
      })
      .slice(0, 4);
  }, [allListings, buyerCity]);

  const scrollToCatalog = () => {
    setTimeout(() => {
      document.getElementById('marketplace-catalog')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  if (allListings.length === 0) {
    return null;
  }

  const showDetailedFeeds = allListings.length > 3;

  const renderSection = (
    id: string,
    title: string,
    icon: React.ReactNode,
    items: Listing[],
    onViewAll: () => void,
    rightExtra?: React.ReactNode
  ) => {
    if (items.length === 0) return null;
    return (
      <section id={id} className="space-y-3 pt-4 border-t border-[#E2DDD3]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {icon}
            <h2 className="font-serif font-bold text-base sm:text-lg text-[#2C2A26]">
              {title}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {rightExtra}
            <button
              type="button"
              onClick={() => {
                onViewAll();
                scrollToCatalog();
              }}
              className="text-xs font-bold text-[#2C2A26] hover:text-amber-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{t('viewAll')}</span>
              <ArrowRight className={`w-3.5 h-3.5 ${isRTL ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
          {items.map((listing) => (
            <ListingCard
              key={`${id}-${listing.id}`}
              listing={listing}
              isSaved={(savedIds || []).includes(listing.id)}
              onToggleSave={onToggleSave}
              onViewDetails={onViewDetails}
              onBuyNow={onBuyNow}
              onDeleteListing={onDeleteListing}
            />
          ))}
        </div>
      </section>
    );
  };

  if (!showDetailedFeeds) {
    return null;
  }

  return (
    <div className="space-y-6">
      {renderSection(
        'section-new-products',
        t('newProducts'),
        <Sparkles className="w-4 h-4 text-emerald-600" />,
        newProducts,
        () => onApplyFilter({ condition: 'New', sortBy: 'newest' })
      )}

      {renderSection(
        'section-used-products',
        t('usedProducts'),
        <Tag className="w-4 h-4 text-amber-600" />,
        usedProducts,
        () => onApplyFilter({ condition: 'Used', sortBy: 'newest' })
      )}

      {renderSection(
        'section-most-viewed',
        t('mostViewed'),
        <Eye className="w-4 h-4 text-blue-600" />,
        mostViewedProducts,
        () => onApplyFilter({ sortBy: 'most-viewed', condition: 'All' })
      )}

      {renderSection(
        'section-latest-listings',
        t('latestListings'),
        <Clock className="w-4 h-4 text-[#2C2A26]" />,
        latestListings,
        () => onApplyFilter({ sortBy: 'newest', condition: 'All' })
      )}

      {renderSection(
        'section-near-city',
        `${t('nearYourCity')} (${buyerCity})`,
        <MapPin className="w-4 h-4 text-rose-600" />,
        nearCityProducts,
        () => onApplyFilter({ city: buyerCity }),
        <select
          value={buyerCity}
          onChange={(e) => onChangeBuyerCity(e.target.value)}
          className="bg-white border border-[#E2DDD3] text-[#2C2A26] text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#2C2A26]"
          aria-label="Your City"
        >
          {MOROCCAN_CITIES.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
      )}
    </div>
  );
};

export default HomeMarketplaceSections;

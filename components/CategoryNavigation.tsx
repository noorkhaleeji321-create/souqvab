import React from 'react';
import {
  Grid,
  Smartphone,
  Shirt,
  Sofa,
  Car,
  Zap,
  Dumbbell,
  Sparkles,
  BookOpen,
  Tag,
  Eye,
  Clock,
  MapPin,
  ShoppingBag
} from 'lucide-react';
import { CategoryType } from '../types.js';
import { useTranslation } from '../src/context/I18nContext.js';

export type MarketplacePrimaryTab = 'all' | 'new' | 'most-viewed' | 'latest' | 'near-city';

interface CategoryNavigationProps {
  categories: { id: CategoryType; label: string; count: number }[];
  selectedCategory: CategoryType;
  onSelectCategory: (category: CategoryType) => void;
  activeTab?: MarketplacePrimaryTab;
  onSelectTab?: (tab: MarketplacePrimaryTab) => void;
  tabCounts?: {
    all: number;
    new: number;
    mostViewed: number;
    latest: number;
    nearCity: number;
  };
  buyerCity?: string;
}

const getCategoryIcon = (id: CategoryType) => {
  switch (id) {
    case 'All':
      return Grid;
    case 'Electronics':
      return Smartphone;
    case 'Fashion':
      return Shirt;
    case 'Home & Garden':
      return Sofa;
    case 'Vehicles':
      return Car;
    case 'Appliances':
      return Zap;
    case 'Sports & Hobbies':
      return Dumbbell;
    case 'Beauty & Care':
      return Sparkles;
    case 'Books & Collectibles':
      return BookOpen;
    default:
      return Tag;
  }
};

const getCategoryTranslationKey = (id: CategoryType): string | null => {
  switch (id) {
    case 'All':
      return 'allCategories';
    case 'Electronics':
      return 'catElectronics';
    case 'Fashion':
      return 'catFashion';
    case 'Home & Garden':
      return 'catHome';
    case 'Vehicles':
      return 'catVehicles';
    case 'Appliances':
      return 'catAppliances';
    case 'Sports & Hobbies':
      return 'catSports';
    case 'Beauty & Care':
      return 'catBeauty';
    case 'Books & Collectibles':
      return 'catBooks';
    default:
      return null;
  }
};

const CategoryNavigation: React.FC<CategoryNavigationProps> = ({
  categories,
  selectedCategory,
  onSelectCategory,
  activeTab = 'all',
  onSelectTab,
  tabCounts,
  buyerCity = 'Casablanca'
}) => {
  const { t } = useTranslation();

  // Categories with products or selected
  const visibleCategories = React.useMemo(() => {
    return categories.filter(
      (cat) => cat.id === 'All' || cat.count > 0 || selectedCategory === cat.id
    );
  }, [categories, selectedCategory]);

  const primaryTabs: {
    id: MarketplacePrimaryTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
    badgeColor?: string;
  }[] = [
    {
      id: 'all',
      label: t('allMarketplaceProducts'),
      icon: ShoppingBag,
      count: tabCounts?.all
    },
    {
      id: 'new',
      label: t('newProducts'),
      icon: Sparkles,
      count: tabCounts?.new,
      badgeColor: 'text-emerald-700 bg-emerald-50'
    },
    {
      id: 'most-viewed',
      label: t('mostViewed'),
      icon: Eye,
      count: tabCounts?.mostViewed
    },
    {
      id: 'latest',
      label: t('latestListings'),
      icon: Clock,
      count: tabCounts?.latest
    },
    {
      id: 'near-city',
      label: `${t('nearYourCity')} (${buyerCity})`,
      icon: MapPin,
      count: tabCounts?.nearCity,
      badgeColor: 'text-rose-700 bg-rose-50'
    }
  ];

  return (
    <section className="w-full py-2 space-y-3" id="categories-section">
      <div className="flex items-center justify-between">
        <h2 className="text-sm sm:text-base font-serif font-bold text-[#2C2A26] flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-600 inline-block"></span>
          {t('mainCategories')}
        </h2>
      </div>



      {/* Secondary Category Filter Pills */}
      {visibleCategories.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-1 border-t border-[#E8E3DA]/60">
          {visibleCategories.map((cat) => {
            const Icon = getCategoryIcon(cat.id);
            const isSelected = selectedCategory === cat.id;
            const tKey = getCategoryTranslationKey(cat.id);
            const displayLabel = tKey ? t(tKey, cat.label || cat.id) : (cat.label || cat.id);

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                title={displayLabel}
                className={`group flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all border shrink-0 cursor-pointer shadow-2xs ${
                  isSelected
                    ? 'bg-amber-100/80 text-amber-950 border-amber-300 font-bold shadow-2xs'
                    : 'bg-white/80 text-[#5D5A53] border-[#E5E0D8] hover:border-[#8C8275] hover:text-[#2C2A26] hover:bg-white'
                }`}
              >
                <Icon
                  className={`w-3 h-3 transition-colors ${
                    isSelected ? 'text-amber-700' : 'text-[#8C8275] group-hover:text-[#2C2A26]'
                  }`}
                />
                <span className="tracking-tight">{displayLabel}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-md font-mono font-bold leading-none ${
                    isSelected
                      ? 'bg-amber-200 text-amber-900'
                      : 'bg-[#ECE7DE] text-[#6B655B]'
                  }`}
                >
                  {cat.count}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default CategoryNavigation;

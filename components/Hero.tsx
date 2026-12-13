import React from 'react';
import { ShieldCheck, Truck, Search, MapPin, Tag, Sparkles, Store, ArrowRight, CheckCircle2 } from 'lucide-react';
import souqvabHeroImg from '../src/assets/images/souqvab_hero_marketplace_1796898419395.jpg';
import { FilterOptions, CategoryType, ProductCondition } from '../types.js';
import { MOROCCAN_CITIES } from '../data/mockListings.js';
import { useTranslation } from '../src/context/I18nContext.js';

interface HeroProps {
  onExploreClick?: () => void;
  onOpenSellerFlow?: () => void;
  filters?: FilterOptions;
  onFilterChange?: (updated: Partial<FilterOptions>) => void;
  categories?: CategoryType[];
}

const Hero: React.FC<HeroProps> = ({
  onExploreClick,
  onOpenSellerFlow,
  filters,
  onFilterChange,
  categories = ['All', 'Electronics', 'Fashion', 'Home & Garden', 'Vehicles', 'Appliances', 'Sports & Hobbies', 'Beauty & Care', 'Books & Collectibles']
}) => {
  const { t, isRTL, translateCategory } = useTranslation();

  const handleBrowseDeals = () => {
    if (onExploreClick) {
      onExploreClick();
    } else {
      const el = document.getElementById('marketplace-catalog');
      el?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleBrowseDeals();
  };

  return (
    <section
      className="relative min-h-[400px] sm:min-h-[450px] lg:min-h-[490px] flex flex-col justify-between pt-8 pb-5 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-5 overflow-hidden rounded-3xl mt-6 mb-2 shadow-xl border border-[#E2DDD3]"
      id="marketplace-hero"
    >
      {/* Background Curated Marketplace Hero Image */}
      <div className="absolute inset-0 -z-25 overflow-hidden bg-[#181613]">
        <img
          src={souqvabHeroImg}
          alt={t('heroBadge')}
          className="w-full h-full object-cover object-center filter brightness-90 contrast-105"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/35" />
      </div>

      {/* Top Headline, Subheadline & High-Converting Above-the-Fold CTAs */}
      <div className="relative z-10 max-w-4xl space-y-3.5 pt-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/15 backdrop-blur-md border border-white/20 rounded-lg text-[11px] font-semibold text-amber-200">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>{t('heroBadge')}</span>
        </div>

        <h1 className="font-serif font-bold text-2xl sm:text-4xl lg:text-5xl text-white tracking-tight leading-tight">
          {t('heroTitle')}
        </h1>

        <p className="text-xs sm:text-base text-white/95 max-w-3xl font-medium leading-relaxed">
          {t('heroSubtitle')}
        </p>

        {/* Two Immediate Above-the-Fold CTAs */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
          {onOpenSellerFlow && (
            <button
              type="button"
              onClick={onOpenSellerFlow}
              className="px-5 sm:px-6 py-3 bg-amber-400 hover:bg-amber-300 text-[#2C2A26] rounded-xl text-xs sm:text-sm font-extrabold transition-all inline-flex items-center gap-2 shadow-md cursor-pointer whitespace-nowrap shrink-0"
              id="hero-open-store-cta"
            >
              <Store className="w-4 h-4 shrink-0" />
              <span>{t('heroCtaOpenStore', 'افتح متجري مجاناً')}</span>
              <ArrowRight className={`w-4 h-4 shrink-0 ${isRTL ? 'rotate-180' : ''}`} />
            </button>
          )}

          <button
            type="button"
            onClick={handleBrowseDeals}
            className="px-5 sm:px-6 py-3 bg-white/95 hover:bg-white text-[#2C2A26] border border-[#E2DDD3] rounded-xl text-xs sm:text-sm font-bold transition-all inline-flex items-center gap-2 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
            id="hero-browse-deals-cta"
          >
            <Search className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{t('heroCtaBrowseDeals', 'تصفح العروض')}</span>
          </button>
        </div>
      </div>

      {/* 1. COMPREHENSIVE SEARCH ENGINE BAR */}
      {filters && onFilterChange && (
        <form
          onSubmit={handleSearchSubmit}
          className="relative z-10 w-full bg-white/95 backdrop-blur-md border border-[#E2DDD3] rounded-2xl p-2.5 sm:p-3 shadow-lg"
          id="hero-search-engine"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 items-center">
            {/* Keyword Search */}
            <div className="lg:col-span-4 relative flex items-center">
              <Search className={`w-4 h-4 text-[#8C8275] absolute ${isRTL ? 'right-3' : 'left-3'} pointer-events-none`} />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => onFilterChange({ search: e.target.value })}
                placeholder={t('searchPlaceholder')}
                className={`w-full ${isRTL ? 'pr-9 pl-3' : 'pl-9 pr-3'} py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs sm:text-sm text-[#2C2A26] placeholder:text-[#8C8275] focus:outline-none focus:border-[#2C2A26]`}
                id="hero-search-input"
              />
            </div>

            {/* Category Selector */}
            <div className="lg:col-span-2 relative flex items-center">
              <Tag className={`w-3.5 h-3.5 text-[#8C8275] absolute ${isRTL ? 'right-3' : 'left-3'} pointer-events-none`} />
              <select
                value={filters.category}
                onChange={(e) => onFilterChange({ category: e.target.value })}
                className={`w-full ${isRTL ? 'pr-8 pl-2' : 'pl-8 pr-2'} py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-semibold text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]`}
                aria-label={t('allCategories')}
              >
                <option value="All">{t('allCategories')}</option>
                {categories
                  .filter((c) => c !== 'All')
                  .map((cat) => (
                    <option key={cat} value={cat}>
                      {translateCategory(cat)}
                    </option>
                  ))}
              </select>
            </div>

            {/* City Selector */}
            <div className="lg:col-span-2 relative flex items-center">
              <MapPin className={`w-3.5 h-3.5 text-[#8C8275] absolute ${isRTL ? 'right-3' : 'left-3'} pointer-events-none`} />
              <select
                value={filters.city || 'All'}
                onChange={(e) => onFilterChange({ city: e.target.value })}
                className={`w-full ${isRTL ? 'pr-8 pl-2' : 'pl-8 pr-2'} py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-semibold text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]`}
                aria-label={t('allCities')}
              >
                <option value="All">{t('allCities')}</option>
                {MOROCCAN_CITIES.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>

            {/* Condition Selector */}
            <div className="lg:col-span-2">
              <select
                value={filters.condition || 'All'}
                onChange={(e) => onFilterChange({ condition: e.target.value as ProductCondition | 'All' })}
                className="w-full px-3 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-semibold text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                aria-label={t('filterByCondition')}
              >
                <option value="All">{t('allConditions')}</option>
                <option value="New">{t('conditionNew')}</option>
                <option value="Like New">{t('conditionLikeNew')}</option>
                <option value="Used">{t('usedProducts')}</option>
              </select>
            </div>

            {/* Search Button */}
            <div className="lg:col-span-2">
              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-[#2C2A26] hover:bg-[#423E38] text-[#F5F2EB] rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-amber-300" />
                <span>{t('searchBtn')}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Clean Trust Badges Strip Right Below Hero */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-center relative z-10">
        <div className="px-3 py-2.5 bg-white/90 backdrop-blur-xs border border-[#E2DDD3]/90 rounded-xl flex items-center justify-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="text-xs sm:text-sm font-bold text-[#2C2A26]">
            {t('trustBadgeFreePosting', 'نشر مجاني 100%')}
          </span>
        </div>

        <div className="px-3 py-2.5 bg-white/90 backdrop-blur-xs border border-[#E2DDD3]/90 rounded-xl flex items-center justify-center gap-2 shadow-2xs">
          <Truck className="w-4 h-4 text-amber-700 shrink-0" />
          <span className="text-xs sm:text-sm font-bold text-[#2C2A26]">
            {t('trustBadgeCod', 'دفع عند الاستلام (COD)')}
          </span>
        </div>

        <div className="px-3 py-2.5 bg-white/90 backdrop-blur-xs border border-[#E2DDD3]/90 rounded-xl flex items-center justify-center gap-2 shadow-2xs">
          <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
          <span className="text-xs sm:text-sm font-bold text-[#2C2A26]">
            {t('trustBadgeInspection', 'ضمان معاينة 48 ساعة')}
          </span>
        </div>
      </div>
    </section>
  );
};

export default Hero;

import { PremiumLogo } from './PremiumLogo';
import React from 'react';
import {
  ShieldCheck,
  ArrowRight,
  LogIn,
  CheckCircle2,
  Sparkles,
  Store,
  Truck,
  ShoppingBag,
  MapPin,
  Tag,
  MessageSquare,
  Package,
  Globe,
  Search
} from 'lucide-react';
import landingShowcaseImg from '../src/assets/images/souqvab_landing_showcase_1796898418023.jpg';
import { useCommissionPercentage } from '../services/supabaseService.js';
import { useTranslation, ORDERED_LANGUAGES } from '../src/context/I18nContext.js';
import { Listing, FilterOptions, CategoryType } from '../types.js';
import { MOROCCAN_CITIES } from '../data/mockListings.js';
import CategoryNavigation, { MarketplacePrimaryTab } from './CategoryNavigation.js';
import ListingGrid from './ListingGrid.js';
import Footer from './Footer.js';

interface LandingPageProps {
  onOpenAuth: (isSignUp: boolean) => void;
  onOpenSellerFlow: () => void;
  onNavigateTrustPage: (page: 'about' | 'buyer-protection' | 'privacy-policy' | 'terms' | 'contact') => void;
  listings?: Listing[];
  isFilteringLoading?: boolean;
  savedIds?: string[];
  onToggleSave?: (id: string) => void;
  onViewDetails?: (listing: Listing) => void;
  onBuyNow?: (listing: Listing) => void;
  filters?: FilterOptions;
  onFilterChange?: (updated: Partial<FilterOptions>) => void;
  onResetFilters?: () => void;
  categoriesWithCounts?: { id: CategoryType; label: string; count: number }[];
  activePrimaryTab?: MarketplacePrimaryTab;
  onSelectPrimaryTab?: (tab: MarketplacePrimaryTab) => void;
  tabCounts?: { all: number; new: number; mostViewed: number; latest: number; nearCity: number };
  buyerCity?: string;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  onOpenSellerFlow,
  onNavigateTrustPage,
  listings = [],
  isFilteringLoading = false,
  savedIds = [],
  onToggleSave = () => {},
  onViewDetails = () => {},
  onBuyNow = () => {},
  filters,
  onFilterChange,
  onResetFilters = () => {},
  categoriesWithCounts = [],
  activePrimaryTab = 'all',
  onSelectPrimaryTab = () => {},
  tabCounts,
  buyerCity = 'Casablanca'
}) => {
  const { t, language, setLanguage, isRTL, translateCategory } = useTranslation();
  const commissionRate = useCommissionPercentage();
  const [langMenuOpen, setLangMenuOpen] = React.useState(false);

  const scrollToMarketplace = () => {
    const el = document.getElementById('marketplace-catalog');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F5F2EB] text-[#2C2A26] font-sans flex flex-col justify-between selection:bg-[#D6D1C7]">
      {/* Top Header Navigation */}
      <header className="w-full max-w-full px-2.5 sm:px-6 lg:px-12 py-2.5 sm:py-4 flex items-center justify-between gap-1.5 sm:gap-2 border-b border-[#E2DDD3]/70 bg-[#F5F2EB]/95 backdrop-blur-md sticky top-0 z-40">
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 shrink">
          <PremiumLogo className="w-7 h-7 sm:w-10 sm:h-10 shrink-0" />
          <div className="min-w-0">
            <span className="font-serif font-bold text-sm sm:text-lg text-[#2C2A26] tracking-tight whitespace-nowrap leading-none block">
              SOUQ<span className="text-[#D97706]">VAB</span>
            </span>
            <p className="hidden sm:block text-[10px] text-[#8C8275] uppercase font-mono tracking-wider mt-0.5 whitespace-nowrap">
              {t('brandTaglineUpper')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Language Switcher */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setLangMenuOpen((prev) => !prev)}
              aria-label="Change language"
              title="Language"
              className="sm:hidden w-8 h-8 bg-white border border-[#E2DDD3] rounded-lg flex items-center justify-center text-[#2C2A26] hover:border-[#2C2A26] transition-colors cursor-pointer"
            >
              <Globe className="w-4 h-4 text-[#2C2A26]" />
            </button>

            {langMenuOpen && (
              <div
                className={`sm:hidden absolute top-full mt-1.5 ${isRTL ? 'left-0' : 'right-0'} bg-white border border-[#E2DDD3] rounded-xl shadow-lg p-1 flex flex-col gap-0.5 z-50 min-w-[100px]`}
              >
                {ORDERED_LANGUAGES.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      setLanguage(opt.code);
                      setLangMenuOpen(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold text-left transition-colors cursor-pointer whitespace-nowrap ${
                      language === opt.code
                        ? 'bg-[#2C2A26] text-amber-300'
                        : 'text-[#5D5A53] hover:bg-[#F5F2EB] hover:text-[#2C2A26]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="hidden sm:flex items-center bg-white border border-[#E2DDD3] rounded-xl p-1 gap-0.5 shadow-sm">
              <Globe className="w-3.5 h-3.5 text-[#8C8275] mx-1.5 shrink-0" />
              {ORDERED_LANGUAGES.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLanguage(opt.code)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                    language === opt.code
                      ? 'bg-[#2C2A26] text-amber-300'
                      : 'text-[#5D5A53] hover:text-[#2C2A26]'
                  }`}
                  title={opt.label}
                >
                  {opt.shortCode}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenAuth(false)}
            title={t('landingSignIn')}
            aria-label={t('landingSignIn')}
            className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-white/95 sm:bg-transparent border border-[#E2DDD3] sm:border-transparent rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-semibold text-[#2C2A26] hover:text-black transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5 text-[#5D5A53] shrink-0" />
            <span>{t('landingSignIn')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSellerFlow}
            className="px-2.5 sm:px-4 py-1.5 sm:py-2 bg-[#2C2A26] text-[#F5F2EB] rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold hover:bg-[#423E38] transition-all inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{t('heroCtaOpenStore', 'افتح متجري مجاناً')}</span>
            <ArrowRight className={`w-3.5 h-3.5 shrink-0 ${isRTL ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-full overflow-x-clip flex flex-col items-center">
        {/* High-Converting Above-the-Fold Hero */}
        <div
          className="w-full max-w-full overflow-x-clip bg-cover bg-top sm:bg-center bg-no-repeat md:bg-fixed relative"
          style={{ backgroundImage: `url(${landingShowcaseImg})` }}
        >
          <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/55 to-black/75 z-0" />

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 w-full flex flex-col items-center text-center pt-7 pb-10 sm:py-16 lg:py-20 space-y-6 sm:space-y-8">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] sm:text-xs font-semibold text-amber-200 backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>{t('landingBadge')}</span>
            </div>

            <div className="space-y-3 sm:space-y-4 max-w-3xl">
              <h1 className="font-serif font-bold text-[1.7rem] sm:text-5xl lg:text-6xl text-white tracking-tight leading-[1.2] text-balance">
                {t('heroTitle')}
              </h1>
              <p className="text-xs sm:text-base text-white/95 leading-relaxed max-w-2xl mx-auto font-medium">
                {t('heroSubtitle')}
              </p>
            </div>

            {/* Two Immediate Above-the-Fold CTAs */}
            <div className="flex flex-col sm:flex-row items-center gap-2.5 sm:gap-4 w-full max-w-md sm:max-w-none justify-center pt-1">
              <button
                type="button"
                onClick={onOpenSellerFlow}
                className="w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 bg-amber-400 hover:bg-amber-300 text-[#2C2A26] rounded-xl sm:rounded-2xl text-xs sm:text-sm font-extrabold transition-all flex items-center justify-center gap-2 group cursor-pointer whitespace-nowrap shadow-lg"
                id="landing-open-store-cta"
              >
                <Store className="w-4 h-4 shrink-0" />
                <span>{t('heroCtaOpenStore', 'افتح متجري مجاناً')}</span>
                <ArrowRight className={`w-4 h-4 shrink-0 transition-transform ${isRTL ? 'rotate-180 group-hover:-translate-x-1' : 'group-hover:translate-x-1'}`} />
              </button>

              <button
                type="button"
                onClick={scrollToMarketplace}
                className="w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 bg-white/95 border border-[#E2DDD3] text-[#2C2A26] rounded-xl sm:rounded-2xl text-xs sm:text-sm font-bold hover:bg-white transition-all flex items-center justify-center gap-2 backdrop-blur-md cursor-pointer whitespace-nowrap shadow-md"
                id="landing-browse-deals-cta"
              >
                <Search className="w-4 h-4 text-amber-700 shrink-0" />
                <span>{t('heroCtaBrowseDeals', 'تصفح العروض')}</span>
              </button>
            </div>

            {/* Trust Badges Strip Right Below Hero */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full max-w-3xl pt-1">
              <div className="px-4 py-2.5 bg-white/95 backdrop-blur-md border border-[#E2DDD3] rounded-xl flex items-center justify-center gap-2 shadow-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-[#2C2A26]">
                  {t('trustBadgeFreePosting', 'نشر مجاني 100%')}
                </span>
              </div>
              <div className="px-4 py-2.5 bg-white/95 backdrop-blur-md border border-[#E2DDD3] rounded-xl flex items-center justify-center gap-2 shadow-sm">
                <Truck className="w-4 h-4 text-amber-700 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-[#2C2A26]">
                  {t('trustBadgeCod', 'دفع عند الاستلام (COD)')}
                </span>
              </div>
              <div className="px-4 py-2.5 bg-white/95 backdrop-blur-md border border-[#E2DDD3] rounded-xl flex items-center justify-center gap-2 shadow-sm">
                <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-[#2C2A26]">
                  {t('trustBadgeInspection', 'ضمان معاينة 48 ساعة')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* LIVE PUBLIC MARKETPLACE CATALOG + CITY FILTER (No Login Wall for Browsing) */}
        <section
          className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-5"
          id="marketplace-catalog"
        >
          {filters && onFilterChange && (
            <div className="bg-white border border-[#E2DDD3] rounded-2xl p-3 sm:p-4 shadow-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
                <div className="lg:col-span-5 relative flex items-center">
                  <Search className={`w-4 h-4 text-[#8C8275] absolute ${isRTL ? 'right-3' : 'left-3'} pointer-events-none`} />
                  <input
                    type="text"
                    value={filters.search}
                    onChange={(e) => onFilterChange({ search: e.target.value })}
                    placeholder={t('searchPlaceholder')}
                    className={`w-full ${isRTL ? 'pr-9 pl-3' : 'pl-9 pr-3'} py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs sm:text-sm text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]`}
                  />
                </div>

                <div className="lg:col-span-3 relative flex items-center">
                  <Tag className={`w-3.5 h-3.5 text-[#8C8275] absolute ${isRTL ? 'right-3' : 'left-3'} pointer-events-none`} />
                  <select
                    value={filters.category}
                    onChange={(e) => onFilterChange({ category: e.target.value })}
                    className={`w-full ${isRTL ? 'pr-8 pl-2' : 'pl-8 pr-2'} py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-semibold text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]`}
                    aria-label={t('allCategories')}
                  >
                    <option value="All">{t('allCategories')}</option>
                    {categoriesWithCounts
                      .filter((c) => c.id !== 'All')
                      .map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {translateCategory(cat.id)}
                        </option>
                      ))}
                  </select>
                </div>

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

                <div className="lg:col-span-2">
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="w-full py-2.5 px-3 bg-[#F5F2EB] hover:bg-[#EAE5D9] border border-[#E2DDD3] text-[#2C2A26] rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    {t('resetFilters')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {categoriesWithCounts.length > 0 && filters && onFilterChange && (
            <CategoryNavigation
              categories={categoriesWithCounts}
              selectedCategory={filters.category}
              onSelectCategory={(cat) => onFilterChange({ category: cat })}
              activeTab={activePrimaryTab}
              onSelectTab={onSelectPrimaryTab}
              tabCounts={tabCounts}
              buyerCity={buyerCity}
            />
          )}

          <div className="pt-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif font-bold text-lg sm:text-xl text-[#2C2A26]">
                {t('allMarketplaceProducts')}
              </h2>
            </div>
            <ListingGrid
              listings={listings}
              isLoading={isFilteringLoading}
              savedIds={savedIds}
              onToggleSave={onToggleSave}
              onViewDetails={onViewDetails}
              onBuyNow={onBuyNow}
              onResetFilters={onResetFilters}
            />
          </div>
        </section>

        {/* Marketplace Value Props & Capabilities */}
        <section className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 pb-12 space-y-6">
          <div className={`grid grid-cols-1 md:grid-cols-3 gap-4 ${isRTL ? 'text-right' : 'text-left'}`}>
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#E2DDD3] space-y-2">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center">
                <Tag className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-bold text-base text-[#2C2A26]">{t('landingFeat1Title')}</h3>
              <p className="text-xs text-[#5D5A53] leading-relaxed font-medium">{t('landingFeat1Desc')}</p>
            </div>

            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#E2DDD3] space-y-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center">
                <Store className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-bold text-base text-[#2C2A26]">{t('landingFeat2Title')}</h3>
              <p className="text-xs text-[#5D5A53] leading-relaxed font-medium">{t('landingFeat2Desc')}</p>
            </div>

            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#E2DDD3] space-y-2">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-800 flex items-center justify-center">
                <Truck className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-bold text-base text-[#2C2A26]">{t('landingFeat3Title')}</h3>
              <p className="text-xs text-[#5D5A53] leading-relaxed font-medium">{t('landingFeat3Desc')}</p>
            </div>
          </div>

          {/* SOUQVAB Core Capabilities */}
          <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 ${isRTL ? 'text-right' : 'text-left'}`}>
            {[
              { title: t('landingCap1Title'), icon: MapPin, desc: t('landingCap1Desc') },
              { title: t('landingCap2Title'), icon: Store, desc: t('landingCap2Desc') },
              { title: t('landingCap3Title'), icon: ShieldCheck, desc: t('landingCap3Desc') },
              { title: t('landingCap4Title'), icon: Package, desc: t('landingCap4Desc') },
              { title: t('landingCap5Title'), icon: MessageSquare, desc: t('landingCap5Desc') },
              { title: t('landingCap6Title'), icon: ShoppingBag, desc: `${t('landingCap6DescPrefix')} ${commissionRate.toFixed(1)}${t('landingCap6DescSuffix')}` }
            ].map((service, i) => (
              <div key={i} className="bg-white p-5 rounded-2xl border border-[#E2DDD3] space-y-2">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
                    <service.icon className="w-4 h-4" />
                  </div>
                  <h3 className="font-serif font-bold text-sm text-[#2C2A26]">{service.title}</h3>
                </div>
                <p className="text-xs text-[#5D5A53] leading-relaxed font-medium">{service.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <Footer
        onCategoryClick={(cat) => {
          onFilterChange?.({ category: cat });
          scrollToMarketplace();
        }}
        onSellClick={onOpenSellerFlow}
        onNavigateTrustPage={onNavigateTrustPage}
      />
    </div>
  );
};

export default LandingPage;

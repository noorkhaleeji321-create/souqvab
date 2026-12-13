import { PremiumLogo } from './PremiumLogo';
import React from 'react';
import {
  ShieldCheck,
  ArrowRight,
  Lock,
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
  Globe
} from 'lucide-react';
import landingShowcaseImg from '../src/assets/images/souqvab_landing_showcase_1796898418023.jpg';
import { useCommissionPercentage } from '../services/supabaseService.js';
import { useTranslation, ORDERED_LANGUAGES } from '../src/context/I18nContext.js';

interface LandingPageProps {
  onOpenAuth: (isSignUp: boolean) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuth }) => {
  const { t, language, setLanguage, isRTL } = useTranslation();
  const commissionRate = useCommissionPercentage();
  const [langMenuOpen, setLangMenuOpen] = React.useState(false);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F5F2EB] text-[#2C2A26] font-sans flex flex-col justify-between selection:bg-[#D6D1C7]">
      {/* Top Header Navigation */}
      <header className="w-full max-w-full px-2.5 sm:px-6 lg:px-12 py-2.5 sm:py-4 flex items-center justify-between gap-1.5 sm:gap-2 border-b border-[#E2DDD3]/70 bg-[#F5F2EB]/95 backdrop-blur-md sticky top-0 z-40">
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 shrink">
          <PremiumLogo className="w-7 h-7 sm:w-10 sm:h-10 shrink-0" />
          <div className="min-w-0">
            <h1 className="font-serif font-bold text-sm sm:text-lg text-[#2C2A26] tracking-tight whitespace-nowrap leading-none">
              SOUQ<span className="text-[#D97706]">VAB</span>
            </h1>
            <p className="hidden sm:block text-[10px] text-[#8C8275] uppercase font-mono tracking-wider mt-0.5 whitespace-nowrap">
              {t('brandTaglineUpper')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Language Switcher: Globe icon only on mobile, full inline bar on sm+ */}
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
            onClick={() => onOpenAuth(true)}
            className="px-2.5 sm:px-4 py-1.5 sm:py-2 bg-[#2C2A26] text-[#F5F2EB] rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold hover:bg-[#423E38] transition-all inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{t('landingStartBtn')}</span>
            <ArrowRight className={`w-3.5 h-3.5 shrink-0 ${isRTL ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 w-full max-w-full overflow-x-clip flex flex-col items-center text-center pb-10 sm:pb-16">
        <div
          className="w-full max-w-full overflow-x-clip bg-cover bg-top sm:bg-center bg-no-repeat md:bg-fixed relative"
          style={{ backgroundImage: `url(${landingShowcaseImg})` }}
        >
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/45 to-black/60 z-0" />

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 w-full flex flex-col items-center text-center pt-5 pb-10 sm:py-16 lg:py-20 space-y-6 sm:space-y-12">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] sm:text-xs font-semibold text-amber-200 backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>{t('landingBadge')}</span>
            </div>

            <div className="space-y-3 sm:space-y-5 max-w-3xl">
              <h1 className="font-serif font-bold text-[1.65rem] sm:text-5xl lg:text-6xl text-white tracking-tight leading-[1.2] text-balance">
                {t('landingHeroTitlePre')}{' '}
                <span className="underline decoration-amber-400/80 decoration-2 text-amber-200">
                  {t('landingHeroTitleHighlight')}
                </span>{' '}
                {t('landingHeroTitlePost')}
              </h1>
              <p className="text-xs sm:text-base text-white/95 leading-relaxed max-w-2xl mx-auto font-medium">
                {t('landingHeroDesc')}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2.5 sm:gap-4 w-full max-w-md sm:max-w-none justify-center pt-1">
              <button
                type="button"
                onClick={() => onOpenAuth(true)}
                className="w-full sm:w-auto px-6 sm:px-8 py-3 sm:py-4 bg-[#2C2A26] text-[#F5F2EB] rounded-xl sm:rounded-2xl text-xs sm:text-sm font-bold hover:bg-[#423E38] transition-all flex items-center justify-center gap-2 group cursor-pointer whitespace-nowrap"
              >
                <span>{t('landingCreateAccount')}</span>
                <ArrowRight className={`w-4 h-4 shrink-0 transition-transform ${isRTL ? 'rotate-180 group-hover:-translate-x-1' : 'group-hover:translate-x-1'}`} />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth(false)}
                className="w-full sm:w-auto px-6 sm:px-8 py-3 sm:py-4 bg-white/95 border border-[#E2DDD3] text-[#2C2A26] rounded-xl sm:rounded-2xl text-xs sm:text-sm font-semibold hover:bg-[#FDFCF9] transition-all flex items-center justify-center gap-2 backdrop-blur-md cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-4 h-4 text-[#8C8275] shrink-0" />
                <span>{t('landingSignInBtn')}</span>
              </button>
            </div>

            {/* Feature Grid */}
            <div className={`grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-6 pt-2 sm:pt-4 w-full ${isRTL ? 'text-right' : 'text-left'}`}>
              <div className="bg-white/95 hover:bg-white backdrop-blur-md p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-[#E2DDD3] space-y-2 sm:space-y-3 transition-all duration-300">
                <div className="flex items-center gap-3 sm:block sm:space-y-3">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
                    <Tag className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <h3 className="font-serif font-bold text-sm sm:text-base text-[#2C2A26]">{t('landingFeat1Title')}</h3>
                </div>
                <p className="text-xs text-[#5D5A53] leading-relaxed font-medium">
                  {t('landingFeat1Desc')}
                </p>
              </div>

              <div className="bg-white/95 hover:bg-white backdrop-blur-md p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-[#E2DDD3] space-y-2 sm:space-y-3 transition-all duration-300">
                <div className="flex items-center gap-3 sm:block sm:space-y-3">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
                    <Store className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <h3 className="font-serif font-bold text-sm sm:text-base text-[#2C2A26]">{t('landingFeat2Title')}</h3>
                </div>
                <p className="text-xs text-[#5D5A53] leading-relaxed font-medium">
                  {t('landingFeat2Desc')}
                </p>
              </div>

              <div className="bg-white/95 hover:bg-white backdrop-blur-md p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-[#E2DDD3] space-y-2 sm:space-y-3 transition-all duration-300">
                <div className="flex items-center gap-3 sm:block sm:space-y-3">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-blue-50 text-blue-800 flex items-center justify-center shrink-0">
                    <Truck className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <h3 className="font-serif font-bold text-sm sm:text-base text-[#2C2A26]">{t('landingFeat3Title')}</h3>
                </div>
                <p className="text-xs text-[#5D5A53] leading-relaxed font-medium">
                  {t('landingFeat3Desc')}
                </p>
              </div>
            </div>

            {/* SOUQVAB Core Marketplace Capabilities */}
            <div className={`w-full pt-2 sm:pt-6 space-y-4 sm:space-y-8 ${isRTL ? 'text-right' : 'text-left'}`}>
              <div className="border-b border-white/20 pb-3 sm:pb-4">
                <h2 className="font-serif font-bold text-xl sm:text-3xl text-white">{t('landingCapTitle')}</h2>
                <p className="text-xs sm:text-sm text-white/90 mt-1 font-medium">
                  {t('landingCapSub')}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
                {[
                  { title: t('landingCap1Title'), icon: MapPin, desc: t('landingCap1Desc') },
                  { title: t('landingCap2Title'), icon: Store, desc: t('landingCap2Desc') },
                  { title: t('landingCap3Title'), icon: ShieldCheck, desc: t('landingCap3Desc') },
                  { title: t('landingCap4Title'), icon: Package, desc: t('landingCap4Desc') },
                  { title: t('landingCap5Title'), icon: MessageSquare, desc: t('landingCap5Desc') },
                  { title: t('landingCap6Title'), icon: ShoppingBag, desc: `${t('landingCap6DescPrefix')} ${commissionRate.toFixed(1)}${t('landingCap6DescSuffix')}` }
                ].map((service, i) => (
                  <div key={i} className="bg-white/95 hover:bg-white backdrop-blur-md p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-[#E2DDD3] space-y-2 sm:space-y-3 transition-all duration-300">
                    <div className="flex items-center gap-3 sm:block sm:space-y-3">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
                        <service.icon className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <h3 className="font-serif font-bold text-sm sm:text-base text-[#2C2A26]">{service.title}</h3>
                    </div>
                    <p className="text-xs text-[#5D5A53] leading-relaxed font-medium">{service.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Seller & Buyer Policies */}
            <div className={`w-full pt-2 sm:pt-4 space-y-4 sm:space-y-6 ${isRTL ? 'text-right' : 'text-left'}`}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-6">
                <div className="bg-white/95 backdrop-blur-md p-5 sm:p-8 rounded-2xl sm:rounded-3xl border border-[#E2DDD3] space-y-3 sm:space-y-4">
                  <h3 className="font-serif font-bold text-base sm:text-lg text-[#2C2A26]">{t('landingForSellersTitle')}</h3>
                  <ul className="space-y-2.5 sm:space-y-3 text-xs sm:text-sm text-[#5D5A53]">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{t('landingSellerRule1')}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{t('landingSellerRule2')}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{t('landingSellerRule3')}</span>
                    </li>
                  </ul>
                </div>

                <div className="bg-white/95 backdrop-blur-md p-5 sm:p-8 rounded-2xl sm:rounded-3xl border border-[#E2DDD3] space-y-3 sm:space-y-4">
                  <h3 className="font-serif font-bold text-base sm:text-lg text-[#2C2A26]">{t('landingForBuyersTitle')}</h3>
                  <ul className="space-y-2.5 sm:space-y-3 text-xs sm:text-sm text-[#5D5A53]">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{t('landingBuyerRule1')}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{t('landingBuyerRule2')}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{t('landingBuyerRule3')}</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-full overflow-x-clip px-4 sm:px-6 lg:px-12 py-5 sm:py-6 border-t border-[#E2DDD3] text-center text-xs text-[#8C8275]">
        <p className="break-words">&copy; {new Date().getFullYear()} {t('marketplace')}. {t('footerRights')}</p>
      </footer>
    </div>
  );
};

export default LandingPage;

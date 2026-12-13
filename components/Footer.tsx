import { PremiumLogo } from './PremiumLogo';
import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, Store } from 'lucide-react';
import FooterInfoModals, { FooterModalType } from './FooterInfoModals.js';
import { useCommissionPercentage } from '../services/supabaseService.js';
import { useTranslation } from '../src/context/I18nContext.js';

interface FooterProps {
  onCategoryClick: (category: any) => void;
  onSellClick: () => void;
  onAdminClick?: () => void;
  onContactAdmin?: () => void;
  onNavigateTrustPage?: (page: 'about' | 'buyer-protection' | 'privacy-policy' | 'terms' | 'contact') => void;
}

const Footer: React.FC<FooterProps> = ({
  onCategoryClick,
  onSellClick,
  onContactAdmin,
  onNavigateTrustPage
}) => {
  const { t, isRTL } = useTranslation();
  const [activeModal, setActiveModal] = useState<FooterModalType>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const commissionPct = useCommissionPercentage();

  const handleOpenContactAdmin = () => {
    if (onContactAdmin) {
      onContactAdmin();
    } else {
      window.dispatchEvent(new CustomEvent('open-contact-admin'));
    }
  };

  const handleTrustClick = (
    e: React.MouseEvent,
    page: 'about' | 'buyer-protection' | 'privacy-policy' | 'terms' | 'contact',
    fallbackModal?: FooterModalType
  ) => {
    if (onNavigateTrustPage) {
      e.preventDefault();
      onNavigateTrustPage(page);
    } else if (fallbackModal) {
      e.preventDefault();
      setActiveModal(fallbackModal);
    }
  };

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (emailInput.trim()) {
      setSubscribed(true);
      setTimeout(() => setSubscribed(false), 4000);
      setEmailInput('');
    }
  };

  return (
    <>
      <footer className="bg-[#2C2A26] text-[#F5F2EB] py-5 border-t border-[#423E38]" id="marketplace-footer">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-start">
            {/* Brand Col */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <PremiumLogo className="w-7 h-7" chipColor="#F5F2EB" />
                <span className="text-lg font-serif font-bold text-white tracking-tight">
                  SOUQ<span className="text-[#D97706]">VAB</span>
                </span>
              </div>
              <p className="text-[11px] text-[#D6D1C7] leading-tight">
                {t('footerDesc')}
              </p>
              <div className="flex items-center gap-1 text-[11px] text-emerald-400 font-medium pt-0.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{t('footerCodProtection')}</span>
              </div>
            </div>

            {/* Categories */}
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                {t('footerShopCategories')}
              </h4>
              <ul className="space-y-0.5 text-[11px] text-[#D6D1C7]">
                <li><button onClick={() => onCategoryClick('Electronics')} className="hover:text-white transition-colors cursor-pointer">{t('catElectronics')}</button></li>
                <li><button onClick={() => onCategoryClick('Fashion')} className="hover:text-white transition-colors cursor-pointer">{t('catFashion')}</button></li>
                <li><button onClick={() => onCategoryClick('Home & Garden')} className="hover:text-white transition-colors cursor-pointer">{t('catHome')}</button></li>
                <li><button onClick={() => onCategoryClick('Vehicles')} className="hover:text-white transition-colors cursor-pointer">{t('catVehicles')}</button></li>
                <li><button onClick={() => onCategoryClick('Appliances')} className="hover:text-white transition-colors cursor-pointer">{t('catAppliances')}</button></li>
              </ul>
            </div>

            {/* Sellers & Support */}
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                {t('footerSellersSupport')}
              </h4>
              <ul className="space-y-0.5 text-[11px] text-[#D6D1C7]">
                <li><button onClick={onSellClick} className="hover:text-white transition-colors font-bold text-amber-200 cursor-pointer">{t('footerOpenStoreFee')} ({commissionPct}% {t('footerFeeSuffix')})</button></li>
                <li>
                  <a href="/about" onClick={(e) => handleTrustClick(e, 'about')} className="hover:text-white transition-colors cursor-pointer">
                    {t('footerAboutUs', 'من نحن')}
                  </a>
                </li>
                <li>
                  <a href="/buyer-protection" onClick={(e) => handleTrustClick(e, 'buyer-protection', 'escrow')} className="hover:text-white transition-colors cursor-pointer">
                    {t('footerCodEscrow')}
                  </a>
                </li>
                <li>
                  <a href="/contact" onClick={(e) => handleTrustClick(e, 'contact')} className="hover:text-white transition-colors font-bold text-amber-300 cursor-pointer">
                    {t('footerContactUs', 'تواصل معنا')}
                  </a>
                </li>
                <li><button onClick={handleOpenContactAdmin} className="hover:text-white transition-colors cursor-pointer">{t('footerContactAdmin')}</button></li>
              </ul>
            </div>

            {/* Seller Hub Card */}
            <div className="space-y-2 bg-gradient-to-b from-[#3A3630] to-[#25231F] p-3 rounded-xl border border-amber-400/60">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5 font-serif">
                  <Store className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{t('footerSellerCardTitle')}</span>
                </h4>
                <span className="text-[9px] bg-amber-400 text-[#2C2A26] px-1.5 py-0.5 rounded font-extrabold shrink-0">
                  {t('footerFreeSetup')}
                </span>
              </div>
              <p className="text-[11px] text-white/90 leading-tight font-medium">
                {t('footerSellerCardDesc')}
              </p>
              <button
                onClick={onSellClick}
                className="w-full py-1.5 bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 text-black hover:from-amber-200 hover:to-amber-300 font-extrabold rounded-lg text-[11px] transition-all flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>{t('footerOpenMyStore')}</span>
                <ArrowRight className={`w-3.5 h-3.5 text-black shrink-0 ${isRTL ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {/* Newsletter */}
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                {t('footerDealAlerts')}
              </h4>
              <p className="text-[11px] text-[#D6D1C7] leading-tight">
                {t('footerDealAlertsDesc')}
              </p>
              <form onSubmit={handleSubscribe} className="space-y-1">
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="shopper@souqvab.com"
                  className="w-full bg-[#3B3833] border border-[#524D46] text-white text-[11px] rounded-lg px-2.5 py-1 focus:outline-none focus:border-amber-300 placeholder-[#8C8275]"
                />
                <button
                  type="submit"
                  className="w-full py-1 bg-amber-300 text-[#2C2A26] hover:bg-amber-400 font-bold rounded-lg text-[11px] transition-colors cursor-pointer"
                >
                  {subscribed ? t('footerSubscribed') : t('footerSubscribe')}
                </button>
              </form>
            </div>
          </div>

          <div className="pt-2.5 border-t border-[#423E38] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#8C8275]">
            <div>
              © {new Date().getFullYear()} {t('marketplace')}. {t('footerRights')}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <a href="/about" onClick={(e) => handleTrustClick(e, 'about')} className="hover:text-[#D6D1C7] transition-colors cursor-pointer">{t('footerAboutUs', 'من نحن')}</a>
              <a href="/buyer-protection" onClick={(e) => handleTrustClick(e, 'buyer-protection', 'escrow')} className="hover:text-[#D6D1C7] transition-colors cursor-pointer">{t('footerBuyerProtection')}</a>
              <a href="/privacy-policy" onClick={(e) => handleTrustClick(e, 'privacy-policy', 'privacy')} className="hover:text-[#D6D1C7] transition-colors cursor-pointer">{t('footerPrivacy')}</a>
              <a href="/terms" onClick={(e) => handleTrustClick(e, 'terms', 'terms')} className="hover:text-[#D6D1C7] transition-colors cursor-pointer">{t('footerTerms')}</a>
              <a href="/contact" onClick={(e) => handleTrustClick(e, 'contact')} className="hover:text-[#D6D1C7] transition-colors cursor-pointer">{t('footerContactUs', 'تواصل معنا')}</a>
            </div>
          </div>
        </div>
      </footer>

      <FooterInfoModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        onSellClick={onSellClick}
      />
    </>
  );
};

export default Footer;

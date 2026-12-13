import React, { useState } from 'react';
import {
  X,
  Calculator,
  ShieldCheck,
  FileText,
  BookOpen,
  Scale,
  CheckCircle2,
  TrendingUp,
  Lock,
  Sparkles,
  HelpCircle,
  Truck
} from 'lucide-react';
import { useTranslation } from '../src/context/I18nContext.js';

export type FooterModalType = 'valuation' | 'escrow' | 'buyer-guide' | 'terms' | 'privacy' | null;

interface FooterInfoModalsProps {
  activeModal: FooterModalType;
  onClose: () => void;
  onSellClick?: () => void;
}

export const FooterInfoModals: React.FC<FooterInfoModalsProps> = ({ activeModal, onClose, onSellClick }) => {
  const { t, dir, translateCategory, translateCondition } = useTranslation();
  const [originalRetailPrice, setOriginalRetailPrice] = useState<number>(4500);
  const [condition, setCondition] = useState<'New' | 'Like New' | 'Used'>('Like New');
  const [category, setCategory] = useState<string>('Electronics');
  const [hasWarrantyOrBox, setHasWarrantyOrBox] = useState<boolean>(true);

  if (!activeModal) return null;

  const conditionFactor = condition === 'New' ? 0.92 : condition === 'Like New' ? 0.78 : 0.58;
  const categoryFactor = category === 'Electronics' ? 1.05 : category === 'Vehicles' ? 1.02 : 0.95;
  const bonusFactor = hasWarrantyOrBox ? 1.08 : 0.94;

  const recommendedPrice = Math.round(originalRetailPrice * conditionFactor * categoryFactor * bonusFactor);
  const minPrice = Math.round(recommendedPrice * 0.88);
  const maxPrice = Math.round(recommendedPrice * 1.12);

  return (
    <div dir={dir} className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
      <div className="bg-white rounded-3xl max-w-3xl w-full p-6 sm:p-8 space-y-6 shadow-2xl border border-[#E2DDD3] my-8 max-h-[90vh] flex flex-col justify-between">
        {/* MODAL HEADER */}
        <div className="flex items-center justify-between pb-4 border-b border-[#E2DDD3] shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-bold shadow-sm ${
              activeModal === 'valuation' ? 'bg-amber-100 text-amber-900 border border-amber-300' :
              activeModal === 'escrow' ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' :
              activeModal === 'buyer-guide' ? 'bg-blue-100 text-blue-900 border border-blue-300' :
              'bg-purple-100 text-purple-900 border border-purple-300'
            }`}>
              {activeModal === 'valuation' && <Calculator className="w-6 h-6" />}
              {activeModal === 'escrow' && <ShieldCheck className="w-6 h-6" />}
              {activeModal === 'buyer-guide' && <BookOpen className="w-6 h-6" />}
              {activeModal === 'terms' && <Scale className="w-6 h-6" />}
              {activeModal === 'privacy' && <FileText className="w-6 h-6" />}
            </div>

            <div>
              <h2 className="font-serif font-bold text-xl text-[#2C2A26]">
                {activeModal === 'valuation' && t('fimValuationTitle')}
                {activeModal === 'escrow' && t('fimEscrowTitle')}
                {activeModal === 'buyer-guide' && t('fimGuideTitle')}
                {activeModal === 'terms' && t('fimTermsTitle')}
                {activeModal === 'privacy' && t('fimPrivacyTitle')}
              </h2>
              <p className="text-xs text-[#5D5A53] mt-0.5">
                {activeModal === 'valuation' && t('fimValuationSub')}
                {activeModal === 'escrow' && t('fimEscrowSub')}
                {activeModal === 'buyer-guide' && t('fimGuideSub')}
                {activeModal === 'terms' && t('fimTermsSub')}
                {activeModal === 'privacy' && t('fimPrivacySub')}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#F5F2EB] hover:bg-[#EAE5D9] flex items-center justify-center text-[#2C2A26] font-bold text-sm transition-all cursor-pointer shrink-0"
            aria-label={t('closeBtn')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* MODAL BODY */}
        <div className="overflow-y-auto space-y-6 pr-1 text-[#2C2A26]">
          {activeModal === 'valuation' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 bg-[#FDFCF9] p-5 rounded-2xl border border-[#E2DDD3]">
                <div className="space-y-4">
                  <h3 className="font-serif font-bold text-sm text-[#2C2A26] border-b border-[#E2DDD3] pb-2 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-amber-700" />
                    <span>{t('fimItemDetailsHeading')}</span>
                  </h3>

                  <div>
                    <label className="block text-xs font-bold text-[#5D5A53] mb-1">
                      {t('fimOriginalPriceLabel')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={originalRetailPrice}
                      onChange={(e) => setOriginalRetailPrice(Math.max(0, Number(e.target.value)))}
                      className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-xl text-xs font-bold text-[#2C2A26] focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#5D5A53] mb-1">{t('fimItemConditionLabel')}</label>
                    <select
                      value={condition}
                      onChange={(e) => setCondition(e.target.value as 'New' | 'Like New' | 'Used')}
                      className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-xl text-xs font-bold text-[#2C2A26] focus:outline-none focus:border-amber-500"
                    >
                      <option value="New">{translateCondition('New')}</option>
                      <option value="Like New">{translateCondition('Like New')}</option>
                      <option value="Used">{translateCondition('Used')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#5D5A53] mb-1">{t('fimCategoryLabel')}</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-xl text-xs font-bold text-[#2C2A26] focus:outline-none focus:border-amber-500"
                    >
                      <option value="Electronics">{translateCategory('Electronics')}</option>
                      <option value="Home & Garden">{translateCategory('Home & Garden')}</option>
                      <option value="Fashion">{translateCategory('Fashion')}</option>
                      <option value="Vehicles">{translateCategory('Vehicles')}</option>
                      <option value="Appliances">{translateCategory('Appliances')}</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="hasBox"
                      checked={hasWarrantyOrBox}
                      onChange={(e) => setHasWarrantyOrBox(e.target.checked)}
                      className="w-4 h-4 text-amber-600 rounded border-gray-300 focus:ring-amber-500"
                    />
                    <label htmlFor="hasBox" className="text-xs text-[#2C2A26] font-semibold cursor-pointer">
                      {t('fimWarrantyCheckbox')}
                    </label>
                  </div>
                </div>

                <div className="p-5 bg-gradient-to-br from-amber-900 to-[#2C2A26] text-white rounded-2xl flex flex-col justify-between shadow-lg space-y-4">
                  <div className="space-y-2">
                    <span className="text-[10px] font-mono text-amber-300 font-bold uppercase tracking-wider block">
                      {t('fimRecommendedPriceLabel')}
                    </span>
                    <div className="text-3xl font-serif font-black text-amber-300">
                      {recommendedPrice.toLocaleString()} <span className="text-xs font-sans text-amber-100 font-normal">{t('currencyShort')}</span>
                    </div>
                    <div className="text-xs text-amber-200">
                      {t('fimFastSaleRange')} <strong className="text-white font-mono">{minPrice.toLocaleString()} - {maxPrice.toLocaleString()} {t('currencyShort')}</strong>
                    </div>
                  </div>

                  {onSellClick && (
                    <button
                      onClick={() => {
                        onClose();
                        onSellClick();
                      }}
                      className="w-full py-3 bg-amber-300 hover:bg-amber-400 text-[#2C2A26] font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer shadow"
                    >
                      <Sparkles className="w-4 h-4 text-amber-900" />
                      <span>{t('fimListNowBtn')}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4 bg-amber-50/70 rounded-2xl border border-amber-200 text-xs space-y-2">
                <h4 className="font-bold text-amber-950 flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4 text-amber-800" />
                  <span>{t('fimPricingTipTitle')}</span>
                </h4>
                <p className="text-[#5D5A53] leading-relaxed">{t('fimPricingTipDesc')}</p>
              </div>
            </div>
          )}

          {activeModal === 'escrow' && (
            <div className="space-y-6">
              <div className="p-5 bg-gradient-to-r from-emerald-900 to-[#2C2A26] text-white rounded-2xl flex items-center justify-between gap-4 shadow-md">
                <div className="space-y-1">
                  <span className="text-[10px] font-mono text-emerald-300 font-bold uppercase tracking-wider block">{t('fimSafeGuaranteeBadge')}</span>
                  <h3 className="font-serif font-bold text-lg text-white">{t('fimEscrowTitle')}</h3>
                  <p className="text-xs text-emerald-200">{t('fimEscrowSub')}</p>
                </div>
                <ShieldCheck className="w-16 h-16 text-emerald-400 shrink-0 opacity-90" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 bg-[#FDFCF9] rounded-2xl border border-[#E2DDD3] space-y-2">
                  <div className="flex items-center gap-2 font-bold text-[#2C2A26] text-sm">
                    <Truck className="w-4 h-4 text-emerald-700" />
                    <span>{t('fimEscrowCard1Title')}</span>
                  </div>
                  <p className="text-[#5D5A53] leading-relaxed">{t('fimEscrowCard1Desc')}</p>
                </div>

                <div className="p-4 bg-[#FDFCF9] rounded-2xl border border-[#E2DDD3] space-y-2">
                  <div className="flex items-center gap-2 font-bold text-[#2C2A26] text-sm">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    <span>{t('fimEscrowCard2Title')}</span>
                  </div>
                  <p className="text-[#5D5A53] leading-relaxed">{t('fimEscrowCard2Desc')}</p>
                </div>
              </div>
            </div>
          )}

          {activeModal === 'buyer-guide' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 bg-[#FDFCF9] rounded-2xl border border-[#E2DDD3] space-y-2">
                <div className="flex items-center gap-2 font-bold text-[#2C2A26] text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>{t('fimGuide1Title')}</span>
                </div>
                <p className="text-[#5D5A53] leading-relaxed">{t('fimGuide1Desc')}</p>
              </div>
              <div className="p-4 bg-[#FDFCF9] rounded-2xl border border-[#E2DDD3] space-y-2">
                <div className="flex items-center gap-2 font-bold text-[#2C2A26] text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>{t('fimGuide2Title')}</span>
                </div>
                <p className="text-[#5D5A53] leading-relaxed">{t('fimGuide2Desc')}</p>
              </div>
            </div>
          )}

          {activeModal === 'terms' && (
            <div className="space-y-4 text-xs leading-relaxed text-[#5D5A53]">
              <h4 className="font-serif font-bold text-sm text-[#2C2A26]">{t('fimGovernanceTitle')}</h4>
              <p>{t('fimGovernanceDesc')}</p>
            </div>
          )}

          {activeModal === 'privacy' && (
            <div className="space-y-4 text-xs leading-relaxed text-[#5D5A53]">
              <h4 className="font-serif font-bold text-sm text-[#2C2A26]">{t('fimPrivacyHeading')}</h4>
              <p>{t('fimPrivacyDesc')}</p>
            </div>
          )}
        </div>

        {/* MODAL FOOTER */}
        <div className="pt-4 border-t border-[#E2DDD3] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-[#8C8275]">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span className="hidden sm:inline">{t('fimOfficialBadge')}</span>
          </div>

          <button
            onClick={onClose}
            className="px-6 py-2.5 bg-[#2C2A26] text-[#F5F2EB] hover:bg-[#423E38] rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm"
          >
            {t('fimCloseWindow')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FooterInfoModals;

import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, X } from 'lucide-react';
import { Listing } from '../../types.js';
import { formatCurrency } from '../../utils/currency.js';
import { useTranslation } from '../../src/context/I18nContext.js';

interface TermsOfSaleModalProps {
  listing: Listing;
  isOpen: boolean;
  initialBuyerName?: string;
  initialBuyerEmail?: string;
  totalAmountOverride?: number;
  isCOD?: boolean;
  onClose: () => void;
  onAcceptAndProceed: (buyerName: string, buyerEmail: string) => void;
}

export const TermsOfSaleModal: React.FC<TermsOfSaleModalProps> = ({
  listing,
  isOpen,
  initialBuyerName,
  initialBuyerEmail,
  totalAmountOverride,
  isCOD,
  onClose,
  onAcceptAndProceed
}) => {
  const { t, dir, isRTL } = useTranslation();
  const [buyerName, setBuyerName] = useState(initialBuyerName || '');
  const [buyerEmail, setBuyerEmail] = useState(initialBuyerEmail || '');
  const [term1, setTerm1] = useState(false);
  const [term2, setTerm2] = useState(false);
  const [term3, setTerm3] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      if (initialBuyerName) setBuyerName(initialBuyerName);
      if (initialBuyerEmail) setBuyerEmail(initialBuyerEmail);
      try {
        const userJson = localStorage.getItem('aiwebcrafter_local_user');
        if (userJson) {
          const u = JSON.parse(userJson);
          if (u.email && u.email !== 'guest@aiwebcrafter.local') {
            if (!initialBuyerEmail) setBuyerEmail(u.email);
            if (!initialBuyerName) {
              setBuyerName(u.fullName || u.name || u.user_metadata?.full_name || u.email.split('@')[0]);
            }
          }
        }
      } catch {}
    }
  }, [isOpen, initialBuyerName, initialBuyerEmail]);

  if (!isOpen) return null;

  const allAccepted = term1 && term2 && term3 && buyerName.trim() && buyerEmail.trim();
  const displayTotal = totalAmountOverride !== undefined ? totalAmountOverride : listing.askingPrice;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (allAccepted && !isSubmitting) {
      setIsSubmitting(true);
      onAcceptAndProceed(buyerName.trim(), buyerEmail.trim());
      setTimeout(() => setIsSubmitting(false), 1500);
    }
  };

  return (
    <div dir={dir} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-4 relative animate-fade-in-up overflow-hidden max-h-[90vh] overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        <button
          onClick={onClose}
          className={`absolute top-4 ${isRTL ? 'left-4' : 'right-4'} text-[#8C8275] hover:text-[#2C2A26] p-1.5 rounded-full hover:bg-[#F5F2EB]`}
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-emerald-700 font-bold text-[10px] uppercase tracking-wider">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{t('termsBanner')}</span>
        </div>

        <div>
          <h2 className="font-serif font-bold text-xl text-[#2C2A26]">
            {t('termsHeading')}
          </h2>
          <p className="text-[11px] text-[#5D5A53] mt-0.5">
            {t('termsOrderFor')} <strong className="text-[#2C2A26]">{listing.title}</strong> ({formatCurrency(displayTotal, listing.currency || 'MAD')}) {isCOD ? `• ${t('cashOnDelivery')}` : ''}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#FDFCF9] border border-[#E2DDD3] p-3 rounded-2xl">
          <div>
            <label className="text-[10px] font-bold text-[#2C2A26] block mb-0.5">{t('termsBuyerName')} *</label>
            <input
              type="text"
              required
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              placeholder="e.g. Youssef Benali"
              className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2 text-xs text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-[#2C2A26] block mb-0.5">{t('termsBuyerEmail')} *</label>
            <input
              type="email"
              required
              value={buyerEmail}
              onChange={(e) => setBuyerEmail(e.target.value)}
              placeholder="buyer@example.com"
              className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2 text-xs text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
            />
          </div>
        </div>

        <div className="p-3 bg-white border border-[#E2DDD3] rounded-2xl space-y-3 text-xs text-[#5D5A53] max-h-40 overflow-y-auto leading-relaxed">
          <div>
            <h4 className="font-bold text-[#2C2A26] uppercase text-[10px] mb-0.5">{t('termsSec1Title')}</h4>
            <p className="text-[11px]">{t('termsSec1Desc')}</p>
          </div>

          <div>
            <h4 className="font-bold text-[#2C2A26] uppercase text-[10px] mb-0.5">{t('termsSec2Title')}</h4>
            <p className="text-[11px]">{t('termsSec2Desc')}</p>
          </div>

          <div>
            <h4 className="font-bold text-[#2C2A26] uppercase text-[10px] mb-0.5">{t('termsSec3Title')}</h4>
            <p className="text-[11px]">{t('termsSec3Desc')}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2 text-xs">
          <label className="flex items-start gap-2 p-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl cursor-pointer hover:border-[#2C2A26] transition-colors">
            <input
              type="checkbox"
              checked={term1}
              onChange={(e) => setTerm1(e.target.checked)}
              className="mt-0.5 accent-[#2C2A26] w-3.5 h-3.5 cursor-pointer"
            />
            <span className="text-[#2C2A26] text-[11px]">{t('termsCheck1')}</span>
          </label>

          <label className="flex items-start gap-2 p-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl cursor-pointer hover:border-[#2C2A26] transition-colors">
            <input
              type="checkbox"
              checked={term2}
              onChange={(e) => setTerm2(e.target.checked)}
              className="mt-0.5 accent-[#2C2A26] w-3.5 h-3.5 cursor-pointer"
            />
            <span className="text-[#2C2A26] text-[11px]">{t('termsCheck2')}</span>
          </label>

          <label className="flex items-start gap-2 p-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl cursor-pointer hover:border-[#2C2A26] transition-colors">
            <input
              type="checkbox"
              checked={term3}
              onChange={(e) => setTerm3(e.target.checked)}
              className="mt-0.5 accent-[#2C2A26] w-3.5 h-3.5 cursor-pointer"
            />
            <span className="text-[#2C2A26] text-[11px]">{t('termsCheck3')}</span>
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#5D5A53]"
            >
              {t('cancelBtn')}
            </button>
            <button
              type="submit"
              disabled={!allAccepted || isSubmitting}
              className="px-5 py-2.5 bg-[#2C2A26] text-[#F5F2EB] rounded-xl text-xs font-bold hover:bg-[#423E38] transition-all flex items-center gap-2 shadow-md disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>{isSubmitting ? t('termsProcessing') : isCOD ? t('termsAcceptCod') : t('termsAcceptPay')}</span>
              <ArrowRight className={`w-4 h-4 text-amber-300 ${isRTL ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default TermsOfSaleModal;

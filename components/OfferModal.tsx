import React, { useState } from 'react';
import { X, DollarSign, Coins, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { Listing } from '../types.js';
import { formatCurrency, getCurrencySymbol, getCurrencyLabel } from '../utils/currency.js';
import { useTranslation } from '../src/context/I18nContext.js';

interface OfferModalProps {
  listing: Listing;
  isOpen: boolean;
  onClose: () => void;
}

const OfferModal: React.FC<OfferModalProps> = ({ listing, isOpen, onClose }) => {
  const { t, dir, isRTL } = useTranslation();
  const [offerPrice, setOfferPrice] = useState(listing.askingPrice);
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const currentCurrency = listing.currency || 'MAD';
  const currLabel = getCurrencyLabel(currentCurrency);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || submitted) return;
    setIsSubmitting(true);
    setSubmitted(true);
    setTimeout(() => setIsSubmitting(false), 1500);
  };

  return (
    <div dir={dir} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2DDD3] rounded-3xl max-w-lg w-full p-6 space-y-6 shadow-2xl relative animate-fade-in-up">
        <button
          onClick={onClose}
          className={`absolute top-5 ${isRTL ? 'left-5' : 'right-5'} text-[#8C8275] hover:text-[#2C2A26] p-1.5 rounded-full hover:bg-[#F5F2EB]`}
        >
          <X className="w-5 h-5" />
        </button>

        {!submitted ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <h3 className="font-serif font-bold text-2xl text-[#2C2A26]">
                {t('offerTitle')}
              </h3>
              <p className="text-xs text-[#5D5A53]">
                <span className="font-bold">{listing.title}</span> ({t('offerAskingLabel')}{' '}
                <span className="font-mono font-bold text-[#2C2A26]">{formatCurrency(listing.askingPrice, currentCurrency)}</span>)
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26] uppercase tracking-wider flex items-center justify-between">
                <span>{t('offerPriceLabel')} ({currLabel})</span>
                <span className="text-[11px] font-mono text-emerald-800 font-bold">
                  {formatCurrency(offerPrice, currentCurrency)}
                </span>
              </label>
              <div className="relative flex items-center">
                <input
                  type="number"
                  min={10}
                  step={currentCurrency === 'MAD' ? 50 : 10}
                  value={offerPrice}
                  onChange={(e) => setOfferPrice(Number(e.target.value))}
                  required
                  className={`w-full bg-[#FDFCF9] border border-[#E2DDD3] text-[#2C2A26] text-lg font-serif font-bold rounded-xl py-3 focus:outline-none focus:border-[#2C2A26] ${isRTL ? 'pr-4 pl-16' : 'pl-4 pr-16'}`}
                />
                <span className={`absolute ${isRTL ? 'left-4' : 'right-4'} font-mono font-bold text-sm text-[#8C8275] pointer-events-none`}>
                  {currentCurrency}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26] uppercase tracking-wider block">
                {t('offerCommentsLabel')}
              </label>
              <textarea
                rows={3}
                placeholder={t('offerCommentsPlaceholder')}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full bg-[#FDFCF9] border border-[#E2DDD3] text-[#2C2A26] text-sm rounded-xl p-3 focus:outline-none focus:border-[#2C2A26] resize-none"
              />
            </div>

            <div className="p-3 bg-[#F5F2EB] rounded-xl text-xs text-[#5D5A53] space-y-1">
              <span className="font-bold text-[#2C2A26] block">{t('offerNonBindingTitle')} ({currentCurrency})</span>
              <p>{t('offerNonBindingDesc')}</p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-semibold text-[#5D5A53] hover:text-[#2C2A26]"
              >
                {t('cancelBtn')}
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 bg-emerald-700 text-white rounded-xl text-xs font-semibold hover:bg-emerald-800 transition-all flex items-center gap-1.5 shadow"
              >
                <Coins className="w-4 h-4" />
                <span>{t('offerSubmitBtn')} ({formatCurrency(offerPrice, currentCurrency)})</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="text-center py-6 space-y-4">
            <div className="w-14 h-14 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="font-serif font-bold text-2xl text-[#2C2A26]">
              {t('offerSubmittedTitle')}
            </h3>
            <p className="text-xs text-[#5D5A53] max-w-sm mx-auto leading-relaxed">
              {t('offerSubmittedDesc')} (<strong className="font-mono">{formatCurrency(offerPrice, currentCurrency)}</strong> — <strong>{listing?.seller?.name || t('sellerLabel')}</strong>)
            </p>
            <button
              onClick={() => {
                setSubmitted(false);
                onClose();
              }}
              className="px-6 py-2.5 bg-[#2C2A26] text-[#F5F2EB] rounded-xl text-xs font-semibold hover:bg-[#423E38]"
            >
              {t('closeBtn')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default OfferModal;

import React, { useState } from 'react';
import { X, Send, ShieldCheck, CheckCircle2, MessageSquare } from 'lucide-react';
import { Listing } from '../types.js';
import { createOrGetDirectChat } from '../services/directChatStore.js';
import { getCurrentLoggedInEmail } from '../services/sellerStore.js';
import { useTranslation } from '../src/context/I18nContext.js';

interface ContactModalProps {
  listing: Listing;
  isOpen: boolean;
  onClose: () => void;
  onNavigateToMessages?: () => void;
}

const ContactModal: React.FC<ContactModalProps> = ({ listing, isOpen, onClose, onNavigateToMessages }) => {
  const { t, dir, isRTL } = useTranslation();
  const sellerName = listing?.seller?.name || listing?.ownerEmail || t('sellerLabel');
  const rawAvatar = listing?.seller?.avatar || '';
  const sellerAvatar = (!rawAvatar || rawAvatar.includes('photo-1534528741775-53994a69daeb')) ? '' : rawAvatar;

  const [buyerEmailInput, setBuyerEmailInput] = useState('');
  const [isEmailLocked, setIsEmailLocked] = useState(false);
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [isSending, setIsSending] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      const loggedEmail = getCurrentLoggedInEmail();
      if (loggedEmail && loggedEmail !== 'guest@aiwebcrafter.local') {
        setBuyerEmailInput(loggedEmail);
        setIsEmailLocked(true);
      } else {
        setIsEmailLocked(false);
      }
      setSubmitted(false);
      setIsSending(false);
      setMessage((prev) => prev || t('contactDefaultMessage'));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSending) return;
    setIsSending(true);

    const loggedInEmail = getCurrentLoggedInEmail();
    const finalBuyerEmail = (
      loggedInEmail && loggedInEmail !== 'guest@aiwebcrafter.local'
        ? loggedInEmail
        : buyerEmailInput.trim()
    ).toLowerCase();
    const finalSellerEmail = (
      listing.ownerEmail ||
      listing.seller?.email ||
      (listing.seller?.id && listing.seller.id.includes('@') ? listing.seller.id : '') ||
      'seller@aiwebcrafter.local'
    ).toLowerCase().trim();

    createOrGetDirectChat({
      listingId: listing.id,
      projectName: listing.title,
      sellerName,
      sellerEmail: finalSellerEmail,
      sellerAvatar,
      initialMessage: message || t('contactDefaultMessage'),
      buyerEmail: finalBuyerEmail
    });
    setSubmitted(true);
    setIsSending(false);
  };

  return (
    <div dir={dir} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2DDD3] rounded-3xl max-w-lg w-full p-6 space-y-6 shadow-2xl relative animate-fade-in-up">
        {/* Close Button */}
        <button
          onClick={onClose}
          className={`absolute top-5 ${isRTL ? 'left-5' : 'right-5'} text-[#8C8275] hover:text-[#2C2A26] p-1.5 rounded-full hover:bg-[#F5F2EB] transition-colors`}
        >
          <X className="w-5 h-5" />
        </button>

        {!submitted ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-3">
              {sellerAvatar ? (
                <img
                  src={sellerAvatar}
                  alt={sellerName}
                  className="w-12 h-12 rounded-xl object-cover border border-[#E2DDD3]"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-[#2C2A26] text-[#F5F2EB] flex items-center justify-center font-bold text-base border border-[#E2DDD3]">
                  {sellerName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <h3 className="font-serif font-bold text-lg text-[#2C2A26]">
                  {t('contactTitlePrefix')} {sellerName}
                </h3>
                <p className="text-xs text-[#5D5A53]">
                  {t('contactInquiringAbout')} <span className="font-bold">{listing.title}</span>
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26] uppercase tracking-wider block">
                {t('contactYourEmail')}
              </label>
              <input
                type="email"
                required
                readOnly={isEmailLocked}
                value={buyerEmailInput}
                onChange={(e) => {
                  if (!isEmailLocked) setBuyerEmailInput(e.target.value);
                }}
                placeholder="buyer@example.com"
                className={`w-full border border-[#E2DDD3] text-[#2C2A26] text-sm rounded-xl p-3 focus:outline-none focus:border-[#2C2A26] ${
                  isEmailLocked ? 'bg-[#F5F2EB] text-[#5D5A53] cursor-not-allowed' : 'bg-[#FDFCF9]'
                }`}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26] uppercase tracking-wider block">
                {t('contactMsgToSeller')}
              </label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('contactDefaultMessage')}
                required
                className="w-full bg-[#FDFCF9] border border-[#E2DDD3] text-[#2C2A26] text-sm rounded-xl p-3 focus:outline-none focus:border-[#2C2A26] resize-none"
              />
            </div>

            <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl flex items-center gap-2 text-xs text-emerald-800">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{t('contactEscrowNote')}</span>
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
                disabled={isSending}
                className="px-6 py-2.5 bg-[#2C2A26] text-[#F5F2EB] rounded-xl text-xs font-semibold hover:bg-[#423E38] disabled:opacity-50 transition-all flex items-center gap-1.5 shadow"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t('contactSendBtn')}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="text-center py-6 space-y-4">
            <div className="w-14 h-14 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="font-serif font-bold text-2xl text-[#2C2A26]">
              {t('contactInquirySentTitle')}
            </h3>
            <p className="text-xs text-[#5D5A53] max-w-sm mx-auto leading-relaxed">
              {t('contactInquirySentDesc')} (<strong>{sellerName}</strong>)
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
              {onNavigateToMessages && (
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    onClose();
                    onNavigateToMessages();
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>{t('contactGoToMessages')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  onClose();
                }}
                className="w-full sm:w-auto px-5 py-2.5 bg-[#2C2A26] text-[#F5F2EB] rounded-xl text-xs font-semibold hover:bg-[#423E38] transition-all"
              >
                {t('closeBtn')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ContactModal;

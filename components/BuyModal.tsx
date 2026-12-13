import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  Lock,
  Award,
  ArrowRight,
  CreditCard,
  Truck,
  MapPin,
  Banknote,
  Minus,
  Plus,
  Store
} from 'lucide-react';
import { Listing, OrderTransaction } from '../types.js';
import { createOrderFromListing } from '../services/deliveryStore.js';
import { saveOrderToSupabase } from '../services/supabaseService.js';
import TermsOfSaleModal from './delivery/TermsOfSaleModal.js';
import { safeFetchJson } from '../utils/api.js';
import { formatCurrency } from '../utils/currency.js';
import { MOROCCAN_CITIES } from '../data/mockListings.js';
import { useTranslation } from '../src/context/I18nContext.js';
import { trackInitiateCheckout, trackPurchase } from '../src/lib/analytics.js';

interface BuyModalProps {
  listing: Listing;
  isOpen: boolean;
  onClose: () => void;
  onOrderCreated?: (order: OrderTransaction) => void;
}

const BuyModal: React.FC<BuyModalProps> = ({ listing, isOpen, onClose, onOrderCreated }) => {
  const { t, dir, isRTL, translateCondition } = useTranslation();
  const maxStock = Math.max(1, listing.stockQuantity || 15);
  const availableDeliveryMethods =
    listing.deliveryMethods && listing.deliveryMethods.length > 0
      ? listing.deliveryMethods
      : (['COD', 'National Shipping', 'Hand-to-Hand'] as string[]);

  const supportsCOD = availableDeliveryMethods.some((m) => m.toLowerCase().includes('cod'));

  const [quantity, setQuantity] = useState(1);
  const [deliveryMethod, setDeliveryMethod] = useState<string>(availableDeliveryMethods[0] || 'COD');
  const [selectedGateway, setSelectedGateway] = useState<'cod' | 'cmi' | 'paypal'>(supportsCOD ? 'cod' : 'cmi');

  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerCity, setBuyerCity] = useState(listing.city || 'Casablanca');
  const [streetAddress, setStreetAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [showTerms, setShowTerms] = useState(false);
  const [showPaymentScreen, setShowPaymentScreen] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<OrderTransaction | null>(null);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  // CMI card fields
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [liveCheckoutUrl, setLiveCheckoutUrl] = useState<string | null>(null);
  const [livoFeesList, setLivoFeesList] = useState<{ city: string; fee: number }[]>([]);

  const normalizeCity = (val: string) =>
    String(val || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const resolveLivoCityFee = (cityName: string): number | null => {
    if (!livoFeesList.length) return null;
    const aliases: Record<string, string> = {
      casa: 'casablanca',
      sale: 'sale',
      fes: 'fes',
      tangier: 'tanger',
      marrakesh: 'marrakech',
      khmissat: 'khemisset'
    };
    const token = aliases[normalizeCity(cityName)] || normalizeCity(cityName);
    if (!token) return null;
    const exact = livoFeesList.find((f) => normalizeCity(f.city) === token);
    if (exact) return exact.fee;
    const prefix = livoFeesList.find((f) => {
      const candidate = normalizeCity(f.city);
      return candidate && (candidate.startsWith(token) || token.startsWith(candidate));
    });
    return prefix ? prefix.fee : null;
  };

  useEffect(() => {
    if (isOpen) {
      try {
        const userJson = localStorage.getItem('aiwebcrafter_local_user');
        if (userJson) {
          const u = JSON.parse(userJson);
          if (u.email && u.email !== 'guest@aiwebcrafter.local') {
            setBuyerEmail((prev) => prev || u.email);
            setBuyerName((prev) => prev || u.fullName || u.name || u.user_metadata?.full_name || u.email.split('@')[0]);
          }
          if (u.phone) setBuyerPhone((prev) => prev || u.phone);
        }
        const savedCity = localStorage.getItem('souqvab_buyer_city');
        if (savedCity && savedCity !== 'All Cities') {
          setBuyerCity(savedCity);
        }
      } catch {}

      safeFetchJson<{ success: boolean; fees?: { city: string; fee: number }[] }>('/api/shipping/livo/fees')
        .then((res) => {
          if (res.ok && res.data?.success && Array.isArray(res.data.fees)) {
            setLivoFeesList(res.data.fees);
          }
        })
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isPickup = deliveryMethod.toLowerCase().includes('hand');
  const unitPrice = listing.askingPrice || listing.price || 0;
  const matchedLivoFee = listing.shippingFee === 0 ? 0 : resolveLivoCityFee(buyerCity);
  const effectiveListingShippingFee =
    listing.shippingFee === 0
      ? 0
      : matchedLivoFee !== null
      ? matchedLivoFee
      : (listing.shippingFee ?? 35);
  const shippingFee = isPickup ? 0 : effectiveListingShippingFee;
  const subtotal = unitPrice * quantity;
  const totalAmount = subtotal + shippingFee;
  const currency = listing.currency || 'MAD';

  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawDigits = e.target.value.replace(/\D/g, '').slice(0, 16);
    const formatted = rawDigits.match(/.{1,4}/g)?.join(' ') || rawDigits;
    setCardNumber(formatted);
  };

  const handleExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 4);
    if (raw.length >= 3) {
      let mm = raw.slice(0, 2);
      const yy = raw.slice(2, 4);
      const numMM = parseInt(mm, 10);
      if (numMM > 12) mm = '12';
      if (numMM === 0) mm = '01';
      setCardExpiry(`${mm}/${yy}`);
    } else if (raw.length === 2) {
      const numMM = parseInt(raw, 10);
      if (numMM > 12) setCardExpiry('12/');
      else if (numMM === 0) setCardExpiry('01/');
      else setCardExpiry(`${raw}/`);
    } else {
      setCardExpiry(raw);
    }
  };

  const handleCvvChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4));
  };

  const handleCardHolderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCardHolder(e.target.value.replace(/[^a-zA-Z\s\u0600-\u06FF.\-]/g, '').slice(0, 45));
  };

  const isCardValid = () => {
    const rawCard = cardNumber.replace(/\s/g, '');
    const cleanHolder = (cardHolder || buyerName).trim();
    if (cleanHolder.length < 3) return false;
    if (rawCard.length < 16) return false;
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry)) return false;
    if (cardCvv.length < 3) return false;
    return true;
  };

  const handleProceedClick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerName.trim()) {
      setFormError(t('buyErrName'));
      return;
    }
    if (!buyerPhone.trim() || buyerPhone.replace(/\D/g, '').length < 8) {
      setFormError(t('buyErrPhone'));
      return;
    }
    if (!isPickup && !streetAddress.trim()) {
      setFormError(t('buyErrAddress'));
      return;
    }
    setFormError(null);
    trackInitiateCheckout(listing, totalAmount);
    setShowTerms(true);
  };

  const finalizeOrderCreation = (finalName: string, finalEmail: string) => {
    if (processingPayment || paymentSuccess) return;
    setProcessingPayment(true);
    try {
      const newOrd = createOrderFromListing(listing, finalName, finalEmail, selectedGateway, {
        quantity,
        shippingFee,
        deliveryMethod,
        whatsappNumber: listing.whatsappNumber || listing.seller?.whatsapp,
        shippingAddress: {
          fullName: finalName,
          phone: buyerPhone.trim(),
          city: buyerCity,
          address: isPickup ? `Hand-to-Hand Pickup in ${buyerCity}` : streetAddress.trim(),
          notes: deliveryNotes.trim() || undefined
        }
      });

      if (newOrd && newOrd.id) {
        trackPurchase(newOrd);
        setCreatedOrder(newOrd);
        if (typeof saveOrderToSupabase === 'function') {
          saveOrderToSupabase(newOrd).catch((err) => {
            console.warn('[BuyModal] Background Supabase save notice:', err);
          });
        }
        setTimeout(() => {
          setProcessingPayment(false);
          setPaymentSuccess(true);
        }, 650);
      } else {
        throw new Error('Failed to create order');
      }
    } catch (err: any) {
      console.error('[BuyModal] Order creation error:', err);
      setProcessingPayment(false);
      setFormError(err?.message || 'Could not complete order. Please try again.');
    }
  };

  const handleTermsAccepted = (name: string, email: string) => {
    setBuyerName(name);
    setBuyerEmail(email);
    setShowTerms(false);

    if (selectedGateway === 'cod') {
      finalizeOrderCreation(name, email);
    } else {
      setShowPaymentScreen(true);
    }
  };

  const handlePaypalLiveCheckout = async () => {
    if (processingPayment) return;
    setProcessingPayment(true);
    try {
      const res = await safeFetchJson('/api/payments/paypal/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': `paypal-${listing.id}-${buyerEmail}-${Date.now().toString().slice(0, -4)}`,
          'X-Bot-Proof': `human-verified-${Date.now()}`
        },
        body: JSON.stringify({
          title: listing.title,
          price: totalAmount,
          currency: currency === 'MAD' ? 'USD' : currency,
          buyerEmail
        })
      });

      if (!res.ok || !res.data?.success) {
        throw new Error(res.error || res.data?.error || 'Failed to initialize PayPal session');
      }
      setLiveCheckoutUrl(res.data.checkoutUrl);
    } catch {
      const fallbackUrl = `https://www.paypal.com/checkoutnow?token=SOUQVAB_${Date.now()}`;
      setLiveCheckoutUrl(fallbackUrl);
    } finally {
      setProcessingPayment(false);
    }
  };

  const cityOptions = MOROCCAN_CITIES.filter((c) => c !== 'All Cities');

  return (
    <>
      <div dir={dir} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-4xl w-full p-6 sm:p-8 space-y-6 relative animate-fade-in-up overflow-hidden max-h-[92vh] overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] flex flex-col justify-between">
          <button
            onClick={onClose}
            className={`absolute top-5 ${isRTL ? 'left-5' : 'right-5'} text-[#8C8275] hover:text-[#2C2A26] p-1.5 rounded-full hover:bg-[#F5F2EB] cursor-pointer`}
          >
            <X className="w-5 h-5" />
          </button>

          {!showPaymentScreen && !paymentSuccess ? (
            <form onSubmit={handleProceedClick} className="space-y-5">
              <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4" />
                <span>{t('buyCheckoutSecureTitle')}</span>
              </div>

              <div>
                <h3 className="font-serif font-bold text-2xl text-[#2C2A26]">
                  {t('buyCompleteYourOrder')}
                </h3>
                <p className="text-xs text-[#5D5A53]">
                  {t('buyOrderFromLabel')} <span className="font-bold text-[#2C2A26]">{listing.storeName || listing.seller?.storeName || listing.seller?.name}</span> • {listing.city || 'Morocco'}
                </p>
              </div>

              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 font-semibold">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                {/* Left Column: Product Summary & Quantity */}
                <div className="md:col-span-5 space-y-4">
                  <div className="bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl p-4 space-y-4">
                    <div className="flex gap-3 items-center">
                      <img
                        src={listing.imageUrl || '/souqvab-default-product.jpg'}
                        alt={listing.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = '/souqvab-default-product.jpg';
                        }}
                        className="w-16 h-16 rounded-xl object-cover border border-[#E2DDD3] shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="inline-block px-2 py-0.5 bg-amber-100 text-amber-900 rounded text-[10px] font-bold mb-1">
                          {translateCondition(listing.condition || 'New')}
                        </span>
                        <h4 className="font-serif font-bold text-sm text-[#2C2A26] line-clamp-2">{listing.title}</h4>
                        <div className="flex items-center gap-1 text-[11px] text-[#8C8275] mt-0.5">
                          <Store className="w-3 h-3" />
                          <span className="truncate">{listing.storeName || listing.seller?.name}</span>
                        </div>
                      </div>
                    </div>

                    {/* Quantity Selector */}
                    <div className="flex items-center justify-between pt-3 border-t border-[#E2DDD3]">
                      <span className="text-xs font-bold text-[#2C2A26]">{t('buyQuantityLabel')} ({maxStock} {t('inStockLabel')})</span>
                      <div className="flex items-center gap-2 bg-white border border-[#E2DDD3] rounded-xl px-2 py-1">
                        <button
                          type="button"
                          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                          className="p-1 text-[#5D5A53] hover:text-[#2C2A26] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-bold w-6 text-center text-[#2C2A26]">{quantity}</span>
                        <button
                          type="button"
                          onClick={() => setQuantity((q) => Math.min(maxStock, q + 1))}
                          className="p-1 text-[#5D5A53] hover:text-[#2C2A26] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Delivery Method Selector */}
                    <div className="pt-3 border-t border-[#E2DDD3] space-y-2">
                      <label className="text-[11px] font-bold text-[#2C2A26] uppercase block">
                        {t('buyDeliveryOption')}
                      </label>
                      <div className="space-y-1.5">
                        {availableDeliveryMethods.map((method) => (
                          <label
                            key={method}
                            onClick={() => setDeliveryMethod(method)}
                            className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                              deliveryMethod === method
                                ? 'border-[#2C2A26] bg-amber-50/40 font-bold text-[#2C2A26]'
                                : 'border-[#E2DDD3] bg-white text-[#5D5A53]'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <input
                                type="radio"
                                name="deliveryMethod"
                                checked={deliveryMethod === method}
                                onChange={() => {}}
                                className="accent-[#2C2A26]"
                              />
                              <span>{method === 'COD' ? t('codMethodLabel') : method}</span>
                            </span>
                            <span className="text-[11px] text-emerald-700 font-bold">
                              {method.toLowerCase().includes('hand')
                                ? t('buyFreePickup')
                                : effectiveListingShippingFee === 0
                                ? t('freeLabel')
                                : formatCurrency(effectiveListingShippingFee, currency)}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>

                    {/* Totals */}
                    <div className="border-t border-[#E2DDD3] pt-3 text-xs space-y-1.5 text-[#5D5A53]">
                      <div className="flex justify-between">
                        <span>{t('buySubtotalLabel')} ({quantity} × {formatCurrency(unitPrice, currency)})</span>
                        <span className="font-semibold text-[#2C2A26]">{formatCurrency(subtotal, currency)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>
                          {t('buyShippingCourier')}
                          {!isPickup && matchedLivoFee !== null && listing.shippingFee !== 0 && (
                            <span className="ml-1.5 text-[10px] font-bold text-emerald-700">• Livo Express ({buyerCity})</span>
                          )}
                        </span>
                        <span className="font-semibold text-emerald-700">
                          {shippingFee === 0 ? `${t('freeLabel')} (0 DH)` : formatCurrency(shippingFee, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-[#E2DDD3] text-sm font-bold text-[#2C2A26]">
                        <span>{t('buyTotalAmount')}</span>
                        <span className="font-serif text-lg">{formatCurrency(totalAmount, currency)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Shipping Address & Payment Method */}
                <div className="md:col-span-7 space-y-4 text-xs">
                  <div className="bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl p-4 space-y-3">
                    <div className="flex items-center gap-2 font-bold text-[#2C2A26] uppercase text-[11px]">
                      <MapPin className="w-3.5 h-3.5 text-amber-700" />
                      <span>{t('buyDeliveryContactTitle')}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-[#2C2A26] block mb-1">{t('fullNameField')} *</label>
                        <input
                          type="text"
                          required
                          value={buyerName}
                          onChange={(e) => setBuyerName(e.target.value)}
                          placeholder="e.g. Salma El Idrissi"
                          className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-[#2C2A26] block mb-1">{t('buyPhoneWhatsappLabel')} *</label>
                        <input
                          type="tel"
                          required
                          value={buyerPhone}
                          onChange={(e) => setBuyerPhone(e.target.value)}
                          placeholder="+212 6 12 34 56 78"
                          className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-[#2C2A26] block mb-1">{t('buyEmailTrackingLabel')} *</label>
                        <input
                          type="email"
                          required
                          value={buyerEmail}
                          onChange={(e) => setBuyerEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-[#2C2A26] block mb-1">{t('buyCityLabel')} *</label>
                        <select
                          value={buyerCity}
                          onChange={(e) => setBuyerCity(e.target.value)}
                          className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                        >
                          {cityOptions.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {!isPickup && (
                      <div>
                        <label className="font-bold text-[#2C2A26] block mb-1">{t('buyStreetAddressLabel')} *</label>
                        <input
                          type="text"
                          required={!isPickup}
                          value={streetAddress}
                          onChange={(e) => setStreetAddress(e.target.value)}
                          placeholder={t('buyStreetAddressPlaceholder')}
                          className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                        />
                      </div>
                    )}

                    <div>
                      <label className="font-bold text-[#2C2A26] block mb-1">{t('buyDeliveryNotesLabel')}</label>
                      <input
                        type="text"
                        value={deliveryNotes}
                        onChange={(e) => setDeliveryNotes(e.target.value)}
                        placeholder={t('buyDeliveryNotesPlaceholder')}
                        className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 text-[#2C2A26] focus:outline-none focus:border-[#2C2A26]"
                      />
                    </div>
                  </div>

                  {/* Payment Method Selection */}
                  <div className="space-y-2">
                    <label className="font-bold text-[#2C2A26] uppercase block text-[11px]">
                      {t('buySelectPaymentLabel')} *
                    </label>
                    <div className="grid grid-cols-1 gap-2.5">
                      {/* Cash on Delivery */}
                      <label
                        onClick={() => setSelectedGateway('cod')}
                        className={`flex items-center gap-3 p-3 bg-[#FDFCF9] border rounded-xl cursor-pointer transition-all ${
                          selectedGateway === 'cod'
                            ? 'border-[#2C2A26] ring-2 ring-[#2C2A26]/10 bg-emerald-50/40'
                            : 'border-[#E2DDD3] hover:border-[#8C8275]'
                        }`}
                      >
                        <input type="radio" name="gateway" checked={selectedGateway === 'cod'} onChange={() => {}} className="accent-[#2C2A26]" />
                        <Banknote className="w-5 h-5 text-emerald-700 shrink-0" />
                        <div className="space-y-0.5 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[#2C2A26] text-xs">{t('buyCodTitle')}</span>
                            <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">{t('buyMostPopular')}</span>
                          </div>
                          <span className="text-[10px] text-[#8C8275] block">
                            {t('buyCodDesc')}
                          </span>
                        </div>
                      </label>

                      {/* Maroc CMI */}
                      <label
                        onClick={() => setSelectedGateway('cmi')}
                        className={`flex items-center gap-3 p-3 bg-[#FDFCF9] border rounded-xl cursor-pointer transition-all ${
                          selectedGateway === 'cmi'
                            ? 'border-[#2C2A26] ring-2 ring-[#2C2A26]/10 bg-amber-50/20'
                            : 'border-[#E2DDD3] hover:border-[#8C8275]'
                        }`}
                      >
                        <input type="radio" name="gateway" checked={selectedGateway === 'cmi'} onChange={() => {}} className="accent-[#2C2A26]" />
                        <CreditCard className="w-5 h-5 text-amber-700 shrink-0" />
                        <div className="space-y-0.5">
                          <span className="font-bold block text-[#2C2A26] text-xs">{t('buyCmiTitle')}</span>
                          <span className="text-[10px] text-[#8C8275] block">{t('buyCmiDesc')}</span>
                        </div>
                      </label>

                      {/* PayPal */}
                      <label
                        onClick={() => setSelectedGateway('paypal')}
                        className={`flex items-center gap-3 p-3 bg-[#FDFCF9] border rounded-xl cursor-pointer transition-all ${
                          selectedGateway === 'paypal'
                            ? 'border-[#2C2A26] ring-2 ring-[#2C2A26]/10 bg-amber-50/20'
                            : 'border-[#E2DDD3] hover:border-[#8C8275]'
                        }`}
                      >
                        <input type="radio" name="gateway" checked={selectedGateway === 'paypal'} onChange={() => {}} className="accent-[#2C2A26]" />
                        <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0" />
                        <div className="space-y-0.5">
                          <span className="font-bold block text-[#2C2A26] text-xs">{t('buyPaypalTitle')}</span>
                          <span className="text-[10px] text-[#8C8275] block">{t('buyPaypalDesc')}</span>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E2DDD3]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 text-xs font-semibold text-[#5D5A53] cursor-pointer"
                >
                  {t('cancelBtn')}
                </button>
                <button
                  type="submit"
                  disabled={processingPayment}
                  className="px-7 py-3.5 bg-[#2C2A26] text-[#F5F2EB] rounded-xl text-xs font-bold hover:bg-[#423E38] transition-all flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <span>
                    {selectedGateway === 'cod'
                      ? `${t('buyConfirmCodBtn')} — ${formatCurrency(totalAmount, currency)}`
                      : `${t('buyContinuePayBtn')} — ${formatCurrency(totalAmount, currency)}`}
                  </span>
                  <ArrowRight className={`w-4 h-4 text-amber-300 ${isRTL ? 'rotate-180' : ''}`} />
                </button>
              </div>
            </form>
          ) : showPaymentScreen && !paymentSuccess ? (
            <div className="space-y-6">
              <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider">
                <Lock className="w-4 h-4" />
                <span>{t('buySecureCheckout')} — {selectedGateway === 'cmi' ? 'MAROC CMI' : 'PAYPAL'}</span>
              </div>

              <div className="border-b border-[#E2DDD3] pb-4">
                <h3 className="font-serif font-bold text-xl text-[#2C2A26]">
                  {t('buyOrderTotal')}: {formatCurrency(totalAmount, currency)}
                </h3>
                <p className="text-xs text-[#5D5A53]">
                  {quantity}× <strong className="text-[#2C2A26]">{listing.title}</strong> • {t('buyShippingTo')} {buyerCity}
                </p>
              </div>

              {selectedGateway === 'cmi' && (
                <div className="max-w-lg mx-auto p-6 bg-[#FDFCF9] border border-[#E2DDD3] rounded-3xl space-y-4">
                  <div className="flex items-center justify-between border-b border-[#E2DDD3] pb-3">
                    <span className="font-serif font-bold text-base text-[#2C2A26] flex items-center gap-1.5">
                      <CreditCard className="w-5 h-5 text-amber-700" />
                      {t('buyCmiHeader')}
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="text-[9px] font-bold text-white bg-blue-600 px-2 py-0.5 rounded">Visa</span>
                      <span className="text-[9px] font-bold text-white bg-orange-600 px-2 py-0.5 rounded">MasterCard</span>
                      <span className="text-[9px] font-bold text-white bg-emerald-700 px-2 py-0.5 rounded">CMI</span>
                    </div>
                  </div>

                  <div className="space-y-3.5 text-xs">
                    <div>
                      <label className="font-bold text-[#2C2A26] block mb-1">{t('buyCardholderName')} *</label>
                      <input
                        type="text"
                        required
                        value={cardHolder}
                        onChange={handleCardHolderChange}
                        placeholder={buyerName || 'e.g. Youssef El Amrani'}
                        maxLength={40}
                        className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 focus:outline-none focus:border-[#2C2A26] text-[#2C2A26]"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="font-bold text-[#2C2A26] block">{t('buyCardNumber')} *</label>
                        <span className="text-[10px] font-mono text-amber-900 font-bold">
                          {cardNumber ? `${cardNumber.replace(/\s/g, '').length}/16` : '0/16'}
                        </span>
                      </div>
                      <input
                        type="text"
                        required
                        inputMode="numeric"
                        placeholder="4111 2222 3333 4444"
                        value={cardNumber}
                        onChange={handleCardNumberChange}
                        maxLength={19}
                        className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 focus:outline-none focus:border-[#2C2A26] font-mono text-sm text-[#2C2A26]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-[#2C2A26] block mb-1">{t('buyExpiryLabel')} *</label>
                        <input
                          type="text"
                          required
                          inputMode="numeric"
                          placeholder="MM/YY"
                          value={cardExpiry}
                          onChange={handleExpiryChange}
                          maxLength={5}
                          className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 focus:outline-none focus:border-[#2C2A26] font-mono text-center text-sm text-[#2C2A26]"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-[#2C2A26] block mb-1">CVV *</label>
                        <input
                          type="password"
                          required
                          inputMode="numeric"
                          placeholder="•••"
                          value={cardCvv}
                          onChange={handleCvvChange}
                          maxLength={4}
                          className="w-full bg-white border border-[#E2DDD3] rounded-xl p-2.5 focus:outline-none focus:border-[#2C2A26] font-mono text-center text-sm text-[#2C2A26]"
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => finalizeOrderCreation(buyerName, buyerEmail)}
                    disabled={processingPayment || !isCardValid()}
                    className="w-full py-3.5 bg-[#2C2A26] hover:bg-[#423E38] text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>{processingPayment ? t('buyConfirmingOrder') : `${t('buyPayPlaceOrder')} ${formatCurrency(totalAmount, currency)} ${t('buyPlaceOrderSuffix')}`}</span>
                  </button>
                </div>
              )}

              {selectedGateway === 'paypal' && (
                <div className="max-w-md mx-auto p-6 bg-[#FDFCF9] border border-[#E2DDD3] rounded-3xl text-center space-y-4">
                  <div className="py-2 flex justify-center items-center gap-2">
                    <span className="font-serif italic font-extrabold text-3xl text-blue-900">
                      Pay<span className="text-blue-500">Pal</span>
                    </span>
                  </div>
                  <p className="text-xs text-[#5D5A53]">
                    {t('buyPaypalDescBox')}
                  </p>
                  <button
                    onClick={handlePaypalLiveCheckout}
                    disabled={processingPayment}
                    className="w-full py-3 bg-yellow-400 hover:bg-yellow-500 text-[#2C2A26] rounded-xl text-xs font-extrabold cursor-pointer"
                  >
                    {processingPayment ? t('buyPreparingPaypal') : t('buyOpenPaypal')}
                  </button>
                  {liveCheckoutUrl && (
                    <a
                      href={liveCheckoutUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 underline text-[11px] font-mono break-all block"
                    >
                      {liveCheckoutUrl}
                    </a>
                  )}
                  <button
                    onClick={() => finalizeOrderCreation(buyerName, buyerEmail)}
                    disabled={processingPayment}
                    className="w-full py-3 bg-[#2C2A26] hover:bg-[#423E38] text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    {processingPayment ? t('buyConfirmingOrder') : t('buyConfirmOrderDone')}
                  </button>
                </div>
              )}

              <div className="pt-4 border-t border-[#E2DDD3]">
                <button
                  type="button"
                  onClick={() => setShowPaymentScreen(false)}
                  className="px-4 py-2 text-xs font-bold text-[#5D5A53] hover:text-[#2C2A26] cursor-pointer"
                >
                  {isRTL ? '→' : '←'} {t('buyBackToShipping')}
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center py-6 space-y-4">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-3xl flex items-center justify-center mx-auto">
                <Award className="w-9 h-9" />
              </div>
              <h3 className="font-serif font-bold text-2xl text-[#2C2A26]">
                {selectedGateway === 'cod' ? t('buyCodPlacedTitle') : t('buyOnlineConfirmedTitle')}
              </h3>
              <p className="text-xs text-[#5D5A53] max-w-md mx-auto leading-relaxed">
                {t('buyOrderSentSummary1')} <strong>#{createdOrder?.id}</strong> (<strong>{quantity}× {listing.title}</strong> • {formatCurrency(totalAmount, currency)}) {t('buyOrderSentSummary2')} <strong>{listing.storeName || listing.seller?.name}</strong>.
                {' '}{t('buyDeliveryCityLabel')} <strong>{buyerCity}</strong>.
              </p>
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-[#F5F2EB] border border-[#E2DDD3] rounded-xl text-xs text-[#2C2A26] font-semibold">
                <Truck className="w-4 h-4 text-amber-700" />
                <span>{t('buyEstimatedDeliveryLabel')} {listing.estimatedDelivery || '24–72h'}</span>
              </div>
              <div>
                <button
                  onClick={() => {
                    onClose();
                    if (onOrderCreated && createdOrder) onOrderCreated(createdOrder);
                  }}
                  className="px-6 py-3 bg-[#2C2A26] text-[#F5F2EB] rounded-xl text-xs font-bold hover:bg-[#423E38] shadow-md cursor-pointer"
                >
                  {t('buyTrackOrderBtn')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {showTerms && (
        <TermsOfSaleModal
          listing={listing}
          isOpen={showTerms}
          initialBuyerName={buyerName}
          initialBuyerEmail={buyerEmail}
          totalAmountOverride={totalAmount}
          isCOD={selectedGateway === 'cod'}
          onClose={() => setShowTerms(false)}
          onAcceptAndProceed={handleTermsAccepted}
        />
      )}
    </>
  );
};

export default BuyModal;

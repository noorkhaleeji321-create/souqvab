import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  ShoppingBag,
  ShieldCheck,
  Clock,
  Send,
  FileText,
  Headphones,
  Check,
  Trash2,
  AlertTriangle,
  Phone,
  Mail,
  User,
  Upload,
  Paperclip,
  X,
  MessageSquare,
  MapPin,
  Package
} from 'lucide-react';
import { MOROCCAN_CITIES, CATEGORIES_LIST } from '../data/mockListings.js';
import {
  OnDemandRequest,
  AttachedFileItem,
  getCustomRequests,
  fetchCustomRequestsFromServer,
  saveCustomRequest,
  deleteCustomRequest
} from '../services/onDemandService.js';
import { useTranslation } from '../src/context/I18nContext.js';

export type { OnDemandRequest };

const REQUEST_TYPES = [
  {
    id: 'specific-item',
    name: 'Find Specific Product',
    icon: ShoppingBag,
    desc: 'Looking for a specific phone, laptop, furniture piece, or rare item? Let SOUQVAB sellers source it for you.',
    popular: true
  },
  {
    id: 'bulk-wholesale',
    name: 'Bulk / Wholesale Order',
    icon: Package,
    desc: 'Request multiple units or wholesale pricing from verified Moroccan suppliers and stores.',
    popular: true
  },
  {
    id: 'used-deal',
    name: 'Verified Used / Vintage Item',
    icon: Sparkles,
    desc: 'Looking for a budget-friendly second-hand appliance, camera, bicycle, or home equipment.'
  }
];

const BUDGET_RANGES = [
  { id: 'under-1000', label: 'Under 1,000 DH', sub: 'Everyday Items' },
  { id: '1000-5000', label: '1,000 - 5,000 DH', sub: 'Mid-Range Tech & Home', popular: true },
  { id: '5000-15000', label: '5,000 - 15,000 DH', sub: 'Pro Tech & Appliances' },
  { id: '15000+', label: '15,000+ DH', sub: 'Bulk & High Value' }
];

const TIMELINES = [
  { id: 'urgent', label: 'Within 48 Hours', desc: 'Urgent need' },
  { id: 'week', label: 'Within 1 Week', desc: 'Flexible search' },
  { id: 'month', label: '2 - 4 Weeks', desc: 'Custom sourcing / import' }
];

interface OnDemandCustomPageProps {
  onBackToMarketplace: () => void;
}

export const OnDemandCustomPage: React.FC<OnDemandCustomPageProps> = ({ onBackToMarketplace }) => {
  const { t, dir, isRTL, translateCategory } = useTranslation();
  const [activeTab, setActiveTab] = useState<'request' | 'my-orders'>('request');

  const [selectedType, setSelectedType] = useState<string>('specific-item');
  const [projectName, setProjectName] = useState('');
  const [niche, setNiche] = useState('Electronics & Tech');
  const [city, setCity] = useState('Casablanca');
  const [preferredCondition, setPreferredCondition] = useState<'Any (New or Used)' | 'New Only' | 'Used / Like New'>('Any (New or Used)');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('1,000 - 5,000 DH');
  const [timeline, setTimeline] = useState('Within 1 Week');

  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');

  const [attachedFiles, setAttachedFiles] = useState<AttachedFileItem[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<OnDemandRequest | null>(null);
  const [savedRequests, setSavedRequests] = useState<OnDemandRequest[]>([]);
  const [requestToDelete, setRequestToDelete] = useState<OnDemandRequest | null>(null);

  useEffect(() => {
    setSavedRequests(getCustomRequests());
    fetchCustomRequestsFromServer().then((remoteList) => {
      if (remoteList && remoteList.length > 0) {
        setSavedRequests(remoteList);
      }
    });

    const handleUpdate = () => setSavedRequests(getCustomRequests());
    window.addEventListener('aiwebcrafter_custom_requests_updated', handleUpdate);
    return () => window.removeEventListener('aiwebcrafter_custom_requests_updated', handleUpdate);
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    (Array.from(files) as File[]).forEach((file) => {
      if (file.size > 8 * 1024 * 1024) return;
      const reader = new FileReader();
      reader.onload = () => {
        const item: AttachedFileItem = {
          id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          name: file.name,
          size: file.size,
          type: file.type || 'image/jpeg',
          dataUrl: reader.result as string
        };
        setAttachedFiles((prev) => [...prev.slice(0, 4), item]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!buyerName.trim() || !buyerEmail.trim() || !buyerPhone.trim() || !description.trim()) {
      setFormError('Please fill in the product description, your full name, email, and WhatsApp number.');
      return;
    }

    setIsSubmitting(true);
    const typeObj = REQUEST_TYPES.find((t) => t.id === selectedType);

    const newReq: OnDemandRequest = {
      id: `REQ-${Date.now().toString().slice(-6)}`,
      projectType: typeObj?.name || selectedType,
      projectName: projectName.trim() || `${niche} Item Request`,
      description: `${description.trim()} | Condition: ${preferredCondition}`,
      selectedFeatures: [`City: ${city}`, `Condition: ${preferredCondition}`, 'COD Preferred'],
      budget,
      timeline,
      buyerName: buyerName.trim(),
      buyerEmail: buyerEmail.trim().toLowerCase(),
      buyerPhone: buyerPhone.trim(),
      niche,
      targetMarket: `${city}, Morocco`,
      attachedFiles: attachedFiles.length > 0 ? attachedFiles : undefined,
      status: 'PENDING_REVIEW',
      createdAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    };

    setTimeout(() => {
      const updated = saveCustomRequest(newReq);
      setSavedRequests(updated);
      setSubmittedRequest(newReq);
      setIsSubmitting(false);
    }, 400);
  };

  const translatedRequestTypes = [
    { id: 'specific-item', name: t('odType1Name'), icon: ShoppingBag, desc: t('odType1Desc') },
    { id: 'bulk-wholesale', name: t('odType2Name'), icon: Package, desc: t('odType2Desc') },
    { id: 'used-deal', name: t('odType3Name'), icon: Sparkles, desc: t('odType3Desc') }
  ];

  return (
    <div dir={dir} className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
      {/* Header Banner */}
      <div className="bg-[#2C2A26] text-[#F5F2EB] rounded-3xl p-6 sm:p-10 border border-amber-900/30 relative overflow-hidden shadow-xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-xs font-bold border border-amber-400/30">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('odBadge')}</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-serif font-bold text-white tracking-tight leading-tight">
              {t('odTitle')}
            </h1>
            <p className="text-sm sm:text-base text-[#D6D1C7] leading-relaxed">
              {t('odSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setActiveTab('request')}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === 'request' ? 'bg-amber-400 text-[#2C2A26]' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {t('odRequestBtn')}
            </button>
            <button
              onClick={() => setActiveTab('my-orders')}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === 'my-orders' ? 'bg-amber-400 text-[#2C2A26]' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <span>{t('odMyRequestsBtn')} ({savedRequests.length})</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8 pt-6 border-t border-white/10 text-xs text-[#D6D1C7]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{t('odFeat1')}</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{t('odFeat2')}</span>
          </div>
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-sky-400 shrink-0" />
            <span>{t('odFeat3')}</span>
          </div>
          <div className="flex items-center gap-2">
            <Headphones className="w-4 h-4 text-purple-400 shrink-0" />
            <span>{t('odFeat4')}</span>
          </div>
        </div>
      </div>

      {activeTab === 'my-orders' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-serif font-bold text-[#2C2A26]">{t('odYourRequestsTitle')}</h3>
            <button onClick={onBackToMarketplace} className="text-xs font-bold text-amber-800 hover:underline cursor-pointer">
              {isRTL ? '→' : '←'} {t('backToMarketplace')}
            </button>
          </div>

          {savedRequests.length === 0 ? (
            <div className="bg-white border border-[#E2DDD3] rounded-3xl p-10 text-center space-y-3">
              <FileText className="w-10 h-10 text-[#8C8275] mx-auto opacity-50" />
              <h4 className="font-bold text-base text-[#2C2A26]">{t('odNoRequestsTitle')}</h4>
              <button
                onClick={() => setActiveTab('request')}
                className="px-5 py-2.5 bg-[#2C2A26] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {t('odCreateRequestBtn')}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savedRequests.map((req) => (
                <div key={req.id} className="bg-white border border-[#E2DDD3] rounded-2xl p-5 space-y-3 shadow-xs">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                        {req.id}
                      </span>
                      <h4 className="font-bold text-sm text-[#2C2A26] mt-1">{req.projectName}</h4>
                      <p className="text-xs text-[#8C8275]">{req.projectType} • {req.targetMarket}</p>
                    </div>
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900">
                      {req.status === 'PENDING_REVIEW' ? t('activeStatus') : req.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#5D5A53] line-clamp-2 bg-[#F9F7F2] p-2.5 rounded-xl">{req.description}</p>
                  <div className="pt-2 border-t border-[#E2DDD3] flex items-center justify-between text-xs text-[#5D5A53]">
                    <span>{t('odBudgetLabel')} <strong className="text-[#2C2A26]">{req.budget}</strong></span>
                    <button
                      onClick={() => setRequestToDelete(req)}
                      className="p-1.5 text-stone-400 hover:text-red-600 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : submittedRequest ? (
        <div className="bg-white border-2 border-emerald-500 rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-xl max-w-2xl mx-auto">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <Check className="w-8 h-8 stroke-[3]" />
          </div>
          <h2 className="text-2xl font-serif font-bold text-[#2C2A26]">{t('odSubmittedTitle')}</h2>
          <p className="text-xs sm:text-sm text-[#5D5A53]">
            {t('odSubmittedDesc1')} <strong>{submittedRequest.projectName}</strong> ({submittedRequest.id}) {t('odSubmittedDesc2')} <strong>{submittedRequest.buyerPhone}</strong>.
          </p>
          <div className="flex justify-center gap-3">
            <button onClick={() => setSubmittedRequest(null)} className="px-6 py-2.5 bg-white border border-[#2C2A26] text-[#2C2A26] font-bold text-xs rounded-xl cursor-pointer">
              {t('odSubmitAnotherBtn')}
            </button>
            <button onClick={() => setActiveTab('my-orders')} className="px-6 py-2.5 bg-[#2C2A26] text-white font-bold text-xs rounded-xl cursor-pointer">
              {t('odViewMyRequestsBtn')}
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white border border-[#E2DDD3] rounded-3xl p-6 sm:p-10 space-y-8 shadow-sm">
          <div className="space-y-3">
            <h3 className="text-lg font-serif font-bold text-[#2C2A26]">{t('odStep1Title')}</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {translatedRequestTypes.map((type) => {
                const Icon = type.icon;
                const isSelected = selectedType === type.id;
                return (
                  <button
                    type="button"
                    key={type.id}
                    onClick={() => setSelectedType(type.id)}
                    className={`p-4 rounded-2xl border ${isRTL ? 'text-right' : 'text-left'} transition-all cursor-pointer ${
                      isSelected ? 'border-[#2C2A26] bg-[#FAF8F5] ring-2 ring-[#2C2A26]' : 'border-[#E2DDD3] bg-white'
                    }`}
                  >
                    <Icon className="w-5 h-5 text-amber-700 mb-2" />
                    <h4 className="font-bold text-xs sm:text-sm text-[#2C2A26]">{type.name}</h4>
                    <p className="text-[11px] text-[#706B62] mt-1">{type.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#E2DDD3]">
            <div>
              <label className="text-xs font-bold text-[#2C2A26] block mb-1.5">{t('odProductNameLabel')} *</label>
              <input
                type="text"
                required
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder={t('odProductNamePlaceholder')}
                className="w-full bg-[#FAF8F5] border border-[#D6D1C7] rounded-xl px-3.5 py-2.5 text-xs text-[#2C2A26]"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[#2C2A26] block mb-1.5">{t('fimCategoryLabel')}</label>
              <select
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                className="w-full bg-[#FAF8F5] border border-[#D6D1C7] rounded-xl px-3.5 py-2.5 text-xs text-[#2C2A26]"
              >
                {CATEGORIES_LIST.filter((c) => c.id !== 'All').map((c) => (
                  <option key={c.id} value={c.name}>{translateCategory(c.id)}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-[#2C2A26] block mb-1.5">{t('buyCityLabel')}</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full bg-[#FAF8F5] border border-[#D6D1C7] rounded-xl px-3.5 py-2.5 text-xs text-[#2C2A26]"
              >
                {MOROCCAN_CITIES.map((c) => (
                  <option key={c} value={c}>{c === 'All Cities' ? t('allCities') : c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-[#2C2A26] block mb-1.5">{t('odPreferredCondition')}</label>
              <select
                value={preferredCondition}
                onChange={(e) => setPreferredCondition(e.target.value as any)}
                className="w-full bg-[#FAF8F5] border border-[#D6D1C7] rounded-xl px-3.5 py-2.5 text-xs text-[#2C2A26]"
              >
                <option value="Any (New or Used)">{t('odCondAny')}</option>
                <option value="New Only">{t('odCondNew')}</option>
                <option value="Used / Like New">{t('odCondUsed')}</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-[#2C2A26] block mb-1.5">{t('odTargetBudget')}</label>
              <select
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="w-full bg-[#FAF8F5] border border-[#D6D1C7] rounded-xl px-3.5 py-2.5 text-xs text-[#2C2A26]"
              >
                {BUDGET_RANGES.map((b) => (
                  <option key={b.id} value={b.label}>{b.label} ({b.sub})</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-[#2C2A26] block mb-1.5">{t('odDetailsLabel')} *</label>
            <textarea
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('odDetailsPlaceholder')}
              className="w-full bg-[#FAF8F5] border border-[#D6D1C7] rounded-xl p-3.5 text-xs text-[#2C2A26]"
            />
          </div>

          <div className="p-4 bg-[#FAF8F5] border border-[#E2DDD3] rounded-2xl space-y-2">
            <label className="text-xs font-bold text-[#2C2A26] flex items-center gap-1.5">
              <Paperclip className="w-3.5 h-3.5 text-amber-700" />
              <span>{t('odAttachPhoto')}</span>
            </label>
            <label className="inline-flex px-4 py-2 bg-white border border-[#D6D1C7] rounded-xl text-xs font-bold items-center gap-2 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-amber-700" />
              <span>{t('odUploadImage')}</span>
              <input type="file" multiple accept="image/*,.pdf" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-[#E2DDD3]">
            <div>
              <label className="text-xs font-bold text-[#2C2A26] block mb-1">{t('fullNameField')} *</label>
              <input type="text" required value={buyerName} onChange={(e) => setBuyerName(e.target.value)} placeholder={t('fullNameField')} className="w-full bg-[#FAF8F5] border border-[#D6D1C7] rounded-xl px-3.5 py-2.5 text-xs" />
            </div>
            <div>
              <label className="text-xs font-bold text-[#2C2A26] block mb-1">{t('emailAddressLabel')} *</label>
              <input type="email" required value={buyerEmail} onChange={(e) => setBuyerEmail(e.target.value)} placeholder="you@example.com" className="w-full bg-[#FAF8F5] border border-[#D6D1C7] rounded-xl px-3.5 py-2.5 text-xs" />
            </div>
            <div>
              <label className="text-xs font-bold text-[#2C2A26] block mb-1">{t('buyPhoneWhatsappLabel')} *</label>
              <input type="tel" required value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} placeholder="+212 600-000000" className="w-full bg-[#FAF8F5] border border-amber-300 rounded-xl px-3.5 py-2.5 text-xs" />
            </div>
          </div>

          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold">
              {formError}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-8 py-3.5 bg-[#2C2A26] text-white hover:bg-black rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4 text-amber-300" />
              <span>{isSubmitting ? t('odSubmittingBtn') : t('odSubmitRequestBtn')}</span>
            </button>
          </div>
        </form>
      )}

      {requestToDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4">
            <h3 className="font-serif font-bold text-lg text-[#2C2A26]">{t('odDeleteRequestTitle')}</h3>
            <p className="text-xs text-[#5D5A53]">"{requestToDelete.projectName}"</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setRequestToDelete(null)} className="px-4 py-2 bg-[#F5F2EB] rounded-xl text-xs font-bold">{t('cancelBtn')}</button>
              <button
                onClick={() => {
                  setSavedRequests(deleteCustomRequest(requestToDelete.id));
                  setRequestToDelete(null);
                }}
                className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold"
              >
                {t('odDeleteBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OnDemandCustomPage;

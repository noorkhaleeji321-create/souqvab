import React, { useEffect, useState } from 'react';
import {
  Package,
  DollarSign,
  Truck,
  MapPin,
  Tag,
  ShieldCheck,
  AlertCircle,
  Check
} from 'lucide-react';
import {
  SellerProject,
  CategoryType,
  ProductCondition,
  DeliveryMethod
} from '../../types';
import { CATEGORIES_LIST, MOROCCAN_CITIES, DELIVERY_OPTIONS } from '../../data/mockListings';
import { fetchLivoProducts, LivoProductOption } from '../../services/deliveryStore';
import MediaUploader from './MediaUploader';

interface ProjectStepProps {
  currentStep: number;
  formData: Partial<SellerProject>;
  onChangeField: (field: keyof SellerProject, value: any) => void;
  errors: Record<string, string>;
  onGoToPreview: () => void;
}

export const ProjectStep: React.FC<ProjectStepProps> = ({
  currentStep,
  formData,
  onChangeField,
  errors
}) => {
  const [livoProducts, setLivoProducts] = useState<LivoProductOption[]>([]);
  const [livoConfigured, setLivoConfigured] = useState(false);

  useEffect(() => {
    if (currentStep === 3) {
      fetchLivoProducts()
        .then((res) => {
          setLivoConfigured(res.configured);
          setLivoProducts(res.products);
        })
        .catch(() => {});
    }
  }, [currentStep]);
  const categories = CATEGORIES_LIST.filter((c) => c.id !== 'All') as {
    id: Exclude<CategoryType, 'All'>;
    name: string;
  }[];

  const conditions: { value: ProductCondition; label: string; desc: string }[] = [
    { value: 'New', label: 'Brand New (جديد)', desc: 'Unused, sealed or with original tags' },
    { value: 'Like New', label: 'Like New (شبه جديد)', desc: 'Opened or gently used, 0 defects' },
    { value: 'Used', label: 'Used (مستعمل)', desc: 'Pre-owned in good working order' }
  ];

  const selectedDeliveryMethods: DeliveryMethod[] =
    formData.deliveryMethods && formData.deliveryMethods.length > 0
      ? formData.deliveryMethods
      : ['COD', 'National Shipping'];

  const toggleDeliveryMethod = (method: DeliveryMethod) => {
    const exists = selectedDeliveryMethods.includes(method);
    const next = exists
      ? selectedDeliveryMethods.filter((m) => m !== method)
      : [...selectedDeliveryMethods, method];
    onChangeField('deliveryMethods', next.length > 0 ? next : ['COD']);
  };

  const specs = formData.specs || {};
  const updateSpec = (key: 'model' | 'color' | 'size' | 'warranty', val: string) => {
    onChangeField('specs', { ...specs, [key]: val });
  };

  return (
    <div className="space-y-6">
      {/* STEP 1: PHOTOS & BASIC PRODUCT INFO */}
      {currentStep === 1 && (
        <div className="space-y-6 animate-fade-in-up">
          <div className="border-b border-[#E2DDD3] pb-4">
            <h3 className="font-serif font-bold text-xl text-[#2C2A26] flex items-center gap-2">
              <Package className="w-5 h-5 text-amber-700" />
              <span>Step 1: Photos & Product Details</span>
            </h3>
            <p className="text-xs text-[#5D5A53] mt-1">
              Upload clear photos of your item, select its category & condition (New or Used), and specify your Moroccan city.
            </p>
          </div>

          {/* Product Photos */}
          <MediaUploader
            coverImage={formData.imageUrl || ''}
            gallery={formData.gallery || []}
            videoUrl={formData.videoUrl || ''}
            errors={errors}
            onChangeCoverImage={(url) => onChangeField('imageUrl', url)}
            onChangeGallery={(gallery) => onChangeField('gallery', gallery)}
            onChangeVideoUrl={(url) => onChangeField('videoUrl', url)}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {/* Title */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-bold text-[#2C2A26]">Product Title *</label>
              <input
                type="text"
                value={formData.title || ''}
                onChange={(e) => onChangeField('title', e.target.value)}
                placeholder="e.g. iPhone 15 Pro Max 256GB Natural Titanium - Like New"
                className={`w-full px-4 py-2.5 bg-[#FDFCF9] border rounded-xl text-xs font-medium focus:outline-none ${
                  errors.title ? 'border-red-500 bg-red-50/50' : 'border-[#E2DDD3] focus:border-[#2C2A26]'
                }`}
              />
              {errors.title && (
                <p className="text-[11px] text-red-600 font-semibold flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {errors.title}
                </p>
              )}
            </div>

            {/* Category */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26]">Category *</label>
              <select
                value={formData.category || 'Electronics'}
                onChange={(e) => onChangeField('category', e.target.value)}
                className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-semibold focus:outline-none focus:border-[#2C2A26]"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {/* City */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26] flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-amber-700" />
                <span>City / المدينة *</span>
              </label>
              <select
                value={formData.city || 'Casablanca'}
                onChange={(e) => onChangeField('city', e.target.value)}
                className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-semibold focus:outline-none focus:border-[#2C2A26]"
              >
                {MOROCCAN_CITIES.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>

            {/* Condition */}
            <div className="space-y-2 md:col-span-2">
              <label className="text-xs font-bold text-[#2C2A26]">Product Condition *</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {conditions.map((c) => {
                  const active = (formData.condition || 'New') === c.value;
                  return (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => onChangeField('condition', c.value)}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#2C2A26] text-[#F5F2EB] border-[#2C2A26] shadow-sm'
                          : 'bg-[#FDFCF9] text-[#2C2A26] border-[#E2DDD3] hover:border-[#2C2A26]'
                      }`}
                    >
                      <div className="text-xs font-bold">{c.label}</div>
                      <div className={`text-[10px] mt-0.5 ${active ? 'text-amber-300' : 'text-[#8C8275]'}`}>{c.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Neighborhood (optional) */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-bold text-[#2C2A26]">Neighborhood / Area (Optional)</label>
              <input
                type="text"
                value={formData.neighborhood || ''}
                onChange={(e) => onChangeField('neighborhood', e.target.value)}
                placeholder="e.g. Maarif, Agdal, Gueliz, Hassan..."
                className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-medium focus:outline-none focus:border-[#2C2A26]"
              />
            </div>

            {/* Description */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-bold text-[#2C2A26]">Product Description *</label>
              <textarea
                rows={4}
                value={formData.description || ''}
                onChange={(e) => {
                  onChangeField('description', e.target.value);
                  if (!formData.longDescription) onChangeField('longDescription', e.target.value);
                }}
                placeholder="Describe your item's condition, accessories included, usage history, dimensions, or defects if any..."
                className={`w-full px-4 py-2.5 bg-[#FDFCF9] border rounded-xl text-xs focus:outline-none ${
                  errors.description ? 'border-red-500 bg-red-50/50' : 'border-[#E2DDD3] focus:border-[#2C2A26]'
                }`}
              />
              {errors.description && (
                <p className="text-[11px] text-red-600 font-semibold flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {errors.description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: PRICE, STOCK & SPECIFICATIONS */}
      {currentStep === 2 && (
        <div className="space-y-6 animate-fade-in-up">
          <div className="border-b border-[#E2DDD3] pb-4">
            <h3 className="font-serif font-bold text-xl text-[#2C2A26] flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-amber-700" />
              <span>Step 2: Price, Stock & Specifications</span>
            </h3>
            <p className="text-xs text-[#5D5A53] mt-1">
              Set your selling price in Moroccan Dirhams (DH), available stock quantity, and product specifications.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26]">Selling Price (DH) *</label>
              <input
                type="number"
                min={1}
                value={formData.askingPrice ?? ''}
                onChange={(e) => onChangeField('askingPrice', Number(e.target.value))}
                placeholder="e.g. 1200"
                className={`w-full px-4 py-2.5 bg-[#FDFCF9] border rounded-xl text-sm font-bold text-[#2C2A26] focus:outline-none ${
                  errors.askingPrice ? 'border-red-500 bg-red-50/50' : 'border-[#E2DDD3] focus:border-[#2C2A26]'
                }`}
              />
              {errors.askingPrice && (
                <p className="text-[11px] text-red-600 font-semibold">{errors.askingPrice}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26]">Original / Compare Price (DH, Optional)</label>
              <input
                type="number"
                min={0}
                value={formData.originalPrice ?? ''}
                onChange={(e) => onChangeField('originalPrice', e.target.value ? Number(e.target.value) : undefined)}
                placeholder="e.g. 1600 (shows discount badge)"
                className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-medium focus:outline-none focus:border-[#2C2A26]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26]">Available Stock Quantity *</label>
              <input
                type="number"
                min={1}
                value={formData.stockQuantity ?? 1}
                onChange={(e) => onChangeField('stockQuantity', Math.max(1, Number(e.target.value)))}
                className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-sm font-bold text-emerald-800 focus:outline-none focus:border-[#2C2A26]"
              />
            </div>
          </div>

          {/* Negotiable Toggle */}
          <label className="flex items-center gap-3 p-4 bg-[#FAF8F5] border border-[#E2DDD3] rounded-2xl cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(formData.isNegotiable)}
              onChange={(e) => onChangeField('isNegotiable', e.target.checked)}
              className="w-4 h-4 accent-[#2C2A26]"
            />
            <div>
              <span className="text-xs font-bold text-[#2C2A26] block">Price is Negotiable (قابل للتفاوض)</span>
              <span className="text-[11px] text-[#8C8275]">Allow buyers to send price offers directly on your listing.</span>
            </div>
          </label>

          {/* Specifications */}
          <div className="p-5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl space-y-4">
            <h4 className="text-xs font-bold text-[#2C2A26] uppercase tracking-wider flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-amber-700" />
              <span>Product Specifications (Optional)</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-bold text-[#5D5A53] block mb-1">Brand</label>
                <input
                  type="text"
                  value={formData.brand || ''}
                  onChange={(e) => onChangeField('brand', e.target.value)}
                  placeholder="e.g. Apple, Samsung, Zara, Bosch"
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#5D5A53] block mb-1">Model</label>
                <input
                  type="text"
                  value={specs.model || ''}
                  onChange={(e) => updateSpec('model', e.target.value)}
                  placeholder="e.g. Pro Max / 2024"
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#5D5A53] block mb-1">Color</label>
                <input
                  type="text"
                  value={specs.color || ''}
                  onChange={(e) => updateSpec('color', e.target.value)}
                  placeholder="e.g. Titanium Black"
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#5D5A53] block mb-1">Size / Capacity</label>
                <input
                  type="text"
                  value={specs.size || ''}
                  onChange={(e) => updateSpec('size', e.target.value)}
                  placeholder="e.g. 256GB / XL / 120x60cm"
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-xl text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[11px] font-bold text-[#5D5A53] block mb-1">Warranty / Guarantee</label>
                <input
                  type="text"
                  value={specs.warranty || ''}
                  onChange={(e) => updateSpec('warranty', e.target.value)}
                  placeholder="e.g. 6 Months Store Warranty / Original Receipt Included"
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-xl text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: DELIVERY, WHATSAPP & CONFIRMATION */}
      {currentStep === 3 && (
        <div className="space-y-6 animate-fade-in-up">
          <div className="border-b border-[#E2DDD3] pb-4">
            <h3 className="font-serif font-bold text-xl text-[#2C2A26] flex items-center gap-2">
              <Truck className="w-5 h-5 text-amber-700" />
              <span>Step 3: Delivery Options & Publish</span>
            </h3>
            <p className="text-xs text-[#5D5A53] mt-1">
              Choose how you deliver orders, set shipping cost, and confirm product authenticity.
            </p>
          </div>

          {/* Delivery Methods */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-[#2C2A26]">Accepted Delivery Methods *</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DELIVERY_OPTIONS.map((opt) => {
                const checked = selectedDeliveryMethods.includes(opt.value as DeliveryMethod);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleDeliveryMethod(opt.value as DeliveryMethod)}
                    className={`p-3.5 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                      checked
                        ? 'bg-[#2C2A26] text-[#F5F2EB] border-[#2C2A26]'
                        : 'bg-[#FDFCF9] text-[#2C2A26] border-[#E2DDD3]'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                        checked ? 'bg-amber-400 text-[#2C2A26]' : 'border border-[#8C8275]'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                    <div>
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className={`text-[10px] ${checked ? 'text-amber-300' : 'text-[#8C8275]'}`}>{opt.value}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Shipping Fee & Speed */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26]">Shipping Fee (DH) — 0 for Free Delivery</label>
              <input
                type="number"
                min={0}
                value={formData.shippingFee ?? 35}
                onChange={(e) => onChangeField('shippingFee', Math.max(0, Number(e.target.value)))}
                className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-bold focus:outline-none focus:border-[#2C2A26]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26]">Estimated Delivery Time</label>
              <input
                type="text"
                value={formData.estimatedDelivery || '24h - 72h'}
                onChange={(e) => onChangeField('estimatedDelivery', e.target.value)}
                placeholder="e.g. Same day in Casablanca / 24h-48h National"
                className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-medium focus:outline-none focus:border-[#2C2A26]"
              />
            </div>
          </div>

          {livoConfigured && (
            <div className="p-4 bg-[#FDFCF9] border border-emerald-200 rounded-2xl space-y-2">
              <label className="text-xs font-bold text-[#2C2A26] flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-emerald-700" />
                <span>Livo Express Stock Product Link (Optional — Automated Courier Dispatch)</span>
              </label>
              {livoProducts.length > 0 ? (
                <select
                  value={formData.livoProductId || ''}
                  onChange={(e) => onChangeField('livoProductId', e.target.value || undefined)}
                  className="w-full px-4 py-2.5 bg-white border border-[#E2DDD3] rounded-xl text-xs font-semibold focus:outline-none focus:border-[#2C2A26]"
                >
                  <option value="">-- Select a Livo Stock Product (optional) --</option>
                  {livoProducts.map((lp) => (
                    <option key={lp._id} value={lp._id}>
                      {lp.name} ({lp._id}){typeof lp.stock === 'number' ? ` • Stock: ${lp.stock}` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={formData.livoProductId || ''}
                  onChange={(e) => onChangeField('livoProductId', e.target.value.trim() || undefined)}
                  placeholder="Optional Livo product ID (e.g. prhwtlc94649)"
                  className="w-full px-4 py-2.5 bg-white border border-[#E2DDD3] rounded-xl text-xs font-mono focus:outline-none focus:border-[#2C2A26]"
                />
              )}
            </div>
          )}

          {/* Authenticity & Terms Declaration */}
          <label
            className={`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer transition-all ${
              formData.ownershipDeclaration?.declared
                ? 'bg-emerald-50 border-emerald-300'
                : 'bg-[#FAF8F5] border-[#E2DDD3]'
            }`}
          >
            <input
              type="checkbox"
              checked={Boolean(formData.ownershipDeclaration?.declared)}
              onChange={(e) =>
                onChangeField('ownershipDeclaration', {
                  declared: e.target.checked,
                  declaredBy: formData.seller?.name || 'Seller',
                  declaredAt: new Date().toISOString(),
                  ownershipTermsAccepted: e.target.checked,
                  declarationText: 'Seller confirms product authenticity, accurate condition, and compliance with SOUQVAB rules.'
                })
              }
              className="w-4 h-4 mt-0.5 accent-emerald-700"
            />
            <div className="space-y-1">
              <div className="text-xs font-bold text-[#2C2A26] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>I confirm this item is genuine, accurately described, and permitted on SOUQVAB *</span>
              </div>
              <p className="text-[11px] text-[#5D5A53]">
                Your listing will be reviewed briefly and published across SOUQVAB Search, Categories, and City feeds.
              </p>
              {errors.ownership && <p className="text-[11px] text-red-600 font-bold">{errors.ownership}</p>}
            </div>
          </label>
        </div>
      )}
    </div>
  );
};

export default ProjectStep;

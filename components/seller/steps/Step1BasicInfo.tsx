import React from 'react';
import {
  Building2,
  AlertCircle,
  Sparkles,
  Phone,
  MessageCircle
} from 'lucide-react';
import { SellerProject, CategoryType } from '../../../types';

interface Step1BasicInfoProps {
  formData: Partial<SellerProject>;
  onChangeField: (field: keyof SellerProject, value: any) => void;
  errors: Record<string, string>;
  CATEGORIES?: Exclude<CategoryType, 'All'>[];
}

export const Step1BasicInfo: React.FC<Step1BasicInfoProps> = ({
  formData,
  onChangeField,
  errors,
  CATEGORIES = ['Shopify', 'WooCommerce', 'Dropshipping', 'Print on Demand', 'Private Label (D2C)', 'Digital Products', 'Other']
}) => {
  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="border-b border-[#E2DDD3] pb-4">
        <h3 className="font-serif font-bold text-xl text-[#2C2A26] flex items-center gap-2">
          <Building2 className="w-5 h-5 text-amber-700" />
          <span>Step 1: Basic Project Information</span>
        </h3>
        <p className="text-xs text-[#5D5A53] mt-1">
          Enter your project's technical title, value proposition, and a description to attract investors and buyers.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Title */}
        <div className="space-y-1.5 md:col-span-2">
          <label className="text-xs font-bold text-[#2C2A26] flex items-center gap-1">
            <span>Project Title / Brand *</span>
          </label>
          <input
            type="text"
            value={formData.title || ''}
            onChange={(e) => onChangeField('title', e.target.value)}
            placeholder="Example: GlowAura — Turnkey D2C Skincare & Beauty Store"
            className={`w-full px-4 py-2.5 bg-[#FDFCF9] border rounded-xl text-xs font-medium focus:outline-none ${
              errors.title ? 'border-red-500 bg-red-50/50' : 'border-[#E2DDD3] focus:border-[#2C2A26]'
            }`}
          />
          {errors.title ? (
            <p className="text-[11px] text-red-600 font-semibold flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errors.title}</span>
            </p>
          ) : (
            <p className="text-[11px] text-[#8C8275]">
              Use the official store brand name or primary domain.
            </p>
          )}
        </div>

        {/* Tagline */}
        <div className="space-y-1.5 md:col-span-2">
          <label className="text-xs font-bold text-[#2C2A26]">
            Short Tagline / Hook *
          </label>
          <input
            type="text"
            value={formData.tagline || ''}
            onChange={(e) => onChangeField('tagline', e.target.value)}
            placeholder="Example: Profitable Shopify pet supplies brand generating $12,000/mo net profit with 35% margin."
            className={`w-full px-4 py-2.5 bg-[#FDFCF9] border rounded-xl text-xs font-medium focus:outline-none ${
              errors.tagline ? 'border-red-500 bg-red-50/50' : 'border-[#E2DDD3] focus:border-[#2C2A26]'
            }`}
          />
          {errors.tagline ? (
            <p className="text-[11px] text-red-600 font-semibold flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errors.tagline}</span>
            </p>
          ) : (
            <p className="text-[11px] text-[#8C8275]">
              Summarize the primary niche, financial performance, and value proposition in one sentence.
            </p>
          )}
        </div>

        {/* Category */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#2C2A26]">
            Market Category *
          </label>
          <select
            value={formData.category || 'Shopify'}
            onChange={(e) => onChangeField('category', e.target.value)}
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-semibold focus:outline-none focus:border-[#2C2A26]"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {/* Platform / Tech Framework */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#2C2A26]">
            E-commerce Platform *
          </label>
          <input
            type="text"
            value={formData.platform || ''}
            onChange={(e) => onChangeField('platform', e.target.value)}
            placeholder="Example: Shopify Plus, WooCommerce, Custom Next.js Commerce"
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-medium focus:outline-none focus:border-[#2C2A26]"
          />
        </div>


        {/* AIWebCrafter Product Stage & Asset Type System */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#2C2A26] flex items-center gap-1">
            <span>Business Stage *</span>
          </label>
          <select
            value={formData.business_stage || 'LIVE_REVENUE'}
            onChange={(e) => onChangeField('business_stage', e.target.value)}
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-bold focus:outline-none focus:border-[#2C2A26]"
          >
            <option value="PRE_LAUNCH">🚀 Pre-Launch — Built store ready to launch</option>
            <option value="BETA">🧪 Early Stage — Initial sales and customer validation</option>
            <option value="LIVE_NO_REVENUE">🌐 Live (No Revenue) — Fully built store without active ads</option>
            <option value="LIVE_REVENUE">💰 Live (Revenue) — Active store generating recurring revenue</option>
            <option value="ESTABLISHED">🏢 Established Brand — Consistent track record with organic & paid sales</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#2C2A26] flex items-center gap-1">
            <span>Store Asset Type *</span>
          </label>
          <select
            value={formData.asset_type || 'Shopify'}
            onChange={(e) => onChangeField('asset_type', e.target.value)}
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-bold focus:outline-none focus:border-[#2C2A26]"
          >
            <option value="Shopify">Shopify Store (D2C / Dropshipping)</option>
            <option value="WooCommerce">WooCommerce & WordPress Store</option>
            <option value="E-commerce Store">Direct-to-Consumer (D2C) Brand</option>
            <option value="Marketplace">Amazon FBA / Marketplace Store</option>
            <option value="Digital Tool">Digital Products & Downloads Store</option>
            <option value="Domain">Premium Store Domain & Brand Asset</option>
            <option value="Other">Wholesale & B2B E-commerce Portal</option>
          </select>
        </div>

        {/* CONDITIONAL FIELDS RENDERING ACCORDING TO SELECTED STAGE */}
        <div className="md:col-span-2 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#E2DDD3] pb-2">
            <Sparkles className="w-4 h-4 text-amber-700 shrink-0" />
            <h4 className="text-xs font-bold text-[#2C2A26]">
              Selected Stage Details: {
                formData.business_stage === 'PRE_LAUNCH' ? '🚀 Pre-Launch' :
                formData.business_stage === 'BETA' ? '🧪 Beta' :
                formData.business_stage === 'LIVE_NO_REVENUE' ? '🌐 Live (No Revenue)' :
                formData.business_stage === 'LIVE_REVENUE' ? '💰 Live (Revenue Generating)' :
                '🏢 Established Business'
              }
            </h4>
          </div>

          {formData.business_stage === 'PRE_LAUNCH' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Expected Launch Date</label>
                <input
                  type="date"
                  value={formData.expectedLaunchDate || ''}
                  onChange={(e) => onChangeField('expectedLaunchDate', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Development Progress %</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="85"
                  value={formData.developmentProgress ?? ''}
                  onChange={(e) => onChangeField('developmentProgress', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-bold text-[#5D5A53]">Key Features Built</label>
                <input
                  type="text"
                  placeholder="Authentication, Stripe Checkout, AI Generator..."
                  value={formData.keyFeatures || ''}
                  onChange={(e) => onChangeField('keyFeatures', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
            </div>
          )}

          {formData.business_stage === 'BETA' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Active Beta Users</label>
                <input
                  type="number"
                  placeholder="120"
                  value={formData.activeBetaUsers ?? ''}
                  onChange={(e) => onChangeField('activeBetaUsers', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Waitlist Size</label>
                <input
                  type="number"
                  placeholder="850"
                  value={formData.waitlistUsers ?? ''}
                  onChange={(e) => onChangeField('waitlistUsers', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-bold text-[#5D5A53]">User Feedback / Testimonials</label>
                <input
                  type="text"
                  placeholder="Positive response on UX, 40% daily return rate..."
                  value={formData.feedback || ''}
                  onChange={(e) => onChangeField('feedback', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
            </div>
          )}

          {formData.business_stage === 'LIVE_NO_REVENUE' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Total Registered Users</label>
                <input
                  type="number"
                  placeholder="2400"
                  value={formData.totalUsers ?? ''}
                  onChange={(e) => onChangeField('totalUsers', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Monthly Active Users (MAU)</label>
                <input
                  type="number"
                  placeholder="850"
                  value={formData.monthlyActiveUsers ?? ''}
                  onChange={(e) => onChangeField('monthlyActiveUsers', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Monthly Operating Cost ($)</label>
                <input
                  type="number"
                  placeholder="50"
                  value={formData.monthlyExpenses ?? ''}
                  onChange={(e) => onChangeField('monthlyExpenses', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Monetization Strategy</label>
                <input
                  type="text"
                  placeholder="Freemium tier ready to activate, Ads, Subscriptions"
                  value={formData.monetizationPlan || ''}
                  onChange={(e) => onChangeField('monetizationPlan', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
            </div>
          )}

          {(formData.business_stage === 'LIVE_REVENUE' || !formData.business_stage) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Monthly Recurring Revenue (MRR) *</label>
                <input
                  type="number"
                  placeholder="3000"
                  value={formData.monthlyRevenue ?? ''}
                  onChange={(e) => onChangeField('monthlyRevenue', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs font-bold text-emerald-700"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Monthly Net Profit ($) *</label>
                <input
                  type="number"
                  placeholder="2400"
                  value={formData.monthlyProfit ?? ''}
                  onChange={(e) => onChangeField('monthlyProfit', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs font-bold text-amber-700"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Monthly Expenses ($)</label>
                <input
                  type="number"
                  placeholder="600"
                  value={formData.monthlyExpenses ?? ''}
                  onChange={(e) => onChangeField('monthlyExpenses', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Paying Customers / Subscribers</label>
                <input
                  type="number"
                  placeholder="95"
                  value={formData.payingCustomers ?? ''}
                  onChange={(e) => onChangeField('payingCustomers', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Monthly Traffic (Visitors)</label>
                <input
                  type="number"
                  placeholder="12000"
                  value={formData.monthlyVisitors ?? ''}
                  onChange={(e) => onChangeField('monthlyVisitors', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Annual Run Rate (ARR $)</label>
                <input
                  type="number"
                  placeholder="36000"
                  value={formData.arr ?? (formData.monthlyRevenue ? formData.monthlyRevenue * 12 : '')}
                  onChange={(e) => onChangeField('arr', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs font-mono"
                />
              </div>
            </div>
          )}

          {formData.business_stage === 'ESTABLISHED' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Years in Operation</label>
                <input
                  type="number"
                  placeholder="3"
                  value={formData.yearsInOperation ?? ''}
                  onChange={(e) => onChangeField('yearsInOperation', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">TTM Revenue ($)</label>
                <input
                  type="number"
                  placeholder="120000"
                  value={formData.financialOverview?.ttmRevenue ?? ''}
                  onChange={(e) => 
                    onChangeField('financialOverview', {
                      ...(formData.financialOverview || {
                        ttmRevenue: 0,
                        ttmProfit: 0,
                        expensesBreakdown: [],
                        highlights: []
                      }),
                      ttmRevenue: Number(e.target.value)
                    })
                  }
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Annual Growth %</label>
                <input
                  type="text"
                  placeholder="20% YoY"
                  value={formData.growth || ''}
                  onChange={(e) => onChangeField('growth', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#5D5A53]">Churn Rate %</label>
                <input
                  type="text"
                  placeholder="1.8% monthly"
                  value={formData.churn || ''}
                  onChange={(e) => onChangeField('churn', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-bold text-[#5D5A53]">Acquisition Channels (comma separated)</label>
                <input
                  type="text"
                  placeholder="SEO, Google Ads, LinkedIn organic"
                  value={(formData.acquisitionChannels || []).join(', ')}
                  onChange={(e) => onChangeField('acquisitionChannels', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-bold text-[#5D5A53]">Reason for Sale</label>
                <input
                  type="text"
                  placeholder="e.g. Seeking liquidity for a new venture"
                  value={formData.reasonForSale || ''}
                  onChange={(e) => onChangeField('reasonForSale', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#E2DDD3] rounded-lg text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Short Description */}
        <div className="space-y-1.5 md:col-span-2">
          <label className="text-xs font-bold text-[#2C2A26]">
            Short Description *
          </label>
          <textarea
            rows={3}
            value={formData.description || ''}
            onChange={(e) => onChangeField('description', e.target.value)}
            placeholder="Provide a brief technical description of the project..."
            className={`w-full px-4 py-2.5 bg-[#FDFCF9] border rounded-xl text-xs focus:outline-none ${
              errors.description ? 'border-red-500 bg-red-50/50' : 'border-[#E2DDD3] focus:border-[#2C2A26]'
            }`}
          />
          {errors.description && (
            <p className="text-[11px] text-red-600 font-semibold flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errors.description}</span>
            </p>
          )}
        </div>

        {/* Full Detailed Description */}
        <div className="space-y-1.5 md:col-span-2">
          <label className="text-xs font-bold text-[#2C2A26]">
            Detailed Business & Product Story
          </label>
          <textarea
            rows={6}
            value={formData.longDescription || ''}
            onChange={(e) => onChangeField('longDescription', e.target.value)}
            placeholder="Explain in detail the project background, code architecture, acquisition channels, and daily operations..."
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs focus:outline-none focus:border-[#2C2A26]"
          />
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { Cpu, TrendingUp } from 'lucide-react';
import { SellerProject } from '../../../types';
import { getCurrencySymbol } from '../../../utils/currency';

interface Step4TechFinancialsProps {
  formData: Partial<SellerProject>;
  onChangeField: (field: keyof SellerProject, value: any) => void;
  errors: Record<string, string>;
}

export const Step4TechFinancials: React.FC<Step4TechFinancialsProps> = ({
  formData,
  onChangeField
}) => {
  const currentCurrency = formData.currency || 'USD';
  const currSymbol = getCurrencySymbol(currentCurrency);
  // Helper for array fields in tech stack
  const handleTechStackChange = (category: 'frontend' | 'backend' | 'database' | 'aiModels' | 'hosting' | 'payments', rawStr: string) => {
    const list = rawStr.split(',').map((s) => s.trim()).filter(Boolean);
    onChangeField('techStack', {
      ...(formData.techStack || {}),
      [category]: list
    });
  };

  // Helper for included assets list
  const handleAssetsChange = (rawStr: string) => {
    const list = rawStr.split('\n').map((s) => s.trim()).filter(Boolean);
    onChangeField('businessOverview', {
      ...(formData.businessOverview || {
        model: 'Shopify Store',
        monetization: ['Recurring Subscriptions'],
        targetAudience: '',
        growthOpportunities: [],
        includedAssets: [],
        workloadHoursPerWeek: 5
      }),
      includedAssets: list
    });
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="border-b border-[#E2DDD3] pb-4">
        <h3 className="font-serif font-bold text-xl text-[#2C2A26] flex items-center gap-2">
          <Cpu className="w-5 h-5 text-amber-700" />
          <span>Step 4: Tech Stack, Assets & Financials</span>
        </h3>
        <p className="text-xs text-[#5D5A53] mt-1">
          Define the technologies used in building your project, as well as detailing monthly revenue, profit, and expenses.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Tech Stack inputs */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#2C2A26]">
            Frontend Tech (comma separated)
          </label>
          <input
            type="text"
            value={(formData.techStack?.frontend || []).join(', ')}
            onChange={(e) => handleTechStackChange('frontend', e.target.value)}
            placeholder="React 18, Next.js 14, Tailwind CSS"
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#2C2A26]">
            Backend Tech (comma separated)
          </label>
          <input
            type="text"
            value={(formData.techStack?.backend || []).join(', ')}
            onChange={(e) => handleTechStackChange('backend', e.target.value)}
            placeholder="Node.js, Express, Python FastAPI"
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#2C2A26]">
            Database & Storage
          </label>
          <input
            type="text"
            value={(formData.techStack?.database || []).join(', ')}
            onChange={(e) => handleTechStackChange('database', e.target.value)}
            placeholder="PostgreSQL, Redis, Supabase DB"
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#2C2A26]">
            AI Models & APIs
          </label>
          <input
            type="text"
            value={(formData.techStack?.aiModels || []).join(', ')}
            onChange={(e) => handleTechStackChange('aiModels', e.target.value)}
            placeholder="Gemini 1.5 Flash, OpenAI GPT-4"
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs focus:outline-none"
          />
        </div>

        {/* Included Assets */}
        <div className="space-y-1.5 md:col-span-2">
          <label className="text-xs font-bold text-[#2C2A26]">
            Assets included in the sale (one asset per line)
          </label>
          <textarea
            rows={3}
            value={(formData.businessOverview?.includedAssets || []).join('\n')}
            onChange={(e) => handleAssetsChange(e.target.value)}
            placeholder="Store Domain Name & Shopify/WooCommerce Admin Access&#10;Active Supplier WhatsApp & Agent Contacts&#10;Klaviyo Customer List (15,000+ Verified Subscribers)&#10;Ad Creatives Pack & TikTok/Meta Video Assets&#10;30-Day Seller Handover Support"
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs focus:outline-none focus:border-[#2C2A26]"
          />
        </div>

        {/* Workload */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#2C2A26]">
            Weekly Workload Hours
          </label>
          <input
            type="number"
            value={formData.businessOverview?.workloadHoursPerWeek ?? 5}
            onChange={(e) =>
              onChangeField('businessOverview', {
                ...(formData.businessOverview || {
                  model: 'Shopify Store',
                  monetization: ['Recurring Subscriptions'],
                  targetAudience: '',
                  growthOpportunities: [],
                  includedAssets: []
                }),
                workloadHoursPerWeek: Number(e.target.value)
              })
            }
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-bold focus:outline-none"
          />
        </div>

        {/* Reason for Selling */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#2C2A26]">
            Reason for Selling
          </label>
          <input
            type="text"
            value={formData.businessOverview?.reasonForSelling || ''}
            onChange={(e) =>
              onChangeField('businessOverview', {
                ...(formData.businessOverview || {
                  model: 'Shopify Store',
                  monetization: ['Recurring Subscriptions'],
                  targetAudience: '',
                  growthOpportunities: [],
                  includedAssets: [],
                  workloadHoursPerWeek: 5
                }),
                reasonForSelling: e.target.value
              })
            }
            placeholder="e.g. Focusing on a new cybersecurity project"
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs focus:outline-none"
          />
        </div>

        {/* Performance Strip Title & Financial Metrics */}
        {formData.business_stage !== 'PRE_LAUNCH' && formData.business_stage !== 'BETA' && formData.business_stage !== 'LIVE_NO_REVENUE' && (
          <>
            <div className="md:col-span-2 pt-4 border-t border-[#E2DDD3]">
              <h4 className="font-serif font-bold text-sm text-[#2C2A26] flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-700" />
                <span>Monthly Financial Metrics</span>
              </h4>
            </div>

            {/* Avg Monthly Revenue */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26]">
                Average Monthly Revenue ({currentCurrency} MRR) *
              </label>
              <div className="relative">
                <input
                  type="number"
                  value={formData.monthlyRevenue ?? ''}
                  onChange={(e) => onChangeField('monthlyRevenue', Number(e.target.value))}
                  placeholder={currentCurrency === 'MAD' ? '32000' : '3200'}
                  className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-bold text-emerald-800 focus:outline-none"
                />
                <span className="absolute right-3.5 top-2.5 text-xs font-bold text-emerald-700 font-mono pointer-events-none">
                  {currSymbol}
                </span>
              </div>
            </div>

            {/* Avg Monthly Net Profit */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26]">
                Average Monthly Net Profit ({currentCurrency}) *
              </label>
              <div className="relative">
                <input
                  type="number"
                  value={formData.monthlyProfit ?? ''}
                  onChange={(e) => onChangeField('monthlyProfit', Number(e.target.value))}
                  placeholder={currentCurrency === 'MAD' ? '26000' : '2600'}
                  className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-bold text-emerald-950 focus:outline-none"
                />
                <span className="absolute right-3.5 top-2.5 text-xs font-bold text-emerald-900 font-mono pointer-events-none">
                  {currSymbol}
                </span>
              </div>
            </div>

            {/* Monthly expenses */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26]">
                Average Monthly Expenses ({currentCurrency})
              </label>
              <div className="relative">
                <input
                  type="number"
                  value={formData.monthlyExpenses ?? ''}
                  onChange={(e) => onChangeField('monthlyExpenses', Number(e.target.value))}
                  placeholder={currentCurrency === 'MAD' ? '6000' : '600'}
                  className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-semibold focus:outline-none"
                />
                <span className="absolute right-3.5 top-2.5 text-xs font-bold text-slate-500 font-mono pointer-events-none">
                  {currSymbol}
                </span>
              </div>
            </div>

            {/* Monthly Traffic */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2A26]">
                Monthly Unique Visitors
              </label>
              <input
                type="number"
                value={formData.monthlyVisitors ?? ''}
                onChange={(e) => onChangeField('monthlyVisitors', Number(e.target.value))}
                placeholder="12000"
                className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-semibold focus:outline-none"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};

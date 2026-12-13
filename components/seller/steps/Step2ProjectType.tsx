import React from 'react';
import { Tag } from 'lucide-react';
import { SellerProject } from '../../../types';

interface Step2ProjectTypeProps {
  formData: Partial<SellerProject>;
  onChangeField: (field: keyof SellerProject, value: any) => void;
  errors: Record<string, string>;
  PROJECT_TYPES?: { value: string; label: string }[];
}

export const Step2ProjectType: React.FC<Step2ProjectTypeProps> = ({
  formData,
  onChangeField,
  PROJECT_TYPES = [
    { value: 'Shopify Store', label: 'Shopify Store' },
    { value: 'WooCommerce Store', label: 'WooCommerce Store' },
    { value: 'Dropshipping', label: 'Dropshipping Business' },
    { value: 'Print on Demand', label: 'Print on Demand' },
    { value: 'Private Label (D2C)', label: 'Private Label Brand (D2C)' },
    { value: 'Digital Products', label: 'Digital Products Store' },
    { value: 'Other E-commerce', label: 'Other E-commerce Asset' }
  ]
}) => {
  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="border-b border-[#E2DDD3] pb-4">
        <h3 className="font-serif font-bold text-xl text-[#2C2A26] flex items-center gap-2">
          <Tag className="w-5 h-5 text-amber-700" />
          <span>Step 2: Project Type & Operational Model</span>
        </h3>
        <p className="text-xs text-[#5D5A53] mt-1">
          Accurately define your technical application type and target audience to enhance project visibility to potential buyers.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Project Type Dropdown */}
        <div className="space-y-1.5 md:col-span-2">
          <label className="text-xs font-bold text-[#2C2A26]">
            Project Type *
          </label>
          <select
            value={formData.projectType || 'Shopify Store'}
            onChange={(e) => onChangeField('projectType', e.target.value)}
            className="w-full px-4 py-3 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-bold focus:outline-none focus:border-[#2C2A26]"
          >
            {PROJECT_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>

        {/* Target Audience */}
        <div className="space-y-1.5 md:col-span-2">
          <label className="text-xs font-bold text-[#2C2A26]">
            Target Audience
          </label>
          <input
            type="text"
            value={formData.businessOverview?.targetAudience || ''}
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
                targetAudience: e.target.value
              })
            }
            placeholder="e.g. Content creators, affiliate marketers, solopreneurs"
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs focus:outline-none"
          />
        </div>

        {/* Monetization Model */}
        <div className="space-y-1.5 md:col-span-2">
          <label className="text-xs font-bold text-[#2C2A26]">
            Monetization Model
          </label>
          <input
            type="text"
            value={(formData.businessOverview?.monetization || []).join(', ')}
            onChange={(e) => 
              onChangeField('businessOverview', {
                ...(formData.businessOverview || {
                  model: 'Shopify Store',
                  monetization: [],
                  targetAudience: '',
                  growthOpportunities: [],
                  includedAssets: [],
                  workloadHoursPerWeek: 5
                }),
                monetization: e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
              })
            }
            placeholder="e.g. Monthly subscriptions (Stripe), AdMob ads, sales commissions"
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
};

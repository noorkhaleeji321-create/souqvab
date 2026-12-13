import React from 'react';
import { DollarSign, Coins } from 'lucide-react';
import { SellerProject } from '../../../types';
import { formatCurrency, getCurrencySymbol, getCurrencyLabel } from '../../../utils/currency';

interface Step5PricingProps {
  formData: Partial<SellerProject>;
  onChangeField: (field: keyof SellerProject, value: any) => void;
  errors: Record<string, string>;
  commissionPct?: number;
}

export const Step5Pricing: React.FC<Step5PricingProps> = ({
  formData,
  onChangeField,
  errors,
  commissionPct = 10
}) => {
  const currentCurrency = formData.currency || 'USD';
  const currSymbol = getCurrencySymbol(currentCurrency);
  const currLabel = getCurrencyLabel(currentCurrency);

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="border-b border-[#E2DDD3] pb-4">
        <h3 className="font-serif font-bold text-xl text-[#2C2A26] flex items-center gap-2">
          <Coins className="w-5 h-5 text-amber-700" />
          <span>Step 5: Price & Offers ({currentCurrency})</span>
        </h3>
        <p className="text-xs text-[#5D5A53] mt-1">
          Set your tech project sale price in your chosen currency (<strong className="text-amber-900 font-bold">{currLabel}</strong>) and the minimum offer to accept from investors.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Currency select */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#2C2A26] flex items-center justify-between">
            <span>Project Currency</span>
            <span className="text-[10px] text-amber-800 font-mono bg-amber-100/80 px-2 py-0.5 rounded-md font-bold">
              Active: {currentCurrency}
            </span>
          </label>
          <select
            value={currentCurrency}
            onChange={(e) => onChangeField('currency', e.target.value)}
            className="w-full px-4 py-2.5 bg-[#FDFCF9] border-2 border-amber-300 focus:border-[#2C2A26] rounded-xl text-xs font-bold focus:outline-none transition-all shadow-xs"
          >
            <option value="MAD">MAD (Dirham Marocain - DH)</option>
            <option value="USD">USD (US Dollar - $)</option>
            <option value="EUR">EUR (Euro - €)</option>
            <option value="GBP">GBP (British Pound - £)</option>
          </select>
        </div>

        {/* Asking Price */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#2C2A26] flex items-center justify-between">
            <span>Asking Price * ({currSymbol})</span>
            <span className="text-[10px] font-mono text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md font-bold">
              {formatCurrency(formData.askingPrice || 0, currentCurrency)}
            </span>
          </label>
          <div className="relative">
            <input
              type="number"
              value={formData.askingPrice ?? ''}
              onChange={(e) => onChangeField('askingPrice', Number(e.target.value))}
              placeholder={currentCurrency === 'MAD' ? '450000' : '45000'}
              className={`w-full px-4 py-2.5 bg-[#FDFCF9] border rounded-xl text-xs font-bold text-[#2C2A26] focus:outline-none ${
                errors.askingPrice ? 'border-red-500 bg-red-50/50' : 'border-[#E2DDD3] focus:border-[#2C2A26]'
              }`}
            />
            <span className="absolute right-3.5 top-2.5 text-xs font-bold text-[#8C8275] pointer-events-none font-mono">
              {currentCurrency}
            </span>
          </div>
          {errors.askingPrice && (
            <p className="text-[11px] text-red-600 font-semibold">{errors.askingPrice}</p>
          )}
        </div>

        {/* Minimum offer accepted */}
        <div className="space-y-1.5 md:col-span-2">
          <label className="text-xs font-bold text-[#2C2A26] flex items-center justify-between">
            <span>Minimum Offer Accepted ({currSymbol})</span>
            {(formData as any).minimumOfferPrice > 0 && (
              <span className="text-[10px] font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                Min: {formatCurrency((formData as any).minimumOfferPrice, currentCurrency)}
              </span>
            )}
          </label>
          <div className="relative">
            <input
              type="number"
              value={(formData as any).minimumOfferPrice ?? ''}
              onChange={(e) => onChangeField('minimumOfferPrice' as any, Number(e.target.value))}
              placeholder={currentCurrency === 'MAD' ? '300000' : '30000'}
              className="w-full px-4 py-2.5 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs font-bold focus:outline-none"
            />
            <span className="absolute right-3.5 top-2.5 text-xs font-bold text-[#8C8275] pointer-events-none font-mono">
              {currentCurrency}
            </span>
          </div>
          <p className="text-[11px] text-[#8C8275]">
            Offers below this amount will be automatically filtered and ignored in {currentCurrency}.
          </p>
        </div>
      </div>

      <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-2xl space-y-1.5 text-xs text-amber-950">
        <div className="flex items-center gap-2 font-bold text-amber-900">
          <span className="w-2 h-2 rounded-full bg-amber-600 animate-pulse"></span>
          <span>Platform Commission Notice:</span>
        </div>
        <p className="text-amber-900">
          A <strong className="font-serif font-bold text-amber-950 underline">{commissionPct}%</strong> commission will be deducted upon successful project sale in <strong className="font-bold font-mono">{currentCurrency}</strong> to cover escrow and transfer services.
        </p>
      </div>

      <div className="p-4 bg-[#FDFCF9] border border-[#E2DDD3] rounded-2xl space-y-1 text-xs text-[#5D5A53]">
        <strong className="font-bold text-[#2C2A26] block">💡 Valuation Multiple Indicator:</strong>
        <p>
          Based on the asking price of <strong className="text-[#2C2A26] font-mono font-bold">{formatCurrency(formData.askingPrice || 0, currentCurrency)}</strong> and monthly profit of <strong className="text-emerald-700 font-mono font-bold">{formatCurrency(formData.monthlyProfit || 0, currentCurrency)}</strong>, the approximate valuation multiple is{' '}
          <strong className="text-[#2C2A26]">
            {formData.monthlyProfit && formData.monthlyProfit > 0
              ? `${((formData.askingPrice || 0) / (formData.monthlyProfit * 12)).toFixed(1)}x Annual Profit Multiple`
              : 'Not available'}
          </strong>.
        </p>
      </div>
    </div>
  );
};


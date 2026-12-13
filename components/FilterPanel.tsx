import React from 'react';
import { Filter, RotateCcw, MapPin, ShieldCheck, Check, Tag } from 'lucide-react';
import { FilterOptions, CategoryType, ProductCondition } from '../types.js';
import { MOROCCAN_CITIES, POPULAR_PRODUCT_TAGS } from '../data/mockListings.js';
import { useTranslation } from '../src/context/I18nContext.js';

interface FilterPanelProps {
  filters: FilterOptions;
  onFilterChange: (updated: Partial<FilterOptions>) => void;
  onResetFilters: () => void;
  categories: CategoryType[];
}

const FilterPanel: React.FC<FilterPanelProps> = ({
  filters,
  onFilterChange,
  onResetFilters,
  categories
}) => {
  const { t, translateCategory, translateCondition } = useTranslation();

  const handleTagToggle = (tag: string) => {
    const current = filters.selectedTech || [];
    if (current.includes(tag)) {
      onFilterChange({ selectedTech: current.filter((item) => item !== tag) });
    } else {
      onFilterChange({ selectedTech: [...current, tag] });
    }
  };

  return (
    <aside className="w-full bg-white border border-[#E2DDD3] rounded-2xl p-5 space-y-5 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[#E2DDD3]">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-[#2C2A26]" />
          <h3 className="font-serif font-bold text-[#2C2A26] text-lg">{t('filtersTitle')}</h3>
        </div>
        <button
          onClick={onResetFilters}
          className="text-xs font-semibold text-[#8C8275] hover:text-[#2C2A26] flex items-center gap-1 transition-colors cursor-pointer"
          title={t('resetFilters')}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t('resetShort')}</span>
        </button>
      </div>

      {/* Sort By */}
      <div className="space-y-1.5">
        <label className="text-xs font-bold uppercase tracking-wider text-[#8C8275] block">
          {t('sortProductsBy')}
        </label>
        <select
          value={filters.sortBy}
          onChange={(e) => onFilterChange({ sortBy: e.target.value as any })}
          className="w-full bg-[#FDFCF9] border border-[#E2DDD3] text-[#2C2A26] text-sm rounded-xl p-2.5 font-medium focus:outline-none focus:border-[#2C2A26]"
          id="sort-by-select"
        >
          <option value="newest">{t('latestListings')}</option>
          <option value="most-viewed">{t('mostViewed')}</option>
          <option value="price-low">{t('sortPriceLow')}</option>
          <option value="price-high">{t('sortPriceHigh')}</option>
        </select>
      </div>

      {/* Condition */}
      <div className="space-y-1.5">
        <label className="text-xs font-bold uppercase tracking-wider text-[#8C8275] flex items-center gap-1">
          <Tag className="w-3.5 h-3.5 text-amber-600" />
          <span>{t('filterByCondition')}</span>
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {(['All', 'New', 'Like New', 'Used'] as Array<ProductCondition | 'All'>).map((cond) => (
            <button
              key={cond}
              type="button"
              onClick={() => onFilterChange({ condition: cond })}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                (filters.condition || 'All') === cond
                  ? 'bg-[#2C2A26] text-[#F5F2EB] border-[#2C2A26]'
                  : 'bg-[#FDFCF9] text-[#2C2A26] border-[#E2DDD3] hover:border-[#2C2A26]'
              }`}
            >
              {cond === 'All' ? t('allConditions') : translateCondition(cond)}
            </button>
          ))}
        </div>
      </div>

      {/* City Selection */}
      <div className="space-y-1.5">
        <label className="text-xs font-bold uppercase tracking-wider text-[#8C8275] flex items-center gap-1">
          <MapPin className="w-3.5 h-3.5 text-[#2C2A26]" />
          <span>{t('filterByCity')}</span>
        </label>
        <select
          value={filters.city || 'All'}
          onChange={(e) => onFilterChange({ city: e.target.value })}
          className="w-full bg-[#FDFCF9] border border-[#E2DDD3] text-[#2C2A26] text-sm rounded-xl p-2.5 font-medium focus:outline-none focus:border-[#2C2A26]"
        >
          <option value="All">{t('allCities')}</option>
          {MOROCCAN_CITIES.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
      </div>

      {/* Category Selection */}
      <div className="space-y-1.5">
        <label className="text-xs font-bold uppercase tracking-wider text-[#8C8275] block">
          {t('mainCategories')}
        </label>
        <select
          value={filters.category}
          onChange={(e) => onFilterChange({ category: e.target.value as CategoryType })}
          className="w-full bg-[#FDFCF9] border border-[#E2DDD3] text-[#2C2A26] text-sm rounded-xl p-2.5 font-medium focus:outline-none focus:border-[#2C2A26]"
        >
          <option value="All">{t('allCategories')}</option>
          {categories
            .filter((c) => c !== 'All')
            .map((cat) => (
              <option key={cat} value={cat}>
                {translateCategory(cat)}
              </option>
            ))}
        </select>
      </div>

      {/* Price Range */}
      <div className="space-y-1.5">
        <label className="text-xs font-bold uppercase tracking-wider text-[#8C8275] block">
          {t('priceRange')} ({t('currencyShort')})
        </label>
        <div className="flex items-center gap-2">
          <input
            type="number"
            placeholder={t('minLabel')}
            value={filters.minPrice !== null ? filters.minPrice : ''}
            onChange={(e) =>
              onFilterChange({
                minPrice: e.target.value ? Number(e.target.value) : null
              })
            }
            className="w-1/2 bg-[#FDFCF9] border border-[#E2DDD3] text-[#2C2A26] text-xs rounded-xl p-2 focus:outline-none focus:border-[#2C2A26]"
          />
          <span className="text-xs text-[#8C8275]">-</span>
          <input
            type="number"
            placeholder={t('maxLabel')}
            value={filters.maxPrice !== null ? filters.maxPrice : ''}
            onChange={(e) =>
              onFilterChange({
                maxPrice: e.target.value ? Number(e.target.value) : null
              })
            }
            className="w-1/2 bg-[#FDFCF9] border border-[#E2DDD3] text-[#2C2A26] text-xs rounded-xl p-2 focus:outline-none focus:border-[#2C2A26]"
          />
        </div>
      </div>

      {/* Verified Stores Only */}
      <div className="pt-2 border-t border-[#E2DDD3]">
        <label className="flex items-center justify-between cursor-pointer p-2 rounded-xl bg-[#FDFCF9] border border-[#E2DDD3] hover:border-[#2C2A26] transition-all">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span className="text-xs font-bold text-[#2C2A26]">{t('verifiedStoresOnly')}</span>
          </div>
          <input
            type="checkbox"
            checked={filters.verifiedOnly}
            onChange={(e) => onFilterChange({ verifiedOnly: e.target.checked })}
            className="w-4 h-4 rounded text-[#2C2A26] focus:ring-0 cursor-pointer accent-[#2C2A26]"
          />
        </label>
      </div>

      {/* Feature Tags */}
      <div className="space-y-2 pt-2 border-t border-[#E2DDD3]">
        <label className="text-xs font-bold uppercase tracking-wider text-[#8C8275] block">
          {t('productFeatures')}
        </label>
        <div className="flex flex-wrap gap-1.5">
          {POPULAR_PRODUCT_TAGS.map((tag) => {
            const isSelected = Boolean((filters.selectedTech || []).includes(tag));
            return (
              <button
                key={tag}
                type="button"
                onClick={() => handleTagToggle(tag)}
                className={`px-2 py-1 text-[11px] font-semibold rounded-lg border transition-all flex items-center gap-1 cursor-pointer ${
                  isSelected
                    ? 'bg-[#2C2A26] text-[#F5F2EB] border-[#2C2A26]'
                    : 'bg-[#FDFCF9] text-[#5D5A53] border-[#E2DDD3] hover:text-[#2C2A26]'
                }`}
              >
                {isSelected && <Check className="w-3 h-3 text-amber-300" />}
                <span>{tag}</span>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};

export default FilterPanel;

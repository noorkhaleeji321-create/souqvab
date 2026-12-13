import { Listing, CategoryType } from '../types.js';

const CANONICAL_ALIASES: Array<{ canonical: CategoryType; exact: string[]; words: RegExp[] }> = [
  {
    canonical: 'Beauty & Care',
    exact: ['beauty & care', 'beauty & perfumes', 'beauty', 'perfumes', 'skincare', 'cosmetics', 'تجميل وعطور', 'العناية الشخصية والتجميل'],
    words: [/\bbeauty\b/i, /\bperfumes?\b/i, /\bskincare\b/i, /\bcosmetics?\b/i]
  },
  {
    canonical: 'Vehicles',
    exact: ['vehicles', 'vehicles & parts', 'cars', 'auto', 'motorcycles', 'سيارات ودراجات', 'السيارات والمركبات'],
    words: [/\bvehicles?\b/i, /\bcars?\b/i, /\bmotorcycles?\b/i, /\bbikes?\b/i, /\bscooters?\b/i, /\bauto\b/i]
  },
  {
    canonical: 'Electronics',
    exact: ['electronics', 'electronics & phones', 'phones', 'mobile', 'laptops', 'gaming', 'إلكترونيات وهواتف'],
    words: [/\belectronics?\b/i, /\bphones?\b/i, /\bsmartphones?\b/i, /\blaptops?\b/i, /\bgaming\b/i]
  },
  {
    canonical: 'Fashion',
    exact: ['fashion', 'fashion & watches', 'clothing', 'watches', 'shoes', 'sneakers', 'أزياء وساعات'],
    words: [/\bfashion\b/i, /\bclothing\b/i, /\bwatches?\b/i, /\bsneakers?\b/i, /\bshoes?\b/i]
  },
  {
    canonical: 'Appliances',
    exact: ['appliances', 'home appliances', 'أجهزة منزلية'],
    words: [/\bappliances?\b/i]
  },
  {
    canonical: 'Home & Garden',
    exact: ['home & garden', 'home & furniture', 'home', 'furniture', 'decor', 'garden', 'المنزل والأثاث'],
    words: [/\bfurniture\b/i, /\bgarden\b/i, /\bdecor\b/i]
  },
  {
    canonical: 'Sports & Hobbies',
    exact: ['sports & hobbies', 'sports', 'fitness', 'hobbies', 'رياضة وهوايات'],
    words: [/\bsports?\b/i, /\bfitness\b/i, /\bhobbies?\b/i]
  },
  {
    canonical: 'Books & Collectibles',
    exact: ['books & collectibles', 'books & vintage', 'books', 'vintage', 'collectibles', 'antiques', 'كتب ومقتنيات'],
    words: [/\bbooks?\b/i, /\bcollectibles?\b/i, /\bvintage\b/i, /\bantiques?\b/i]
  }
];

export const resolveCanonicalCategory = (rawCategory?: string | null): string => {
  const normalized = String(rawCategory || '').toLowerCase().trim();
  if (!normalized) return '';
  if (normalized === 'all' || normalized === 'all categories' || normalized === 'جميع الأقسام') {
    return 'All';
  }

  for (const entry of CANONICAL_ALIASES) {
    if (entry.exact.includes(normalized)) {
      return entry.canonical;
    }
  }

  for (const entry of CANONICAL_ALIASES) {
    if (entry.words.some((rx) => rx.test(normalized))) {
      return entry.canonical;
    }
  }

  return normalized;
};

/**
 * Exact category matching: each listing belongs strictly to the category selected by the seller.
 */
export const isListingInCategory = (
  listing: Partial<Listing> | undefined | null,
  targetCategory: CategoryType
): boolean => {
  if (!listing) return false;
  if (!targetCategory || targetCategory === 'All' || targetCategory === 'All Categories') return true;

  const targetCanonical = resolveCanonicalCategory(targetCategory);
  const rawListingCategory = listing.category || (listing as any).data?.category || '';
  const listingCanonical = resolveCanonicalCategory(rawListingCategory);

  if (listingCanonical && targetCanonical) {
    return listingCanonical === targetCanonical;
  }

  const fallbackAssetType = resolveCanonicalCategory((listing as any).asset_type || (listing as any).assetType || '');
  return Boolean(fallbackAssetType && targetCanonical && fallbackAssetType === targetCanonical);
};

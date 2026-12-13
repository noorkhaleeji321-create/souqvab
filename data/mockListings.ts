import { Listing } from '../types.js';

export const CATEGORIES_LIST = [
  { id: 'All', name: 'All Categories', arName: 'جميع الأقسام', icon: 'Grid', description: 'Browse new & pre-owned products across all categories on SOUQVAB' },
  { id: 'Electronics', name: 'Electronics & Phones', arName: 'إلكترونيات وهواتف', icon: 'Smartphone', description: 'Smartphones, laptops, gaming consoles, cameras, audio gear, and accessories' },
  { id: 'Fashion', name: 'Fashion & Watches', arName: 'أزياء وساعات', icon: 'ShoppingBag', description: 'Clothing, sneakers, handbags, watches, and authentic streetwear' },
  { id: 'Home & Garden', name: 'Home & Furniture', arName: 'المنزل والأثاث', icon: 'Home', description: 'Furniture, artisanal decor, kitchenware, lighting, and garden items' },
  { id: 'Vehicles', name: 'Vehicles & Parts', arName: 'سيارات ودراجات', icon: 'Car', description: 'Cars, motorcycles, bicycles, scooters, and genuine auto parts' },
  { id: 'Appliances', name: 'Home Appliances', arName: 'أجهزة منزلية', icon: 'Cpu', description: 'Espresso machines, TVs, air purifiers, vacuums, and smart appliances' },
  { id: 'Sports & Hobbies', name: 'Sports & Hobbies', arName: 'رياضة وهوايات', icon: 'Dumbbell', description: 'Fitness gear, camping equipment, musical instruments, and outdoor essentials' },
  { id: 'Beauty & Care', name: 'Beauty & Perfumes', arName: 'تجميل وعطور', icon: 'Sparkles', description: 'Fragrances, skincare, grooming kits, and sealed beauty products' },
  { id: 'Books & Collectibles', name: 'Books & Vintage', arName: 'كتب ومقتنيات', icon: 'BookOpen', description: 'Books, vintage antiques, collectibles, art pieces, and vinyl records' }
];

export const MOROCCAN_CITIES = [
  'All Cities',
  'Casablanca',
  'Rabat',
  'Marrakech',
  'Tangier',
  'Fes',
  'Agadir',
  'Meknes',
  'Oujda',
  'Kenitra',
  'Tetouan',
  'Salé',
  'Mohammedia',
  'El Jadida',
  'Nador',
  'Beni Mellal',
  'Settat'
];

export const PRODUCT_CONDITIONS = [
  { value: 'New', label: 'New (جديد)', description: 'Brand new, unused, sealed in original box or with tags' },
  { value: 'Like New', label: 'Like New (شبه جديد)', description: 'Opened or gently used once or twice, spotless condition' },
  { value: 'Used', label: 'Used (مستعمل)', description: 'Pre-owned in good working condition with normal wear' }
] as const;

export const DELIVERY_OPTIONS = [
  { value: 'COD', label: 'Cash on Delivery (الدفع عند الاستلام)' },
  { value: 'National Shipping', label: 'National Courier (شحن لجميع المدن)' },
  { value: 'Local Delivery', label: 'Local City Delivery (توصيل داخل المدينة)' },
  { value: 'Hand-to-Hand', label: 'Meetup / Pickup (تسليم يد بيد)' }
] as const;

// Clean empty array for marketplace initial state — live listings come from Supabase & Sellers
export const MOCK_LISTINGS: Listing[] = [];

export const POPULAR_PRODUCT_TAGS = [
  'New Sealed',
  'Pre-Owned',
  'Cash on Delivery',
  'Free Shipping',
  'Negotiable',
  'Warranty Included',
  'Apple',
  'Samsung',
  'Vintage',
  'Verified Store'
];

export const POPULAR_TECH_TAGS = POPULAR_PRODUCT_TAGS;

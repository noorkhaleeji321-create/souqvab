import React, { useState, useMemo, useEffect, useRef } from 'react';
import Navbar from './components/Navbar.js';
import Hero from './components/Hero.js';
import CategoryNavigation, { MarketplacePrimaryTab } from './components/CategoryNavigation.js';
import ListingGrid from './components/ListingGrid.js';
import ProjectDetails from './components/ProjectDetails.js';
import SellProject from './components/SellProject.js';
import AdminDashboard from './components/admin/AdminDashboard.js';
import BuyerDeliveryCenter from './components/delivery/BuyerDeliveryCenter.js';
import SellerDeliveryCenter from './components/delivery/SellerDeliveryCenter.js';
import Footer from './components/Footer.js';
import Assistant from './components/Assistant.js';
import AccountModal from './components/AccountModal.js';
import ContactAdminModal from './components/ContactAdminModal.js';
import BuyModal from './components/BuyModal.js';
import LandingPage from './components/LandingPage.js';
import SeoHead from './components/SeoHead.js';
import TrustCompliancePage, { TrustPageType } from './components/TrustCompliancePages.js';
import { PremiumLogo } from './components/PremiumLogo.js';
import { MOCK_LISTINGS, CATEGORIES_LIST } from './data/mockListings.js';
import {
  getApprovedSellerListings,
  getDeletedListingIds,
  deleteSellerProject,
  addDeletedListingId,
  syncSellerProjectsWithServer
} from './services/sellerStore.js';
import { getOrderById } from './services/deliveryStore.js';
import {
  getCurrentSupabaseUser,
  fetchListingsFromSupabase,
  fetchPlatformCommissionPercentage,
  toSupabaseUUID,
  checkIfUserIsAdmin,
  fetchUserProfile
} from './services/supabaseService.js';
import { setAdminKey } from './services/adminService.js';
import { Listing, FilterOptions, CategoryType, ViewState } from './types.js';
import { isListingInCategory } from './utils/categoryUtils.js';
import { safeFetchJson } from './utils/api.js';
import {
  CategoriesPage,
  BuyerPurchasesPage,
  BuyerOrdersPage,
  BuyerMessagesPage,
  BuyerAccountPage
} from './components/BuyerSubPages.js';
import OnDemandCustomPage from './components/OnDemandCustomPage.js';
import { UserRole } from './components/SidebarNav.js';
import { useTranslation } from './src/context/I18nContext.js';
import { initAnalytics, trackPageView, trackSearch, trackLead } from './src/lib/analytics.js';

const TRUST_PAGE_PATHS: Record<TrustPageType, string> = {
  about: '/about',
  'buyer-protection': '/buyer-protection',
  'privacy-policy': '/privacy-policy',
  terms: '/terms',
  contact: '/contact'
};

function isTrustPageType(type: string): type is TrustPageType {
  return (
    type === 'about' ||
    type === 'buyer-protection' ||
    type === 'privacy-policy' ||
    type === 'terms' ||
    type === 'contact'
  );
}

function getInitialQueryFilters(): { q: string; category: string } {
  if (typeof window === 'undefined') return { q: '', category: 'All' };
  try {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q') || '';
    const category = params.get('category') || 'All';
    return { q, category };
  } catch {
    return { q: '', category: 'All' };
  }
}

function parsePathnameToStaticView(pathname: string): ViewState | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/about') return { type: 'about' };
  if (clean === '/buyer-protection') return { type: 'buyer-protection' };
  if (clean === '/privacy-policy') return { type: 'privacy-policy' };
  if (clean === '/terms') return { type: 'terms' };
  if (clean === '/contact') return { type: 'contact' };
  if (clean === '/categories') return { type: 'categories' };
  return null;
}

function extractProductIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/product\/([^/?#]+)/i);
  return match && match[1] ? decodeURIComponent(match[1]) : null;
}

function getPathForView(view: ViewState): string | null {
  if (view.type === 'home') return '/';
  if (view.type === 'categories') return '/categories';
  if (view.type === 'project' && view.listing?.id) return `/product/${encodeURIComponent(view.listing.id)}`;
  if (isTrustPageType(view.type)) return TRUST_PAGE_PATHS[view.type];
  return null;
}

function App() {
  const initialQuery = useMemo(() => getInitialQueryFilters(), []);
  const [view, setView] = useState<ViewState>(() => {
    if (typeof window !== 'undefined') {
      const staticView = parsePathnameToStaticView(window.location.pathname);
      if (staticView) return staticView;
    }
    return { type: 'home' };
  });

  const { language, setLanguage, t, dir, isRTL, translateCategory, translateCondition } = useTranslation();
  const [userRole, setUserRole] = useState<UserRole>('BUYER');
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [accountModalMode, setAccountModalMode] = useState<'login' | 'signup'>('login');
  const [postAuthRedirect, setPostAuthRedirect] = useState<'sell' | null>(null);
  const [isContactAdminOpen, setIsContactAdminOpen] = useState(false);
  const [directBuyListing, setDirectBuyListing] = useState<Listing | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [isFilteringLoading, setIsFilteringLoading] = useState(false);
  const [approvedSellerListings, setApprovedSellerListings] = useState<Listing[]>([]);
  const [supabaseListings, setSupabaseListings] = useState<Listing[]>([]);
  const [deepLinkedProductId, setDeepLinkedProductId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? extractProductIdFromPath(window.location.pathname) : null
  );
  const [buyerCity, setBuyerCity] = useState<string>(() => {
    try {
      return localStorage.getItem('souqvab_buyer_city') || 'Casablanca';
    } catch {
      return 'Casablanca';
    }
  });

  const handleChangeBuyerCity = (city: string) => {
    setBuyerCity(city);
    try {
      localStorage.setItem('souqvab_buyer_city', city);
    } catch {}
  };

  // Initialize Analytics Pixels once
  useEffect(() => {
    initAnalytics();
  }, []);

  useEffect(() => {
    const handleOpenContactAdmin = () => setIsContactAdminOpen(true);
    const handleCityChanged = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (typeof detail === 'string' && detail.trim()) {
        setBuyerCity(detail.trim());
      }
    };
    const handleOpenSellerDashboard = () => {
      trackLead('open_seller_dashboard');
      if (currentUser) {
        setUserRole('VENDOR');
        setView({ type: 'sell', initialSubTab: 'vendor-store' });
      } else {
        setPostAuthRedirect('sell');
        setAccountModalMode('signup');
        setIsAccountModalOpen(true);
      }
    };
    window.addEventListener('open-contact-admin', handleOpenContactAdmin);
    window.addEventListener('souqvab-city-changed', handleCityChanged);
    window.addEventListener('open-seller-dashboard', handleOpenSellerDashboard);
    return () => {
      window.removeEventListener('open-contact-admin', handleOpenContactAdmin);
      window.removeEventListener('souqvab-city-changed', handleCityChanged);
      window.removeEventListener('open-seller-dashboard', handleOpenSellerDashboard);
    };
  }, [currentUser]);

  useEffect(() => {
    fetchPlatformCommissionPercentage().catch(() => {});

    getCurrentSupabaseUser().then(async (user) => {
      setCurrentUser(user);
      if (user) {
        let profile = null;
        try {
          profile = await fetchUserProfile(user.email);
        } catch {}

        if (checkIfUserIsAdmin(user, profile)) {
          setUserRole('SUPER_ADMIN');
          setAdminKey(user.email || 'aiwebcraft6@gmail.com', true);
        } else {
          setUserRole('BUYER');
        }
      } else {
        setUserRole('BUYER');
      }
      setAuthChecking(false);
    });
  }, []);

  const isAdmin = Boolean(checkIfUserIsAdmin(currentUser) || userRole === 'SUPER_ADMIN');

  const refreshMarketplaceListings = () => {
    const approved = getApprovedSellerListings();
    setApprovedSellerListings(approved);
    fetchListingsFromSupabase().then((listings) => {
      setSupabaseListings(listings);
    });
  };

  useEffect(() => {
    refreshMarketplaceListings();
  }, [view.type]);

  useEffect(() => {
    const handleProjectsUpdated = () => {
      refreshMarketplaceListings();
    };
    window.addEventListener('aiwebcrafter_projects_updated', handleProjectsUpdated);
    window.addEventListener('projects_updated', handleProjectsUpdated);
    window.addEventListener('souqvab_store_updated', handleProjectsUpdated);
    return () => {
      window.removeEventListener('aiwebcrafter_projects_updated', handleProjectsUpdated);
      window.removeEventListener('projects_updated', handleProjectsUpdated);
      window.removeEventListener('souqvab_store_updated', handleProjectsUpdated);
    };
  }, []);

  // Combined Public Marketplace Listings (Default MOCK_LISTINGS + Approved Seller Submissions + Supabase Live Listings)
  const allPublicListings = useMemo(() => {
    const deletedIds = getDeletedListingIds();
    const mockIds = new Set(MOCK_LISTINGS.map((l) => l.id));
    const uniqueApproved = approvedSellerListings.filter((l) => !mockIds.has(l.id));
    const uniqueSupabase = supabaseListings.filter(
      (l) => !mockIds.has(l.id) && (l.status === 'approved' || l.status === 'For Sale' || l.status === 'Sold' || l.status === 'sold')
    );

    const merged = [...MOCK_LISTINGS, ...uniqueApproved, ...uniqueSupabase];

    const seenIds = new Set<string>();
    const seenUuids = new Set<string>();
    const seenTitles = new Set<string>();

    return merged.filter((item) => {
      if (!item || !item.id) return false;
      if (item.id === '6b67c62e-9c11-421a-9a9f-e6ae91075ed3' || deletedIds.includes(item.id)) {
        return false;
      }

      const cleanId = String(item.id).trim();
      const uuid = toSupabaseUUID(cleanId);
      const titleLower = (item.title || '').trim().toLowerCase();
      const titlePriceKey = titleLower ? `${titleLower}::${Number(item.askingPrice || item.price || 0)}` : '';

      if (deletedIds.includes(uuid) || deletedIds.includes(cleanId)) {
        return false;
      }

      if (seenIds.has(cleanId) || seenUuids.has(cleanId) || seenUuids.has(uuid) || seenIds.has(uuid)) {
        return false;
      }

      if (titlePriceKey && seenTitles.has(titlePriceKey)) {
        return false;
      }

      seenIds.add(cleanId);
      seenUuids.add(uuid);
      if (titlePriceKey) seenTitles.add(titlePriceKey);
      return true;
    });
  }, [approvedSellerListings, supabaseListings]);

  // Resolve deep-linked /product/:id URLs automatically
  useEffect(() => {
    if (!deepLinkedProductId) return;
    const uuid = toSupabaseUUID(deepLinkedProductId);
    const localMatch = allPublicListings.find(
      (l) => l.id === deepLinkedProductId || toSupabaseUUID(String(l.id)) === uuid
    );
    if (localMatch) {
      setView({ type: 'project', listing: localMatch });
      setDeepLinkedProductId(null);
      return;
    }

    let cancelled = false;
    safeFetchJson(`/api/listings/${encodeURIComponent(deepLinkedProductId)}`)
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.data?.success && res.data.listing) {
          const raw = res.data.listing;
          const mapped: Listing = {
            ...raw,
            id: String(raw.id),
            slug: raw.slug || String(raw.id),
            title: raw.title || 'SOUQVAB Product',
            tagline: raw.tagline || '',
            description: raw.description || '',
            longDescription: raw.long_description || raw.description || '',
            askingPrice: Number(raw.asking_price ?? raw.price ?? 0),
            currency: raw.currency || 'MAD',
            monthlyRevenue: Number(raw.monthly_revenue || 0),
            monthlyProfit: Number(raw.monthly_profit || 0),
            monthlyVisitors: Number(raw.monthly_visitors || 0),
            category: raw.category || 'Electronics',
            platform: raw.platform || 'SOUQVAB',
            status: raw.status === 'sold' ? 'Sold' : 'For Sale',
            imageUrl: raw.image_url || '/souqvab-default-product.jpg',
            gallery: raw.gallery || [raw.image_url || '/souqvab-default-product.jpg'],
            techStack: raw.tech_stack || {},
            businessOverview: raw.businessOverview || {
              model: 'Marketplace',
              monetization: [],
              targetAudience: '',
              growthOpportunities: [],
              includedAssets: [],
              workloadHoursPerWeek: 0
            },
            financialOverview: raw.financialOverview || {
              ttmRevenue: 0,
              ttmProfit: 0,
              expensesBreakdown: [],
              highlights: []
            },
            seller: raw.seller || {
              id: raw.seller_id || 'seller',
              name: raw.storeName || raw.seller_name || 'Verified Seller',
              storeName: raw.storeName || raw.seller_name || 'Verified Seller',
              email: raw.seller_email || '',
              avatar: raw.seller_avatar || '',
              location: raw.city || 'Casablanca',
              memberSince: '2025',
              rating: 5,
              responseRate: '< 1h',
              completedDeals: 0,
              verified: true,
              bio: ''
            },
            verification: raw.verification || {
              revenueVerified: false,
              trafficVerified: false,
              codebaseVerified: false,
              identityVerified: true
            },
            createdAt: raw.created_at || new Date().toISOString()
          };
          setView({ type: 'project', listing: mapped });
          setDeepLinkedProductId(null);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [deepLinkedProductId, allPublicListings]);

  // Listen to browser Back/Forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const staticView = parsePathnameToStaticView(window.location.pathname);
      if (staticView) {
        setView(staticView);
        return;
      }
      const pid = extractProductIdFromPath(window.location.pathname);
      if (pid) {
        setDeepLinkedProductId(pid);
        return;
      }
      setView({ type: 'home' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Sync URL History & Analytics PageView on view change
  const lastTrackedUrlRef = useRef<string>('');
  useEffect(() => {
    const targetPath = getPathForView(view);
    if (targetPath && typeof window !== 'undefined') {
      const currentPath = window.location.pathname || '/';
      if (currentPath !== targetPath && !window.location.hash.includes('admin')) {
        window.history.pushState({}, '', targetPath);
      }
    }
    const fullUrl = typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/';
    if (lastTrackedUrlRef.current !== fullUrl) {
      lastTrackedUrlRef.current = fullUrl;
      trackPageView(fullUrl);
    }
  }, [view]);

  const handleDeleteListing = (id: string) => {
    const uuid = toSupabaseUUID(id);
    deleteSellerProject(id);
    addDeletedListingId(id);
    addDeletedListingId(uuid);
    setApprovedSellerListings((prev) => prev.filter((l) => l.id !== id && l.id !== uuid && toSupabaseUUID(l.id) !== uuid));
    setSupabaseListings((prev) => prev.filter((l) => l.id !== id && l.id !== uuid && toSupabaseUUID(l.id) !== uuid));
  };

  // Filter State
  const [activePrimaryTab, setActivePrimaryTab] = useState<MarketplacePrimaryTab>('all');
  const [filters, setFilters] = useState<FilterOptions>({
    search: initialQuery.q,
    category: initialQuery.category,
    minPrice: null,
    maxPrice: null,
    minRevenue: null,
    verifiedOnly: false,
    selectedTech: [],
    sortBy: 'newest',
    businessStageFilter: 'All',
    assetTypeFilter: 'All',
    condition: 'All',
    city: 'All',
    sellerEmail: ''
  });

  // Track Search funnel event (debounced) when search/city/category changes
  const isFirstFilterRun = useRef(true);
  useEffect(() => {
    if (isFirstFilterRun.current) {
      isFirstFilterRun.current = false;
      return;
    }
    const hasFilter = Boolean(filters.search.trim() || (filters.city && filters.city !== 'All') || filters.category !== 'All');
    if (!hasFilter) return;
    const timer = setTimeout(() => {
      trackSearch({
        search_string: filters.search.trim(),
        city: filters.city,
        category: filters.category
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [filters.search, filters.city, filters.category]);

  const handleFilterChange = (updated: Partial<FilterOptions>) => {
    setIsFilteringLoading(true);
    setFilters((prev) => ({ ...prev, ...updated }));
    setTimeout(() => setIsFilteringLoading(false), 150);
  };

  const handleSelectPrimaryTab = (tab: MarketplacePrimaryTab) => {
    setActivePrimaryTab(tab);
    setIsFilteringLoading(true);
    if (tab === 'all') {
      setFilters((prev) => ({ ...prev, condition: 'All', sortBy: 'newest', city: 'All' }));
    } else if (tab === 'new') {
      setFilters((prev) => ({ ...prev, condition: 'New', sortBy: 'newest', city: 'All' }));
    } else if (tab === 'most-viewed') {
      setFilters((prev) => ({ ...prev, condition: 'All', sortBy: 'most-viewed', city: 'All' }));
    } else if (tab === 'latest') {
      setFilters((prev) => ({ ...prev, condition: 'All', sortBy: 'newest', city: 'All' }));
    } else if (tab === 'near-city') {
      setFilters((prev) => ({ ...prev, condition: 'All', sortBy: 'newest', city: buyerCity || 'Casablanca' }));
    }
    setTimeout(() => setIsFilteringLoading(false), 150);
  };

  const resetFilters = () => {
    setActivePrimaryTab('all');
    setIsFilteringLoading(true);
    setFilters({
      search: '',
      category: 'All',
      minPrice: null,
      maxPrice: null,
      minRevenue: null,
      verifiedOnly: false,
      selectedTech: [],
      sortBy: 'newest',
      businessStageFilter: 'All',
      assetTypeFilter: 'All',
      condition: 'All',
      city: 'All',
      sellerEmail: ''
    });
    setTimeout(() => setIsFilteringLoading(false), 150);
  };

  // Saved / Favorites toggle
  const toggleSaveListing = (id: string) => {
    setSavedIds((prev) => {
      const current = prev || [];
      return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    });
  };

  // Filter and Sort Logic
  const filteredListings = useMemo(() => {
    return allPublicListings
      .filter((listing) => {
        if (!listing) return false;

        if (view.type === 'saved' && !(savedIds || []).includes(listing.id)) {
          return false;
        }

        if (filters.search && filters.search.trim()) {
          const query = filters.search.toLowerCase().trim();
          const matchesTitle = (listing.title || '').toLowerCase().includes(query);
          const matchesDesc = (listing.description || '').toLowerCase().includes(query);
          const matchesTagline = (listing.tagline || '').toLowerCase().includes(query);
          const matchesBrand = (listing.brand || listing.platform || '').toLowerCase().includes(query);
          const matchesCity = (listing.city || listing.data?.city || '').toLowerCase().includes(query);
          const matchesStore = (listing.storeName || listing.seller?.name || '').toLowerCase().includes(query);

          if (!matchesTitle && !matchesDesc && !matchesTagline && !matchesBrand && !matchesCity && !matchesStore) {
            return false;
          }
        }

        if (filters.category !== 'All' && !isListingInCategory(listing, filters.category)) {
          return false;
        }

        if (filters.condition && filters.condition !== 'All') {
          const itemCondition = listing.condition || listing.data?.condition || 'New';
          if (itemCondition !== filters.condition) {
            return false;
          }
        }

        if (filters.city && filters.city !== 'All') {
          const itemCity = (listing.city || listing.data?.city || listing.seller?.location || '').toLowerCase();
          if (!itemCity.includes(filters.city.toLowerCase())) {
            return false;
          }
        }

        if (filters.sellerEmail && filters.sellerEmail.trim()) {
          const target = filters.sellerEmail.toLowerCase().trim();
          const itemEmail = ((listing as any).ownerEmail || (listing as any).seller_email || listing.seller?.email || listing.data?.seller_email || '').toLowerCase().trim();
          const itemStore = (listing.storeName || listing.seller?.storeName || listing.seller?.name || '').toLowerCase().trim();
          const itemSlug = (listing.storeInfo?.storeSlug || listing.data?.storeInfo?.storeSlug || '').toLowerCase().trim();
          if (itemEmail !== target && itemStore !== target && itemSlug !== target) {
            return false;
          }
        }

        if (filters.minPrice !== null && (listing.askingPrice || 0) < filters.minPrice) {
          return false;
        }

        if (filters.maxPrice !== null && (listing.askingPrice || 0) > filters.maxPrice) {
          return false;
        }

        if (filters.verifiedOnly && !listing.seller?.verified) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        switch (filters.sortBy) {
          case 'most-viewed':
            return Number(b.viewsCount ?? b.data?.viewsCount ?? 0) - Number(a.viewsCount ?? a.data?.viewsCount ?? 0);
          case 'price-low':
            return a.askingPrice - b.askingPrice;
          case 'price-high':
            return b.askingPrice - a.askingPrice;
          case 'revenue-high':
            return b.monthlyRevenue - a.monthlyRevenue;
          case 'profit-high':
            return b.monthlyProfit - a.monthlyProfit;
          case 'newest':
          default:
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
      });
  }, [allPublicListings, filters, view, savedIds]);

  const categoriesWithCounts = useMemo(() => {
    return CATEGORIES_LIST.map((cat) => {
      if (cat.id === 'All') {
        return { id: cat.id as CategoryType, label: cat.name, count: allPublicListings.length };
      }
      const count = allPublicListings.filter((l) => isListingInCategory(l, cat.id)).length;
      return { id: cat.id as CategoryType, label: cat.name, count };
    });
  }, [allPublicListings]);

  const primaryTabCounts = useMemo(() => {
    const cityNorm = (buyerCity || 'Casablanca').toLowerCase().trim();
    return {
      all: allPublicListings.length,
      new: allPublicListings.filter((l) => (l.condition || l.data?.condition || 'New') === 'New').length,
      mostViewed: allPublicListings.length,
      latest: allPublicListings.length,
      nearCity: allPublicListings.filter((l) => {
        const c = (l.city || l.data?.city || l.seller?.location || '').toLowerCase();
        return c.includes(cityNorm);
      }).length
    };
  }, [allPublicListings, buyerCity]);

  // Hash URL listener for /admin
  useEffect(() => {
    const handleHashChange = () => {
      if (window.location.hash === '#admin' || window.location.pathname === '/admin') {
        const isUserAdmin = Boolean(checkIfUserIsAdmin(currentUser) || userRole === 'SUPER_ADMIN');
        if (isUserAdmin) {
          setView({ type: 'admin' });
        } else {
          window.location.hash = '';
          setView({ type: 'home' });
        }
      }
    };
    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [userRole, currentUser]);

  // Dynamic SEO Head Configuration
  const seoProps = useMemo(() => {
    if (view.type === 'project' && view.listing) {
      const l = view.listing;
      const priceVal = Number(l.askingPrice || l.price || 0);
      const cur = l.currency || 'MAD';
      const city = l.city || l.data?.city || 'المغرب';
      const store = l.storeName || l.seller?.name || 'SOUQVAB';
      return {
        title: `${l.title} — ${priceVal.toLocaleString('fr-MA')} ${cur} | SOUQVAB (سوقڤاب)`,
        description: `${l.title} في ${city} بسعر ${priceVal.toLocaleString('fr-MA')} ${cur} من متجر ${store}. ${(l.description || '').slice(0, 140)}`,
        canonicalPath: `/product/${encodeURIComponent(l.id)}`,
        ogImage: l.imageUrl,
        ogType: 'product' as const,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: l.title,
          description: l.description || l.tagline || l.title,
          image: l.imageUrl && !l.imageUrl.startsWith('data:') ? [l.imageUrl] : undefined,
          sku: l.id,
          category: l.category,
          offers: {
            '@type': 'Offer',
            priceCurrency: cur === 'DH' ? 'MAD' : cur,
            price: priceVal,
            availability: l.status === 'Sold' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
            seller: {
              '@type': 'Organization',
              name: store
            }
          }
        }
      };
    }

    if (view.type === 'about') {
      return {
        title: 'من نحن — SOUQVAB (سوقڤاب المغرب)',
        description: 'تعرف على منصة سوقڤاب المغربية لبيع وشراء الجديد والمستعمل في جميع المدن مع متجر مجاني للبائعين والدفع عند الاستلام.',
        canonicalPath: '/about'
      };
    }
    if (view.type === 'buyer-protection') {
      return {
        title: 'ضمان المعاينة 48 ساعة وحماية المشتري والبائع — SOUQVAB',
        description: 'تفاصيل حماية المشتري والبائع في سوقڤاب: الدفع عند الاستلام (COD)، مهلة معاينة 48 ساعة، وحل النزاعات بعدل.',
        canonicalPath: '/buyer-protection'
      };
    }
    if (view.type === 'privacy-policy') {
      return {
        title: 'سياسة الخصوصية وحماية البيانات — SOUQVAB',
        description: 'سياسة الخصوصية وملفات الارتباط والتحليلات لمنصة سوقڤاب المغربية.',
        canonicalPath: '/privacy-policy'
      };
    }
    if (view.type === 'terms') {
      return {
        title: 'شروط الاستخدام وسياسة البيع — SOUQVAB',
        description: 'شروط الاستخدام الرسمية لمنصة سوقڤاب: فتح المتجر المجاني والعمولة فقط عند إتمام البيع.',
        canonicalPath: '/terms'
      };
    }
    if (view.type === 'contact') {
      return {
        title: 'تواصل معنا — SOUQVAB (سوقڤاب)',
        description: 'تواصل مع فريق دعم سوقڤاب (SOUQVAB) للاستفسار عن الطلبات أو فتح المتاجر أو الدعم الفني.',
        canonicalPath: '/contact'
      };
    }
    if (view.type === 'categories') {
      return {
        title: 'أقسام المنتجات الجديدة والمستعملة — SOUQVAB (سوقڤاب)',
        description: 'تصفح جميع أقسام سوقڤاب: الهواتف والإلكترونيات، الأزياء، الأثاث، السيارات والأجهزة المنزلية بالمغرب.',
        canonicalPath: '/categories'
      };
    }
    if (view.type === 'admin' || view.type === 'sell' || view.type === 'buyer-delivery' || view.type === 'seller-delivery') {
      return {
        title: 'SOUQVAB — لوحة التحكم',
        canonicalPath: '/',
        noindex: true
      };
    }

    return {
      title: 'SOUQVAB (سوقڤاب) — بيع وشراء الجديد والمستعمل في المغرب | افتح متجرك مجاناً',
      description:
        'منصة سوقڤاب المغربية الشاملة لبيع وشراء المنتجات الجديدة والمستعملة في جميع المدن (Neuf & Occasion Maroc). افتح متجرك مجاناً 100%، ادفع عمولة رمزية فقط عند البيع، مع الدفع عند الاستلام (COD) وضمان معاينة 48 ساعة.',
      canonicalPath: '/'
    };
  }, [view]);

  // Navigation Handler
  const handleNavigate = (viewType: any, targetSection?: string) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (viewType === 'admin') {
      const isUserAdmin = Boolean(checkIfUserIsAdmin(currentUser) || userRole === 'SUPER_ADMIN');
      if (isUserAdmin) {
        window.location.hash = 'admin';
        setView({ type: 'admin', initialSubTab: targetSection });
      } else {
        window.location.hash = '';
        setView({ type: 'home' });
      }
    } else if (viewType === 'home') {
      if (window.location.hash === '#admin') {
        window.history.pushState('', document.title, window.location.pathname + window.location.search);
      }
      setView({ type: 'home', initialSubTab: targetSection });
      if (targetSection && targetSection !== 'marketplace' && targetSection !== 'categories') {
        setTimeout(() => {
          const el = document.getElementById(targetSection);
          if (el) {
            const offset = 90;
            const bodyRect = document.body.getBoundingClientRect().top;
            const elementRect = el.getBoundingClientRect().top;
            const elementPosition = elementRect - bodyRect;
            const offsetPosition = elementPosition - offset;
            window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
          }
        }, 100);
      }
    } else if (viewType === 'sell') {
      trackLead('open_store_cta');
      if (currentUser) {
        setUserRole('VENDOR');
        setView({ type: 'sell', initialSubTab: targetSection || 'vendor-store' });
      } else {
        setPostAuthRedirect('sell');
        setAccountModalMode('signup');
        setIsAccountModalOpen(true);
      }
    } else if (viewType === 'saved') {
      setView({ type: 'saved' });
    } else {
      setView({ type: viewType });
    }
  };

  const handleAuthenticatedSuccess = async (user: any) => {
    setCurrentUser(user);
    const shouldRedirectToSell = postAuthRedirect === 'sell';
    setPostAuthRedirect(null);

    if (user) {
      let profile = null;
      try {
        profile = await fetchUserProfile(user.email);
      } catch {}

      if (user.email) {
        await syncSellerProjectsWithServer(user.email).catch(() => {});
      }
      refreshMarketplaceListings();

      if (checkIfUserIsAdmin(user, profile)) {
        setUserRole('SUPER_ADMIN');
        setAdminKey(user.email || 'aiwebcraft6@gmail.com', true);
        setView({ type: 'admin' });
        window.location.hash = 'admin';
      } else if (shouldRedirectToSell) {
        setUserRole('VENDOR');
        setView({ type: 'sell', initialSubTab: 'vendor-store' });
      } else {
        setUserRole('BUYER');
        setView({ type: 'home' });
      }
    } else {
      refreshMarketplaceListings();
      setUserRole('BUYER');
      setView({ type: 'home' });
    }
    setIsAccountModalOpen(false);
  };

  const handleOpenSellerCta = () => {
    trackLead('open_store_cta');
    if (currentUser) {
      setUserRole('VENDOR');
      setView({ type: 'sell', initialSubTab: 'vendor-store' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setPostAuthRedirect('sell');
      setAccountModalMode('signup');
      setIsAccountModalOpen(true);
    }
  };

  const handleOpenTrustPage = (page: TrustPageType) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setView({ type: page });
  };

  // PUBLIC / UNAUTHENTICATED VIEW (Supports Landing + Live Catalog, Public Product Details, and all 5 Trust Pages!)
  if (!currentUser) {
    return (
      <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F5F2EB]" dir={dir}>
        <SeoHead {...seoProps} />

        {isTrustPageType(view.type) ? (
          <>
            <TrustCompliancePage
              page={view.type}
              onNavigatePage={handleOpenTrustPage}
              onBackToMarketplace={() => handleNavigate('home')}
              onOpenSellerFlow={handleOpenSellerCta}
              isPublicShell={true}
              onOpenAuth={(isSignUp) => {
                setPostAuthRedirect(null);
                setAccountModalMode(isSignUp ? 'signup' : 'login');
                setIsAccountModalOpen(true);
              }}
            />
            <Footer
              onCategoryClick={(cat) => {
                handleFilterChange({ category: cat });
                handleNavigate('home', 'marketplace-catalog');
              }}
              onSellClick={handleOpenSellerCta}
              onContactAdmin={() => setIsContactAdminOpen(true)}
              onNavigateTrustPage={handleOpenTrustPage}
            />
          </>
        ) : view.type === 'project' ? (
          <>
            <header className="w-full px-4 sm:px-8 py-3 border-b border-[#E2DDD3] bg-[#F5F2EB]/95 backdrop-blur-md sticky top-0 z-40">
              <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavigate('home');
                  }}
                  className="flex items-center gap-2 text-[#2C2A26]"
                >
                  <PremiumLogo className="w-8 h-8 shrink-0" />
                  <span className="font-serif font-bold text-lg tracking-tight">
                    SOUQ<span className="text-[#D97706]">VAB</span>
                  </span>
                </a>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenSellerCta}
                    className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-[#2C2A26] rounded-xl text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {t('heroCtaOpenStore', 'افتح متجري مجاناً')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPostAuthRedirect(null);
                      setAccountModalMode('login');
                      setIsAccountModalOpen(true);
                    }}
                    className="px-3.5 py-2 bg-white border border-[#E2DDD3] rounded-xl text-xs font-semibold text-[#2C2A26] cursor-pointer whitespace-nowrap"
                  >
                    {t('landingSignIn')}
                  </button>
                </div>
              </div>
            </header>

            <ProjectDetails
              listing={view.listing}
              onBack={() => handleNavigate('home')}
              isSaved={Boolean(view.listing?.id && (savedIds || []).includes(view.listing.id))}
              onToggleSave={toggleSaveListing}
              onSelectStore={(sellerEmail) => {
                handleFilterChange({ sellerEmail });
                handleNavigate('home', 'marketplace-catalog');
              }}
            />

            <Footer
              onCategoryClick={(cat) => {
                handleFilterChange({ category: cat });
                handleNavigate('home', 'marketplace-catalog');
              }}
              onSellClick={handleOpenSellerCta}
              onContactAdmin={() => setIsContactAdminOpen(true)}
              onNavigateTrustPage={handleOpenTrustPage}
            />
          </>
        ) : view.type === 'buyer-delivery' ? (
          (() => {
            const orderObj = getOrderById(view.orderId);
            return (
              <>
                <div className="max-w-6xl mx-auto pt-8 pb-16 px-4 sm:px-6 lg:px-8">
                  {orderObj ? (
                    <BuyerDeliveryCenter
                      order={orderObj}
                      onBack={() => handleNavigate('home')}
                      onOrderUpdated={() => setView({ ...view })}
                    />
                  ) : (
                    <div className="text-center space-y-4 py-12">
                      <h2 className="font-serif font-bold text-2xl text-[#2C2A26]">{t('orderNotFoundTitle')}</h2>
                      <button onClick={() => handleNavigate('home')} className="px-4 py-2 bg-[#2C2A26] text-white rounded-xl cursor-pointer">
                        {t('backToMarketplace')}
                      </button>
                    </div>
                  )}
                </div>
                <Footer
                  onCategoryClick={(cat) => {
                    handleFilterChange({ category: cat });
                    handleNavigate('home', 'marketplace-catalog');
                  }}
                  onSellClick={handleOpenSellerCta}
                  onContactAdmin={() => setIsContactAdminOpen(true)}
                  onNavigateTrustPage={handleOpenTrustPage}
                />
              </>
            );
          })()
        ) : (
          <LandingPage
            onOpenAuth={(isSignUp) => {
              setPostAuthRedirect(null);
              setAccountModalMode(isSignUp ? 'signup' : 'login');
              setIsAccountModalOpen(true);
            }}
            onOpenSellerFlow={handleOpenSellerCta}
            onNavigateTrustPage={handleOpenTrustPage}
            listings={filteredListings}
            isFilteringLoading={isFilteringLoading}
            savedIds={savedIds}
            onToggleSave={toggleSaveListing}
            onViewDetails={(listing) => {
              window.scrollTo({ top: 0, behavior: 'smooth' });
              setView({ type: 'project', listing });
            }}
            onBuyNow={(listing) => setDirectBuyListing(listing)}
            filters={filters}
            onFilterChange={handleFilterChange}
            onResetFilters={resetFilters}
            categoriesWithCounts={categoriesWithCounts}
            activePrimaryTab={activePrimaryTab}
            onSelectPrimaryTab={handleSelectPrimaryTab}
            tabCounts={primaryTabCounts}
            buyerCity={buyerCity}
          />
        )}

        <Assistant />

        <ContactAdminModal
          isOpen={isContactAdminOpen}
          onClose={() => setIsContactAdminOpen(false)}
          userRole={userRole}
        />

        {directBuyListing && (
          <BuyModal
            listing={directBuyListing}
            isOpen={Boolean(directBuyListing)}
            onClose={() => setDirectBuyListing(null)}
            onOrderCreated={(order) => {
              setDirectBuyListing(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
              setView({ type: 'buyer-delivery', orderId: order.id });
            }}
          />
        )}

        <AccountModal
          isOpen={isAccountModalOpen}
          onClose={() => {
            setIsAccountModalOpen(false);
            setPostAuthRedirect(null);
          }}
          savedCount={savedIds.length}
          onViewSaved={() => handleNavigate('saved')}
          initialMode={accountModalMode}
          onAuthenticated={handleAuthenticatedSuccess}
          isRequired={false}
        />
      </div>
    );
  }

  return (
    <div
      className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F5F2EB] font-sans text-[#2C2A26] selection:bg-[#D6D1C7] selection:text-[#2C2A26] flex flex-col lg:flex-row"
      dir={dir}
    >
      <SeoHead {...seoProps} />

      {/* Vertical Sidebar Navigation */}
      <Navbar
        activeView={view.type}
        activeSubTab={(view as any).initialSubTab}
        userRole={userRole}
        onRoleChange={setUserRole}
        onNavigate={handleNavigate}
        savedCount={savedIds.length}
        onOpenAccountModal={() => setIsAccountModalOpen(true)}
        onContactAdmin={() => setIsContactAdminOpen(true)}
        language={language}
        onLanguageChange={setLanguage}
        filters={filters}
        onFilterChange={handleFilterChange}
        onResetFilters={resetFilters}
      />

      {/* Main Views Container */}
      <div className="flex-1 flex flex-col justify-between min-w-0">
        <main className="flex-1 m-0 p-0 -mt-[25px]" style={{ marginLeft: '0px', paddingLeft: '0px', marginTop: '-25px' }}>
          {/* HOME / MARKETPLACE VIEW */}
          {view.type === 'home' && (
            <>
              {/* 1. Hero Banner + Comprehensive Search Engine + Trust Badges */}
              <Hero
                onExploreClick={() => {
                  const el = document.getElementById('marketplace-catalog');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
                onOpenSellerFlow={handleOpenSellerCta}
                filters={filters}
                onFilterChange={handleFilterChange}
                categories={CATEGORIES_LIST.map((c) => c.id)}
              />

              {/* Marketplace Directory & Primary Sections */}
              <section className="w-full px-4 sm:px-6 lg:px-8 pt-2 pb-10 space-y-6 ml-0 mr-0 mb-0" id="marketplace">
                <CategoryNavigation
                  categories={categoriesWithCounts}
                  selectedCategory={filters.category}
                  onSelectCategory={(cat) => handleFilterChange({ category: cat })}
                  activeTab={activePrimaryTab}
                  onSelectTab={handleSelectPrimaryTab}
                  tabCounts={primaryTabCounts}
                  buyerCity={buyerCity}
                />

                {/* Main Filterable Catalog Grid */}
                <div className="w-full pt-4 border-t border-[#E2DDD3] space-y-3" id="marketplace-catalog">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-serif font-bold text-lg text-[#2C2A26]">
                      {filters.sellerEmail
                        ? `${t('storeCatalog')}: ${filters.sellerEmail}`
                        : activePrimaryTab === 'new'
                        ? t('newProducts')
                        : activePrimaryTab === 'most-viewed'
                        ? t('mostViewed')
                        : activePrimaryTab === 'latest'
                        ? t('latestListings')
                        : activePrimaryTab === 'near-city'
                        ? `${t('nearYourCity')} (${buyerCity || 'Casablanca'})`
                        : t('allMarketplaceProducts')}
                    </h2>
                    {(filters.search ||
                      filters.category !== 'All' ||
                      (filters.condition && filters.condition !== 'All') ||
                      (filters.city && filters.city !== 'All') ||
                      filters.sellerEmail ||
                      activePrimaryTab !== 'all') && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="px-3 py-1.5 bg-white border border-[#E2DDD3] hover:border-[#2C2A26] rounded-xl text-xs font-bold text-[#2C2A26] cursor-pointer"
                      >
                        {t('clearFilters')}
                      </button>
                    )}
                  </div>
                  <ListingGrid
                    listings={filteredListings}
                    isLoading={isFilteringLoading}
                    savedIds={savedIds}
                    onToggleSave={toggleSaveListing}
                    onViewDetails={(listing) => {
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                      setView({ type: 'project', listing });
                    }}
                    onBuyNow={(listing) => setDirectBuyListing(listing)}
                    onResetFilters={resetFilters}
                    activeFilterSummary={
                      [
                        filters.category !== 'All' ? translateCategory(filters.category) : '',
                        filters.condition && filters.condition !== 'All' ? translateCondition(filters.condition) : '',
                        filters.city && filters.city !== 'All' ? filters.city : '',
                        filters.sellerEmail ? `${t('sellerStoreLabel')}: ${filters.sellerEmail}` : ''
                      ]
                        .filter(Boolean)
                        .join(' • ') || undefined
                    }
                    onDeleteListing={isAdmin ? handleDeleteListing : undefined}
                    onSelectSeller={(email) => handleFilterChange({ sellerEmail: email })}
                  />
                </div>
              </section>
            </>
          )}

          {/* TRUST & COMPLIANCE PAGES */}
          {isTrustPageType(view.type) && (
            <div className="pt-8">
              <TrustCompliancePage
                page={view.type}
                onNavigatePage={handleOpenTrustPage}
                onBackToMarketplace={() => handleNavigate('home')}
                onOpenSellerFlow={handleOpenSellerCta}
              />
            </div>
          )}

          {/* SAVED FAVORITES VIEW */}
          {view.type === 'saved' && (
            <section className="w-full px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8 pb-16 space-y-6">
              <div className="border-b border-[#E2DDD3] pb-4 flex items-center justify-between">
                <div>
                  <h1 className="font-serif font-bold text-3xl text-[#2C2A26]">
                    {t('savedTitle')} ({savedIds.length})
                  </h1>
                  <p className="text-sm text-[#5D5A53]">{t('savedSubtitle')}</p>
                </div>

                <button
                  onClick={() => handleNavigate('home')}
                  className="px-4 py-2 bg-white border border-[#E2DDD3] rounded-xl text-xs font-semibold text-[#2C2A26] cursor-pointer"
                >
                  {t('exploreSouqvab')}
                </button>
              </div>

              <ListingGrid
                listings={filteredListings}
                isLoading={isFilteringLoading}
                savedIds={savedIds}
                onToggleSave={toggleSaveListing}
                onViewDetails={(listing) => {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                  setView({ type: 'project', listing });
                }}
                onBuyNow={(listing) => setDirectBuyListing(listing)}
                onResetFilters={() => handleNavigate('home')}
                onDeleteListing={isAdmin ? handleDeleteListing : undefined}
              />
            </section>
          )}

          {/* DYNAMIC PRODUCT DETAILS VIEW */}
          {view.type === 'project' && (
            <ProjectDetails
              listing={view.listing}
              onBack={() => handleNavigate('home', 'marketplace')}
              isSaved={Boolean(view.listing?.id && (savedIds || []).includes(view.listing.id))}
              onToggleSave={toggleSaveListing}
              onOpenBuyerDelivery={(orderId) => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
                setView({ type: 'buyer-delivery', orderId });
              }}
              onNavigateMessages={() => handleNavigate('buyer-messages')}
              onSelectStore={(sellerEmail) => {
                handleFilterChange({ sellerEmail });
                handleNavigate('home', 'marketplace-catalog');
              }}
            />
          )}

          {/* BUYER DELIVERY CENTER VIEW */}
          {view.type === 'buyer-delivery' &&
            (() => {
              const orderObj = getOrderById(view.orderId);
              if (!orderObj) {
                return (
                  <div className="max-w-4xl mx-auto pt-10 pb-16 text-center space-y-4">
                    <h2 className="font-serif font-bold text-2xl text-[#2C2A26]">{t('orderNotFoundTitle')}</h2>
                    <button onClick={() => handleNavigate('home')} className="px-4 py-2 bg-[#2C2A26] text-white rounded-xl cursor-pointer">
                      {t('backToMarketplace')}
                    </button>
                  </div>
                );
              }
              return (
                <div className="pt-6 lg:pt-8 px-4 sm:px-6 lg:px-8">
                  <BuyerDeliveryCenter
                    order={orderObj}
                    onBack={() => handleNavigate('home')}
                    onOrderUpdated={() => setView({ ...view })}
                  />
                </div>
              );
            })()}

          {/* SELLER DELIVERY CENTER VIEW */}
          {view.type === 'seller-delivery' &&
            (() => {
              const orderObj = getOrderById(view.orderId);
              if (!orderObj) {
                return (
                  <div className="max-w-4xl mx-auto pt-10 pb-16 text-center space-y-4">
                    <h2 className="font-serif font-bold text-2xl text-[#2C2A26]">{t('orderNotFoundTitle')}</h2>
                    <button onClick={() => handleNavigate('sell')} className="px-4 py-2 bg-[#2C2A26] text-white rounded-xl cursor-pointer">
                      {t('backToDashboard')}
                    </button>
                  </div>
                );
              }
              return (
                <div className="pt-6 lg:pt-8 px-4 sm:px-6 lg:px-8">
                  <SellerDeliveryCenter
                    order={orderObj}
                    onBack={() => handleNavigate('sell')}
                    onOrderUpdated={() => setView({ ...view })}
                  />
                </div>
              );
            })()}

          {/* SELL YOUR PROJECT VIEW */}
          {view.type === 'sell' && (
            <SellProject
              onBackToMarketplace={() => handleNavigate('home')}
              onViewPublicListing={(listing) => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
                setView({ type: 'project', listing });
              }}
              initialSubTab={view.initialSubTab}
              projectId={view.projectId}
            />
          )}

          {/* ADMIN DASHBOARD VIEW */}
          {view.type === 'admin' && (
            <AdminDashboard onBackToMarketplace={() => handleNavigate('home')} initialSubTab={view.initialSubTab} />
          )}

          {/* ON-DEMAND CUSTOM BUILDS VIEW */}
          {view.type === 'on-demand' && <OnDemandCustomPage onBackToMarketplace={() => handleNavigate('home')} />}

          {/* CUSTOM BUYER WORKSPACE VIEWS */}
          {view.type === 'categories' && (
            <CategoriesPage
              onSelectCategory={(cat) => handleFilterChange({ category: cat })}
              onNavigateHome={() => handleNavigate('home')}
            />
          )}

          {view.type === 'buyer-purchases' && <BuyerPurchasesPage />}

          {view.type === 'buyer-orders' && (
            <BuyerOrdersPage
              onOpenDelivery={(orderId) => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
                setView({ type: 'buyer-delivery', orderId });
              }}
            />
          )}

          {view.type === 'buyer-messages' && (
            <BuyerMessagesPage onNavigateHome={() => handleNavigate('home', 'marketplace')} userRole={userRole} />
          )}

          {view.type === 'buyer-account' && <BuyerAccountPage />}
        </main>

        {/* Footer */}
        <Footer
          onCategoryClick={(cat) => {
            handleNavigate('home', 'marketplace');
            handleFilterChange({ category: cat });
          }}
          onSellClick={handleOpenSellerCta}
          onAdminClick={() => handleNavigate('admin')}
          onContactAdmin={() => setIsContactAdminOpen(true)}
          onNavigateTrustPage={handleOpenTrustPage}
        />

        {/* AI Marketplace Concierge Chat Widget */}
        <Assistant />

        {/* Direct Contact Administration Modal */}
        <ContactAdminModal isOpen={isContactAdminOpen} onClose={() => setIsContactAdminOpen(false)} userRole={userRole} />

        {/* Direct Buy Modal from Marketplace Cards */}
        {directBuyListing && (
          <BuyModal
            listing={directBuyListing}
            isOpen={Boolean(directBuyListing)}
            onClose={() => setDirectBuyListing(null)}
            onOrderCreated={(order) => {
              setDirectBuyListing(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
              setView({ type: 'buyer-delivery', orderId: order.id });
            }}
          />
        )}

        {/* Account / Login Modal */}
        <AccountModal
          isOpen={isAccountModalOpen}
          onClose={() => {
            setIsAccountModalOpen(false);
            setPostAuthRedirect(null);
          }}
          savedCount={savedIds.length}
          onViewSaved={() => handleNavigate('saved')}
          initialMode={accountModalMode}
          onAuthenticated={handleAuthenticatedSuccess}
          isRequired={false}
        />
      </div>
    </div>
  );
}

export default App;

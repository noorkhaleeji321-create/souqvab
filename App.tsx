import React, { useState, useMemo, useEffect } from 'react';
import Navbar from './components/Navbar.js';
import Hero from './components/Hero.js';
import CategoryNavigation, { MarketplacePrimaryTab } from './components/CategoryNavigation.js';
import FilterPanel from './components/FilterPanel.js';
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
import { MOCK_LISTINGS, CATEGORIES_LIST } from './data/mockListings.js';
import { getApprovedSellerListings, getStoredSellerProjects, getDeletedListingIds, deleteSellerProject, addDeletedListingId, syncSellerProjectsWithServer } from './services/sellerStore.js';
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
import { Listing, FilterOptions, CategoryType, ViewState, Language } from './types.js';
import { isListingInCategory } from './utils/categoryUtils.js';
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

function App() {
  const [view, setView] = useState<ViewState>({ type: 'home' });
  const { language, setLanguage, t, dir, isRTL, translateCategory, translateCondition } = useTranslation();
  const [userRole, setUserRole] = useState<UserRole>('BUYER');
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [accountModalMode, setAccountModalMode] = useState<'login' | 'signup'>('login');
  const [isContactAdminOpen, setIsContactAdminOpen] = useState(false);
  const [directBuyListing, setDirectBuyListing] = useState<Listing | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [isFilteringLoading, setIsFilteringLoading] = useState(false);
  const [approvedSellerListings, setApprovedSellerListings] = useState<Listing[]>([]);
  const [supabaseListings, setSupabaseListings] = useState<Listing[]>([]);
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

  useEffect(() => {
    const handleOpenContactAdmin = () => setIsContactAdminOpen(true);
    const handleCityChanged = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (typeof detail === 'string' && detail.trim()) {
        setBuyerCity(detail.trim());
      }
    };
    const handleOpenSellerDashboard = () => {
      setUserRole('VENDOR');
      setView({ type: 'sell', initialSubTab: 'vendor-store' });
    };
    window.addEventListener('open-contact-admin', handleOpenContactAdmin);
    window.addEventListener('souqvab-city-changed', handleCityChanged);
    window.addEventListener('open-seller-dashboard', handleOpenSellerDashboard);
    return () => {
      window.removeEventListener('open-contact-admin', handleOpenContactAdmin);
      window.removeEventListener('souqvab-city-changed', handleCityChanged);
      window.removeEventListener('open-seller-dashboard', handleOpenSellerDashboard);
    };
  }, []);

  useEffect(() => {
    // Synchronize global commission rate from server for all sessions/browsers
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
  }, [view]);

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
    const uniqueSupabase = supabaseListings.filter((l) => !mockIds.has(l.id) && (l.status === 'approved' || l.status === 'For Sale' || l.status === 'Sold' || l.status === 'sold'));
    
    // Combine everything
    const merged = [...MOCK_LISTINGS, ...uniqueApproved, ...uniqueSupabase];
    
    // Ensure absolute uniqueness by ID, UUID, and Title/Price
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

  const handleFilterChange = (updated: Partial<FilterOptions>) => {
    setIsFilteringLoading(true);
    setFilters((prev) => ({ ...prev, ...updated }));
    setTimeout(() => setIsFilteringLoading(false), 150);
  };

  const handleSelectPrimaryTab = (tab: MarketplacePrimaryTab) => {
    setActivePrimaryTab(tab);
    setIsFilteringLoading(true);
    if (tab === 'all') {
      setFilters((prev) => ({
        ...prev,
        condition: 'All',
        sortBy: 'newest',
        city: 'All'
      }));
    } else if (tab === 'new') {
      setFilters((prev) => ({
        ...prev,
        condition: 'New',
        sortBy: 'newest',
        city: 'All'
      }));
    } else if (tab === 'most-viewed') {
      setFilters((prev) => ({
        ...prev,
        condition: 'All',
        sortBy: 'most-viewed',
        city: 'All'
      }));
    } else if (tab === 'latest') {
      setFilters((prev) => ({
        ...prev,
        condition: 'All',
        sortBy: 'newest',
        city: 'All'
      }));
    } else if (tab === 'near-city') {
      setFilters((prev) => ({
        ...prev,
        condition: 'All',
        sortBy: 'newest',
        city: buyerCity || 'Casablanca'
      }));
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
    return allPublicListings.filter((listing) => {
      if (!listing) return false;

      // Saved View Filter
      if (view.type === 'saved' && !(savedIds || []).includes(listing.id)) {
        return false;
      }

      // Search Query Match (Title, Description, Brand, City, Store)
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

      // Category Match
      if (filters.category !== 'All' && !isListingInCategory(listing, filters.category)) {
        return false;
      }

      // Condition Match
      if (filters.condition && filters.condition !== 'All') {
        const itemCondition = listing.condition || listing.data?.condition || 'New';
        if (itemCondition !== filters.condition) {
          return false;
        }
      }

      // City Match
      if (filters.city && filters.city !== 'All') {
        const itemCity = (listing.city || listing.data?.city || listing.seller?.location || '').toLowerCase();
        if (!itemCity.includes(filters.city.toLowerCase())) {
          return false;
        }
      }

      // Store / Seller Email Filter (exact email, store name, or slug match so stores stay isolated)
      if (filters.sellerEmail && filters.sellerEmail.trim()) {
        const target = filters.sellerEmail.toLowerCase().trim();
        const itemEmail = ((listing as any).ownerEmail || (listing as any).seller_email || listing.seller?.email || listing.data?.seller_email || '').toLowerCase().trim();
        const itemStore = (listing.storeName || listing.seller?.storeName || listing.seller?.name || '').toLowerCase().trim();
        const itemSlug = (listing.storeInfo?.storeSlug || listing.data?.storeInfo?.storeSlug || '').toLowerCase().trim();
        if (itemEmail !== target && itemStore !== target && itemSlug !== target) {
          return false;
        }
      }

      // Min Price
      if (filters.minPrice !== null && (listing.askingPrice || 0) < filters.minPrice) {
        return false;
      }

      // Max Price
      if (filters.maxPrice !== null && (listing.askingPrice || 0) > filters.maxPrice) {
        return false;
      }

      // Verified Sellers Only
      if (filters.verifiedOnly && !listing.seller?.verified) {
        return false;
      }

      return true;
    }).sort((a, b) => {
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

  // Dynamic Category Item Counts
  const categoriesWithCounts = useMemo(() => {
    return CATEGORIES_LIST.map((cat) => {
      if (cat.id === 'All') {
        return { id: cat.id as CategoryType, label: cat.name, count: allPublicListings.length };
      }
      const count = allPublicListings.filter((l) => isListingInCategory(l, cat.id)).length;
      return { id: cat.id as CategoryType, label: cat.name, count };
    });
  }, [allPublicListings]);

  // Dynamic Primary Tab Counts (All, New, Most Viewed, Latest, Near City)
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
      setView({ type: 'sell', initialSubTab: targetSection });
    } else if (viewType === 'saved') {
      setView({ type: 'saved' });
    } else {
      setView({ type: viewType });
    }
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F5F2EB]" dir={dir}>
          <LandingPage
            onOpenAuth={(isSignUp) => {
              setAccountModalMode(isSignUp ? 'signup' : 'login');
              setIsAccountModalOpen(true);
            }}
          />
          <AccountModal
            isOpen={isAccountModalOpen}
            onClose={() => setIsAccountModalOpen(false)}
            savedCount={savedIds.length}
            onViewSaved={() => handleNavigate('saved')}
            initialMode={accountModalMode}
            onAuthenticated={async (user) => {
              setCurrentUser(user);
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
            }}
            isRequired={true}
          />
        </div>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F5F2EB] font-sans text-[#2C2A26] selection:bg-[#D6D1C7] selection:text-[#2C2A26] flex flex-col lg:flex-row" dir={dir}>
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
              {/* 1. Hero Banner + Comprehensive Search Engine */}
              <Hero
                onExploreClick={() => {
                  const el = document.getElementById('marketplace-catalog');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
                filters={filters}
                onFilterChange={handleFilterChange}
                categories={CATEGORIES_LIST.map((c) => c.id)}
              />

              {/* Marketplace Directory & Primary Sections */}
              <section className="w-full px-4 sm:px-6 lg:px-8 pt-2 pb-10 space-y-6 ml-0 mr-0 mb-0" id="marketplace">
                {/* 2. Main Categories & Primary Sections */}
                <CategoryNavigation
                  categories={categoriesWithCounts}
                  selectedCategory={filters.category}
                  onSelectCategory={(cat) => handleFilterChange({ category: cat })}
                  activeTab={activePrimaryTab}
                  onSelectTab={handleSelectPrimaryTab}
                  tabCounts={primaryTabCounts}
                  buyerCity={buyerCity}
                />

                {/* Main Filterable Catalog Grid (The single authoritative catalog) */}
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
                    {(filters.search || filters.category !== 'All' || (filters.condition && filters.condition !== 'All') || (filters.city && filters.city !== 'All') || filters.sellerEmail || activePrimaryTab !== 'all') && (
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

          {/* SAVED FAVORITES VIEW */}
          {view.type === 'saved' && (
            <section className="w-full px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8 pb-16 space-y-6">
              <div className="border-b border-[#E2DDD3] pb-4 flex items-center justify-between">
                <div>
                  <h1 className="font-serif font-bold text-3xl text-[#2C2A26]">
                    {t('savedTitle')} ({savedIds.length})
                  </h1>
                  <p className="text-sm text-[#5D5A53]">
                    {t('savedSubtitle')}
                  </p>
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
          {view.type === 'buyer-delivery' && (() => {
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
          {view.type === 'seller-delivery' && (() => {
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
          <AdminDashboard
            onBackToMarketplace={() => handleNavigate('home')}
            initialSubTab={view.initialSubTab}
          />
        )}

        {/* ON-DEMAND CUSTOM BUILDS VIEW */}
        {view.type === 'on-demand' && (
          <OnDemandCustomPage
            onBackToMarketplace={() => handleNavigate('home')}
          />
        )}

        {/* CUSTOM BUYER WORKSPACE VIEWS */}
        {view.type === 'categories' && (
          <CategoriesPage
            onSelectCategory={(cat) => handleFilterChange({ category: cat })}
            onNavigateHome={() => handleNavigate('home')}
          />
        )}

        {view.type === 'buyer-purchases' && (
          <BuyerPurchasesPage />
        )}

        {view.type === 'buyer-orders' && (
          <BuyerOrdersPage
            onOpenDelivery={(orderId) => {
              window.scrollTo({ top: 0, behavior: 'smooth' });
              setView({ type: 'buyer-delivery', orderId });
            }}
          />
        )}

        {view.type === 'buyer-messages' && (
          <BuyerMessagesPage 
            onNavigateHome={() => handleNavigate('home', 'marketplace')} 
            userRole={userRole}
          />
        )}

        {view.type === 'buyer-account' && (
          <BuyerAccountPage />
        )}
      </main>

      {/* Footer */}
      <Footer
        onCategoryClick={(cat) => {
          handleNavigate('home', 'marketplace');
          handleFilterChange({ category: cat });
        }}
        onSellClick={() => handleNavigate('sell')}
        onAdminClick={() => handleNavigate('admin')}
        onContactAdmin={() => setIsContactAdminOpen(true)}
      />

      {/* AI Marketplace Concierge Chat Widget */}
      <Assistant />

      {/* Direct Contact Administration Modal */}
      <ContactAdminModal
        isOpen={isContactAdminOpen}
        onClose={() => setIsContactAdminOpen(false)}
        userRole={userRole}
      />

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
        onClose={() => setIsAccountModalOpen(false)}
        savedCount={savedIds.length}
        onViewSaved={() => handleNavigate('saved')}
        onAuthenticated={async (user) => {
          setCurrentUser(user);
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
        }}
        isRequired={!currentUser}
      />
      </div>
    </div>
  );
}

export default App;

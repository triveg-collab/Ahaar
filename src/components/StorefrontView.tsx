import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Sprout,
  Truck,
  X,
  AlertCircle,
} from 'lucide-react';
import { HERO_IMAGE_PATH } from '../data/seedCatalog.ts';
import { useStore } from '../context/StoreContext.tsx';
import { findApprovedDeliveryArea, formatINR } from '../lib/pricing.ts';
import { GoogleMark } from './AuthModal.tsx';
import { ProductCard } from './ProductCard.tsx';
import { ProductImage } from './ProductImage.tsx';

type SortOption = 'popular' | 'price_asc' | 'price_desc' | 'name_asc';
type AvailabilityFilter = 'all' | 'available' | 'unavailable';
type PolicyTab = 'freshness' | 'delivery' | 'privacy' | null;

interface StorefrontViewProps {
  onOpenAdmin?: () => void;
  onOpenOrders?: () => void;
}

export function StorefrontView({ onOpenAdmin, onOpenOrders }: StorefrontViewProps = {}) {
  const {
    categories,
    products,
    deliveryAreas,
    settings,
    loadingCatalog,
    catalogError,
    user,
    isAdmin,
    signingIn,
    authError,
    cartCount,
    setIsAuthModalOpen,
    signIn,
    signOutUser,
  } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('popular');

  const [areaCheckInput, setAreaCheckInput] = useState('');
  const [areaCheckSubmitted, setAreaCheckSubmitted] = useState<string | null>(null);
  const [activePolicy, setActivePolicy] = useState<PolicyTab>(null);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );

  const activeAreas = useMemo(
    () => deliveryAreas.filter((a) => a.isActive),
    [deliveryAreas],
  );

  const popularProducts = useMemo(
    () => products.filter((p) => p.isPopular && p.isAvailable && p.stockKg > 0).slice(0, 6),
    [products],
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesCat =
        selectedCategory === 'all' || p.categoryId === selectedCategory;
      const isAvail = p.isAvailable && p.stockKg > 0;
      const matchesAvail =
        availabilityFilter === 'all' ||
        (availabilityFilter === 'available' ? isAvail : !isAvail);
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.teluguName || '').toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q);
      return matchesCat && matchesAvail && matchesQuery;
    });

    return [...list].sort((a, b) => {
      const aAvail = a.isAvailable && a.stockKg > 0 ? 1 : 0;
      const bAvail = b.isAvailable && b.stockKg > 0 ? 1 : 0;
      if (aAvail !== bAvail && availabilityFilter === 'all') {
        return bAvail - aAvail;
      }
      if (sortBy === 'price_asc') return a.pricePerKg - b.pricePerKg;
      if (sortBy === 'price_desc') return b.pricePerKg - a.pricePerKg;
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      if (a.isPopular !== b.isPopular) return a.isPopular ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [products, searchQuery, selectedCategory, availabilityFilter, sortBy]);

  const checkedAreaMatch = useMemo(() => {
    if (!areaCheckSubmitted) return null;
    return findApprovedDeliveryArea(areaCheckSubmitted, deliveryAreas) || null;
  }, [areaCheckSubmitted, deliveryAreas]);

  const handleCheckArea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!areaCheckInput.trim()) return;
    setAreaCheckSubmitted(areaCheckInput.trim());
  };

  return (
    <div id="top">
      {/* Section 1: Hero Banner */}
      <section className="bg-[#F2F5F0] border-b border-[#E2E8DF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#1B6E3A] tracking-wide mb-3">
                Visakhapatnam Farm-to-Kitchen · {settings.deliveryTimingLabel} Delivery
              </p>
              <h1
                className="font-display font-bold text-[#142419] leading-[1.1] tracking-tight mb-5"
                style={{
                  fontSize: 'clamp(2.25rem, 4vw, 3.5rem)',
                  textWrap: 'balance',
                }}
              >
                Fresh Vegetables, Delivered to Your Doorstep
              </h1>
              <p className="text-base text-[#4A5D50] leading-relaxed max-w-xl mb-8">
                Hand-sorted morning harvest packed in breathable crates and delivered across{' '}
                {activeAreas.length} Visakhapatnam neighborhoods{' '}
                <strong className="font-semibold text-[#142419]">
                  {settings.deliveryTimingLabel}
                </strong>{' '}
                ({settings.deliveryWindow}).
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <a
                  href="#catalog"
                  className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#1B6E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#14532D] transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
                >
                  <span>Shop Now</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <a
                  href="#delivery"
                  className="inline-flex items-center gap-2 px-5 py-3.5 bg-white border border-[#E2E8DF] text-[#142419] text-sm font-semibold rounded-lg hover:border-[#1B6E3A] transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
                >
                  <span>Check Delivery Area</span>
                </a>
              </div>

              {/* Pricing line + Attractive AHAAR Member Google Sign-In Card */}
              <div className="mt-7 pt-5 border-t border-[#E2E8DF] space-y-4">
                <p className="text-xs text-[#4A5D50]">
                  Delivery from{' '}
                  <strong className="font-mono text-[#142419] tabular-nums">
                    {formatINR(settings.baseCharge)}
                  </strong>{' '}
                  up to {settings.baseWeightLimitKg} kg · Live daily market prices
                </p>

                <div className="bg-white border border-[#E2E8DF] rounded-xl p-4 shadow-xs">
                  {user ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {user.photoURL ? (
                          <img
                            src={user.photoURL}
                            alt={user.displayName || 'Account avatar'}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full border border-[#E2E8DF] object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#1B6E3A] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                            {(user.displayName || user.email || 'A').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#142419] truncate">
                            {user.displayName || 'AHAAR Member'}
                          </p>
                          <p className="text-[11px] text-[#4A5D50] truncate">
                            {user.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {onOpenOrders && (
                          <button
                            type="button"
                            onClick={onOpenOrders}
                            className="px-3 py-1.5 text-xs font-semibold text-[#142419] bg-[#FAFBF9] border border-[#E2E8DF] hover:border-[#1B6E3A] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          >
                            My Orders
                          </button>
                        )}
                        {isAdmin && onOpenAdmin && (
                          <button
                            type="button"
                            onClick={onOpenAdmin}
                            className="px-3 py-1.5 text-xs font-semibold text-[#1B6E3A] bg-[#F2F5F0] border border-[#1B6E3A]/30 hover:border-[#1B6E3A] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Open Admin Panel
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={signOutUser}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#993D2D] bg-white border border-[#E2E8DF] hover:border-[#993D2D] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#142419]">
                            AHAAR Express Member Access
                          </p>
                          <p className="text-[11px] text-[#4A5D50] mt-0.5">
                            Save your address, reorder favorites &amp; track deliveries
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={signingIn}
                            onClick={signIn}
                            className="inline-flex items-center justify-center gap-2.5 px-4 py-2 bg-[#142419] hover:bg-[#1B6E3A] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 min-h-[38px]"
                          >
                            <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
                              <GoogleMark />
                            </span>
                            <span>
                              {signingIn ? 'Signing in...' : 'Continue with Google'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsAuthModalOpen(true)}
                            className="px-2.5 py-2 text-xs font-medium text-[#4A5D50] hover:text-[#142419] underline underline-offset-4 whitespace-nowrap cursor-pointer"
                          >
                            Details
                          </button>
                        </div>
                      </div>

                      {authError && (
                        <div
                          role="alert"
                          className="p-2.5 bg-[#FDF4F2] border border-[#993D2D]/30 rounded-lg text-[11px] text-[#7A2B1E] flex items-start gap-2"
                        >
                          <AlertCircle className="w-3.5 h-3.5 text-[#993D2D] shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p>{authError}</p>
                            {typeof window !== 'undefined' && window.self !== window.top && (
                              <a
                                href={window.location.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-block font-semibold text-[#1B6E3A] underline underline-offset-4"
                              >
                                Open AHAAR in a new tab for Google Sign-In
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-[#E2E8DF] bg-white">
                <ProductImage
                  src={HERO_IMAGE_PATH}
                  alt="Fresh farm tomatoes, okra, spinach, brinjal, carrots, and coriander on a stone table"
                  title="AHAAR Morning Harvest"
                  className="lg:h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Popular Vegetables & Complete Searchable Catalog */}
      <section id="catalog" className="py-12 lg:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {catalogError && (
          <div className="mb-6 p-3.5 bg-[#F2F5F0] border border-[#E2E8DF] rounded-lg text-xs text-[#4A5D50]">
            {catalogError}
          </div>
        )}

        {/* Popular Picks Strip */}
        {popularProducts.length > 0 && (
          <div className="mb-14">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-medium text-[#1B6E3A] mb-1">
                  Kitchen Favorites
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#142419]">
                  Popular Vegetables Today
                </h2>
              </div>
              <p className="text-xs text-[#4A5D50]">
                Live prices synced from store inventory
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {popularProducts.slice(0, 3).map((product) => (
                <ProductCard key={`pop-${product.id}`} product={product} />
              ))}
            </div>
          </div>
        )}

        {/* Full Catalog Controls */}
        <div className="pt-8 border-t border-[#E2E8DF]">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-medium text-[#1B6E3A] mb-1">
                Complete Harvest Catalog
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#142419]">
                Browse All Fresh Produce
              </h2>
            </div>

            {/* Search + Sort + Availability */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative min-w-[240px]">
                <Search
                  className="w-4 h-4 text-[#4A5D50] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search English or Telugu name..."
                  aria-label="Search vegetables by name"
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#E2E8DF] rounded-lg text-[#142419] placeholder:text-[#4A5D50]/70 focus:outline-none focus:border-[#1B6E3A] min-h-[42px]"
                />
              </div>

              <select
                aria-label="Filter by availability"
                value={availabilityFilter}
                onChange={(e) => setAvailabilityFilter(e.target.value as AvailabilityFilter)}
                className="px-3.5 py-2.5 text-sm bg-white border border-[#E2E8DF] rounded-lg text-[#142419] focus:outline-none focus:border-[#1B6E3A] min-h-[42px]"
              >
                <option value="all">All Stock Status</option>
                <option value="available">In Stock Only</option>
                <option value="unavailable">Unavailable Only</option>
              </select>

              <select
                aria-label="Sort vegetables"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="px-3.5 py-2.5 text-sm bg-white border border-[#E2E8DF] rounded-lg text-[#142419] focus:outline-none focus:border-[#1B6E3A] min-h-[42px]"
              >
                <option value="popular">Sort: Popular</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="name_asc">Name: A to Z</option>
              </select>
            </div>
          </div>

          {/* Interactive Category Filter Bar */}
          <div
            role="tablist"
            aria-label="Product categories"
            className="flex flex-wrap items-center gap-2 mb-8"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'all'}
              onClick={() => setSelectedCategory('all')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
                selectedCategory === 'all'
                  ? 'bg-[#1B6E3A] text-white border-[#1B6E3A]'
                  : 'bg-white text-[#4A5D50] border-[#E2E8DF] hover:text-[#142419]'
              }`}
            >
              All Vegetables ({products.length})
            </button>
            {activeCategories.map((cat) => {
              const count = products.filter((p) => p.categoryId === cat.id).length;
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
                    isSelected
                      ? 'bg-[#1B6E3A] text-white border-[#1B6E3A]'
                      : 'bg-white text-[#4A5D50] border-[#E2E8DF] hover:text-[#142419]'
                  }`}
                >
                  {cat.name} ({count})
                </button>
              );
            })}
          </div>

          {/* Product Grid */}
          {loadingCatalog ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="bg-white border border-[#E2E8DF] rounded-xl h-96 animate-pulse"
                />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white border border-[#E2E8DF] rounded-xl p-12 text-center">
              <p className="font-display text-xl font-semibold text-[#142419] mb-2">
                No matching vegetables found
              </p>
              <p className="text-sm text-[#4A5D50] mb-6">
                Try clearing your search or switching to All Vegetables.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setAvailabilityFilter('all');
                }}
                className="px-5 py-2.5 bg-[#1B6E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#14532D] transition-colors cursor-pointer"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 3: Why Choose AHAAR & Delivery Information */}
      <section
        id="delivery"
        className="bg-[#F2F5F0] border-y border-[#E2E8DF] py-14 lg:py-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {/* Why Choose AHAAR */}
          <div>
            <p className="text-xs font-medium text-[#1B6E3A] mb-1">Why Choose AHAAR</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#142419] mb-8">
              Honest sourcing, transparent weights
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white border border-[#E2E8DF] rounded-xl p-6">
                <Sprout className="w-6 h-6 text-[#1B6E3A] mb-4" aria-hidden="true" />
                <h3 className="text-base font-semibold text-[#142419] mb-2">
                  Morning Farm Harvest
                </h3>
                <p className="text-sm text-[#4A5D50] leading-relaxed">
                  Vegetables are sourced directly from regional growers around Visakhapatnam and graded by hand before packing.
                </p>
              </div>
              <div className="bg-white border border-[#E2E8DF] rounded-xl p-6">
                <Truck className="w-6 h-6 text-[#1B6E3A] mb-4" aria-hidden="true" />
                <h3 className="text-base font-semibold text-[#142419] mb-2">
                  {settings.deliveryTimingLabel} Doorstep Slot
                </h3>
                <p className="text-sm text-[#4A5D50] leading-relaxed">
                  Every confirmed order arrives reliably {settings.deliveryTimingLabel.toLowerCase()} between {settings.deliveryWindow} in ventilated crates.
                </p>
              </div>
              <div className="bg-white border border-[#E2E8DF] rounded-xl p-6">
                <ShieldCheck className="w-6 h-6 text-[#1B6E3A] mb-4" aria-hidden="true" />
                <h3 className="text-base font-semibold text-[#142419] mb-2">
                  Live Pricing & Freshness Guarantee
                </h3>
                <p className="text-sm text-[#4A5D50] leading-relaxed">
                  Pay only for exact selected packs from 250 g to 2 kg or custom weights, with instant replacement for any quality issue.
                </p>
              </div>
            </div>
          </div>

          {/* Delivery Information & Approved Area Checker */}
          <div className="bg-white border border-[#E2E8DF] rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-5">
              <div>
                <p className="text-xs font-medium text-[#1B6E3A] mb-1">
                  Delivery Schedule & Charges
                </p>
                <h3 className="font-display text-2xl font-semibold text-[#142419]">
                  Simple, weight-based delivery
                </h3>
              </div>

              <div className="space-y-3 text-sm text-[#4A5D50]">
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#1B6E3A] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <span className="font-semibold text-[#142419]">
                      Delivery Timing: {settings.deliveryTimingLabel}
                    </span>
                    <p className="text-xs text-[#4A5D50] mt-0.5">
                      Window: {settings.deliveryWindow}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Truck className="w-4 h-4 text-[#1B6E3A] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <span className="font-semibold text-[#142419] font-mono tabular-nums">
                      {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg
                    </span>
                    <p className="text-xs text-[#4A5D50] mt-0.5 font-mono tabular-nums">
                      +{formatINR(settings.extraChargePerKg)} per extra kg above {settings.baseWeightLimitKg} kg
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-5 lg:border-l lg:border-[#E2E8DF] lg:pl-8">
              <div>
                <h4 className="text-base font-semibold text-[#142419] mb-1">
                  Approved Serviceable Neighborhoods ({activeAreas.length})
                </h4>
                <p className="text-xs text-[#4A5D50]">
                  Enter your neighborhood below or review our active Visakhapatnam delivery zones.
                </p>
              </div>

              <form onSubmit={handleCheckArea} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <MapPin
                    className="w-4 h-4 text-[#4A5D50] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={areaCheckInput}
                    onChange={(e) => {
                      setAreaCheckInput(e.target.value);
                      if (areaCheckSubmitted) setAreaCheckSubmitted(null);
                    }}
                    placeholder="Type neighborhood (e.g., MVP Colony)"
                    aria-label="Check delivery availability for your area"
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#FAFBF9] border border-[#E2E8DF] rounded-lg text-[#142419] focus:outline-none focus:border-[#1B6E3A] min-h-[42px]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#1B6E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#14532D] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
                >
                  Check Availability
                </button>
              </form>

              {areaCheckSubmitted && (
                <div
                  className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
                    checkedAreaMatch
                      ? 'bg-[#F2F5F0] border-[#1B6E3A]/30 text-[#142419]'
                      : 'bg-[#FDF4F2] border-[#993D2D]/30 text-[#7A2B1E]'
                  }`}
                >
                  {checkedAreaMatch ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#1B6E3A] shrink-0 mt-0.5" />
                      <span>
                        Yes! We deliver to <strong>{checkedAreaMatch.name}</strong> ({checkedAreaMatch.pincode || 'Visakhapatnam'}) —{' '}
                        <strong>{checkedAreaMatch.deliverySlot}</strong>.
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-4 h-4 text-[#993D2D] shrink-0 mt-0.5" />
                      <span>
                        Sorry, &ldquo;{areaCheckSubmitted}&rdquo; is not in our serviceable area list yet. Please choose one of the approved neighborhoods below.
                      </span>
                    </>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {activeAreas.map((area) => (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => {
                      setAreaCheckInput(area.name);
                      setAreaCheckSubmitted(area.name);
                    }}
                    className="text-left px-3 py-2 rounded-lg border border-[#E2E8DF] bg-[#FAFBF9] hover:border-[#1B6E3A] text-xs font-medium text-[#142419] transition-colors cursor-pointer truncate"
                  >
                    {area.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Customer Support & Footer */}
      <section id="support" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-white border border-[#E2E8DF] rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#1B6E3A] mb-1">Customer Support</p>
            <h2 className="font-display text-2xl font-semibold text-[#142419] mb-2">
              Questions about your order or freshness?
            </h2>
            <p className="text-sm text-[#4A5D50] leading-relaxed">
              Our Visakhapatnam dispatch team responds quickly on WhatsApp, phone, and email every day between 7:00 AM and 9:00 PM.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <a
              href={`tel:${(settings.supportPhone || '+91 891 255 0140').replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-2.5 px-4 py-3 rounded-lg border border-[#E2E8DF] bg-[#FAFBF9] hover:border-[#1B6E3A] text-sm font-medium text-[#142419]"
            >
              <Phone className="w-4 h-4 text-[#1B6E3A]" aria-hidden="true" />
              <span className="font-mono tabular-nums">
                {settings.supportPhone || '+91 891 255 0140'}
              </span>
            </a>
            <a
              href={`mailto:${settings.supportEmail || 'care@ahaarfresh.in'}`}
              className="inline-flex items-center gap-2.5 px-4 py-3 rounded-lg border border-[#E2E8DF] bg-[#FAFBF9] hover:border-[#1B6E3A] text-sm font-medium text-[#142419]"
            >
              <Mail className="w-4 h-4 text-[#1B6E3A]" aria-hidden="true" />
              <span>{settings.supportEmail || 'care@ahaarfresh.in'}</span>
            </a>
          </div>
        </div>
      </section>

      <footer
        className={`border-t border-[#E2E8DF] bg-white ${
          cartCount > 0 ? 'pb-20 sm:pb-20' : ''
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#4A5D50]">
          <div>
            <span className="font-display text-base font-bold text-[#142419] mr-3">
              AHAAR
            </span>
            <span>
              Fresh vegetables across 9 Visakhapatnam neighborhoods · © {new Date().getFullYear()}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => setActivePolicy('freshness')}
              className="hover:text-[#142419] underline underline-offset-4 cursor-pointer"
            >
              Freshness & Refund Policy
            </button>
            <button
              type="button"
              onClick={() => setActivePolicy('delivery')}
              className="hover:text-[#142419] underline underline-offset-4 cursor-pointer"
            >
              Delivery Terms
            </button>
            <button
              type="button"
              onClick={() => setActivePolicy('privacy')}
              className="hover:text-[#142419] underline underline-offset-4 cursor-pointer"
            >
              Privacy Policy
            </button>
          </div>
        </div>
      </footer>

      {/* Policy Modal */}
      {activePolicy && (
        <div
          className="fixed inset-0 z-50 bg-[#142419]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Store policy details"
        >
          <div className="bg-white border border-[#E2E8DF] rounded-xl max-w-lg w-full p-6 sm:p-8 shadow-xl">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h3 className="font-display text-xl font-semibold text-[#142419]">
                {activePolicy === 'freshness' && 'Freshness & Refund Policy'}
                {activePolicy === 'delivery' && 'Delivery Terms'}
                {activePolicy === 'privacy' && 'Privacy Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setActivePolicy(null)}
                aria-label="Close policy dialog"
                className="p-2 rounded-lg text-[#4A5D50] hover:bg-[#F2F5F0] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-sm text-[#4A5D50] leading-relaxed space-y-3">
              {activePolicy === 'freshness' && (
                <>
                  <p>
                    Every item delivered by AHAAR is inspected for freshness before dispatch. If any vegetable arrives damaged, wilted, or short in weight, contact us within 12 hours of delivery with your Order ID.
                  </p>
                  <p>
                    Verified quality issues receive an instant refund to your original Razorpay payment method or a replacement pack in the next evening slot.
                  </p>
                </>
              )}
              {activePolicy === 'delivery' && (
                <>
                  <p>
                    Orders confirmed before midnight are scheduled for{' '}
                    <strong className="text-[#142419]">{settings.deliveryTimingLabel}</strong> ({settings.deliveryWindow}) across our {activeAreas.length} approved Visakhapatnam neighborhoods.
                  </p>
                  <p>
                    Delivery and handling is {formatINR(settings.baseCharge)} for orders up to {settings.baseWeightLimitKg} kg, plus {formatINR(settings.extraChargePerKg)} per additional kg.
                  </p>
                </>
              )}
              {activePolicy === 'privacy' && (
                <>
                  <p>
                    AHAAR collects your name, phone number, and delivery address strictly to fulfill your vegetable deliveries and send WhatsApp order confirmations.
                  </p>
                  <p>
                    Online payments are processed through Razorpay and verified server-side. We never store card or UPI credentials.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

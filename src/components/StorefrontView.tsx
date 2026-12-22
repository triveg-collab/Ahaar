import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Sprout,
  Truck,
  X,
} from 'lucide-react';
import { HERO_IMAGE_PATH } from '../data/seedCatalog.ts';
import { useStore } from '../context/StoreContext.tsx';
import { ScrollReveal, useScrollMetrics } from '../hooks/useScrollReveal.tsx';
import {
  findApprovedDeliveryArea,
  formatINR,
} from '../lib/pricing.ts';
import { ProductCard } from './ProductCard.tsx';

type SortOption = 'popular' | 'price_asc' | 'price_desc' | 'name_asc';
type AvailabilityFilter = 'all' | 'available' | 'unavailable';
type PolicyTab = 'freshness' | 'delivery' | 'privacy' | null;

const SECONDARY_BACKDROP_PATH =
  '/src/assets/images/hero_fresh_vegetables_1797583355079.jpg';

const CATEGORY_IMAGE_MAP: Record<string, string> = {
  'daily-staples': '/src/assets/images/veg_tomato_basket_1797583354373.jpg',
  'leafy-greens': '/src/assets/images/veg_leafy_greens_1797583356719.jpg',
  'roots-tubers': '/src/assets/images/veg_roots_tubers_1797583355076.jpg',
  'gourds-beans': '/src/assets/images/veg_gourds_okra_1797583356804.jpg',
  'herbs-aromatics': '/src/assets/images/veg_aromatics_spices_1797583357148.jpg',
};

interface StorefrontViewProps {
  onOpenAdmin?: () => void;
  onOpenOrders?: () => void;
}

export function StorefrontView(_props: StorefrontViewProps = {}) {
  const {
    categories,
    products,
    deliveryAreas,
    settings,
    loadingCatalog,
    catalogError,
    cartCount,
  } = useStore();

  const { scrollY } = useScrollMetrics();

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

  const vegetableSlots = useMemo(() => {
    const slots = activeCategories.map((cat) => {
      const catProducts = products.filter((p) => p.categoryId === cat.id);
      const inStockCount = catProducts.filter((p) => p.isAvailable && p.stockKg > 0).length;
      const sampleNames = catProducts
        .slice(0, 3)
        .map((p) => p.name.split(' (')[0])
        .join(', ');
      return {
        id: cat.id,
        title: cat.name,
        subtitle: sampleNames || cat.description || 'Farm-fresh daily picks',
        count: catProducts.length,
        inStockCount,
        imageUrl:
          CATEGORY_IMAGE_MAP[cat.id] ||
          catProducts[0]?.imageUrl ||
          HERO_IMAGE_PATH,
      };
    });

    const totalInStock = products.filter((p) => p.isAvailable && p.stockKg > 0).length;
    slots.push({
      id: 'all',
      title: 'Complete Market Basket',
      subtitle: 'All daily essentials, greens, gourds, roots & spices',
      count: products.length,
      inStockCount: totalInStock,
      imageUrl: HERO_IMAGE_PATH,
    });

    return slots;
  }, [activeCategories, products]);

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

  const heroParallaxY = Math.min(scrollY * 0.24, 130);
  const heroScale = 1.02 + Math.min(scrollY / 2800, 0.08);
  const secondaryParallaxY = Math.min(Math.max((scrollY - 650) * 0.14, -40), 65);

  const handleSelectSlot = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setSearchQuery('');
    setAvailabilityFilter('all');
    requestAnimationFrame(() => {
      const el = document.getElementById('catalog');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  const handleCheckArea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!areaCheckInput.trim()) return;
    setAreaCheckSubmitted(areaCheckInput.trim());
  };

  return (
    <div id="top" className="overflow-x-clip">
      {/* Section 1: Cinematic Full-Bleed Realistic Photographic Hero */}
      <section className="relative min-h-[580px] lg:min-h-[680px] flex items-end lg:items-center overflow-hidden bg-[#0B160F]">
        {/* Layered Realistic Parallax + Ambient Ken Burns Backdrop */}
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(0, ${heroParallaxY}px, 0) scale(${heroScale})`,
          }}
          className="absolute inset-0 will-change-transform"
        >
          <img
            src={HERO_IMAGE_PATH}
            alt="Fresh Indian vegetables in woven bamboo baskets and wooden crates with morning sunlight"
            referrerPolicy="no-referrer"
            className="animate-ken-burns w-full h-full object-cover object-center"
          />
        </div>

        {/* Multi-layer Realistic Atmospheric Lighting & Contrast Scrims */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_78%_28%,rgba(255,228,176,0.2)_0%,rgba(255,228,176,0)_54%)] pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#08120C]/92 via-[#08120C]/64 to-[#08120C]/16"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#08120C]/85 via-transparent to-[#08120C]/32"
        />

        {/* Hero Foreground Content */}
        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="max-w-2xl">
            <p className="animate-hero-up text-[11px] sm:text-xs font-semibold uppercase tracking-[0.14em] text-[#A7E0B8] mb-4">
              Visakhapatnam Morning Harvest · {activeAreas.length} Serviceable Areas
            </p>

            <h1
              className="animate-hero-up-delay-1 font-display font-bold text-white leading-[1.03] tracking-[-0.02em] mb-5"
              style={{
                fontSize: 'clamp(2.5rem, 4.9vw, 4.15rem)',
                textWrap: 'balance',
              }}
            >
              Farm-Fresh Vegetables, Delivered Tomorrow Evening
            </h1>

            <p className="animate-hero-up-delay-2 text-base sm:text-[17px] text-white/85 leading-relaxed max-w-xl mb-8">
              Hand-sorted local produce weighed to the gram, packed in breathable crates, and brought directly from Visakhapatnam morning markets to your kitchen.
            </p>

            <div className="animate-hero-up-delay-2 flex flex-wrap items-center gap-3.5 mb-11">
              <a
                href="#catalog"
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#1B6E3A] text-white text-sm font-semibold rounded-xl hover:bg-[#228648] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 min-h-[48px] shadow-[0_14px_30px_-10px_rgba(0,0,0,0.65)]"
              >
                <span>Shop Fresh Produce</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
              <a
                href="#collections"
                className="inline-flex items-center gap-2 px-5 py-3.5 bg-white/10 backdrop-blur-md border border-white/25 text-white text-sm font-semibold rounded-xl hover:bg-white/20 transition-all whitespace-nowrap shrink-0 min-h-[48px]"
              >
                <span>Explore Harvest Slots</span>
              </a>
            </div>

            {/* Clean Atmospheric Delivery Promise Strip */}
            <div className="animate-hero-card inline-flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8 bg-[#09150E]/75 backdrop-blur-md border border-white/15 rounded-2xl px-5 py-4 shadow-[0_20px_44px_-20px_rgba(0,0,0,0.6)]">
              <div className="flex items-start gap-3">
                <CalendarClock
                  className="w-5 h-5 text-[#A7E0B8] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A7E0B8]">
                    Delivery Window
                  </span>
                  <span className="font-display text-base sm:text-lg font-semibold text-white leading-tight block mt-0.5">
                    {settings.deliveryTimingLabel}
                  </span>
                  <span className="font-mono text-xs sm:text-sm text-white/95 tabular-nums font-semibold">
                    {settings.deliveryWindow}
                  </span>
                </div>
              </div>

              <div className="hidden sm:block w-px h-11 bg-white/16" aria-hidden="true" />

              <div className="flex items-start gap-3">
                <Truck
                  className="w-5 h-5 text-[#A7E0B8] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A7E0B8]">
                    Weight-Based Handling
                  </span>
                  <span className="font-mono text-sm sm:text-base font-semibold text-white tabular-nums block mt-0.5">
                    {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg
                  </span>
                  <span className="font-mono text-xs text-white/80 tabular-nums">
                    +{formatINR(settings.extraChargePerKg)} per extra kg
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Curated Vegetable Slots / Categories */}
      <section
        id="collections"
        className="py-16 lg:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
      >
        <ScrollReveal>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 pb-5 border-b border-[#E2E8DF]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1B6E3A] mb-1.5">
                Curated Vegetable Slots
              </p>
              <h2 className="font-display text-2xl sm:text-[34px] font-semibold text-[#142419] leading-tight">
                Shop by Fresh Harvest Section
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#4A5D50] max-w-xs sm:text-right">
              Select packs from 250 g, 500 g, 750 g, 1 kg, 2 kg, or custom weight
            </p>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {vegetableSlots.map((slot, idx) => {
            const isSelected = selectedCategory === slot.id;
            return (
              <ScrollReveal key={slot.id} delayMs={Math.min((idx % 3) * 65, 160)}>
                <button
                  type="button"
                  onClick={() => handleSelectSlot(slot.id)}
                  className={`group relative w-full text-left aspect-[16/10] rounded-2xl overflow-hidden bg-[#142419] cursor-pointer transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_38px_-16px_rgba(14,27,18,0.38)] ${
                    isSelected ? 'ring-2 ring-[#1B6E3A] ring-offset-2' : ''
                  }`}
                >
                  <img
                    src={slot.imageUrl}
                    alt={`${slot.title} fresh vegetables`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.06]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#09130D]/90 via-[#09130D]/38 to-transparent"
                  />

                  <div className="absolute inset-x-0 bottom-0 p-5 flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#A7E0B8] mb-1">
                        {slot.inStockCount} in stock · {slot.count} items
                      </p>
                      <h3 className="font-display text-xl font-semibold text-white leading-tight">
                        {slot.title}
                      </h3>
                      <p className="text-xs text-white/80 line-clamp-1 mt-1">
                        {slot.subtitle}
                      </p>
                    </div>
                    <span className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-sm border border-white/25 text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:translate-x-1">
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </div>
                </button>
              </ScrollReveal>
            );
          })}
        </div>
      </section>

      {/* Section 3: Popular Vegetables & Complete Searchable Catalog */}
      <section
        id="catalog"
        className="py-14 lg:py-18 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 border-t border-[#E2E8DF]"
      >
        {catalogError && (
          <div className="mb-6 p-3.5 bg-[#F2F5F0] border border-[#E2E8DF] rounded-xl text-xs text-[#4A5D50]">
            {catalogError}
          </div>
        )}

        {/* Popular Picks Strip */}
        {popularProducts.length > 0 && selectedCategory === 'all' && !searchQuery && (
          <div className="mb-16">
            <ScrollReveal>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1B6E3A] mb-1.5">
                    Kitchen Favorites
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#142419]">
                    Popular Vegetables Today
                  </h2>
                </div>
                <p className="text-xs text-[#4A5D50]">
                  Handpicked daily essentials · Live inventory
                </p>
              </div>
            </ScrollReveal>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {popularProducts.slice(0, 3).map((product, idx) => (
                <ScrollReveal key={`pop-${product.id}`} delayMs={idx * 70}>
                  <ProductCard product={product} />
                </ScrollReveal>
              ))}
            </div>
          </div>
        )}

        {/* Full Catalog Controls */}
        <div
          className={
            popularProducts.length > 0 && selectedCategory === 'all' && !searchQuery
              ? 'pt-12 border-t border-[#E2E8DF]'
              : ''
          }
        >
          <ScrollReveal>
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1B6E3A] mb-1.5">
                  Complete Harvest Catalog
                </p>
                <h2 className="font-display text-2xl sm:text-[34px] font-semibold text-[#142419] leading-tight">
                  Browse All Fresh Produce
                </h2>
              </div>

              {/* Unified Search + Filter Toolbar */}
              <div className="bg-white border border-[#E2E8DF] rounded-xl p-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 shadow-[0_8px_24px_-18px_rgba(20,36,25,0.2)]">
                <div className="relative min-w-[230px] flex-1">
                  <Search
                    className="w-4 h-4 text-[#4A5D50] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search English or Telugu name..."
                    aria-label="Search vegetables by name"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-transparent rounded-lg text-[#142419] placeholder:text-[#4A5D50]/70 focus:outline-none focus:bg-[#FAFBF9] min-h-[38px]"
                  />
                </div>

                <div className="hidden sm:block w-px h-6 bg-[#E2E8DF]" aria-hidden="true" />

                <select
                  aria-label="Filter by availability"
                  value={availabilityFilter}
                  onChange={(e) =>
                    setAvailabilityFilter(e.target.value as AvailabilityFilter)
                  }
                  className="px-3 py-2 text-sm bg-transparent rounded-lg text-[#142419] focus:outline-none focus:bg-[#FAFBF9] min-h-[38px] cursor-pointer"
                >
                  <option value="all">All Stock</option>
                  <option value="available">In Stock Only</option>
                  <option value="unavailable">Unavailable</option>
                </select>

                <div className="hidden sm:block w-px h-6 bg-[#E2E8DF]" aria-hidden="true" />

                <select
                  aria-label="Sort vegetables"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="px-3 py-2 text-sm bg-transparent rounded-lg text-[#142419] focus:outline-none focus:bg-[#FAFBF9] min-h-[38px] cursor-pointer"
                >
                  <option value="popular">Sort: Popular</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="name_asc">Name: A to Z</option>
                </select>
              </div>
            </div>

            {/* Horizontally Scrollable Segmented Category Tabs */}
            <div
              role="tablist"
              aria-label="Product categories"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 mb-8 border-b border-[#E2E8DF]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedCategory === 'all'}
                onClick={() => setSelectedCategory('all')}
                className={`relative px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 -mb-[9px] ${
                  selectedCategory === 'all'
                    ? 'text-[#142419] border-[#1B6E3A]'
                    : 'text-[#4A5D50] border-transparent hover:text-[#142419]'
                }`}
              >
                All Vegetables{' '}
                <span className="font-mono text-[11px] opacity-70 tabular-nums ml-1">
                  {products.length}
                </span>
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
                    className={`relative px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 -mb-[9px] ${
                      isSelected
                        ? 'text-[#142419] border-[#1B6E3A]'
                        : 'text-[#4A5D50] border-transparent hover:text-[#142419]'
                    }`}
                  >
                    {cat.name}{' '}
                    <span className="font-mono text-[11px] opacity-70 tabular-nums ml-1">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </ScrollReveal>

          {/* Product Grid */}
          {loadingCatalog ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="bg-white border border-[#E2E8DF] rounded-2xl overflow-hidden animate-pulse"
                >
                  <div className="aspect-[4/3] bg-[#F2F5F0]" />
                  <div className="p-5 space-y-3">
                    <div className="h-3 w-24 bg-[#F2F5F0] rounded" />
                    <div className="h-5 w-44 bg-[#F2F5F0] rounded" />
                    <div className="h-3 w-full bg-[#F2F5F0] rounded" />
                    <div className="h-10 w-full bg-[#F2F5F0] rounded-lg mt-4" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white border border-[#E2E8DF] rounded-2xl p-12 text-center">
              <p className="font-display text-xl font-semibold text-[#142419] mb-2">
                No matching vegetables found
              </p>
              <p className="text-sm text-[#4A5D50] mb-6">
                Try clearing your search or switching back to All Vegetables.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setAvailabilityFilter('all');
                }}
                className="px-5 py-2.5 bg-[#1B6E3A] text-white text-sm font-semibold rounded-xl hover:bg-[#14532D] transition-colors cursor-pointer"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map((product, idx) => (
                <ScrollReveal
                  key={product.id}
                  delayMs={Math.min((idx % 3) * 65, 180)}
                >
                  <ProductCard product={product} />
                </ScrollReveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 4: Editorial Photographic Delivery Timing Banner */}
      <section className="relative overflow-hidden bg-[#0E1B12] py-16 lg:py-24 my-8">
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(0, ${secondaryParallaxY}px, 0) scale(1.08)`,
          }}
          className="absolute inset-0 will-change-transform"
        >
          <img
            src={SECONDARY_BACKDROP_PATH}
            alt="Morning vegetable harvest packed for evening delivery"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#08120C]/94 via-[#08120C]/82 to-[#08120C]/68"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-7 space-y-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A7E0B8] flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Scheduled Evening Dispatch</span>
                </p>
                <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.08]">
                  {settings.deliveryTimingLabel},{' '}
                  <span className="font-mono text-[#A7E0B8] tabular-nums whitespace-nowrap text-[0.88em]">
                    {settings.deliveryWindow}
                  </span>
                </h2>
                <p className="text-sm sm:text-base text-white/82 leading-relaxed max-w-xl">
                  Every order confirmed today is picked fresh from morning growers, weighed to the gram, packed in breathable crates, and delivered across {activeAreas.length} Visakhapatnam neighborhoods tomorrow evening.
                </p>
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <a
                    href="#delivery"
                    className="inline-flex items-center gap-2 px-5 py-3 bg-white text-[#142419] text-sm font-semibold rounded-xl hover:bg-[#F2F5F0] transition-colors"
                  >
                    <MapPin className="w-4 h-4 text-[#1B6E3A]" aria-hidden="true" />
                    <span>Check Serviceable Areas</span>
                  </a>
                  <a
                    href="#catalog"
                    className="inline-flex items-center gap-2 px-5 py-3 bg-white/10 backdrop-blur-md border border-white/25 text-white text-sm font-semibold rounded-xl hover:bg-white/20 transition-colors"
                  >
                    <span>Build Your Basket</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="bg-[#0B1710]/78 backdrop-blur-md border border-white/16 rounded-2xl p-6 sm:p-7 divide-y divide-white/12">
                  <div className="pb-4 flex items-baseline justify-between gap-4">
                    <span className="text-xs font-medium text-white/75">
                      Base Handling (up to {settings.baseWeightLimitKg} kg)
                    </span>
                    <span className="font-mono text-2xl font-semibold text-white tabular-nums">
                      {formatINR(settings.baseCharge)}
                    </span>
                  </div>
                  <div className="py-4 flex items-baseline justify-between gap-4">
                    <span className="text-xs font-medium text-white/75">
                      Each Additional Kilogram
                    </span>
                    <span className="font-mono text-xl font-semibold text-[#A7E0B8] tabular-nums">
                      +{formatINR(settings.extraChargePerKg)}
                    </span>
                  </div>
                  <div className="pt-4 flex items-baseline justify-between gap-4">
                    <span className="text-xs font-medium text-white/75">
                      Payment Method
                    </span>
                    <span className="text-sm font-semibold text-white">
                      Pay on Delivery (Cash / UPI)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Section 5: Why Choose AHAAR & Approved Neighborhood Checker */}
      <section
        id="delivery"
        className="bg-[#F4F7F2] border-y border-[#E2E8DF] py-16 lg:py-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div>
            <ScrollReveal>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1B6E3A] mb-1.5">
                Why Choose AHAAR
              </p>
              <h2 className="font-display text-2xl sm:text-[34px] font-semibold text-[#142419] mb-10 leading-tight">
                Honest sourcing, transparent weights
              </h2>
            </ScrollReveal>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10">
              <ScrollReveal delayMs={0}>
                <div className="pt-6 border-t border-[#CBD6C7]">
                  <Sprout className="w-5 h-5 text-[#1B6E3A] mb-4" aria-hidden="true" />
                  <h3 className="text-base font-semibold text-[#142419] mb-2">
                    Morning Farm Harvest
                  </h3>
                  <p className="text-sm text-[#4A5D50] leading-relaxed">
                    Vegetables are sourced directly from regional growers around Visakhapatnam and graded by hand before packing.
                  </p>
                </div>
              </ScrollReveal>

              <ScrollReveal delayMs={80}>
                <div className="pt-6 border-t border-[#CBD6C7]">
                  <Truck className="w-5 h-5 text-[#1B6E3A] mb-4" aria-hidden="true" />
                  <h3 className="text-base font-semibold text-[#142419] mb-2">
                    {settings.deliveryTimingLabel} ({settings.deliveryWindow})
                  </h3>
                  <p className="text-sm text-[#4A5D50] leading-relaxed">
                    Every confirmed order arrives reliably {settings.deliveryTimingLabel.toLowerCase()} between {settings.deliveryWindow} in ventilated crates.
                  </p>
                </div>
              </ScrollReveal>

              <ScrollReveal delayMs={160}>
                <div className="pt-6 border-t border-[#CBD6C7]">
                  <ShieldCheck
                    className="w-5 h-5 text-[#1B6E3A] mb-4"
                    aria-hidden="true"
                  />
                  <h3 className="text-base font-semibold text-[#142419] mb-2">
                    Live Pricing &amp; Freshness Guarantee
                  </h3>
                  <p className="text-sm text-[#4A5D50] leading-relaxed">
                    Pay only for exact selected packs from 250 g to 2 kg or custom weights, with instant replacement for any quality issue.
                  </p>
                </div>
              </ScrollReveal>
            </div>
          </div>

          {/* Delivery Information & Approved Area Checker */}
          <ScrollReveal variant="scale">
            <div className="bg-white border border-[#E2E8DF] rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-5 space-y-5">
                <div>
                  <p className="text-xs font-medium text-[#1B6E3A] mb-1">
                    Serviceable Zones
                  </p>
                  <h3 className="font-display text-2xl font-semibold text-[#142419]">
                    {settings.deliveryTimingLabel} · {settings.deliveryWindow}
                  </h3>
                </div>

                <div className="space-y-3 text-sm text-[#4A5D50]">
                  <div className="flex items-start gap-3">
                    <Clock
                      className="w-4 h-4 text-[#1B6E3A] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <span className="font-semibold text-[#142419]">
                        Window: {settings.deliveryWindow}
                      </span>
                      <p className="text-xs text-[#4A5D50] mt-0.5">
                        Scheduled for {settings.deliveryTimingLabel} doorstep arrival
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Truck
                      className="w-4 h-4 text-[#1B6E3A] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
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
                    Enter your neighborhood below or select one of our active Visakhapatnam delivery zones.
                  </p>
                </div>

                <form
                  onSubmit={handleCheckArea}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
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
                          <strong>
                            {checkedAreaMatch.deliverySlot} ({settings.deliveryWindow})
                          </strong>.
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
          </ScrollReveal>
        </div>
      </section>

      {/* Section 6: Flagship 4-Column Editorial Footer */}
      <footer
        id="support"
        className={`bg-[#0E1B12] text-white/80 ${
          cartCount > 0 ? 'pb-28 sm:pb-28' : ''
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-white/12">
            {/* Column 1: Brand Story */}
            <div className="lg:col-span-4 space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[#1B6E3A] flex items-center justify-center shrink-0">
                  <Sprout className="w-4 h-4 text-white" aria-hidden="true" />
                </span>
                <span className="font-display text-2xl font-bold tracking-tight text-white">
                  AHAAR
                </span>
              </div>
              <p className="text-sm text-white/70 leading-relaxed max-w-sm">
                Morning-harvested fresh vegetables from regional Visakhapatnam growers, graded by hand and delivered to your doorstep every evening.
              </p>
              <p className="text-xs font-mono text-[#A7E0B8] tabular-nums">
                {settings.deliveryTimingLabel} · {settings.deliveryWindow}
              </p>
            </div>

            {/* Column 2: Shop & Explore */}
            <div className="lg:col-span-2 space-y-3.5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-white">
                Shop
              </h3>
              <ul className="space-y-2.5 text-sm text-white/70">
                <li>
                  <a href="#collections" className="hover:text-white transition-colors">
                    Vegetable Slots
                  </a>
                </li>
                <li>
                  <a href="#catalog" className="hover:text-white transition-colors">
                    All Produce
                  </a>
                </li>
                <li>
                  <a href="#delivery" className="hover:text-white transition-colors">
                    Delivery Zones
                  </a>
                </li>
                {_props.onOpenOrders && (
                  <li>
                    <button
                      type="button"
                      onClick={_props.onOpenOrders}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      My Orders
                    </button>
                  </li>
                )}
              </ul>
            </div>

            {/* Column 3: Delivery & Policies */}
            <div className="lg:col-span-3 space-y-3.5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-white">
                Delivery &amp; Policies
              </h3>
              <p className="text-xs text-white/65 leading-relaxed font-mono tabular-nums">
                {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg · +{formatINR(settings.extraChargePerKg)}/kg extra
              </p>
              <ul className="space-y-2.5 text-sm text-white/70 pt-1">
                <li>
                  <button
                    type="button"
                    onClick={() => setActivePolicy('freshness')}
                    className="hover:text-white transition-colors cursor-pointer text-left"
                  >
                    Freshness &amp; Refund Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActivePolicy('delivery')}
                    className="hover:text-white transition-colors cursor-pointer text-left"
                  >
                    Delivery Terms
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActivePolicy('privacy')}
                    className="hover:text-white transition-colors cursor-pointer text-left"
                  >
                    Privacy Policy
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 4: Customer Support */}
            <div className="lg:col-span-3 space-y-3.5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-white">
                Customer Support
              </h3>
              <p className="text-xs text-white/65 leading-relaxed">
                Daily dispatch desk open 7:00 AM – 10:00 PM across {activeAreas.length} Visakhapatnam neighborhoods.
              </p>
              <div className="space-y-2.5 pt-1 text-sm">
                <a
                  href={`tel:${(settings.supportPhone || '+91 891 255 0140').replace(/\s+/g, '')}`}
                  className="flex items-center gap-2.5 text-white/85 hover:text-[#A7E0B8] transition-colors"
                >
                  <Phone className="w-4 h-4 text-[#A7E0B8] shrink-0" aria-hidden="true" />
                  <span className="font-mono tabular-nums">
                    {settings.supportPhone || '+91 891 255 0140'}
                  </span>
                </a>
                <a
                  href={`mailto:${settings.supportEmail || 'care@ahaarfresh.in'}`}
                  className="flex items-center gap-2.5 text-white/85 hover:text-[#A7E0B8] transition-colors"
                >
                  <Mail className="w-4 h-4 text-[#A7E0B8] shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {settings.supportEmail || 'care@ahaarfresh.in'}
                  </span>
                </a>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-white/55">
            <span>
              © {new Date().getFullYear()} AHAAR Fresh Vegetables · Visakhapatnam, Andhra Pradesh
            </span>
            <span>Pay on Delivery (Cash or UPI) · 12-hour freshness guarantee</span>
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
                    Verified quality issues receive an immediate replacement pack in the next evening slot or a prompt refund adjustment.
                  </p>
                </>
              )}
              {activePolicy === 'delivery' && (
                <>
                  <p>
                    Orders confirmed before midnight are scheduled for{' '}
                    <strong className="text-[#142419]">
                      {settings.deliveryTimingLabel} ({settings.deliveryWindow})
                    </strong>{' '}
                    across our {activeAreas.length} approved Visakhapatnam neighborhoods.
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
                    Your contact details are never sold or shared with third-party marketers.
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

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  Sprout,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import {
  ALL_ANDHRA_RECIPES,
  ANDHRA_RECIPES_BY_PRODUCT_ID,
  FEATURED_RECIPE_PRODUCT_IDS,
  type AndhraRecipe,
} from '../data/andhraRecipes.ts';
import { HERO_IMAGE_PATH, PRODUCT_FRESH_IMAGE_BY_ID } from '../data/seedCatalog.ts';
import { formatINR } from '../lib/pricing.ts';
import type { Product } from '../types/ahar.ts';
import { BudgetBasketModal } from './BudgetBasketModal.tsx';
import { HarvestTimeline } from './HarvestTimeline.tsx';
import { SearchBarIdleAnimation } from './IdlePixelCanvas.tsx';
import { ProductCard } from './ProductCard.tsx';
import { ProductImage } from './ProductImage.tsx';
import { RecipeModal } from './RecipeModal.tsx';

type SortOption = 'popular' | 'price-asc' | 'price-desc' | 'name-asc';

interface StorefrontViewProps {
  onOpenAdmin?: () => void;
  onOpenOrders: () => void;
  onOpenBasket?: () => void;
  isIdle?: boolean;
  sceneIndex?: number;
  idleFxEnabled?: boolean;
  idleMusicEnabled?: boolean;
  onPreviewIdle?: () => void;
  onDismissIdle?: () => void;
  onToggleIdleMusic?: () => void;
}

const AREA_STORAGE_KEY = 'ahaar_selected_area_v1';

const CATEGORY_THUMBNAIL_BY_ID: Record<string, string> = {
  'daily-staples': PRODUCT_FRESH_IMAGE_BY_ID['local-tomato'],
  'leafy-greens': PRODUCT_FRESH_IMAGE_BY_ID['palak-spinach'],
  'roots-tubers': PRODUCT_FRESH_IMAGE_BY_ID['ooty-carrot'],
  'gourds-beans': PRODUCT_FRESH_IMAGE_BY_ID['tender-okra'],
  'herbs-aromatics': PRODUCT_FRESH_IMAGE_BY_ID['curry-leaves'],
};

export function StorefrontView({
  onOpenAdmin,
  onOpenOrders,
  onOpenBasket,
  isIdle = false,
  sceneIndex = 0,
  idleFxEnabled = true,
  idleMusicEnabled = true,
  onPreviewIdle,
  onDismissIdle,
  onToggleIdleMusic,
}: StorefrontViewProps) {
  const {
    categories,
    products,
    deliveryAreas,
    settings,
    isAdmin,
    loadingCatalog,
    catalogError,
    addToCart,
    refreshCatalog,
  } = useStore();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedAreaId, setSelectedAreaId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(AREA_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [highlightedProductId, setHighlightedProductId] = useState<string | null>(null);
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortOption>('popular');
  const [activeSlide, setActiveSlide] = useState<number>(0);
  const [carouselPaused, setCarouselPaused] = useState<boolean>(false);
  const [activePolicy, setActivePolicy] = useState<'freshness' | 'delivery' | 'privacy' | null>(null);
  const [activeRecipe, setActiveRecipe] = useState<AndhraRecipe | null>(null);
  const [showAllRecipes, setShowAllRecipes] = useState<boolean>(false);
  const [isBudgetOpen, setIsBudgetOpen] = useState<boolean>(false);

  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const showSearchIdleFx = isIdle && !searchOpen && !searchQuery.trim() && !isBudgetOpen && !activeRecipe && !activePolicy;

  const activeCategories = useMemo(
    () =>
      categories
        .filter((cat) => cat.isActive)
        .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)),
    [categories],
  );

  const activeAreas = useMemo(
    () => deliveryAreas.filter((area) => area.isActive),
    [deliveryAreas],
  );

  const selectedArea = useMemo(
    () => activeAreas.find((a) => a.id === selectedAreaId) || activeAreas[0] || null,
    [activeAreas, selectedAreaId],
  );

  useEffect(() => {
    try {
      if (selectedAreaId) {
        window.localStorage.setItem(AREA_STORAGE_KEY, selectedAreaId);
      }
    } catch {
      // ignore storage errors
    }
  }, [selectedAreaId]);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  useEffect(() => {
    if (!activePolicy) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePolicy(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePolicy]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.teluguName || '').toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          (p.originPlace || '').toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [products, searchQuery]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p: Product) => {
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) return false;
      if (inStockOnly && (!p.isAvailable || p.stockKg <= 0)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.teluguName || '').toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        (p.originPlace || '').toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      const aOut = !a.isAvailable || a.stockKg <= 0;
      const bOut = !b.isAvailable || b.stockKg <= 0;
      if (aOut !== bOut) return aOut ? 1 : -1;

      if (sortBy === 'price-asc') return a.pricePerKg - b.pricePerKg;
      if (sortBy === 'price-desc') return b.pricePerKg - a.pricePerKg;
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
      if (Boolean(b.isPopular) !== Boolean(a.isPopular)) return b.isPopular ? 1 : -1;
      return a.name.localeCompare(b.name);
    });

    return sorted;
  }, [products, selectedCategoryId, searchQuery, inStockOnly, sortBy]);

  const activeCategoryName = useMemo(() => {
    if (selectedCategoryId === 'all') return 'Fresh Vegetables';
    return activeCategories.find((c) => c.id === selectedCategoryId)?.name || 'Fresh Vegetables';
  }, [selectedCategoryId, activeCategories]);

  const heroSlides = useMemo(
    () => [
      {
        id: 'slot',
        tag: `First Order Free Delivery · ${settings.deliveryTimingLabel}`,
        title: 'Fresh vegetables — FREE delivery on your 1st order.',
        subtitle: `Clean, farm-picked produce delivered ${settings.deliveryWindow} to ${selectedArea?.name || 'your Visakhapatnam area'} with Pay on Delivery.`,
        cta: 'Shop Now',
        onCta: () => scrollToSection('catalog'),
        mode: 'photo' as const,
        image: HERO_IMAGE_PATH,
      },
      {
        id: 'rates',
        tag: '1st Order FREE · Simple Rates After',
        title: `Free on your 1st order, then ${formatINR(settings.baseCharge)} up to ${settings.baseWeightLimitKg} kg.`,
        subtitle: `Extra weight is +${formatINR(settings.extraChargePerKg)}/kg. No hidden charges — pick 250 g, 500 g, 1 kg, or custom weight.`,
        cta: 'Browse Daily Essentials',
        onCta: () => {
          setSelectedCategoryId('daily-staples');
          scrollToSection('catalog');
        },
        mode: 'showcase' as const,
        thumbs: [
          PRODUCT_FRESH_IMAGE_BY_ID['local-tomato'],
          PRODUCT_FRESH_IMAGE_BY_ID['red-onion'],
          PRODUCT_FRESH_IMAGE_BY_ID['washed-potato'],
          PRODUCT_FRESH_IMAGE_BY_ID['palak-spinach'],
        ],
      },
    ],
    [settings, selectedArea],
  );

  useEffect(() => {
    if (carouselPaused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % heroSlides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [carouselPaused, heroSlides.length]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const jumpToProduct = (product: Product) => {
    setSelectedCategoryId('all');
    setInStockOnly(false);
    setSearchQuery('');
    setSearchOpen(false);
    setHighlightedProductId(product.id);

    window.setTimeout(() => {
      const el = document.getElementById(`product-${product.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);

    window.setTimeout(() => {
      setHighlightedProductId((curr) => (curr === product.id ? null : curr));
    }, 2600);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchMatches.length > 0) {
      jumpToProduct(searchMatches[0]);
    } else if (filteredProducts.length > 0) {
      jumpToProduct(filteredProducts[0]);
    } else {
      scrollToSection('catalog');
    }
  };

  const currentSlide = heroSlides[activeSlide] || heroSlides[0];

  return (
    <div id="top" className="min-h-screen bg-[#F5F6F7] dark:bg-[#0B110E] text-[#111827] dark:text-[#F3F4F6] pb-24 transition-colors duration-200">
      {/* 1. Combined Search, Category & Vizag Area Filter Bar */}
      <section className="bg-white dark:bg-[#0F1713] border-b border-[#E5E7EB] dark:border-[#223027] transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
            {/* Search Box with Instant Jump-to-Item Autocomplete & Idle Pixel Animation */}
            <div ref={searchBoxRef} className="relative lg:col-span-5">
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search
                  className="w-4 h-4 text-[#6B7280] dark:text-[#9CA3AF] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 z-10"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search tomato, palak, ginger, garlic..."
                  aria-label="Search fresh vegetables"
                  className="w-full h-11 pl-10 pr-36 rounded-lg bg-[#F5F6F7] dark:bg-[#16211B] border border-[#E5E7EB] dark:border-[#2C3E33] text-sm text-[#111827] dark:text-white placeholder:text-[#6B7280] dark:placeholder:text-[#7E9084] focus:bg-white dark:focus:bg-[#1A2820] focus:border-[#0C831F] dark:focus:border-[#22C55E] transition-colors"
                />
                {/* Genie + living vegetables idle animation overlay */}
                <SearchBarIdleAnimation visible={showSearchIdleFx} sceneIndex={sceneIndex} />

                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="absolute right-[118px] top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-md hover:bg-[#E5E7EB] dark:hover:bg-[#26352C] flex items-center justify-center text-[#6B7280] dark:text-[#9CA3AF] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {onToggleIdleMusic && (
                  <button
                    type="button"
                    data-idle-control="true"
                    aria-pressed={!!idleMusicEnabled}
                    aria-label={idleMusicEnabled ? 'Turn animation sound off' : 'Turn animation sound on'}
                    title={idleMusicEnabled ? 'Animation sound: ON (click to mute)' : 'Animation sound: OFF (click to enable)'}
                    onClick={onToggleIdleMusic}
                    className={`absolute right-[86px] top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                      idleMusicEnabled
                        ? 'text-[#0C831F] dark:text-[#4ADE80] hover:bg-[#E5E7EB] dark:hover:bg-[#26352C]'
                        : 'text-[#9CA3AF] dark:text-[#6B7280] hover:bg-[#E5E7EB] dark:hover:bg-[#26352C]'
                    }`}
                  >
                    {idleMusicEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}

                {onPreviewIdle && (
                  <button
                    type="button"
                    aria-label={isIdle ? 'Stop idle animation preview' : 'Play next idle veggie animation'}
                    title={
                      isIdle
                        ? 'Tap to return to shopping'
                        : idleFxEnabled
                          ? 'Preview next Genie & veggie scene'
                          : 'Turn on cute veggie idle animation'
                    }
                    onClick={() => {
                      if (isIdle && onDismissIdle) {
                        onDismissIdle();
                      } else {
                        setSearchOpen(false);
                        onPreviewIdle();
                      }
                    }}
                    className={`absolute right-14 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                      showSearchIdleFx
                        ? 'bg-[#38BDF8]/25 text-[#0284C7] dark:text-[#7DD3FC]'
                        : 'text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#E5E7EB] dark:hover:bg-[#26352C] hover:text-[#0C831F] dark:hover:text-[#4ADE80]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="submit"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 z-10 px-3 h-8 bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-xs font-semibold rounded-md cursor-pointer transition-colors"
                >
                  Go
                </button>
              </form>

              {searchOpen && !showSearchIdleFx && searchQuery.trim().length === 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-[#16211B] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-xl shadow-xl p-3 z-30">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280] dark:text-[#9CA3AF] mb-2">
                    Popular Daily Staples
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {products.slice(0, 6).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => jumpToProduct(item)}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#F5F6F7] dark:bg-[#1E2C24] border border-[#E5E7EB] dark:border-[#2C3E33] text-[#111827] dark:text-[#E5E7EB] hover:border-[#0C831F] dark:hover:border-[#22C55E] hover:text-[#0C831F] dark:hover:text-[#4ADE80] transition-colors cursor-pointer"
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchOpen && searchQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-[#16211B] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-xl shadow-xl overflow-hidden z-30">
                  {searchMatches.length === 0 ? (
                    <p className="px-4 py-3 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
                      No vegetable found for “{searchQuery.trim()}”.
                    </p>
                  ) : (
                    <ul role="listbox" aria-label="Matching vegetables" className="divide-y divide-[#F3F4F6] dark:divide-[#26352C]">
                      {searchMatches.map((item) => {
                        const out = !item.isAvailable || item.stockKg <= 0;
                        return (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-[#F5F9F5] dark:hover:bg-[#1E2C24] transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => jumpToProduct(item)}
                              className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#F6F4EE] border border-[#E5E7EB] dark:border-[#2C3E33] shrink-0">
                                <ProductImage src={item.imageUrl} alt={item.name} title={item.name} />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#111827] dark:text-white truncate">
                                  {item.name}
                                </p>
                                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">
                                  {item.teluguName ? `${item.teluguName} · ` : ''}
                                  <span className="tabular-nums font-medium text-[#111827] dark:text-[#E5E7EB]">
                                    {formatINR(item.pricePerKg)}/kg
                                  </span>
                                </p>
                              </div>
                            </button>
                            {!out && (
                              <button
                                type="button"
                                onClick={() => addToCart(item, '500 g', 500)}
                                className="px-3 h-8 border border-[#0C831F] dark:border-[#22C55E] text-[#0C831F] dark:text-[#4ADE80] hover:bg-[#0C831F] dark:hover:bg-[#22C55E] hover:text-white dark:hover:text-[#07160C] text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              >
                                + 500g
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Category Dropdown + Vizag Area Dropdown + Budget Basket Trigger */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 lg:col-span-7">
              <div className="relative">
                <label htmlFor="top-category-select" className="sr-only">
                  Filter by category
                </label>
                <select
                  id="top-category-select"
                  value={selectedCategoryId}
                  onChange={(e) => {
                    setSelectedCategoryId(e.target.value);
                    scrollToSection('catalog');
                  }}
                  className="w-full h-11 px-3 rounded-lg bg-[#F5F6F7] dark:bg-[#16211B] border border-[#E5E7EB] dark:border-[#2C3E33] text-xs sm:text-sm font-medium text-[#111827] dark:text-[#F3F4F6] focus:bg-white dark:focus:bg-[#1A2820] focus:border-[#0C831F] cursor-pointer"
                >
                  <option value="all">All Categories</option>
                  {activeCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <MapPin
                  className="w-3.5 h-3.5 text-[#0C831F] dark:text-[#4ADE80] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <label htmlFor="top-area-select" className="sr-only">
                  Select Visakhapatnam delivery area
                </label>
                <select
                  id="top-area-select"
                  value={selectedArea?.id || ''}
                  onChange={(e) => setSelectedAreaId(e.target.value)}
                  className="w-full h-11 pl-7 pr-2 rounded-lg bg-[#F5F6F7] dark:bg-[#16211B] border border-[#E5E7EB] dark:border-[#2C3E33] text-xs sm:text-sm font-medium text-[#111827] dark:text-[#F3F4F6] focus:bg-white dark:focus:bg-[#1A2820] focus:border-[#0C831F] cursor-pointer"
                >
                  {activeAreas.map((area) => (
                    <option key={area.id} value={area.id}>
                      {area.name} ({area.pincode})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setIsBudgetOpen(true)}
                className="col-span-2 sm:col-span-1 h-11 px-3 rounded-lg bg-[#E6F4E8] dark:bg-[#14301E] border border-[#0C831F]/35 dark:border-[#22C55E]/40 hover:bg-[#0C831F] hover:text-white dark:hover:bg-[#0C831F] text-[#0C831F] dark:text-[#4ADE80] dark:hover:text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Budget Basket</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. BigBasket-Style Category Thumbnail Strip */}
      <section
        id="collections"
        aria-label="Vegetable categories"
        className="bg-white dark:bg-[#0F1713] border-b border-[#E5E7EB] dark:border-[#223027] scroll-mt-16 transition-colors"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <div className="flex items-start gap-3 sm:gap-5 overflow-x-auto no-scrollbar snap-x snap-mandatory">
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('all');
                scrollToSection('catalog');
              }}
              className="group snap-start flex flex-col items-center gap-1.5 w-[70px] sm:w-[88px] shrink-0 cursor-pointer"
            >
              <span
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-[#F6F4EE] border-2 transition-all duration-150 ${
                  selectedCategoryId === 'all'
                    ? 'border-[#0C831F] dark:border-[#22C55E] scale-[1.03]'
                    : 'border-[#E5E7EB] dark:border-[#2C3E33] group-hover:border-[#86C991]'
                }`}
              >
                <img
                  src={HERO_IMAGE_PATH}
                  alt="All vegetables"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </span>
              <span
                className={`text-[11px] sm:text-xs leading-tight text-center ${
                  selectedCategoryId === 'all'
                    ? 'font-bold text-[#0C831F] dark:text-[#4ADE80]'
                    : 'font-medium text-[#374151] dark:text-[#D1D5DB]'
                }`}
              >
                All Items
              </span>
            </button>

            {activeCategories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              const thumb =
                CATEGORY_THUMBNAIL_BY_ID[cat.id] ||
                products.find((p) => p.categoryId === cat.id)?.imageUrl ||
                HERO_IMAGE_PATH;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId(cat.id);
                    scrollToSection('catalog');
                  }}
                  className="group snap-start flex flex-col items-center gap-1.5 w-[70px] sm:w-[88px] shrink-0 cursor-pointer"
                >
                  <span
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-[#F6F4EE] border-2 transition-all duration-150 ${
                      active
                        ? 'border-[#0C831F] dark:border-[#22C55E] scale-[1.03]'
                        : 'border-[#E5E7EB] dark:border-[#2C3E33] group-hover:border-[#86C991]'
                    }`}
                  >
                    <ProductImage src={thumb} alt={cat.name} title={cat.name} />
                  </span>
                  <span
                    className={`text-[11px] sm:text-xs leading-tight text-center line-clamp-2 ${
                      active
                        ? 'font-bold text-[#0C831F] dark:text-[#4ADE80]'
                        : 'font-medium text-[#374151] dark:text-[#D1D5DB]'
                    }`}
                  >
                    {cat.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Clean Compact Grocery Banner Carousel */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
        <div
          className="relative rounded-2xl overflow-hidden bg-[#14532D] min-h-[190px] sm:min-h-[230px] flex items-stretch shadow-sm"
          onMouseEnter={() => setCarouselPaused(true)}
          onMouseLeave={() => setCarouselPaused(false)}
        >
          {currentSlide.mode === 'photo' ? (
            <div className="absolute inset-0">
              <img
                src={currentSlide.image}
                alt="Fresh vegetables for Visakhapatnam delivery"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#0B2A16]/90 via-[#0B2A16]/72 to-[#0B2A16]/25"
              />
            </div>
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#0F3F20] via-[#14532D] to-[#166534]"
            />
          )}

          <div
            key={currentSlide.id}
            className="relative z-10 w-full p-5 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5 animate-slide-content"
          >
            <div className="max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#BBF7D0] mb-1.5">
                {currentSlide.tag}
              </p>
              <h1 className="text-xl sm:text-3xl font-extrabold text-white leading-tight tracking-tight mb-2">
                {currentSlide.title}
              </h1>
              <p className="text-xs sm:text-sm text-white/85 leading-relaxed mb-4 max-w-md">
                {currentSlide.subtitle}
              </p>
              <button
                type="button"
                onClick={currentSlide.onCta}
                className="inline-flex items-center gap-1.5 px-5 h-10 bg-white hover:bg-[#F0FDF4] text-[#0C831F] text-sm font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{currentSlide.cta}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {currentSlide.mode === 'showcase' && currentSlide.thumbs && (
              <div className="hidden md:grid grid-cols-4 gap-2.5 shrink-0">
                {currentSlide.thumbs.map((src, i) => (
                  <div
                    key={i}
                    className="w-20 h-20 rounded-xl overflow-hidden bg-[#F6F4EE] border border-white/25"
                  >
                    <ProductImage src={src} alt="Fresh vegetable preview" title="Fresh vegetable" />
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label="Previous banner"
            onClick={() =>
              setActiveSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
            }
            className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full bg-white/85 hover:bg-white text-[#111827] absolute left-2.5 top-1/2 -translate-y-1/2 cursor-pointer z-20"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Next banner"
            onClick={() => setActiveSlide((prev) => (prev + 1) % heroSlides.length)}
            className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full bg-white/85 hover:bg-white text-[#111827] absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer z-20"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div className="absolute bottom-3 left-5 sm:left-8 flex items-center gap-1.5 z-20">
            {heroSlides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Show banner ${idx + 1}`}
                onClick={() => setActiveSlide(idx)}
                className={`relative h-1.5 rounded-full overflow-hidden transition-all cursor-pointer ${
                  idx === activeSlide ? 'w-8 bg-white/35' : 'w-3 bg-white/40'
                }`}
              >
                {idx === activeSlide && !carouselPaused && (
                  <span key={`p-${activeSlide}`} className="absolute inset-0 bg-white animate-slide-progress" />
                )}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Error State */}
      {catalogError && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl p-3.5 flex items-center justify-between gap-3">
            <p className="text-sm text-[#991B1B] dark:text-[#FCA5A5]">{catalogError}</p>
            <button
              type="button"
              onClick={() => refreshCatalog()}
              className="px-3.5 h-9 bg-white dark:bg-[#1A251F] border border-[#FCA5A5] text-[#991B1B] dark:text-[#FCA5A5] text-xs font-semibold rounded-lg cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* 4. Main Catalog Section with Embedded Harvest Timeline in Header */}
      <section
        id="catalog"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 scroll-mt-16"
      >
        <div className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-4 sm:p-5 mb-4 space-y-4 transition-colors">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-2xl font-bold text-[#111827] dark:text-white tracking-tight">
                {activeCategoryName}
                <span className="ml-2 text-sm font-medium text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                  ({filteredProducts.length})
                </span>
              </h2>
              <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] mt-0.5 tabular-nums">
                {selectedArea
                  ? `Delivering to ${selectedArea.name} (${selectedArea.pincode}) · ${settings.deliveryTimingLabel} ${settings.deliveryWindow}`
                  : `${settings.deliveryTimingLabel} · ${settings.deliveryWindow}`}
                {' · '}
                {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg (+{formatINR(settings.extraChargePerKg)}/kg)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(selectedCategoryId !== 'all' || searchQuery || inStockOnly) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId('all');
                    setSearchQuery('');
                    setInStockOnly(false);
                  }}
                  className="px-3 h-9 rounded-lg border border-[#E5E7EB] dark:border-[#2C3E33] text-xs font-semibold text-[#111827] dark:text-[#E5E7EB] hover:bg-[#F5F6F7] dark:hover:bg-[#1A251F] cursor-pointer"
                >
                  Clear filters
                </button>
              )}

              <button
                type="button"
                aria-pressed={inStockOnly}
                onClick={() => setInStockOnly((prev) => !prev)}
                className={`px-3 h-9 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  inStockOnly
                    ? 'bg-[#0C831F] text-white border-[#0C831F]'
                    : 'bg-white dark:bg-[#1A251F] text-[#374151] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2C3E33] hover:border-[#0C831F]'
                }`}
              >
                In Stock
              </button>

              <label htmlFor="catalog-sort" className="sr-only">
                Sort vegetables
              </label>
              <select
                id="catalog-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="h-9 px-3 rounded-lg bg-white dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] focus:border-[#0C831F] cursor-pointer"
              >
                <option value="popular">Popular first</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="name-asc">Name: A to Z</option>
              </select>
            </div>
          </div>

          <HarvestTimeline
            deliveryTimingLabel={settings.deliveryTimingLabel}
            deliveryWindow={settings.deliveryWindow}
            activeAreaName={selectedArea?.name}
          />

          <div className="pt-1 grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {onOpenBasket && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#F0FDF4] dark:bg-[#14261B] border border-[#0C831F]/30 dark:border-[#22C55E]/35">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#0C831F] text-white flex items-center justify-center shrink-0">
                    <ShoppingBasket className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#111827] dark:text-white leading-tight">
                      Build Your Own Vegetable Basket
                    </p>
                    <p className="text-[11px] text-[#4B5563] dark:text-[#9CA3AF] truncate">
                      Pick any veggies in g, kg, or pcs &amp; save for weekly orders.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenBasket}
                  className="px-4 h-9 rounded-lg bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <span>Custom Basket</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] dark:bg-[#18231D] border border-[#E5E7EB] dark:border-[#26352C]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#111827] dark:bg-[#1F2D25] text-white dark:text-[#4ADE80] flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[#111827] dark:text-white leading-tight">
                    Smart Budget Basket
                  </p>
                  <p className="text-[11px] text-[#4B5563] dark:text-[#9CA3AF] truncate">
                    Enter ₹150, ₹250, or any budget &amp; get quick suggestions.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBudgetOpen(true)}
                className="px-4 h-9 rounded-lg border border-[#0C831F] dark:border-[#22C55E] text-[#0C831F] dark:text-[#4ADE80] hover:bg-[#0C831F] hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <span>By Budget</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {loadingCatalog ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#EAE6DA] dark:bg-[#1F2D25]" />
                <div className="p-3 space-y-2">
                  <div className="h-3 w-1/2 bg-[#E5E7EB] dark:bg-[#26352C] rounded" />
                  <div className="h-4 w-3/4 bg-[#E5E7EB] dark:bg-[#26352C] rounded" />
                  <div className="h-9 w-full bg-[#F3F4F6] dark:bg-[#1A251F] rounded-lg mt-2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-10 text-center">
            <p className="text-lg font-bold text-[#111827] dark:text-white mb-1">
              No vegetables match “{searchQuery || activeCategoryName}”
            </p>
            <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF] mb-4">
              Try another name or reset your filters to view all fresh items.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('all');
                setSearchQuery('');
                setInStockOnly(false);
              }}
              className="px-5 h-10 bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Show All Vegetables
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredProducts.map((product) => (
              <div key={product.id} className="animate-card-enter h-full">
                <ProductCard
                  product={product}
                  highlighted={highlightedProductId === product.id}
                  onOpenRecipe={(productId) => {
                    const recipe = ANDHRA_RECIPES_BY_PRODUCT_ID[productId];
                    if (recipe) setActiveRecipe(recipe);
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4b. Traditional Andhra Recipe Ideas Section */}
      <section
        id="recipes"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 scroll-mt-16"
      >
        <div className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-4 sm:p-6 transition-colors">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0C831F] dark:text-[#4ADE80] mb-1">
                <UtensilsCrossed className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Traditional Andhra Kitchen</span>
              </p>
              <h2 className="text-lg sm:text-2xl font-bold text-[#111827] dark:text-white tracking-tight">
                Recipe Ideas for Tomorrow’s Delivery
              </h2>
              <p className="text-xs sm:text-sm text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                Quick homestyle Andhra dishes matched to every fresh vegetable in our catalog.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAllRecipes((prev) => !prev)}
              className="px-3.5 h-9 rounded-lg border border-[#E5E7EB] dark:border-[#2C3E33] hover:border-[#0C831F] dark:hover:border-[#4ADE80] text-xs font-semibold text-[#111827] dark:text-[#E5E7EB] transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              {showAllRecipes ? 'Show featured (8)' : `View all ${ALL_ANDHRA_RECIPES.length} recipes`}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {(showAllRecipes
              ? ALL_ANDHRA_RECIPES
              : FEATURED_RECIPE_PRODUCT_IDS.map((id) => ANDHRA_RECIPES_BY_PRODUCT_ID[id]).filter(Boolean)
            ).map((recipe) => {
              const veg = products.find((p) => p.id === recipe.productId);
              const imgUrl = veg?.imageUrl || PRODUCT_FRESH_IMAGE_BY_ID[recipe.productId] || HERO_IMAGE_PATH;
              return (
                <button
                  key={recipe.id}
                  type="button"
                  onClick={() => setActiveRecipe(recipe)}
                  className="group text-left bg-[#F9FAFB] dark:bg-[#18231D] hover:bg-white dark:hover:bg-[#1D2B23] border border-[#E5E7EB] dark:border-[#26352C] hover:border-[#86C991] dark:hover:border-[#3E7A4D] rounded-xl overflow-hidden flex flex-col transition-all duration-200 cursor-pointer retail-card-shadow"
                >
                  <div className="aspect-[4/3] bg-[#F6F4EE] dark:bg-[#EDE9DE] overflow-hidden border-b border-[#EFECE4] dark:border-[#26352C]">
                    <ProductImage
                      src={imgUrl}
                      alt={recipe.dishName}
                      title={recipe.dishName}
                      className="group-hover:scale-[1.04] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-2.5 sm:p-3 flex-1 flex flex-col">
                    <div className="flex items-center justify-between gap-1 text-[10.5px] text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                      <span className="inline-flex items-center gap-1 font-medium text-[#0C831F] dark:text-[#4ADE80]">
                        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{recipe.cookTime}</span>
                      </span>
                      <span>{recipe.difficulty}</span>
                    </div>
                    <h3 className="text-[13px] sm:text-sm font-bold text-[#111827] dark:text-white leading-snug line-clamp-1">
                      {recipe.dishName}
                    </h3>
                    <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] truncate mt-0.5 mb-1.5">
                      {recipe.teluguDishName}
                    </p>
                    <p className="mt-auto text-[11px] font-semibold text-[#0C831F] dark:text-[#4ADE80] inline-flex items-center gap-1">
                      <span>View recipe</span>
                      <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Compact Visakhapatnam Service Areas Anchor */}
      <section
        id="delivery"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 scroll-mt-16"
      >
        <div className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-5 sm:p-6 transition-colors">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#111827] dark:text-white">
                Visakhapatnam Delivery Areas ({activeAreas.length})
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 tabular-nums">
                {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg · +{formatINR(settings.extraChargePerKg)}/kg extra · Cash or UPI on delivery
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#0C831F] dark:text-[#4ADE80]">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>12-hour freshness guarantee</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-2">
            {activeAreas.map((area) => {
              const active = selectedArea?.id === area.id;
              return (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => {
                    setSelectedAreaId(area.id);
                    scrollToSection('catalog');
                  }}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F0FDF4] dark:bg-[#193022] border-[#0C831F] dark:border-[#22C55E] text-[#0C831F] dark:text-[#4ADE80]'
                      : 'bg-[#F9FAFB] dark:bg-[#18231D] border-[#E5E7EB] dark:border-[#26352C] text-[#111827] dark:text-[#E5E7EB] hover:border-[#86C991]'
                  }`}
                >
                  <span className="text-xs sm:text-sm font-semibold truncate">{area.name}</span>
                  <span className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums shrink-0">
                    {area.pincode}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Clean 4-Column Dark Footer */}
      <footer id="support" className="mt-10 bg-[#111827] dark:bg-[#070B09] text-white scroll-mt-16 border-t border-transparent dark:border-[#1E2B23]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 pb-8 border-b border-white/10">
            <div className="lg:col-span-4 space-y-3">
              <div className="inline-flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-[#0C831F] flex items-center justify-center shrink-0">
                  <Sprout className="w-4 h-4 text-white" aria-hidden="true" />
                </span>
                <span className="text-xl font-extrabold tracking-tight">AHAAR</span>
              </div>
              <p className="text-sm text-white/70 leading-relaxed max-w-sm">
                Fresh morning-harvested vegetables delivered to Visakhapatnam homes during the evening slot.
              </p>
              <p className="text-xs text-[#86EFAC] tabular-nums">
                {settings.deliveryTimingLabel}: {settings.deliveryWindow}
              </p>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Shop</h3>
              <ul className="space-y-2 text-sm text-white/70">
                <li>
                  <button type="button" onClick={() => scrollToSection('catalog')} className="hover:text-white cursor-pointer">
                    All Vegetables
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => scrollToSection('recipes')} className="hover:text-white cursor-pointer">
                    Recipe Ideas
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => scrollToSection('delivery')} className="hover:text-white cursor-pointer">
                    Delivery Areas
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onOpenOrders} className="hover:text-white cursor-pointer">
                    My Orders
                  </button>
                </li>
                {isAdmin && onOpenAdmin && (
                  <li>
                    <button type="button" onClick={onOpenAdmin} className="text-[#86EFAC] hover:text-white cursor-pointer">
                      Admin Panel
                    </button>
                  </li>
                )}
              </ul>
            </div>

            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Policies</h3>
              <ul className="space-y-2 text-sm text-white/70">
                <li>
                  <button type="button" onClick={() => setActivePolicy('freshness')} className="hover:text-white cursor-pointer text-left">
                    Freshness &amp; Refund Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setActivePolicy('delivery')} className="hover:text-white cursor-pointer text-left">
                    Delivery Terms
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setActivePolicy('privacy')} className="hover:text-white cursor-pointer text-left">
                    Privacy Policy
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Support</h3>
              <div className="space-y-2 text-sm">
                <a
                  href={`tel:${(settings.supportPhone || '+91 891 255 0140').replace(/\s+/g, '')}`}
                  className="flex items-center gap-2 text-white/85 hover:text-[#86EFAC]"
                >
                  <Phone className="w-4 h-4 text-[#86EFAC] shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">{settings.supportPhone || '+91 891 255 0140'}</span>
                </a>
                <a
                  href={`mailto:${settings.supportEmail || 'care@ahaarfresh.in'}`}
                  className="flex items-center gap-2 text-white/85 hover:text-[#86EFAC]"
                >
                  <Mail className="w-4 h-4 text-[#86EFAC] shrink-0" aria-hidden="true" />
                  <span className="truncate">{settings.supportEmail || 'care@ahaarfresh.in'}</span>
                </a>
              </div>
            </div>
          </div>

          <div className="pt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-white/55">
            <span>© {new Date().getFullYear()} AHAAR Fresh Vegetables · Visakhapatnam</span>
            <span>Pay on Delivery (Cash or UPI)</span>
          </div>
        </div>
      </footer>

      {/* Policy Modal */}
      {activePolicy && (
        <div
          className="fixed inset-0 z-50 bg-[#0B110E]/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Store policy details"
          onClick={() => setActivePolicy(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-toast-pop bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl max-w-lg w-full p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 mb-3">
              <h3 className="text-lg font-bold text-[#111827] dark:text-white">
                {activePolicy === 'freshness' && 'Freshness & Refund Policy'}
                {activePolicy === 'delivery' && 'Delivery Terms'}
                {activePolicy === 'privacy' && 'Privacy Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setActivePolicy(null)}
                aria-label="Close policy dialog"
                className="p-2 rounded-lg text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2D25] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-sm text-[#4B5563] dark:text-[#D1D5DB] leading-relaxed space-y-2.5">
              {activePolicy === 'freshness' && (
                <>
                  <p>
                    Every item delivered by AHAAR is inspected for freshness before dispatch. If any vegetable arrives damaged, wilted, or short in weight, contact us within 12 hours of delivery with your Order ID.
                  </p>
                  <p>
                    Verified quality issues receive a replacement pack in the next evening slot or a prompt refund adjustment.
                  </p>
                </>
              )}
              {activePolicy === 'delivery' && (
                <>
                  <p>
                    Orders confirmed before midnight are scheduled for{' '}
                    <strong className="text-[#111827] dark:text-white">
                      {settings.deliveryTimingLabel} ({settings.deliveryWindow})
                    </strong>{' '}
                    across {activeAreas.length} Visakhapatnam neighborhoods.
                  </p>
                  <p>
                    Delivery and handling is {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg, plus {formatINR(settings.extraChargePerKg)} per additional kg.
                  </p>
                </>
              )}
              {activePolicy === 'privacy' && (
                <>
                  <p>
                    AHAAR collects your name, phone number, and delivery address strictly to fulfill your vegetable deliveries and send order confirmations.
                  </p>
                  <p>Your contact details are never sold or shared with third-party marketers.</p>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Traditional Andhra Recipe Modal */}
      <RecipeModal recipe={activeRecipe} onClose={() => setActiveRecipe(null)} />

      {/* Smart Budget Basket Planner Modal */}
      <BudgetBasketModal
        isOpen={isBudgetOpen}
        onClose={() => setIsBudgetOpen(false)}
        onOpenRecipe={(recipe) => setActiveRecipe(recipe)}
      />
    </div>
  );
}

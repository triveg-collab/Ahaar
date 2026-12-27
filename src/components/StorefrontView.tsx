import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Mail,
  MapPin,
  Phone,
  Search,
  ShoppingBasket,
  Sparkles,
  Sprout,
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
  const showSearchIdleFx =
    isIdle && !searchOpen && !searchQuery.trim() && !isBudgetOpen && !activeRecipe && !activePolicy;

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

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: products.length };
    for (const p of products) {
      counts[p.categoryId] = (counts[p.categoryId] || 0) + 1;
    }
    return counts;
  }, [products]);

  useEffect(() => {
    try {
      if (selectedAreaId) window.localStorage.setItem(AREA_STORAGE_KEY, selectedAreaId);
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
    if (selectedCategoryId === 'all') return 'Today’s Harvest';
    return activeCategories.find((c) => c.id === selectedCategoryId)?.name || 'Today’s Harvest';
  }, [selectedCategoryId, activeCategories]);

  const heroSlides = useMemo(
    () => [
      {
        id: 'harvest',
        kicker: `Visakhapatnam · ${settings.deliveryTimingLabel}`,
        title: 'Picked at sunrise, at your door by dusk.',
        subtitle: `Clean, farm-sourced vegetables packed to exact weight and delivered across ${selectedArea?.name || 'Visakhapatnam'} during your chosen evening slot.`,
        cta: 'Shop Produce',
        onCta: () => scrollToSection('catalog'),
        image: HERO_IMAGE_PATH,
        caption: 'Madanapalle, Araku & Paderu Farms',
      },
      {
        id: 'rates',
        kicker: 'Transparent Pricing · Zero Hidden Fees',
        title: `Flat ${formatINR(settings.baseCharge)} delivery up to ${settings.baseWeightLimitKg} kg.`,
        subtitle: `Additional weight is just ${formatINR(settings.extraChargePerKg)}/kg rounded up. Order 100 g to 20 kg with Pay on Delivery (Cash or UPI).`,
        cta: 'Browse Daily Staples',
        onCta: () => {
          setSelectedCategoryId('daily-staples');
          scrollToSection('catalog');
        },
        image: PRODUCT_FRESH_IMAGE_BY_ID['local-tomato'],
        caption: 'Freshly weighed daily staples & leafy greens',
      },
    ],
    [settings, selectedArea],
  );

  useEffect(() => {
    if (carouselPaused || isIdle) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [carouselPaused, isIdle, heroSlides.length]);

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
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    window.setTimeout(() => {
      setHighlightedProductId((curr) => (curr === product.id ? null : curr));
    }, 2600);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchMatches.length > 0) jumpToProduct(searchMatches[0]);
    else if (filteredProducts.length > 0) jumpToProduct(filteredProducts[0]);
    else scrollToSection('catalog');
  };

  const visibleRecipes = useMemo(
    () =>
      showAllRecipes
        ? ALL_ANDHRA_RECIPES
        : FEATURED_RECIPE_PRODUCT_IDS.map((id) => ANDHRA_RECIPES_BY_PRODUCT_ID[id]).filter(Boolean),
    [showAllRecipes],
  );
  const leadRecipe = visibleRecipes[0] || null;
  const secondaryRecipes = visibleRecipes.slice(1);
  const currentSlide = heroSlides[activeSlide] || heroSlides[0];

  return (
    <div
      id="top"
      className="min-h-screen bg-[#F6F2E9] dark:bg-[#0F1410] text-[#1C241E] dark:text-[#F3EFE6] pb-24 transition-colors duration-200"
    >
      {/* 1. Asymmetric Full-Width Split Editorial Hero */}
      <section
        className="border-b border-[#DDD5C4] dark:border-[#2B362C] bg-[#F6F2E9] dark:bg-[#0F1410]"
        onMouseEnter={() => setCarouselPaused(true)}
        onMouseLeave={() => setCarouselPaused(false)}
      >
        <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Editorial Column */}
          <div className="lg:col-span-6 px-4 sm:px-8 lg:px-12 py-10 sm:py-14 lg:py-20 flex flex-col justify-between gap-10">
            <div key={currentSlide.id} className="animate-slide-content max-w-xl">
              <p className="text-xs font-medium tracking-[0.06em] text-[#1E4631] dark:text-[#E8C97E] mb-4">
                {currentSlide.kicker}
              </p>

              <h1 className="font-display text-[clamp(2.25rem,4.4vw,3.85rem)] font-medium leading-[1.06] tracking-[-0.025em] text-[#1C241E] dark:text-[#F3EFE6] mb-5">
                {currentSlide.title}
              </h1>

              <p className="text-[15px] sm:text-base text-[#5D655B] dark:text-[#A4ADA3] leading-relaxed max-w-md mb-8">
                {currentSlide.subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={currentSlide.onCta}
                  className="inline-flex items-center gap-2.5 px-7 h-12 rounded-full bg-[#1E4631] hover:bg-[#153323] dark:bg-[#2B5C3F] dark:hover:bg-[#214931] text-[#F6F2E9] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{currentSlide.cta}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>

                {onOpenBasket && (
                  <button
                    type="button"
                    onClick={onOpenBasket}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1C241E] dark:text-[#F3EFE6] border-b border-[#1C241E]/40 dark:border-[#F3EFE6]/40 hover:border-[#1E4631] dark:hover:border-[#E8C97E] pb-0.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Build Custom Basket</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Quiet Unboxed Delivery Metadata Footer */}
            <div className="pt-6 border-t border-[#DDD5C4] dark:border-[#2B362C] flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5D655B] dark:text-[#9BA49A]">
                <span className="font-mono tabular-nums text-[#1C241E] dark:text-[#F3EFE6] font-medium">
                  5–7 PM · 7–9 PM · 9–10 PM
                </span>
                <span aria-hidden="true">/</span>
                <span>Cash or UPI on Delivery</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() =>
                    setActiveSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
                  }
                  className="w-8 h-8 rounded-full border border-[#DDD5C4] dark:border-[#2B362C] hover:border-[#1E4631] dark:hover:border-[#74B88B] flex items-center justify-center text-[#1C241E] dark:text-[#F3EFE6] cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono text-[11px] tabular-nums text-[#5D655B] dark:text-[#9BA49A] px-1">
                  0{activeSlide + 1} / 0{heroSlides.length}
                </span>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => setActiveSlide((prev) => (prev + 1) % heroSlides.length)}
                  className="w-8 h-8 rounded-full border border-[#DDD5C4] dark:border-[#2B362C] hover:border-[#1E4631] dark:hover:border-[#74B88B] flex items-center justify-center text-[#1C241E] dark:text-[#F3EFE6] cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Full-Height Editorial Photography Frame */}
          <div className="lg:col-span-6 relative min-h-[280px] sm:min-h-[380px] lg:min-h-[540px] bg-[#ECE6D8] dark:bg-[#171E18] overflow-hidden border-t lg:border-t-0 lg:border-l border-[#DDD5C4] dark:border-[#2B362C]">
            <img
              key={currentSlide.image}
              src={currentSlide.image}
              alt={currentSlide.caption}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover animate-slide-content"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#0F1410]/70 via-transparent to-transparent"
            />
            <p className="absolute bottom-5 left-5 right-5 sm:bottom-7 sm:left-7 text-xs font-medium tracking-wide text-[#F3EFE6]">
              {currentSlide.caption}
            </p>
          </div>
        </div>
      </section>

      {/* 2. Sleek Inline Search, Area Selector & Budget Trigger Band */}
      <section className="border-b border-[#DDD5C4] dark:border-[#2B362C] bg-[#FFFEFA] dark:bg-[#131914]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-3.5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            {/* Instant Search + Idle Animation */}
            <div ref={searchBoxRef} className="relative lg:col-span-6">
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search
                  className="w-4 h-4 text-[#5D655B] dark:text-[#9BA49A] pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 z-10"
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
                  placeholder="Search tomato, palak, gongura, ginger..."
                  aria-label="Search fresh vegetables"
                  className="w-full h-11 pl-11 pr-36 rounded-full bg-[#F6F2E9] dark:bg-[#1A221B] border border-[#DDD5C4] dark:border-[#2B362C] text-sm text-[#1C241E] dark:text-[#F3EFE6] placeholder:text-[#747C72] dark:placeholder:text-[#7E887E] focus:bg-white dark:focus:bg-[#1F2820] focus:border-[#1E4631] dark:focus:border-[#74B88B] transition-colors"
                />
                <SearchBarIdleAnimation visible={showSearchIdleFx} sceneIndex={sceneIndex} />

                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="absolute right-[118px] top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full hover:bg-[#ECE6D8] dark:hover:bg-[#2B362C] flex items-center justify-center text-[#5D655B] dark:text-[#9BA49A] cursor-pointer"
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
                    title={idleMusicEnabled ? 'Animation sound: On' : 'Animation sound: Off'}
                    onClick={onToggleIdleMusic}
                    className={`absolute right-[86px] top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      idleMusicEnabled
                        ? 'text-[#1E4631] dark:text-[#74B88B] hover:bg-[#ECE6D8] dark:hover:bg-[#2B362C]'
                        : 'text-[#8C948A] dark:text-[#667367] hover:bg-[#ECE6D8] dark:hover:bg-[#2B362C]'
                    }`}
                  >
                    {idleMusicEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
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
                          ? 'Preview next veggie story'
                          : 'Turn on veggie story'
                    }
                    onClick={() => {
                      if (isIdle && onDismissIdle) onDismissIdle();
                      else {
                        setSearchOpen(false);
                        onPreviewIdle();
                      }
                    }}
                    className="absolute right-[54px] top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full flex items-center justify-center text-[#5D655B] dark:text-[#9BA49A] hover:text-[#1E4631] dark:hover:text-[#74B88B] hover:bg-[#ECE6D8] dark:hover:bg-[#2B362C] transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="submit"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 z-10 px-4 h-8 bg-[#1E4631] hover:bg-[#153323] dark:bg-[#2B5C3F] dark:hover:bg-[#214931] text-[#F6F2E9] text-xs font-semibold rounded-full cursor-pointer transition-colors"
                >
                  Find
                </button>
              </form>

              {searchOpen && !showSearchIdleFx && searchQuery.trim().length === 0 && (
                <div className="absolute left-0 right-0 mt-2 bg-[#FFFEFA] dark:bg-[#171E18] border border-[#DDD5C4] dark:border-[#2B362C] rounded-xl shadow-xl p-4 z-30">
                  <p className="text-[11px] font-medium text-[#5D655B] dark:text-[#9BA49A] mb-2.5">
                    Popular Daily Staples
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {products.slice(0, 6).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => jumpToProduct(item)}
                        className="text-xs font-medium text-[#1C241E] dark:text-[#F3EFE6] border-b border-transparent hover:border-[#1E4631] dark:hover:border-[#74B88B] hover:text-[#1E4631] dark:hover:text-[#74B88B] transition-colors cursor-pointer"
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchOpen && searchQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-2 bg-[#FFFEFA] dark:bg-[#171E18] border border-[#DDD5C4] dark:border-[#2B362C] rounded-xl shadow-xl overflow-hidden z-30">
                  {searchMatches.length === 0 ? (
                    <p className="px-4 py-3 text-sm text-[#5D655B] dark:text-[#9BA49A]">
                      No vegetable found for “{searchQuery.trim()}”.
                    </p>
                  ) : (
                    <ul role="listbox" aria-label="Matching vegetables" className="divide-y divide-[#ECE6D8] dark:divide-[#2B362C]">
                      {searchMatches.map((item) => {
                        const out = !item.isAvailable || item.stockKg <= 0;
                        return (
                          <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#F6F2E9] dark:hover:bg-[#1F2820] transition-colors">
                            <button
                              type="button"
                              onClick={() => jumpToProduct(item)}
                              className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#ECE6D8] shrink-0">
                                <ProductImage src={item.imageUrl} alt={item.name} title={item.name} />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#1C241E] dark:text-[#F3EFE6] truncate">
                                  {item.name}
                                </p>
                                <p className="text-xs text-[#5D655B] dark:text-[#9BA49A] truncate">
                                  {item.teluguName ? `${item.teluguName} · ` : ''}
                                  <span className="font-mono tabular-nums">{formatINR(item.pricePerKg)}/kg</span>
                                </p>
                              </div>
                            </button>
                            {!out && (
                              <button
                                type="button"
                                onClick={() => addToCart(item, '500 g', 500)}
                                className="px-3 h-8 rounded-full border border-[#1E4631] dark:border-[#74B88B] text-[#1E4631] dark:text-[#74B88B] hover:bg-[#1E4631] hover:text-[#F6F2E9] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              >
                                + 500 g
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

            {/* Area Selector + Budget Basket */}
            <div className="lg:col-span-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <div className="relative flex-1 sm:max-w-[260px]">
                <MapPin
                  className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <label htmlFor="top-area-select" className="sr-only">
                  Select Visakhapatnam delivery area
                </label>
                <select
                  id="top-area-select"
                  value={selectedArea?.id || ''}
                  onChange={(e) => setSelectedAreaId(e.target.value)}
                  className="w-full h-11 pl-9 pr-3 rounded-full bg-[#F6F2E9] dark:bg-[#1A221B] border border-[#DDD5C4] dark:border-[#2B362C] text-xs sm:text-sm font-medium text-[#1C241E] dark:text-[#F3EFE6] focus:border-[#1E4631] dark:focus:border-[#74B88B] cursor-pointer"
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
                className="h-11 px-5 rounded-full border border-[#1E4631] dark:border-[#74B88B] text-[#1E4631] dark:text-[#74B88B] hover:bg-[#1E4631] dark:hover:bg-[#2B5C3F] hover:text-[#F6F2E9] dark:hover:text-[#F6F2E9] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Budget Basket</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Error Banner */}
      {catalogError && (
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-6">
          <div className="border border-[#B42318]/40 bg-[#FEF3F2] dark:bg-[#2C1616] rounded-xl p-4 flex items-center justify-between gap-3">
            <p className="text-sm text-[#B42318] dark:text-[#FCA5A5]">{catalogError}</p>
            <button
              type="button"
              onClick={() => refreshCatalog()}
              className="px-4 h-9 rounded-full border border-[#B42318] text-[#B42318] dark:text-[#FCA5A5] text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* 3. Editorial Sidebar + Open 3-Column Produce Gallery */}
      <section
        id="catalog"
        className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-10 sm:pt-14 pb-16 sm:pb-24 scroll-mt-16"
      >
        {/* Mobile Category Underline Rail */}
        <div className="lg:hidden mb-6 pb-3 border-b border-[#DDD5C4] dark:border-[#2B362C] flex items-center gap-5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('all')}
            className={`whitespace-nowrap shrink-0 pb-1 text-sm border-b-2 transition-colors cursor-pointer ${
              selectedCategoryId === 'all'
                ? 'font-semibold text-[#1E4631] dark:text-[#E8C97E] border-[#1E4631] dark:border-[#E8C97E]'
                : 'text-[#5D655B] dark:text-[#9BA49A] border-transparent'
            }`}
          >
            All ({categoryCounts.all || 0})
          </button>
          {activeCategories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`whitespace-nowrap shrink-0 pb-1 text-sm border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'font-semibold text-[#1E4631] dark:text-[#E8C97E] border-[#1E4631] dark:border-[#E8C97E]'
                    : 'text-[#5D655B] dark:text-[#9BA49A] border-transparent'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Desktop Sticky Left Department Rail */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-24 space-y-8">
            <div>
              <p className="text-xs font-medium tracking-[0.04em] text-[#5D655B] dark:text-[#9BA49A] mb-4">
                Departments
              </p>
              <nav aria-label="Produce departments" className="flex flex-col divide-y divide-[#DDD5C4]/70 dark:divide-[#2B362C]/80 border-t border-b border-[#DDD5C4]/70 dark:border-[#2B362C]/80">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId('all')}
                  className={`flex items-center justify-between py-3 text-sm text-left transition-colors cursor-pointer ${
                    selectedCategoryId === 'all'
                      ? 'font-semibold text-[#1E4631] dark:text-[#E8C97E]'
                      : 'text-[#5D655B] dark:text-[#9BA49A] hover:text-[#1C241E] dark:hover:text-[#F3EFE6]'
                  }`}
                >
                  <span>All Produce</span>
                  <span className="font-mono text-xs tabular-nums">{categoryCounts.all || 0}</span>
                </button>
                {activeCategories.map((cat) => {
                  const active = selectedCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className={`flex items-center justify-between py-3 text-sm text-left transition-colors cursor-pointer ${
                        active
                          ? 'font-semibold text-[#1E4631] dark:text-[#E8C97E]'
                          : 'text-[#5D655B] dark:text-[#9BA49A] hover:text-[#1C241E] dark:hover:text-[#F3EFE6]'
                      }`}
                    >
                      <span>{cat.name}</span>
                      <span className="font-mono text-xs tabular-nums">{categoryCounts[cat.id] || 0}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Sidebar Utility Links (Custom Basket + Budget Planner) */}
            <div className="space-y-4">
              {onOpenBasket && (
                <button
                  type="button"
                  onClick={onOpenBasket}
                  className="w-full text-left group py-3 border-b border-[#DDD5C4] dark:border-[#2B362C] flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#1C241E] dark:text-[#F3EFE6] group-hover:text-[#1E4631] dark:group-hover:text-[#74B88B] transition-colors">
                      Custom Weekly Basket
                    </p>
                    <p className="text-xs text-[#5D655B] dark:text-[#9BA49A] mt-0.5 leading-relaxed">
                      Pick exact grams or pieces and reorder anytime.
                    </p>
                  </div>
                  <ShoppingBasket className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-1" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsBudgetOpen(true)}
                className="w-full text-left group py-3 border-b border-[#DDD5C4] dark:border-[#2B362C] flex items-start justify-between gap-3 cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#1C241E] dark:text-[#F3EFE6] group-hover:text-[#1E4631] dark:group-hover:text-[#74B88B] transition-colors">
                    Smart Budget Planner
                  </p>
                  <p className="text-xs text-[#5D655B] dark:text-[#9BA49A] mt-0.5 leading-relaxed">
                    Enter ₹150 or ₹300 for a balanced mix.
                  </p>
                </div>
                <Wallet className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-1" aria-hidden="true" />
              </button>

              <p className="text-xs text-[#5D655B] dark:text-[#9BA49A] leading-relaxed tabular-nums">
                Delivery fee: {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg, then +{formatINR(settings.extraChargePerKg)}/kg.
              </p>
            </div>
          </aside>

          {/* Right Open Product Gallery */}
          <div className="lg:col-span-9">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-8 border-b border-[#DDD5C4] dark:border-[#2B362C]">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.02em] text-[#1C241E] dark:text-[#F3EFE6]">
                  {activeCategoryName}
                </h2>
                <p className="text-xs sm:text-sm text-[#5D655B] dark:text-[#9BA49A] mt-1 tabular-nums">
                  {filteredProducts.length} items · {selectedArea ? `Delivering to ${selectedArea.name}` : 'Visakhapatnam'} · {settings.deliveryWindow}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {(selectedCategoryId !== 'all' || searchQuery || inStockOnly) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategoryId('all');
                      setSearchQuery('');
                      setInStockOnly(false);
                    }}
                    className="text-xs font-medium text-[#5D655B] dark:text-[#9BA49A] underline underline-offset-4 hover:text-[#1C241E] dark:hover:text-[#F3EFE6] cursor-pointer"
                  >
                    Reset filters
                  </button>
                )}

                <button
                  type="button"
                  aria-pressed={inStockOnly}
                  onClick={() => setInStockOnly((prev) => !prev)}
                  className={`px-3.5 h-9 rounded-full border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    inStockOnly
                      ? 'bg-[#1E4631] dark:bg-[#2B5C3F] text-[#F6F2E9] border-[#1E4631] dark:border-[#2B5C3F]'
                      : 'border-[#DDD5C4] dark:border-[#2B362C] text-[#1C241E] dark:text-[#F3EFE6] hover:border-[#1E4631] dark:hover:border-[#74B88B]'
                  }`}
                >
                  In stock only
                </button>

                <label htmlFor="catalog-sort" className="sr-only">
                  Sort vegetables
                </label>
                <select
                  id="catalog-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="h-9 pl-3.5 pr-7 rounded-full bg-transparent border border-[#DDD5C4] dark:border-[#2B362C] text-xs font-medium text-[#1C241E] dark:text-[#F3EFE6] cursor-pointer"
                >
                  <option value="popular">Popular first</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="name-asc">Name: A to Z</option>
                </select>
              </div>
            </div>

            {loadingCatalog ? (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-x-5 sm:gap-x-7 gap-y-10">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="space-y-3 animate-pulse">
                    <div className="aspect-[4/3] rounded-xl bg-[#ECE6D8] dark:bg-[#1C231D]" />
                    <div className="h-3 w-1/3 bg-[#DDD5C4] dark:bg-[#2B362C] rounded" />
                    <div className="h-4 w-2/3 bg-[#DDD5C4] dark:bg-[#2B362C] rounded" />
                  </div>
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="py-16 text-center border-b border-[#DDD5C4] dark:border-[#2B362C]">
                <p className="font-display text-2xl text-[#1C241E] dark:text-[#F3EFE6] mb-2">
                  No vegetables match “{searchQuery || activeCategoryName}”
                </p>
                <p className="text-sm text-[#5D655B] dark:text-[#9BA49A] mb-6">
                  Try another search term or view our full daily harvest.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId('all');
                    setSearchQuery('');
                    setInStockOnly(false);
                  }}
                  className="px-6 h-10 rounded-full bg-[#1E4631] dark:bg-[#2B5C3F] text-[#F6F2E9] text-sm font-semibold cursor-pointer"
                >
                  Show All Vegetables
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-x-5 sm:gap-x-7 gap-y-10 sm:gap-y-12">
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
          </div>
        </div>
      </section>

      {/* 4. Full-Width Alternate Band — Harvest to Evening Doorstep */}
      <section className="bg-[#ECE6D8]/70 dark:bg-[#131914] border-t border-b border-[#DDD5C4] dark:border-[#2B362C] py-14 sm:py-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.02em] text-[#1C241E] dark:text-[#F3EFE6] max-w-lg">
              From dawn farms to your evening table.
            </h2>
            <p className="text-sm text-[#5D655B] dark:text-[#9BA49A] max-w-xs">
              Select a stage to see how every order is picked, cleaned, weighed, and delivered fresh.
            </p>
          </div>
          <HarvestTimeline
            deliveryTimingLabel={settings.deliveryTimingLabel}
            deliveryWindow={settings.deliveryWindow}
            activeAreaName={selectedArea?.name}
          />
        </div>
      </section>

      {/* 5. Asymmetric Editorial Kitchen / Recipe Index */}
      <section
        id="recipes"
        className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-16 sm:py-24 scroll-mt-16"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-medium tracking-[0.06em] text-[#1E4631] dark:text-[#E8C97E] mb-2">
              Traditional Andhra Kitchen
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.02em] text-[#1C241E] dark:text-[#F3EFE6]">
              Cook with tomorrow’s basket.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAllRecipes((prev) => !prev)}
            className="text-sm font-semibold text-[#1C241E] dark:text-[#F3EFE6] border-b border-[#1C241E]/40 dark:border-[#F3EFE6]/40 hover:border-[#1E4631] dark:hover:border-[#E8C97E] pb-0.5 cursor-pointer self-start sm:self-auto"
          >
            {showAllRecipes ? 'Show featured (8)' : `Explore all ${ALL_ANDHRA_RECIPES.length} recipes`}
          </button>
        </div>

        {/* Lead Featured Recipe Split */}
        {leadRecipe && (
          <button
            type="button"
            onClick={() => setActiveRecipe(leadRecipe)}
            className="group w-full text-left grid grid-cols-1 lg:grid-cols-12 items-stretch border-t border-b border-[#DDD5C4] dark:border-[#2B362C] mb-10 cursor-pointer"
          >
            <div className="lg:col-span-6 aspect-[16/10] lg:aspect-auto lg:min-h-[320px] bg-[#ECE6D8] dark:bg-[#1C231D] overflow-hidden">
              <ProductImage
                src={
                  products.find((p) => p.id === leadRecipe.productId)?.imageUrl ||
                  PRODUCT_FRESH_IMAGE_BY_ID[leadRecipe.productId] ||
                  HERO_IMAGE_PATH
                }
                alt={leadRecipe.dishName}
                title={leadRecipe.dishName}
                className="group-hover:scale-[1.03] transition-transform duration-500"
              />
            </div>
            <div className="lg:col-span-6 py-8 lg:px-12 flex flex-col justify-center">
              <p className="text-xs font-mono text-[#5D655B] dark:text-[#9BA49A] mb-3">
                Featured Dish · {leadRecipe.cookTime} · {leadRecipe.difficulty}
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-medium text-[#1C241E] dark:text-[#F3EFE6] group-hover:text-[#1E4631] dark:group-hover:text-[#74B88B] transition-colors mb-1.5">
                {leadRecipe.dishName}
              </h3>
              <p className="text-sm text-[#5D655B] dark:text-[#9BA49A] mb-5">
                {leadRecipe.teluguDishName}
              </p>
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E4631] dark:text-[#74B88B]">
                <span>Read recipe &amp; ingredients</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </div>
          </button>
        )}

        {/* Secondary Recipe Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 sm:gap-x-7 gap-y-8">
          {secondaryRecipes.map((recipe) => {
            const veg = products.find((p) => p.id === recipe.productId);
            const imgUrl = veg?.imageUrl || PRODUCT_FRESH_IMAGE_BY_ID[recipe.productId] || HERO_IMAGE_PATH;
            return (
              <button
                key={recipe.id}
                type="button"
                onClick={() => setActiveRecipe(recipe)}
                className="group text-left flex flex-col cursor-pointer"
              >
                <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#ECE6D8] dark:bg-[#1C231D] border border-[#DDD5C4]/80 dark:border-[#2B362C] mb-3">
                  <ProductImage
                    src={imgUrl}
                    alt={recipe.dishName}
                    title={recipe.dishName}
                    className="group-hover:scale-[1.04] transition-transform duration-500"
                  />
                </div>
                <p className="text-[11px] font-mono text-[#5D655B] dark:text-[#9BA49A] mb-1">
                  {recipe.cookTime} · {recipe.difficulty}
                </p>
                <h3 className="text-[15px] font-semibold text-[#1C241E] dark:text-[#F3EFE6] group-hover:text-[#1E4631] dark:group-hover:text-[#74B88B] transition-colors leading-snug line-clamp-1">
                  {recipe.dishName}
                </h3>
                <p className="text-xs text-[#6B7369] dark:text-[#8E988E] truncate mt-0.5">
                  {recipe.teluguDishName}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 6. Clean Typographic Visakhapatnam Delivery Directory */}
      <section
        id="delivery"
        className="border-t border-[#DDD5C4] dark:border-[#2B362C] bg-[#FFFEFA] dark:bg-[#131914] py-16 sm:py-20 scroll-mt-16"
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-medium tracking-[0.06em] text-[#1E4631] dark:text-[#E8C97E] mb-2">
                Active Coverage
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.02em] text-[#1C241E] dark:text-[#F3EFE6]">
                Delivering across {activeAreas.length} Visakhapatnam neighborhoods.
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#5D655B] dark:text-[#9BA49A] tabular-nums">
              {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg · +{formatINR(settings.extraChargePerKg)}/kg extra · 12-hour freshness promise
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 border-t border-[#DDD5C4] dark:border-[#2B362C]">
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
                  className="flex items-center justify-between gap-4 py-4 border-b border-[#DDD5C4] dark:border-[#2B362C] text-left group cursor-pointer"
                >
                  <span
                    className={`text-sm font-medium transition-colors ${
                      active
                        ? 'text-[#1E4631] dark:text-[#E8C97E] font-semibold'
                        : 'text-[#1C241E] dark:text-[#F3EFE6] group-hover:text-[#1E4631] dark:group-hover:text-[#74B88B]'
                    }`}
                  >
                    {area.name}
                    {active && <span className="ml-2 text-xs font-normal text-[#5D655B] dark:text-[#9BA49A]">(Selected)</span>}
                  </span>
                  <span className="font-mono text-xs text-[#5D655B] dark:text-[#9BA49A] tabular-nums">
                    {area.pincode}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. Deep Botanical Footer */}
      <footer id="support" className="bg-[#142119] dark:bg-[#0A0E0B] text-[#F3EFE6] border-t border-[#2B362C]/60 scroll-mt-16">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-14 pb-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-white/10">
            <div className="lg:col-span-5 space-y-4">
              <div className="inline-flex items-center gap-2.5">
                <Sprout className="w-5 h-5 text-[#E8C97E]" aria-hidden="true" />
                <span className="font-display text-3xl font-semibold tracking-[-0.02em]">
                  AHAAR
                </span>
              </div>
              <p className="text-sm text-[#C7D0C6] leading-relaxed max-w-sm">
                Morning-harvested Andhra vegetables weighed to your kitchen’s needs and delivered across Visakhapatnam each evening.
              </p>
              <p className="font-mono text-xs text-[#E8C97E] tabular-nums">
                {settings.deliveryTimingLabel} · {settings.deliveryWindow}
              </p>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-xs font-semibold tracking-[0.06em] text-[#C7D0C6]">Explore</h3>
              <ul className="space-y-2.5 text-sm text-[#F3EFE6]/85">
                <li><button type="button" onClick={() => scrollToSection('catalog')} className="hover:text-[#E8C97E] cursor-pointer">All Produce</button></li>
                <li><button type="button" onClick={() => scrollToSection('recipes')} className="hover:text-[#E8C97E] cursor-pointer">Recipe Index</button></li>
                <li><button type="button" onClick={() => scrollToSection('delivery')} className="hover:text-[#E8C97E] cursor-pointer">Delivery Areas</button></li>
                <li><button type="button" onClick={onOpenOrders} className="hover:text-[#E8C97E] cursor-pointer">My Orders</button></li>
                {isAdmin && onOpenAdmin && (
                  <li><button type="button" onClick={onOpenAdmin} className="text-[#74B88B] hover:text-[#E8C97E] cursor-pointer">Admin Console</button></li>
                )}
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-xs font-semibold tracking-[0.06em] text-[#C7D0C6]">Policies</h3>
              <ul className="space-y-2.5 text-sm text-[#F3EFE6]/85">
                <li><button type="button" onClick={() => setActivePolicy('freshness')} className="hover:text-[#E8C97E] cursor-pointer text-left">Freshness Guarantee</button></li>
                <li><button type="button" onClick={() => setActivePolicy('delivery')} className="hover:text-[#E8C97E] cursor-pointer text-left">Delivery Terms</button></li>
                <li><button type="button" onClick={() => setActivePolicy('privacy')} className="hover:text-[#E8C97E] cursor-pointer text-left">Privacy Policy</button></li>
              </ul>
            </div>

            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-xs font-semibold tracking-[0.06em] text-[#C7D0C6]">Support</h3>
              <div className="space-y-2.5 text-sm">
                <a
                  href={`tel:${(settings.supportPhone || '+91 891 255 0140').replace(/\s+/g, '')}`}
                  className="flex items-center gap-2 text-[#F3EFE6] hover:text-[#E8C97E]"
                >
                  <Phone className="w-4 h-4 text-[#E8C97E] shrink-0" aria-hidden="true" />
                  <span className="font-mono tabular-nums">{settings.supportPhone || '+91 891 255 0140'}</span>
                </a>
                <a
                  href={`mailto:${settings.supportEmail || 'care@ahaarfresh.in'}`}
                  className="flex items-center gap-2 text-[#F3EFE6] hover:text-[#E8C97E]"
                >
                  <Mail className="w-4 h-4 text-[#E8C97E] shrink-0" aria-hidden="true" />
                  <span className="truncate">{settings.supportEmail || 'care@ahaarfresh.in'}</span>
                </a>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#9BA49A]">
            <span>© {new Date().getFullYear()} AHAAR Fresh Vegetables · Visakhapatnam</span>
            <span>Evening Delivery · Cash or UPI on Delivery</span>
          </div>
        </div>
      </footer>

      {/* Policy Modal */}
      {activePolicy && (
        <div
          className="fixed inset-0 z-50 bg-[#0A0E0B]/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Store policy details"
          onClick={() => setActivePolicy(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-toast-pop bg-[#FFFEFA] dark:bg-[#171E18] border border-[#DDD5C4] dark:border-[#2B362C] rounded-2xl max-w-lg w-full p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 mb-3">
              <h3 className="font-display text-xl font-medium text-[#1C241E] dark:text-[#F3EFE6]">
                {activePolicy === 'freshness' && 'Freshness & Refund Policy'}
                {activePolicy === 'delivery' && 'Delivery Terms'}
                {activePolicy === 'privacy' && 'Privacy Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setActivePolicy(null)}
                aria-label="Close policy dialog"
                className="p-2 rounded-full text-[#5D655B] dark:text-[#9BA49A] hover:bg-[#ECE6D8] dark:hover:bg-[#2B362C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-sm text-[#5D655B] dark:text-[#C7D0C6] leading-relaxed space-y-3">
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
                    <strong className="text-[#1C241E] dark:text-[#F3EFE6]">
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

      <RecipeModal recipe={activeRecipe} onClose={() => setActiveRecipe(null)} />
      <BudgetBasketModal
        isOpen={isBudgetOpen}
        onClose={() => setIsBudgetOpen(false)}
        onOpenRecipe={(recipe) => setActiveRecipe(recipe)}
      />
    </div>
  );
}

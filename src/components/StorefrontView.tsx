import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CookingPot,
  Flame,
  Leaf,
  Mail,
  MapPin,
  MessageCircle,
  NotebookPen,
  Phone,
  Search,
  Sparkles,
  SunMedium,
  UtensilsCrossed,
  Wallet,
  Wheat,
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
import { AhaarMark } from './AhaarMark.tsx';
import { BudgetBasketModal } from './BudgetBasketModal.tsx';
import { CuratedBasketsSection } from './CuratedBasketsSection.tsx';
import { HarvestTimeline } from './HarvestTimeline.tsx';
import { SearchBarIdleAnimation } from './IdlePixelCanvas.tsx';
import { ProductCard } from './ProductCard.tsx';
import { ProductImage } from './ProductImage.tsx';
import { RecipeModal } from './RecipeModal.tsx';

type SortOption = 'popular' | 'price-asc' | 'price-desc' | 'name-asc';
type MealMood = 'all' | 'pappu' | 'sambar' | 'fry' | 'tadka';

export type StorefrontPage = 'home' | 'fresh' | 'combos' | 'recipes';

interface StorefrontViewProps {
  page?: StorefrontPage;
  onNavigatePage?: (page: StorefrontPage) => void;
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

const MEAL_MOODS: { id: MealMood; label: string; productIds: string[] }[] = [
  { id: 'all', label: 'Everything Fresh', productIds: [] },
  {
    id: 'pappu',
    label: 'Pappu & Dal',
    productIds: ['local-tomato', 'palak-spinach', 'gongura-leaves', 'bottle-gourd', 'red-onion', 'green-chilli', 'curry-leaves'],
  },
  {
    id: 'sambar',
    label: 'Sambar & Rasam',
    productIds: ['local-tomato', 'red-onion', 'ooty-carrot', 'bottle-gourd', 'purple-brinjal', 'farm-coriander', 'curry-leaves'],
  },
  {
    id: 'fry',
    label: 'Quick Fry',
    productIds: ['tender-okra', 'washed-potato', 'french-beans', 'paderu-beetroot', 'ooty-carrot', 'purple-brinjal'],
  },
  {
    id: 'tadka',
    label: 'Tadka & Spice',
    productIds: ['green-chilli', 'fresh-ginger', 'country-garlic', 'curry-leaves', 'farm-coriander', 'red-onion'],
  },
];

const AISLE_META: Record<
  string,
  { icon: ReactNode; telugu: string; tint: string }
> = {
  'daily-staples': {
    icon: <Flame className="w-5 h-5" aria-hidden="true" />,
    telugu: 'రోజువారీ',
    tint: 'bg-[#E6F1E8] dark:bg-[#192D1F] text-[#134A28] dark:text-[#7AD49B]',
  },
  'leafy-greens': {
    icon: <Leaf className="w-5 h-5" aria-hidden="true" />,
    telugu: 'ఆకుకూరలు',
    tint: 'bg-[#DFEFE2] dark:bg-[#172B1E] text-[#185832] dark:text-[#6EC990]',
  },
  'roots-tubers': {
    icon: <Wheat className="w-5 h-5" aria-hidden="true" />,
    telugu: 'దుంపలు',
    tint: 'bg-[#E8F2E6] dark:bg-[#1A2C1E] text-[#1F5E38] dark:text-[#86D9A5]',
  },
  'gourds-beans': {
    icon: <SunMedium className="w-5 h-5" aria-hidden="true" />,
    telugu: 'కాయగూరలు',
    tint: 'bg-[#E3EFE3] dark:bg-[#18291D] text-[#1A5430] dark:text-[#7ED39E]',
  },
  'herbs-aromatics': {
    icon: <Sparkles className="w-5 h-5" aria-hidden="true" />,
    telugu: 'పోపు',
    tint: 'bg-[#E7F0E9] dark:bg-[#1A2B20] text-[#134A28] dark:text-[#6EC990]',
  },
};

export function StorefrontView({
  page = 'home',
  onNavigatePage,
  onOpenAdmin,
  onOpenOrders,
  onOpenBasket,
  isIdle = false,
  sceneIndex = 0,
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
  const [selectedMood, setSelectedMood] = useState<MealMood>('all');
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
  const [activePolicy, setActivePolicy] = useState<'freshness' | 'delivery' | 'privacy' | null>(null);
  const [activeRecipe, setActiveRecipe] = useState<AndhraRecipe | null>(null);
  const [showAllRecipes, setShowAllRecipes] = useState<boolean>(false);
  const [isBudgetOpen, setIsBudgetOpen] = useState<boolean>(false);
  const [heroSlide, setHeroSlide] = useState<number>(0);
  const [heroPaused, setHeroPaused] = useState<boolean>(false);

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

  const heroSlides = useMemo(
    () => [
      {
        id: 'harvest',
        badge: 'Fresh Morning Harvest · Visakhapatnam',
        headline: 'Your kitchen’s fresh list, home by dusk.',
        body: `Hand-picked from Anakapalle, Paderu, and local farms—weighed right before packing and delivered to ${selectedArea?.name || 'your home'} ${settings.deliveryTimingLabel.toLowerCase()}.`,
        image: HERO_IMAGE_PATH,
        alt: 'Freshly harvested Andhra vegetables ready for home kitchens',
        primaryLabel: 'Browse Today’s Harvest',
        primaryTarget: 'catalog' as const,
        secondaryLabel: 'Combo Packs',
        secondaryTarget: 'baskets' as const,
      },
      {
        id: 'sunrise',
        badge: 'Dawn-Picked Leafy Greens & Herbs',
        headline: 'Picked at sunrise, crisp at dinner.',
        body: 'Cool morning dew locks in aroma for palak, gongura, curry leaves, and tender coriander before they reach your doorstep.',
        image: '/src/assets/images/morning_dew_light_1798556057311.jpg',
        alt: 'Morning dew sparkling on fresh leafy greens at sunrise',
        primaryLabel: 'Shop Leafy Greens',
        primaryTarget: 'catalog' as const,
        secondaryLabel: 'Explore Recipes',
        secondaryTarget: 'recipes' as const,
      },
      {
        id: 'combos',
        badge: 'Curated Weekly Kitchen Combos',
        headline: 'Smart family combos, zero guesswork.',
        body: 'Balanced everyday vegetable sets packed for 2, 4, or 5+ people—swap anything you already have in your kitchen.',
        image: '/src/assets/images/morning_dew_garden_1798556100941.jpg',
        alt: 'Lush sunlit morning garden harvest ready for weekly family combos',
        primaryLabel: 'View Combo Packs',
        primaryTarget: 'baskets' as const,
        secondaryLabel: 'Browse All Fresh',
        secondaryTarget: 'catalog' as const,
      },
    ],
    [selectedArea?.name, settings.deliveryTimingLabel],
  );

  useEffect(() => {
    if (page !== 'home' || heroPaused) return;
    const timer = window.setInterval(() => {
      setHeroSlide((prev) => (prev + 1) % heroSlides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [page, heroPaused, heroSlides.length]);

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
    const moodEntry = MEAL_MOODS.find((m) => m.id === selectedMood);
    const moodIds = moodEntry && moodEntry.id !== 'all' ? new Set(moodEntry.productIds) : null;

    const list = products.filter((p: Product) => {
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) return false;
      if (moodIds && !moodIds.has(p.id)) return false;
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
  }, [products, selectedCategoryId, selectedMood, searchQuery, inStockOnly, sortBy]);

  const activeHeading = useMemo(() => {
    if (selectedMood !== 'all') {
      const mood = MEAL_MOODS.find((m) => m.id === selectedMood);
      return mood ? `For ${mood.label}` : 'Fresh Harvest Shelf';
    }
    if (selectedCategoryId === 'all') return 'Fresh Harvest Shelf';
    return activeCategories.find((c) => c.id === selectedCategoryId)?.name || 'Fresh Harvest Shelf';
  }, [selectedCategoryId, selectedMood, activeCategories]);

  const scrollToSection = (id: string) => {
    if (onNavigatePage) {
      if (id === 'catalog' && page !== 'fresh') {
        onNavigatePage('fresh');
        return;
      }
      if (id === 'baskets' && page !== 'combos') {
        onNavigatePage('combos');
        return;
      }
      if (id === 'recipes' && page !== 'recipes') {
        onNavigatePage('recipes');
        return;
      }
      if (id === 'top' && page !== 'home') {
        onNavigatePage('home');
        return;
      }
    }
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const jumpToProduct = (product: Product) => {
    setSelectedCategoryId('all');
    setSelectedMood('all');
    setInStockOnly(false);
    setSearchQuery('');
    setSearchOpen(false);
    setHighlightedProductId(product.id);
    if (onNavigatePage && page !== 'fresh') {
      onNavigatePage('fresh');
    }
    window.setTimeout(() => {
      const el = document.getElementById(`product-${product.id}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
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
        : FEATURED_RECIPE_PRODUCT_IDS.slice(0, 6)
            .map((id) => ANDHRA_RECIPES_BY_PRODUCT_ID[id])
            .filter(Boolean),
    [showAllRecipes],
  );

  const whatsappHref = `https://wa.me/${(settings.supportWhatsApp || '+91 98480 55140').replace(/[^0-9]/g, '')}?text=${encodeURIComponent('Hi AHAAR, I have a question about fresh vegetables today.')}`;

  return (
    <div
      id="top"
      className="min-h-screen bg-[#F6F8F5] dark:bg-[#0D140F] text-[#132218] dark:text-[#F1F6F2] pb-24 transition-colors duration-200"
    >
      {/* 1. Mobile-First Neighborhood Strip & Clean Search */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
            <MapPin className="w-4 h-4 text-[#134A28] dark:text-[#6EC990] shrink-0" aria-hidden="true" />
            <label htmlFor="top-area-select" className="text-xs text-[#4B6152] dark:text-[#9CB2A2] shrink-0">
              Vizag ·
            </label>
            <div className="relative min-w-0 flex-1 sm:flex-initial">
              <select
                id="top-area-select"
                value={selectedArea?.id || ''}
                onChange={(e) => setSelectedAreaId(e.target.value)}
                className="appearance-none bg-transparent pr-5 py-1 text-xs sm:text-sm font-semibold text-[#132218] dark:text-[#F1F6F2] truncate max-w-full cursor-pointer focus:outline-none"
              >
                {activeAreas.map((area) => (
                  <option key={area.id} value={area.id} className="bg-white dark:bg-[#141E17]">
                    {area.name} ({area.pincode})
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-[#4B6152] dark:text-[#9CB2A2] pointer-events-none absolute right-0 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          <span className="hidden sm:inline text-xs font-mono text-[#4B6152] dark:text-[#9CB2A2] whitespace-nowrap shrink-0 tabular-nums">
            {settings.deliveryTimingLabel} · {settings.deliveryWindow}
          </span>
        </div>

        {/* Clean Search Bar */}
        <div ref={searchBoxRef} className="relative">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search
              className="w-4 h-4 text-[#5B7262] dark:text-[#9CB2A2] pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 z-10"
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
              placeholder="What’s on today’s list? (palak, tomato, ginger...)"
              aria-label="Search fresh vegetables"
              className="w-full h-12 pl-11 pr-12 rounded-2xl bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] text-sm text-[#132218] dark:text-[#F1F6F2] placeholder:text-[#6B8271] dark:placeholder:text-[#789180] focus:border-[#134A28] dark:focus:border-[#6EC990] shadow-xs transition-colors"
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
                className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full hover:bg-[#E8F1EA] dark:hover:bg-[#1F3225] flex items-center justify-center text-[#4B6152] dark:text-[#9CB2A2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </form>

          {searchOpen && !showSearchIdleFx && searchQuery.trim().length === 0 && (
            <div className="absolute left-0 right-0 mt-2 bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] rounded-2xl shadow-xl p-4 z-30">
              <p className="text-xs font-medium text-[#4B6152] dark:text-[#9CB2A2] mb-2.5">
                Popular in Vizag kitchens
              </p>
              <div className="flex flex-wrap gap-2">
                {products.slice(0, 6).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => jumpToProduct(item)}
                    className="px-3 py-1.5 rounded-xl bg-[#F3F7F4] dark:bg-[#1A291F] text-xs font-medium text-[#132218] dark:text-[#F1F6F2] hover:bg-[#E6F0E8] dark:hover:bg-[#233829] cursor-pointer"
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {searchOpen && searchQuery.trim().length > 0 && (
            <div className="absolute left-0 right-0 mt-2 bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] rounded-2xl shadow-xl overflow-hidden z-30">
              {searchMatches.length === 0 ? (
                <p className="px-4 py-3.5 text-sm text-[#4B6152] dark:text-[#9CB2A2]">
                  Nothing found for “{searchQuery.trim()}”.
                </p>
              ) : (
                <ul role="listbox" aria-label="Matching vegetables" className="divide-y divide-[#E8EFE9] dark:divide-[#24382A]">
                  {searchMatches.map((item) => {
                    const out = !item.isAvailable || item.stockKg <= 0;
                    return (
                      <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F] transition-colors">
                        <button
                          type="button"
                          onClick={() => jumpToProduct(item)}
                          className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="w-11 h-11 rounded-t-2xl rounded-b-lg overflow-hidden bg-[#EDF3EE] shrink-0">
                            <ProductImage src={item.imageUrl} alt={item.name} title={item.name} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#132218] dark:text-[#F1F6F2] truncate">
                              {item.name}
                            </p>
                            <p className="text-xs text-[#4B6152] dark:text-[#9CB2A2] truncate">
                              {item.teluguName ? `${item.teluguName} · ` : ''}
                              <span className="font-mono tabular-nums">{formatINR(item.pricePerKg)}/kg</span>
                            </p>
                          </div>
                        </button>
                        {!out && (
                          <button
                            type="button"
                            onClick={() => addToCart(item, '500 g', 500)}
                            className="btn-ahaar-glow px-3.5 h-9 rounded-xl text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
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
      </section>

      {/* 2. Pure Botanical-Green AHAAR Welcome Slideshow (Visible on Mobile & Desktop) */}
      {page === 'home' && (() => {
        const activeSlide = heroSlides[heroSlide] || heroSlides[0];
        return (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-6 sm:pb-8">
            <div
              className="relative rounded-[28px] overflow-hidden bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] grid grid-cols-1 lg:grid-cols-12 items-stretch retail-card-shadow"
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => setHeroPaused(false)}
              onTouchStart={() => setHeroPaused(true)}
              onTouchEnd={() => setHeroPaused(false)}
            >
              {/* Slide Copy */}
              <div
                key={`copy-${activeSlide.id}`}
                className="animate-slide-content order-2 lg:order-1 lg:col-span-7 p-5 sm:p-8 lg:p-11 flex flex-col justify-center gap-3.5 sm:gap-4"
              >
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#134A28] dark:text-[#6EC990]">
                  <AhaarMark className="w-6 h-6 shrink-0" />
                  <span>{activeSlide.badge}</span>
                </div>
                <h1 className="font-display text-[clamp(1.65rem,3.6vw,3.05rem)] font-medium leading-[1.1] tracking-[-0.02em] text-[#132218] dark:text-[#F1F6F2] text-balance">
                  {activeSlide.headline}
                </h1>
                <p className="text-sm sm:text-[15px] text-[#4B6152] dark:text-[#9CB2A2] leading-relaxed max-w-lg">
                  {activeSlide.body}
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => scrollToSection(activeSlide.primaryTarget)}
                    className="btn-ahaar-glow h-11 px-5 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <span>{activeSlide.primaryLabel}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection(activeSlide.secondaryTarget)}
                    className="btn-ahaar-soft h-11 px-4 rounded-xl bg-[#E8F1EA] hover:bg-[#DAE9DD] dark:bg-[#1B2F22] dark:hover:bg-[#233E2C] border border-[#C7DEC9] dark:border-[#6EC990]/25 text-[#134A28] dark:text-[#7AD49B] text-sm font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {activeSlide.secondaryLabel}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <p className="text-[11.5px] font-mono text-[#5B7262] dark:text-[#8CA894] tabular-nums">
                    {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg · Cash or UPI at the door
                  </p>

                  {/* Slide dots & arrow controls */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="Previous slide"
                      onClick={() =>
                        setHeroSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
                      }
                      className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-full border border-[#D9E4DA] dark:border-[#24382A] text-[#4B6152] dark:text-[#9CB2A2] hover:border-[#134A28] dark:hover:border-[#6EC990] cursor-pointer transition-colors"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <div className="flex items-center gap-1.5" role="tablist" aria-label="Intro slides">
                      {heroSlides.map((slide, idx) => (
                        <button
                          key={slide.id}
                          type="button"
                          role="tab"
                          aria-selected={idx === heroSlide}
                          aria-label={`Show slide ${idx + 1}: ${slide.badge}`}
                          onClick={() => setHeroSlide(idx)}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            idx === heroSlide
                              ? 'w-6 bg-[#134A28] dark:bg-[#6EC990]'
                              : 'w-2 bg-[#C2D6C5] dark:bg-[#2F4E3A] hover:bg-[#134A28]/60'
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="Next slide"
                      onClick={() => setHeroSlide((prev) => (prev + 1) % heroSlides.length)}
                      className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-full border border-[#D9E4DA] dark:border-[#24382A] text-[#4B6152] dark:text-[#9CB2A2] hover:border-[#134A28] dark:hover:border-[#6EC990] cursor-pointer transition-colors"
                    >
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Hero Image Crossfade Slideshow — Always visible on Mobile & Desktop */}
              <div className="order-1 lg:order-2 lg:col-span-5 relative p-3.5 pb-1 sm:p-4 lg:p-5 bg-[#EDF3EE] dark:bg-[#101A13]">
                <div className="relative w-full h-48 sm:h-60 lg:h-full lg:min-h-[320px] rounded-t-[110px] sm:rounded-t-[140px] rounded-b-2xl overflow-hidden border border-[#D9E4DA] dark:border-[#24382A]">
                  {heroSlides.map((slide, idx) => (
                    <img
                      key={slide.id}
                      src={slide.image}
                      alt={slide.alt}
                      referrerPolicy="no-referrer"
                      className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-out ${
                        idx === heroSlide
                          ? 'opacity-100 scale-100'
                          : 'opacity-0 scale-105 pointer-events-none'
                      }`}
                    />
                  ))}
                  {/* Soft bottom gradient for depth */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#091F12]/45 to-transparent"
                  />
                  {/* Slide progress bar */}
                  {!heroPaused && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[3px] bg-white/25 overflow-hidden"
                    >
                      <div
                        key={`progress-${heroSlide}`}
                        className="animate-slide-progress h-full bg-[#7BE3A1]"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {/* 3. Signature Courtyard-Arch Aisle Strip (Home & Fresh pages) */}
      {(page === 'home' || page === 'fresh') && (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-6 sm:pb-8">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="font-display text-xl sm:text-2xl font-medium text-[#132218] dark:text-[#F1F6F2]">
            {page === 'home' ? 'Shop by Category' : 'Fresh Categories'}
          </h2>
          {(selectedCategoryId !== 'all' || selectedMood !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('all');
                setSelectedMood('all');
              }}
              className="text-xs font-semibold text-[#134A28] dark:text-[#6EC990] cursor-pointer"
            >
              View All
            </button>
          )}
        </div>

        <div className="flex lg:grid lg:grid-cols-6 gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 lg:mx-0 lg:px-0">
          {activeCategories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            const meta = AISLE_META[cat.id] || {
              icon: <Leaf className="w-5 h-5" aria-hidden="true" />,
              telugu: 'తాజా',
              tint: 'bg-[#E6F1E8] dark:bg-[#192D1F] text-[#134A28] dark:text-[#7AD49B]',
            };
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategoryId(cat.id);
                  setSelectedMood('all');
                  scrollToSection('catalog');
                }}
                className={`shrink-0 w-[104px] sm:w-[116px] lg:w-auto flex flex-col items-center text-center gap-2 p-3 pt-4 rounded-t-[44px] rounded-b-2xl border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#134A28] dark:bg-[#1F6039] border-[#134A28] dark:border-[#2E7D4F] text-white shadow-sm'
                    : 'bg-white dark:bg-[#141E17] border-[#D9E4DA] dark:border-[#24382A] text-[#132218] dark:text-[#F1F6F2] hover:border-[#134A28] dark:hover:border-[#6EC990]'
                }`}
              >
                <span
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                    active ? 'bg-white/15 text-[#9BE8B6]' : meta.tint
                  }`}
                >
                  {meta.icon}
                </span>
                <span className="text-[11.5px] sm:text-xs font-semibold leading-tight line-clamp-2 min-h-[2.2em] flex items-center justify-center">
                  {cat.name}
                </span>
                <span
                  className={`text-[10.5px] leading-none ${
                    active ? 'text-white/80' : 'text-[#5B7262] dark:text-[#8CA894]'
                  }`}
                >
                  {meta.telugu}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => scrollToSection('baskets')}
            className="shrink-0 w-[104px] sm:w-[116px] lg:w-auto flex flex-col items-center text-center gap-2 p-3 pt-4 rounded-t-[44px] rounded-b-2xl border bg-[#E4F0E6] dark:bg-[#172E1F] border-[#C5DBC8] dark:border-[#2B4E37] text-[#134A28] dark:text-[#7AD49B] hover:border-[#134A28] dark:hover:border-[#6EC990] transition-all cursor-pointer"
          >
            <span className="w-12 h-12 rounded-full bg-[#134A28] dark:bg-[#2E7D4F] text-white flex items-center justify-center">
              <CookingPot className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11.5px] sm:text-xs font-semibold leading-tight line-clamp-2 min-h-[2.2em] flex items-center justify-center">
              Combo Packs
            </span>
            <span className="text-[10.5px] leading-none opacity-85">వారం సరుకులు</span>
          </button>
        </div>
      </section>
      )}

      {/* Home Quick Picks Preview (keeps Home airy & uncluttered) */}
      {page === 'home' && !loadingCatalog && products.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-10 sm:pb-12">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-medium text-[#132218] dark:text-[#F1F6F2]">
                Fresh Picks Today
              </h2>
              <p className="text-xs sm:text-sm text-[#5B7262] dark:text-[#8CA894] mt-0.5">
                Start with a few everyday favorites.
              </p>
            </div>
            <button
              type="button"
              onClick={() => scrollToSection('catalog')}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#134A28] dark:text-[#6EC990] whitespace-nowrap cursor-pointer"
            >
              <span>See all</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5">
            {products
              .filter((p) => p.isAvailable && p.stockKg > 0)
              .slice(0, 4)
              .map((product) => (
                <div key={product.id} className="h-full">
                  <ProductCard
                    product={product}
                    onOpenRecipe={(productId) => {
                      const recipe = ANDHRA_RECIPES_BY_PRODUCT_ID[productId];
                      if (recipe) setActiveRecipe(recipe);
                    }}
                  />
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Error Banner */}
      {catalogError && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-6">
          <div className="border border-[#B42318]/40 bg-[#FEF3F2] dark:bg-[#2C1616] rounded-2xl p-4 flex items-center justify-between gap-3">
            <p className="text-sm text-[#B42318] dark:text-[#FCA5A5]">{catalogError}</p>
            <button
              type="button"
              onClick={() => refreshCatalog()}
              className="px-4 h-9 rounded-xl border border-[#B42318] text-[#B42318] dark:text-[#FCA5A5] text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* 4. What's Cooking Tonight Filter + Arched Produce Shelf (Fresh page only) */}
      {page === 'fresh' && (
      <section
        id="catalog"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-1 pb-12 sm:pb-16 scroll-mt-16"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#134A28] dark:text-[#6EC990] mb-1">
              <UtensilsCrossed className="w-3.5 h-3.5" aria-hidden="true" />
              <span>What’s cooking tonight?</span>
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#132218] dark:text-[#F1F6F2]">
              {activeHeading}
            </h2>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {(selectedCategoryId !== 'all' || selectedMood !== 'all' || searchQuery || inStockOnly) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryId('all');
                  setSelectedMood('all');
                  setSearchQuery('');
                  setInStockOnly(false);
                }}
                className="h-9 px-3 rounded-xl border border-[#D9E4DA] dark:border-[#24382A] text-xs font-medium text-[#4B6152] dark:text-[#9CB2A2] whitespace-nowrap cursor-pointer"
              >
                Reset
              </button>
            )}

            <button
              type="button"
              aria-pressed={inStockOnly}
              onClick={() => setInStockOnly((prev) => !prev)}
              className={`h-9 px-3.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                inStockOnly
                  ? 'bg-[#134A28] dark:bg-[#1F6039] text-white border-[#134A28] dark:border-[#2E7D4F]'
                  : 'bg-white dark:bg-[#141E17] border-[#D9E4DA] dark:border-[#24382A] text-[#132218] dark:text-[#F1F6F2]'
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
              className="h-9 pl-3 pr-7 rounded-xl bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] text-xs font-semibold text-[#132218] dark:text-[#F1F6F2] cursor-pointer"
            >
              <option value="popular">Popular</option>
              <option value="price-asc">Low Price</option>
              <option value="price-desc">High Price</option>
              <option value="name-asc">A to Z</option>
            </select>
          </div>
        </div>

        {/* Dish Mood Filter Bar */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-5">
          {MEAL_MOODS.map((mood) => {
            const active = selectedMood === mood.id;
            return (
              <button
                key={mood.id}
                type="button"
                onClick={() => {
                  setSelectedMood(mood.id);
                  if (mood.id !== 'all') setSelectedCategoryId('all');
                }}
                className={`h-9 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#134A28] dark:bg-[#1F6039] border-[#134A28] dark:border-[#2E7D4F] text-white'
                    : 'bg-white dark:bg-[#141E17] border-[#D9E4DA] dark:border-[#24382A] text-[#4B6152] dark:text-[#9CB2A2] hover:border-[#134A28] dark:hover:border-[#6EC990]'
                }`}
              >
                {mood.label}
              </button>
            );
          })}
        </div>

        {loadingCatalog ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="rounded-t-[26px] rounded-b-2xl bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-[#EDF3EE] dark:bg-[#1C2A20]" />
                <div className="p-3 space-y-2.5">
                  <div className="h-4 w-2/3 bg-[#D9E4DA] dark:bg-[#24382A] rounded" />
                  <div className="h-9 w-full bg-[#E8F1EA] dark:bg-[#1A291F] rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-3xl bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A]">
            <p className="font-display text-xl text-[#132218] dark:text-[#F1F6F2] mb-1.5">
              Nothing matches “{searchQuery || activeHeading}”
            </p>
            <p className="text-sm text-[#4B6152] dark:text-[#9CB2A2] mb-5">
              Reset filters to see today’s full fresh shelf.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('all');
                setSelectedMood('all');
                setSearchQuery('');
                setInStockOnly(false);
              }}
              className="px-6 h-11 rounded-xl bg-[#134A28] dark:bg-[#1F6039] text-white text-sm font-semibold cursor-pointer"
            >
              Show Everything Fresh
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {filteredProducts.map((product) => (
              <div key={product.id} className="h-full">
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
      )}

      {/* 5. Simple Combo Packs (Combos page only) */}
      {page === 'combos' && (
      <CuratedBasketsSection
        onOpenBasket={onOpenBasket}
        onJumpToCategory={(categoryId) => {
          setSelectedCategoryId(categoryId);
          setSelectedMood('all');
          setInStockOnly(true);
          setSearchQuery('');
          scrollToSection('catalog');
        }}
      />
      )}

      {/* 6. Shop the Way You Like (Home page only) */}
      {page === 'home' && (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-10 sm:pb-12">
        <h2 className="font-display text-xl sm:text-2xl font-medium text-[#132218] dark:text-[#F1F6F2] mb-4">
          Shop the Way You Like
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {onOpenBasket && (
            <button
              type="button"
              onClick={onOpenBasket}
              className="text-left p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] hover:border-[#134A28] dark:hover:border-[#6EC990] flex items-start gap-4 transition-colors cursor-pointer"
            >
              <span className="w-12 h-12 rounded-t-[22px] rounded-b-xl bg-[#E6F1E8] dark:bg-[#1A2F21] text-[#134A28] dark:text-[#6EC990] flex items-center justify-center shrink-0">
                <NotebookPen className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-[#132218] dark:text-[#F1F6F2]">
                  Write My Own Kitchen List
                </h3>
                <p className="text-sm text-[#4B6152] dark:text-[#9CB2A2] mt-1 leading-relaxed">
                  Save your family’s usual grams and reorder in one tap next week.
                </p>
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsBudgetOpen(true)}
            className="text-left p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] hover:border-[#134A28] dark:hover:border-[#6EC990] flex items-start gap-4 transition-colors cursor-pointer"
          >
            <span className="w-12 h-12 rounded-t-[22px] rounded-b-xl bg-[#E6F1E8] dark:bg-[#1A2F21] text-[#134A28] dark:text-[#6EC990] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[#132218] dark:text-[#F1F6F2]">
                Fill by Budget
              </h3>
              <p className="text-sm text-[#4B6152] dark:text-[#9CB2A2] mt-1 leading-relaxed">
                Enter ₹150 or ₹300 and get a sensible fresh mix picked for your kitchen.
              </p>
            </div>
          </button>
        </div>
      </section>
      )}

      {/* 7. Morning-to-Dusk Journey (Combos & Recipes pages) */}
      {(page === 'combos' || page === 'recipes') && (
      <section className="border-t border-b border-[#D9E4DA] dark:border-[#24382A] bg-[#EDF3EE]/70 dark:bg-[#101913] py-10 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#132218] dark:text-[#F1F6F2] mb-2">
            From Sunrise Harvest to Dusk Drop-Off
          </h2>
          <p className="text-sm text-[#4B6152] dark:text-[#9CB2A2] mb-7">
            See how every order travels from farm beds to {selectedArea?.name || 'Visakhapatnam'}.
          </p>
          <HarvestTimeline
            deliveryTimingLabel={settings.deliveryTimingLabel}
            deliveryWindow={settings.deliveryWindow}
            activeAreaName={selectedArea?.name}
          />
        </div>
      </section>
      )}

      {/* 8. Kitchen Notebook Recipes (Recipes page only) */}
      {page === 'recipes' && (
      <section
        id="recipes"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 scroll-mt-16"
      >
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#132218] dark:text-[#F1F6F2]">
              From Our Kitchen Notebook
            </h2>
            <p className="text-sm text-[#4B6152] dark:text-[#9CB2A2] mt-1">
              Everyday Andhra dishes matched to today’s harvest.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAllRecipes((prev) => !prev)}
            className="text-xs sm:text-sm font-semibold text-[#134A28] dark:text-[#6EC990] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showAllRecipes ? 'Show less' : `See all (${ALL_ANDHRA_RECIPES.length})`}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-5">
          {visibleRecipes.map((recipe) => {
            const veg = products.find((p) => p.id === recipe.productId);
            const imgUrl = veg?.imageUrl || PRODUCT_FRESH_IMAGE_BY_ID[recipe.productId] || HERO_IMAGE_PATH;
            return (
              <button
                key={recipe.id}
                type="button"
                onClick={() => setActiveRecipe(recipe)}
                className="group text-left bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] rounded-t-[26px] rounded-b-2xl overflow-hidden flex flex-col cursor-pointer hover:shadow-md transition-shadow"
              >
                <div className="aspect-[4/3] w-full bg-[#EDF3EE] dark:bg-[#1C2A20] overflow-hidden">
                  <ProductImage
                    src={imgUrl}
                    alt={recipe.dishName}
                    title={recipe.dishName}
                    className="group-hover:scale-[1.04] transition-transform duration-500"
                  />
                </div>
                <div className="p-3 sm:p-3.5">
                  <h3 className="text-[13.5px] sm:text-sm font-semibold text-[#132218] dark:text-[#F1F6F2] line-clamp-1">
                    {recipe.dishName}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[#5B7262] dark:text-[#8CA894] mt-0.5 truncate">
                    {recipe.cookTime} · {recipe.difficulty}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
      )}

      {/* 9. Vizag Neighborhood Directory (Home page only) */}
      {page === 'home' && (
      <section
        id="delivery"
        className="border-t border-[#D9E4DA] dark:border-[#24382A] bg-white dark:bg-[#101913] py-10 sm:py-12 scroll-mt-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#132218] dark:text-[#F1F6F2] mb-1.5">
            Vizag Neighborhoods We Reach
          </h2>
          <p className="text-sm text-[#4B6152] dark:text-[#9CB2A2] mb-6">
            Tap your colony to see evening delivery details.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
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
                  className={`p-3 sm:p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#134A28] dark:bg-[#1F6039] border-[#134A28] dark:border-[#2E7D4F] text-white'
                      : 'bg-[#F6F8F5] dark:bg-[#141E17] border-[#D9E4DA] dark:border-[#24382A] text-[#132218] dark:text-[#F1F6F2] hover:border-[#134A28] dark:hover:border-[#6EC990]'
                  }`}
                >
                  <span className="block text-xs sm:text-sm font-semibold truncate">{area.name}</span>
                  <span className={`block text-[11px] font-mono tabular-nums mt-0.5 ${active ? 'text-[#BCE8CA]' : 'text-[#5B7262] dark:text-[#8CA894]'}`}>
                    {area.pincode}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
      )}

      {/* 10. Deep Forest-Green Support Footer with Official Logo */}
      <footer id="support" className="bg-[#0F2F1C] dark:bg-[#09120C] text-[#F1F6F2] border-t border-[#1F4A30] scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-8 border-b border-white/10">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2.5">
                <AhaarMark className="w-10 h-10" />
                <span className="font-display text-2xl font-semibold tracking-[0.02em]">AHAAR</span>
              </div>
              <p className="text-sm text-[#C7D9CC] leading-relaxed">
                Warm, honest morning produce for families across Visakhapatnam—packed by hand, delivered by dusk.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#7AD49B]">Explore</h3>
              <ul className="space-y-2 text-sm text-[#F1F6F2]/85">
                <li><button type="button" onClick={() => scrollToSection('catalog')} className="hover:text-[#7AD49B] cursor-pointer">Today’s Harvest</button></li>
                <li><button type="button" onClick={() => scrollToSection('baskets')} className="hover:text-[#7AD49B] cursor-pointer">Combo Packs</button></li>
                <li><button type="button" onClick={() => scrollToSection('recipes')} className="hover:text-[#7AD49B] cursor-pointer">Kitchen Notebook</button></li>
                <li><button type="button" onClick={onOpenOrders} className="hover:text-[#7AD49B] cursor-pointer">My Orders</button></li>
                {isAdmin && onOpenAdmin && (
                  <li><button type="button" onClick={onOpenAdmin} className="text-[#9BE8B6] hover:text-white cursor-pointer">Admin Console</button></li>
                )}
              </ul>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#7AD49B]">Good to Know</h3>
              <ul className="space-y-2 text-sm text-[#F1F6F2]/85">
                <li><button type="button" onClick={() => setActivePolicy('freshness')} className="hover:text-[#7AD49B] cursor-pointer">Freshness Promise</button></li>
                <li><button type="button" onClick={() => setActivePolicy('delivery')} className="hover:text-[#7AD49B] cursor-pointer">Delivery Fees &amp; Slots</button></li>
                <li><button type="button" onClick={() => setActivePolicy('privacy')} className="hover:text-[#7AD49B] cursor-pointer">Privacy Policy</button></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#7AD49B]">Reach Us</h3>
              <div className="space-y-2.5 text-sm">
                <a
                  href={`tel:${(settings.supportPhone || '+91 891 255 0140').replace(/\s+/g, '')}`}
                  className="flex items-center gap-2 text-[#F1F6F2] hover:text-[#7AD49B]"
                >
                  <Phone className="w-4 h-4 text-[#7AD49B] shrink-0" aria-hidden="true" />
                  <span className="font-mono tabular-nums">{settings.supportPhone || '+91 891 255 0140'}</span>
                </a>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-[#F1F6F2] hover:text-[#7AD49B]"
                >
                  <MessageCircle className="w-4 h-4 text-[#7AD49B] shrink-0" aria-hidden="true" />
                  <span>WhatsApp Us</span>
                </a>
                <a
                  href={`mailto:${settings.supportEmail || 'care@ahaarfresh.in'}`}
                  className="flex items-center gap-2 text-[#F1F6F2] hover:text-[#7AD49B]"
                >
                  <Mail className="w-4 h-4 text-[#7AD49B] shrink-0" aria-hidden="true" />
                  <span className="truncate">{settings.supportEmail || 'care@ahaarfresh.in'}</span>
                </a>
              </div>
            </div>
          </div>

          <div className="pt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#9AB5A2]">
            <span>© {new Date().getFullYear()} AHAAR · Visakhapatnam</span>
            <span>Cash or UPI on evening delivery</span>
          </div>
        </div>
      </footer>

      {/* Policy Dialog */}
      {activePolicy && (
        <div
          className="fixed inset-0 z-50 bg-[#07140B]/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Store policy details"
          onClick={() => setActivePolicy(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-toast-pop bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 mb-3">
              <h3 className="font-display text-xl font-medium text-[#132218] dark:text-[#F1F6F2]">
                {activePolicy === 'freshness' && 'Freshness Promise'}
                {activePolicy === 'delivery' && 'Delivery Fees & Slots'}
                {activePolicy === 'privacy' && 'Privacy Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setActivePolicy(null)}
                aria-label="Close"
                className="p-2 rounded-full text-[#4B6152] dark:text-[#9CB2A2] hover:bg-[#E8F1EA] dark:hover:bg-[#1D2F23] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-sm text-[#4B6152] dark:text-[#C7D9CC] leading-relaxed space-y-3">
              {activePolicy === 'freshness' && (
                <>
                  <p>
                    Every item is checked before packing. If anything reaches damaged or short in weight, message us within 12 hours with your Order ID.
                  </p>
                  <p>We’ll happily replace it in the next evening run or adjust your bill.</p>
                </>
              )}
              {activePolicy === 'delivery' && (
                <>
                  <p>
                    Orders placed before midnight arrive{' '}
                    <strong className="text-[#132218] dark:text-[#F1F6F2]">
                      {settings.deliveryTimingLabel} ({settings.deliveryWindow})
                    </strong>{' '}
                    across {activeAreas.length} Visakhapatnam neighborhoods.
                  </p>
                  <p>
                    Delivery is {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg, then +{formatINR(settings.extraChargePerKg)} per additional kg.
                  </p>
                </>
              )}
              {activePolicy === 'privacy' && (
                <>
                  <p>
                    We only use your name, phone, and address to deliver your order and send status updates.
                  </p>
                  <p>Your details are never sold or shared with advertisers.</p>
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

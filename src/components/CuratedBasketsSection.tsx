import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  CookingPot,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import {
  computeDeliveryCharge,
  computeUnitPrice,
  formatINR,
  formatWeightLabel,
  parseWeightGrams,
} from '../lib/pricing.ts';
import type { Product } from '../types/ahar.ts';
import { ProductImage } from './ProductImage.tsx';

interface ComboSlotTemplate {
  slotId: string;
  roleLabel: string;
  productId: string;
  defaultLabel: string;
  fallbackCategoryId: string;
}

interface ComboPack {
  id: 'couple' | 'family' | 'bigfamily';
  name: string;
  shortName: string;
  servesLabel: string;
  summary: string;
  slots: ComboSlotTemplate[];
}

const COMBO_PACKS: ComboPack[] = [
  {
    id: 'couple',
    name: '2 People Combo',
    shortName: '2 People',
    servesLabel: '4 days of home meals',
    summary:
      'Simple everyday mix for two—enough for dal, tomato curry, palak, and quick fries with zero waste.',
    slots: [
      { slotId: 'c-1', roleLabel: 'Daily staple', productId: 'local-tomato', defaultLabel: '1 kg', fallbackCategoryId: 'daily-staples' },
      { slotId: 'c-2', roleLabel: 'Daily staple', productId: 'red-onion', defaultLabel: '1 kg', fallbackCategoryId: 'roots-tubers' },
      { slotId: 'c-3', roleLabel: 'Root veggie', productId: 'washed-potato', defaultLabel: '1 kg', fallbackCategoryId: 'roots-tubers' },
      { slotId: 'c-4', roleLabel: 'Greens', productId: 'palak-spinach', defaultLabel: '500 g', fallbackCategoryId: 'leafy-greens' },
      { slotId: 'c-5', roleLabel: 'Quick fry', productId: 'tender-okra', defaultLabel: '500 g', fallbackCategoryId: 'gourds-beans' },
      { slotId: 'c-6', roleLabel: 'Herb', productId: 'farm-coriander', defaultLabel: '250 g', fallbackCategoryId: 'leafy-greens' },
    ],
  },
  {
    id: 'family',
    name: 'Family Combo',
    shortName: '3–4 People',
    servesLabel: 'Full week of cooking',
    summary:
      'Our everyday Andhra home combo—made for sambar, pappu, vankaya curry, crispy bhindi, and fresh tadka.',
    slots: [
      { slotId: 'e-1', roleLabel: 'Daily staple', productId: 'local-tomato', defaultLabel: '1 kg', fallbackCategoryId: 'daily-staples' },
      { slotId: 'e-2', roleLabel: 'Daily staple', productId: 'red-onion', defaultLabel: '2 kg', fallbackCategoryId: 'roots-tubers' },
      { slotId: 'e-3', roleLabel: 'Root veggie', productId: 'washed-potato', defaultLabel: '1 kg', fallbackCategoryId: 'roots-tubers' },
      { slotId: 'e-4', roleLabel: 'Sweet root', productId: 'ooty-carrot', defaultLabel: '500 g', fallbackCategoryId: 'roots-tubers' },
      { slotId: 'e-5', roleLabel: 'Curry pick', productId: 'purple-brinjal', defaultLabel: '500 g', fallbackCategoryId: 'daily-staples' },
      { slotId: 'e-6', roleLabel: 'Quick fry', productId: 'tender-okra', defaultLabel: '500 g', fallbackCategoryId: 'gourds-beans' },
      { slotId: 'e-7', roleLabel: 'Greens', productId: 'palak-spinach', defaultLabel: '500 g', fallbackCategoryId: 'leafy-greens' },
      { slotId: 'e-8', roleLabel: 'Spice', productId: 'green-chilli', defaultLabel: '250 g', fallbackCategoryId: 'herbs-aromatics' },
      { slotId: 'e-9', roleLabel: 'Herb', productId: 'curry-leaves', defaultLabel: '250 g', fallbackCategoryId: 'herbs-aromatics' },
    ],
  },
  {
    id: 'bigfamily',
    name: 'Big Family Combo',
    shortName: '5+ People',
    servesLabel: 'Big kitchen weekly pack',
    summary:
      'Bigger packs of daily staples paired with beetroot, bottle gourd, beans, leafy greens, ginger, and garlic.',
    slots: [
      { slotId: 'f-1', roleLabel: 'Daily staple', productId: 'local-tomato', defaultLabel: '2 kg', fallbackCategoryId: 'daily-staples' },
      { slotId: 'f-2', roleLabel: 'Daily staple', productId: 'red-onion', defaultLabel: '2 kg', fallbackCategoryId: 'roots-tubers' },
      { slotId: 'f-3', roleLabel: 'Root veggie', productId: 'washed-potato', defaultLabel: '2 kg', fallbackCategoryId: 'roots-tubers' },
      { slotId: 'f-4', roleLabel: 'Sweet root', productId: 'ooty-carrot', defaultLabel: '1 kg', fallbackCategoryId: 'roots-tubers' },
      { slotId: 'f-5', roleLabel: 'Root veggie', productId: 'paderu-beetroot', defaultLabel: '500 g', fallbackCategoryId: 'roots-tubers' },
      { slotId: 'f-6', roleLabel: 'Gourd', productId: 'bottle-gourd', defaultLabel: '1 kg', fallbackCategoryId: 'gourds-beans' },
      { slotId: 'f-7', roleLabel: 'Beans', productId: 'french-beans', defaultLabel: '500 g', fallbackCategoryId: 'gourds-beans' },
      { slotId: 'f-8', roleLabel: 'Curry pick', productId: 'purple-brinjal', defaultLabel: '500 g', fallbackCategoryId: 'daily-staples' },
      { slotId: 'f-9', roleLabel: 'Greens', productId: 'palak-spinach', defaultLabel: '500 g', fallbackCategoryId: 'leafy-greens' },
      { slotId: 'f-10', roleLabel: 'Herb', productId: 'farm-coriander', defaultLabel: '500 g', fallbackCategoryId: 'leafy-greens' },
      { slotId: 'f-11', roleLabel: 'Aromatic', productId: 'fresh-ginger', defaultLabel: '250 g', fallbackCategoryId: 'herbs-aromatics' },
      { slotId: 'f-12', roleLabel: 'Aromatic', productId: 'country-garlic', defaultLabel: '250 g', fallbackCategoryId: 'herbs-aromatics' },
    ],
  },
];

interface ResolvedSlot {
  slot: ComboSlotTemplate;
  product: Product;
  selectedLabel: string;
  weightGrams: number;
  linePrice: number;
  isSwapped: boolean;
}

interface CuratedBasketsSectionProps {
  onOpenBasket?: () => void;
  onJumpToCategory: (categoryId: string) => void;
}

function isProductInStock(product: Product | undefined): product is Product {
  return Boolean(product && product.isAvailable && product.stockKg > 0);
}

function pickPackLabel(product: Product, preferredLabel: string): string {
  const options = product.quantityOptions.length > 0 ? product.quantityOptions : ['500 g'];
  if (options.includes(preferredLabel)) return preferredLabel;
  const preferredGrams = parseWeightGrams(preferredLabel);
  let best = options[0];
  let bestDiff = Math.abs(parseWeightGrams(best) - preferredGrams);
  for (const opt of options.slice(1)) {
    const diff = Math.abs(parseWeightGrams(opt) - preferredGrams);
    if (diff < bestDiff) {
      best = opt;
      bestDiff = diff;
    }
  }
  return best;
}

export function CuratedBasketsSection({ onOpenBasket }: CuratedBasketsSectionProps) {
  const { products, settings, addToCart, setIsCartOpen } = useStore();
  const [activePackId, setActivePackId] = useState<ComboPack['id']>('family');
  const [swappedProducts, setSwappedProducts] = useState<Record<string, string>>({});
  const [selectedLabels, setSelectedLabels] = useState<Record<string, string>>({});
  const [openSwapSlotId, setOpenSwapSlotId] = useState<string | null>(null);
  const [addedPackId, setAddedPackId] = useState<string | null>(null);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const inStockProducts = useMemo(() => products.filter(isProductInStock), [products]);

  const packSummaries = useMemo(() => {
    return COMBO_PACKS.map((pack) => {
      const slots: ResolvedSlot[] = [];
      for (const slot of pack.slots) {
        const overrideId = swappedProducts[slot.slotId];
        const requestedProduct = overrideId ? productMap.get(overrideId) : productMap.get(slot.productId);
        let resolvedProduct = isProductInStock(requestedProduct) ? requestedProduct : undefined;
        if (!resolvedProduct) {
          resolvedProduct =
            inStockProducts.find((p) => p.categoryId === slot.fallbackCategoryId) ||
            inStockProducts[0];
        }
        if (!resolvedProduct) continue;

        const labelOverride = selectedLabels[slot.slotId];
        const selectedLabel = pickPackLabel(resolvedProduct, labelOverride || slot.defaultLabel);
        const weightGrams = parseWeightGrams(selectedLabel);
        const linePrice = computeUnitPrice(resolvedProduct.pricePerKg, weightGrams);
        slots.push({
          slot,
          product: resolvedProduct,
          selectedLabel,
          weightGrams,
          linePrice,
          isSwapped: resolvedProduct.id !== slot.productId,
        });
      }
      const subtotal = slots.reduce((sum, s) => sum + s.linePrice, 0);
      const totalGrams = slots.reduce((sum, s) => sum + s.weightGrams, 0);
      return { pack, slots, subtotal, totalGrams };
    });
  }, [productMap, inStockProducts, swappedProducts, selectedLabels]);

  const activeSummary =
    packSummaries.find((e) => e.pack.id === activePackId) || packSummaries[0];

  const activeWeightKg = Number((activeSummary.totalGrams / 1000).toFixed(2));
  const activeDeliveryFee = computeDeliveryCharge(activeWeightKg, settings);
  const activeGrandTotal = Math.round((activeSummary.subtotal + activeDeliveryFee) * 100) / 100;

  const hasCustomizationsInActive = useMemo(() => {
    return activeSummary.pack.slots.some(
      (s) => Boolean(swappedProducts[s.slotId]) || Boolean(selectedLabels[s.slotId]),
    );
  }, [activeSummary.pack.slots, swappedProducts, selectedLabels]);

  useEffect(() => {
    if (!openSwapSlotId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenSwapSlotId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openSwapSlotId]);

  useEffect(() => {
    if (!addedPackId) return;
    const t = window.setTimeout(() => setAddedPackId(null), 4000);
    return () => window.clearTimeout(t);
  }, [addedPackId]);

  const handleSwapProduct = (slot: ComboSlotTemplate, nextProduct: Product) => {
    setSwappedProducts((prev) => {
      const next = { ...prev };
      if (nextProduct.id === slot.productId) delete next[slot.slotId];
      else next[slot.slotId] = nextProduct.id;
      return next;
    });
    setSelectedLabels((prev) => {
      const next = { ...prev };
      delete next[slot.slotId];
      return next;
    });
    setOpenSwapSlotId(null);
    setAddedPackId(null);
  };

  const handleResetPack = () => {
    const ids = new Set(activeSummary.pack.slots.map((s) => s.slotId));
    setSwappedProducts((prev) => {
      const next = { ...prev };
      for (const id of ids) delete next[id];
      return next;
    });
    setSelectedLabels((prev) => {
      const next = { ...prev };
      for (const id of ids) delete next[id];
      return next;
    });
    setOpenSwapSlotId(null);
    setAddedPackId(null);
  };

  const handleAddPackToBag = () => {
    for (const row of activeSummary.slots) {
      addToCart(row.product, row.selectedLabel, row.weightGrams);
    }
    setAddedPackId(activeSummary.pack.id);
  };

  const getSwapAlternatives = (row: ResolvedSlot): Product[] => {
    const others = inStockProducts.filter((p) => p.id !== row.product.id);
    const sameCategory = others.filter((p) => p.categoryId === row.slot.fallbackCategoryId);
    const differentCategory = others.filter((p) => p.categoryId !== row.slot.fallbackCategoryId);
    return [...sameCategory, ...differentCategory].slice(0, 6);
  };

  if (inStockProducts.length === 0) return null;

  return (
    <section
      id="baskets"
      className="py-12 sm:py-16 scroll-mt-16 border-t border-b border-[#D9E4DA] dark:border-[#24382A] bg-[#EDF3EE] dark:bg-[#101913]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#134A28] dark:text-[#6EC990] mb-1.5">
            <CookingPot className="w-4 h-4" aria-hidden="true" />
            <span>AHAAR Weekly Sets</span>
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#132218] dark:text-[#F1F6F2]">
            Combo Packs
          </h2>
          <p className="text-sm text-[#4B6152] dark:text-[#9CB2A2] mt-1">
            Easy weekly vegetable packs for Vizag homes. Tap Change to swap any item.
          </p>
        </div>

        {/* Clean Forest-Green Tabs */}
        <div
          role="tablist"
          aria-label="Choose a combo pack"
          className="grid grid-cols-3 gap-2 sm:gap-3 mb-6 max-w-2xl"
        >
          {packSummaries.map((entry) => {
            const isActive = entry.pack.id === activeSummary.pack.id;
            return (
              <button
                key={entry.pack.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActivePackId(entry.pack.id);
                  setOpenSwapSlotId(null);
                  setAddedPackId(null);
                }}
                className={`py-3 px-2.5 sm:px-4 rounded-2xl border text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#134A28] dark:bg-[#1F6039] border-[#134A28] dark:border-[#2E7D4F] text-white shadow-sm'
                    : 'bg-white dark:bg-[#141E17] border-[#D9E4DA] dark:border-[#24382A] text-[#132218] dark:text-[#F1F6F2] hover:border-[#134A28]/60 dark:hover:border-[#6EC990]/60'
                }`}
              >
                <span className="block text-xs sm:text-sm font-semibold leading-tight truncate">
                  {entry.pack.shortName}
                </span>
                <span
                  className={`block font-mono text-[11px] sm:text-xs tabular-nums mt-0.5 ${
                    isActive ? 'text-[#BCE8CA]' : 'text-[#5B7262] dark:text-[#96B09D]'
                  }`}
                >
                  {formatINR(entry.subtotal)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Green-Bordered Combo Card */}
        <div className="bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] rounded-3xl p-4 sm:p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10">
          <div className="lg:col-span-4 flex flex-col justify-between gap-5">
            <div>
              <p className="text-xs font-medium text-[#134A28] dark:text-[#6EC990]">
                {activeSummary.pack.servesLabel}
              </p>
              <h3 className="font-display text-2xl sm:text-[26px] font-medium text-[#132218] dark:text-[#F1F6F2] mt-1">
                {activeSummary.pack.name}
              </h3>
              <p className="text-sm text-[#4B6152] dark:text-[#9CB2A2] leading-relaxed mt-2">
                {activeSummary.pack.summary}
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t border-dashed border-[#D3E0D5] dark:border-[#2A4031]">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#4B6152] dark:text-[#9CB2A2]">
                  {activeSummary.slots.length} items ({formatWeightLabel(activeSummary.totalGrams)})
                </span>
                <span className="font-mono font-semibold tabular-nums text-[#132218] dark:text-[#F1F6F2]">
                  {formatINR(activeSummary.subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[#5B7262] dark:text-[#8CA894]">
                <span>Evening delivery fee</span>
                <span className="font-mono tabular-nums">{formatINR(activeDeliveryFee)}</span>
              </div>
              <div className="flex items-baseline justify-between pt-2 border-t border-[#E8EFE9] dark:border-[#24382A]">
                <span className="text-sm font-semibold text-[#132218] dark:text-[#F1F6F2]">
                  Total payable
                </span>
                <span className="font-mono text-xl font-bold tabular-nums text-[#134A28] dark:text-[#6EC990]">
                  {formatINR(activeGrandTotal)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleAddPackToBag}
                className="btn-ahaar-glow w-full h-12 rounded-2xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {addedPackId === activeSummary.pack.id ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Added to Your Bag</span>
                  </>
                ) : (
                  <>
                    <CookingPot className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Add Combo · {formatINR(activeSummary.subtotal)}</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between gap-3 pt-1">
                {addedPackId === activeSummary.pack.id ? (
                  <button
                    type="button"
                    onClick={() => setIsCartOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#134A28] dark:text-[#6EC990] cursor-pointer"
                  >
                    <span>Open Bag</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ) : onOpenBasket ? (
                  <button
                    type="button"
                    onClick={onOpenBasket}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#4B6152] dark:text-[#9CB2A2] hover:text-[#134A28] dark:hover:text-[#6EC990] cursor-pointer"
                  >
                    <span>Write custom list instead</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ) : (
                  <span />
                )}

                {hasCustomizationsInActive && (
                  <button
                    type="button"
                    onClick={handleResetPack}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#4B6152] dark:text-[#9CB2A2] hover:text-[#132218] dark:hover:text-[#F1F6F2] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <p className="text-[11px] text-[#5B7262] dark:text-[#8CA894] leading-relaxed">
                Daily farm prices, freshly weighed right before evening delivery.
              </p>
            </div>
          </div>

          <div className="lg:col-span-8">
            <p className="text-xs font-semibold text-[#4B6152] dark:text-[#9CB2A2] pb-3 border-b border-dashed border-[#D3E0D5] dark:border-[#2A4031]">
              Inside this combo
            </p>
            <ul className="divide-y divide-[#E8EFE9] dark:divide-[#24382A]">
              {activeSummary.slots.map((row) => {
                const isSwapOpen = openSwapSlotId === row.slot.slotId;
                const alternatives = isSwapOpen ? getSwapAlternatives(row) : [];
                const packOptions =
                  row.product.quantityOptions.length > 0
                    ? row.product.quantityOptions
                    : ['500 g'];

                return (
                  <li key={row.slot.slotId} className="py-3">
                    <div className="flex items-start sm:items-center gap-3">
                      <div className="w-12 h-12 rounded-t-[16px] rounded-b-lg overflow-hidden bg-[#EDF3EE] dark:bg-[#1C2A20] shrink-0">
                        <ProductImage
                          src={row.product.imageUrl}
                          alt={row.product.name}
                          title={row.product.name}
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-sm font-semibold text-[#132218] dark:text-[#F1F6F2] truncate">
                            {row.product.name}
                            {row.isSwapped && (
                              <span className="ml-1.5 text-[11px] font-medium text-[#134A28] dark:text-[#6EC990]">
                                (changed)
                              </span>
                            )}
                          </p>
                          <span className="font-mono text-sm font-semibold tabular-nums text-[#132218] dark:text-[#F1F6F2] shrink-0">
                            {formatINR(row.linePrice)}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2">
                          <div className="relative">
                            <label htmlFor={`b-pack-${row.slot.slotId}`} className="sr-only">
                              Weight for {row.product.name}
                            </label>
                            <select
                              id={`b-pack-${row.slot.slotId}`}
                              value={row.selectedLabel}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSelectedLabels((prev) => ({ ...prev, [row.slot.slotId]: val }));
                                setAddedPackId(null);
                              }}
                              className="appearance-none h-9 pl-3 pr-7 rounded-xl bg-[#F4F8F4] dark:bg-[#1A291F] border border-[#D9E4DA] dark:border-[#2A4231] text-xs font-medium font-mono tabular-nums text-[#132218] dark:text-[#F1F6F2] cursor-pointer"
                            >
                              {packOptions.map((opt) => (
                                <option key={opt} value={opt} className="bg-white dark:bg-[#141E17]">
                                  {opt}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              className="w-3.5 h-3.5 text-[#4B6152] dark:text-[#9CB2A2] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
                              aria-hidden="true"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setOpenSwapSlotId((curr) =>
                                curr === row.slot.slotId ? null : row.slot.slotId,
                              )
                            }
                            aria-expanded={isSwapOpen}
                            className={`h-9 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                              isSwapOpen
                                ? 'bg-[#134A28] dark:bg-[#1F6039] text-white border-[#134A28] dark:border-[#2E7D4F]'
                                : 'border-[#D9E4DA] dark:border-[#2A4231] text-[#132218] dark:text-[#F1F6F2] hover:border-[#134A28] dark:hover:border-[#6EC990]'
                            }`}
                          >
                            {isSwapOpen ? (
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>{isSwapOpen ? 'Done' : 'Change'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {isSwapOpen && (
                      <div className="mt-3 p-3 rounded-2xl bg-[#F4F8F4] dark:bg-[#1A291F] space-y-2">
                        <p className="text-[11.5px] font-medium text-[#4B6152] dark:text-[#9CB2A2]">
                          Replace with:
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {alternatives.map((alt) => {
                            const altLabel = pickPackLabel(alt, row.selectedLabel);
                            const altPrice = computeUnitPrice(alt.pricePerKg, parseWeightGrams(altLabel));
                            const isOriginal = alt.id === row.slot.productId;
                            return (
                              <button
                                key={alt.id}
                                type="button"
                                onClick={() => handleSwapProduct(row.slot, alt)}
                                className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] hover:border-[#134A28] dark:hover:border-[#6EC990] text-left cursor-pointer"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span className="w-9 h-9 rounded-lg overflow-hidden bg-[#EDF3EE] shrink-0">
                                    <ProductImage src={alt.imageUrl} alt={alt.name} title={alt.name} />
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block text-xs font-semibold text-[#132218] dark:text-[#F1F6F2] truncate">
                                      {alt.name}{isOriginal ? ' (Original)' : ''}
                                    </span>
                                    <span className="block text-[11px] text-[#5B7262] dark:text-[#96B09D]">
                                      {altLabel}
                                    </span>
                                  </span>
                                </span>
                                <span className="font-mono text-xs font-semibold tabular-nums text-[#134A28] dark:text-[#6EC990] shrink-0">
                                  {formatINR(altPrice)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

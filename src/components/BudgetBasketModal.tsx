import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChefHat,
  Plus,
  RefreshCw,
  ShoppingBag,
  Wallet,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { ANDHRA_RECIPES_BY_PRODUCT_ID, type AndhraRecipe } from '../data/andhraRecipes.ts';
import {
  computeDeliveryCharge,
  computeUnitPrice,
  formatINR,
  parseWeightGrams,
} from '../lib/pricing.ts';
import type { Product } from '../types/ahar.ts';
import { ProductImage } from './ProductImage.tsx';

type BudgetGoal = 'balanced' | 'essentials' | 'andhra_curry' | 'greens' | 'max_qty';

interface BudgetBasketModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenRecipe?: (recipe: AndhraRecipe) => void;
}

interface PackChoice {
  label: string;
  grams: number;
  price: number;
}

interface PlannedItem {
  product: Product;
  pack: PackChoice;
  selected: boolean;
}

const BUDGET_CHIPS = [150, 250, 350, 500, 750];

const GOAL_META: { id: BudgetGoal; label: string; hint: string }[] = [
  { id: 'balanced', label: 'Balanced', hint: 'Mix of staples, greens & veggies' },
  { id: 'essentials', label: 'Essentials', hint: 'Daily cooking basics first' },
  { id: 'andhra_curry', label: 'Andhra Curry', hint: 'Gongura, okra, brinjal & tadka' },
  { id: 'greens', label: 'Greens & Health', hint: 'Leafy, roots & light gourds' },
  { id: 'max_qty', label: 'Max Weight', hint: 'Most kg for your money' },
];

const SMART_COMBOS: { id: string; name: string; budget: number; goal: BudgetGoal; desc: string }[] = [
  { id: 'solo', name: 'Solo Week Pack', budget: 160, goal: 'essentials', desc: 'Compact everyday basics' },
  { id: 'feast', name: 'Andhra Curry Pack', budget: 240, goal: 'andhra_curry', desc: 'Tangy dal & fry combo' },
  { id: 'family', name: 'Family 4-Day Pack', budget: 380, goal: 'balanced', desc: 'Full kitchen refill' },
];

function getPackChoices(product: Product): PackChoice[] {
  const raw =
    product.quantityOptions && product.quantityOptions.length > 0
      ? product.quantityOptions
      : ['250 g', '500 g', '1 kg'];

  const seen = new Set<number>();
  const list: PackChoice[] = [];
  for (const label of raw) {
    const grams = parseWeightGrams(label);
    if (grams <= 0 || seen.has(grams)) continue;
    seen.add(grams);
    list.push({
      label,
      grams,
      price: computeUnitPrice(product.pricePerKg, grams),
    });
  }
  if (list.length === 0) {
    return [
      { label: '250 g', grams: 250, price: computeUnitPrice(product.pricePerKg, 250) },
      { label: '500 g', grams: 500, price: computeUnitPrice(product.pricePerKg, 500) },
      { label: '1 kg', grams: 1000, price: computeUnitPrice(product.pricePerKg, 1000) },
    ];
  }
  return list.sort((a, b) => a.grams - b.grams);
}

function getGoalPriorityIds(goal: BudgetGoal): string[] {
  switch (goal) {
    case 'essentials':
      return [
        'local-tomato',
        'red-onion',
        'washed-potato',
        'green-chilli',
        'country-garlic',
        'fresh-ginger',
        'curry-leaves',
        'farm-coriander',
        'tender-okra',
        'purple-brinjal',
      ];
    case 'andhra_curry':
      return [
        'gongura-leaves',
        'tender-okra',
        'purple-brinjal',
        'local-tomato',
        'red-onion',
        'green-chilli',
        'curry-leaves',
        'country-garlic',
        'fresh-ginger',
        'bottle-gourd',
      ];
    case 'greens':
      return [
        'palak-spinach',
        'farm-coriander',
        'ooty-carrot',
        'paderu-beetroot',
        'bottle-gourd',
        'french-beans',
        'curry-leaves',
        'gongura-leaves',
        'local-tomato',
      ];
    case 'max_qty':
      return [];
    case 'balanced':
    default:
      return [
        'local-tomato',
        'red-onion',
        'washed-potato',
        'palak-spinach',
        'tender-okra',
        'ooty-carrot',
        'green-chilli',
        'farm-coriander',
        'purple-brinjal',
        'bottle-gourd',
        'paderu-beetroot',
        'french-beans',
        'curry-leaves',
        'fresh-ginger',
        'country-garlic',
        'gongura-leaves',
      ];
  }
}

function buildSmartPlan(
  products: Product[],
  targetBudget: number,
  goal: BudgetGoal,
  includeDelivery: boolean,
  settings: Parameters<typeof computeDeliveryCharge>[1],
  seedOffset: number,
): PlannedItem[] {
  const available = products.filter((p) => p.isAvailable && p.stockKg > 0);
  if (available.length === 0 || targetBudget <= 0) return [];

  const maxItemsBudget = includeDelivery
    ? Math.max(0, targetBudget - (settings.baseCharge ?? 50))
    : targetBudget;

  if (maxItemsBudget <= 0) return [];

  const priority = getGoalPriorityIds(goal);

  const ranked = [...available].sort((a, b) => {
    if (goal === 'max_qty') {
      return a.pricePerKg - b.pricePerKg;
    }
    const ai = priority.indexOf(a.id);
    const bi = priority.indexOf(b.id);
    const rankA = ai === -1 ? 999 : ai;
    const rankB = bi === -1 ? 999 : bi;
    if (rankA !== rankB) return rankA - rankB;
    return a.name.localeCompare(b.name);
  });

  // Apply gentle shuffle rotation on seedOffset > 0 so "Shuffle" gives fresh picks
  const rotated =
    seedOffset > 0 && ranked.length > 2
      ? ranked.map((item, idx) => ({
          item,
          score: idx === 0 ? -1 : ((idx * 7 + seedOffset * 5) % ranked.length),
        }))
          .sort((a, b) => a.score - b.score)
          .map((x) => x.item)
      : ranked;

  const chosen: PlannedItem[] = [];
  let runningSubtotal = 0;
  let runningGrams = 0;

  for (const product of rotated) {
    const packs = getPackChoices(product);
    // Pick a friendly default pack size based on budget
    const preferredGrams =
      maxItemsBudget >= 450 && goal !== 'andhra_curry'
        ? 500
        : product.categoryId === 'herbs-aromatics' || product.pricePerKg >= 120
          ? 250
          : maxItemsBudget >= 240
            ? 500
            : 250;

    let pick =
      packs.find((p) => p.grams === preferredGrams) ||
      packs.find((p) => p.grams >= 250) ||
      packs[0];

    // If preferred pack doesn't fit, gracefully step down to smallest pack
    if (runningSubtotal + pick.price > maxItemsBudget) {
      pick = packs[0];
    }

    const nextSub = runningSubtotal + pick.price;
    const nextGrams = runningGrams + pick.grams;
    const nextDelivery = includeDelivery
      ? computeDeliveryCharge(nextGrams / 1000, settings)
      : 0;

    if (nextSub + nextDelivery <= targetBudget) {
      chosen.push({ product, pack: pick, selected: true });
      runningSubtotal = nextSub;
      runningGrams = nextGrams;
    }
  }

  // Upgrade pass if meaningful budget remains (e.g. upgrade 250g -> 500g or 500g -> 1kg)
  for (let i = 0; i < chosen.length; i += 1) {
    const entry = chosen[i];
    const packs = getPackChoices(entry.product);
    const nextPack = packs.find((p) => p.grams > entry.pack.grams);
    if (!nextPack) continue;

    const deltaPrice = nextPack.price - entry.pack.price;
    const deltaGrams = nextPack.grams - entry.pack.grams;
    const candidateSub = runningSubtotal + deltaPrice;
    const candidateDelivery = includeDelivery
      ? computeDeliveryCharge((runningGrams + deltaGrams) / 1000, settings)
      : 0;

    if (candidateSub + candidateDelivery <= targetBudget) {
      chosen[i] = { ...entry, pack: nextPack };
      runningSubtotal = candidateSub;
      runningGrams += deltaGrams;
    }
  }

  return chosen;
}

export function BudgetBasketModal({ isOpen, onClose, onOpenRecipe }: BudgetBasketModalProps) {
  const { products, settings, addToCart, setIsCartOpen } = useStore();

  const [budgetInput, setBudgetInput] = useState<string>('250');
  const [goal, setGoal] = useState<BudgetGoal>('balanced');
  const [includeDelivery, setIncludeDelivery] = useState<boolean>(true);
  const [shuffleSeed, setShuffleSeed] = useState<number>(0);
  const [items, setItems] = useState<PlannedItem[]>([]);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

  const numericBudget = Math.max(0, Math.min(10000, Number(budgetInput) || 0));

  // Rebuild smart suggestion when inputs change
  useEffect(() => {
    if (!isOpen) return;
    setItems(
      buildSmartPlan(products, numericBudget, goal, includeDelivery, settings, shuffleSeed),
    );
    setAddedFeedback(null);
  }, [isOpen, products, numericBudget, goal, includeDelivery, settings, shuffleSeed]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const selectedItems = useMemo(() => items.filter((it) => it.selected), [items]);
  const subtotal = useMemo(
    () => selectedItems.reduce((sum, it) => sum + it.pack.price, 0),
    [selectedItems],
  );
  const totalWeightKg = useMemo(
    () =>
      Math.round(
        (selectedItems.reduce((sum, it) => sum + it.pack.grams, 0) / 1000) * 100,
      ) / 100,
    [selectedItems],
  );
  const deliveryFee = useMemo(
    () => (selectedItems.length > 0 ? computeDeliveryCharge(totalWeightKg, settings) : 0),
    [selectedItems.length, totalWeightKg, settings],
  );
  const totalCost = includeDelivery ? subtotal + deliveryFee : subtotal;
  const remaining = Math.round((numericBudget - totalCost) * 100) / 100;
  const isOverBudget = remaining < 0;
  const progressPct =
    numericBudget > 0 ? Math.min(100, Math.round((totalCost / numericBudget) * 100)) : 0;

  // Additional fresh products not currently in `items` that fit in remaining budget
  const extraFitProducts = useMemo(() => {
    if (remaining <= 0) return [];
    const presentIds = new Set(items.map((it) => it.product.id));
    return products
      .filter((p) => p.isAvailable && p.stockKg > 0 && !presentIds.has(p.id))
      .map((p) => {
        const smallest = getPackChoices(p)[0];
        return { product: p, pack: smallest };
      })
      .filter(({ pack }) => {
        if (!includeDelivery) return pack.price <= remaining;
        const nextDelivery = computeDeliveryCharge(totalWeightKg + pack.grams / 1000, settings);
        return subtotal + pack.price + nextDelivery <= numericBudget;
      })
      .slice(0, 6);
  }, [remaining, items, products, includeDelivery, totalWeightKg, settings, subtotal, numericBudget]);

  // Dynamic Andhra recipe ideas based on currently selected items
  const matchingRecipes = useMemo(() => {
    const selectedIds = new Set(selectedItems.map((it) => it.product.id));
    const list: AndhraRecipe[] = [];
    for (const id of selectedIds) {
      const r = ANDHRA_RECIPES_BY_PRODUCT_ID[id];
      if (r && !list.some((x) => x.id === r.id)) {
        list.push(r);
      }
      if (list.length >= 3) break;
    }
    return list;
  }, [selectedItems]);

  const toggleItem = (productId: string) => {
    setItems((prev) =>
      prev.map((it) =>
        it.product.id === productId ? { ...it, selected: !it.selected } : it,
      ),
    );
    setAddedFeedback(null);
  };

  const changePack = (productId: string, label: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.product.id !== productId) return it;
        const nextPack = getPackChoices(it.product).find((p) => p.label === label);
        return nextPack ? { ...it, pack: nextPack, selected: true } : it;
      }),
    );
    setAddedFeedback(null);
  };

  const addExtraFitItem = (product: Product, pack: PackChoice) => {
    setItems((prev) => {
      if (prev.some((x) => x.product.id === product.id)) {
        return prev.map((x) =>
          x.product.id === product.id ? { ...x, pack, selected: true } : x,
        );
      }
      return [...prev, { product, pack, selected: true }];
    });
    setAddedFeedback(null);
  };

  const handleAutoFill = () => {
    if (extraFitProducts.length === 0) return;
    let curSub = subtotal;
    let curGrams = totalWeightKg * 1000;
    const toAdd: PlannedItem[] = [];
    for (const candidate of extraFitProducts) {
      const nextSub = curSub + candidate.pack.price;
      const nextGrams = curGrams + candidate.pack.grams;
      const nextDel = includeDelivery
        ? computeDeliveryCharge(nextGrams / 1000, settings)
        : 0;
      if (nextSub + nextDel <= numericBudget) {
        toAdd.push({ ...candidate, selected: true });
        curSub = nextSub;
        curGrams = nextGrams;
      }
    }
    if (toAdd.length > 0) {
      setItems((prev) => [...prev, ...toAdd]);
    }
  };

  const handleAddAllToCart = () => {
    if (selectedItems.length === 0) return;
    for (const entry of selectedItems) {
      addToCart(entry.product, entry.pack.label, entry.pack.grams);
    }
    setAddedFeedback(
      `Added ${selectedItems.length} item${selectedItems.length === 1 ? '' : 's'} (${formatINR(subtotal)}) to your basket.`,
    );
    setTimeout(() => {
      onClose();
      setIsCartOpen(true);
    }, 350);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B110E]/65 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Smart Budget Basket Planner"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full sm:max-w-3xl max-h-[92vh] sm:max-h-[88vh] flex flex-col bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden animate-toast-pop">
        {/* Header */}
        <div className="px-5 py-4 bg-[#111827] dark:bg-[#0C1410] text-white flex items-start justify-between gap-4 border-b border-transparent dark:border-[#2B362C] shrink-0">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#86EFAC]">
              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Smart Budget Finder</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold mt-0.5 leading-tight">
              Not sure what to buy? Enter your budget
            </h2>
            <p className="text-xs text-white/75 mt-0.5">
              We auto-pick fresh vegetables within your budget — uncheck anything you don&apos;t need or swap items live.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close budget planner"
            className="w-8 h-8 rounded-lg text-white/80 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5">
          {/* Quick Smart Packs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {SMART_COMBOS.map((combo) => (
              <button
                key={combo.id}
                type="button"
                onClick={() => {
                  setBudgetInput(String(combo.budget));
                  setGoal(combo.goal);
                  setShuffleSeed(0);
                }}
                className="text-left p-2.5 rounded-xl bg-[#F5F9F5] dark:bg-[#17241D] border border-[#DCEBDD] dark:border-[#263A2E] hover:border-[#1E4631] dark:hover:border-[#74B88B] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#111827] dark:text-white truncate">
                    {combo.name}
                  </span>
                  <span className="text-xs font-bold text-[#1E4631] dark:text-[#74B88B] tabular-nums">
                    ₹{combo.budget}
                  </span>
                </div>
                <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                  {combo.desc}
                </p>
              </button>
            ))}
          </div>

          {/* Budget Input + Delivery Toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-6 space-y-1.5">
              <label
                htmlFor="budget-amount-input"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]"
              >
                Your Total Budget (₹)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[#1E4631] dark:text-[#74B88B]">
                  ₹
                </span>
                <input
                  id="budget-amount-input"
                  type="number"
                  min={50}
                  max={10000}
                  step={10}
                  value={budgetInput}
                  onChange={(e) => {
                    setBudgetInput(e.target.value);
                    setShuffleSeed(0);
                  }}
                  className="w-full h-11 pl-8 pr-3 rounded-xl bg-[#F5F6F7] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] text-base font-bold text-[#111827] dark:text-white tabular-nums focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
                  placeholder="250"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BUDGET_CHIPS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setBudgetInput(String(amt));
                      setShuffleSeed(0);
                    }}
                    className={`px-2.5 h-7 rounded-md text-xs font-semibold border transition-colors cursor-pointer tabular-nums ${
                      numericBudget === amt
                        ? 'bg-[#1E4631] text-white border-[#1E4631]'
                        : 'bg-white dark:bg-[#1C241E] text-[#374151] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631]'
                    }`}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-6 space-y-2">
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C]">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#111827] dark:text-white">
                    Include delivery fee in budget
                  </p>
                  <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                    {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg (+{formatINR(settings.extraChargePerKg)}/kg)
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={includeDelivery}
                  onClick={() => setIncludeDelivery((v) => !v)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                    includeDelivery ? 'bg-[#1E4631]' : 'bg-[#CBD5E1] dark:bg-[#334155]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      includeDelivery ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShuffleSeed((s) => s + 1)}
                className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#2B362C] bg-white dark:bg-[#1C241E] hover:border-[#1E4631] dark:hover:border-[#74B88B] text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B]" />
                <span>Shuffle fresh mix</span>
              </button>
            </div>
          </div>

          {/* Goal / Style Selector */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Pick your basket style
            </p>
            <div className="flex flex-wrap gap-1.5">
              {GOAL_META.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  title={g.hint}
                  onClick={() => {
                    setGoal(g.id);
                    setShuffleSeed(0);
                  }}
                  className={`px-3 h-8 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    goal === g.id
                      ? 'bg-[#111827] dark:bg-[#1E4631] text-white border-[#111827] dark:border-[#1E4631]'
                      : 'bg-white dark:bg-[#1C241E] text-[#4B5563] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Budget Meter */}
          <div className="p-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#111827] dark:text-white tabular-nums">
                Selected: {selectedItems.length} items · {totalWeightKg} kg
              </span>
              <span
                className={`font-bold tabular-nums ${
                  isOverBudget
                    ? 'text-[#DC2626] dark:text-[#F87171]'
                    : 'text-[#1E4631] dark:text-[#74B88B]'
                }`}
              >
                {isOverBudget
                  ? `${formatINR(Math.abs(remaining))} over budget`
                  : `${formatINR(remaining)} remaining`}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#E5E7EB] dark:bg-[#2B362C] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isOverBudget ? 'bg-[#DC2626]' : 'bg-[#1E4631]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
              <span>
                Items: <strong className="text-[#111827] dark:text-white">{formatINR(subtotal)}</strong>
                {includeDelivery ? (
                  <>
                    {' · '}Delivery:{' '}
                    <strong className="text-[#111827] dark:text-white">{formatINR(deliveryFee)}</strong>
                  </>
                ) : (
                  ' · (excl. delivery)'
                )}
              </span>
              <span>
                Total: <strong className="text-[#111827] dark:text-white">{formatINR(totalCost)}</strong> / {formatINR(numericBudget)}
              </span>
            </div>
          </div>

          {/* Suggested Items Checklist */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#111827] dark:text-white">
                Choose what you want ({selectedItems.length}/{items.length} selected)
              </h3>
              {extraFitProducts.length > 0 && remaining >= 10 && (
                <button
                  type="button"
                  onClick={handleAutoFill}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E4631] dark:text-[#74B88B] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Auto-fill remaining</span>
                </button>
              )}
            </div>

            {includeDelivery && numericBudget <= (settings.baseCharge ?? 50) ? (
              <div className="p-5 rounded-xl bg-[#FFFBEB] dark:bg-[#3A280A]/40 border border-[#FDE68A] dark:border-[#92400E] text-xs text-[#92400E] dark:text-[#FCD34D]">
                With delivery included ({formatINR(settings.baseCharge)}), please enter more than {formatINR(settings.baseCharge)} or toggle off &ldquo;Include delivery fee&rdquo; to browse items-only budget.
              </div>
            ) : items.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-[#D1D5DB] dark:border-[#2B362C] text-center text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                Increase your budget slightly to match fresh vegetables from today&apos;s harvest.
              </div>
            ) : (
              <ul className="divide-y divide-[#E5E7EB] dark:divide-[#2B362C] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl overflow-hidden">
                {items.map((entry) => {
                  const packs = getPackChoices(entry.product);
                  return (
                    <li
                      key={entry.product.id}
                      className={`px-3 py-2.5 flex items-center gap-3 transition-colors ${
                        entry.selected
                          ? 'bg-white dark:bg-[#171E18]'
                          : 'bg-[#F9FAFB] dark:bg-[#0F1410] opacity-60'
                      }`}
                    >
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={entry.selected}
                        aria-label={`Include ${entry.product.name}`}
                        onClick={() => toggleItem(entry.product.id)}
                        className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          entry.selected
                            ? 'bg-[#1E4631] border-[#1E4631] text-white'
                            : 'bg-white dark:bg-[#1C241E] border-[#CBD5E1] dark:border-[#475569]'
                        }`}
                      >
                        {entry.selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </button>

                      <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#F6F4EE] dark:bg-[#EDE9DE] border border-[#E5E7EB] dark:border-[#2B362C] shrink-0">
                        <ProductImage
                          src={entry.product.imageUrl}
                          alt={entry.product.name}
                          title={entry.product.name}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#111827] dark:text-white truncate">
                          {entry.product.name}
                        </p>
                        <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] truncate">
                          {entry.product.teluguName ? `${entry.product.teluguName} · ` : ''}
                          {entry.product.originPlace || entry.product.categoryName}
                        </p>
                      </div>

                      <select
                        aria-label={`Weight for ${entry.product.name}`}
                        value={entry.pack.label}
                        onChange={(e) => changePack(entry.product.id, e.target.value)}
                        className="h-8 px-2 rounded-md bg-[#F5F6F7] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] cursor-pointer shrink-0"
                      >
                        {packs.map((p) => (
                          <option key={p.label} value={p.label}>
                            {p.label}
                          </option>
                        ))}
                      </select>

                      <span className="w-14 text-right text-sm font-bold text-[#111827] dark:text-white tabular-nums shrink-0">
                        {formatINR(entry.pack.price)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Swap / Add More That Fit Remaining Budget */}
          {extraFitProducts.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-[0.05em] text-[#4B5563] dark:text-[#9CA3AF]">
                More fresh items that fit your remaining {formatINR(remaining)}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {extraFitProducts.map(({ product, pack }) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addExtraFitItem(product, pack)}
                    className="flex items-center justify-between gap-2.5 p-2 rounded-xl border border-[#E5E7EB] dark:border-[#2B362C] bg-[#F9FAFB] dark:bg-[#1C241E] hover:border-[#1E4631] dark:hover:border-[#74B88B] text-left cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#F6F4EE] dark:bg-[#EDE9DE] shrink-0">
                        <ProductImage src={product.imageUrl} alt={product.name} title={product.name} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111827] dark:text-white truncate">
                          {product.name}
                        </p>
                        <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                          {pack.label} · {formatINR(pack.price)}
                        </p>
                      </div>
                    </div>
                    <span className="w-7 h-7 rounded-md bg-[#E8F2EA] dark:bg-[#19261D] text-[#134A28] dark:text-[#6BD496] flex items-center justify-center shrink-0">
                      <Plus className="w-4 h-4" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* What You Can Cook with This Basket */}
          {matchingRecipes.length > 0 && (
            <div className="p-3.5 rounded-xl bg-[#E8F2EA] dark:bg-[#14261B] border border-[#C5DBC8] dark:border-[#1E462C] space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#134A28] dark:text-[#6BD496]">
                <ChefHat className="w-4 h-4" />
                <span>Andhra dishes you can cook with this basket</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {matchingRecipes.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      if (onOpenRecipe) {
                        onClose();
                        onOpenRecipe(rec);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#1A2D22] border border-[#C5DBC8] dark:border-[#245235] text-xs font-medium text-[#132218] dark:text-[#ECF5EF] hover:border-[#134A28] cursor-pointer transition-colors"
                  >
                    {rec.dishName} ({rec.cookTime})
                  </button>
                ))}
              </div>
            </div>
          )}

          {addedFeedback && (
            <div className="p-3 rounded-xl bg-[#E8F2EA] dark:bg-[#19261D] text-[#134A28] dark:text-[#6BD496] text-xs font-semibold text-center">
              {addedFeedback}
            </div>
          )}
        </div>

        {/* Sticky Footer Action */}
        <div className="px-4 sm:px-6 py-3.5 bg-white dark:bg-[#0F1410] border-t border-[#E5E7EB] dark:border-[#2B362C] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs">
            <span className="text-[#6B7280] dark:text-[#9CA3AF] block">Basket subtotal</span>
            <span className="text-lg font-bold text-[#111827] dark:text-white tabular-nums">
              {formatINR(subtotal)}
              <span className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF] ml-1.5">
                + {formatINR(deliveryFee)} delivery
              </span>
            </span>
          </div>

          <button
            type="button"
            disabled={selectedItems.length === 0}
            onClick={handleAddAllToCart}
            className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-xl bg-[#1E4631] hover:bg-[#153323] text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Add {selectedItems.length} Selected to Cart</span>
          </button>
        </div>
      </div>
    </div>
  );
}

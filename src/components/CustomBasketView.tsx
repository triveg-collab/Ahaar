import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  ShoppingBasket,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import {
  deleteUserBasket,
  fetchUserBaskets,
  saveUserBasket,
} from '../lib/firestoreStore.ts';
import {
  computeDeliveryCharge,
  computeUnitPrice,
  formatINR,
  formatWeightLabel,
  parseWeightGrams,
} from '../lib/pricing.ts';
import type {
  BasketUnit,
  CustomBasketItem,
  Product,
  SavedCustomBasket,
} from '../types/ahar.ts';
import { ProductImage } from './ProductImage.tsx';

const GUEST_BASKETS_KEY = 'ahaar_custom_baskets_v1';

const UNIT_PRESETS: Record<BasketUnit, number[]> = {
  g: [100, 250, 500, 750],
  kg: [0.5, 1, 2, 5],
  pcs: [1, 2, 4, 6, 12],
};

function loadGuestBaskets(): SavedCustomBasket[] {
  try {
    const raw = window.localStorage.getItem(GUEST_BASKETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistGuestBaskets(list: SavedCustomBasket[]) {
  try {
    window.localStorage.setItem(GUEST_BASKETS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

function buildQuantityLabel(unit: BasketUnit, amount: number): string {
  const cleanAmt = Number.isInteger(amount)
    ? String(amount)
    : String(Number(amount.toFixed(2)));
  if (unit === 'pcs') {
    return amount === 1 ? '1 pc' : `${cleanAmt} pcs`;
  }
  return `${cleanAmt} ${unit}`;
}

function computeBasketWeightGrams(unit: BasketUnit, amount: number): number {
  const label = buildQuantityLabel(unit, amount);
  return Math.max(100, Math.min(20000, parseWeightGrams(label)));
}

function stepForUnit(unit: BasketUnit): number {
  if (unit === 'g') return 50;
  if (unit === 'kg') return 0.5;
  return 1;
}

interface CustomBasketViewProps {
  onBackToShop: () => void;
}

export function CustomBasketView({ onBackToShop }: CustomBasketViewProps) {
  const { user, isFirstOrderEligible, products, categories, settings, addToCart, setIsCartOpen } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');

  // Per-product unit & amount selection state
  const [pickerState, setPickerState] = useState<
    Record<string, { unit: BasketUnit; amount: string }>
  >({});

  // Current builder basket items
  const [draftItems, setDraftItems] = useState<CustomBasketItem[]>([]);
  const [basketName, setBasketName] = useState('');
  const [editingBasketId, setEditingBasketId] = useState<string | null>(null);

  // Saved baskets (Firestore for signed-in users, localStorage for guests)
  const [savedBaskets, setSavedBaskets] = useState<SavedCustomBasket[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [savingBasket, setSavingBasket] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const flashNotice = (msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const loadSaved = useCallback(async () => {
    if (!user) {
      setSavedBaskets(loadGuestBaskets());
      return;
    }
    setLoadingSaved(true);
    try {
      const list = await fetchUserBaskets(user.uid);
      setSavedBaskets(list);
    } catch {
      setSavedBaskets(loadGuestBaskets());
    } finally {
      setLoadingSaved(false);
    }
  }, [user]);

  useEffect(() => {
    loadSaved();
  }, [loadSaved]);

  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => c.isActive)
        .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)),
    [categories],
  );

  const availableProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => p.isAvailable && p.stockKg > 0)
      .filter((p) => selectedCategoryId === 'all' || p.categoryId === selectedCategoryId)
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          (p.teluguName || '').toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q),
      )
      .sort((a, b) => Number(Boolean(b.isPopular)) - Number(Boolean(a.isPopular)) || a.name.localeCompare(b.name));
  }, [products, searchQuery, selectedCategoryId]);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const getSelection = (prodId: string): { unit: BasketUnit; amount: string } => {
    return pickerState[prodId] || { unit: 'g', amount: '500' };
  };

  const setSelection = (prodId: string, unit: BasketUnit, amount: string) => {
    setPickerState((prev) => ({
      ...prev,
      [prodId]: { unit, amount },
    }));
  };

  const handleAddToDraft = (product: Product) => {
    const sel = getSelection(product.id);
    const parsedAmt = Number(sel.amount);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setErrorMsg(`Please enter a valid quantity for ${product.name}.`);
      return;
    }

    const weightGrams = computeBasketWeightGrams(sel.unit, parsedAmt);
    const maxGrams = Math.min(20000, Math.round(product.stockKg * 1000));
    if (weightGrams > maxGrams) {
      setErrorMsg(
        `Only ${product.stockKg} kg of ${product.name} is currently in stock.`,
      );
      return;
    }

    const quantityLabel = buildQuantityLabel(sel.unit, parsedAmt);
    const existingIdx = draftItems.findIndex(
      (i) => i.productId === product.id && i.unit === sel.unit,
    );
    if (existingIdx >= 0) {
      const nextAmt = Number((draftItems[existingIdx].amount + parsedAmt).toFixed(2));
      const nextGrams = computeBasketWeightGrams(sel.unit, nextAmt);
      if (nextGrams > maxGrams) {
        setErrorMsg(
          `Adding that would exceed available stock (${product.stockKg} kg max for ${product.name}).`,
        );
        return;
      }
      setDraftItems((prev) =>
        prev.map((item, i) =>
          i === existingIdx
            ? {
                ...item,
                amount: nextAmt,
                weightGrams: nextGrams,
                quantityLabel: buildQuantityLabel(sel.unit, nextAmt),
              }
            : item,
        ),
      );
    } else {
      setDraftItems((prev) => [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          teluguName: product.teluguName || '',
          unit: sel.unit,
          amount: parsedAmt,
          weightGrams,
          quantityLabel,
        },
      ]);
    }
    flashNotice(`Added ${product.name} (${quantityLabel}) to your custom basket.`);
  };

  const handleAdjustDraftItem = (index: number, deltaDir: 1 | -1) => {
    const target = draftItems[index];
    if (!target) return;
    const step = stepForUnit(target.unit);
    const nextAmt = Number((target.amount + deltaDir * step).toFixed(2));
    if (nextAmt <= 0) {
      setDraftItems((prev) => prev.filter((_, i) => i !== index));
      return;
    }
    const nextGrams = computeBasketWeightGrams(target.unit, nextAmt);
    const liveProd = productMap.get(target.productId);
    const maxGrams = liveProd
      ? Math.min(20000, Math.round(liveProd.stockKg * 1000))
      : 20000;
    if (deltaDir === 1 && nextGrams > maxGrams) {
      setErrorMsg(
        liveProd
          ? `Only ${liveProd.stockKg} kg of ${liveProd.name} is currently in stock.`
          : 'Maximum basket item weight reached (20 kg).',
      );
      return;
    }
    setErrorMsg(null);
    setDraftItems((prev) =>
      prev.map((item, i) =>
        i === index
          ? {
              ...item,
              amount: nextAmt,
              weightGrams: nextGrams,
              quantityLabel: buildQuantityLabel(item.unit, nextAmt),
            }
          : item,
      ),
    );
  };

  const handleRemoveDraftItem = (index: number) => {
    setDraftItems((prev) => prev.filter((_, i) => i !== index));
  };

  const draftSummary = useMemo(() => {
    let totalGrams = 0;
    let subtotal = 0;
    for (const item of draftItems) {
      const prod = productMap.get(item.productId);
      const pricePerKg = prod?.pricePerKg ?? 40;
      totalGrams += item.weightGrams;
      subtotal += computeUnitPrice(pricePerKg, item.weightGrams);
    }
    const totalWeightKg = Number((totalGrams / 1000).toFixed(2));
    const standardDeliveryCharge = computeDeliveryCharge(totalWeightKg, settings);
    const deliveryCharge = user && isFirstOrderEligible ? 0 : standardDeliveryCharge;
    return {
      totalGrams,
      totalWeightKg,
      subtotal,
      standardDeliveryCharge,
      deliveryCharge,
      total: subtotal > 0 ? Math.round((subtotal + deliveryCharge) * 100) / 100 : 0,
    };
  }, [draftItems, productMap, settings, user, isFirstOrderEligible]);

  const handleAddItemsToCart = (items: CustomBasketItem[], sourceLabel?: string) => {
    let added = 0;
    let skipped = 0;
    for (const item of items) {
      const liveProd = productMap.get(item.productId);
      if (!liveProd || !liveProd.isAvailable || liveProd.stockKg <= 0) {
        skipped += 1;
        continue;
      }
      addToCart(liveProd, item.quantityLabel, item.weightGrams);
      added += 1;
    }
    if (added > 0) {
      flashNotice(
        skipped > 0
          ? `Added ${added} item(s) to cart (${skipped} currently out of stock).`
          : `Added ${added} item(s)${sourceLabel ? ` from "${sourceLabel}"` : ''} to your cart!`,
      );
      setIsCartOpen(true);
    } else {
      setErrorMsg('None of the vegetables in this basket are currently in stock.');
    }
  };

  const handleSaveBasket = async () => {
    setErrorMsg(null);
    const name = basketName.trim();
    if (name.length < 2) {
      setErrorMsg('Please give your basket a short name (e.g., Weekly Curries).');
      return;
    }
    if (draftItems.length === 0) {
      setErrorMsg('Add at least one vegetable before saving your basket.');
      return;
    }

    setSavingBasket(true);
    try {
      if (user) {
        await saveUserBasket(user.uid, name, draftItems, editingBasketId || undefined);
        await loadSaved();
      } else {
        const existing = loadGuestBaskets();
        const id = editingBasketId || `guest_${Date.now()}`;
        const nextEntry: SavedCustomBasket = {
          id,
          userId: 'guest',
          name,
          items: draftItems,
          itemCount: draftItems.length,
          totalWeightKg: draftSummary.totalWeightKg,
        };
        const updated = editingBasketId
          ? existing.map((b) => (b.id === editingBasketId ? nextEntry : b))
          : [nextEntry, ...existing].slice(0, 15);
        persistGuestBaskets(updated);
        setSavedBaskets(updated);
      }
      setEditingBasketId(null);
      setBasketName('');
      flashNotice(`Saved "${name}" for one-tap reordering.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save basket.');
    } finally {
      setSavingBasket(false);
    }
  };

  const handleLoadBasket = (basket: SavedCustomBasket) => {
    setDraftItems(basket.items.map((it) => ({ ...it })));
    setBasketName(basket.name);
    setEditingBasketId(basket.id);
    flashNotice(`Loaded "${basket.name}" into the builder.`);
  };

  const handleDeleteBasket = async (basketId: string) => {
    try {
      if (user) {
        await deleteUserBasket(user.uid, basketId);
        await loadSaved();
      } else {
        const updated = loadGuestBaskets().filter((b) => b.id !== basketId);
        persistGuestBaskets(updated);
        setSavedBaskets(updated);
      }
      setConfirmDeleteId(null);
      if (editingBasketId === basketId) {
        setEditingBasketId(null);
        setBasketName('');
      }
      flashNotice('Saved basket deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete basket.');
    }
  };

  const limitKg = settings.baseWeightLimitKg || 5;
  const meterRatio = Math.min(100, Math.round((draftSummary.totalWeightKg / limitKg) * 100));
  const remainingKg = Math.max(0, Number((limitKg - draftSummary.totalWeightKg).toFixed(2)));
  const isOverLimit = draftSummary.totalWeightKg > limitKg;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBackToShop}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-white mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Shop</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] dark:text-white tracking-tight flex items-center gap-2.5">
            <ShoppingBasket className="w-7 h-7 text-[#0C831F] dark:text-[#4ADE80] shrink-0" aria-hidden="true" />
            <span>Build Your Own Basket</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#6B7280] dark:text-[#9CA3AF] mt-1">
            Hand-pick your exact vegetables in <strong>grams (g)</strong>, <strong>kilograms (kg)</strong>, or <strong>pieces (pcs)</strong>. Save reusable baskets for weekly orders.
          </p>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 bg-[#F0FDF4] dark:bg-[#14301E] border border-[#BBF7D0] dark:border-[#1E5631] rounded-xl text-xs sm:text-sm text-[#166534] dark:text-[#86EFAC] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#0C831F] dark:text-[#4ADE80] shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl text-xs sm:text-sm text-[#991B1B] dark:text-[#FCA5A5] flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Saved Custom Baskets Strip */}
      <section className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-4 sm:p-5 space-y-3 retail-card-shadow">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#111827] dark:text-white inline-flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#0C831F] dark:text-[#4ADE80]" aria-hidden="true" />
            <span>Your Saved Baskets ({savedBaskets.length})</span>
          </h2>
          <span className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
            {user ? 'Synced to your AHAAR account' : 'Saved on this device (sign in to sync)'}
          </span>
        </div>

        {loadingSaved ? (
          <div className="h-20 rounded-xl bg-[#F3F4F6] dark:bg-[#1A251F] animate-pulse" />
        ) : savedBaskets.length === 0 ? (
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            Build a vegetable mix below and give it a name to save it for one-tap weekly reordering.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {savedBaskets.map((bsk) => (
              <div
                key={bsk.id}
                className="p-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#18231D] border border-[#E5E7EB] dark:border-[#26352C] flex flex-col justify-between gap-2.5"
              >
                <div>
                  <p className="text-sm font-bold text-[#111827] dark:text-white truncate">
                    {bsk.name}
                  </p>
                  <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                    {bsk.itemCount} items · ~{bsk.totalWeightKg} kg
                  </p>
                  <p className="text-[11px] text-[#4B5563] dark:text-[#D1D5DB] line-clamp-2 mt-1">
                    {bsk.items.map((it) => `${it.productName} (${it.quantityLabel})`).join(', ')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-[#E5E7EB] dark:border-[#26352C]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAddItemsToCart(bsk.items, bsk.name)}
                      className="px-2.5 h-7 rounded-md bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Add to Cart
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadBasket(bsk)}
                      className="px-2.5 h-7 rounded-md border border-[#E5E7EB] dark:border-[#2C3E33] hover:border-[#0C831F] text-[#111827] dark:text-[#F3F4F6] text-[11px] font-semibold cursor-pointer"
                    >
                      Load
                    </button>
                  </div>

                  {confirmDeleteId === bsk.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteBasket(bsk.id)}
                        className="px-2 h-7 rounded-md bg-[#DC2626] text-white text-[10px] font-semibold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-1.5 h-7 rounded-md text-[10px] text-[#6B7280] cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(bsk.id)}
                      aria-label={`Delete basket ${bsk.name}`}
                      className="p-1.5 rounded-md text-[#6B7280] hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Main Builder Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Vegetable Picker */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-4 space-y-3 retail-card-shadow">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search vegetables to add to your basket..."
                className="w-full h-10 pl-10 pr-4 rounded-lg bg-[#F5F6F7] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] text-sm text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className={`px-3 h-8 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategoryId === 'all'
                    ? 'bg-[#0C831F] text-white border-[#0C831F]'
                    : 'bg-[#F9FAFB] dark:bg-[#1A251F] text-[#4B5563] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2C3E33]'
                }`}
              >
                All ({products.filter((p) => p.isAvailable && p.stockKg > 0).length})
              </button>
              {activeCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`px-3 h-8 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategoryId === cat.id
                      ? 'bg-[#0C831F] text-white border-[#0C831F]'
                      : 'bg-[#F9FAFB] dark:bg-[#1A251F] text-[#4B5563] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2C3E33]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {availableProducts.map((prod) => {
              const sel = getSelection(prod.id);
              const parsedAmt = Math.max(0, Number(sel.amount) || 0);
              const estGrams =
                parsedAmt > 0 ? computeBasketWeightGrams(sel.unit, parsedAmt) : 0;
              const estPrice =
                estGrams > 0 ? computeUnitPrice(prod.pricePerKg, estGrams) : 0;
              const qtyLabel =
                parsedAmt > 0 ? buildQuantityLabel(sel.unit, parsedAmt) : '';

              return (
                <div
                  key={prod.id}
                  className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-3.5 space-y-3 retail-card-shadow"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-16 h-14 rounded-xl overflow-hidden bg-[#F6F4EE] dark:bg-[#EDE9DE] border border-[#E5E7EB] dark:border-[#26352C] shrink-0">
                      <ProductImage src={prod.imageUrl} alt={prod.name} title={prod.name} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#111827] dark:text-white truncate">
                        {prod.name}
                      </p>
                      {prod.teluguName && (
                        <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] truncate">
                          {prod.teluguName}
                        </p>
                      )}
                      <p className="text-xs font-semibold text-[#0C831F] dark:text-[#4ADE80] tabular-nums">
                        {formatINR(prod.pricePerKg)}/kg · {prod.stockKg} kg left
                      </p>
                    </div>
                  </div>

                  {/* Unit Toggle: g | kg | pcs */}
                  <div className="flex items-center gap-1 bg-[#F3F4F6] dark:bg-[#1A251F] p-1 rounded-lg">
                    {(['g', 'kg', 'pcs'] as BasketUnit[]).map((u) => {
                      const active = sel.unit === u;
                      return (
                        <button
                          key={u}
                          type="button"
                          onClick={() =>
                            setSelection(prod.id, u, String(UNIT_PRESETS[u][0]))
                          }
                          className={`flex-1 h-7 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0C831F] text-white'
                              : 'text-[#4B5563] dark:text-[#D1D5DB] hover:text-[#111827] dark:hover:text-white'
                          }`}
                        >
                          {u === 'g' ? 'Grams (g)' : u === 'kg' ? 'Kgs (kg)' : 'Pieces (pcs)'}
                        </button>
                      );
                    })}
                  </div>

                  {/* Quick Chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {UNIT_PRESETS[sel.unit].map((preset) => {
                      const selected = Number(sel.amount) === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setSelection(prod.id, sel.unit, String(preset))}
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer tabular-nums ${
                            selected
                              ? 'bg-[#E6F4E8] dark:bg-[#14301E] border-[#0C831F] dark:border-[#22C55E] text-[#0C831F] dark:text-[#4ADE80]'
                              : 'bg-[#F9FAFB] dark:bg-[#18231D] border-[#E5E7EB] dark:border-[#2C3E33] text-[#4B5563] dark:text-[#D1D5DB]'
                          }`}
                        >
                          {buildQuantityLabel(sel.unit, preset)}
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Amount + Add Button */}
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={sel.unit === 'kg' ? 0.25 : 1}
                      step={sel.unit === 'kg' ? 0.25 : sel.unit === 'g' ? 50 : 1}
                      aria-label={`Quantity for ${prod.name} in ${sel.unit}`}
                      value={sel.amount}
                      onChange={(e) => setSelection(prod.id, sel.unit, e.target.value)}
                      className="w-24 h-9 px-2.5 rounded-lg bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] text-xs font-mono tabular-nums text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddToDraft(prod)}
                      className="flex-1 h-9 px-3 rounded-lg bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="truncate">
                        Add {qtyLabel} · {formatINR(estPrice)}
                      </span>
                    </button>
                  </div>

                  {sel.unit === 'pcs' && (
                    <p className="text-[10.5px] text-[#6B7280] dark:text-[#9CA3AF]">
                      Approx. weight: ~{formatWeightLabel(estGrams)} (1 pc ≈ 350 g billed by live rate)
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Sticky Custom Basket Summary */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-5 space-y-4 retail-card-shadow">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#26352C] pb-3">
            <h2 className="text-base font-bold text-[#111827] dark:text-white">
              Custom Basket ({draftItems.length})
            </h2>
            {draftItems.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDraftItems([]);
                  setEditingBasketId(null);
                  setBasketName('');
                }}
                className="text-xs font-semibold text-[#DC2626] dark:text-[#F87171] hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {draftItems.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <ShoppingBasket className="w-8 h-8 text-[#9CA3AF] mx-auto" aria-hidden="true" />
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                Choose vegetables on the left in grams, kgs, or pieces to assemble your basket.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E5E7EB] dark:divide-[#26352C] max-h-72 overflow-y-auto pr-1">
              {draftItems.map((item, idx) => {
                const prod = productMap.get(item.productId);
                const estPrice = computeUnitPrice(prod?.pricePerKg ?? 40, item.weightGrams);
                return (
                  <li
                    key={`${item.productId}-${item.unit}-${idx}`}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#111827] dark:text-[#F3F4F6] truncate">
                        {item.productName}
                      </p>
                      <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                        {item.quantityLabel} (~{formatWeightLabel(item.weightGrams)}) · {formatINR(estPrice)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Decrease ${item.productName}`}
                        onClick={() => handleAdjustDraftItem(idx, -1)}
                        className="w-6 h-6 rounded border border-[#E5E7EB] dark:border-[#2C3E33] flex items-center justify-center text-[#111827] dark:text-white cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Increase ${item.productName}`}
                        onClick={() => handleAdjustDraftItem(idx, 1)}
                        className="w-6 h-6 rounded border border-[#E5E7EB] dark:border-[#2C3E33] flex items-center justify-center text-[#111827] dark:text-white cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.productName}`}
                        onClick={() => handleRemoveDraftItem(idx)}
                        className="w-6 h-6 rounded text-[#6B7280] hover:text-[#DC2626] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Flat Delivery Weight Meter */}
          <div className="p-3 bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#26352C] rounded-xl space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium">
              <span className="text-[#4B5563] dark:text-[#D1D5DB]">
                {draftSummary.totalWeightKg === 0
                  ? `${formatINR(settings.baseCharge)} flat delivery up to ${limitKg} kg`
                  : isOverLimit
                    ? `Above ${limitKg} kg (+${formatINR(settings.extraChargePerKg)}/kg extra)`
                    : remainingKg > 0
                      ? `Add ${remainingKg} kg more at same ${formatINR(settings.baseCharge)} flat fee`
                      : `Right at the ${limitKg} kg sweet spot`}
              </span>
              <span className="tabular-nums font-semibold text-[#0C831F] dark:text-[#4ADE80]">
                {draftSummary.totalWeightKg}/{limitKg} kg
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] dark:bg-[#26352C] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isOverLimit ? 'bg-[#F59E0B]' : 'bg-[#0C831F] dark:bg-[#22C55E]'
                }`}
                style={{ width: `${meterRatio}%` }}
              />
            </div>
          </div>

          <div className="space-y-1.5 text-xs pt-2 border-t border-[#E5E7EB] dark:border-[#26352C]">
            <div className="flex justify-between text-[#4B5563] dark:text-[#9CA3AF]">
              <span>Estimated Items Subtotal</span>
              <span className="font-semibold text-[#111827] dark:text-white tabular-nums">
                {formatINR(draftSummary.subtotal)}
              </span>
            </div>
            <div className="flex justify-between text-[#4B5563] dark:text-[#9CA3AF]">
              <span>
                Delivery Fee ({draftSummary.totalWeightKg} kg)
                {!user && (
                  <span className="block text-[10.5px] font-medium text-[#0C831F] dark:text-[#4ADE80]">
                    FREE on your 1st order!
                  </span>
                )}
              </span>
              <span className="font-semibold text-[#111827] dark:text-white tabular-nums text-right">
                {user && isFirstOrderEligible ? (
                  <span className="inline-flex items-center gap-1">
                    <span className="line-through text-[#9CA3AF] font-normal">
                      {formatINR(draftSummary.standardDeliveryCharge)}
                    </span>
                    <span className="text-[#0C831F] dark:text-[#4ADE80]">FREE</span>
                  </span>
                ) : (
                  formatINR(draftSummary.deliveryCharge)
                )}
              </span>
            </div>
            <div className="flex justify-between text-sm font-bold text-[#111827] dark:text-white pt-1.5 border-t border-[#E5E7EB] dark:border-[#26352C]">
              <span>Estimated Total</span>
              <span className="tabular-nums">{formatINR(draftSummary.total)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={draftItems.length === 0}
            onClick={() => handleAddItemsToCart(draftItems, basketName || undefined)}
            className="w-full h-11 rounded-xl bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Add Entire Basket to Cart</span>
          </button>

          {/* Save Basket Controls */}
          <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#26352C] space-y-2">
            <label
              htmlFor="custom-basket-name"
              className="block text-[11px] font-semibold text-[#4B5563] dark:text-[#D1D5DB]"
            >
              {editingBasketId ? 'Update Saved Basket Name' : 'Save this basket for next time'}
            </label>
            <div className="flex gap-2">
              <input
                id="custom-basket-name"
                type="text"
                maxLength={80}
                value={basketName}
                onChange={(e) => setBasketName(e.target.value)}
                placeholder="e.g., Weekly Curries"
                className="flex-1 h-9 px-3 rounded-lg bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] text-xs text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F]"
              />
              <button
                type="button"
                disabled={savingBasket || draftItems.length === 0}
                onClick={handleSaveBasket}
                className="px-3.5 h-9 rounded-lg border border-[#0C831F] dark:border-[#22C55E] text-[#0C831F] dark:text-[#4ADE80] hover:bg-[#0C831F] hover:text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {savingBasket ? 'Saving...' : editingBasketId ? 'Update' : 'Save'}
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

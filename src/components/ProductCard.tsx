import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Minus, Plus, UtensilsCrossed } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { computeUnitPrice, formatINR, parseWeightGrams } from '../lib/pricing.ts';
import type { Product } from '../types/ahar.ts';
import { ProductImage } from './ProductImage.tsx';

interface ProductCardProps {
  product: Product;
  highlighted?: boolean;
  onOpenRecipe?: (productId: string) => void;
}

export function ProductCard({ product, highlighted = false, onOpenRecipe }: ProductCardProps) {
  const { cart, addToCart, updateCartUnits } = useStore();
  const options = product.quantityOptions?.length
    ? product.quantityOptions
    : ['250 g', '500 g', '1 kg'];

  const defaultOption = options.includes('500 g') ? '500 g' : options[0];
  const [selectedOption, setSelectedOption] = useState<string>(defaultOption);
  const [customGrams, setCustomGrams] = useState<number>(750);
  const [customGramsInput, setCustomGramsInput] = useState<string>('750');
  const [justPicked, setJustPicked] = useState(false);

  useEffect(() => {
    if (!justPicked) return;
    const t = window.setTimeout(() => setJustPicked(false), 620);
    return () => window.clearTimeout(t);
  }, [justPicked]);

  const isCustomSelected = selectedOption === 'Custom';
  const effectiveWeightGrams = useMemo(
    () => parseWeightGrams(selectedOption, customGrams),
    [selectedOption, customGrams],
  );

  const effectiveLabel = isCustomSelected ? `${effectiveWeightGrams} g` : selectedOption;
  const packPrice = useMemo(
    () => computeUnitPrice(product.pricePerKg, effectiveWeightGrams),
    [product.pricePerKg, effectiveWeightGrams],
  );

  const isOutOfStock = !product.isAvailable || product.stockKg <= 0;
  const cartKey = `${product.id}__${effectiveLabel}__${effectiveWeightGrams}`;
  const cartEntry = cart.find((item) => item.key === cartKey);

  const handlePick = () => {
    setJustPicked(true);
    addToCart(product, effectiveLabel, effectiveWeightGrams);
  };

  return (
    <article
      id={`product-${product.id}`}
      className={`group h-full flex flex-col bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] rounded-t-[26px] rounded-b-2xl overflow-hidden scroll-mt-24 transition-all duration-200 hover:shadow-[0_12px_26px_-14px_rgba(19,74,40,0.22)] ${
        highlighted
          ? 'ring-2 ring-[#134A28] dark:ring-[#6EC990] ring-offset-2 ring-offset-[#F6F8F5] dark:ring-offset-[#0D140F] animate-item-highlight'
          : ''
      }`}
    >
      {/* Clean Arched Photo Frame */}
      <div className="p-2 pb-0">
        <div className="relative aspect-[4/3] w-full rounded-t-[20px] rounded-b-xl bg-[#EDF3EE] dark:bg-[#1C2A20] overflow-hidden shrink-0">
          <ProductImage
            src={product.imageUrl}
            alt={product.name}
            title={product.name}
            className={`transition-transform duration-500 ease-out ${
              isOutOfStock ? 'grayscale-[30%] brightness-[0.86]' : 'group-hover:scale-[1.05]'
            }`}
          />
          {isOutOfStock && (
            <div className="absolute top-2 right-2">
              <span className="px-2.5 py-1 bg-[#132218]/88 text-white text-[10.5px] font-semibold rounded-full shadow-sm">
                Sold Out
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Friendly Green Card Body */}
      <div className="flex-1 flex flex-col p-3 sm:p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[14px] sm:text-[15.5px] font-semibold text-[#132218] dark:text-[#F1F6F2] leading-snug line-clamp-1">
              {product.name}
            </h3>
            <p className="text-[11.5px] text-[#5B7262] dark:text-[#96B09D] truncate mt-0.5">
              {product.teluguName || product.categoryName}
            </p>
          </div>
          {onOpenRecipe && (
            <button
              type="button"
              onClick={() => onOpenRecipe(product.id)}
              aria-label={`Recipe for ${product.name}`}
              title={`See recipe with ${product.name}`}
              className="w-7 h-7 rounded-full bg-[#E8F1EA] dark:bg-[#1D3224] text-[#134A28] dark:text-[#6EC990] hover:bg-[#134A28] hover:text-white dark:hover:bg-[#6EC990] dark:hover:text-[#0D2215] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <UtensilsCrossed className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Controls Pinned Cleanly */}
        <div className="mt-auto pt-3 space-y-2.5">
          <div className="relative">
            <label htmlFor={`pack-${product.id}`} className="sr-only">
              Select weight for {product.name}
            </label>
            <select
              id={`pack-${product.id}`}
              disabled={isOutOfStock}
              value={selectedOption}
              onChange={(e) => setSelectedOption(e.target.value)}
              className="w-full appearance-none bg-[#F4F8F4] dark:bg-[#1A291F] border border-[#D9E4DA] dark:border-[#2A4231] rounded-xl pl-3 pr-7 h-10 text-xs font-medium text-[#132218] dark:text-[#F1F6F2] cursor-pointer disabled:cursor-not-allowed"
            >
              {options.map((opt) => {
                const g = parseWeightGrams(opt, customGrams);
                return (
                  <option key={opt} value={opt} className="bg-white dark:bg-[#141E17]">
                    {opt} · {formatINR(computeUnitPrice(product.pricePerKg, g))}
                  </option>
                );
              })}
              {product.allowCustomQuantity && (
                <option value="Custom" className="bg-white dark:bg-[#141E17]">
                  Custom weight
                </option>
              )}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#4B6152] dark:text-[#9CB2A2] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>

          {isCustomSelected && product.allowCustomQuantity && (
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`custom-${product.id}`} className="text-[11px] text-[#4B6152] dark:text-[#9CB2A2] shrink-0">
                Weight (g):
              </label>
              <input
                id={`custom-${product.id}`}
                type="number"
                min={100}
                max={10000}
                step={50}
                value={customGramsInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  setCustomGramsInput(raw);
                  const num = Number(raw);
                  if (raw.trim() !== '' && Number.isFinite(num) && num >= 100) {
                    setCustomGrams(Math.min(10000, Math.round(num)));
                  }
                }}
                onBlur={() => {
                  const num = Number(customGramsInput);
                  const clamped =
                    customGramsInput.trim() === '' || !Number.isFinite(num)
                      ? 250
                      : Math.max(100, Math.min(10000, Math.round(num)));
                  setCustomGrams(clamped);
                  setCustomGramsInput(String(clamped));
                }}
                className="w-20 px-2.5 h-9 text-xs font-mono tabular-nums border border-[#D9E4DA] dark:border-[#2A4231] rounded-lg bg-[#F4F8F4] dark:bg-[#1A291F] text-[#132218] dark:text-[#F1F6F2]"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="min-w-0">
              <div className="font-mono text-[15px] sm:text-base font-bold text-[#132218] dark:text-[#F1F6F2] tabular-nums leading-tight">
                {formatINR(packPrice)}
              </div>
              <div className="text-[10.5px] font-mono text-[#5B7262] dark:text-[#96B09D] tabular-nums truncate">
                {formatINR(product.pricePerKg)}/{product.unitLabel || 'kg'}
              </div>
            </div>

            {isOutOfStock ? (
              <span className="text-[11px] font-medium text-[#7B8F80] dark:text-[#5F7767] whitespace-nowrap shrink-0">
                Restocking
              </span>
            ) : cartEntry ? (
              <div className="relative shrink-0">
                {justPicked && (
                  <span
                    aria-hidden="true"
                    className="animate-pick-ripple pointer-events-none absolute inset-0 rounded-xl border-2 border-[#6EC990]"
                  />
                )}
                <div className="animate-stepper-pop inline-flex items-center rounded-xl overflow-hidden bg-[#134A28] dark:bg-[#2E7D4F] text-white h-10 shadow-sm">
                  <button
                    type="button"
                    aria-label={`Remove one ${product.name}`}
                    onClick={() => updateCartUnits(cartKey, -1)}
                    className="w-9 h-10 flex items-center justify-center hover:bg-black/15 transition-colors cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="min-w-[22px] flex items-center justify-center font-mono text-xs font-bold tabular-nums">
                    {justPicked ? (
                      <Check className="w-3.5 h-3.5 text-[#A5F3C1] animate-pick-check" aria-hidden="true" />
                    ) : (
                      cartEntry.units
                    )}
                  </span>
                  <button
                    type="button"
                    aria-label={`Add one more ${product.name}`}
                    onClick={() => {
                      setJustPicked(true);
                      updateCartUnits(cartKey, 1);
                    }}
                    className="w-9 h-10 flex items-center justify-center hover:bg-black/15 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handlePick}
                className="btn-pick-premium px-4 h-10 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pick</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

import { useMemo, useState } from 'react';
import { ChevronDown, Minus, Plus } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { PRODUCT_ORIGIN_BY_ID } from '../data/seedCatalog.ts';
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
  const originText =
    product.originPlace || PRODUCT_ORIGIN_BY_ID[product.id] || 'Visakhapatnam Farms';
  const shortOrigin = originText.split(',')[0].trim();

  return (
    <article
      id={`product-${product.id}`}
      className={`group h-full flex flex-col scroll-mt-24 transition-transform duration-200 ${
        highlighted
          ? 'ring-2 ring-[#1E4631] dark:ring-[#74B88B] ring-offset-4 ring-offset-[#F6F2E9] dark:ring-offset-[#0F1410] rounded-lg animate-item-highlight'
          : isOutOfStock
            ? 'opacity-90'
            : ''
      }`}
    >
      {/* Clean Unboxed Studio Frame */}
      <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#ECE6D8] dark:bg-[#1C231D] border border-[#DDD5C4]/80 dark:border-[#2B362C] mb-3">
        <ProductImage
          src={product.imageUrl}
          alt={product.name}
          title={product.name}
          className={`transition-transform duration-500 ease-out ${
            isOutOfStock ? 'grayscale-[25%] brightness-[0.88]' : 'group-hover:scale-[1.05]'
          }`}
        />
        {isOutOfStock && (
          <div className="absolute top-2.5 right-2.5">
            <span className="px-2.5 py-1 bg-[#1C241E]/88 dark:bg-[#0F1410]/90 text-[#F6F2E9] border border-white/15 text-[11px] font-semibold tracking-wide rounded-full shadow-sm">
              Sold Out
            </span>
          </div>
        )}
      </div>

      {/* Editorial Unboxed Metadata */}
      <div className="flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#5D655B] dark:text-[#9BA49A] mb-1">
          <span className="truncate">{shortOrigin}</span>
          <span className="font-mono tabular-nums shrink-0">
            {formatINR(product.pricePerKg)}/{product.unitLabel || 'kg'}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[15px] sm:text-base font-semibold text-[#1C241E] dark:text-[#F3EFE6] leading-snug line-clamp-1">
            {product.name}
          </h3>
          {onOpenRecipe && (
            <button
              type="button"
              onClick={() => onOpenRecipe(product.id)}
              className="text-[11px] font-medium text-[#1E4631] dark:text-[#74B88B] underline underline-offset-2 decoration-[#1E4631]/40 dark:decoration-[#74B88B]/40 hover:decoration-current whitespace-nowrap shrink-0 cursor-pointer"
            >
              Recipe
            </button>
          )}
        </div>

        {product.teluguName && (
          <p className="text-xs text-[#6B7369] dark:text-[#8E988E] truncate mt-0.5 mb-2.5">
            {product.teluguName}
          </p>
        )}

        {/* Controls pinned cleanly to shared baseline */}
        <div className="mt-auto space-y-2.5 pt-2.5 border-t border-[#DDD5C4]/80 dark:border-[#2B362C]">
          {/* Mobile (< sm): Compact Select */}
          <div className="sm:hidden relative">
            <label htmlFor={`pack-${product.id}`} className="sr-only">
              Select weight for {product.name}
            </label>
            <select
              id={`pack-${product.id}`}
              disabled={isOutOfStock}
              value={selectedOption}
              onChange={(e) => setSelectedOption(e.target.value)}
              className="w-full appearance-none bg-[#FFFEFA] dark:bg-[#171E18] border border-[#DDD5C4] dark:border-[#2B362C] rounded-lg pl-3 pr-7 h-10 text-xs font-medium text-[#1C241E] dark:text-[#F3EFE6] cursor-pointer disabled:cursor-not-allowed"
            >
              {options.map((opt) => {
                const g = parseWeightGrams(opt, customGrams);
                return (
                  <option key={opt} value={opt}>
                    {opt} — {formatINR(computeUnitPrice(product.pricePerKg, g))}
                  </option>
                );
              })}
              {product.allowCustomQuantity && <option value="Custom">Custom weight</option>}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#5D655B] dark:text-[#9BA49A] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>

          {/* Desktop / Tablet (sm+): Clean Inline Weight Tabs */}
          <div className="hidden sm:flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {options.map((opt) => {
              const active = selectedOption === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => setSelectedOption(opt)}
                  className={`text-[11.5px] pb-0.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed border-b ${
                    active
                      ? 'font-semibold text-[#1C241E] dark:text-[#F3EFE6] border-[#1E4631] dark:border-[#E8C97E]'
                      : 'font-normal text-[#5D655B] dark:text-[#9BA49A] border-transparent hover:text-[#1C241E] dark:hover:text-[#F3EFE6]'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
            {product.allowCustomQuantity && (
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={() => setSelectedOption('Custom')}
                className={`text-[11.5px] pb-0.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed border-b ${
                  isCustomSelected
                    ? 'font-semibold text-[#1C241E] dark:text-[#F3EFE6] border-[#1E4631] dark:border-[#E8C97E]'
                    : 'font-normal text-[#5D655B] dark:text-[#9BA49A] border-transparent hover:text-[#1C241E] dark:hover:text-[#F3EFE6]'
                }`}
              >
                Custom
              </button>
            )}
          </div>

          {isCustomSelected && product.allowCustomQuantity && (
            <div className="flex items-center gap-2">
              <label htmlFor={`custom-${product.id}`} className="text-[11px] text-[#5D655B] dark:text-[#9BA49A] shrink-0">
                Grams:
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
                className="w-20 px-2 h-8 text-xs font-mono tabular-nums border border-[#DDD5C4] dark:border-[#2B362C] rounded bg-[#FFFEFA] dark:bg-[#171E18] text-[#1C241E] dark:text-[#F3EFE6]"
              />
            </div>
          )}

          {/* Price + Action */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono text-[15px] font-semibold text-[#1C241E] dark:text-[#F3EFE6] tabular-nums leading-tight">
                {formatINR(packPrice)}
              </div>
              <div className="text-[10.5px] text-[#5D655B] dark:text-[#9BA49A] truncate">
                {effectiveLabel}
              </div>
            </div>

            {isOutOfStock ? (
              <button
                type="button"
                disabled
                className="px-3 h-9 text-xs font-medium text-[#8C948A] dark:text-[#667367] cursor-not-allowed whitespace-nowrap shrink-0"
              >
                Unavailable
              </button>
            ) : cartEntry ? (
              <div className="animate-stepper-pop inline-flex items-center rounded-full overflow-hidden bg-[#1E4631] dark:bg-[#2B5C3F] text-[#F6F2E9] shrink-0">
                <button
                  type="button"
                  aria-label={`Decrease quantity of ${product.name}`}
                  onClick={() => updateCartUnits(cartKey, -1)}
                  className="w-8 h-9 flex items-center justify-center hover:bg-[#153323] dark:hover:bg-[#214931] transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 font-mono text-xs font-semibold tabular-nums">
                  {cartEntry.units}
                </span>
                <button
                  type="button"
                  aria-label={`Increase quantity of ${product.name}`}
                  onClick={() => updateCartUnits(cartKey, 1)}
                  className="w-8 h-9 flex items-center justify-center hover:bg-[#153323] dark:hover:bg-[#214931] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => addToCart(product, effectiveLabel, effectiveWeightGrams)}
                className="px-4 h-9 rounded-full border border-[#1E4631] dark:border-[#74B88B] text-[#1E4631] dark:text-[#74B88B] hover:bg-[#1E4631] dark:hover:bg-[#2B5C3F] hover:text-[#F6F2E9] dark:hover:text-[#F6F2E9] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Add
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

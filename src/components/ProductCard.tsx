import { useMemo, useState } from 'react';
import { ChevronDown, MapPin, Minus, Plus, UtensilsCrossed } from 'lucide-react';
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
      className={`group h-full bg-white dark:bg-[#131C17] rounded-xl overflow-hidden flex flex-col border transition-all duration-200 scroll-mt-24 retail-card-shadow ${
        highlighted
          ? 'border-[#0C831F] dark:border-[#22C55E] ring-2 ring-[#0C831F] dark:ring-[#22C55E] ring-offset-2 dark:ring-offset-[#0B110E] animate-item-highlight'
          : isOutOfStock
            ? 'border-[#E5E7EB] dark:border-[#26352C] opacity-75'
            : 'border-[#E5E7EB] dark:border-[#26352C] hover:border-[#B7DFBD] dark:hover:border-[#3A6347]'
      }`}
    >
      {/* Seamless Studio Photo Frame */}
      <div className="relative aspect-[4/3] bg-[#F6F4EE] dark:bg-[#EDE9DE] overflow-hidden border-b border-[#EFECE4] dark:border-[#26352C]">
        <ProductImage
          src={product.imageUrl}
          alt={product.name}
          title={product.name}
          className={`transition-transform duration-300 ease-out ${
            isOutOfStock ? 'grayscale-[45%]' : 'group-hover:scale-[1.04]'
          }`}
        />

        {isOutOfStock && (
          <div className="absolute inset-0 bg-[#111827]/55 flex items-center justify-center p-2">
            <span className="px-2.5 py-1 bg-white dark:bg-[#131C17] text-[#111827] dark:text-white text-[11px] font-semibold rounded-md shadow-sm whitespace-nowrap">
              Out of Stock
            </span>
          </div>
        )}
      </div>

      {/* Clean BigBasket / Blinkit Card Body */}
      <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] text-[#6B7280] dark:text-[#9CA3AF] mb-1">
          <span className="inline-flex items-center gap-0.5 min-w-0 truncate">
            <MapPin className="w-3 h-3 text-[#0C831F] dark:text-[#4ADE80] shrink-0" aria-hidden="true" />
            <span className="truncate">{shortOrigin}</span>
          </span>
          <span className="tabular-nums font-medium whitespace-nowrap shrink-0">
            {formatINR(product.pricePerKg)}/{product.unitLabel || 'kg'}
          </span>
        </div>

        <h3 className="text-[13px] sm:text-[14px] font-semibold text-[#111827] dark:text-white leading-snug line-clamp-1">
          {product.name}
        </h3>
        <div className="flex items-center justify-between gap-1.5 mt-0.5 mb-2">
          <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] truncate">
            {product.teluguName || ''}
          </p>
          {onOpenRecipe && (
            <button
              type="button"
              onClick={() => onOpenRecipe(product.id)}
              className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#0C831F] dark:text-[#4ADE80] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UtensilsCrossed className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Recipe</span>
            </button>
          )}
        </div>

        {/* Pack Size + Price + Add Button pinned to shared baseline */}
        <div className="mt-auto space-y-2 pt-2 border-t border-[#F3F4F6] dark:border-[#223027]">
          {/* Mobile (< sm): Compact Dropdown */}
          <div className="sm:hidden">
            <label htmlFor={`pack-${product.id}`} className="sr-only">
              Select weight for {product.name}
            </label>
            <div className="relative">
              <select
                id={`pack-${product.id}`}
                disabled={isOutOfStock}
                value={selectedOption}
                onChange={(e) => setSelectedOption(e.target.value)}
                className="w-full appearance-none bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-lg pl-2.5 pr-6 h-9 text-xs font-medium text-[#111827] dark:text-[#F3F4F6] focus:border-[#0C831F] cursor-pointer disabled:cursor-not-allowed"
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
                className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#9CA3AF] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Desktop / Tablet (sm+): Compact Weight Chips */}
          <div className="hidden sm:flex flex-wrap gap-1">
            {options.map((opt) => {
              const active = selectedOption === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => setSelectedOption(opt)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                    active
                      ? 'bg-[#111827] dark:bg-[#22C55E] text-white dark:text-[#07160C] border-[#111827] dark:border-[#22C55E]'
                      : 'bg-white dark:bg-[#1A251F] text-[#374151] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2C3E33] hover:border-[#0C831F] dark:hover:border-[#4ADE80]'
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
                className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                  isCustomSelected
                    ? 'bg-[#111827] dark:bg-[#22C55E] text-white dark:text-[#07160C] border-[#111827] dark:border-[#22C55E]'
                    : 'bg-white dark:bg-[#1A251F] text-[#374151] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2C3E33] hover:border-[#0C831F] dark:hover:border-[#4ADE80]'
                }`}
              >
                Custom
              </button>
            )}
          </div>

          {isCustomSelected && product.allowCustomQuantity && (
            <div className="flex items-center gap-1.5">
              <label htmlFor={`custom-${product.id}`} className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] shrink-0">
                g:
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
                className="w-20 px-2 h-8 text-xs tabular-nums border border-[#E5E7EB] dark:border-[#2C3E33] rounded-md bg-white dark:bg-[#1A251F] text-[#111827] dark:text-white focus:border-[#0C831F]"
              />
            </div>
          )}

          {/* Price + ADD / Stepper */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="min-w-0">
              <div className="text-[15px] sm:text-[16px] font-bold text-[#111827] dark:text-white tabular-nums leading-tight">
                {formatINR(packPrice)}
              </div>
              <div className="text-[10.5px] text-[#6B7280] dark:text-[#9CA3AF] leading-tight truncate">
                {effectiveLabel}
              </div>
            </div>

            {isOutOfStock ? (
              <button
                type="button"
                disabled
                className="px-2.5 h-9 bg-[#F3F4F6] dark:bg-[#1A251F] text-[#9CA3AF] dark:text-[#6B7280] text-xs font-semibold rounded-lg cursor-not-allowed whitespace-nowrap shrink-0"
              >
                Sold out
              </button>
            ) : cartEntry ? (
              <div className="animate-stepper-pop inline-flex items-center rounded-lg overflow-hidden bg-[#0C831F] text-white shrink-0">
                <button
                  type="button"
                  aria-label={`Decrease quantity of ${product.name}`}
                  onClick={() => updateCartUnits(cartKey, -1)}
                  className="w-8 h-9 flex items-center justify-center hover:bg-[#0A6E1A] active:scale-95 transition-all cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-xs font-bold tabular-nums">
                  {cartEntry.units}
                </span>
                <button
                  type="button"
                  aria-label={`Increase quantity of ${product.name}`}
                  onClick={() => updateCartUnits(cartKey, 1)}
                  className="w-8 h-9 flex items-center justify-center hover:bg-[#0A6E1A] active:scale-95 transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => addToCart(product, effectiveLabel, effectiveWeightGrams)}
                className="px-4 h-9 bg-white dark:bg-[#16261C] border border-[#0C831F] dark:border-[#22C55E] text-[#0C831F] dark:text-[#4ADE80] hover:bg-[#0C831F] dark:hover:bg-[#22C55E] hover:text-white dark:hover:text-[#07160C] active:scale-[0.96] text-xs font-bold rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                ADD
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

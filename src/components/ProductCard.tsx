import { useMemo, useState } from 'react';
import { ChevronDown, Heart, Minus, Plus, UtensilsCrossed } from 'lucide-react';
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
  const { cart, addToCart, updateCartUnits, wishlistIds, toggleWishlist } = useStore();
  const isSaved = wishlistIds.has(product.id);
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

  const handleAdd = () => {
    addToCart(product, effectiveLabel, effectiveWeightGrams);
  };

  return (
    <article
      id={`product-${product.id}`}
      className={`group h-full flex flex-col bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl overflow-hidden scroll-mt-24 transition-colors duration-150 hover:border-[#134A28]/45 dark:hover:border-[#6BD496]/45 retail-card-shadow ${
        highlighted
          ? 'ring-2 ring-[#134A28] dark:ring-[#6BD496] ring-offset-2 ring-offset-[#F6F8F5] dark:ring-offset-[#0D140F] animate-item-highlight'
          : ''
      }`}
    >
      {/* Crisp Product Photo Frame */}
      <div className="relative aspect-[4/3] w-full bg-[#EDF3EE] dark:bg-[#1C2A20] overflow-hidden shrink-0">
        <ProductImage
          src={product.imageUrl}
          alt={product.name}
          title={product.name}
          className={`transition-transform duration-300 ease-out ${
            isOutOfStock ? 'grayscale-[35%] brightness-[0.82]' : 'group-hover:scale-[1.03]'
          }`}
        />
        <button
          type="button"
          onClick={() => void toggleWishlist(product)}
          aria-label={isSaved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={isSaved}
          title={isSaved ? 'Saved in wishlist' : 'Save to wishlist'}
          className={`absolute top-2.5 left-2.5 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer border ${
            isSaved
              ? 'bg-[#B42318] border-[#B42318] text-white'
              : 'bg-white/90 dark:bg-[#0D140F]/85 border-[#DAE4DC] dark:border-[#24382A] text-[#4B6152] dark:text-[#ECF5EF] hover:text-[#B42318] dark:hover:text-[#F97066]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
        </button>
        {isOutOfStock && (
          <div className="absolute top-2.5 right-2.5">
            <span className="px-2 py-0.5 bg-[#0D140F]/85 text-white text-[10.5px] font-semibold rounded-md">
              Out of stock
            </span>
          </div>
        )}
      </div>

      {/* Product Details */}
      <div className="flex-1 flex flex-col p-3 sm:p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[14px] sm:text-[15px] font-semibold text-[#132218] dark:text-[#ECF5EF] leading-snug line-clamp-1">
              {product.name}
            </h3>
            <p className="text-[11.5px] text-[#5B7262] dark:text-[#99BBA6] truncate mt-0.5">
              {product.teluguName || product.categoryName}
            </p>
          </div>
          {onOpenRecipe && (
            <button
              type="button"
              onClick={() => onOpenRecipe(product.id)}
              aria-label={`Recipe for ${product.name}`}
              title={`View recipe with ${product.name}`}
              className="w-7 h-7 rounded-md bg-[#F0F5F1] dark:bg-[#1A291F] text-[#134A28] dark:text-[#6BD496] hover:bg-[#134A28] hover:text-white dark:hover:bg-[#1D6F41] dark:hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <UtensilsCrossed className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Weight selector & add action */}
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
              className="w-full appearance-none bg-[#F6F8F5] dark:bg-[#1A291F] border border-[#DAE4DC] dark:border-[#24382A] rounded-lg pl-2.5 pr-7 h-9 text-xs font-medium text-[#132218] dark:text-[#ECF5EF] cursor-pointer disabled:cursor-not-allowed"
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
              className="w-3.5 h-3.5 text-[#4B6152] dark:text-[#99BBA6] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>

          {isCustomSelected && product.allowCustomQuantity && (
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`custom-${product.id}`} className="text-[11px] text-[#4B6152] dark:text-[#99BBA6] shrink-0">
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
                className="w-20 px-2.5 h-8 text-xs font-mono tabular-nums border border-[#DAE4DC] dark:border-[#24382A] rounded-md bg-[#F6F8F5] dark:bg-[#1A291F] text-[#132218] dark:text-[#ECF5EF]"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="min-w-0">
              <div className="font-mono text-[15px] sm:text-base font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums leading-tight">
                {formatINR(packPrice)}
              </div>
              <div className="text-[10.5px] font-mono text-[#5B7262] dark:text-[#99BBA6] tabular-nums truncate">
                {formatINR(product.pricePerKg)}/{product.unitLabel || 'kg'}
              </div>
            </div>

            {isOutOfStock ? (
              <span className="text-[11px] font-medium text-[#7B8F80] dark:text-[#668572] whitespace-nowrap shrink-0">
                Restocking
              </span>
            ) : cartEntry ? (
              <div className="inline-flex items-center rounded-lg overflow-hidden bg-[#134A28] dark:bg-[#1D6F41] text-white h-9 shrink-0">
                <button
                  type="button"
                  aria-label={`Remove one ${product.name}`}
                  onClick={() => updateCartUnits(cartKey, -1)}
                  className="w-8 h-9 flex items-center justify-center hover:bg-black/15 transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="min-w-[22px] text-center font-mono text-xs font-bold tabular-nums">
                  {cartEntry.units}
                </span>
                <button
                  type="button"
                  aria-label={`Add one more ${product.name}`}
                  onClick={() => updateCartUnits(cartKey, 1)}
                  className="w-8 h-9 flex items-center justify-center hover:bg-black/15 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleAdd}
                className="btn-pick-premium px-3.5 h-9 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

import { useMemo, useState } from 'react';
import { Minus, Plus, ShoppingCart } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { computeUnitPrice, formatINR, parseWeightGrams } from '../lib/pricing.ts';
import type { Product } from '../types/ahar.ts';
import { ProductImage } from './ProductImage.tsx';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { cart, addToCart, updateCartUnits } = useStore();
  const options = product.quantityOptions?.length
    ? product.quantityOptions
    : ['250 g', '500 g', '1 kg'];

  const defaultOption = options.includes('500 g') ? '500 g' : options[0];
  const [selectedOption, setSelectedOption] = useState<string>(defaultOption);
  const [customGrams, setCustomGrams] = useState<number>(750);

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

  return (
    <article
      className={`group h-full bg-white border border-[#E2E8DF] rounded-2xl overflow-hidden flex flex-col transition-all duration-300 ${
        isOutOfStock
          ? 'opacity-80'
          : 'hover:-translate-y-1 hover:border-[#C8D5C4] hover:shadow-[0_18px_36px_-18px_rgba(20,36,25,0.18)]'
      }`}
    >
      {/* 4:3 Studio Image Container */}
      <div className="relative aspect-[4/3] bg-[#F2F5F0] overflow-hidden border-b border-[#E2E8DF]/60">
        <ProductImage
          src={product.imageUrl}
          alt={`${product.name} fresh vegetable`}
          title={product.name}
          className={`transition-transform duration-500 ease-out ${
            isOutOfStock ? 'grayscale-[45%]' : 'group-hover:scale-[1.05]'
          }`}
        />
        {isOutOfStock && (
          <div className="absolute inset-0 bg-[#0F1D14]/48 backdrop-blur-[2px] flex items-center justify-center p-4">
            <span className="px-3.5 py-1.5 bg-white text-[#142419] text-xs font-semibold rounded-md shadow-sm">
              Restocking Soon
            </span>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-5 flex-1 flex flex-col">
        {/* Clean Unboxed Metadata */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#4A5D50] mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <span className="font-medium uppercase tracking-[0.04em] text-[#1B6E3A]">
              {product.categoryName}
            </span>
            {product.teluguName && (
              <>
                <span aria-hidden="true" className="text-[#C8D5C4]">/</span>
                <span className="font-medium text-[#142419]/75 truncate">
                  {product.teluguName}
                </span>
              </>
            )}
          </div>
          <span className="font-mono text-[11px] text-[#4A5D50] tabular-nums whitespace-nowrap shrink-0">
            {formatINR(product.pricePerKg)}/{product.unitLabel || 'kg'}
          </span>
        </div>

        <h3 className="text-[17px] font-semibold text-[#142419] leading-snug tracking-[-0.01em] mb-1.5">
          {product.name}
        </h3>

        {product.description ? (
          <p className="text-xs text-[#4A5D50] leading-relaxed line-clamp-2 mb-4">
            {product.description}
          </p>
        ) : (
          <div className="mb-4" aria-hidden="true" />
        )}

        {/* Pack Weight Selector & Actions pinned to shared bottom baseline */}
        <div className="mt-auto space-y-3.5 pt-3.5 border-t border-[#E8EDE5]">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-medium text-[#4A5D50]">
                Pack Weight
              </span>
              {isOutOfStock ? (
                <span className="text-[11px] font-medium text-[#993D2D]">
                  Out of stock
                </span>
              ) : (
                <span className="text-[11px] font-medium text-[#1B6E3A] tabular-nums">
                  {product.stockKg} kg left
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {options.map((opt) => {
                const active = selectedOption === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => setSelectedOption(opt)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                      active
                        ? 'bg-[#142419] text-white border-[#142419] shadow-xs'
                        : 'bg-[#FAFBF9] text-[#142419] border-[#E2E8DF] hover:border-[#1B6E3A] hover:bg-white'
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
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                    isCustomSelected
                      ? 'bg-[#142419] text-white border-[#142419] shadow-xs'
                      : 'bg-[#FAFBF9] text-[#142419] border-[#E2E8DF] hover:border-[#1B6E3A] hover:bg-white'
                  }`}
                >
                  Custom
                </button>
              )}
            </div>

            {isCustomSelected && product.allowCustomQuantity && (
              <div className="mt-2.5 flex items-center gap-2">
                <label
                  htmlFor={`custom-g-${product.id}`}
                  className="text-xs text-[#4A5D50] shrink-0"
                >
                  Custom:
                </label>
                <input
                  id={`custom-g-${product.id}`}
                  type="number"
                  min={100}
                  max={10000}
                  step={50}
                  value={customGrams}
                  onChange={(e) =>
                    setCustomGrams(Math.max(100, Math.min(10000, Number(e.target.value) || 250)))
                  }
                  className="w-24 px-2.5 py-1.5 text-xs font-mono tabular-nums border border-[#E2E8DF] rounded-lg bg-white text-[#142419] focus:border-[#1B6E3A]"
                />
                <span className="text-xs text-[#4A5D50]">grams</span>
              </div>
            )}
          </div>

          {/* Price + Add to Cart Baseline */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-xl font-semibold text-[#142419] tabular-nums tracking-tight">
                {formatINR(packPrice)}
              </span>
              <span className="text-[11px] text-[#4A5D50]">
                / {effectiveLabel}
              </span>
            </div>

            {isOutOfStock ? (
              <button
                type="button"
                disabled
                className="px-4 py-2.5 bg-[#F2F5F0] text-[#4A5D50] text-xs font-semibold rounded-xl cursor-not-allowed whitespace-nowrap shrink-0 min-h-[42px]"
              >
                Unavailable
              </button>
            ) : cartEntry ? (
              <div className="inline-flex items-center border border-[#1B6E3A] rounded-xl overflow-hidden bg-[#1B6E3A] text-white shadow-xs">
                <button
                  type="button"
                  aria-label={`Decrease quantity of ${product.name}`}
                  onClick={() => updateCartUnits(cartKey, -1)}
                  className="px-2.5 py-2 hover:bg-[#14532D] transition-colors cursor-pointer min-h-[42px]"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-2.5 text-xs font-mono font-semibold tabular-nums">
                  {cartEntry.units}
                </span>
                <button
                  type="button"
                  aria-label={`Increase quantity of ${product.name}`}
                  onClick={() => updateCartUnits(cartKey, 1)}
                  className="px-2.5 py-2 hover:bg-[#14532D] transition-colors cursor-pointer min-h-[42px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => addToCart(product, effectiveLabel, effectiveWeightGrams)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#1B6E3A] text-white text-xs font-semibold rounded-xl hover:bg-[#14532D] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer min-h-[42px] shadow-[0_6px_16px_-8px_rgba(27,110,58,0.55)]"
              >
                <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

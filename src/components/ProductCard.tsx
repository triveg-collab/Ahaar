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
      className={`group bg-white border border-[#E2E8DF] rounded-xl overflow-hidden flex flex-col transition-all duration-200 ${
        isOutOfStock
          ? 'opacity-80'
          : 'hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-12px_rgba(20,36,25,0.12)]'
      }`}
    >
      {/* 4:3 Studio Image Container */}
      <div className="relative aspect-[4/3] bg-[#F2F5F0] overflow-hidden">
        <ProductImage
          src={product.imageUrl}
          alt={`${product.name} fresh vegetable`}
          title={product.name}
          className={`transition-transform duration-300 ${
            isOutOfStock ? 'grayscale-[45%]' : 'group-hover:scale-[1.03]'
          }`}
        />
        {isOutOfStock && (
          <div className="absolute inset-0 bg-[#142419]/45 flex items-center justify-center p-4">
            <span className="px-3.5 py-1.5 bg-white text-[#142419] text-xs font-semibold rounded-md">
              Currently Unavailable
            </span>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-5 flex-1 flex flex-col">
        {/* Clean Unboxed Metadata */}
        <div className="flex items-center gap-1.5 text-xs text-[#4A5D50] mb-1.5 truncate">
          <span>{product.categoryName}</span>
          {product.teluguName && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#142419]/80">{product.teluguName}</span>
            </>
          )}
        </div>

        <div className="flex items-start justify-between gap-3 mb-2">
          <h3 className="text-base font-semibold text-[#142419] leading-snug">
            {product.name}
          </h3>
          <span className="font-mono text-xs text-[#4A5D50] tabular-nums whitespace-nowrap shrink-0 pt-0.5">
            {formatINR(product.pricePerKg)}/{product.unitLabel || 'kg'}
          </span>
        </div>

        {product.description && (
          <p className="text-xs text-[#4A5D50] leading-relaxed line-clamp-2 mb-4">
            {product.description}
          </p>
        )}

        {/* Quantity Options Selector */}
        <div className="mt-auto space-y-3 pt-2 border-t border-[#E2E8DF]/70">
          <div>
            <span className="block text-[11px] font-medium text-[#4A5D50] mb-1.5">
              Select Pack Weight
            </span>
            <div className="flex flex-wrap gap-1.5">
              {options.map((opt) => {
                const active = selectedOption === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => setSelectedOption(opt)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                      active
                        ? 'bg-[#142419] text-white border-[#142419]'
                        : 'bg-[#FAFBF9] text-[#142419] border-[#E2E8DF] hover:border-[#1B6E3A]'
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
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                    isCustomSelected
                      ? 'bg-[#142419] text-white border-[#142419]'
                      : 'bg-[#FAFBF9] text-[#142419] border-[#E2E8DF] hover:border-[#1B6E3A]'
                  }`}
                >
                  Custom
                </button>
              )}
            </div>

            {isCustomSelected && product.allowCustomQuantity && (
              <div className="mt-2 flex items-center gap-2">
                <label
                  htmlFor={`custom-g-${product.id}`}
                  className="text-xs text-[#4A5D50] shrink-0"
                >
                  Grams:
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
                  className="w-24 px-2.5 py-1 text-xs font-mono tabular-nums border border-[#E2E8DF] rounded-md bg-white text-[#142419]"
                />
                <span className="text-xs text-[#4A5D50]">g</span>
              </div>
            )}
          </div>

          {/* Availability Text */}
          <div className="text-xs">
            {isOutOfStock ? (
              <span className="font-medium text-[#993D2D]">
                Out of Stock — Restocking soon
              </span>
            ) : (
              <span className="text-[#1B6E3A] font-medium">
                In Stock · {product.stockKg} kg available
              </span>
            )}
          </div>

          {/* Price + Add to Cart Baseline */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div>
              <span className="font-mono text-lg font-semibold text-[#142419] tabular-nums">
                {formatINR(packPrice)}
              </span>
              <span className="text-xs text-[#4A5D50] ml-1.5">
                / {effectiveLabel}
              </span>
            </div>

            {isOutOfStock ? (
              <button
                type="button"
                disabled
                className="px-4 py-2.5 bg-[#F2F5F0] text-[#4A5D50] text-xs font-semibold rounded-lg cursor-not-allowed whitespace-nowrap shrink-0 min-h-[40px]"
              >
                Unavailable
              </button>
            ) : cartEntry ? (
              <div className="inline-flex items-center border border-[#1B6E3A] rounded-lg overflow-hidden bg-white">
                <button
                  type="button"
                  aria-label={`Decrease quantity of ${product.name}`}
                  onClick={() => updateCartUnits(cartKey, -1)}
                  className="px-2.5 py-2 text-[#1B6E3A] hover:bg-[#F2F5F0] transition-colors cursor-pointer min-h-[40px]"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-3 text-xs font-mono font-semibold text-[#142419] tabular-nums">
                  {cartEntry.units}
                </span>
                <button
                  type="button"
                  aria-label={`Increase quantity of ${product.name}`}
                  onClick={() => updateCartUnits(cartKey, 1)}
                  className="px-2.5 py-2 text-[#1B6E3A] hover:bg-[#F2F5F0] transition-colors cursor-pointer min-h-[40px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => addToCart(product, effectiveLabel, effectiveWeightGrams)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#1B6E3A] text-white text-xs font-semibold rounded-lg hover:bg-[#14532D] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
              >
                <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add to Cart</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

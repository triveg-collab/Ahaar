import { useEffect } from 'react';
import { Clock, Plus, Users, UtensilsCrossed, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { AndhraRecipe } from '../data/andhraRecipes.ts';
import { formatINR } from '../lib/pricing.ts';
import { ProductImage } from './ProductImage.tsx';

interface RecipeModalProps {
  recipe: AndhraRecipe | null;
  onClose: () => void;
}

export function RecipeModal({ recipe, onClose }: RecipeModalProps) {
  const { products, addToCart } = useStore();

  useEffect(() => {
    if (!recipe) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [recipe, onClose]);

  if (!recipe) return null;

  const mainProduct = products.find((p) => p.id === recipe.productId);
  const pairingProducts = recipe.pairingProductIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p && p.isAvailable && p.stockKg > 0));

  const mainAvailable = mainProduct && mainProduct.isAvailable && mainProduct.stockKg > 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B110E]/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${recipe.dishName} recipe`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-toast-pop bg-white dark:bg-[#131C17] w-full sm:max-w-xl max-h-[90vh] sm:rounded-2xl rounded-t-2xl overflow-hidden flex flex-col shadow-2xl border border-[#E5E7EB] dark:border-[#26352C]"
      >
        {/* Top Header Photo */}
        <div className="relative h-48 sm:h-52 bg-[#F6F4EE] dark:bg-[#EDE9DE] shrink-0 border-b border-[#E5E7EB] dark:border-[#26352C]">
          {mainProduct ? (
            <ProductImage
              src={mainProduct.imageUrl}
              alt={mainProduct.name}
              title={mainProduct.name}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[#9CA3AF]">
              <UtensilsCrossed className="w-10 h-10" />
            </div>
          )}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0B110E]/75 to-transparent"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close recipe"
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 dark:bg-[#131C17]/95 hover:bg-white text-[#111827] dark:text-white shadow-md flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="absolute bottom-3 left-4 right-4 text-white">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#BBF7D0]">
              Traditional Andhra Recipe
            </p>
            <h2 className="text-lg sm:text-xl font-bold leading-tight">
              {recipe.dishName}{' '}
              <span className="font-medium text-white/85 text-sm">· {recipe.teluguDishName}</span>
            </h2>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#0C831F] dark:text-[#4ADE80]" aria-hidden="true" />
              <span>{recipe.cookTime}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#0C831F] dark:text-[#4ADE80]" aria-hidden="true" />
              <span>Serves {recipe.servings}</span>
            </span>
            <span className="text-[#0C831F] dark:text-[#4ADE80] font-semibold">{recipe.difficulty}</span>
          </div>

          <p className="text-sm text-[#374151] dark:text-[#D1D5DB] leading-relaxed">{recipe.summary}</p>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#111827] dark:text-white mb-2">
              Ingredients
            </h3>
            <ul className="space-y-1.5 text-sm text-[#374151] dark:text-[#D1D5DB]">
              {recipe.ingredients.map((ing, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0C831F] dark:bg-[#4ADE80] mt-2 shrink-0" aria-hidden="true" />
                  <span>{ing}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#111827] dark:text-white mb-2">
              How to Cook
            </h3>
            <ol className="space-y-2.5 text-sm text-[#374151] dark:text-[#D1D5DB]">
              {recipe.steps.map((step, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#E6F4E8] dark:bg-[#1E3626] text-[#0C831F] dark:text-[#4ADE80] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {i + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          {pairingProducts.length > 0 && (
            <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#26352C]">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#111827] dark:text-white mb-2.5">
                Also add for this recipe
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {pairingProducts.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#F6F4EE] shrink-0">
                        <ProductImage src={item.imageUrl} alt={item.name} title={item.name} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111827] dark:text-white truncate">{item.name}</p>
                        <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                          {formatINR(item.pricePerKg)}/kg
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addToCart(item, item.quantityOptions?.[0] || '250 g', 250)}
                      className="inline-flex items-center gap-0.5 px-2.5 h-8 rounded-lg border border-[#0C831F] dark:border-[#22C55E] text-[#0C831F] dark:text-[#4ADE80] hover:bg-[#0C831F] dark:hover:bg-[#22C55E] hover:text-white dark:hover:text-[#07160C] text-xs font-bold cursor-pointer shrink-0 transition-colors"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      <span>Add</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom CTA */}
        <div className="p-4 border-t border-[#E5E7EB] dark:border-[#26352C] bg-[#F9FAFB] dark:bg-[#0F1713] flex items-center justify-between gap-3 shrink-0">
          {mainProduct ? (
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#111827] dark:text-white truncate">{mainProduct.name}</p>
              <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                {mainAvailable ? `${formatINR(mainProduct.pricePerKg)}/kg · In Stock` : 'Currently out of stock'}
              </p>
            </div>
          ) : (
            <div />
          )}
          {mainAvailable && mainProduct ? (
            <button
              type="button"
              onClick={() => {
                addToCart(
                  mainProduct,
                  mainProduct.quantityOptions?.includes('500 g')
                    ? '500 g'
                    : (mainProduct.quantityOptions?.[0] || '500 g'),
                  500,
                );
                onClose();
              }}
              className="px-5 h-10 bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-sm font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Add 500 g to Basket
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-5 h-10 bg-[#111827] dark:bg-[#26352C] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

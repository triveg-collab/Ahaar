import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Save } from 'lucide-react';
import { updateProductStockAdmin } from '../../lib/firestoreStore.ts';
import { formatINR } from '../../lib/pricing.ts';
import type { Product } from '../../types/ahar.ts';

interface AdminInventorySectionProps {
  products: Product[];
  onRefreshCatalog: () => Promise<void>;
}

const LOW_STOCK_THRESHOLD = 5;

export function AdminInventorySection({
  products,
  onRefreshCatalog,
}: AdminInventorySectionProps) {
  const [filter, setFilter] = useState<'all' | 'low' | 'out'>('all');
  const [draftStock, setDraftStock] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (filter === 'low') return p.stockKg > 0 && p.stockKg <= LOW_STOCK_THRESHOLD;
      if (filter === 'out') return !p.isAvailable || p.stockKg <= 0;
      return true;
    });
  }, [products, filter]);

  const lowCount = products.filter((p) => p.stockKg > 0 && p.stockKg <= LOW_STOCK_THRESHOLD).length;
  const outCount = products.filter((p) => !p.isAvailable || p.stockKg <= 0).length;

  const handleSave = async (product: Product, nextAvailable?: boolean) => {
    const raw = draftStock[product.id];
    const stockKg = raw !== undefined ? Math.max(0, Number(raw) || 0) : product.stockKg;
    const isAvailable = nextAvailable !== undefined ? nextAvailable : product.isAvailable;
    setSavingId(product.id);
    setError(null);
    try {
      await updateProductStockAdmin(product.id, stockKg, isAvailable);
      setSavedId(product.id);
      setTimeout(() => setSavedId((curr) => (curr === product.id ? null : curr)), 1800);
      await onRefreshCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update stock.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: `All (${products.length})` },
              { id: 'low', label: `Low Stock (${lowCount})` },
              { id: 'out', label: `Out / Hidden (${outCount})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3.5 h-9 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                filter === item.id
                  ? 'bg-[#134A28] dark:bg-[#1D6F41] text-white border-[#134A28] dark:border-[#1D6F41]'
                  : 'bg-white dark:bg-[#141E17] text-[#3B5242] dark:text-[#B4D0BE] border-[#DAE4DC] dark:border-[#24382A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-[#5B7262] dark:text-[#99BBA6]">
          <AlertTriangle className="w-3.5 h-3.5 text-[#92400E] dark:text-[#FCD34D]" />
          <span>Low-stock alert threshold: &le; {LOW_STOCK_THRESHOLD} kg</span>
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] text-xs text-[#B42318] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[680px]">
          <thead className="border-b border-[#E5ECE6] dark:border-[#203326] text-[#5B7262] dark:text-[#99BBA6]">
            <tr>
              <th className="px-4 py-3 font-semibold">Product</th>
              <th className="px-4 py-3 font-semibold">Category</th>
              <th className="px-4 py-3 font-semibold text-right">Price / kg</th>
              <th className="px-4 py-3 font-semibold">Stock (kg)</th>
              <th className="px-4 py-3 font-semibold">Availability</th>
              <th className="px-4 py-3 font-semibold text-right">Update</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5ECE6] dark:divide-[#203326]">
            {filtered.map((p) => {
              const currentVal = draftStock[p.id] ?? String(p.stockKg);
              const isLow = p.stockKg > 0 && p.stockKg <= LOW_STOCK_THRESHOLD;
              const isOut = p.stockKg <= 0 || !p.isAvailable;
              return (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#132218] dark:text-[#ECF5EF]">{p.name}</div>
                    {isLow && !isOut && (
                      <div className="text-[11px] font-medium text-[#92400E] dark:text-[#FCD34D]">
                        Low stock alert
                      </div>
                    )}
                    {isOut && (
                      <div className="text-[11px] font-medium text-[#B42318] dark:text-[#F97066]">
                        Unavailable to shoppers
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[#4B6152] dark:text-[#B4D0BE]">{p.categoryName}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#132218] dark:text-[#ECF5EF]">
                    {formatINR(p.pricePerKg)}
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      step={0.5}
                      value={currentVal}
                      onChange={(e) =>
                        setDraftStock((prev) => ({ ...prev, [p.id]: e.target.value }))
                      }
                      aria-label={`Stock in kg for ${p.name}`}
                      className="w-24 h-9 px-2.5 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] font-mono tabular-nums text-[#132218] dark:text-[#ECF5EF]"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={savingId === p.id}
                      onClick={() => void handleSave(p, !p.isAvailable)}
                      className={`px-3 h-8 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        p.isAvailable
                          ? 'bg-[#E8F5EC] dark:bg-[#132B1D] border-[#B7DEC4] dark:border-[#1F4431] text-[#134A28] dark:text-[#6BD496]'
                          : 'bg-[#FEF2F2] dark:bg-[#2C1616] border-[#FECACA] dark:border-[#7F1D1D] text-[#B42318] dark:text-[#F97066]'
                      }`}
                    >
                      {p.isAvailable ? 'Available' : 'Hidden'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={savingId === p.id}
                      onClick={() => void handleSave(p)}
                      className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {savedId === p.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

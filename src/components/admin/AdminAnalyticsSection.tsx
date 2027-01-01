import { useMemo } from 'react';
import { Download } from 'lucide-react';
import { formatINR } from '../../lib/pricing.ts';
import type { Order } from '../../types/ahar.ts';

interface AdminAnalyticsSectionProps {
  orders: Order[];
}

export function AdminAnalyticsSection({ orders }: AdminAnalyticsSectionProps) {
  const analytics = useMemo(() => {
    const valid = orders.filter((o) => o.orderStatus !== 'cancelled');
    const grossOrderValue = valid.reduce((s, o) => s + Number(o.finalTotal || 0), 0);
    const verifiedPaid = valid
      .filter((o) => o.paymentStatus === 'paid')
      .reduce((s, o) => s + Number(o.finalTotal || 0), 0);
    const avgOrderValue = valid.length > 0 ? grossOrderValue / valid.length : 0;

    const byArea = new Map<string, { orders: number; value: number }>();
    const bySlot = new Map<string, { orders: number; value: number }>();
    for (const o of valid) {
      const areaKey = o.deliveryArea || 'Unspecified';
      const areaEntry = byArea.get(areaKey) || { orders: 0, value: 0 };
      areaEntry.orders += 1;
      areaEntry.value += Number(o.finalTotal || 0);
      byArea.set(areaKey, areaEntry);

      const slotKey = o.preferredDeliverySlot || 'Unscheduled';
      const slotEntry = bySlot.get(slotKey) || { orders: 0, value: 0 };
      slotEntry.orders += 1;
      slotEntry.value += Number(o.finalTotal || 0);
      bySlot.set(slotKey, slotEntry);
    }

    const areaRows = [...byArea.entries()]
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.value - a.value);
    const slotRows = [...bySlot.entries()]
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.orders - a.orders);

    return {
      totalValid: valid.length,
      cancelled: orders.length - valid.length,
      grossOrderValue,
      verifiedPaid,
      avgOrderValue,
      areaRows,
      slotRows,
    };
  }, [orders]);

  const handleExportCsv = () => {
    const headers = [
      'Order Number',
      'Customer',
      'Email',
      'Mobile',
      'Area',
      'Slot',
      'Total (INR)',
      'Weight (kg)',
      'Payment Status',
      'Delivery Status',
      'Assigned Partner',
    ];
    const escapeCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = orders.map((o) => [
      o.orderNumber,
      o.customerName,
      o.userEmail,
      o.mobileNumber,
      o.deliveryArea,
      o.preferredDeliverySlot,
      o.finalTotal,
      o.totalWeightKg,
      o.paymentStatus,
      o.deliveryStatus || o.orderStatus,
      o.assignedPartnerName || '',
    ]);
    const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ahaar-orders-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#132218] dark:text-[#ECF5EF]">
            Sales Reports &amp; Analytics
          </h2>
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">
            Computed strictly from live orders in Firestore (cancelled orders excluded from revenue).
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={orders.length === 0}
          className="inline-flex items-center gap-2 px-4 h-10 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">Gross Order Value</p>
          <p className="font-mono text-xl font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums mt-1">
            {formatINR(analytics.grossOrderValue)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">Verified Paid</p>
          <p className="font-mono text-xl font-bold text-[#134A28] dark:text-[#6BD496] tabular-nums mt-1">
            {formatINR(analytics.verifiedPaid)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">Average Order Value</p>
          <p className="font-mono text-xl font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums mt-1">
            {formatINR(analytics.avgOrderValue)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">Valid / Cancelled</p>
          <p className="font-mono text-xl font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums mt-1">
            {analytics.totalValid} / {analytics.cancelled}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5ECE6] dark:border-[#203326]">
            <h3 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
              Orders by Delivery Area
            </h3>
          </div>
          <div className="divide-y divide-[#E5ECE6] dark:divide-[#203326]">
            {analytics.areaRows.length === 0 ? (
              <p className="p-6 text-xs text-[#5B7262] dark:text-[#99BBA6]">No area data yet.</p>
            ) : (
              analytics.areaRows.map((row) => (
                <div key={row.name} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#132218] dark:text-[#ECF5EF]">{row.name}</span>
                  <span className="font-mono tabular-nums text-[#4B6152] dark:text-[#B4D0BE]">
                    {row.orders} orders · <strong className="text-[#132218] dark:text-[#ECF5EF]">{formatINR(row.value)}</strong>
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5ECE6] dark:border-[#203326]">
            <h3 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
              Orders by Delivery Slot
            </h3>
          </div>
          <div className="divide-y divide-[#E5ECE6] dark:divide-[#203326]">
            {analytics.slotRows.length === 0 ? (
              <p className="p-6 text-xs text-[#5B7262] dark:text-[#99BBA6]">No slot data yet.</p>
            ) : (
              analytics.slotRows.map((row) => (
                <div key={row.name} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#132218] dark:text-[#ECF5EF]">{row.name}</span>
                  <span className="font-mono tabular-nums text-[#4B6152] dark:text-[#B4D0BE]">
                    {row.orders} orders · <strong className="text-[#132218] dark:text-[#ECF5EF]">{formatINR(row.value)}</strong>
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

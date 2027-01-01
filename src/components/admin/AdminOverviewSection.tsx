import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  IndianRupee,
  Package,
  Truck,
} from 'lucide-react';
import { formatINR } from '../../lib/pricing.ts';
import type { DeliveryPartner, Order, Product, SupportTicket } from '../../types/ahar.ts';

interface AdminOverviewSectionProps {
  orders: Order[];
  products: Product[];
  partners: DeliveryPartner[];
  tickets: SupportTicket[];
  onNavigateTab: (tab: string) => void;
}

function getOrderMs(order: Order): number {
  const value = order.createdAt as unknown;
  if (!value) return 0;
  if (typeof value === 'string') return Date.parse(value) || 0;
  if (typeof value === 'object' && value !== null && 'toMillis' in value) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function AdminOverviewSection({
  orders,
  products,
  partners,
  tickets,
  onNavigateTab,
}: AdminOverviewSectionProps) {
  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const paidRevenue = orders
      .filter((o) => o.paymentStatus === 'paid' && o.orderStatus !== 'cancelled')
      .reduce((sum, o) => sum + Number(o.finalTotal || 0), 0);
    const pendingOrderValue = orders
      .filter((o) => o.paymentStatus !== 'paid' && o.orderStatus !== 'cancelled')
      .reduce((sum, o) => sum + Number(o.finalTotal || 0), 0);
    const pendingOrders = orders.filter(
      (o) =>
        o.orderStatus === 'confirmed' ||
        o.orderStatus === 'packing' ||
        o.orderStatus === 'out_for_delivery',
    ).length;
    const completedOrders = orders.filter((o) => o.orderStatus === 'delivered').length;
    const lowStockProducts = products.filter(
      (p) => p.isAvailable && Number(p.stockKg || 0) <= 5,
    );
    const outOfStockCount = products.filter(
      (p) => !p.isAvailable || Number(p.stockKg || 0) <= 0,
    ).length;
    const activePartners = partners.filter((p) => p.isActive).length;
    const openTickets = tickets.filter((t) => t.status !== 'resolved').length;

    const today = new Date();
    const dailyBuckets = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return {
        key,
        label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        orders: 0,
        revenue: 0,
      };
    });
    const bucketMap = new Map(dailyBuckets.map((b) => [b.key, b]));
    for (const o of orders) {
      const ms = getOrderMs(o);
      if (!ms) continue;
      const d = new Date(ms);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const bucket = bucketMap.get(key);
      if (bucket) {
        bucket.orders += 1;
        if (o.orderStatus !== 'cancelled') {
          bucket.revenue += Number(o.finalTotal || 0);
        }
      }
    }
    const maxOrders = Math.max(1, ...dailyBuckets.map((b) => b.orders));

    return {
      totalOrders,
      paidRevenue,
      pendingOrderValue,
      pendingOrders,
      completedOrders,
      lowStockProducts,
      outOfStockCount,
      activePartners,
      openTickets,
      dailyBuckets,
      maxOrders,
    };
  }, [orders, products, partners, tickets]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 text-[#5B7262] dark:text-[#99BBA6]">
            <span className="text-xs font-medium">Total Orders</span>
            <Package className="w-4 h-4 shrink-0" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums mt-2">
            {stats.totalOrders}
          </p>
          <p className="text-[11px] text-[#5B7262] dark:text-[#99BBA6] mt-1 tabular-nums">
            {stats.completedOrders} completed · {stats.pendingOrders} active
          </p>
        </div>

        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 text-[#5B7262] dark:text-[#99BBA6]">
            <span className="text-xs font-medium">Verified Paid Revenue</span>
            <IndianRupee className="w-4 h-4 shrink-0" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#134A28] dark:text-[#6BD496] tabular-nums mt-2">
            {formatINR(stats.paidRevenue)}
          </p>
          <p className="text-[11px] text-[#5B7262] dark:text-[#99BBA6] mt-1 tabular-nums">
            {formatINR(stats.pendingOrderValue)} awaiting settlement
          </p>
        </div>

        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 text-[#5B7262] dark:text-[#99BBA6]">
            <span className="text-xs font-medium">Pending Orders</span>
            <Clock className="w-4 h-4 shrink-0" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#92400E] dark:text-[#FCD34D] tabular-nums mt-2">
            {stats.pendingOrders}
          </p>
          <p className="text-[11px] text-[#5B7262] dark:text-[#99BBA6] mt-1 tabular-nums">
            {stats.activePartners} active delivery partners
          </p>
        </div>

        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 text-[#5B7262] dark:text-[#99BBA6]">
            <span className="text-xs font-medium">Low-Stock Alerts</span>
            <AlertTriangle className="w-4 h-4 shrink-0" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#B42318] dark:text-[#F97066] tabular-nums mt-2">
            {stats.lowStockProducts.length}
          </p>
          <p className="text-[11px] text-[#5B7262] dark:text-[#99BBA6] mt-1 tabular-nums">
            {stats.outOfStockCount} out of stock · {stats.openTickets} open tickets
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
                7-Day Order Activity
              </h2>
              <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">
                Daily order volume based on live Firestore records
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('analytics')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#134A28] dark:text-[#6BD496] hover:underline cursor-pointer"
            >
              <span>Full reports</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-3 items-end h-44 pt-4">
            {stats.dailyBuckets.map((day) => {
              const heightPct = Math.max(day.orders > 0 ? 12 : 3, Math.round((day.orders / stats.maxOrders) * 100));
              return (
                <div key={day.key} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="font-mono text-[11px] font-semibold text-[#132218] dark:text-[#ECF5EF] tabular-nums">
                    {day.orders}
                  </span>
                  <div className="w-full max-w-[40px] flex-1 flex items-end">
                    <div
                      style={{ height: `${heightPct}%` }}
                      title={`${day.label}: ${day.orders} orders (${formatINR(day.revenue)})`}
                      className={`w-full rounded-t-md transition-all ${
                        day.orders > 0
                          ? 'bg-[#134A28] dark:bg-[#6BD496]'
                          : 'bg-[#E5ECE6] dark:bg-[#203326]'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] text-[#5B7262] dark:text-[#99BBA6]">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
              Inventory Alerts (&le; 5 kg)
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="text-xs font-semibold text-[#134A28] dark:text-[#6BD496] hover:underline cursor-pointer"
            >
              Manage stock
            </button>
          </div>
          {stats.lowStockProducts.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <CheckCircle2 className="w-6 h-6 mx-auto text-[#134A28] dark:text-[#6BD496]" />
              <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">
                All available products have healthy stock levels.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5ECE6] dark:divide-[#203326]">
              {stats.lowStockProducts.slice(0, 6).map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#132218] dark:text-[#ECF5EF] truncate">
                      {p.name}
                    </p>
                    <p className="text-[11px] text-[#5B7262] dark:text-[#99BBA6] truncate">
                      {p.categoryName}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#B42318] dark:text-[#F97066] tabular-nums shrink-0">
                    {p.stockKg} kg
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5ECE6] dark:border-[#203326] flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
            Recent Orders
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('orders')}
            className="text-xs font-semibold text-[#134A28] dark:text-[#6BD496] hover:underline cursor-pointer"
          >
            Manage all orders
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="border-b border-[#E5ECE6] dark:border-[#203326] text-[#5B7262] dark:text-[#99BBA6]">
              <tr>
                <th className="px-4 py-3 font-semibold">Order</th>
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Area &amp; Slot</th>
                <th className="px-4 py-3 font-semibold">Partner</th>
                <th className="px-4 py-3 font-semibold text-right">Total</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5ECE6] dark:divide-[#203326]">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#5B7262] dark:text-[#99BBA6]">
                    No orders recorded yet.
                  </td>
                </tr>
              ) : (
                orders.slice(0, 8).map((order) => (
                  <tr key={order.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-[#132218] dark:text-[#ECF5EF] tabular-nums">
                      {order.orderNumber}
                    </td>
                    <td className="px-4 py-3 text-[#132218] dark:text-[#ECF5EF]">
                      <div className="font-medium">{order.customerName}</div>
                      <div className="text-[11px] font-mono text-[#5B7262] dark:text-[#99BBA6]">
                        {order.mobileNumber}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#4B6152] dark:text-[#B4D0BE]">
                      <div>{order.deliveryArea}</div>
                      <div className="text-[11px] text-[#5B7262] dark:text-[#99BBA6]">
                        {order.preferredDeliverySlot}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#4B6152] dark:text-[#B4D0BE]">
                      {order.assignedPartnerName ? (
                        <span className="inline-flex items-center gap-1">
                          <Truck className="w-3.5 h-3.5 text-[#134A28] dark:text-[#6BD496]" />
                          <span>{order.assignedPartnerName}</span>
                        </span>
                      ) : (
                        <span className="text-[#92400E] dark:text-[#FCD34D]">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#132218] dark:text-[#ECF5EF] tabular-nums">
                      {formatINR(order.finalTotal)}
                    </td>
                    <td className="px-4 py-3 font-semibold capitalize text-[#134A28] dark:text-[#6BD496]">
                      {order.deliveryStatus || order.orderStatus.replace(/_/g, ' ')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

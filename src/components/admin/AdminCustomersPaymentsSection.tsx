import { useMemo, useState } from 'react';
import { CreditCard, Search, ShieldCheck, Users } from 'lucide-react';
import { formatINR } from '../../lib/pricing.ts';
import type { IntegrationCapabilities, Order, UserProfile } from '../../types/ahar.ts';

export function AdminCustomersSection({
  users,
  orders,
}: {
  users: UserProfile[];
  orders: Order[];
}) {
  const [search, setSearch] = useState('');

  const rows = useMemo(() => {
    const orderStats = new Map<
      string,
      { count: number; total: number; lastArea: string; email: string; name: string; mobile: string }
    >();
    for (const o of orders) {
      const key = o.userId || o.userEmail || o.mobileNumber;
      const existing = orderStats.get(key) || {
        count: 0,
        total: 0,
        lastArea: o.deliveryArea || '',
        email: o.userEmail || '',
        name: o.customerName || 'Customer',
        mobile: o.mobileNumber || '',
      };
      existing.count += 1;
      if (o.orderStatus !== 'cancelled') existing.total += Number(o.finalTotal || 0);
      if (!existing.lastArea && o.deliveryArea) existing.lastArea = o.deliveryArea;
      orderStats.set(key, existing);
    }

    const merged = new Map<
      string,
      {
        uid: string;
        name: string;
        email: string;
        mobile: string;
        area: string;
        orderCount: number;
        totalSpent: number;
      }
    >();

    for (const u of users) {
      const st = orderStats.get(u.uid);
      merged.set(u.uid, {
        uid: u.uid,
        name: u.displayName || st?.name || u.email?.split('@')[0] || 'Customer',
        email: u.email || st?.email || '',
        mobile: u.mobileNumber || st?.mobile || '',
        area: u.deliveryArea || st?.lastArea || '',
        orderCount: st?.count || 0,
        totalSpent: st?.total || 0,
      });
    }

    for (const [key, st] of orderStats.entries()) {
      if (!merged.has(key)) {
        merged.set(key, {
          uid: key,
          name: st.name,
          email: st.email,
          mobile: st.mobile,
          area: st.lastArea,
          orderCount: st.count,
          totalSpent: st.total,
        });
      }
    }

    const q = search.trim().toLowerCase();
    return [...merged.values()]
      .filter(
        (r) =>
          !q ||
          r.name.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.mobile.toLowerCase().includes(q) ||
          r.area.toLowerCase().includes(q),
      )
      .sort((a, b) => b.totalSpent - a.totalSpent);
  }, [users, orders, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
          <Users className="w-4 h-4 text-[#134A28] dark:text-[#6BD496]" />
          <span>Customers ({rows.length})</span>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#5B7262] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, mobile, area"
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-white dark:bg-[#141E17] text-xs text-[#132218] dark:text-[#ECF5EF]"
          />
        </div>
      </div>

      <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[680px]">
          <thead className="border-b border-[#E5ECE6] dark:border-[#203326] text-[#5B7262] dark:text-[#99BBA6]">
            <tr>
              <th className="px-4 py-3 font-semibold">Customer</th>
              <th className="px-4 py-3 font-semibold">Contact</th>
              <th className="px-4 py-3 font-semibold">Area</th>
              <th className="px-4 py-3 font-semibold text-right">Orders</th>
              <th className="px-4 py-3 font-semibold text-right">Total Ordered</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5ECE6] dark:divide-[#203326]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#5B7262] dark:text-[#99BBA6]">
                  No matching customers found.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.uid}>
                  <td className="px-4 py-3 font-semibold text-[#132218] dark:text-[#ECF5EF]">
                    {r.name}
                  </td>
                  <td className="px-4 py-3 text-[#4B6152] dark:text-[#B4D0BE]">
                    <div>{r.email || '—'}</div>
                    <div className="text-[11px] font-mono text-[#5B7262] dark:text-[#99BBA6]">
                      {r.mobile || 'No phone saved'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[#4B6152] dark:text-[#B4D0BE]">
                    {r.area || '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#132218] dark:text-[#ECF5EF]">
                    {r.orderCount}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#132218] dark:text-[#ECF5EF]">
                    {formatINR(r.totalSpent)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminPaymentsSection({
  orders,
  integrations,
}: {
  orders: Order[];
  integrations: IntegrationCapabilities;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'failed' | 'refunded'>('all');

  const summary = useMemo(() => {
    const paid = orders.filter((o) => o.paymentStatus === 'paid').reduce((s, o) => s + Number(o.finalTotal || 0), 0);
    const pending = orders.filter((o) => o.paymentStatus === 'pending').reduce((s, o) => s + Number(o.finalTotal || 0), 0);
    const refunded = orders.filter((o) => o.paymentStatus === 'refunded').reduce((s, o) => s + Number(o.finalTotal || 0), 0);
    return { paid, pending, refunded };
  }, [orders]);

  const filtered = orders.filter((o) => statusFilter === 'all' || o.paymentStatus === statusFilter);

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-[#F0F7F2] dark:bg-[#12261B] border border-[#CFE0D4] dark:border-[#1F4431] flex items-start gap-3 text-xs text-[#2B4635] dark:text-[#BFE4CE]">
        <ShieldCheck className="w-4 h-4 text-[#134A28] dark:text-[#6BD496] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-[#132218] dark:text-[#ECF5EF]">
            Verified Payment Protection Active
          </p>
          <p>
            Payment status can only become <strong>Paid</strong> after cryptographic confirmation from the payment gateway. Manual promotion to Paid is disabled in both the console and database security rules.{' '}
            {integrations.razorpayConfigured
              ? 'Razorpay gateway keys are configured on the server.'
              : 'Razorpay API keys are not yet configured in server environment variables.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">Verified Paid</p>
          <p className="font-mono text-2xl font-bold text-[#134A28] dark:text-[#6BD496] tabular-nums mt-1">
            {formatINR(summary.paid)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">Pending Settlement</p>
          <p className="font-mono text-2xl font-bold text-[#92400E] dark:text-[#FCD34D] tabular-nums mt-1">
            {formatINR(summary.pending)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">Refunded</p>
          <p className="font-mono text-2xl font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums mt-1">
            {formatINR(summary.refunded)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'paid', 'pending', 'failed', 'refunded'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3.5 h-9 rounded-lg border text-xs font-semibold capitalize cursor-pointer ${
              statusFilter === st
                ? 'bg-[#134A28] dark:bg-[#1D6F41] text-white border-[#134A28] dark:border-[#1D6F41]'
                : 'bg-white dark:bg-[#141E17] text-[#3B5242] dark:text-[#B4D0BE] border-[#DAE4DC] dark:border-[#24382A]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[700px]">
          <thead className="border-b border-[#E5ECE6] dark:border-[#203326] text-[#5B7262] dark:text-[#99BBA6]">
            <tr>
              <th className="px-4 py-3 font-semibold">Order</th>
              <th className="px-4 py-3 font-semibold">Customer</th>
              <th className="px-4 py-3 font-semibold">Method</th>
              <th className="px-4 py-3 font-semibold">Gateway Reference</th>
              <th className="px-4 py-3 font-semibold text-right">Amount</th>
              <th className="px-4 py-3 font-semibold">Verified Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5ECE6] dark:divide-[#203326]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#5B7262] dark:text-[#99BBA6]">
                  <CreditCard className="w-5 h-5 mx-auto mb-1 opacity-60" />
                  No payment records match this filter.
                </td>
              </tr>
            ) : (
              filtered.map((order) => (
                <tr key={order.id}>
                  <td className="px-4 py-3 font-mono font-semibold text-[#132218] dark:text-[#ECF5EF] tabular-nums">
                    {order.orderNumber}
                  </td>
                  <td className="px-4 py-3 text-[#4B6152] dark:text-[#B4D0BE]">
                    {order.customerName}
                  </td>
                  <td className="px-4 py-3 text-[#4B6152] dark:text-[#B4D0BE] capitalize">
                    {(order.paymentProvider || 'pay_on_delivery').replace(/_/g, ' ')}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#5B7262] dark:text-[#99BBA6]">
                    {order.razorpayPaymentId && order.razorpayPaymentId !== 'pending'
                      ? order.razorpayPaymentId
                      : 'Not captured'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-[#132218] dark:text-[#ECF5EF] tabular-nums">
                    {formatINR(order.finalTotal)}
                  </td>
                  <td className="px-4 py-3 font-semibold capitalize">
                    <span
                      className={
                        order.paymentStatus === 'paid'
                          ? 'text-[#134A28] dark:text-[#6BD496]'
                          : order.paymentStatus === 'failed'
                            ? 'text-[#B42318] dark:text-[#F97066]'
                            : 'text-[#92400E] dark:text-[#FCD34D]'
                      }
                    >
                      {order.paymentStatus}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

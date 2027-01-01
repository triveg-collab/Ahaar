import { Bell, CheckCheck, CreditCard, MessageSquare, Package, Truck } from 'lucide-react';
import type { AppNotification, NotificationCategory } from '../../types/ahar.ts';

function formatNotifTime(value: unknown): string {
  if (!value) return 'Just now';
  let date: Date | null = null;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    if (!Number.isNaN(ms)) date = new Date(ms);
  } else if (typeof value === 'object' && value !== null && 'toDate' in value) {
    date = (value as { toDate: () => Date }).toDate();
  }
  if (!date) return 'Recent';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return 'Recent';
  }
}

function CategoryIcon({ category }: { category: NotificationCategory }) {
  switch (category) {
    case 'delivery':
      return <Truck className="w-4 h-4" />;
    case 'payment':
      return <CreditCard className="w-4 h-4" />;
    case 'support':
      return <MessageSquare className="w-4 h-4" />;
    case 'order':
      return <Package className="w-4 h-4" />;
    default:
      return <Bell className="w-4 h-4" />;
  }
}

export function NotificationsPanel({
  notifications,
  loading,
  error,
  onMarkRead,
  onMarkAllRead,
}: {
  notifications: AppNotification[];
  loading: boolean;
  error?: string | null;
  onMarkRead: (id: string) => void;
  onMarkAllRead?: () => void;
}) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#132218] dark:text-[#ECF5EF]">
            Notifications
          </h2>
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6] mt-0.5 tabular-nums">
            {unreadCount > 0 ? `${unreadCount} unread updates` : 'You are all caught up'}
          </p>
        </div>
        {onMarkAllRead && unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-white dark:bg-[#141E17] text-xs font-semibold text-[#134A28] dark:text-[#6BD496] hover:border-[#134A28] dark:hover:border-[#6BD496] cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-20 rounded-xl bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] animate-pulse"
            />
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] text-center space-y-2">
          <Bell className="w-7 h-7 mx-auto text-[#7B8F80] dark:text-[#668572]" />
          <p className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
            No notifications yet
          </p>
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">
            Order updates, delivery alerts, and support replies will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl divide-y divide-[#E5ECE6] dark:divide-[#203326] overflow-hidden">
          {notifications.map((item) => (
            <div
              key={item.id}
              className={`p-4 flex items-start gap-3.5 transition-colors ${
                item.isRead ? '' : 'bg-[#F0F7F2] dark:bg-[#12261B]'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  item.isRead
                    ? 'bg-[#EEF3EF] dark:bg-[#1B2B20] text-[#5B7262] dark:text-[#99BBA6]'
                    : 'bg-[#134A28] dark:bg-[#1D6F41] text-white'
                }`}
              >
                <CategoryIcon category={item.category} />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
                    {item.title}
                  </p>
                  <span className="text-[11px] font-mono text-[#5B7262] dark:text-[#99BBA6] tabular-nums">
                    {formatNotifTime(item.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-[#4B6152] dark:text-[#B4D0BE] leading-relaxed">
                  {item.message}
                </p>
                <div className="flex items-center gap-3 text-[11px] text-[#5B7262] dark:text-[#99BBA6] pt-0.5">
                  <span className="capitalize">{item.category}</span>
                  {item.relatedOrderId && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{item.relatedOrderId}</span>
                    </>
                  )}
                  {!item.isRead && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onMarkRead(item.id)}
                        className="font-semibold text-[#134A28] dark:text-[#6BD496] hover:underline cursor-pointer"
                      >
                        Mark read
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

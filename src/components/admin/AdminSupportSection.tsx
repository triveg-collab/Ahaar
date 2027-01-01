import { useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { updateSupportTicketAdmin } from '../../lib/firestoreStore.ts';
import type { SupportTicket, SupportTicketStatus } from '../../types/ahar.ts';

interface AdminSupportSectionProps {
  tickets: SupportTicket[];
  onReload: () => Promise<void>;
}

export function AdminSupportSection({ tickets, onReload }: AdminSupportSectionProps) {
  const [filter, setFilter] = useState<'all' | SupportTicketStatus>('all');
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [statuses, setStatuses] = useState<Record<string, SupportTicketStatus>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const visible = tickets.filter((t) => filter === 'all' || t.status === filter);

  const handleSave = async (ticket: SupportTicket) => {
    const nextStatus = statuses[ticket.id] || ticket.status;
    const nextReply = replies[ticket.id] !== undefined ? replies[ticket.id] : ticket.adminReply || '';
    setSavingId(ticket.id);
    setError(null);
    setNotice(null);
    try {
      await updateSupportTicketAdmin(ticket, nextStatus, nextReply);
      setNotice(`Updated ticket "${ticket.subject}" and notified the customer.`);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update ticket.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'open', 'in_progress', 'resolved'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`px-3.5 h-9 rounded-lg border text-xs font-semibold capitalize cursor-pointer ${
              filter === st
                ? 'bg-[#134A28] dark:bg-[#1D6F41] text-white border-[#134A28] dark:border-[#1D6F41]'
                : 'bg-white dark:bg-[#141E17] text-[#3B5242] dark:text-[#B4D0BE] border-[#DAE4DC] dark:border-[#24382A]'
            }`}
          >
            {st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-[#E8F5EC] dark:bg-[#132B1D] text-xs text-[#134A28] dark:text-[#6BD496]">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-[#FEF2F2] dark:bg-[#2C1616] text-xs text-[#B42318] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="p-10 bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl text-center space-y-2">
          <MessageSquare className="w-7 h-7 mx-auto text-[#7B8F80]" />
          <p className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
            No support tickets here
          </p>
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">
            Customer inquiries submitted from the Customer Dashboard appear here for quick replies.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((ticket) => {
            const currentStatus = statuses[ticket.id] || ticket.status;
            const currentReply =
              replies[ticket.id] !== undefined ? replies[ticket.id] : ticket.adminReply || '';
            return (
              <div
                key={ticket.id}
                className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
                      {ticket.subject}
                    </h3>
                    <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">
                      {ticket.customerName} · {ticket.userEmail}
                      {ticket.mobileNumber ? ` · ${ticket.mobileNumber}` : ''}
                      {ticket.orderNumber ? ` · Order ${ticket.orderNumber}` : ''}
                    </p>
                  </div>
                  <select
                    value={currentStatus}
                    onChange={(e) =>
                      setStatuses((prev) => ({
                        ...prev,
                        [ticket.id]: e.target.value as SupportTicketStatus,
                      }))
                    }
                    className="h-9 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-xs font-semibold text-[#132218] dark:text-[#ECF5EF]"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>

                <p className="text-xs text-[#3B5242] dark:text-[#B4D0BE] leading-relaxed bg-[#F6F8F5] dark:bg-[#101A13] p-3 rounded-lg">
                  {ticket.message}
                </p>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <textarea
                    rows={2}
                    value={currentReply}
                    onChange={(e) =>
                      setReplies((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                    }
                    placeholder="Write a helpful reply for the customer..."
                    className="flex-1 p-2.5 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-xs text-[#132218] dark:text-[#ECF5EF]"
                  />
                  <button
                    type="button"
                    disabled={savingId === ticket.id}
                    onClick={() => void handleSave(ticket)}
                    className="sm:self-end inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{savingId === ticket.id ? 'Saving...' : 'Save Reply'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { Edit2, Plus, Power, Trash2, Truck } from 'lucide-react';
import {
  deleteDeliveryPartnerAdmin,
  saveDeliveryPartnerAdmin,
  toggleDeliveryPartnerActiveAdmin,
} from '../../lib/firestoreStore.ts';
import type { DeliveryArea, DeliveryPartner, Order } from '../../types/ahar.ts';

interface AdminDeliveryPartnersSectionProps {
  partners: DeliveryPartner[];
  orders: Order[];
  areas: DeliveryArea[];
  onReload: () => Promise<void>;
}

const EMPTY_FORM = {
  id: '',
  name: '',
  email: '',
  phone: '',
  vehicleType: 'Two-Wheeler',
  vehicleNumber: '',
  assignedArea: '',
  isActive: true,
};

export function AdminDeliveryPartnersSection({
  partners,
  orders,
  areas,
  onReload,
}: AdminDeliveryPartnersSectionProps) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleEdit = (p: DeliveryPartner) => {
    setForm({
      id: p.id,
      name: p.name,
      email: p.email,
      phone: p.phone,
      vehicleType: p.vehicleType || 'Two-Wheeler',
      vehicleNumber: p.vehicleNumber || '',
      assignedArea: p.assignedArea || '',
      isActive: p.isActive,
    });
    setShowForm(true);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.includes('@') || form.phone.replace(/\D/g, '').length < 10) {
      setError('Enter a valid name, Google account email, and 10-digit mobile number.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await saveDeliveryPartnerAdmin({
        ...(form.id ? { id: form.id } : {}),
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        vehicleType: form.vehicleType.trim(),
        vehicleNumber: form.vehicleNumber.trim().toUpperCase(),
        assignedArea: form.assignedArea.trim(),
        isActive: form.isActive,
      });
      setNotice(
        form.id
          ? 'Delivery partner updated.'
          : 'Delivery partner added. They can now sign in with that Google email to open the Delivery Portal.',
      );
      setForm(EMPTY_FORM);
      setShowForm(false);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save delivery partner.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (p: DeliveryPartner) => {
    setError(null);
    try {
      await toggleDeliveryPartnerActiveAdmin(p, !p.isActive);
      setNotice(`${p.name} is now ${!p.isActive ? 'active' : 'deactivated (access revoked)'}.`);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change partner status.');
    }
  };

  const handleDelete = async (p: DeliveryPartner) => {
    setError(null);
    try {
      await deleteDeliveryPartnerAdmin(p.id);
      setNotice(`${p.name} removed from directory.`);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete partner.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#132218] dark:text-[#ECF5EF]">
            Delivery Partners ({partners.length})
          </h2>
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">
            Partners sign in with Google using their authorized email below. Deactivating a partner revokes their order access immediately.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm(EMPTY_FORM);
            setShowForm((prev) => !prev);
            setError(null);
          }}
          className="inline-flex items-center gap-1.5 px-4 h-10 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? 'Close Form' : 'Add Delivery Partner'}</span>
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-[#E8F5EC] dark:bg-[#132B1D] border border-[#B7DEC4] dark:border-[#1F4431] text-xs text-[#134A28] dark:text-[#6BD496]">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] text-xs text-[#B42318] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
            {form.id ? 'Edit Delivery Partner' : 'Register New Delivery Partner'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="space-y-1 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
              <span>Full Name</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm text-[#132218] dark:text-[#ECF5EF]"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
              <span>Google Email Address</span>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="partner@gmail.com"
                className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm text-[#132218] dark:text-[#ECF5EF]"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
              <span>Mobile Number</span>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="10-digit mobile"
                className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm font-mono text-[#132218] dark:text-[#ECF5EF]"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
              <span>Vehicle Type</span>
              <select
                value={form.vehicleType}
                onChange={(e) => setForm((f) => ({ ...f, vehicleType: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm text-[#132218] dark:text-[#ECF5EF]"
              >
                <option value="Two-Wheeler">Two-Wheeler</option>
                <option value="Electric Scooter">Electric Scooter</option>
                <option value="Cargo Auto">Cargo Auto</option>
                <option value="Van">Van</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
              <span>Vehicle Number</span>
              <input
                type="text"
                value={form.vehicleNumber}
                onChange={(e) => setForm((f) => ({ ...f, vehicleNumber: e.target.value }))}
                placeholder="AP 39 AB 1234"
                className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm font-mono text-[#132218] dark:text-[#ECF5EF]"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
              <span>Primary Area</span>
              <input
                type="text"
                list="partner-areas-list"
                value={form.assignedArea}
                onChange={(e) => setForm((f) => ({ ...f, assignedArea: e.target.value }))}
                placeholder="e.g., MVP Colony"
                className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm text-[#132218] dark:text-[#ECF5EF]"
              />
              <datalist id="partner-areas-list">
                {areas.map((a) => (
                  <option key={a.id} value={a.name} />
                ))}
              </datalist>
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#132218] dark:text-[#ECF5EF] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                className="w-4 h-4 accent-[#134A28]"
              />
              <span>Active (authorized to sign in &amp; receive orders)</span>
            </label>
            <button
              type="submit"
              disabled={saving}
              className="px-5 h-10 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : form.id ? 'Update Partner' : 'Save Partner'}
            </button>
          </div>
        </form>
      )}

      {partners.length === 0 ? (
        <div className="p-10 bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl text-center space-y-2">
          <Truck className="w-7 h-7 mx-auto text-[#7B8F80]" />
          <p className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
            No delivery partners added yet
          </p>
          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">
            Add your Vizag delivery staff above to assign orders and unlock the Delivery Partner Dashboard.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {partners.map((p) => {
            const partnerOrders = orders.filter(
              (o) =>
                o.assignedPartnerEmail?.toLowerCase() === p.email.toLowerCase() ||
                o.assignedPartnerId === p.id,
            );
            const activeAssigned = partnerOrders.filter(
              (o) => o.deliveryStatus !== 'Delivered' && o.orderStatus !== 'delivered' && o.orderStatus !== 'cancelled',
            ).length;
            const delivered = partnerOrders.filter(
              (o) => o.deliveryStatus === 'Delivered' || o.orderStatus === 'delivered',
            ).length;
            return (
              <div
                key={p.id}
                className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF] truncate">
                      {p.name}
                    </h3>
                    <p className="text-xs text-[#5B7262] dark:text-[#99BBA6] truncate">{p.email}</p>
                    <p className="text-xs font-mono text-[#4B6152] dark:text-[#B4D0BE] mt-0.5">
                      {p.phone}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                      p.isActive
                        ? 'bg-[#E8F5EC] dark:bg-[#132B1D] text-[#134A28] dark:text-[#6BD496]'
                        : 'bg-[#FEF2F2] dark:bg-[#2C1616] text-[#B42318] dark:text-[#F97066]'
                    }`}
                  >
                    {p.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div className="text-xs text-[#4B6152] dark:text-[#B4D0BE] space-y-1">
                  <p>
                    {p.vehicleType}
                    {p.vehicleNumber ? ` · ${p.vehicleNumber}` : ''}
                  </p>
                  <p>Zone: {p.assignedArea || 'All Vizag areas'}</p>
                  <p className="font-mono tabular-nums text-[#132218] dark:text-[#ECF5EF] pt-1">
                    {activeAssigned} active · {delivered} completed
                  </p>
                </div>

                <div className="mt-auto flex items-center gap-2 pt-2 border-t border-[#E5ECE6] dark:border-[#203326]">
                  <button
                    type="button"
                    onClick={() => handleEdit(p)}
                    className="flex-1 h-9 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] text-xs font-semibold text-[#132218] dark:text-[#ECF5EF] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggle(p)}
                    className="flex-1 h-9 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] text-xs font-semibold text-[#134A28] dark:text-[#6BD496] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{p.isActive ? 'Deactivate' : 'Activate'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(p)}
                    aria-label={`Remove ${p.name}`}
                    className="w-9 h-9 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] text-[#B42318] dark:text-[#F97066] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1616] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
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

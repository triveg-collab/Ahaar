import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Edit3,
  Home,
  MapPin,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { formatFriendlyFirestoreError } from '../lib/firebase.ts';
import {
  deleteUserAddress,
  fetchUserAddresses,
  saveUserAddress,
  setDefaultUserAddress,
} from '../lib/firestoreStore.ts';
import {
  buildGoogleMapsUrl,
  checkAddressGpsConsistency,
  evaluateServiceLocation,
  formatAddressSummary,
  isValidCoordinates,
  UNAVAILABLE_LOCATION_MESSAGE,
} from '../lib/location.ts';
import type { AddressType, CustomerAddress } from '../types/ahar.ts';
import { AddressMapPreview } from './AddressMapPreview.tsx';
import { AuthErrorAlert, GoogleMark } from './AuthModal.tsx';
import {
  DeliveryLocationPicker,
  type SelectedDeliveryLocation,
} from './DeliveryLocationPicker.tsx';

interface MyAddressesViewProps {
  onBackToShop: () => void;
  onProceedToCheckout?: () => void;
}

interface AddressFormState {
  id: string;
  receiverName: string;
  receiverMobile: string;
  alternateMobile: string;
  houseFlatNumber: string;
  buildingName: string;
  streetRoad: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  landmark: string;
  deliveryInstructions: string;
  formattedAddress: string;
  latitude: number | null;
  longitude: number | null;
  addressType: AddressType;
  isDefault: boolean;
  locationConfirmed: boolean;
}

const EMPTY_FORM: AddressFormState = {
  id: '',
  receiverName: '',
  receiverMobile: '',
  alternateMobile: '',
  houseFlatNumber: '',
  buildingName: '',
  streetRoad: '',
  area: '',
  city: 'Visakhapatnam',
  state: 'Andhra Pradesh',
  pincode: '',
  landmark: '',
  deliveryInstructions: '',
  formattedAddress: '',
  latitude: null,
  longitude: null,
  addressType: 'home',
  isDefault: false,
  locationConfirmed: false,
};

function addressLabelText(type: AddressType): string {
  if (type === 'office') return 'Work';
  if (type === 'other') return 'Other';
  return 'Home';
}

function AddressTypeIcon({ type }: { type: AddressType }) {
  if (type === 'office') return <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />;
  if (type === 'other') return <MapPin className="w-3.5 h-3.5" aria-hidden="true" />;
  return <Home className="w-3.5 h-3.5" aria-hidden="true" />;
}

export function MyAddressesView({
  onBackToShop,
  onProceedToCheckout,
}: MyAddressesViewProps) {
  const { user, signingIn, authError, signIn, deliveryAreas, cart } = useStore();

  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [isNew, setIsNew] = useState(true);
  const [form, setForm] = useState<AddressFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAddresses = useCallback(async () => {
    if (!user) {
      setAddresses([]);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const list = await fetchUserAddresses(user.uid);
      setAddresses(list);
    } catch {
      setLoadError('Unable to load your saved addresses. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const activeAreas = useMemo(
    () => deliveryAreas.filter((a) => a.isActive),
    [deliveryAreas],
  );

  const formHasValidCoords = isValidCoordinates(form.latitude, form.longitude);
  const formMapsUrl = formHasValidCoords
    ? buildGoogleMapsUrl(form.latitude, form.longitude)
    : '';

  const formLocationEval = useMemo(
    () =>
      evaluateServiceLocation({
        inputArea: form.area,
        areas: deliveryAreas,
        inputPincode: form.pincode,
        latitude: formHasValidCoords ? form.latitude : null,
        longitude: formHasValidCoords ? form.longitude : null,
      }),
    [form.area, deliveryAreas, form.pincode, formHasValidCoords, form.latitude, form.longitude],
  );

  const formConsistency = useMemo(
    () =>
      checkAddressGpsConsistency({
        area: form.area,
        city: form.city,
        latitude: formHasValidCoords ? form.latitude : null,
        longitude: formHasValidCoords ? form.longitude : null,
      }),
    [form.area, form.city, formHasValidCoords, form.latitude, form.longitude],
  );

  const displayFormattedAddress = useMemo(() => {
    const built = formatAddressSummary({
      houseFlatNumber: form.houseFlatNumber,
      buildingName: form.buildingName,
      streetRoad: form.streetRoad,
      landmark: form.landmark,
      area: form.area,
      city: form.city,
      state: form.state,
      pincode: form.pincode,
    });
    return built || form.formattedAddress || '';
  }, [form]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 4000);
  };

  const openAddForm = () => {
    setIsNew(true);
    setForm({
      ...EMPTY_FORM,
      receiverName: user?.displayName || '',
      isDefault: addresses.length === 0,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (addr: CustomerAddress) => {
    setIsNew(false);
    const hasCoords = isValidCoordinates(addr.latitude, addr.longitude);
    setForm({
      id: addr.id,
      receiverName: addr.receiverName,
      receiverMobile: addr.receiverMobile,
      alternateMobile: addr.alternateMobile || '',
      houseFlatNumber: addr.houseFlatNumber,
      buildingName: addr.buildingName || '',
      streetRoad: addr.streetRoad,
      area: addr.area,
      city: addr.city,
      state: addr.state,
      pincode: addr.pincode || '',
      landmark: addr.landmark || '',
      deliveryInstructions: addr.deliveryInstructions || '',
      formattedAddress: addr.formattedAddress || '',
      latitude: hasCoords ? (addr.latitude as number) : null,
      longitude: hasCoords ? (addr.longitude as number) : null,
      addressType: addr.addressType || 'home',
      isDefault: Boolean(addr.isDefault),
      locationConfirmed: Boolean(addr.locationConfirmed),
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handlePickerLocationChange = useCallback((loc: SelectedDeliveryLocation) => {
    const parsed = loc.parsedFields;
    setForm((prev) => ({
      ...prev,
      latitude: loc.latitude,
      longitude: loc.longitude,
      formattedAddress: loc.formattedAddress || prev.formattedAddress,
      houseFlatNumber: parsed.houseFlatNumber || prev.houseFlatNumber,
      buildingName: parsed.buildingName || prev.buildingName,
      streetRoad: parsed.streetRoad || prev.streetRoad,
      area: parsed.area || prev.area,
      city: parsed.city || prev.city || 'Visakhapatnam',
      state: parsed.state || prev.state || 'Andhra Pradesh',
      pincode: parsed.pincode || prev.pincode,
      locationConfirmed: isValidCoordinates(loc.latitude, loc.longitude),
    }));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);

    if (form.pincode && form.pincode.replace(/\D/g, '').length !== 6) {
      setFormError('Pincode must be 6 digits, or leave it blank.');
      return;
    }

    setSaving(true);
    try {
      const formatted = formatAddressSummary({
        houseFlatNumber: form.houseFlatNumber.trim(),
        buildingName: form.buildingName.trim(),
        streetRoad: form.streetRoad.trim(),
        landmark: form.landmark.trim(),
        area: form.area.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.replace(/\D/g, '').slice(0, 6),
      });

      await saveUserAddress(
        user.uid,
        {
          id: form.id,
          receiverName: form.receiverName,
          receiverMobile: form.receiverMobile,
          alternateMobile: form.alternateMobile,
          houseFlatNumber: form.houseFlatNumber,
          buildingName: form.buildingName,
          streetRoad: form.streetRoad,
          area: form.area,
          city: form.city,
          state: form.state,
          pincode: form.pincode,
          landmark: form.landmark,
          deliveryInstructions: form.deliveryInstructions,
          formattedAddress: formatted,
          latitude: formHasValidCoords ? form.latitude : null,
          longitude: formHasValidCoords ? form.longitude : null,
          googleMapsUrl: formMapsUrl,
          addressType: form.addressType,
          isDefault: form.isDefault,
          locationConfirmed: formHasValidCoords && Boolean(form.locationConfirmed),
        },
        isNew,
        addresses,
      );
      await loadAddresses();
      setFormOpen(false);
      flashNotice(
        isNew
          ? 'New delivery location saved.'
          : 'Saved address updated. Past order snapshots remain unchanged.',
      );
    } catch (err) {
      setFormError(formatFriendlyFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (addrId: string) => {
    if (!user) return;
    setBusyId(addrId);
    try {
      await setDefaultUserAddress(user.uid, addrId, addresses);
      await loadAddresses();
      flashNotice('Default delivery address updated.');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not update default address.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (addrId: string) => {
    if (!user) return;
    setBusyId(addrId);
    try {
      await deleteUserAddress(user.uid, addrId, addresses);
      setConfirmDeleteId(null);
      await loadAddresses();
      flashNotice('Saved address deleted. Past order snapshots remain unchanged.');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not delete address.');
    } finally {
      setBusyId(null);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-16 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#ECE6D8] dark:bg-[#19261D] text-[#1E4631] dark:text-[#74B88B] mx-auto flex items-center justify-center">
          <MapPin className="w-7 h-7" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] dark:text-white mb-2">
            Sign in to manage addresses
          </h1>
          <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
            Save Home, Work, or family delivery locations with interactive map pins for one-click checkout.
          </p>
        </div>
        <AuthErrorAlert error={authError} />
        <button
          type="button"
          disabled={signingIn}
          onClick={signIn}
          className="inline-flex items-center justify-center gap-3 px-6 h-11 bg-[#111827] dark:bg-[#1E4631] hover:bg-[#1E4631] dark:hover:bg-[#153323] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
        >
          <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
            <GoogleMark />
          </span>
          <span>{signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBackToShop}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-white mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Shop</span>
          </button>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1C241E] dark:text-[#F3EFE6] tracking-[-0.02em]">
            My Addresses
          </h1>
          <p className="text-xs sm:text-sm text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
            Search locations or drop exact map pins for yourself or family in Visakhapatnam.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cart.length > 0 && onProceedToCheckout && (
            <button
              type="button"
              onClick={onProceedToCheckout}
              className="px-4 h-10 bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631] dark:hover:border-[#74B88B] text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] rounded-lg transition-colors cursor-pointer"
            >
              Go to Checkout
            </button>
          )}
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 px-4 h-10 bg-[#1E4631] hover:bg-[#153323] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add New Address</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 bg-[#ECE6D8] dark:bg-[#19261D] border border-[#BBF7D0] dark:border-[#1E5631] rounded-xl text-sm text-[#166534] dark:text-[#86EFAC] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B] shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loadError && (
        <div className="p-3.5 bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl text-sm text-[#991B1B] dark:text-[#FCA5A5] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Add / Edit Form with Rapido-style DeliveryLocationPicker */}
      {formOpen && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-[#171E18] border border-[#1E4631]/40 dark:border-[#74B88B]/40 rounded-2xl p-5 sm:p-6 space-y-5 retail-card-shadow"
        >
          <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#2B362C] pb-3">
            <div>
              <h2 className="text-lg font-bold text-[#111827] dark:text-white">
                {isNew ? 'Add New Delivery Location' : 'Edit Saved Address'}
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                Editing a saved address never modifies the delivery address of past orders.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Close address form"
              className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827] dark:hover:text-white hover:bg-[#F3F4F6] dark:hover:bg-[#1C241E] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3.5 bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl text-xs sm:text-sm text-[#991B1B] dark:text-[#FCA5A5] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Interactive Google Maps Search & Pin Picker */}
          <DeliveryLocationPicker
            deliveryAreas={deliveryAreas}
            latitude={formHasValidCoords ? form.latitude : null}
            longitude={formHasValidCoords ? form.longitude : null}
            selectedAddressText={displayFormattedAddress}
            onLocationChange={handlePickerLocationChange}
          />

          {/* Label Selector (Home / Work / Other) */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#111827] dark:text-[#E5E7EB]">
              Address Label *
            </span>
            <div className="flex flex-wrap gap-2">
              {(['home', 'office', 'other'] as AddressType[]).map((type) => {
                const selected = form.addressType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setForm({ ...form, addressType: type })}
                    className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#1E4631] text-white border-[#1E4631]'
                        : 'bg-[#F9FAFB] dark:bg-[#1C241E] text-[#374151] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631]'
                    }`}
                  >
                    <AddressTypeIcon type={type} />
                    <span>{addressLabelText(type)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Receiver Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="addr-receiver-name"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Receiver Name *
              </label>
              <input
                id="addr-receiver-name"
                type="text"
                required
                maxLength={120}
                value={form.receiverName}
                onChange={(e) => setForm({ ...form, receiverName: e.target.value })}
                placeholder="Person receiving the order"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
              />
            </div>

            <div>
              <label
                htmlFor="addr-receiver-mobile"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Receiver Mobile Number *
              </label>
              <input
                id="addr-receiver-mobile"
                type="tel"
                required
                maxLength={15}
                value={form.receiverMobile}
                onChange={(e) => setForm({ ...form, receiverMobile: e.target.value })}
                placeholder="10-digit mobile number"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="addr-alternate-mobile"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Alternative Mobile Number{' '}
                <span className="font-normal text-[#6B7280] dark:text-[#9CA3AF]">(Optional)</span>
              </label>
              <input
                id="addr-alternate-mobile"
                type="tel"
                maxLength={15}
                value={form.alternateMobile}
                onChange={(e) => setForm({ ...form, alternateMobile: e.target.value })}
                placeholder="Backup 10-digit number for delivery calls"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
              />
            </div>
          </div>

          {/* House / Building */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="addr-flat"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                House / Flat Number *
              </label>
              <input
                id="addr-flat"
                type="text"
                required
                maxLength={80}
                value={form.houseFlatNumber}
                onChange={(e) => setForm({ ...form, houseFlatNumber: e.target.value })}
                placeholder="e.g., Flat 302, D.No 12-4"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
              />
            </div>

            <div>
              <label
                htmlFor="addr-building"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Building Name{' '}
                <span className="font-normal text-[#6B7280] dark:text-[#9CA3AF]">(Optional)</span>
              </label>
              <input
                id="addr-building"
                type="text"
                maxLength={120}
                value={form.buildingName}
                onChange={(e) => setForm({ ...form, buildingName: e.target.value })}
                placeholder="e.g., Green Park Apartments"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="addr-street"
              className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
            >
              Street / Road *
            </label>
            <input
              id="addr-street"
              type="text"
              required
              maxLength={220}
              value={form.streetRoad}
              onChange={(e) => setForm({ ...form, streetRoad: e.target.value })}
              placeholder="e.g., Main Road, Sector 4"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
            />
          </div>

          {/* Area + Service Area Check */}
          <div className="space-y-2">
            <label
              htmlFor="addr-area"
              className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]"
            >
              Area / Neighborhood *
            </label>
            <input
              id="addr-area"
              type="text"
              required
              maxLength={100}
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              placeholder="e.g., Maddilapalem, MVP Colony, Seethammadhara"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
            />

            {(form.area.trim() !== '' || formHasValidCoords) && (
              <div
                className={`p-2.5 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2 border ${
                  formLocationEval.status === 'exact'
                    ? 'bg-[#ECE6D8] dark:bg-[#19261D] border-[#BBF7D0] dark:border-[#1E5631] text-[#166534] dark:text-[#86EFAC]'
                    : formLocationEval.status === 'fuzzy_suggestion'
                      ? 'bg-[#FFFBEB] dark:bg-[#451A03]/40 border-[#FDE68A] dark:border-[#92400E] text-[#92400E] dark:text-[#FCD34D]'
                      : 'bg-[#FEF2F2] dark:bg-[#2C1616] border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5]'
                }`}
              >
                <span className="leading-snug">
                  {formLocationEval.status === 'exact' || formLocationEval.status === 'fuzzy_suggestion'
                    ? formLocationEval.message
                    : UNAVAILABLE_LOCATION_MESSAGE}
                </span>
                {formLocationEval.status === 'fuzzy_suggestion' && formLocationEval.suggestedArea && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        area: formLocationEval.suggestedArea!.name,
                        city: formLocationEval.suggestedArea!.city || prev.city,
                        pincode: prev.pincode || formLocationEval.suggestedArea!.pincode || '',
                      }))
                    }
                    className="px-2.5 py-1 rounded-md bg-[#1E4631] text-white font-semibold cursor-pointer shrink-0"
                  >
                    Use &ldquo;{formLocationEval.suggestedArea.name}&rdquo;
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {activeAreas.map((area) => (
                <button
                  key={area.id}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      area: area.name,
                      city: area.city || prev.city,
                      pincode: prev.pincode || area.pincode || '',
                    }))
                  }
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer transition-colors ${
                    formLocationEval.matchedArea?.id === area.id && formLocationEval.status === 'exact'
                      ? 'bg-[#1E4631] text-white border-[#1E4631]'
                      : 'bg-[#F9FAFB] dark:bg-[#1C241E] text-[#4B5563] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631]'
                  }`}
                >
                  {area.name}
                </button>
              ))}
            </div>
          </div>

          {/* City / State / Pincode */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="addr-city"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                City / Town *
              </label>
              <input
                id="addr-city"
                type="text"
                required
                maxLength={80}
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
              />
            </div>
            <div>
              <label
                htmlFor="addr-state"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                State *
              </label>
              <input
                id="addr-state"
                type="text"
                required
                maxLength={80}
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
              />
            </div>
            <div>
              <label
                htmlFor="addr-pincode"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Pincode <span className="font-normal text-[#6B7280]">(Optional)</span>
              </label>
              <input
                id="addr-pincode"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={form.pincode}
                onChange={(e) =>
                  setForm({ ...form, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })
                }
                placeholder="e.g., 530017"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
              />
            </div>
          </div>

          {/* Landmark & Delivery Instructions (Optional) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="addr-landmark"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Nearby Landmark{' '}
                <span className="font-normal text-[#6B7280] dark:text-[#9CA3AF]">(Optional)</span>
              </label>
              <input
                id="addr-landmark"
                type="text"
                maxLength={120}
                value={form.landmark}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
                placeholder="e.g., Near Rythu Bazaar"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
              />
            </div>

            <div>
              <label
                htmlFor="addr-instructions"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Additional Delivery Instructions{' '}
                <span className="font-normal text-[#6B7280] dark:text-[#9CA3AF]">(Optional)</span>
              </label>
              <input
                id="addr-instructions"
                type="text"
                maxLength={220}
                value={form.deliveryInstructions}
                onChange={(e) => setForm({ ...form, deliveryInstructions: e.target.value })}
                placeholder="e.g., Leave at security gate or call on arrival"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B]"
              />
            </div>
          </div>

          {formConsistency.mismatch && (
            <div
              role="alert"
              className="p-3 bg-[#FFFBEB] dark:bg-[#451A03]/45 border border-[#FDE68A] dark:border-[#92400E] rounded-lg text-xs text-[#92400E] dark:text-[#FCD34D] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {formConsistency.message}
                {formConsistency.distanceKm ? ` (Pin is ~${formConsistency.distanceKm} km away.)` : ''}
              </span>
            </div>
          )}

          {/* Selected Address Summary & Coordinates Preview */}
          <div className="p-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#18231D] border border-[#E5E7EB] dark:border-[#2B362C] grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-5">
              <AddressMapPreview
                latitude={formHasValidCoords ? form.latitude : null}
                longitude={formHasValidCoords ? form.longitude : null}
                area={form.area}
                label={addressLabelText(form.addressType)}
                heightClass="h-24"
              />
            </div>
            <div className="sm:col-span-7 space-y-1 text-xs">
              <p className="font-bold uppercase tracking-wider text-[10.5px] text-[#6B7280] dark:text-[#9CA3AF]">
                Selected Address Preview
              </p>
              <p className="font-semibold text-[#111827] dark:text-white leading-snug">
                {displayFormattedAddress || 'Select a location on the map or fill in the address above'}
              </p>
              <p className="font-mono tabular-nums text-[11px] text-[#4B5563] dark:text-[#9CA3AF]">
                Lat: {formHasValidCoords ? form.latitude!.toFixed(6) : '—'} · Lng:{' '}
                {formHasValidCoords ? form.longitude!.toFixed(6) : '—'}
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-[#E5E7EB] cursor-pointer">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              className="accent-[#1E4631]"
            />
            <span>Set as my default delivery address</span>
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#E5E7EB] dark:border-[#2B362C]">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 h-10 rounded-lg border border-[#E5E7EB] dark:border-[#2B362C] text-xs font-semibold text-[#374151] dark:text-[#D1D5DB] hover:bg-[#F3F4F6] dark:hover:bg-[#1C241E] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 h-10 rounded-lg bg-[#1E4631] hover:bg-[#153323] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {saving
                  ? 'Saving...'
                  : isNew
                    ? 'Confirm Delivery Location'
                    : 'Update Saved Address'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Saved Addresses List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-56 bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] rounded-2xl animate-pulse"
            />
          ))}
        </div>
      ) : addresses.length === 0 ? (
        <div className="bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] rounded-2xl p-10 text-center space-y-3">
          <MapPin className="w-10 h-10 text-[#9CA3AF] dark:text-[#6B7280] mx-auto" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#111827] dark:text-white">
            No saved addresses yet
          </h2>
          <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF] max-w-md mx-auto">
            Add your Home, Work, or family delivery location once for fast one-click checkout.
          </p>
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 px-5 h-10 bg-[#1E4631] hover:bg-[#153323] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add First Address</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => {
            const areaEval = evaluateServiceLocation({
              inputArea: addr.area,
              areas: deliveryAreas,
              inputPincode: addr.pincode,
              latitude: addr.latitude,
              longitude: addr.longitude,
            });
            const hasCoords = isValidCoordinates(addr.latitude, addr.longitude);
            const fullText =
              addr.formattedAddress ||
              formatAddressSummary({
                houseFlatNumber: addr.houseFlatNumber,
                buildingName: addr.buildingName,
                streetRoad: addr.streetRoad,
                landmark: addr.landmark,
                area: addr.area,
                city: addr.city,
                state: addr.state,
                pincode: addr.pincode,
              });
            const isDeleting = confirmDeleteId === addr.id;
            const isBusy = busyId === addr.id;

            return (
              <article
                key={addr.id}
                className={`bg-white dark:bg-[#171E18] border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 retail-card-shadow ${
                  addr.isDefault
                    ? 'border-[#1E4631] dark:border-[#74B88B]'
                    : 'border-[#E5E7EB] dark:border-[#2B362C]'
                }`}
              >
                <div className="space-y-3">
                  <AddressMapPreview
                    latitude={addr.latitude}
                    longitude={addr.longitude}
                    area={addr.area}
                    label={addressLabelText(addr.addressType)}
                    heightClass="h-28"
                  />

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide bg-[#F3F4F6] dark:bg-[#1C241E] text-[#111827] dark:text-[#F3F4F6]">
                      <AddressTypeIcon type={addr.addressType} />
                      <span>{addressLabelText(addr.addressType)}</span>
                    </span>
                    {addr.isDefault && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#DCFCE7] dark:bg-[#19261D] text-[#166534] dark:text-[#74B88B]">
                        <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                        <span>Default</span>
                      </span>
                    )}
                    {areaEval.status === 'exact' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#ECE6D8] dark:bg-[#19261D] text-[#1E4631] dark:text-[#74B88B]">
                        <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                        <span>Deliverable</span>
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#FEF2F2] dark:bg-[#2C1616] text-[#991B1B] dark:text-[#FCA5A5]">
                        Outside Service Area
                      </span>
                    )}
                  </div>

                  <div>
                    <p className="text-sm font-bold text-[#111827] dark:text-white">
                      {addr.receiverName}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-[#4B5563] dark:text-[#9CA3AF]">
                      {addr.receiverMobile}
                      {addr.alternateMobile ? ` · Alt: ${addr.alternateMobile}` : ''}
                    </p>
                  </div>

                  <p className="text-xs sm:text-sm text-[#374151] dark:text-[#D1D5DB] leading-relaxed">
                    {fullText}
                  </p>

                  {addr.deliveryInstructions && (
                    <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                      Instructions: {addr.deliveryInstructions}
                    </p>
                  )}

                  {hasCoords && (
                    <p className="text-[11px] font-mono tabular-nums text-[#4B5563] dark:text-[#9CA3AF]">
                      Lat: {(addr.latitude as number).toFixed(6)} · Lng:{' '}
                      {(addr.longitude as number).toFixed(6)}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#2B362C] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    {!addr.isDefault && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSetDefault(addr.id)}
                        className="px-2.5 h-8 rounded-lg border border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631] text-[#111827] dark:text-[#F3F4F6] font-semibold cursor-pointer disabled:opacity-60"
                      >
                        Set Default
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditForm(addr)}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631] text-[#111827] dark:text-[#F3F4F6] font-semibold cursor-pointer disabled:opacity-60"
                    >
                      <Edit3 className="w-3 h-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>

                  {isDeleting ? (
                    <div className="inline-flex items-center gap-1.5">
                      <span className="text-[11px] font-medium text-[#DC2626] dark:text-[#FCA5A5]">
                        Delete?
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(addr.id)}
                        className="px-2.5 h-7 rounded-md bg-[#DC2626] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 h-7 rounded-md border border-[#E5E7EB] dark:border-[#2B362C] text-[11px] font-medium text-[#4B5563] dark:text-[#D1D5DB] cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(addr.id)}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-[#DC2626] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1616] font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

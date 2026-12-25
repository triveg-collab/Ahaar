import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Compass,
  Edit3,
  Home,
  LocateFixed,
  MapPin,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import {
  deleteUserAddress,
  fetchUserAddresses,
  saveUserAddress,
  setDefaultUserAddress,
} from '../lib/firestoreStore.ts';
import {
  buildGoogleMapsUrl,
  checkAddressGpsConsistency,
  detectBrowserLocation,
  evaluateServiceArea,
  formatAddressSummary,
  isValidCoordinates,
} from '../lib/location.ts';
import type { AddressType, CustomerAddress } from '../types/ahar.ts';
import { AuthErrorAlert, GoogleMark } from './AuthModal.tsx';
import {
  LocationPermissionNotice,
  useGeolocationPermissionStatus,
} from './LocationPermissionNotice.tsx';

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
  streetRoad: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  landmark: string;
  latInput: string;
  lngInput: string;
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
  streetRoad: '',
  area: '',
  city: 'Visakhapatnam',
  state: 'Andhra Pradesh',
  pincode: '',
  landmark: '',
  latInput: '',
  lngInput: '',
  addressType: 'home',
  isDefault: false,
  locationConfirmed: false,
};

function parseCoordInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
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

  // Separate optional Customer Current Location (never auto-populates delivery address!)
  const [currentLocBusy, setCurrentLocBusy] = useState(false);
  const [currentLoc, setCurrentLoc] = useState<{
    lat: number;
    lng: number;
    accuracyMeters?: number;
  } | null>(null);
  const [currentLocError, setCurrentLocError] = useState<string | null>(null);
  const [currentLocErrorMeta, setCurrentLocErrorMeta] = useState<{ code?: string; embedded?: boolean }>({});
  const [locNoticeDismissed, setLocNoticeDismissed] = useState(false);
  const { status: geoPermissionStatus, isEmbedded: geoIsEmbedded } = useGeolocationPermissionStatus();

  // Add / Edit form state
  const [formOpen, setFormOpen] = useState(false);
  const [isNew, setIsNew] = useState(true);
  const [form, setForm] = useState<AddressFormState>(EMPTY_FORM);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsErrorMeta, setGpsErrorMeta] = useState<{ code?: string; embedded?: boolean }>({});
  const [gpsInfo, setGpsInfo] = useState<string | null>(null);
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

  const formLat = parseCoordInput(form.latInput);
  const formLng = parseCoordInput(form.lngInput);
  const formHasValidCoords = isValidCoordinates(formLat, formLng);
  const formMapsUrl = formHasValidCoords ? buildGoogleMapsUrl(formLat, formLng) : '';

  const formAreaEval = useMemo(
    () => evaluateServiceArea(form.area, deliveryAreas, form.pincode),
    [form.area, deliveryAreas, form.pincode],
  );

  const formConsistency = useMemo(
    () =>
      checkAddressGpsConsistency({
        area: form.area,
        city: form.city,
        latitude: formHasValidCoords ? formLat : null,
        longitude: formHasValidCoords ? formLng : null,
      }),
    [form.area, form.city, formHasValidCoords, formLat, formLng],
  );

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 4000);
  };

  const handleCheckCurrentLocation = async () => {
    setCurrentLocBusy(true);
    setCurrentLocError(null);
    setCurrentLocErrorMeta({});
    const res = await detectBrowserLocation();
    setCurrentLocBusy(false);
    if (!res.ok || res.latitude === undefined || res.longitude === undefined) {
      setCurrentLocError(res.errorMessage || 'Could not detect your current location.');
      setCurrentLocErrorMeta({ code: res.errorCode, embedded: res.isEmbeddedFrame });
      return;
    }
    setCurrentLoc({
      lat: res.latitude,
      lng: res.longitude,
      accuracyMeters: res.accuracyMeters,
    });
  };

  const openAddForm = () => {
    setIsNew(true);
    setForm({
      ...EMPTY_FORM,
      receiverName: user?.displayName || '',
      isDefault: addresses.length === 0,
    });
    setGpsError(null);
    setGpsInfo(null);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (addr: CustomerAddress) => {
    setIsNew(false);
    setForm({
      id: addr.id,
      receiverName: addr.receiverName,
      receiverMobile: addr.receiverMobile,
      alternateMobile: addr.alternateMobile || '',
      houseFlatNumber: addr.houseFlatNumber,
      streetRoad: addr.streetRoad,
      area: addr.area,
      city: addr.city,
      state: addr.state,
      pincode: addr.pincode,
      landmark: addr.landmark,
      latInput: isValidCoordinates(addr.latitude, addr.longitude) ? String(addr.latitude) : '',
      lngInput: isValidCoordinates(addr.latitude, addr.longitude) ? String(addr.longitude) : '',
      addressType: addr.addressType || 'home',
      isDefault: Boolean(addr.isDefault),
      locationConfirmed: Boolean(addr.locationConfirmed),
    });
    setGpsError(null);
    setGpsInfo(null);
    setFormError(null);
    setFormOpen(true);
  };

  const handleDetectDeliveryGps = async () => {
    setGpsBusy(true);
    setGpsError(null);
    setGpsErrorMeta({});
    setGpsInfo(null);
    const res = await detectBrowserLocation();
    setGpsBusy(false);
    if (!res.ok || res.latitude === undefined || res.longitude === undefined) {
      setGpsError(res.errorMessage || 'GPS location unavailable. Enter address manually.');
      setGpsErrorMeta({ code: res.errorCode, embedded: res.isEmbeddedFrame });
      return;
    }
    setForm((prev) => ({
      ...prev,
      latInput: String(res.latitude),
      lngInput: String(res.longitude),
      locationConfirmed: false,
    }));
    setGpsInfo(
      'Delivery location captured securely and stored privately in our database and delivery sheet.',
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);

    const hasPartialCoords =
      (form.latInput.trim() !== '' && form.lngInput.trim() === '') ||
      (form.latInput.trim() === '' && form.lngInput.trim() !== '');
    if (hasPartialCoords || (form.latInput.trim() !== '' && !formHasValidCoords)) {
      setFormError(
        'Captured location data looks incomplete. Please tap Clear Pin and detect your location again, or continue without GPS.',
      );
      return;
    }
    if (formHasValidCoords && !form.locationConfirmed) {
      setFormError('Please check the box to confirm your GPS delivery pin before saving.');
      return;
    }

    setSaving(true);
    try {
      await saveUserAddress(
        user.uid,
        {
          id: form.id,
          receiverName: form.receiverName,
          receiverMobile: form.receiverMobile,
          alternateMobile: form.alternateMobile,
          houseFlatNumber: form.houseFlatNumber,
          streetRoad: form.streetRoad,
          area: form.area,
          city: form.city,
          state: form.state,
          pincode: form.pincode,
          landmark: form.landmark,
          latitude: formHasValidCoords ? formLat : null,
          longitude: formHasValidCoords ? formLng : null,
          googleMapsUrl: formMapsUrl,
          addressType: form.addressType,
          isDefault: form.isDefault,
          locationConfirmed: form.locationConfirmed,
        },
        isNew,
        addresses,
      );
      await loadAddresses();
      setFormOpen(false);
      flashNotice(isNew ? 'New delivery address saved.' : 'Address updated successfully.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save address.');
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
      flashNotice('Saved address deleted.');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not delete address.');
    } finally {
      setBusyId(null);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-16 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#E6F4E8] dark:bg-[#14301E] text-[#0C831F] dark:text-[#4ADE80] mx-auto flex items-center justify-center">
          <MapPin className="w-7 h-7" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] dark:text-white mb-2">
            Sign in to manage addresses
          </h1>
          <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
            Save Home, Office, or family delivery addresses with optional GPS pins for fast checkout.
          </p>
        </div>
        <AuthErrorAlert error={authError} />
        <button
          type="button"
          disabled={signingIn}
          onClick={signIn}
          className="inline-flex items-center justify-center gap-3 px-6 h-11 bg-[#111827] dark:bg-[#0C831F] hover:bg-[#0C831F] dark:hover:bg-[#0A6E1A] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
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
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] dark:text-white tracking-tight">
            My Addresses
          </h1>
          <p className="text-xs sm:text-sm text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
            Save multiple delivery locations for yourself or family in Visakhapatnam.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cart.length > 0 && onProceedToCheckout && (
            <button
              type="button"
              onClick={onProceedToCheckout}
              className="px-4 h-10 bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] hover:border-[#0C831F] dark:hover:border-[#22C55E] text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] rounded-lg transition-colors cursor-pointer"
            >
              Go to Checkout
            </button>
          )}
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 px-4 h-10 bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add New Address</span>
          </button>
        </div>
      </div>

      {/* Proactive Location Off / Denied Notification */}
      {!locNoticeDismissed &&
        (geoPermissionStatus === 'denied' ||
          currentLocErrorMeta.code === 'denied' ||
          gpsErrorMeta.code === 'denied') && (
          <LocationPermissionNotice
            blockedByPreview={
              Boolean(currentLocErrorMeta.embedded || gpsErrorMeta.embedded || geoIsEmbedded)
            }
            message={gpsError || currentLocError || null}
            busy={currentLocBusy || gpsBusy}
            onEnable={formOpen ? handleDetectDeliveryGps : handleCheckCurrentLocation}
            onDismiss={() => setLocNoticeDismissed(true)}
            enableLabel="Enable Location"
          />
        )}

      {/* Separate Optional Current Location Panel (never overwrites delivery address) */}
      <div className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 retail-card-shadow">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] dark:bg-[#172554]/50 text-[#1D4ED8] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-bold text-[#111827] dark:text-white">
              Your Current Physical Location (Optional)
            </p>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] leading-relaxed">
              Ordering from another city like Hyderabad for parents in Visakhapatnam? Checking your GPS here never changes your saved delivery addresses.
            </p>
            {currentLoc && (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0C831F] dark:text-[#4ADE80] pt-0.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Current location detected (kept private and never shown on the website).</span>
              </p>
            )}
            {currentLocError && currentLocErrorMeta.code !== 'denied' && (
              <p className="text-xs pt-0.5 text-[#B91C1C] dark:text-[#FCA5A5]">{currentLocError}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          disabled={currentLocBusy}
          onClick={() => {
            setLocNoticeDismissed(false);
            void handleCheckCurrentLocation();
          }}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 rounded-lg border border-[#E5E7EB] dark:border-[#2C3E33] bg-[#F9FAFB] dark:bg-[#1A251F] hover:border-[#0C831F] dark:hover:border-[#22C55E] text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <LocateFixed className="w-3.5 h-3.5 text-[#0C831F] dark:text-[#4ADE80]" aria-hidden="true" />
          <span>
            {currentLocBusy
              ? 'Checking GPS...'
              : currentLocErrorMeta.code === 'denied' || geoPermissionStatus === 'denied'
                ? 'Enable Location'
                : currentLocError
                  ? 'Retry GPS'
                  : 'Check My Location'}
          </span>
        </button>
      </div>

      {notice && (
        <div className="p-3.5 bg-[#F0FDF4] dark:bg-[#14301E] border border-[#BBF7D0] dark:border-[#1E5631] rounded-xl text-sm text-[#166534] dark:text-[#86EFAC] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#0C831F] dark:text-[#4ADE80] shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loadError && (
        <div className="p-3.5 bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl text-sm text-[#991B1B] dark:text-[#FCA5A5] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Add / Edit Form */}
      {formOpen && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-[#131C17] border border-[#0C831F]/40 dark:border-[#22C55E]/40 rounded-2xl p-5 sm:p-6 space-y-5 retail-card-shadow"
        >
          <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#26352C] pb-3">
            <div>
              <h2 className="text-lg font-bold text-[#111827] dark:text-white">
                {isNew ? 'Add New Delivery Address' : 'Edit Saved Address'}
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                You can save any address here, including out-of-area locations. Delivery orders require an active Visakhapatnam area.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Close address form"
              className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827] dark:hover:text-white hover:bg-[#F3F4F6] dark:hover:bg-[#1A251F] cursor-pointer"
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

          {/* Label Selector */}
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
                    className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg text-xs font-semibold border capitalize transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#0C831F] text-white border-[#0C831F]'
                        : 'bg-[#F9FAFB] dark:bg-[#1A251F] text-[#374151] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2C3E33] hover:border-[#0C831F]'
                    }`}
                  >
                    <AddressTypeIcon type={type} />
                    <span>{type}</span>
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
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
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
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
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
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
              />
            </div>
          </div>

          {/* House / Street / Landmark */}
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
                placeholder="e.g., Flat 302, Green Park Apts"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
              />
            </div>

            <div>
              <label
                htmlFor="addr-landmark"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Landmark *
              </label>
              <input
                id="addr-landmark"
                type="text"
                required
                maxLength={120}
                value={form.landmark}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
                placeholder="e.g., Near Rythu Bazaar"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="addr-street"
              className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
            >
              Street / Road / Colony *
            </label>
            <input
              id="addr-street"
              type="text"
              required
              maxLength={220}
              value={form.streetRoad}
              onChange={(e) => setForm({ ...form, streetRoad: e.target.value })}
              placeholder="e.g., Main Road, Sector 4"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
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
              className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
            />

            {form.area.trim() !== '' && (
              <div
                className={`p-2.5 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2 border ${
                  formAreaEval.status === 'exact'
                    ? 'bg-[#F0FDF4] dark:bg-[#14301E] border-[#BBF7D0] dark:border-[#1E5631] text-[#166534] dark:text-[#86EFAC]'
                    : formAreaEval.status === 'fuzzy_suggestion'
                      ? 'bg-[#FFFBEB] dark:bg-[#451A03]/40 border-[#FDE68A] dark:border-[#92400E] text-[#92400E] dark:text-[#FCD34D]'
                      : 'bg-[#F9FAFB] dark:bg-[#1A251F] border-[#E5E7EB] dark:border-[#2C3E33] text-[#4B5563] dark:text-[#D1D5DB]'
                }`}
              >
                <span className="leading-snug">{formAreaEval.message}</span>
                {formAreaEval.status === 'fuzzy_suggestion' && formAreaEval.suggestedArea && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        area: formAreaEval.suggestedArea!.name,
                        city: formAreaEval.suggestedArea!.city || prev.city,
                        pincode: prev.pincode || formAreaEval.suggestedArea!.pincode || '',
                      }))
                    }
                    className="px-2.5 py-1 rounded-md bg-[#0C831F] text-white font-semibold cursor-pointer shrink-0"
                  >
                    Use &ldquo;{formAreaEval.suggestedArea.name}&rdquo;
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
                    formAreaEval.matchedArea?.id === area.id && formAreaEval.status === 'exact'
                      ? 'bg-[#0C831F] text-white border-[#0C831F]'
                      : 'bg-[#F9FAFB] dark:bg-[#1A251F] text-[#4B5563] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2C3E33] hover:border-[#0C831F]'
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
                City *
              </label>
              <input
                id="addr-city"
                type="text"
                required
                maxLength={80}
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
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
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
              />
            </div>
            <div>
              <label
                htmlFor="addr-pincode"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Pincode *
              </label>
              <input
                id="addr-pincode"
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={form.pincode}
                onChange={(e) =>
                  setForm({ ...form, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })
                }
                placeholder="e.g., 530017"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
              />
            </div>
          </div>

          {/* Delivery GPS Pin (Optional — coordinates hidden from website, stored privately in DB & Sheet) */}
          <div className="p-4 bg-[#F9FAFB] dark:bg-[#18231D] border border-[#E5E7EB] dark:border-[#26352C] rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#111827] dark:text-white">
                  Delivery Location Pin (Optional)
                </p>
                <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                  Tap Detect My Location only if you are at this delivery address. Exact coordinates are never shown on the website — they are stored privately in our database and delivery sheet only.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={gpsBusy}
                  onClick={() => {
                    setLocNoticeDismissed(false);
                    void handleDetectDeliveryGps();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {gpsBusy
                      ? 'Detecting...'
                      : formHasValidCoords
                        ? 'Update Location Pin'
                        : gpsErrorMeta.code === 'denied' || geoPermissionStatus === 'denied'
                          ? 'Enable Location'
                          : 'Detect My Location'}
                  </span>
                </button>
                {(form.latInput || form.lngInput) && (
                  <button
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({
                        ...prev,
                        latInput: '',
                        lngInput: '',
                        locationConfirmed: false,
                      }));
                      setGpsInfo(null);
                      setGpsError(null);
                      setGpsErrorMeta({});
                    }}
                    className="px-2.5 h-8 rounded-lg border border-[#E5E7EB] dark:border-[#2C3E33] text-xs font-medium text-[#4B5563] dark:text-[#D1D5DB] hover:text-[#DC2626] cursor-pointer"
                  >
                    Clear Pin
                  </button>
                )}
              </div>
            </div>

            {gpsInfo && !formHasValidCoords && (
              <p className="text-xs text-[#0C831F] dark:text-[#4ADE80] font-medium">{gpsInfo}</p>
            )}

            {gpsError && gpsErrorMeta.code !== 'denied' && (
              <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]">{gpsError}</p>
            )}

            {gpsErrorMeta.code === 'denied' && locNoticeDismissed && (
              <LocationPermissionNotice
                blockedByPreview={Boolean(gpsErrorMeta.embedded || geoIsEmbedded)}
                message={gpsError}
                busy={gpsBusy}
                onEnable={handleDetectDeliveryGps}
                enableLabel="Enable Location"
              />
            )}

            {formHasValidCoords && (
              <div className="space-y-2.5 pt-0.5">
                <div className="p-2.5 rounded-lg bg-[#F0FDF4] dark:bg-[#14301E] border border-[#BBF7D0] dark:border-[#1E5631] flex items-center gap-2 text-xs text-[#166534] dark:text-[#86EFAC] font-medium">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-[#0C831F] dark:text-[#4ADE80]" aria-hidden="true" />
                  <span>
                    Delivery location pin captured privately (hidden on website; saved directly to database &amp; delivery sheet).
                  </span>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.locationConfirmed}
                    onChange={(e) =>
                      setForm({ ...form, locationConfirmed: e.target.checked })
                    }
                    className="accent-[#0C831F]"
                  />
                  <span>I confirm this captured location matches the delivery address</span>
                </label>
              </div>
            )}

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
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-[#E5E7EB] cursor-pointer">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              className="accent-[#0C831F]"
            />
            <span>Set as my default delivery address</span>
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#E5E7EB] dark:border-[#26352C]">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 h-10 rounded-lg border border-[#E5E7EB] dark:border-[#2C3E33] text-xs font-semibold text-[#374151] dark:text-[#D1D5DB] hover:bg-[#F3F4F6] dark:hover:bg-[#1A251F] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 h-10 rounded-lg bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : isNew ? 'Save Address' : 'Update Address'}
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
              className="h-44 bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl animate-pulse"
            />
          ))}
        </div>
      ) : addresses.length === 0 ? (
        <div className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-10 text-center space-y-3">
          <MapPin className="w-10 h-10 text-[#9CA3AF] dark:text-[#6B7280] mx-auto" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#111827] dark:text-white">
            No saved addresses yet
          </h2>
          <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF] max-w-md mx-auto">
            Add your Home, Office, or family delivery location once for faster checkout and accurate delivery pinning.
          </p>
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 px-5 h-10 bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add First Address</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => {
            const areaEval = evaluateServiceArea(addr.area, deliveryAreas, addr.pincode);
            const hasCoords = isValidCoordinates(addr.latitude, addr.longitude);
            const fullText = formatAddressSummary({
              houseFlatNumber: addr.houseFlatNumber,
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
                className={`bg-white dark:bg-[#131C17] border rounded-2xl p-5 flex flex-col justify-between gap-4 retail-card-shadow ${
                  addr.isDefault
                    ? 'border-[#0C831F] dark:border-[#22C55E]'
                    : 'border-[#E5E7EB] dark:border-[#26352C]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide bg-[#F3F4F6] dark:bg-[#1A251F] text-[#111827] dark:text-[#F3F4F6]">
                        <AddressTypeIcon type={addr.addressType} />
                        <span>{addr.addressType}</span>
                      </span>
                      {addr.isDefault && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#DCFCE7] dark:bg-[#14301E] text-[#166534] dark:text-[#4ADE80]">
                          <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                          <span>Default</span>
                        </span>
                      )}
                      {areaEval.status === 'exact' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#ECFDF3] dark:bg-[#13261B] text-[#0C831F] dark:text-[#4ADE80]">
                          <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                          <span>Deliverable</span>
                        </span>
                      ) : areaEval.status === 'fuzzy_suggestion' ? (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#FFFBEB] dark:bg-[#451A03]/50 text-[#B45309] dark:text-[#FCD34D]">
                          Verify Area Spelling
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#FEF2F2] dark:bg-[#2C1616] text-[#991B1B] dark:text-[#FCA5A5]">
                          Outside Service Area
                        </span>
                      )}
                    </div>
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

                  {addr.locationMismatchWarning && (
                    <p className="text-[11px] font-medium text-[#B45309] dark:text-[#FCD34D] inline-flex items-start gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>Address and GPS pin may not match — review before ordering.</span>
                    </p>
                  )}

                  {hasCoords && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-0.5 text-[#0C831F] dark:text-[#4ADE80] font-medium">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Location pin saved privately</span>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#26352C] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    {!addr.isDefault && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSetDefault(addr.id)}
                        className="px-2.5 h-8 rounded-lg border border-[#E5E7EB] dark:border-[#2C3E33] hover:border-[#0C831F] text-[#111827] dark:text-[#F3F4F6] font-semibold cursor-pointer disabled:opacity-60"
                      >
                        Set Default
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditForm(addr)}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[#E5E7EB] dark:border-[#2C3E33] hover:border-[#0C831F] text-[#111827] dark:text-[#F3F4F6] font-semibold cursor-pointer disabled:opacity-60"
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
                        className="px-2 h-7 rounded-md border border-[#E5E7EB] dark:border-[#2C3E33] text-[11px] font-medium text-[#4B5563] dark:text-[#D1D5DB] cursor-pointer"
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

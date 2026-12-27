import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Clock,
  Edit3,
  Home,
  MapPin,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch, formatFriendlyFirestoreError, safeParseJson } from '../lib/firebase.ts';
import {
  deleteUserAddress,
  fetchUserAddresses,
  fetchUserProfile,
  placeVerifiedDirectOrder,
  saveUserAddress,
  saveUserProfile,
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
import {
  DELIVERY_SLOT_META,
  formatINR,
  resolveDeliverySlots,
} from '../lib/pricing.ts';
import type {
  AddressType,
  CheckoutFormInput,
  CustomerAddress,
  Order,
} from '../types/ahar.ts';
import { AddressMapPreview } from './AddressMapPreview.tsx';
import { AuthErrorAlert, GoogleMark } from './AuthModal.tsx';
import {
  DeliveryLocationPicker,
  type SelectedDeliveryLocation,
} from './DeliveryLocationPicker.tsx';

interface CheckoutViewProps {
  onBackToShop: () => void;
  onOrderConfirmed: (order: Order) => void;
  onOpenAddresses?: () => void;
}

function addressLabelText(type: AddressType): string {
  if (type === 'office') return 'Work';
  if (type === 'other') return 'Other';
  return 'Home';
}

function AddressTypeIcon({ type }: { type: AddressType }) {
  if (type === 'office') return <Briefcase className="w-3 h-3" aria-hidden="true" />;
  if (type === 'other') return <MapPin className="w-3 h-3" aria-hidden="true" />;
  return <Home className="w-3 h-3" aria-hidden="true" />;
}

export function CheckoutView({
  onBackToShop,
  onOrderConfirmed,
  onOpenAddresses,
}: CheckoutViewProps) {
  const {
    user,
    signingIn,
    authError,
    signIn,
    cart,
    cartTotalWeightKg,
    cartSubtotal,
    cartDeliveryCharge,
    cartFinalTotal,
    deliveryAreas,
    settings,
    preferredDeliverySlot,
    setPreferredDeliverySlot,
    clearCart,
    setConfirmedOrder,
  } = useStore();

  const activeAreas = useMemo(
    () => deliveryAreas.filter((a) => a.isActive),
    [deliveryAreas],
  );

  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [editingAddressId, setEditingAddressId] = useState<string>('');
  const [showLocationForm, setShowLocationForm] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [addressBusyId, setAddressBusyId] = useState<string | null>(null);
  const [addressNotice, setAddressNotice] = useState<string | null>(null);
  const [savingAddress, setSavingAddress] = useState(false);
  const [locationConfirmedStep, setLocationConfirmedStep] = useState(false);

  const [form, setForm] = useState<CheckoutFormInput>({
    customerName: '',
    mobileNumber: '',
    receiverName: '',
    receiverMobile: '',
    alternateMobile: '',
    addressType: 'home',
    deliveryArea: '',
    city: 'Visakhapatnam',
    state: 'Andhra Pradesh',
    pincode: '',
    fullAddress: '',
    flatNumber: '',
    buildingName: '',
    landmark: '',
    deliveryInstructions: '',
    formattedAddress: '',
    locationSource: 'manual',
    locationConfirmed: false,
  });

  const [deliveryCoords, setDeliveryCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [finalConfirmed, setFinalConfirmed] = useState(false);
  const [profileExists, setProfileExists] = useState(false);
  const [areaTouched, setAreaTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const clientRequestIdRef = useRef<string>('');
  const deliverySlots = useMemo(() => resolveDeliverySlots(settings), [settings]);

  const cartSignature = useMemo(
    () => cart.map((i) => `${i.key}:${i.units}`).join('|'),
    [cart],
  );

  useEffect(() => {
    clientRequestIdRef.current = '';
  }, [cartSignature]);

  const flashAddressNotice = (msg: string) => {
    setAddressNotice(msg);
    window.setTimeout(() => setAddressNotice(null), 4000);
  };

  const applySavedAddress = useCallback((addr: CustomerAddress, openEditor = false) => {
    setSelectedAddressId(addr.id);
    setEditingAddressId(openEditor ? addr.id : '');
    setShowLocationForm(openEditor);
    setAreaTouched(true);
    setLocationConfirmedStep(!openEditor);
    setFinalConfirmed(false);
    setErrorMsg(null);

    const hasCoords = isValidCoordinates(addr.latitude, addr.longitude);
    setDeliveryCoords(
      hasCoords ? { lat: addr.latitude as number, lng: addr.longitude as number } : null,
    );

    const summary =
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

    setForm((prev) => ({
      ...prev,
      selectedAddressId: addr.id,
      receiverName: addr.receiverName,
      receiverMobile: addr.receiverMobile,
      alternateMobile: addr.alternateMobile || '',
      addressType: addr.addressType || 'home',
      deliveryArea: addr.area,
      city: addr.city || 'Visakhapatnam',
      state: addr.state || 'Andhra Pradesh',
      pincode: addr.pincode || '',
      flatNumber: addr.houseFlatNumber,
      buildingName: addr.buildingName || '',
      fullAddress: addr.streetRoad,
      landmark: addr.landmark || '',
      deliveryInstructions: addr.deliveryInstructions || '',
      formattedAddress: summary,
      locationSource: 'saved_address',
      locationConfirmed: Boolean(addr.locationConfirmed),
    }));
  }, []);

  const refreshAddresses = useCallback(async (uid: string) => {
    const addrs = await fetchUserAddresses(uid);
    setSavedAddresses(addrs);
    return addrs;
  }, []);

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      customerName: prev.customerName || user.displayName || '',
    }));

    Promise.allSettled([fetchUserAddresses(user.uid), fetchUserProfile(user.uid)]).then(
      ([addrRes, profRes]) => {
        const profile = profRes.status === 'fulfilled' ? profRes.value : null;
        if (profile) {
          setProfileExists(true);
          setForm((prev) => ({
            ...prev,
            customerName: prev.customerName || profile.displayName || user.displayName || '',
            mobileNumber: prev.mobileNumber || profile.mobileNumber || '',
          }));
        }

        const addrs = addrRes.status === 'fulfilled' ? addrRes.value : [];
        setSavedAddresses(addrs);
        if (addrs.length > 0) {
          const def = addrs.find((a) => a.isDefault) || addrs[0];
          applySavedAddress(def, false);
          if (!profile?.mobileNumber) {
            setForm((prev) => ({
              ...prev,
              mobileNumber: prev.mobileNumber || def.receiverMobile || '',
            }));
          }
        } else if (profile) {
          setShowLocationForm(true);
          setForm((prev) => ({
            ...prev,
            receiverName: prev.receiverName || profile.displayName || user.displayName || '',
            receiverMobile: prev.receiverMobile || profile.mobileNumber || '',
            deliveryArea: prev.deliveryArea || profile.deliveryArea || '',
            fullAddress: prev.fullAddress || profile.fullAddress || '',
            flatNumber: prev.flatNumber || profile.flatNumber || '',
            landmark: prev.landmark || profile.landmark || '',
          }));
        } else {
          setShowLocationForm(true);
        }
      },
    );
  }, [user, applySavedAddress]);

  const hasValidCoords = Boolean(
    deliveryCoords && isValidCoordinates(deliveryCoords.lat, deliveryCoords.lng),
  );
  const mapsUrl = hasValidCoords
    ? buildGoogleMapsUrl(deliveryCoords!.lat, deliveryCoords!.lng)
    : '';

  const locationEval = useMemo(
    () =>
      evaluateServiceLocation({
        inputArea: form.deliveryArea,
        areas: deliveryAreas,
        inputPincode: form.pincode,
        latitude: hasValidCoords ? deliveryCoords!.lat : null,
        longitude: hasValidCoords ? deliveryCoords!.lng : null,
      }),
    [form.deliveryArea, deliveryAreas, form.pincode, hasValidCoords, deliveryCoords],
  );

  const consistency = useMemo(
    () =>
      checkAddressGpsConsistency({
        area: form.deliveryArea,
        city: form.city,
        latitude: hasValidCoords ? deliveryCoords!.lat : null,
        longitude: hasValidCoords ? deliveryCoords!.lng : null,
      }),
    [form.deliveryArea, form.city, hasValidCoords, deliveryCoords],
  );

  const areaSuggestions = useMemo(() => {
    const q = form.deliveryArea.trim().toLowerCase();
    if (!q) return activeAreas;
    return activeAreas.filter((a) => a.name.toLowerCase().includes(q));
  }, [form.deliveryArea, activeAreas]);

  const displayFormattedAddress = useMemo(() => {
    const constructed = formatAddressSummary({
      houseFlatNumber: form.flatNumber,
      buildingName: form.buildingName,
      streetRoad: form.fullAddress,
      landmark: form.landmark,
      area: form.deliveryArea,
      city: form.city,
      state: form.state,
      pincode: form.pincode,
    });
    return constructed || form.formattedAddress || '';
  }, [form]);

  const handlePickerLocationChange = useCallback((loc: SelectedDeliveryLocation) => {
    setDeliveryCoords({ lat: loc.latitude, lng: loc.longitude });
    setLocationConfirmedStep(false);
    setFinalConfirmed(false);
    setErrorMsg(null);

    const parsed = loc.parsedFields;
    setForm((prev) => ({
      ...prev,
      formattedAddress: loc.formattedAddress || prev.formattedAddress,
      flatNumber: parsed.houseFlatNumber || prev.flatNumber,
      buildingName: parsed.buildingName || prev.buildingName,
      fullAddress: parsed.streetRoad || prev.fullAddress,
      deliveryArea: parsed.area || prev.deliveryArea,
      city: parsed.city || prev.city || 'Visakhapatnam',
      state: parsed.state || prev.state || 'Andhra Pradesh',
      pincode: parsed.pincode || prev.pincode,
      locationSource: loc.source === 'gps' ? 'gps' : 'manual',
      locationConfirmed: false,
    }));
    if (parsed.area) {
      setAreaTouched(true);
    }
  }, []);

  const handleStartAddNewAddress = () => {
    setSelectedAddressId('');
    setEditingAddressId('');
    setShowLocationForm(true);
    setLocationConfirmedStep(false);
    setFinalConfirmed(false);
    setDeliveryCoords(null);
    setAreaTouched(false);
    setErrorMsg(null);
    setForm((prev) => ({
      ...prev,
      selectedAddressId: undefined,
      receiverName: prev.customerName || user?.displayName || '',
      receiverMobile: prev.mobileNumber || '',
      alternateMobile: '',
      addressType: 'home',
      deliveryArea: '',
      city: 'Visakhapatnam',
      state: 'Andhra Pradesh',
      pincode: '',
      fullAddress: '',
      flatNumber: '',
      buildingName: '',
      landmark: '',
      deliveryInstructions: '',
      formattedAddress: '',
      locationSource: 'manual',
      locationConfirmed: false,
    }));
  };

  const handleSetDefault = async (addrId: string) => {
    if (!user) return;
    setAddressBusyId(addrId);
    try {
      await setDefaultUserAddress(user.uid, addrId, savedAddresses);
      await refreshAddresses(user.uid);
      flashAddressNotice('Default delivery address updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update default address.');
    } finally {
      setAddressBusyId(null);
    }
  };

  const handleDeleteSavedAddress = async (addrId: string) => {
    if (!user) return;
    setAddressBusyId(addrId);
    try {
      await deleteUserAddress(user.uid, addrId, savedAddresses);
      const updated = await refreshAddresses(user.uid);
      setConfirmDeleteId(null);
      if (selectedAddressId === addrId) {
        if (updated.length > 0) {
          applySavedAddress(updated.find((a) => a.isDefault) || updated[0], false);
        } else {
          handleStartAddNewAddress();
        }
      }
      flashAddressNotice('Saved address deleted. Past orders remain unchanged.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete address.');
    } finally {
      setAddressBusyId(null);
    }
  };

  const validateAddressFields = (): string | null => {
    const receiverName = (form.receiverName || form.customerName).trim();
    const receiverMobile = (form.receiverMobile || form.mobileNumber).trim();
    if (receiverName.length < 2) {
      return 'Please enter the receiver name.';
    }
    const receiverDigits = receiverMobile.replace(/\D/g, '');
    if (receiverDigits.length < 10 || receiverDigits.length > 13) {
      return 'Please enter a valid 10-digit receiver mobile number.';
    }
    const alternateMobile = (form.alternateMobile || '').trim();
    if (alternateMobile) {
      const altDigits = alternateMobile.replace(/\D/g, '');
      if (
        altDigits.length < 10 ||
        altDigits.length > 13 ||
        !/^[0-9+\-\s]{10,15}$/.test(alternateMobile)
      ) {
        return 'Please enter a valid 10-digit alternative mobile number, or leave it blank.';
      }
    }
    if (!form.flatNumber.trim()) {
      return 'Please enter the house or flat number.';
    }
    if (form.fullAddress.trim().length < 3) {
      return 'Please enter the street or road name.';
    }
    if (!form.deliveryArea.trim()) {
      return 'Please select or enter a delivery area.';
    }
    if (locationEval.status === 'fuzzy_suggestion' && locationEval.suggestedArea) {
      return `Please confirm your delivery area spelling: tap "Use ${locationEval.suggestedArea.name}" below.`;
    }
    if (locationEval.status !== 'exact' || !locationEval.matchedArea) {
      return UNAVAILABLE_LOCATION_MESSAGE;
    }
    if (form.pincode && form.pincode.replace(/\D/g, '').length !== 6) {
      return 'Pincode must be 6 digits, or leave it blank.';
    }
    return null;
  };

  const handleConfirmAndSaveLocation = async () => {
    setAreaTouched(true);
    setErrorMsg(null);

    const err = validateAddressFields();
    if (err) {
      setErrorMsg(err);
      return;
    }

    const approvedArea = locationEval.matchedArea!;
    const finalFormatted = formatAddressSummary({
      houseFlatNumber: form.flatNumber.trim(),
      buildingName: (form.buildingName || '').trim(),
      streetRoad: form.fullAddress.trim(),
      landmark: form.landmark.trim(),
      area: approvedArea.name,
      city: (form.city || approvedArea.city || 'Visakhapatnam').trim(),
      state: (form.state || 'Andhra Pradesh').trim(),
      pincode: (form.pincode || approvedArea.pincode || '').replace(/\D/g, '').slice(0, 6),
    });

    if (user) {
      setSavingAddress(true);
      try {
        const isNew = !editingAddressId;
        const saved = await saveUserAddress(
          user.uid,
          {
            id: editingAddressId || '',
            receiverName: (form.receiverName || form.customerName).trim(),
            receiverMobile: (form.receiverMobile || form.mobileNumber).trim(),
            alternateMobile: (form.alternateMobile || '').trim(),
            houseFlatNumber: form.flatNumber.trim(),
            buildingName: (form.buildingName || '').trim(),
            streetRoad: form.fullAddress.trim(),
            area: approvedArea.name,
            city: (form.city || approvedArea.city || 'Visakhapatnam').trim(),
            state: (form.state || 'Andhra Pradesh').trim(),
            pincode: (form.pincode || approvedArea.pincode || '').replace(/\D/g, '').slice(0, 6),
            landmark: form.landmark.trim(),
            deliveryInstructions: (form.deliveryInstructions || '').trim(),
            formattedAddress: finalFormatted,
            latitude: hasValidCoords ? deliveryCoords!.lat : null,
            longitude: hasValidCoords ? deliveryCoords!.lng : null,
            googleMapsUrl: mapsUrl,
            addressType: (form.addressType || 'home') as AddressType,
            isDefault: isNew ? savedAddresses.length === 0 : Boolean(savedAddresses.find((a) => a.id === editingAddressId)?.isDefault),
            locationConfirmed: hasValidCoords,
          },
          isNew,
          savedAddresses,
        );
        await refreshAddresses(user.uid);
        setSelectedAddressId(saved.id);
        setEditingAddressId('');
        setShowLocationForm(false);
        setLocationConfirmedStep(true);
        setForm((prev) => ({
          ...prev,
          selectedAddressId: saved.id,
          deliveryArea: approvedArea.name,
          formattedAddress: finalFormatted,
          locationConfirmed: hasValidCoords,
          locationSource: hasValidCoords ? 'saved_address' : 'manual',
        }));
        flashAddressNotice(
          isNew
            ? 'Delivery location confirmed and saved to your account!'
            : 'Saved address updated! Existing orders remain unchanged.',
        );
      } catch (saveErr) {
        setErrorMsg(formatFriendlyFirestoreError(saveErr));
      } finally {
        setSavingAddress(false);
      }
    } else {
      setLocationConfirmedStep(true);
      setForm((prev) => ({
        ...prev,
        deliveryArea: approvedArea.name,
        formattedAddress: finalFormatted,
        locationConfirmed: hasValidCoords,
      }));
      flashAddressNotice('Delivery location confirmed! Sign in with Google to place your order.');
    }
  };

  const validateForm = (): string | null => {
    if (cart.length === 0) return 'Your cart is empty.';
    if (form.customerName.trim().length < 2) {
      return 'Please enter your customer name.';
    }
    const mobileDigits = form.mobileNumber.replace(/\D/g, '');
    if (mobileDigits.length < 10 || mobileDigits.length > 13) {
      return 'Please enter a valid 10-digit customer mobile number.';
    }
    const addressErr = validateAddressFields();
    if (addressErr) return addressErr;
    if (!finalConfirmed) {
      return 'Please tick the final delivery address confirmation checkbox before placing your order.';
    }
    return null;
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAreaTouched(true);
    setErrorMsg(null);

    const validationError = validateForm();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    if (!user) {
      setErrorMsg('Please sign in with Google above so we can save your order.');
      return;
    }
    if (!user.emailVerified) {
      setErrorMsg('Your Google account email is not verified yet. Please verify your email or sign in with a verified Google account to place your order.');
      return;
    }

    const approvedArea = locationEval.matchedArea!;
    const checkoutPayload: CheckoutFormInput = {
      ...form,
      customerName: form.customerName.trim(),
      mobileNumber: form.mobileNumber.trim(),
      receiverName: (form.receiverName || form.customerName).trim(),
      receiverMobile: (form.receiverMobile || form.mobileNumber).trim(),
      alternateMobile: (form.alternateMobile || '').trim(),
      selectedAddressId: selectedAddressId || undefined,
      addressType: (form.addressType || 'home') as AddressType,
      deliveryArea: approvedArea.name,
      city: (form.city || approvedArea.city || 'Visakhapatnam').trim(),
      state: (form.state || 'Andhra Pradesh').trim(),
      pincode: (form.pincode || approvedArea.pincode || '').replace(/\D/g, '').slice(0, 6),
      flatNumber: form.flatNumber.trim(),
      buildingName: (form.buildingName || '').trim(),
      fullAddress: form.fullAddress.trim(),
      landmark: form.landmark.trim(),
      deliveryInstructions: (form.deliveryInstructions || '').trim(),
      preferredDeliverySlot,
      formattedAddress: displayFormattedAddress,
      latitude: hasValidCoords ? deliveryCoords!.lat : null,
      longitude: hasValidCoords ? deliveryCoords!.lng : null,
      googleMapsUrl: hasValidCoords ? mapsUrl : '',
      locationSource:
        form.locationSource || (selectedAddressId ? 'saved_address' : 'manual'),
      locationConfirmed: hasValidCoords && Boolean(form.locationConfirmed || locationConfirmedStep),
      locationMismatchWarning: consistency.mismatch,
    };

    if (!clientRequestIdRef.current) {
      clientRequestIdRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
    const clientRequestId = clientRequestIdRef.current;

    setSubmitting(true);
    try {
      let confirmed: Order | null = null;
      let shouldFallbackToFirestore = false;

      try {
        const placeRes = await authFetch('/api/orders/place', {
          method: 'POST',
          body: JSON.stringify({
            clientRequestId,
            items: cart.map((item) => ({
              productId: item.productId,
              quantityLabel: item.quantityLabel,
              customGrams: item.weightGrams,
              units: item.units,
            })),
            customer: checkoutPayload,
          }),
        });

        const parsed = await safeParseJson<{
          placed?: boolean;
          order?: Order;
          error?: string;
        }>(placeRes);

        if (placeRes.ok && parsed.isJson && parsed.data?.placed && parsed.data.order) {
          confirmed = parsed.data.order;
        } else if (parsed.isJson && placeRes.status >= 400 && placeRes.status < 500) {
          throw new Error(parsed.data?.error || 'Unable to place your order.');
        } else {
          shouldFallbackToFirestore = true;
        }
      } catch (apiErr) {
        if (
          apiErr instanceof Error &&
          !apiErr.message.toLowerCase().includes('failed to fetch') &&
          !apiErr.message.toLowerCase().includes('networkerror') &&
          !apiErr.message.toLowerCase().includes('unexpected token') &&
          !apiErr.message.toLowerCase().includes('not valid json') &&
          !apiErr.message.toLowerCase().includes('server error')
        ) {
          throw apiErr;
        }
        shouldFallbackToFirestore = true;
      }

      if (!confirmed && shouldFallbackToFirestore) {
        confirmed = await placeVerifiedDirectOrder({
          uid: user.uid,
          userEmail: user.email || '',
          items: cart,
          customer: checkoutPayload,
        });
        if (confirmed?.id) {
          authFetch(`/api/orders/${confirmed.id}/sync-sheets-trigger`, {
            method: 'POST',
          }).catch(() => {});
        }
      }

      if (!confirmed) {
        throw new Error('Unable to place your order right now. Please try again.');
      }

      if (user.email) {
        saveUserProfile(
          user.uid,
          {
            displayName: checkoutPayload.customerName,
            email: user.email,
            mobileNumber: checkoutPayload.mobileNumber,
            deliveryArea: checkoutPayload.deliveryArea,
            fullAddress: checkoutPayload.fullAddress,
            flatNumber: checkoutPayload.flatNumber,
            landmark: checkoutPayload.landmark,
          },
          profileExists,
        ).catch(() => {});
      }

      clientRequestIdRef.current = '';
      setConfirmedOrder(confirmed);
      clearCart();
      onOrderConfirmed(confirmed);
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="text-3xl font-bold text-[#111827] dark:text-white mb-3 tracking-tight">
          Your cart is empty
        </h1>
        <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF] mb-6">
          Add fresh vegetables to proceed with your order.
        </p>
        <button
          type="button"
          onClick={onBackToShop}
          className="px-6 h-11 bg-[#1E4631] text-white text-sm font-semibold rounded-xl hover:bg-[#153323] cursor-pointer transition-colors"
        >
          Back to Catalog
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 pb-24">
      <button
        type="button"
        onClick={onBackToShop}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-white mb-6 cursor-pointer transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Shopping</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Delivery Location & Checkout Form */}
        <form
          onSubmit={handleCheckoutSubmit}
          className="lg:col-span-7 bg-white dark:bg-[#171E18] border border-[#DDD5C4] dark:border-[#2B362C] rounded-2xl p-5 sm:p-7 space-y-6 retail-card-shadow"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#2B5C3F] dark:text-[#E8C97E] mb-1">
                Express Checkout
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1C241E] dark:text-[#F3EFE6] tracking-[-0.02em]">
                Select &amp; confirm delivery
              </h1>
            </div>
            {user && onOpenAddresses && (
              <button
                type="button"
                onClick={onOpenAddresses}
                className="px-3.5 h-10 rounded-lg border border-[#D8D2C5] dark:border-[#2C3D34] hover:border-[#2B5C3F] text-xs font-semibold text-[#1E4631] dark:text-[#74B88B] cursor-pointer whitespace-nowrap"
              >
                Manage All Addresses
              </button>
            )}
          </div>

          {/* 6-Step Checkout Progress Strip */}
          {(() => {
            const customerOk =
              form.customerName.trim().length >= 2 &&
              form.mobileNumber.replace(/\D/g, '').length >= 10;
            const slotAndAreaOk = Boolean(preferredDeliverySlot) && locationEval.status === 'exact';
            const addressOk =
              form.flatNumber.trim().length >= 1 && form.fullAddress.trim().length >= 5;
            const steps = [
              { num: 1, label: 'Customer', done: customerOk },
              { num: 2, label: 'Slot & Area', done: slotAndAreaOk },
              { num: 3, label: 'Address', done: addressOk },
              { num: 4, label: 'Summary', done: cart.length > 0 },
              { num: 5, label: 'Payment', done: true },
              { num: 6, label: 'Confirm', done: finalConfirmed },
            ];
            return (
              <div
                aria-label="Checkout progress"
                className="grid grid-cols-3 sm:grid-cols-6 gap-2 py-2.5 border-y border-[#DDD5C4] dark:border-[#2B362C]"
              >
                {steps.map((step) => (
                  <div key={step.num} className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-full text-[10px] font-mono font-bold flex items-center justify-center shrink-0 transition-colors ${
                        step.done
                          ? 'bg-[#1E4631] dark:bg-[#2B5C3F] text-white'
                          : 'bg-[#EFEBE2] dark:bg-[#2B362C] text-[#5C6961] dark:text-[#98A89E]'
                      }`}
                    >
                      {step.num}
                    </span>
                    <span
                      className={`text-[11px] font-medium truncate ${
                        step.done
                          ? 'text-[#1C241E] dark:text-white'
                          : 'text-[#5C6961] dark:text-[#98A89E]'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* Preferred Evening Delivery Time Slot Selector */}
          <div className="p-4 bg-[#1E4631] dark:bg-[#111C16] border border-[#2B5C3F]/40 dark:border-[#284032] text-white rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-[#E8C97E] shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold leading-tight">
                    Choose Preferred Evening Slot ({settings.deliveryTimingLabel})
                  </p>
                  <p className="text-[11px] text-[#DCEAD7] mt-0.5">
                    Delivery charge: {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg (+{formatINR(settings.extraChargePerKg)}/kg extra)
                  </p>
                </div>
              </div>
            </div>

            <div
              className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              role="radiogroup"
              aria-label="Preferred evening delivery time slot"
            >
              {deliverySlots.map((slot) => {
                const active = preferredDeliverySlot === slot;
                const meta = DELIVERY_SLOT_META[slot];
                return (
                  <button
                    key={slot}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setPreferredDeliverySlot(slot)}
                    className={`min-h-[48px] px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2B5C3F] border-[#E8C97E] text-white shadow-sm'
                        : 'bg-white/8 border-white/15 text-white/85 hover:bg-white/14'
                    }`}
                  >
                    <span className="block text-xs font-mono font-semibold tabular-nums">
                      {slot}
                    </span>
                    <span className="block text-[10px] text-[#DCEAD7] mt-0.5">
                      {meta ? meta.label : 'Evening Delivery'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {!user && (
            <div className="p-4 bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                  <strong className="text-[#111827] dark:text-white block text-sm mb-0.5">
                    Sign in with Google to place your order
                  </strong>
                  Save delivery locations with map pins for one-click future checkouts.
                </div>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={signIn}
                  className="inline-flex items-center justify-center gap-2.5 px-4 h-10 bg-[#111827] dark:bg-[#1E4631] text-white text-xs font-semibold rounded-lg hover:bg-[#1E4631] dark:hover:bg-[#153323] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <span className="w-4 h-4 rounded-full bg-white flex items-center justify-center shrink-0">
                    <GoogleMark />
                  </span>
                  <span>{signingIn ? 'Opening Google...' : 'Continue with Google'}</span>
                </button>
              </div>
              <AuthErrorAlert error={authError} />
            </div>
          )}

          {addressNotice && (
            <div
              role="status"
              className="p-3.5 bg-[#ECE6D8] dark:bg-[#19261D] border border-[#BBF7D0] dark:border-[#1E5631] rounded-xl text-xs sm:text-sm text-[#166534] dark:text-[#86EFAC] flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B] shrink-0" />
              <span>{addressNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-4 bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl text-sm text-[#991B1B] dark:text-[#FCA5A5] flex items-start gap-2.5"
            >
              <AlertCircle className="w-5 h-5 text-[#DC2626] dark:text-[#F87171] shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Customer Account Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="checkout-name"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Your Name (Ordering Account) *
              </label>
              <input
                id="checkout-name"
                type="text"
                required
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                placeholder="e.g., Srinivas Rao"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-mobile"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Your Mobile (WhatsApp updates) *
              </label>
              <input
                id="checkout-mobile"
                type="tel"
                required
                value={form.mobileNumber}
                onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                placeholder="e.g., 9848012345"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
              />
            </div>
          </div>

          {/* Saved Addresses Section (Future Checkout One-Click Selection + CRUD) */}
          {user && savedAddresses.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#111827] dark:text-white">
                    Saved Delivery Addresses
                  </p>
                  <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                    Select a saved address with one click, edit it, or add a new location.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleStartAddNewAddress}
                  className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-[#ECE6D8] dark:bg-[#19261D] border border-[#BBF7D0] dark:border-[#1E5631] text-xs font-semibold text-[#1E4631] dark:text-[#74B88B] hover:bg-[#DCFCE7] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add New Address</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedAddresses.map((addr) => {
                  const selected = !showLocationForm && selectedAddressId === addr.id;
                  const ev = evaluateServiceLocation({
                    inputArea: addr.area,
                    areas: deliveryAreas,
                    inputPincode: addr.pincode,
                    latitude: addr.latitude,
                    longitude: addr.longitude,
                  });
                  const isDeleting = confirmDeleteId === addr.id;
                  const isBusy = addressBusyId === addr.id;

                  return (
                    <div
                      key={addr.id}
                      className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition-all ${
                        selected
                          ? 'bg-[#ECE6D8]/70 dark:bg-[#19261D]/70 border-[#1E4631] dark:border-[#74B88B] ring-1 ring-[#1E4631]/25'
                          : 'bg-[#F9FAFB] dark:bg-[#18231D] border-[#E5E7EB] dark:border-[#2B362C]'
                      }`}
                    >
                      <div className="space-y-2">
                        <AddressMapPreview
                          latitude={addr.latitude}
                          longitude={addr.longitude}
                          area={addr.area}
                          label={addressLabelText(addr.addressType)}
                          heightClass="h-20"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase text-[#111827] dark:text-white">
                            <AddressTypeIcon type={addr.addressType} />
                            <span>{addressLabelText(addr.addressType)}</span>
                            {addr.isDefault && (
                              <Star className="w-3 h-3 text-[#1E4631] dark:text-[#74B88B] fill-current ml-0.5" />
                            )}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              ev.status === 'exact'
                                ? 'bg-[#DCFCE7] dark:bg-[#19261D] text-[#166534] dark:text-[#74B88B]'
                                : 'bg-[#FEF2F2] dark:bg-[#2C1616] text-[#991B1B] dark:text-[#FCA5A5]'
                            }`}
                          >
                            {ev.status === 'exact' ? 'Deliverable' : 'Unavailable'}
                          </span>
                        </div>

                        <div>
                          <p className="text-xs font-bold text-[#111827] dark:text-white truncate">
                            {addr.receiverName}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                            {addr.receiverMobile}
                            {addr.alternateMobile ? ` · Alt: ${addr.alternateMobile}` : ''}
                          </p>
                          <p className="text-[11px] text-[#4B5563] dark:text-[#D1D5DB] line-clamp-2 mt-0.5 leading-snug">
                            {addr.formattedAddress ||
                              formatAddressSummary({
                                houseFlatNumber: addr.houseFlatNumber,
                                buildingName: addr.buildingName,
                                streetRoad: addr.streetRoad,
                                landmark: addr.landmark,
                                area: addr.area,
                                city: addr.city,
                                state: addr.state,
                                pincode: addr.pincode,
                              })}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#2B362C] space-y-1.5">
                        <button
                          type="button"
                          onClick={() => applySavedAddress(addr, false)}
                          className={`w-full h-8 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                            selected
                              ? 'bg-[#1E4631] text-white'
                              : 'bg-white dark:bg-[#171E18] border border-[#1E4631] text-[#1E4631] dark:text-[#74B88B] hover:bg-[#1E4631] hover:text-white'
                          }`}
                        >
                          {selected ? 'Selected for Delivery' : 'Select This Address'}
                        </button>

                        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => applySavedAddress(addr, true)}
                              className="inline-flex items-center gap-1 text-[#374151] dark:text-[#D1D5DB] hover:text-[#1E4631] font-semibold cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            {!addr.isDefault && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleSetDefault(addr.id)}
                                className="text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#1E4631] font-semibold cursor-pointer"
                              >
                                · Set Default
                              </button>
                            )}
                          </div>

                          {isDeleting ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeleteSavedAddress(addr.id)}
                                className="px-1.5 py-0.5 rounded bg-[#DC2626] text-white font-semibold cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-0.5 rounded border border-[#E5E7EB] dark:border-[#2B362C] text-[#4B5563] dark:text-[#D1D5DB] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(addr.id)}
                              className="inline-flex items-center gap-1 text-[#DC2626] dark:text-[#F87171] hover:underline font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Selected Location Summary Card (when a saved/confirmed address is chosen and editor is collapsed) */}
          {!showLocationForm && selectedAddressId && (
            <div className="p-4 rounded-2xl bg-[#ECE6D8]/60 dark:bg-[#19261D]/40 border border-[#BBF7D0] dark:border-[#1E5631] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4631] dark:text-[#74B88B]">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Delivering to {addressLabelText(form.addressType || 'home')} · {form.deliveryArea}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingAddressId(selectedAddressId);
                    setShowLocationForm(true);
                  }}
                  className="text-xs font-semibold text-[#1E4631] dark:text-[#74B88B] hover:underline cursor-pointer"
                >
                  Change / Adjust Pin
                </button>
              </div>
              <AddressMapPreview
                latitude={hasValidCoords ? deliveryCoords!.lat : null}
                longitude={hasValidCoords ? deliveryCoords!.lng : null}
                area={form.deliveryArea}
                label={addressLabelText(form.addressType || 'home')}
                heightClass="h-28"
              />
              <div className="space-y-1 text-xs text-[#374151] dark:text-[#D1D5DB]">
                <p className="font-semibold text-[#111827] dark:text-white">
                  {form.receiverName} · {form.receiverMobile}
                  {form.alternateMobile ? ` · Alt: ${form.alternateMobile}` : ''}
                </p>
                <p>{displayFormattedAddress}</p>
                {form.deliveryInstructions && (
                  <p className="text-[11px] text-[#4B5563] dark:text-[#9CA3AF]">
                    Instructions: {form.deliveryInstructions}
                  </p>
                )}
                {hasValidCoords && (
                  <p className="font-mono tabular-nums text-[11px] text-[#4B5563] dark:text-[#9CA3AF] pt-0.5">
                    Lat: {deliveryCoords!.lat.toFixed(6)} · Lng: {deliveryCoords!.lng.toFixed(6)}
                  </p>
                )}
              </div>
              {locationEval.status !== 'exact' && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] text-xs font-semibold text-[#991B1B] dark:text-[#FCA5A5] flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{UNAVAILABLE_LOCATION_MESSAGE}</span>
                </div>
              )}
            </div>
          )}

          {/* Rapido-Style Interactive Location Picker + Full Address Details Form */}
          {showLocationForm && (
            <div className="space-y-5 pt-1">
              <DeliveryLocationPicker
                deliveryAreas={deliveryAreas}
                latitude={hasValidCoords ? deliveryCoords!.lat : null}
                longitude={hasValidCoords ? deliveryCoords!.lng : null}
                selectedAddressText={displayFormattedAddress}
                onLocationChange={handlePickerLocationChange}
                isLocationConfirmed={locationConfirmedStep}
                confirmButtonLabel={
                  savingAddress ? 'Saving Location...' : 'Confirm Delivery Location'
                }
                onConfirmLocation={() => {
                  void handleConfirmAndSaveLocation();
                }}
              />

              {/* Receiver Contact Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="checkout-receiver-name"
                    className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
                  >
                    Receiver Name *
                  </label>
                  <input
                    id="checkout-receiver-name"
                    type="text"
                    value={form.receiverName || ''}
                    onChange={(e) => {
                      setForm({ ...form, receiverName: e.target.value });
                      setLocationConfirmedStep(false);
                      setFinalConfirmed(false);
                    }}
                    placeholder="Same as your name if blank"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-receiver-mobile"
                    className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
                  >
                    Receiver Mobile *
                  </label>
                  <input
                    id="checkout-receiver-mobile"
                    type="tel"
                    value={form.receiverMobile || ''}
                    onChange={(e) => {
                      setForm({ ...form, receiverMobile: e.target.value });
                      setLocationConfirmedStep(false);
                      setFinalConfirmed(false);
                    }}
                    placeholder="Same as your mobile if blank"
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-alternate-mobile"
                    className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
                  >
                    Alternative Mobile Number{' '}
                    <span className="font-normal text-[#6B7280] dark:text-[#9CA3AF]">(Optional)</span>
                  </label>
                  <input
                    id="checkout-alternate-mobile"
                    type="tel"
                    maxLength={15}
                    value={form.alternateMobile || ''}
                    onChange={(e) => {
                      setForm({ ...form, alternateMobile: e.target.value });
                      setLocationConfirmedStep(false);
                      setFinalConfirmed(false);
                    }}
                    placeholder="e.g., 9123456789 (backup number for delivery calls)"
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
                  />
                </div>
              </div>

              {/* Address Label Selector (Home / Work / Other) */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]">
                  Address Label *
                </span>
                <div className="flex flex-wrap gap-2">
                  {(['home', 'office', 'other'] as AddressType[]).map((type) => {
                    const active = (form.addressType || 'home') === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => {
                          setForm({ ...form, addressType: type });
                          setLocationConfirmedStep(false);
                        }}
                        className={`inline-flex items-center gap-1.5 px-4 h-9 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                          active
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

              {/* House/Flat & Building Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="checkout-flat"
                    className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
                  >
                    House / Flat Number *
                  </label>
                  <input
                    id="checkout-flat"
                    type="text"
                    required
                    value={form.flatNumber}
                    onChange={(e) => {
                      setForm({ ...form, flatNumber: e.target.value });
                      setLocationConfirmedStep(false);
                      setFinalConfirmed(false);
                    }}
                    placeholder="e.g., Flat 302, D.No 12-4"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-building"
                    className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
                  >
                    Building Name{' '}
                    <span className="font-normal text-[#6B7280] dark:text-[#9CA3AF]">(Optional)</span>
                  </label>
                  <input
                    id="checkout-building"
                    type="text"
                    value={form.buildingName || ''}
                    onChange={(e) => {
                      setForm({ ...form, buildingName: e.target.value });
                      setLocationConfirmedStep(false);
                      setFinalConfirmed(false);
                    }}
                    placeholder="e.g., Green Park Apartments"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
                  />
                </div>
              </div>

              {/* Street / Road */}
              <div>
                <label
                  htmlFor="checkout-address"
                  className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
                >
                  Street / Road *
                </label>
                <input
                  id="checkout-address"
                  type="text"
                  required
                  value={form.fullAddress}
                  onChange={(e) => {
                    setForm({ ...form, fullAddress: e.target.value });
                    setLocationConfirmedStep(false);
                    setFinalConfirmed(false);
                  }}
                  placeholder="Street name, sector, colony details"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
                />
              </div>

              {/* Area + Coordinate-Based Serviceability Validation */}
              <div className="space-y-2.5">
                <label
                  htmlFor="checkout-area"
                  className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]"
                >
                  Area / Neighborhood *
                </label>
                <input
                  id="checkout-area"
                  type="text"
                  required
                  value={form.deliveryArea}
                  onChange={(e) => {
                    setForm({ ...form, deliveryArea: e.target.value });
                    setAreaTouched(true);
                    setLocationConfirmedStep(false);
                    setFinalConfirmed(false);
                  }}
                  onBlur={() => setAreaTouched(true)}
                  placeholder="Auto-filled from map or select an active area below"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
                />

                {(areaTouched && form.deliveryArea.trim() !== '') || hasValidCoords ? (
                  <div
                    className={`p-3 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2 border ${
                      locationEval.status === 'exact'
                        ? 'bg-[#ECE6D8] dark:bg-[#19261D] border-[#BBF7D0] dark:border-[#1E5631] text-[#166534] dark:text-[#74B88B]'
                        : locationEval.status === 'fuzzy_suggestion'
                          ? 'bg-[#FFFBEB] dark:bg-[#451A03]/40 border-[#FDE68A] dark:border-[#92400E] text-[#92400E] dark:text-[#FCD34D]'
                          : 'bg-[#FEF2F2] dark:bg-[#2C1616] border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5]'
                    }`}
                  >
                    <span className="inline-flex items-start gap-1.5 font-medium">
                      {locationEval.status === 'exact' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span>
                        {locationEval.status === 'exact'
                          ? locationEval.message
                          : locationEval.status === 'fuzzy_suggestion'
                            ? locationEval.message
                            : UNAVAILABLE_LOCATION_MESSAGE}
                      </span>
                    </span>
                    {locationEval.status === 'fuzzy_suggestion' && locationEval.suggestedArea && (
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({
                            ...prev,
                            deliveryArea: locationEval.suggestedArea!.name,
                            city: locationEval.suggestedArea!.city || prev.city,
                            pincode: prev.pincode || locationEval.suggestedArea!.pincode || '',
                          }));
                          setLocationConfirmedStep(false);
                          setFinalConfirmed(false);
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#1E4631] text-white text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        Use {locationEval.suggestedArea.name}
                      </button>
                    )}
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {(areaSuggestions.length > 0 ? areaSuggestions : activeAreas).map((area) => {
                    const selected =
                      locationEval.status === 'exact' && locationEval.matchedArea?.id === area.id;
                    return (
                      <button
                        key={area.id}
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({
                            ...prev,
                            deliveryArea: area.name,
                            city: area.city || prev.city,
                            pincode: prev.pincode || area.pincode || '',
                          }));
                          setAreaTouched(true);
                          setLocationConfirmedStep(false);
                          setFinalConfirmed(false);
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#1E4631] text-white border-[#1E4631]'
                            : 'bg-[#F9FAFB] dark:bg-[#1C241E] text-[#4B5563] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631]'
                        }`}
                      >
                        {area.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* City / Town / State / Pincode */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="checkout-city"
                    className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
                  >
                    City / Town
                  </label>
                  <input
                    id="checkout-city"
                    type="text"
                    value={form.city || ''}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="checkout-state"
                    className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
                  >
                    State
                  </label>
                  <input
                    id="checkout-state"
                    type="text"
                    value={form.state || ''}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="checkout-pincode"
                    className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
                  >
                    Pincode <span className="font-normal text-[#6B7280]">(Optional)</span>
                  </label>
                  <input
                    id="checkout-pincode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={form.pincode || ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        pincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                      })
                    }
                    placeholder="530017"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
                  />
                </div>
              </div>

              {/* Landmark & Additional Delivery Instructions (Both Optional) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="checkout-landmark"
                    className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
                  >
                    Nearby Landmark{' '}
                    <span className="font-normal text-[#6B7280] dark:text-[#9CA3AF]">(Optional)</span>
                  </label>
                  <input
                    id="checkout-landmark"
                    type="text"
                    value={form.landmark}
                    onChange={(e) => {
                      setForm({ ...form, landmark: e.target.value });
                      setLocationConfirmedStep(false);
                      setFinalConfirmed(false);
                    }}
                    placeholder="e.g., Near Rythu Bazaar"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-instructions"
                    className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
                  >
                    Additional Delivery Instructions{' '}
                    <span className="font-normal text-[#6B7280] dark:text-[#9CA3AF]">(Optional)</span>
                  </label>
                  <input
                    id="checkout-instructions"
                    type="text"
                    value={form.deliveryInstructions || ''}
                    onChange={(e) =>
                      setForm({ ...form, deliveryInstructions: e.target.value })
                    }
                    placeholder="e.g., Ring doorbell once or leave at gate"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631]"
                  />
                </div>
              </div>

              {consistency.mismatch && (
                <div
                  role="alert"
                  className="p-3 bg-[#FFFBEB] dark:bg-[#451A03]/45 border border-[#FDE68A] dark:border-[#92400E] rounded-lg text-xs text-[#92400E] dark:text-[#FCD34D] flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    {consistency.message}
                    {consistency.distanceKm ? ` (Pin is ~${consistency.distanceKm} km away.)` : ''}
                  </span>
                </div>
              )}

              {/* Selected Address Preview & Prominent Confirm Delivery Location CTA */}
              <div className="p-4 rounded-xl bg-[#F9FAFB] dark:bg-[#18231D] border border-[#E5E7EB] dark:border-[#2B362C] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <div className="sm:col-span-5">
                    <AddressMapPreview
                      latitude={hasValidCoords ? deliveryCoords!.lat : null}
                      longitude={hasValidCoords ? deliveryCoords!.lng : null}
                      area={form.deliveryArea}
                      label={addressLabelText(form.addressType || 'home')}
                      heightClass="h-24"
                    />
                  </div>
                  <div className="sm:col-span-7 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold uppercase tracking-wider text-[10.5px] text-[#5C6961] dark:text-[#98A89E]">
                        Selected Delivery Preview
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                          hasValidCoords
                            ? 'bg-[#ECE6D8] dark:bg-[#19261D] border-[#B6DEC0] dark:border-[#245335] text-[#1E4631] dark:text-[#74B88B]'
                            : locationEval.status === 'exact'
                              ? 'bg-[#FEF9EC] dark:bg-[#3A2B0E]/60 border-[#F2DC9B] dark:border-[#85621E] text-[#8A6112] dark:text-[#FCD34D]'
                              : 'bg-[#F3EFE6] dark:bg-[#2B362C] border-[#DDD5C4] dark:border-[#34463C] text-[#5C6961] dark:text-[#98A89E]'
                        }`}
                      >
                        {hasValidCoords
                          ? 'Exact Delivery Pin Confirmed'
                          : locationEval.status === 'exact'
                            ? 'Area Eligible (No Map Pin)'
                            : 'Select Active Area'}
                      </span>
                    </div>
                    <p className="font-semibold text-[#1C241E] dark:text-white leading-snug">
                      {displayFormattedAddress || 'Fill address details or select a location on the map'}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5 font-mono tabular-nums text-[11px] text-[#5C6961] dark:text-[#98A89E]">
                      <span>
                        Lat: {hasValidCoords ? deliveryCoords!.lat.toFixed(6) : '—'}
                      </span>
                      <span>
                        Lng: {hasValidCoords ? deliveryCoords!.lng.toFixed(6) : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={savingAddress}
                  onClick={() => void handleConfirmAndSaveLocation()}
                  className="w-full h-11 rounded-xl bg-[#111827] dark:bg-[#1E4631] hover:bg-[#1E4631] dark:hover:bg-[#153323] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {savingAddress
                      ? 'Saving Address...'
                      : user
                        ? editingAddressId
                          ? 'Confirm & Update Saved Location'
                          : 'Confirm Delivery Location'
                        : 'Confirm Delivery Location'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Mandatory Final Order Address Snapshot Confirmation */}
          <label className="p-3.5 rounded-xl bg-[#ECE6D8] dark:bg-[#19261D] border border-[#BBF7D0] dark:border-[#1E5631] flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={finalConfirmed}
              onChange={(e) => setFinalConfirmed(e.target.checked)}
              className="mt-0.5 accent-[#1E4631]"
            />
            <span className="text-xs text-[#111827] dark:text-[#F3F4F6] leading-relaxed">
              <strong>I confirm this delivery address is accurate.</strong> A permanent snapshot of this address{hasValidCoords ? ' and coordinates' : ''} will be saved with this order so future address edits never change it.
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 px-6 bg-[#1E4631] dark:bg-[#2B5C3F] text-white text-sm font-semibold rounded-xl hover:bg-[#153323] dark:hover:bg-[#214931] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 min-h-[48px]"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>
              {submitting
                ? 'Placing Your Order...'
                : `Place Order · ${formatINR(cartFinalTotal)}`}
            </span>
          </button>
        </form>

        {/* Right: Sticky Order Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-white dark:bg-[#171E18] border border-[#DDD5C4] dark:border-[#2B362C] rounded-2xl p-6 sm:p-8 space-y-5 retail-card-shadow">
          <div className="flex items-center justify-between border-b border-[#DDD5C4] dark:border-[#2B362C] pb-4">
            <h2 className="text-lg font-bold text-[#1C241E] dark:text-white">
              Order Summary
            </h2>
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
              {cart.length} items · {cartTotalWeightKg} kg
            </span>
          </div>

          <ul className="divide-y divide-[#E5E7EB] dark:divide-[#2B362C] max-h-80 overflow-y-auto pr-1">
            {cart.map((item) => (
              <li
                key={item.key}
                className="py-3 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[#111827] dark:text-[#F3F4F6] truncate">
                    {item.productName}
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    {item.quantityLabel} × {item.units}
                  </p>
                </div>
                <span className="font-semibold text-[#111827] dark:text-white tabular-nums shrink-0">
                  {formatINR(item.unitPrice * item.units)}
                </span>
              </li>
            ))}
          </ul>

          {/* Flat Delivery Weight Meter */}
          {(() => {
            const limitKg = settings.baseWeightLimitKg || 5;
            const ratio = Math.min(100, Math.round((cartTotalWeightKg / limitKg) * 100));
            const remainingKg = Math.max(0, Number((limitKg - cartTotalWeightKg).toFixed(2)));
            const isOverLimit = cartTotalWeightKg > limitKg;
            return (
              <div className="p-3 bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium">
                  <span className="text-[#4B5563] dark:text-[#D1D5DB]">
                    {isOverLimit
                      ? `Above ${limitKg} kg (+${formatINR(settings.extraChargePerKg)}/kg extra)`
                      : remainingKg > 0
                        ? `Add ${remainingKg} kg more at same ${formatINR(settings.baseCharge)} flat fee`
                        : `Right at the ${limitKg} kg flat delivery sweet spot`}
                  </span>
                  <span className="tabular-nums font-semibold text-[#1E4631] dark:text-[#74B88B]">
                    {cartTotalWeightKg}/{limitKg} kg
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] dark:bg-[#2B362C] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isOverLimit ? 'bg-[#F59E0B]' : 'bg-[#1E4631] dark:bg-[#74B88B]'
                    }`}
                    style={{ width: `${ratio}%` }}
                  />
                </div>
              </div>
            );
          })()}

          <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#2B362C] space-y-2.5 text-sm">
            <div className="flex justify-between text-[#4B5563] dark:text-[#9CA3AF]">
              <span>Items Subtotal</span>
              <span className="font-medium tabular-nums text-[#111827] dark:text-[#F3F4F6]">
                {formatINR(cartSubtotal)}
              </span>
            </div>
            <div className="flex justify-between items-start gap-2 text-[#4B5563] dark:text-[#9CA3AF]">
              <span>Delivery &amp; Handling ({cartTotalWeightKg} kg)</span>
              <span className="font-medium tabular-nums text-[#111827] dark:text-[#F3F4F6] text-right shrink-0">
                {formatINR(cartDeliveryCharge)}
              </span>
            </div>
            <div className="flex justify-between gap-3 text-[#4F5D55] dark:text-[#98A89E]">
              <span>Delivery Slot</span>
              <span className="font-mono font-semibold text-[#2B5C3F] dark:text-[#E8C97E] text-right text-xs">
                {settings.deliveryTimingLabel} · {preferredDeliverySlot}
              </span>
            </div>
            <div className="flex justify-between gap-3 text-[#4F5D55] dark:text-[#98A89E]">
              <span>Payment Method</span>
              <span className="font-semibold text-[#1C241E] dark:text-white text-right text-xs">
                Pay on Delivery (Cash / UPI)
              </span>
            </div>
            <div className="pt-3 border-t border-[#DDD5C4] dark:border-[#2B362C] flex justify-between items-baseline font-bold text-[#1C241E] dark:text-white">
              <span>Total Amount</span>
              <span className="text-xl font-mono tabular-nums">
                {formatINR(cartFinalTotal)}
              </span>
            </div>
          </div>

          <div className="p-3.5 bg-[#F2F5F0] dark:bg-[#13221A] border border-[#D4E1D6] dark:border-[#233E2F] rounded-xl text-xs text-[#4F5D55] dark:text-[#C5D4CA] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#2B5C3F] dark:text-[#74B88B] shrink-0 mt-0.5" />
            <span>
              Your order total, service-area coordinates, evening slot, and permanent address snapshot are verified before saving. Payment is collected on delivery.
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}

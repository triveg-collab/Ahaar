import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch, safeParseJson } from '../lib/firebase.ts';
import {
  fetchUserProfile,
  placeVerifiedDirectOrder,
  saveUserProfile,
} from '../lib/firestoreStore.ts';
import { findApprovedDeliveryArea, formatINR } from '../lib/pricing.ts';
import type { CheckoutFormInput, Order } from '../types/ahar.ts';
import { AuthErrorAlert, GoogleMark } from './AuthModal.tsx';

interface CheckoutViewProps {
  onBackToShop: () => void;
  onOrderConfirmed: (order: Order) => void;
}

export function CheckoutView({ onBackToShop, onOrderConfirmed }: CheckoutViewProps) {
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
    clearCart,
    setConfirmedOrder,
  } = useStore();

  const activeAreas = useMemo(
    () => deliveryAreas.filter((a) => a.isActive),
    [deliveryAreas],
  );

  const [form, setForm] = useState<CheckoutFormInput>({
    customerName: '',
    mobileNumber: '',
    deliveryArea: '',
    fullAddress: '',
    flatNumber: '',
    landmark: '',
    deliveryInstructions: '',
  });
  const [profileExists, setProfileExists] = useState(false);
  const [areaTouched, setAreaTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      customerName: prev.customerName || user.displayName || '',
    }));
    fetchUserProfile(user.uid)
      .then((profile) => {
        if (!profile) return;
        setProfileExists(true);
        setForm((prev) => ({
          customerName: prev.customerName || profile.displayName || user.displayName || '',
          mobileNumber: prev.mobileNumber || profile.mobileNumber || '',
          deliveryArea: prev.deliveryArea || profile.deliveryArea || '',
          fullAddress: prev.fullAddress || profile.fullAddress || '',
          flatNumber: prev.flatNumber || profile.flatNumber || '',
          landmark: prev.landmark || profile.landmark || '',
          deliveryInstructions: prev.deliveryInstructions || '',
        }));
      })
      .catch(() => {});
  }, [user]);

  const approvedAreaMatch = useMemo(
    () => findApprovedDeliveryArea(form.deliveryArea, deliveryAreas),
    [form.deliveryArea, deliveryAreas],
  );

  const areaSuggestions = useMemo(() => {
    const q = form.deliveryArea.trim().toLowerCase();
    if (!q) return activeAreas;
    return activeAreas.filter((a) => a.name.toLowerCase().includes(q));
  }, [form.deliveryArea, activeAreas]);

  const validateForm = (): string | null => {
    if (cart.length === 0) return 'Your cart is empty.';
    if (form.customerName.trim().length < 2) {
      return 'Please enter your full name.';
    }
    const digits = form.mobileNumber.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) {
      return 'Please enter a valid 10-digit mobile number.';
    }
    if (!approvedAreaMatch) {
      return `We currently deliver only to our ${activeAreas.length} approved Visakhapatnam neighborhoods. "${form.deliveryArea || 'This location'}" is outside our serviceable area.`;
    }
    if (!form.flatNumber.trim()) {
      return 'Please enter your flat or house number.';
    }
    if (form.fullAddress.trim().length < 5) {
      return 'Please enter your complete street address.';
    }
    if (!form.landmark.trim()) {
      return 'Please enter a nearby landmark.';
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

    setSubmitting(true);
    try {
      const clientRequestId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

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
            customer: {
              ...form,
              deliveryArea: approvedAreaMatch!.name,
            },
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
          // Real validation / auth error from server — show directly to customer
          throw new Error(parsed.data?.error || 'Unable to place your order.');
        } else {
          // Serverless crash / non-JSON (e.g. Vercel FUNCTION_INVOCATION_FAILED) / 5xx — use direct Firestore path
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
          customer: {
            ...form,
            deliveryArea: approvedAreaMatch!.name,
          },
        });
      }

      if (!confirmed) {
        throw new Error('Unable to place your order right now. Please try again.');
      }

      if (user.email) {
        saveUserProfile(
          user.uid,
          {
            displayName: form.customerName.trim(),
            email: user.email,
            mobileNumber: form.mobileNumber.trim(),
            deliveryArea: approvedAreaMatch?.name || form.deliveryArea.trim(),
            fullAddress: form.fullAddress.trim(),
            flatNumber: form.flatNumber.trim(),
            landmark: form.landmark.trim(),
          },
          profileExists,
        ).catch(() => {});
      }

      setConfirmedOrder(confirmed);
      clearCart();
      onOrderConfirmed(confirmed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Order submission failed. Please try again.',
      );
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
          className="px-6 h-11 bg-[#0C831F] text-white text-sm font-semibold rounded-xl hover:bg-[#0A6E1A] cursor-pointer transition-colors"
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
        {/* Left: Delivery Details Form */}
        <form
          onSubmit={handleCheckoutSubmit}
          className="lg:col-span-7 bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-6 sm:p-8 space-y-6 retail-card-shadow"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#0C831F] dark:text-[#4ADE80] mb-1">
              Delivery Details
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] dark:text-white tracking-tight">
              Confirm your delivery address
            </h1>
            {profileExists && (
              <p className="text-xs text-[#0C831F] dark:text-[#4ADE80] mt-1.5 flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Saved address pre-filled from your last order — edit anything anytime.</span>
              </p>
            )}
          </div>

          {/* Delivery Timing Banner */}
          <div className="p-4 bg-[#111827] dark:bg-[#0C1410] border border-transparent dark:border-[#26352C] text-white rounded-xl flex items-center gap-3.5">
            <Clock className="w-5 h-5 text-[#4ADE80] shrink-0" aria-hidden="true" />
            <div className="text-sm">
              <span className="font-semibold block">
                {settings.deliveryTimingLabel} ·{' '}
                <span className="font-mono tabular-nums text-[#86EFAC]">
                  {settings.deliveryWindow}
                </span>
              </span>
              <span className="text-white/80 block text-xs mt-0.5">
                Delivery charge: {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg (+{formatINR(settings.extraChargePerKg)}/kg extra)
              </span>
            </div>
          </div>

          {!user && (
            <div className="p-4 bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#26352C] rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                  <strong className="text-[#111827] dark:text-white block text-sm mb-0.5">
                    Sign in with Google to place your order
                  </strong>
                  Save your address and track your delivery slot inside My Orders.
                </div>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={signIn}
                  className="inline-flex items-center justify-center gap-2.5 px-4 h-10 bg-[#111827] dark:bg-[#0C831F] text-white text-xs font-semibold rounded-lg hover:bg-[#0C831F] dark:hover:bg-[#0A6E1A] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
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

          {errorMsg && (
            <div
              role="alert"
              className="p-4 bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl text-sm text-[#991B1B] dark:text-[#FCA5A5] flex items-start gap-2.5"
            >
              <AlertCircle className="w-5 h-5 text-[#DC2626] dark:text-[#F87171] shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="checkout-name"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Customer Name *
              </label>
              <input
                id="checkout-name"
                type="text"
                required
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                placeholder="e.g., Srinivas Rao"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#26352C] rounded-lg text-[#111827] dark:text-white placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-mobile"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Mobile Number (for WhatsApp updates) *
              </label>
              <input
                id="checkout-mobile"
                type="tel"
                required
                value={form.mobileNumber}
                onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                placeholder="e.g., 9848012345"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#26352C] rounded-lg text-[#111827] dark:text-white placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
              />
            </div>
          </div>

          {/* Delivery Area Strict Approved Checker */}
          <div className="space-y-2.5">
            <label
              htmlFor="checkout-area"
              className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6]"
            >
              Delivery Area (Approved Visakhapatnam Neighborhoods Only) *
            </label>
            <input
              id="checkout-area"
              type="text"
              required
              value={form.deliveryArea}
              onChange={(e) => {
                setForm({ ...form, deliveryArea: e.target.value });
                setAreaTouched(true);
              }}
              onBlur={() => setAreaTouched(true)}
              placeholder="Type or click one of the approved areas below"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#26352C] rounded-lg text-[#111827] dark:text-white placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
            />

            {areaTouched &&
              form.deliveryArea.trim() !== '' &&
              (approvedAreaMatch ? (
                <p className="text-xs text-[#0C831F] dark:text-[#4ADE80] flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Serviceable: {approvedAreaMatch.name} ({approvedAreaMatch.pincode || 'Visakhapatnam'})
                  </span>
                </p>
              ) : (
                <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] flex items-start gap-1.5 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    &ldquo;{form.deliveryArea}&rdquo; is not an approved AHAAR delivery area. Please select an exact matching area below to proceed.
                  </span>
                </p>
              ))}

            <div className="flex flex-wrap gap-1.5 pt-1">
              {(areaSuggestions.length > 0 ? areaSuggestions : activeAreas).map((area) => {
                const selected = approvedAreaMatch?.id === area.id;
                return (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => {
                      setForm({ ...form, deliveryArea: area.name });
                      setAreaTouched(true);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#0C831F] text-white border-[#0C831F]'
                        : 'bg-[#F9FAFB] dark:bg-[#1A251F] text-[#4B5563] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#26352C] hover:border-[#0C831F] dark:hover:border-[#22C55E] hover:text-[#111827] dark:hover:text-white'
                    }`}
                  >
                    {area.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="checkout-flat"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Flat / House Number *
              </label>
              <input
                id="checkout-flat"
                type="text"
                required
                value={form.flatNumber}
                onChange={(e) => setForm({ ...form, flatNumber: e.target.value })}
                placeholder="e.g., Flat 302, Green Park Apts"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#26352C] rounded-lg text-[#111827] dark:text-white placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-landmark"
                className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
              >
                Landmark *
              </label>
              <input
                id="checkout-landmark"
                type="text"
                required
                value={form.landmark}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
                placeholder="e.g., Near Rythu Bazaar"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#26352C] rounded-lg text-[#111827] dark:text-white placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="checkout-address"
              className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
            >
              Full Street Address *
            </label>
            <textarea
              id="checkout-address"
              required
              rows={2}
              value={form.fullAddress}
              onChange={(e) => setForm({ ...form, fullAddress: e.target.value })}
              placeholder="Street name, sector, colony details"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#26352C] rounded-lg text-[#111827] dark:text-white placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
            />
          </div>

          <div>
            <label
              htmlFor="checkout-instructions"
              className="block text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] mb-1.5"
            >
              Delivery Instructions (Optional)
            </label>
            <input
              id="checkout-instructions"
              type="text"
              value={form.deliveryInstructions}
              onChange={(e) =>
                setForm({ ...form, deliveryInstructions: e.target.value })
              }
              placeholder="e.g., Ring doorbell once or leave at security gate"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#26352C] rounded-lg text-[#111827] dark:text-white placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:border-[#0C831F] dark:focus:border-[#22C55E]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 px-6 bg-[#0C831F] text-white text-sm font-semibold rounded-xl hover:bg-[#0A6E1A] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 min-h-[46px]"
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
        <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-6 sm:p-8 space-y-5 retail-card-shadow">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#26352C] pb-4">
            <h2 className="text-lg font-bold text-[#111827] dark:text-white">
              Order Summary
            </h2>
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
              {cart.length} items · {cartTotalWeightKg} kg
            </span>
          </div>

          <ul className="divide-y divide-[#E5E7EB] dark:divide-[#26352C] max-h-80 overflow-y-auto pr-1">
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
              <div className="p-3 bg-[#F9FAFB] dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#26352C] rounded-xl space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium">
                  <span className="text-[#4B5563] dark:text-[#D1D5DB]">
                    {isOverLimit
                      ? `Above ${limitKg} kg (+${formatINR(settings.extraChargePerKg)}/kg extra)`
                      : remainingKg > 0
                        ? `Add ${remainingKg} kg more at same ${formatINR(settings.baseCharge)} flat fee`
                        : `Right at the ${limitKg} kg flat delivery sweet spot`}
                  </span>
                  <span className="tabular-nums font-semibold text-[#0C831F] dark:text-[#4ADE80]">
                    {cartTotalWeightKg}/{limitKg} kg
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] dark:bg-[#26352C] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isOverLimit ? 'bg-[#F59E0B]' : 'bg-[#0C831F] dark:bg-[#22C55E]'
                    }`}
                    style={{ width: `${ratio}%` }}
                  />
                </div>
              </div>
            );
          })()}

          <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#26352C] space-y-2.5 text-sm">
            <div className="flex justify-between text-[#4B5563] dark:text-[#9CA3AF]">
              <span>Items Subtotal</span>
              <span className="font-medium tabular-nums text-[#111827] dark:text-[#F3F4F6]">
                {formatINR(cartSubtotal)}
              </span>
            </div>
            <div className="flex justify-between text-[#4B5563] dark:text-[#9CA3AF]">
              <span>
                Delivery &amp; Handling ({cartTotalWeightKg} kg)
              </span>
              <span className="font-medium tabular-nums text-[#111827] dark:text-[#F3F4F6]">
                {formatINR(cartDeliveryCharge)}
              </span>
            </div>
            <div className="flex justify-between gap-3 text-[#4B5563] dark:text-[#9CA3AF]">
              <span>Delivery Slot</span>
              <span className="font-medium text-[#0C831F] dark:text-[#4ADE80] text-right">
                {settings.deliveryTimingLabel} ({settings.deliveryWindow})
              </span>
            </div>
            <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#26352C] flex justify-between items-baseline font-bold text-[#111827] dark:text-white">
              <span>Total Amount</span>
              <span className="text-xl tabular-nums">
                {formatINR(cartFinalTotal)}
              </span>
            </div>
          </div>

          <div className="p-3.5 bg-[#F0FDF4] dark:bg-[#14301E] border border-[#DCFCE7] dark:border-[#1E5631] rounded-xl text-xs text-[#4B5563] dark:text-[#D1D5DB] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#0C831F] dark:text-[#4ADE80] shrink-0 mt-0.5" />
            <span>
              Your order total and serviceable Visakhapatnam area are verified on the server. Payment is collected on delivery or upon dispatch confirmation.
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { fetchUserProfile, saveUserProfile } from '../lib/firestoreStore.ts';
import { findApprovedDeliveryArea, formatINR } from '../lib/pricing.ts';
import type { CheckoutFormInput, Order } from '../types/ahar.ts';
import { GoogleMark } from './AuthModal.tsx';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (res: unknown) => void) => void;
    };
  }
}

interface CheckoutViewProps {
  onBackToShop: () => void;
  onOrderConfirmed: (order: Order) => void;
}

interface PendingSandboxOrder {
  checkoutSessionId: string;
  orderNumber: string;
  razorpayOrderId: string;
  sandboxNonce: string;
  finalTotal: number;
  subtotal: number;
  deliveryCharge: number;
  totalWeightKg: number;
  deliveryArea: string;
  deliveryTiming: string;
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
  const [sandboxModal, setSandboxModal] = useState<PendingSandboxOrder | null>(null);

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

  const finalizeVerification = async (payload: Record<string, unknown>) => {
    const verifyRes = await authFetch('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const verifyData = await verifyRes.json();
    if (!verifyRes.ok || !verifyData.verified) {
      throw new Error(verifyData.error || 'Payment verification failed.');
    }

    if (user?.email) {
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

    const confirmed = verifyData.order as Order;
    setConfirmedOrder(confirmed);
    clearCart();
    setSandboxModal(null);
    onOrderConfirmed(confirmed);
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
      setErrorMsg('Please sign in with Google above so we can verify your order securely.');
      return;
    }

    setSubmitting(true);
    try {
      const createRes = await authFetch('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({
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

      const orderPayload = await createRes.json();
      if (!createRes.ok) {
        throw new Error(orderPayload.error || 'Unable to initiate checkout.');
      }

      if (orderPayload.mode === 'live' && orderPayload.keyId && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: orderPayload.keyId,
          amount: orderPayload.amountPaise,
          currency: 'INR',
          name: 'AHAAR Fresh Vegetables',
          description: `Order ${orderPayload.orderNumber} · ${orderPayload.summary.deliveryTiming}`,
          order_id: orderPayload.razorpayOrderId,
          prefill: {
            name: form.customerName.trim(),
            contact: form.mobileNumber.trim(),
            email: user.email || '',
          },
          theme: { color: '#1B6E3A' },
          handler: async (rzpResponse: Record<string, string>) => {
            try {
              setSubmitting(true);
              await finalizeVerification({
                checkoutSessionId: orderPayload.checkoutSessionId,
                razorpay_order_id: rzpResponse.razorpay_order_id,
                razorpay_payment_id: rzpResponse.razorpay_payment_id,
                razorpay_signature: rzpResponse.razorpay_signature,
              });
            } catch (err) {
              setErrorMsg(
                err instanceof Error
                  ? err.message
                  : 'Payment verification failed on server.',
              );
            } finally {
              setSubmitting(false);
            }
          },
          modal: {
            ondismiss: () => {
              setSubmitting(false);
            },
          },
        });
        rzp.on('payment.failed', () => {
          setSubmitting(false);
          setErrorMsg('Payment was declined or cancelled. Please try again.');
        });
        rzp.open();
      } else {
        // Server-calculated Razorpay Sandbox Preview Flow
        setSandboxModal({
          checkoutSessionId: orderPayload.checkoutSessionId,
          orderNumber: orderPayload.orderNumber,
          razorpayOrderId: orderPayload.razorpayOrderId,
          sandboxNonce: orderPayload.sandboxNonce,
          finalTotal: orderPayload.summary.finalTotal,
          subtotal: orderPayload.summary.subtotal,
          deliveryCharge: orderPayload.summary.deliveryCharge,
          totalWeightKg: orderPayload.summary.totalWeightKg,
          deliveryArea: orderPayload.summary.deliveryArea,
          deliveryTiming: orderPayload.summary.deliveryTiming,
        });
        setSubmitting(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout failed.');
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#142419] mb-3">
          Your cart is empty
        </h1>
        <p className="text-sm text-[#4A5D50] mb-6">
          Add fresh vegetables to proceed with checkout.
        </p>
        <button
          type="button"
          onClick={onBackToShop}
          className="px-6 py-3 bg-[#1B6E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#14532D] cursor-pointer"
        >
          Back to Catalog
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <button
        type="button"
        onClick={onBackToShop}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#4A5D50] hover:text-[#142419] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Shopping</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Delivery Details Form */}
        <form
          onSubmit={handleCheckoutSubmit}
          className="lg:col-span-7 bg-white border border-[#E2E8DF] rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div>
            <p className="text-xs font-medium text-[#1B6E3A] mb-1">
              Step 1 · Delivery Information
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#142419]">
              Where should we deliver tomorrow evening?
            </h1>
          </div>

          {/* Delivery Timing Banner */}
          <div className="p-4 bg-[#F2F5F0] border border-[#E2E8DF] rounded-xl flex items-center gap-3">
            <Clock className="w-5 h-5 text-[#1B6E3A] shrink-0" aria-hidden="true" />
            <div className="text-sm">
              <span className="font-semibold text-[#142419]">
                Delivery Timing: {settings.deliveryTimingLabel}
              </span>
              <span className="text-[#4A5D50] block text-xs">
                Expected doorstep arrival between {settings.deliveryWindow}
              </span>
            </div>
          </div>

          {!user && (
            <div className="p-4 bg-[#FAFBF9] border border-[#E2E8DF] rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-xs text-[#4A5D50]">
                  <strong className="text-[#142419] block text-sm mb-0.5">
                    Sign in with Google to place your order
                  </strong>
                  Required for secure Razorpay verification and tracking your orders.
                </div>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={signIn}
                  className="inline-flex items-center justify-center gap-2.5 px-4 py-2.5 bg-[#142419] text-white text-xs font-semibold rounded-lg hover:bg-[#1B6E3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <span className="w-4 h-4 rounded-full bg-white flex items-center justify-center shrink-0">
                    <GoogleMark />
                  </span>
                  <span>{signingIn ? 'Opening Google...' : 'Continue with Google'}</span>
                </button>
              </div>
              {authError && (
                <div
                  role="alert"
                  className="p-3 bg-[#FDF4F2] border border-[#993D2D]/30 rounded-lg text-xs text-[#7A2B1E] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-[#993D2D] shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-4 bg-[#FDF4F2] border border-[#993D2D]/30 rounded-xl text-sm text-[#7A2B1E] flex items-start gap-2.5"
            >
              <AlertCircle className="w-5 h-5 text-[#993D2D] shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="checkout-name"
                className="block text-xs font-semibold text-[#142419] mb-1.5"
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
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-[#E2E8DF] rounded-lg text-[#142419] focus:outline-none focus:border-[#1B6E3A]"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-mobile"
                className="block text-xs font-semibold text-[#142419] mb-1.5"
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
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#FAFBF9] border border-[#E2E8DF] rounded-lg text-[#142419] focus:outline-none focus:border-[#1B6E3A]"
              />
            </div>
          </div>

          {/* Delivery Area Strict Approved Checker */}
          <div className="space-y-2.5">
            <label
              htmlFor="checkout-area"
              className="block text-xs font-semibold text-[#142419]"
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
              placeholder="Type or click one of the 9 approved areas below"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-[#E2E8DF] rounded-lg text-[#142419] focus:outline-none focus:border-[#1B6E3A]"
            />

            {areaTouched && form.deliveryArea.trim() !== '' && (
              approvedAreaMatch ? (
                <p className="text-xs text-[#1B6E3A] flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Serviceable: {approvedAreaMatch.name} ({approvedAreaMatch.pincode || 'Visakhapatnam'})
                  </span>
                </p>
              ) : (
                <p className="text-xs text-[#993D2D] flex items-start gap-1.5 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    &ldquo;{form.deliveryArea}&rdquo; is not an approved AHAAR delivery area. Please select an exact matching area below to proceed.
                  </span>
                </p>
              )
            )}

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
                        ? 'bg-[#142419] text-white border-[#142419]'
                        : 'bg-[#FAFBF9] text-[#4A5D50] border-[#E2E8DF] hover:border-[#1B6E3A] hover:text-[#142419]'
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
                className="block text-xs font-semibold text-[#142419] mb-1.5"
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
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-[#E2E8DF] rounded-lg text-[#142419] focus:outline-none focus:border-[#1B6E3A]"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-landmark"
                className="block text-xs font-semibold text-[#142419] mb-1.5"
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
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-[#E2E8DF] rounded-lg text-[#142419] focus:outline-none focus:border-[#1B6E3A]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="checkout-address"
              className="block text-xs font-semibold text-[#142419] mb-1.5"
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
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-[#E2E8DF] rounded-lg text-[#142419] focus:outline-none focus:border-[#1B6E3A]"
            />
          </div>

          <div>
            <label
              htmlFor="checkout-instructions"
              className="block text-xs font-semibold text-[#142419] mb-1.5"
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
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-[#E2E8DF] rounded-lg text-[#142419] focus:outline-none focus:border-[#1B6E3A]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 px-6 bg-[#1B6E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#14532D] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 min-h-[46px]"
          >
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>
              {submitting
                ? 'Preparing Secure Payment...'
                : `Pay ${formatINR(cartFinalTotal)} with Razorpay`}
            </span>
          </button>
        </form>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5 bg-white border border-[#E2E8DF] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between border-b border-[#E2E8DF] pb-4">
            <h2 className="font-display text-xl font-semibold text-[#142419]">
              Order Summary
            </h2>
            <span className="font-mono text-xs text-[#4A5D50] tabular-nums">
              {cart.length} items · {cartTotalWeightKg} kg
            </span>
          </div>

          <ul className="divide-y divide-[#E2E8DF] max-h-80 overflow-y-auto pr-1">
            {cart.map((item) => (
              <li key={item.key} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-[#142419] truncate">
                    {item.productName}
                  </p>
                  <p className="text-xs text-[#4A5D50]">
                    {item.quantityLabel} × {item.units}
                  </p>
                </div>
                <span className="font-mono font-semibold text-[#142419] tabular-nums shrink-0">
                  {formatINR(item.unitPrice * item.units)}
                </span>
              </li>
            ))}
          </ul>

          <div className="pt-4 border-t border-[#E2E8DF] space-y-2.5 text-sm">
            <div className="flex justify-between text-[#4A5D50]">
              <span>Items Subtotal</span>
              <span className="font-mono tabular-nums text-[#142419]">
                {formatINR(cartSubtotal)}
              </span>
            </div>
            <div className="flex justify-between text-[#4A5D50]">
              <span>
                Delivery & Handling ({cartTotalWeightKg} kg)
              </span>
              <span className="font-mono tabular-nums text-[#142419]">
                {formatINR(cartDeliveryCharge)}
              </span>
            </div>
            <div className="flex justify-between text-[#4A5D50]">
              <span>Delivery Slot</span>
              <span className="font-medium text-[#1B6E3A]">
                {settings.deliveryTimingLabel}
              </span>
            </div>
            <div className="pt-3 border-t border-[#E2E8DF] flex justify-between items-baseline font-semibold text-[#142419]">
              <span>Total Payable</span>
              <span className="font-mono text-xl tabular-nums">
                {formatINR(cartFinalTotal)}
              </span>
            </div>
          </div>

          <div className="p-3.5 bg-[#F2F5F0] rounded-xl text-xs text-[#4A5D50] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#1B6E3A] shrink-0 mt-0.5" />
            <span>
              Final amounts and serviceable delivery areas are recalculated and verified on our server before payment confirmation.
            </span>
          </div>
        </aside>
      </div>

      {/* Razorpay Sandbox Preview Modal (used when RAZORPAY_KEY_ID/SECRET are not yet configured) */}
      {sandboxModal && (
        <div
          className="fixed inset-0 z-50 bg-[#142419]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Razorpay payment verification"
        >
          <div className="bg-white border border-[#E2E8DF] rounded-2xl max-w-md w-full p-6 sm:p-8 shadow-2xl space-y-5">
            <div>
              <p className="text-xs font-medium text-[#1B6E3A] mb-1">
                Razorpay Checkout · Test Preview
              </p>
              <h3 className="font-display text-2xl font-semibold text-[#142419]">
                Confirm Payment
              </h3>
            </div>

            <div className="bg-[#FAFBF9] border border-[#E2E8DF] rounded-xl p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#4A5D50]">Order Ref</span>
                <span className="font-mono font-medium text-[#142419]">
                  {sandboxModal.orderNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4A5D50]">Delivery Area</span>
                <span className="font-medium text-[#142419]">
                  {sandboxModal.deliveryArea}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4A5D50]">Delivery Timing</span>
                <span className="font-medium text-[#1B6E3A]">
                  {sandboxModal.deliveryTiming}
                </span>
              </div>
              <div className="pt-2 border-t border-[#E2E8DF] flex justify-between font-semibold text-[#142419]">
                <span>Amount</span>
                <span className="font-mono text-lg tabular-nums">
                  {formatINR(sandboxModal.finalTotal)}
                </span>
              </div>
            </div>

            <p className="text-xs text-[#4A5D50] leading-relaxed">
              Server-side pricing and area validation succeeded. Add <code className="font-mono">RAZORPAY_KEY_ID</code> and <code className="font-mono">RAZORPAY_KEY_SECRET</code> in Secrets to launch live UPI/Card Razorpay Checkout.
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setSandboxModal(null)}
                className="flex-1 py-2.5 px-4 border border-[#E2E8DF] text-[#142419] text-sm font-semibold rounded-lg hover:bg-[#F2F5F0] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true);
                  setErrorMsg(null);
                  try {
                    await finalizeVerification({
                      checkoutSessionId: sandboxModal.checkoutSessionId,
                      sandboxNonce: sandboxModal.sandboxNonce,
                    });
                  } catch (err) {
                    setErrorMsg(
                      err instanceof Error ? err.message : 'Verification failed.',
                    );
                    setSandboxModal(null);
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="flex-1 py-2.5 px-4 bg-[#1B6E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#14532D] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Verifying...' : 'Complete Payment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

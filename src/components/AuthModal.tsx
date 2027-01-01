import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  LogOut,
  ShieldCheck,
  Sprout,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext.tsx';
import { FIREBASE_AUTH_SETTINGS_URL } from '../lib/firebase.ts';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onViewOrders: () => void;
  onViewAddresses?: () => void;
  onOpenAccount?: () => void;
  onOpenDelivery?: () => void;
  onOpenAdmin: () => void;
}

export function GoogleMark({ className = 'w-4 h-4 shrink-0' }: { className?: string } = {}) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function AuthErrorAlert({ error }: { error: string | null }) {
  const [copiedHost, setCopiedHost] = useState(false);

  if (!error) return null;

  const isUnauthorizedDomain = error.toLowerCase().includes('not yet authorized');
  const isIframePopupBlocked =
    typeof window !== 'undefined' &&
    window.self !== window.top &&
    (error.toLowerCase().includes('popup') ||
      error.toLowerCase().includes('embedded') ||
      error.toLowerCase().includes('frame'));

  const hostname =
    typeof window !== 'undefined' ? window.location.hostname : '';

  const handleCopyHost = () => {
    if (!hostname || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(hostname).then(() => {
      setCopiedHost(true);
      setTimeout(() => setCopiedHost(false), 2000);
    }).catch(() => {});
  };

  return (
    <div
      role="alert"
      className="p-3.5 bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl text-xs text-[#7F1D1D] dark:text-[#FCA5A5] text-left flex items-start gap-2.5 leading-relaxed"
    >
      <AlertCircle className="w-4 h-4 text-[#DC2626] dark:text-[#F87171] shrink-0 mt-0.5" />
      <div className="space-y-2 min-w-0 flex-1">
        <p>{error}</p>

        {isUnauthorizedDomain && hostname && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleCopyHost}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-[#1C241E] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md text-[11px] font-mono font-semibold text-[#111827] dark:text-white hover:border-[#1E4631] cursor-pointer"
            >
              {copiedHost ? (
                <>
                  <Check className="w-3 h-3 text-[#1E4631] dark:text-[#74B88B]" />
                  <span>Copied {hostname}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 text-[#6B7280] dark:text-[#9CA3AF]" />
                  <span>Copy {hostname}</span>
                </>
              )}
            </button>
            <a
              href={FIREBASE_AUTH_SETTINGS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#1E4631] text-white rounded-md text-[11px] font-semibold hover:bg-[#153323]"
            >
              <span>Add Domain in Firebase</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        )}

        {isIframePopupBlocked && typeof window !== 'undefined' && (
          <a
            href={window.location.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#1B6E3A] underline underline-offset-4"
          >
            <span>Open AHAAR in a new tab for Google Sign-In</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}

export function AuthModal({
  isOpen,
  onClose,
  onViewOrders,
  onViewAddresses,
  onOpenAccount,
  onOpenDelivery,
  onOpenAdmin,
}: AuthModalProps) {
  const { user, isAdmin, isDeliveryPartner, authError, signingIn, signIn, signOutUser } = useStore();
  const [localSigningIn, setLocalSigningIn] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isBusy = signingIn || localSigningIn;

  const handleGoogleSignIn = async () => {
    setLocalSigningIn(true);
    try {
      await signIn();
    } finally {
      setLocalSigningIn(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#142419]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AHAAR Account Sign-In"
    >
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] rounded-2xl overflow-hidden shadow-2xl">
        {/* Top Botanical Header */}
        <div className="bg-[#111827] dark:bg-[#0C1410] text-white px-6 py-6 flex items-start justify-between gap-4 border-b border-transparent dark:border-[#2B362C]">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs text-[#86EFAC] font-medium">
              <Sprout className="w-4 h-4" aria-hidden="true" />
              <span>AHAAR Fresh Harvest</span>
            </div>
            <h2 className="text-2xl font-bold leading-tight">
              {user ? 'Your AHAAR Account' : 'Sign in to AHAAR'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <AuthErrorAlert error={authError} />

          {user ? (
            <div className="space-y-4">
              <div className="p-4 bg-[#F5F6F7] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl flex items-center gap-3.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Account avatar'}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full border border-[#E5E7EB] dark:border-[#2B362C] object-cover shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-[#1E4631] text-white font-semibold flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || 'A').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#111827] dark:text-white truncate">
                    {user.displayName || 'AHAAR Shopper'}
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">{user.email}</p>
                </div>
              </div>

              <div className="space-y-2">
                {onOpenAccount && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAccount();
                    }}
                    className="w-full py-2.5 px-4 bg-[#134A28] dark:bg-[#1D6F41] hover:bg-[#0E381E] text-sm font-semibold text-white rounded-lg text-left transition-colors cursor-pointer"
                  >
                    Open My Account Dashboard
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewOrders();
                  }}
                  className="w-full py-2.5 px-4 bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631] text-sm font-semibold text-[#111827] dark:text-white rounded-lg text-left transition-colors cursor-pointer"
                >
                  View My Orders
                </button>

                {onViewAddresses && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewAddresses();
                    }}
                    className="w-full py-2.5 px-4 bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631] text-sm font-semibold text-[#111827] dark:text-white rounded-lg text-left transition-colors cursor-pointer"
                  >
                    Manage My Addresses
                  </button>
                )}

                {isDeliveryPartner && onOpenDelivery && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDelivery();
                    }}
                    className="w-full py-2.5 px-4 bg-[#E8F2EA] dark:bg-[#162C1E] border border-[#1E4631]/30 hover:border-[#1E4631] text-sm font-semibold text-[#134A28] dark:text-[#6BD496] rounded-lg text-left transition-colors cursor-pointer"
                  >
                    Open Delivery Partner Portal
                  </button>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdmin();
                    }}
                    className="w-full py-2.5 px-4 bg-[#E8F2EA] dark:bg-[#162C1E] border border-[#1E4631]/30 hover:border-[#1E4631] text-sm font-semibold text-[#134A28] dark:text-[#6BD496] rounded-lg text-left transition-colors cursor-pointer"
                  >
                    Open Admin Console
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    await signOutUser();
                    onClose();
                  }}
                  className="w-full py-2.5 px-4 bg-white dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#DC2626] text-sm font-semibold text-[#DC2626] dark:text-[#F87171] rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <ul className="space-y-2.5 text-xs text-[#4B5563] dark:text-[#D1D5DB]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-0.5" />
                  <span>Save your Visakhapatnam delivery address and flat number for one-tap checkout.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-0.5" />
                  <span>Track Tomorrow Evening deliveries and view live order updates anytime.</span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-0.5" />
                  <span>Instant verified Google login—no extra passwords to remember.</span>
                </li>
              </ul>

              <button
                type="button"
                disabled={isBusy}
                onClick={handleGoogleSignIn}
                className="btn-ahaar-glow w-full py-3.5 px-5 text-white text-sm font-semibold rounded-xl shadow-sm inline-flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 min-h-[48px]"
              >
                <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
                  <GoogleMark />
                </span>
                <span>
                  {isBusy ? 'Opening Google Sign-In...' : 'Continue with Google'}
                </span>
              </button>

              <p className="text-[11px] text-center text-[#6B7280] dark:text-[#9CA3AF]">
                Popups must be enabled for Google authentication.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

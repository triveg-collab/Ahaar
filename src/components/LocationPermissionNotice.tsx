import { useEffect, useState } from 'react';
import { ExternalLink, LocateFixed, MapPinOff, ShieldCheck, X } from 'lucide-react';

export type GeoPermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported' | 'unknown';

function detectEmbeddedFrame(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * Passively checks browser geolocation permission status without triggering a popup.
 * Automatically updates if the user turns Location ON/OFF in browser settings.
 */
export function useGeolocationPermissionStatus(): {
  status: GeoPermissionState;
  isEmbedded: boolean;
} {
  const [status, setStatus] = useState<GeoPermissionState>('unknown');
  const [isEmbedded] = useState<boolean>(() => detectEmbeddedFrame());

  useEffect(() => {
    if (typeof window === 'undefined' || !navigator) {
      setStatus('unsupported');
      return;
    }
    if (!navigator.geolocation) {
      setStatus('unsupported');
      return;
    }
    const permissions = navigator.permissions;
    if (!permissions || typeof permissions.query !== 'function') {
      setStatus('unknown');
      return;
    }

    let cancelled = false;
    let permStatus: PermissionStatus | null = null;

    const handleChange = () => {
      if (!cancelled && permStatus) {
        setStatus(permStatus.state as GeoPermissionState);
      }
    };

    permissions
      .query({ name: 'geolocation' as PermissionName })
      .then((res) => {
        if (cancelled) return;
        permStatus = res;
        setStatus(res.state as GeoPermissionState);
        res.addEventListener?.('change', handleChange);
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('unknown');
        }
      });

    return () => {
      cancelled = true;
      permStatus?.removeEventListener?.('change', handleChange);
    };
  }, []);

  return { status, isEmbedded };
}

interface LocationPermissionNoticeProps {
  blockedByPreview?: boolean;
  message?: string | null;
  busy?: boolean;
  onEnable: () => void;
  onDismiss?: () => void;
  enableLabel?: string;
}

export function LocationPermissionNotice({
  blockedByPreview = false,
  message,
  busy = false,
  onEnable,
  onDismiss,
  enableLabel = 'Enable Location',
}: LocationPermissionNoticeProps) {
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  return (
    <div
      role="status"
      aria-live="polite"
      className="p-3.5 rounded-xl bg-[#FFFBEB] dark:bg-[#3A2207]/60 border border-[#FCD34D] dark:border-[#92400E] text-[#78350F] dark:text-[#FEF3C7] space-y-2.5"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#FEF3C7] dark:bg-[#78350F]/60 text-[#B45309] dark:text-[#FCD34D] flex items-center justify-center shrink-0 mt-0.5">
            <MapPinOff className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1 text-xs">
            <p className="font-bold text-[#92400E] dark:text-[#FDE68A]">
              {blockedByPreview
                ? 'Location is blocked in this preview'
                : 'Location access is turned off'}
            </p>
            <p className="text-[#92400E]/90 dark:text-[#FEF3C7]/90 leading-relaxed">
              {message ||
                (blockedByPreview
                  ? 'This embedded view restricts browser GPS. Open AHAAR in a new browser tab to enable location, or continue entering your delivery address manually.'
                  : 'To let AHAAR capture your delivery pin automatically, click the lock or site-settings icon in your browser address bar, set Location to Allow, and tap Enable Location.')}
            </p>
            <p className="inline-flex items-center gap-1.5 text-[11px] text-[#0C831F] dark:text-[#86EFAC] font-medium pt-0.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                Exact location coordinates are never shown on the website — they are stored privately in our database and delivery sheet.
              </span>
            </p>
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss location notice"
            className="p-1 rounded-md text-[#92400E] dark:text-[#FCD34D] hover:bg-[#FEF3C7] dark:hover:bg-[#78350F]/50 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-9">
        <button
          type="button"
          disabled={busy}
          onClick={onEnable}
          className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 transition-colors"
        >
          <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'Requesting...' : enableLabel}</span>
        </button>

        {blockedByPreview && currentUrl && (
          <a
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-white dark:bg-[#131C17] border border-[#F59E0B] dark:border-[#B45309] text-xs font-semibold text-[#92400E] dark:text-[#FCD34D] hover:bg-[#FEF3C7]/60 dark:hover:bg-[#451A03]/60 transition-colors"
          >
            <span>Open in New Tab to Enable</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}

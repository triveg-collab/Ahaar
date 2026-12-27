import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { isValidCoordinates, roundCoord } from '../lib/location.ts';

interface AddressMapPreviewProps {
  latitude?: number | null;
  longitude?: number | null;
  area?: string;
  label?: string;
  heightClass?: string;
  className?: string;
}

const MAPS_API_KEY = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

/**
 * Lightweight static map preview for saved address cards and summaries.
 * Uses Maps Static API when configured, with a graceful vector fallback on error or missing coords
 * to avoid spawning multiple live interactive <Map> instances on a single screen.
 */
export function AddressMapPreview({
  latitude,
  longitude,
  area,
  label,
  heightClass = 'h-24',
  className = '',
}: AddressMapPreviewProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const valid = isValidCoordinates(latitude, longitude);
  const lat = valid ? roundCoord(latitude as number) : null;
  const lng = valid ? roundCoord(longitude as number) : null;

  const canLoadStatic = Boolean(valid && MAPS_API_KEY && !imgFailed);
  const staticUrl =
    canLoadStatic && lat !== null && lng !== null
      ? `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=15&size=480x180&scale=2&maptype=roadmap&markers=color:0x0C831F%7C${lat},${lng}&key=${encodeURIComponent(MAPS_API_KEY)}`
      : '';

  if (canLoadStatic && staticUrl) {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[#E5E7EB] dark:border-[#26352C] bg-[#ECFDF5] dark:bg-[#111E17] ${className}`}
      >
        <img
          src={staticUrl}
          alt={label ? `Map preview for ${label}` : `Map preview near ${area || 'delivery location'}`}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
        <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-2 pointer-events-none">
          {area && (
            <span className="px-2 py-0.5 rounded-md bg-white/95 dark:bg-[#0C1410]/90 text-[10px] font-semibold text-[#111827] dark:text-[#F3F4F6] shadow-sm truncate">
              {area}
            </span>
          )}
          {lat !== null && lng !== null && (
            <span className="px-1.5 py-0.5 rounded-md bg-[#111827]/85 text-white font-mono tabular-nums text-[9.5px] shadow-sm shrink-0">
              {lat.toFixed(4)}, {lng.toFixed(4)}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[#E5E7EB] dark:border-[#26352C] bg-gradient-to-br from-[#F0FDF4] via-[#ECFDF5] to-[#E6F4EA] dark:from-[#0E1A13] dark:via-[#122419] dark:to-[#162C1E] flex items-center justify-between px-3.5 ${className}`}
    >
      {/* Subtle grid background */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-30 dark:opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(12,131,31,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(12,131,31,0.18) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />
      <div className="relative flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-full bg-[#0C831F] text-white flex items-center justify-center shadow-md shrink-0">
          <MapPin className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#111827] dark:text-white truncate">
            {area || label || 'Delivery Location'}
          </p>
          <p className="text-[10.5px] font-mono tabular-nums text-[#4B5563] dark:text-[#9CA3AF] truncate">
            {valid && lat !== null && lng !== null
              ? `${lat.toFixed(6)}, ${lng.toFixed(6)}`
              : 'Pin not set yet'}
          </p>
        </div>
      </div>
      {valid && (
        <span className="relative px-2 py-0.5 rounded-md bg-white/90 dark:bg-[#0C1410]/85 border border-[#BBF7D0] dark:border-[#1E5631] text-[10px] font-semibold text-[#0C831F] dark:text-[#4ADE80] shrink-0">
          Pinned
        </span>
      )}
    </div>
  );
}

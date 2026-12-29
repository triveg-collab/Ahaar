import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  detectBrowserLocation,
  evaluateServiceLocation,
  getAreaReferenceCoords,
  isValidCoordinates,
  parseAddressComponents,
  roundCoord,
  SERVICE_AREA_MAX_RADIUS_KM,
  UNAVAILABLE_LOCATION_MESSAGE,
  VISAKHAPATNAM_CITY_CENTER,
  type ParsedAddressFields,
} from '../lib/location.ts';
import type { DeliveryArea } from '../types/ahar.ts';
import { usePlacesAutocomplete, type PlaceSuggestionItem } from './hooks/usePlacesAutocomplete.ts';
import {
  LocationPermissionNotice,
  useGeolocationPermissionStatus,
} from './LocationPermissionNotice.tsx';

const GOOGLE_MAPS_API_KEY = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const MAP_ID = 'DEMO_MAP_ID';

export interface SelectedDeliveryLocation {
  latitude: number;
  longitude: number;
  formattedAddress: string;
  parsedFields: ParsedAddressFields;
  source: 'search' | 'map' | 'gps';
}

interface DeliveryLocationPickerProps {
  deliveryAreas: DeliveryArea[];
  latitude: number | null;
  longitude: number | null;
  selectedAreaName?: string;
  selectedAddressText?: string;
  onLocationChange: (loc: SelectedDeliveryLocation) => void;
  onConfirmLocation?: (loc: {
    latitude: number;
    longitude: number;
    formattedAddress: string;
  }) => void;
  confirmButtonLabel?: string;
  isLocationConfirmed?: boolean;
  initialMode?: 'search' | 'map';
}

interface ServiceAreaCirclesProps {
  areas: DeliveryArea[];
}

/**
 * Draws active AHAAR delivery zone rings on the Google Map using an imperative ref
 * (no React state for map overlays) and cleans them up on unmount.
 */
function ServiceAreaCircles({ areas }: ServiceAreaCirclesProps) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const circlesRef = useRef<google.maps.Circle[]>([]);

  useEffect(() => {
    circlesRef.current.forEach((c) => c.setMap(null));
    circlesRef.current = [];

    if (!map || !mapsLib) return;

    const created: google.maps.Circle[] = [];
    for (const area of areas) {
      if (!area.isActive) continue;
      const center = getAreaReferenceCoords(area.name);
      if (!center) continue;
      const circle = new mapsLib.Circle({
        map,
        center,
        radius: SERVICE_AREA_MAX_RADIUS_KM * 1000,
        strokeColor: '#1E4631',
        strokeOpacity: 0.22,
        strokeWeight: 1,
        fillColor: '#1E4631',
        fillOpacity: 0.04,
        clickable: false,
      });
      created.push(circle);
    }

    circlesRef.current = created;
    return () => {
      created.forEach((c) => c.setMap(null));
      circlesRef.current = [];
    };
  }, [map, mapsLib, areas]);

  return null;
}

interface MapViewportControllerProps {
  target: { lat: number; lng: number; zoom?: number; seq: number } | null;
  onZoomChange?: (zoom: number) => void;
}

function MapViewportController({ target, onZoomChange }: MapViewportControllerProps) {
  const map = useMap();

  useEffect(() => {
    if (!map || !target) return;
    map.panTo({ lat: target.lat, lng: target.lng });
    if (target.zoom !== undefined) {
      map.setZoom(target.zoom);
    }
  }, [map, target]);

  useEffect(() => {
    if (!map || !onZoomChange) return;
    const listener = map.addListener('zoom_changed', () => {
      const z = map.getZoom();
      if (typeof z === 'number') onZoomChange(z);
    });
    return () => listener.remove();
  }, [map, onZoomChange]);

  return null;
}

interface CustomZoomControlsProps {
  onCenterPin: () => void;
  hasPin: boolean;
}

function CustomZoomControls({ onCenterPin, hasPin }: CustomZoomControlsProps) {
  const map = useMap();

  const adjustZoom = (delta: number) => {
    if (!map) return;
    const current = map.getZoom() ?? 13;
    map.setZoom(Math.max(4, Math.min(20, current + delta)));
  };

  return (
    <div className="absolute right-3 bottom-3 z-10 flex flex-col gap-1.5">
      {hasPin && (
        <button
          type="button"
          onClick={onCenterPin}
          title="Center on delivery pin"
          aria-label="Center on delivery pin"
          className="w-9 h-9 rounded-xl bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] shadow-md flex items-center justify-center text-[#1E4631] dark:text-[#74B88B] hover:bg-[#ECE6D8] dark:hover:bg-[#19261D] cursor-pointer transition-colors"
        >
          <Navigation className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
      <div className="flex flex-col rounded-xl overflow-hidden bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] shadow-md divide-y divide-[#E5E7EB] dark:divide-[#2B362C]">
        <button
          type="button"
          onClick={() => adjustZoom(1)}
          title="Zoom in"
          aria-label="Zoom in"
          className="w-9 h-9 flex items-center justify-center text-[#111827] dark:text-white hover:bg-[#F3F4F6] dark:hover:bg-[#1C241E] cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => adjustZoom(-1)}
          title="Zoom out"
          aria-label="Zoom out"
          className="w-9 h-9 flex items-center justify-center text-[#111827] dark:text-white hover:bg-[#F3F4F6] dark:hover:bg-[#1C241E] cursor-pointer transition-colors"
        >
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/**
 * Rapido-style customer delivery location selector supporting:
 * - Option A: Search Delivery Location via Places API (New) autocomplete
 * - Option B: Interactive Google Map with click-to-place & draggable AdvancedMarker pin
 * - Optional separate GPS Current Location blue dot (NEVER overwrites delivery pin automatically)
 * - Server-proxied reverse geocoding to auto-fill structured address fields
 * - Coordinate-first service area geofence check
 */
export function DeliveryLocationPicker({
  deliveryAreas,
  latitude,
  longitude,
  selectedAreaName = '',
  selectedAddressText = '',
  onLocationChange,
  onConfirmLocation,
  confirmButtonLabel = 'Confirm Delivery Location',
  isLocationConfirmed = false,
  initialMode = 'search',
}: DeliveryLocationPickerProps) {
  const [mode, setMode] = useState<'search' | 'map'>(initialMode);
  const [searchQuery, setSearchQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [fetchingPlace, setFetchingPlace] = useState(false);
  const [reverseBusy, setReverseBusy] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [pickerSuccess, setPickerSuccess] = useState<string | null>(null);
  const [lastFormatted, setLastFormatted] = useState(selectedAddressText);
  const [mapsAuthFailed, setMapsAuthFailed] = useState(false);
  const [mapsQuotaFailed, setMapsQuotaFailed] = useState(false);

  // Separate optional GPS current physical location (NEVER auto-replaces delivery pin!)
  const [currentGps, setCurrentGps] = useState<{
    lat: number;
    lng: number;
    accuracyMeters?: number;
  } | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsErrorMeta, setGpsErrorMeta] = useState<{ code?: string; embedded?: boolean }>({});
  const [gpsNoticeDismissed, setGpsNoticeDismissed] = useState(false);
  const { status: geoPermissionStatus, isEmbedded: geoIsEmbedded } = useGeolocationPermissionStatus();

  const [panTarget, setPanTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);
  const panSeqRef = useRef(0);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const reverseTimerRef = useRef<number | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const hasPin = isValidCoordinates(latitude, longitude);
  const activeLat = hasPin ? roundCoord(latitude as number) : null;
  const activeLng = hasPin ? roundCoord(longitude as number) : null;
  const canRenderLiveMap = Boolean(GOOGLE_MAPS_API_KEY) && !mapsAuthFailed && !mapsQuotaFailed;

  const activeAreaCenter = useMemo(
    () => (selectedAreaName ? getAreaReferenceCoords(selectedAreaName) : null),
    [selectedAreaName],
  );
  const activeNeighborhoods = useMemo(
    () => deliveryAreas.filter((a) => a.isActive && Boolean(getAreaReferenceCoords(a.name))),
    [deliveryAreas],
  );

  useEffect(() => {
    const onAuthErr = () => setMapsAuthFailed(true);
    const onQuotaErr = () => setMapsQuotaFailed(true);
    window.addEventListener('gmp-auth-error', onAuthErr);
    window.addEventListener('gmp-quota-exceeded', onQuotaErr);
    return () => {
      window.removeEventListener('gmp-auth-error', onAuthErr);
      window.removeEventListener('gmp-quota-exceeded', onQuotaErr);
    };
  }, []);

  useEffect(() => {
    if (selectedAddressText && selectedAddressText !== lastFormatted) {
      setLastFormatted(selectedAddressText);
    }
  }, [selectedAddressText, lastFormatted]);

  // Close search dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const autocomplete = usePlacesAutocomplete({
    query: searchQuery,
    enabled: canRenderLiveMap && mode === 'search',
    debounceMs: 300,
    minLength: 2,
  });

  const panTo = useCallback((lat: number, lng: number, zoom?: number) => {
    panSeqRef.current += 1;
    setPanTarget({ lat, lng, zoom, seq: panSeqRef.current });
  }, []);

  // Center map gently on the selected neighborhood when editing an unpinned address
  useEffect(() => {
    if (!hasPin && activeAreaCenter && canRenderLiveMap) {
      panTo(activeAreaCenter.lat, activeAreaCenter.lng, 15);
    }
  }, [hasPin, activeAreaCenter, canRenderLiveMap, panTo]);

  const serviceEval = useMemo(() => {
    if (!hasPin || activeLat === null || activeLng === null) return null;
    return evaluateServiceLocation({
      inputArea: '',
      areas: deliveryAreas,
      latitude: activeLat,
      longitude: activeLng,
    });
  }, [hasPin, activeLat, activeLng, deliveryAreas]);

  const reverseGeocodeCoords = useCallback(
    async (lat: number, lng: number, source: 'map' | 'gps') => {
      if (reverseTimerRef.current) {
        window.clearTimeout(reverseTimerRef.current);
      }
      reverseAbortRef.current?.abort();

      const rLat = roundCoord(lat);
      const rLng = roundCoord(lng);

      // Update coordinates immediately so UI feels snappy like Rapido
      onLocationChange({
        latitude: rLat,
        longitude: rLng,
        formattedAddress: lastFormatted,
        parsedFields: {},
        source,
      });

      reverseTimerRef.current = window.setTimeout(async () => {
        const controller = new AbortController();
        reverseAbortRef.current = controller;
        setReverseBusy(true);
        setPickerError(null);

        try {
          const res = await fetch(
            `/api/location/reverse?lat=${encodeURIComponent(String(rLat))}&lng=${encodeURIComponent(String(rLng))}`,
            { signal: controller.signal },
          );
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            quotaExceeded?: boolean;
            formattedAddress?: string;
            parsedFields?: ParsedAddressFields;
            fields?: ParsedAddressFields;
            error?: string;
          };

          if (res.status === 429 || data.quotaExceeded) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            setPickerError(
              'Address lookup quota reached temporarily — your exact pin coordinates are still saved.',
            );
            return;
          }

          if (!res.ok || data.ok === false) {
            setPickerError(
              data.error ||
                'Could not look up street address for this pin — you can edit the address fields below.',
            );
            return;
          }

          const formatted = data.formattedAddress || `${rLat.toFixed(6)}, ${rLng.toFixed(6)}`;
          setLastFormatted(formatted);
          onLocationChange({
            latitude: rLat,
            longitude: rLng,
            formattedAddress: formatted,
            parsedFields: data.parsedFields || data.fields || {},
            source,
          });
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setPickerError(
            'Could not reach address lookup service — coordinates are updated; please review address fields below.',
          );
        } finally {
          setReverseBusy(false);
        }
      }, 280);
    },
    [lastFormatted, onLocationChange],
  );

  useEffect(() => {
    return () => {
      if (reverseTimerRef.current) window.clearTimeout(reverseTimerRef.current);
      reverseAbortRef.current?.abort();
    };
  }, []);

  const handleSelectSuggestion = async (item: PlaceSuggestionItem) => {
    const pred = item.suggestion.placePrediction;
    if (!pred) return;

    setDropdownOpen(false);
    setSearchQuery(item.fullText);
    setFetchingPlace(true);
    setPickerError(null);
    setPickerSuccess(null);

    try {
      const place = pred.toPlace();
      await place.fetchFields({
        fields: ['location', 'viewport', 'displayName', 'formattedAddress', 'addressComponents'],
      });
      autocomplete.resetSession();

      const loc = place.location;
      if (!loc) {
        setPickerError('Selected place has no map coordinates. Please pick another result or drop a pin.');
        return;
      }

      const lat = roundCoord(typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat));
      const lng = roundCoord(typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng));

      if (!isValidCoordinates(lat, lng)) {
        setPickerError('Selected location coordinates look invalid. Please drop a pin on the map.');
        return;
      }

      const formatted = place.formattedAddress || item.fullText;
      const parsed = parseAddressComponents(
        (place.addressComponents || []).map((c) => ({
          longText: c.longText || undefined,
          shortText: c.shortText || undefined,
          types: c.types || [],
        })),
        formatted,
      );

      // Include displayName as building fallback if no premise came back
      if (!parsed.buildingName && place.displayName) {
        const displayName = String(place.displayName).trim();
        if (displayName && displayName.toLowerCase() !== (parsed.area || '').toLowerCase()) {
          parsed.buildingName = displayName;
        }
      }

      setLastFormatted(formatted);
      panTo(lat, lng, 16);
      onLocationChange({
        latitude: lat,
        longitude: lng,
        formattedAddress: formatted,
        parsedFields: parsed,
        source: 'search',
      });
      setPickerSuccess('Pin placed! Drag it or tap the map to fine-tune your exact doorstep.');
    } catch (err) {
      const msg = String(err instanceof Error ? err.message : err || '').toUpperCase();
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('QUOTA') || msg.includes('429')) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setPickerError('Place lookup quota reached. Please drop your pin directly on the map.');
      } else {
        setPickerError('Could not load details for that place. Please try another search or use the map.');
      }
    } finally {
      setFetchingPlace(false);
    }
  };

  const handleMapClick = (event: MapMouseEvent) => {
    const latLng = event.detail?.latLng;
    if (!latLng) return;
    setPickerSuccess(null);
    void reverseGeocodeCoords(latLng.lat, latLng.lng, 'map');
  };

  const handleMarkerDragEnd = (event: google.maps.MapMouseEvent) => {
    const latLng = event.latLng;
    if (!latLng) return;
    setPickerSuccess(null);
    void reverseGeocodeCoords(latLng.lat(), latLng.lng(), 'map');
  };

  // Optional current physical GPS location (kept strictly separate from delivery pin!)
  const handleDetectCurrentGps = async () => {
    setGpsBusy(true);
    setGpsError(null);
    setGpsErrorMeta({});
    setGpsNoticeDismissed(false);

    const res = await detectBrowserLocation();
    setGpsBusy(false);

    if (!res.ok || res.latitude === undefined || res.longitude === undefined) {
      setGpsError(res.errorMessage || 'Could not detect current location.');
      setGpsErrorMeta({ code: res.errorCode, embedded: res.isEmbeddedFrame });
      return;
    }

    setCurrentGps({
      lat: res.latitude,
      lng: res.longitude,
      accuracyMeters: res.accuracyMeters,
    });
    // Only pan to show the blue dot if no delivery pin has been placed yet
    if (!hasPin) {
      panTo(res.latitude, res.longitude, 15);
    }
  };

  const handleMovePinToCurrentGps = () => {
    if (!currentGps) return;
    panTo(currentGps.lat, currentGps.lng, 16);
    setPickerSuccess(null);
    void reverseGeocodeCoords(currentGps.lat, currentGps.lng, 'gps');
  };

  const handleDropPinOnArea = (area: DeliveryArea) => {
    const center = getAreaReferenceCoords(area.name);
    if (!center) return;
    const rLat = roundCoord(center.lat);
    const rLng = roundCoord(center.lng);
    const formatted = `${area.name}, Visakhapatnam${area.pincode ? ` ${area.pincode}` : ''}, Andhra Pradesh`;
    setPickerError(null);
    setLastFormatted(formatted);
    setPickerSuccess(
      canRenderLiveMap
        ? `Pin placed on ${area.name}! Drag it or tap the map to adjust to your exact gate.`
        : `Delivery pin set to ${area.name}${area.pincode ? ` (${area.pincode})` : ''}. Add your exact flat & street details below.`,
    );
    onLocationChange({
      latitude: rLat,
      longitude: rLng,
      formattedAddress: formatted,
      parsedFields: {
        area: area.name,
        city: 'Visakhapatnam',
        state: 'Andhra Pradesh',
        pincode: area.pincode || undefined,
      },
      source: 'map',
    });
    if (canRenderLiveMap) {
      panTo(rLat, rLng, 16);
    }
  };

  const mapDefaultCenter = useMemo(
    () =>
      hasPin && activeLat !== null && activeLng !== null
        ? { lat: activeLat, lng: activeLng }
        : activeAreaCenter || VISAKHAPATNAM_CITY_CENTER,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#2B362C] bg-[#F9FAFB] dark:bg-[#101813] overflow-hidden">
      {/* Option A / Option B Segmented Switcher */}
      <div className="p-3 sm:p-4 bg-white dark:bg-[#171E18] border-b border-[#E5E7EB] dark:border-[#2B362C] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#1E4631] dark:text-[#74B88B]">
              Smart Delivery Location
            </p>
            <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
              Search an address or drop &amp; drag the pin directly on the map
            </p>
          </div>
          <button
            type="button"
            disabled={gpsBusy}
            onClick={handleDetectCurrentGps}
            className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[#BFDBFE] dark:border-[#1E40AF] bg-[#EFF6FF] dark:bg-[#172554]/40 text-[#1D4ED8] dark:text-[#93C5FD] text-xs font-semibold hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/60 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {gpsBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {gpsBusy
                ? 'Finding GPS...'
                : currentGps
                  ? 'Refresh My GPS'
                  : 'Use My Current Location'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F3EFE6] dark:bg-[#1C241E]">
          <button
            type="button"
            onClick={() => setMode('search')}
            className={`inline-flex items-center justify-center gap-1.5 h-10 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mode === 'search'
                ? 'bg-white dark:bg-[#0F1410] text-[#1E4631] dark:text-[#74B88B] shadow-sm'
                : 'text-[#5C6961] dark:text-[#98A89E] hover:text-[#1C241E] dark:hover:text-white'
            }`}
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Search Location</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('map')}
            className={`inline-flex items-center justify-center gap-1.5 h-10 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mode === 'map'
                ? 'bg-white dark:bg-[#0F1410] text-[#1E4631] dark:text-[#74B88B] shadow-sm'
                : 'text-[#5C6961] dark:text-[#98A89E] hover:text-[#1C241E] dark:hover:text-white'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Choose on Map</span>
          </button>
        </div>

        {/* Option A: Search Delivery Location */}
        {mode === 'search' && (
          <div ref={searchBoxRef} className="relative">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#6B7280] dark:text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setDropdownOpen(true);
                  setPickerError(null);
                }}
                placeholder="Search area, street, apartment, landmark, or full address..."
                aria-label="Search delivery location"
                className="w-full h-11 pl-10 pr-20 text-sm bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl text-[#111827] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B] focus:ring-2 focus:ring-[#1E4631]/15 transition-all"
              />
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {(autocomplete.isLoading || fetchingPlace) && (
                  <Loader2 className="w-4 h-4 text-[#1E4631] animate-spin" aria-hidden="true" />
                )}
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchQuery('');
                      autocomplete.resetSession();
                      setDropdownOpen(false);
                    }}
                    className="p-1 rounded-md text-[#6B7280] hover:text-[#111827] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Autocomplete Suggestions Dropdown */}
            {dropdownOpen && searchQuery.trim().length >= 2 && canRenderLiveMap && (
              <div className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] shadow-xl overflow-hidden max-h-64 overflow-y-auto">
                {autocomplete.error && (
                  <div className="px-3.5 py-2.5 text-xs text-[#92400E] dark:text-[#FCD34D] bg-[#FFFBEB] dark:bg-[#451A03]/50 flex items-center justify-between gap-2">
                    <span>{autocomplete.error}</span>
                    {!autocomplete.quotaExceeded && (
                      <button
                        type="button"
                        onClick={autocomplete.retry}
                        className="font-semibold underline cursor-pointer shrink-0"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                {!autocomplete.isLoading &&
                  !autocomplete.error &&
                  autocomplete.suggestions.length === 0 && (
                    <div className="px-3.5 py-3 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                      No matching places found. Try switching to{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setDropdownOpen(false);
                          setMode('map');
                        }}
                        className="font-semibold text-[#1E4631] dark:text-[#74B88B] underline cursor-pointer"
                      >
                        Choose on Map
                      </button>{' '}
                      to drop your pin directly.
                    </div>
                  )}

                {autocomplete.suggestions.length > 0 && (
                  <ul className="divide-y divide-[#F3F4F6] dark:divide-[#2B362C]">
                    {autocomplete.suggestions.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => void handleSelectSuggestion(item)}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-[#ECE6D8] dark:hover:bg-[#19261D] transition-colors flex items-start gap-2.5 cursor-pointer"
                        >
                          <MapPin
                            className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-[#111827] dark:text-white truncate">
                              {item.mainText}
                            </p>
                            {item.secondaryText && (
                              <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] truncate">
                                {item.secondaryText}
                              </p>
                            )}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {!canRenderLiveMap && (
              <p className="mt-2 text-xs text-[#1E4631] dark:text-[#86EFAC] bg-[#EEF6F0] dark:bg-[#13261B] border border-[#C6DFCD] dark:border-[#284D37] rounded-lg px-3 py-2">
                {mapsAuthFailed
                  ? 'Live Google Map search is blocked on this deployed link. Pick your neighborhood pin directly below to continue.'
                  : mapsQuotaFailed
                    ? 'Live map search quota reached temporarily. Pick your neighborhood pin directly below to continue.'
                    : 'Pick your Visakhapatnam neighborhood pin directly below, or fill your exact address details manually.'}
              </p>
            )}
          </div>
        )}

        {mode === 'map' && (
          <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B] shrink-0" aria-hidden="true" />
            <span>Tap anywhere on the map or drag the green pin to set your exact delivery doorstep.</span>
          </p>
        )}

        {/* Optional Separate Current GPS Banner */}
        {!gpsNoticeDismissed &&
          (geoPermissionStatus === 'denied' || gpsErrorMeta.code === 'denied') &&
          gpsError && (
            <LocationPermissionNotice
              blockedByPreview={Boolean(gpsErrorMeta.embedded || geoIsEmbedded)}
              message={gpsError}
              busy={gpsBusy}
              onEnable={handleDetectCurrentGps}
              onDismiss={() => setGpsNoticeDismissed(true)}
              enableLabel="Enable Optional GPS"
            />
          )}

        {gpsError && gpsErrorMeta.code !== 'denied' && (
          <p className="text-xs text-[#B45309] dark:text-[#FCD34D]">{gpsError}</p>
        )}

        {currentGps && (
          <div className="p-2.5 rounded-xl bg-[#EFF6FF] dark:bg-[#172554]/30 border border-[#BFDBFE] dark:border-[#1E3A8A] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#1E3A8A] dark:text-[#BFDBFE] min-w-0">
              <Compass className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
              <span className="truncate">
                Your approximate GPS location (blue dot) is separate from your delivery pin
                {currentGps.accuracyMeters ? ` (±${currentGps.accuracyMeters}m)` : ''}.
              </span>
            </div>
            <button
              type="button"
              onClick={handleMovePinToCurrentGps}
              className="px-2.5 h-7 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold cursor-pointer shrink-0 transition-colors"
            >
              Move delivery pin here
            </button>
          </div>
        )}
      </div>

      {/* Interactive Google Map Canvas */}
      <div className="relative w-full h-[320px] sm:h-[360px] bg-[#E5E7EB] dark:bg-[#0D1510]">
        {canRenderLiveMap ? (
          <>
            <GoogleMap
              mapId={MAP_ID}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              defaultCenter={mapDefaultCenter}
              defaultZoom={hasPin ? 16 : activeAreaCenter ? 15 : 13}
              gestureHandling="greedy"
              disableDefaultUI
              clickableIcons={false}
              onClick={handleMapClick}
              style={{ width: '100%', height: '100%' }}
              className="w-full h-full"
            >
              <ServiceAreaCircles areas={deliveryAreas} />
              <MapViewportController target={panTarget} />

              {/* Blue dot: Optional current physical GPS location (NEVER overwrites delivery pin!) */}
              {currentGps && (
                <AdvancedMarker
                  position={{ lat: currentGps.lat, lng: currentGps.lng }}
                  zIndex={15}
                  title="Your approximate current location (GPS)"
                >
                  <div className="relative flex items-center justify-center">
                    <span className="absolute w-7 h-7 rounded-full bg-[#3B82F6]/25 motion-safe:animate-ping" />
                    <span className="w-4 h-4 rounded-full bg-[#2563EB] border-2 border-white shadow-md" />
                  </div>
                </AdvancedMarker>
              )}

              {/* Green draggable pin: Customer selected delivery location */}
              {hasPin && activeLat !== null && activeLng !== null && (
                <AdvancedMarker
                  position={{ lat: activeLat, lng: activeLng }}
                  draggable
                  zIndex={25}
                  onDragEnd={handleMarkerDragEnd}
                  title="Delivery location pin — drag to adjust"
                >
                  <div className="flex flex-col items-center cursor-grab active:cursor-grabbing select-none">
                    <div className="px-2 py-0.5 mb-1 rounded-full bg-[#1C241E] text-white text-[10px] font-bold shadow-lg whitespace-nowrap">
                      Delivery here
                    </div>
                    <div className="w-9 h-9 rounded-full bg-[#1E4631] border-[3px] border-white shadow-xl flex items-center justify-center text-white">
                      <MapPin className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span className="w-2.5 h-1 rounded-full bg-black/35 blur-[1px] -mt-0.5" />
                  </div>
                </AdvancedMarker>
              )}

              <CustomZoomControls
                hasPin={hasPin}
                onCenterPin={() => {
                  if (activeLat !== null && activeLng !== null) {
                    panTo(activeLat, activeLng, 16);
                  }
                }}
              />
            </GoogleMap>

            {/* Helpful 1-tap pin drop prompt when no pin has been placed yet */}
            {!hasPin && (
              <div className="absolute inset-x-3 bottom-3 z-10 flex justify-center pointer-events-none">
                <button
                  type="button"
                  onClick={() => {
                    const matched = activeNeighborhoods.find(
                      (a) => a.name.toLowerCase() === selectedAreaName.trim().toLowerCase(),
                    );
                    if (matched) {
                      handleDropPinOnArea(matched);
                    } else if (activeNeighborhoods[0]) {
                      handleDropPinOnArea(activeNeighborhoods[0]);
                    }
                  }}
                  className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full bg-[#1E4631] hover:bg-[#153323] text-white text-xs font-bold shadow-lg border border-white/25 cursor-pointer transition-all"
                >
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {selectedAreaName && activeAreaCenter
                      ? `Drop Pin on ${selectedAreaName}`
                      : 'Drop Pin in My Area'}
                  </span>
                </button>
              </div>
            )}

            {/* Subtle top helper badge on map */}
            <div className="absolute top-3 left-3 z-10 pointer-events-none flex flex-col gap-1.5">
              <div className="px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#171E18]/95 border border-[#DDD5C4] dark:border-[#2B362C] shadow-sm text-[11px] font-semibold text-[#1C241E] dark:text-[#F1F5F2] inline-flex items-center gap-1.5 w-fit">
                <span className="w-2 h-2 rounded-full bg-[#2B5C3F]" />
                <span>{hasPin ? 'Drag pin or tap map to adjust' : 'Tap map to place delivery pin'}</span>
              </div>
              {reverseBusy && (
                <div className="px-2.5 py-1 rounded-full bg-[#1C241E]/90 text-white text-[11px] font-medium inline-flex items-center gap-1.5 w-fit shadow">
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                  <span>Fetching address...</span>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="w-full h-full flex flex-col justify-between p-4 sm:p-5 bg-[#F4F1EA] dark:bg-[#0D1A12] overflow-y-auto">
            <div className="text-center space-y-1.5 mb-3">
              <div className="w-9 h-9 mx-auto rounded-full bg-[#1E4631]/12 dark:bg-[#2B5C3F]/25 flex items-center justify-center">
                <MapPin className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B]" aria-hidden="true" />
              </div>
              <p className="text-sm font-bold text-[#1C241E] dark:text-white">
                {mapsAuthFailed
                  ? 'Tap Your Area to Drop Delivery Pin'
                  : 'Select Your Neighborhood Pin'}
              </p>
              <p className="text-[11px] text-[#4F5D55] dark:text-[#98A89E] max-w-md mx-auto leading-relaxed">
                {mapsAuthFailed
                  ? 'Google Maps is restricted on this deployed link. Tap your Visakhapatnam area below to set your delivery pin right away.'
                  : 'Tap any active Visakhapatnam neighborhood below to place your delivery pin and continue checkout smoothly.'}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {activeNeighborhoods.map((area) => {
                const center = getAreaReferenceCoords(area.name);
                const isPinnedHere = Boolean(
                  center &&
                    activeLat !== null &&
                    activeLng !== null &&
                    Math.abs(activeLat - center.lat) < 0.004 &&
                    Math.abs(activeLng - center.lng) < 0.004,
                );
                return (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => handleDropPinOnArea(area)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isPinnedHere
                        ? 'bg-[#1E4631] dark:bg-[#2B5C3F] border-[#1E4631] dark:border-[#6EC990] text-white shadow-md'
                        : 'bg-white dark:bg-[#14241B] border-[#DDD5C4] dark:border-[#244233] text-[#1C241E] dark:text-[#ECF5EE] hover:border-[#2B5C3F]'
                    }`}
                  >
                    <MapPin
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isPinnedHere ? 'text-[#86EFAC]' : 'text-[#1E4631] dark:text-[#74B88B]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{area.name}</p>
                      {area.pincode && (
                        <p
                          className={`text-[10px] font-mono tabular-nums ${
                            isPinnedHere ? 'text-[#D6F0DC]' : 'text-[#5C6961] dark:text-[#98A89E]'
                          }`}
                        >
                          {area.pincode}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Selected Location Summary, Coordinates & Service Area Validation */}
      <div className="p-3.5 sm:p-4 bg-white dark:bg-[#171E18] border-t border-[#E5E7EB] dark:border-[#2B362C] space-y-3">
        {pickerError && (
          <div className="p-2.5 rounded-lg bg-[#FFFBEB] dark:bg-[#451A03]/40 border border-[#FDE68A] dark:border-[#92400E] text-xs text-[#92400E] dark:text-[#FCD34D] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{pickerError}</span>
          </div>
        )}

        {pickerSuccess && !pickerError && (
          <div className="p-2.5 rounded-lg bg-[#ECE6D8] dark:bg-[#19261D] border border-[#BBF7D0] dark:border-[#1E5631] text-xs text-[#166534] dark:text-[#86EFAC] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{pickerSuccess}</span>
          </div>
        )}

        {hasPin && activeLat !== null && activeLng !== null ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#9CA3AF]">
                  Selected Delivery Location
                </p>
                <p className="text-xs sm:text-sm font-semibold text-[#111827] dark:text-white leading-snug">
                  {lastFormatted || 'Pin placed — enter or refine street details below'}
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-[#4B5563] dark:text-[#9CA3AF] pt-0.5">
                  <span>
                    Latitude:{' '}
                    <strong className="text-[#111827] dark:text-white">{activeLat.toFixed(6)}</strong>
                  </span>
                  <span>
                    Longitude:{' '}
                    <strong className="text-[#111827] dark:text-white">{activeLng.toFixed(6)}</strong>
                  </span>
                </div>
              </div>

              {serviceEval && (
                <div
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 border shrink-0 max-w-full ${
                    serviceEval.status === 'exact'
                      ? 'bg-[#ECE6D8] dark:bg-[#19261D] border-[#BBF7D0] dark:border-[#1E5631] text-[#166534] dark:text-[#74B88B]'
                      : 'bg-[#FEF2F2] dark:bg-[#2C1616] border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5]'
                  }`}
                >
                  {serviceEval.status === 'exact' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">
                    {serviceEval.status === 'exact'
                      ? serviceEval.message
                      : UNAVAILABLE_LOCATION_MESSAGE}
                  </span>
                </div>
              )}
            </div>

            {onConfirmLocation && (
              <button
                type="button"
                onClick={() =>
                  onConfirmLocation({
                    latitude: activeLat,
                    longitude: activeLng,
                    formattedAddress: lastFormatted,
                  })
                }
                disabled={serviceEval?.status !== 'exact' && serviceEval !== null}
                className={`w-full h-11 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  isLocationConfirmed
                    ? 'bg-[#1E4631]/12 dark:bg-[#2B5C3F]/25 text-[#1E4631] dark:text-[#74B88B] border border-[#2B5C3F]'
                    : 'bg-[#1E4631] hover:bg-[#153323] dark:bg-[#2B5C3F] dark:hover:bg-[#214931] text-white shadow-sm'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isLocationConfirmed ? 'Exact Pin Confirmed' : confirmButtonLabel}
                </span>
              </button>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            <span>No delivery pin placed yet. Search above or tap anywhere on the map.</span>
            <span className="font-mono text-[11px] tabular-nums">Lat: — · Lng: —</span>
          </div>
        )}
      </div>
    </div>
  );
}

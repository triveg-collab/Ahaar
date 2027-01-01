import type {
  AddressType,
  CustomerAddress,
  DeliveryArea,
  DeliveryStatus,
  Order,
  OrderAddressSnapshot,
  OrderStatus,
} from '../types/ahar.ts';

/**
 * Normalizes area / address text for resilient comparison:
 * lowercase, removes punctuation, collapses spaces.
 */
export function normalizeLocationText(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactLocationText(value: string): string {
  return normalizeLocationText(value).replace(/\s+/g, '');
}

/**
 * Levenshtein edit distance for minor spelling differences (never auto-approves uncertain areas).
 */
export function levenshteinDistance(a: string, b: string): number {
  const s = a;
  const t = b;
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

// Well-known spelling aliases strictly used to suggest or verify matches (never invents GPS coords)
const BUILT_IN_AREA_ALIASES: Record<string, string[]> = {
  mvpcolony: ['mbpcolony', 'mvp', 'mvpcolonysector'],
  maddilapalem: ['madilapalem', 'maddilpalem'],
  visalakshinagar: ['visalakshi nagar', 'vishalakshinagar', 'vishalakshi nagar'],
  seethammadhara: ['seethamadhara', 'sitammadhara', 'sithamadhara'],
  hbcolonyroad: ['hbcolony', 'h b colony', 'hbcolonyrd'],
  kmrcolony: ['kmr', 'k m r colony'],
  peddawaltair: ['pedawaltair', 'p waltair'],
  chinnawaltair: ['chinawaltair', 'c waltair'],
  shivajipalem: ['shivaji palem', 'sivajipalem'],
};

export interface ServiceAreaEvaluation {
  status: 'exact' | 'fuzzy_suggestion' | 'inactive' | 'unavailable';
  matchedArea?: DeliveryArea;
  suggestedArea?: DeliveryArea;
  message: string;
}

/**
 * Evaluates a customer-entered area against active/inactive dynamic service areas.
 * - 'exact': normalized/compact match to an active area -> eligible for delivery.
 * - 'fuzzy_suggestion': minor spelling variance -> NOT auto-approved; user must explicitly confirm.
 * - 'inactive': matches a paused/disabled area -> blocked.
 * - 'unavailable': outside serviceable area -> blocked (can still be saved in My Addresses).
 */
export function evaluateServiceArea(
  inputArea: string,
  areas: DeliveryArea[],
  inputPincode?: string,
): ServiceAreaEvaluation {
  const normInput = normalizeLocationText(inputArea);
  const compactInput = compactLocationText(inputArea);
  const cleanPin = String(inputPincode || '').replace(/\D/g, '').slice(0, 6);

  if (!normInput) {
    return {
      status: 'unavailable',
      message: 'Please enter or select a delivery area.',
    };
  }

  // 1. Exact normalized/compact match on name or admin-configured aliases
  for (const area of areas) {
    const areaCompact = compactLocationText(area.name);
    const allCompacts = new Set<string>([
      areaCompact,
      ...(area.aliases || []).map((a) => compactLocationText(a)),
    ]);

    if (allCompacts.has(compactInput)) {
      if (area.isActive) {
        return {
          status: 'exact',
          matchedArea: area,
          message: `Serviceable: ${area.name}${area.pincode ? ` (${area.pincode})` : ''}`,
        };
      }
      return {
        status: 'inactive',
        matchedArea: area,
        message: `Delivery to "${area.name}" is temporarily paused. Please choose another active area or save this address for later.`,
      };
    }
  }

  // 2. Fuzzy spelling / built-in alias suggestion (NEVER auto-approved!)
  let bestArea: DeliveryArea | undefined;
  let bestScore = Infinity;

  for (const area of areas) {
    const areaCompact = compactLocationText(area.name);
    const builtIn = (BUILT_IN_AREA_ALIASES[areaCompact] || []).map(compactLocationText);
    if (builtIn.includes(compactInput)) {
      if (!area.isActive) {
        return {
          status: 'inactive',
          matchedArea: area,
          message: `Delivery to "${area.name}" is temporarily paused.`,
        };
      }
      return {
        status: 'fuzzy_suggestion',
        suggestedArea: area,
        message: `Did you mean "${area.name}"? Please tap to confirm this serviceable area.`,
      };
    }

    const candidates = [areaCompact, ...builtIn, ...(area.aliases || []).map(compactLocationText)];
    for (const cand of candidates) {
      if (!cand) continue;
      if (cand.length >= 4 && compactInput.length >= 4) {
        const dist = levenshteinDistance(compactInput, cand);
        const maxAllowed = cand.length >= 10 ? 3 : 2;
        if (dist > 0 && dist <= maxAllowed && dist < bestScore) {
          bestScore = dist;
          bestArea = area;
        }
      }
    }
  }

  if (bestArea) {
    if (!bestArea.isActive) {
      return {
        status: 'inactive',
        matchedArea: bestArea,
        message: `Did you mean "${bestArea.name}"? Delivery to this area is currently paused.`,
      };
    }
    return {
      status: 'fuzzy_suggestion',
      suggestedArea: bestArea,
      message: `Spelling differs slightly — did you mean "${bestArea.name}"? Confirm it below to proceed.`,
    };
  }

  // 3. Pincode-only hint (still uncertain — never auto-approved!)
  if (cleanPin.length === 6) {
    const pinArea = areas.find(
      (a) => a.isActive && String(a.pincode || '').replace(/\D/g, '') === cleanPin,
    );
    if (pinArea) {
      return {
        status: 'fuzzy_suggestion',
        suggestedArea: pinArea,
        message: `Pincode ${cleanPin} overlaps with "${pinArea.name}", but your entered area "${inputArea}" could not be confirmed automatically. Please verify below.`,
      };
    }
  }

  return {
    status: 'unavailable',
    message: 'Sorry! AHAAR delivery is currently unavailable at this location.',
  };
}

/**
 * Validates numeric latitude & longitude strictly (rejects NaN, out-of-range, and 0,0).
 */
export function isValidCoordinates(lat: unknown, lng: unknown): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) return false;
  return true;
}

export function roundCoord(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

/**
 * Generates a free Google Maps navigation/pin URL using exact coordinates.
 * Never invents coordinates — returns empty string if invalid.
 */
export function buildGoogleMapsUrl(
  lat: number | null | undefined,
  lng: number | null | undefined,
): string {
  if (!isValidCoordinates(lat, lng)) return '';
  return `https://www.google.com/maps/search/?api=1&query=${roundCoord(lat as number)},${roundCoord(lng as number)}`;
}

/**
 * Generates a free Google Maps turn-by-turn directions URL (requires no API key).
 * Uses exact GPS coordinates when valid, otherwise falls back to the formatted address string.
 */
export function buildGoogleMapsNavigationUrl(params: {
  latitude?: number | null;
  longitude?: number | null;
  formattedAddress?: string;
  googleMapsUrl?: string;
}): string {
  if (isValidCoordinates(params.latitude, params.longitude)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${roundCoord(params.latitude as number)},${roundCoord(params.longitude as number)}&travelmode=driving`;
  }
  const cleanAddr = String(params.formattedAddress || '').trim();
  if (cleanAddr.length >= 4) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(cleanAddr)}&travelmode=driving`;
  }
  if (params.googleMapsUrl && isSafeGoogleMapsUrl(params.googleMapsUrl)) {
    return params.googleMapsUrl;
  }
  return '';
}

export function isSafeGoogleMapsUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'www.google.com' || parsed.hostname === 'maps.google.com')
    );
  } catch {
    return false;
  }
}

/**
 * Haversine distance in kilometers between two coordinates.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Reference centroids used for coordinate-based service-area geofencing and map display defaults.
export const VISAKHAPATNAM_CITY_CENTER = { lat: 17.7385, lng: 83.3216 };
export const SERVICE_AREA_MAX_RADIUS_KM = 4.5;
export const NEIGHBORHOOD_REFERENCE_CENTROIDS: Record<string, { lat: number; lng: number }> = {
  maddilapalem: { lat: 17.7385, lng: 83.3216 },
  mvpcolony: { lat: 17.7445, lng: 83.3372 },
  shivajipalem: { lat: 17.7393, lng: 83.3304 },
  chinnawaltair: { lat: 17.7269, lng: 83.3347 },
  peddawaltair: { lat: 17.7314, lng: 83.3389 },
  visalakshinagar: { lat: 17.7568, lng: 83.3474 },
  hbcolonyroad: { lat: 17.7429, lng: 83.3145 },
  seethammadhara: { lat: 17.7438, lng: 83.3095 },
  kmrcolony: { lat: 17.7347, lng: 83.3198 },
};

export const UNAVAILABLE_LOCATION_MESSAGE =
  'Sorry! AHAAR delivery is currently unavailable at this location.';

export function getAreaReferenceCoords(areaName: string): { lat: number; lng: number } | null {
  const key = compactLocationText(areaName);
  return NEIGHBORHOOD_REFERENCE_CENTROIDS[key] || null;
}

/**
 * Coordinate-first service area validation.
 * Uses Haversine distance against active delivery area centroids when valid coordinates exist,
 * falling back to normalized area-name matching when coordinates are absent.
 */
export function evaluateServiceLocation(params: {
  inputArea: string;
  areas: DeliveryArea[];
  inputPincode?: string;
  latitude?: number | null;
  longitude?: number | null;
}): ServiceAreaEvaluation & { distanceKm?: number; validatedBy: 'coordinates' | 'area_name' } {
  const { inputArea, areas, inputPincode, latitude, longitude } = params;
  const hasCoords = isValidCoordinates(latitude, longitude);

  if (hasCoords) {
    const lat = latitude as number;
    const lng = longitude as number;

    let nearestActive: { area: DeliveryArea; dist: number } | null = null;
    let nearestInactive: { area: DeliveryArea; dist: number } | null = null;

    for (const area of areas) {
      const center = getAreaReferenceCoords(area.name);
      if (!center) continue;
      const dist = haversineDistanceKm(lat, lng, center.lat, center.lng);
      if (area.isActive) {
        if (!nearestActive || dist < nearestActive.dist) {
          nearestActive = { area, dist };
        }
      } else if (!nearestInactive || dist < nearestInactive.dist) {
        nearestInactive = { area, dist };
      }
    }

    if (nearestActive && nearestActive.dist <= SERVICE_AREA_MAX_RADIUS_KM) {
      // Prefer the user's typed area if it also resolves to an active area within the radius
      const typedEval = evaluateServiceArea(inputArea, areas, inputPincode);
      const preferred =
        typedEval.status === 'exact' && typedEval.matchedArea
          ? typedEval.matchedArea
          : nearestActive.area;
      return {
        status: 'exact',
        matchedArea: preferred,
        distanceKm: Math.round(nearestActive.dist * 100) / 100,
        validatedBy: 'coordinates',
        message: `Delivery available near ${preferred.name} (${nearestActive.dist.toFixed(1)} km from hub).`,
      };
    }

    if (nearestInactive && nearestInactive.dist <= 3.0) {
      return {
        status: 'inactive',
        matchedArea: nearestInactive.area,
        distanceKm: Math.round(nearestInactive.dist * 100) / 100,
        validatedBy: 'coordinates',
        message: UNAVAILABLE_LOCATION_MESSAGE,
      };
    }

    // Also allow if active areas have no known centroids at all (custom admin areas)
    const anyKnownCentroid = areas.some((a) => a.isActive && Boolean(getAreaReferenceCoords(a.name)));
    if (anyKnownCentroid) {
      return {
        status: 'unavailable',
        distanceKm: nearestActive ? Math.round(nearestActive.dist * 100) / 100 : undefined,
        validatedBy: 'coordinates',
        message: UNAVAILABLE_LOCATION_MESSAGE,
      };
    }
  }

  const nameEval = evaluateServiceArea(inputArea, areas, inputPincode);
  return {
    ...nameEval,
    validatedBy: 'area_name',
    message: nameEval.status === 'unavailable' ? UNAVAILABLE_LOCATION_MESSAGE : nameEval.message,
  };
}

export interface ParsedAddressFields {
  houseFlatNumber?: string;
  buildingName?: string;
  streetRoad?: string;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  formattedAddress?: string;
}

/**
 * Extracts structured address fields from Google Places (New) or Geocoding API address components.
 */
export function parseAddressComponents(
  components: Array<{
    longText?: string;
    shortText?: string;
    long_name?: string;
    short_name?: string;
    types?: string[];
  }> = [],
  formattedAddress?: string,
): ParsedAddressFields {
  const findFirst = (...targetTypes: string[]): string => {
    for (const type of targetTypes) {
      const match = components.find((c) => Array.isArray(c.types) && c.types.includes(type));
      if (match) {
        const val = match.longText || match.long_name || match.shortText || match.short_name || '';
        if (val.trim()) return val.trim();
      }
    }
    return '';
  };

  const subpremise = findFirst('subpremise');
  const streetNumber = findFirst('street_number');
  const premise = findFirst('premise');
  const route = findFirst('route');
  const sublocality = findFirst(
    'sublocality_level_2',
    'sublocality_level_1',
    'neighborhood',
    'sublocality',
  );
  const city = findFirst('locality', 'administrative_area_level_2', 'postal_town');
  const state = findFirst('administrative_area_level_1');
  const pincode = findFirst('postal_code').replace(/\D/g, '').slice(0, 6);

  const houseFlatNumber = subpremise || streetNumber || '';
  const buildingName = premise || '';
  const streetRoad = [route, findFirst('sublocality_level_3')].filter(Boolean).join(', ');

  return {
    houseFlatNumber: houseFlatNumber || undefined,
    buildingName: buildingName || undefined,
    streetRoad: streetRoad || undefined,
    area: sublocality || undefined,
    city: city || undefined,
    state: state || undefined,
    pincode: pincode || undefined,
    formattedAddress: formattedAddress?.trim() || undefined,
  };
}

export const MISMATCH_WARNING_MESSAGE =
  'Your address and map location may not match. Please verify your delivery location.';

/**
 * Checks whether GPS coordinates appear inconsistent with the entered city/area.
 * Returns { mismatch: true, distanceKm, message } when clearly far apart.
 */
export function checkAddressGpsConsistency(params: {
  area: string;
  city?: string;
  latitude?: number | null;
  longitude?: number | null;
}): { mismatch: boolean; distanceKm?: number; message?: string } {
  const { area, city, latitude, longitude } = params;
  if (!isValidCoordinates(latitude, longitude)) {
    return { mismatch: false };
  }
  const lat = latitude as number;
  const lng = longitude as number;
  const areaKey = compactLocationText(area);
  const cityKey = compactLocationText(city || '');
  const isVizagCity =
    !cityKey ||
    cityKey.includes('visakhapatnam') ||
    cityKey.includes('vizag') ||
    Boolean(NEIGHBORHOOD_REFERENCE_CENTROIDS[areaKey]);

  const neighborhoodRef = NEIGHBORHOOD_REFERENCE_CENTROIDS[areaKey];
  if (neighborhoodRef) {
    const dist = haversineDistanceKm(lat, lng, neighborhoodRef.lat, neighborhoodRef.lng);
    if (dist > 12) {
      return {
        mismatch: true,
        distanceKm: Math.round(dist * 10) / 10,
        message: MISMATCH_WARNING_MESSAGE,
      };
    }
    return { mismatch: false, distanceKm: Math.round(dist * 10) / 10 };
  }

  if (isVizagCity) {
    const dist = haversineDistanceKm(
      lat,
      lng,
      VISAKHAPATNAM_CITY_CENTER.lat,
      VISAKHAPATNAM_CITY_CENTER.lng,
    );
    if (dist > 25) {
      return {
        mismatch: true,
        distanceKm: Math.round(dist * 10) / 10,
        message: MISMATCH_WARNING_MESSAGE,
      };
    }
    return { mismatch: false, distanceKm: Math.round(dist * 10) / 10 };
  }

  return { mismatch: false };
}

export interface GpsResult {
  ok: boolean;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  errorCode?: 'insecure' | 'unsupported' | 'denied' | 'unavailable' | 'timeout' | 'invalid';
  errorMessage?: string;
  isEmbeddedFrame?: boolean;
}

function checkIsEmbeddedFrame(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * Browser Geolocation API wrapper handling permission denial, timeouts,
 * unavailable hardware, embedded iframe restrictions, and insecure HTTP environments cleanly.
 */
export function detectBrowserLocation(timeoutMs = 12000): Promise<GpsResult> {
  return new Promise((resolve) => {
    const isEmbeddedFrame = checkIsEmbeddedFrame();

    if (typeof window === 'undefined' || !navigator) {
      resolve({
        ok: false,
        errorCode: 'unsupported',
        isEmbeddedFrame,
        errorMessage: 'Location detection is not supported on this device. You can enter your address manually.',
      });
      return;
    }

    const host = window.location.hostname;
    const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    if (!window.isSecureContext && !isLocalhost) {
      resolve({
        ok: false,
        errorCode: 'insecure',
        isEmbeddedFrame,
        errorMessage:
          'GPS requires a secure HTTPS connection. Please enter your delivery address manually.',
      });
      return;
    }

    if (!navigator.geolocation) {
      resolve({
        ok: false,
        errorCode: 'unsupported',
        isEmbeddedFrame,
        errorMessage:
          'Your browser does not support GPS location. You can enter your address manually.',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = roundCoord(pos.coords.latitude);
        const lng = roundCoord(pos.coords.longitude);
        if (!isValidCoordinates(lat, lng)) {
          resolve({
            ok: false,
            errorCode: 'invalid',
            isEmbeddedFrame,
            errorMessage:
              'Received invalid GPS coordinates. Please try again or enter your address manually.',
          });
          return;
        }
        resolve({
          ok: true,
          latitude: lat,
          longitude: lng,
          accuracyMeters: Math.round(pos.coords.accuracy || 0),
          isEmbeddedFrame,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          const msgLower = String(err.message || '').toLowerCase();
          const blockedByPolicy =
            isEmbeddedFrame ||
            msgLower.includes('permissions policy') ||
            msgLower.includes('disabled in this document');
          resolve({
            ok: false,
            errorCode: 'denied',
            isEmbeddedFrame: blockedByPolicy,
            errorMessage: blockedByPolicy
              ? 'GPS is optional — location access is blocked in this embedded preview or by your browser settings. Open AHAAR in a new tab to use GPS, or simply continue with your address.'
              : 'GPS is optional — location permission is turned off in your browser settings. Click the lock/site-settings icon in the address bar to allow Location, or simply continue with your address.',
          });
        } else if (err.code === err.TIMEOUT) {
          resolve({
            ok: false,
            errorCode: 'timeout',
            isEmbeddedFrame,
            errorMessage:
              'Location detection timed out. Try again or continue by entering your address manually.',
          });
        } else {
          resolve({
            ok: false,
            errorCode: 'unavailable',
            isEmbeddedFrame,
            errorMessage:
              'GPS location is currently unavailable on this device. You can enter your delivery address manually.',
          });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 0,
      },
    );
  });
}

export function formatAddressSummary(parts: {
  houseFlatNumber: string;
  buildingName?: string;
  streetRoad: string;
  landmark?: string;
  area: string;
  city?: string;
  state?: string;
  pincode?: string;
}): string {
  return [
    parts.houseFlatNumber,
    parts.buildingName,
    parts.streetRoad,
    parts.landmark ? `Near ${parts.landmark}` : '',
    parts.area,
    [parts.city, parts.state].filter(Boolean).join(', '),
    parts.pincode ? `- ${parts.pincode}` : '',
  ]
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(', ');
}

export function buildDuplicateAddressKey(addr: {
  receiverMobile: string;
  houseFlatNumber: string;
  area: string;
  pincode: string;
}): string {
  const digits = addr.receiverMobile.replace(/\D/g, '').slice(-10);
  return [
    digits,
    compactLocationText(addr.houseFlatNumber),
    compactLocationText(addr.area),
    addr.pincode.replace(/\D/g, '').slice(0, 6),
  ].join('|');
}

export function isDuplicateAddress(
  candidate: {
    receiverMobile: string;
    houseFlatNumber: string;
    area: string;
    pincode: string;
  },
  existingList: CustomerAddress[],
  ignoreId?: string,
): boolean {
  const targetKey = buildDuplicateAddressKey(candidate);
  return existingList.some(
    (item) => item.id !== ignoreId && buildDuplicateAddressKey(item) === targetKey,
  );
}

export function orderStatusToDeliveryStatus(status: OrderStatus): DeliveryStatus {
  switch (status) {
    case 'confirmed':
      return 'Pending';
    case 'packing':
      return 'Accepted';
    case 'out_for_delivery':
      return 'Out for Delivery';
    case 'delivered':
      return 'Delivered';
    case 'cancelled':
      return 'Cancelled';
    default:
      return 'Pending';
  }
}

export function deliveryStatusToOrderStatus(status: DeliveryStatus): OrderStatus {
  switch (status) {
    case 'Pending':
    case 'Assigned':
      return 'confirmed';
    case 'Accepted':
    case 'Picked Up':
      return 'packing';
    case 'Out for Delivery':
      return 'out_for_delivery';
    case 'Delivered':
      return 'delivered';
    case 'Failed Delivery':
      return 'packing';
    case 'Cancelled':
      return 'cancelled';
    default:
      return 'confirmed';
  }
}

export function resolveOrderDeliveryStatus(order: Order): DeliveryStatus {
  if (order.deliveryStatus) return order.deliveryStatus;
  return orderStatusToDeliveryStatus(order.orderStatus);
}

export function getOrderSnapshot(order: Order): OrderAddressSnapshot {
  if (order.deliveryAddressSnapshot) {
    return order.deliveryAddressSnapshot;
  }
  const lat = order.deliveryLocation?.latitude ?? null;
  const lng = order.deliveryLocation?.longitude ?? null;
  return {
    receiverName: order.customerName,
    receiverMobile: order.mobileNumber,
    houseFlatNumber: order.flatNumber,
    streetRoad: order.fullAddress,
    area: order.deliveryArea,
    city: 'Visakhapatnam',
    state: 'Andhra Pradesh',
    pincode: '',
    landmark: order.landmark,
    fullFormattedAddress: formatAddressSummary({
      houseFlatNumber: order.flatNumber,
      streetRoad: order.fullAddress,
      landmark: order.landmark,
      area: order.deliveryArea,
      city: 'Visakhapatnam',
      state: 'Andhra Pradesh',
    }),
    addressType: 'home' as AddressType,
    latitude: lat,
    longitude: lng,
    googleMapsUrl: order.googleMapsUrl || buildGoogleMapsUrl(lat, lng),
    locationConfirmed: Boolean(order.deliveryLocation?.confirmed),
    locationMismatchWarning: false,
  };
}

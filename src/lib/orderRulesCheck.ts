/**
 * Pure, shared helpers that sanitize and preflight-validate order payloads
 * against firestore.rules (isValidOrder / isValidAddressSnapshot / isValidDeliveryLocation).
 *
 * Security & privacy note:
 * Diagnostic helpers return only field names, primitive types, lengths, and null flags —
 * never raw addresses, mobile numbers, emails, or auth tokens.
 */

export interface OrderRuleViolation {
  field: string;
  rule: string;
  actualType: string;
  length?: number;
  isNull?: boolean;
}

export interface OrderPreflightResult {
  ok: boolean;
  violations: OrderRuleViolation[];
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const ORDER_NUMBER_RE = /^[A-Z0-9-]+$/;
const MOBILE_RE = /^[0-9+\-\s]{10,15}$/;
const SAFE_MAPS_URL_RE = /^https:\/\/(www|maps)\.google\.com\/.*/;

const REQUIRED_ORDER_KEYS = [
  'id',
  'orderNumber',
  'userId',
  'customerName',
  'mobileNumber',
  'deliveryArea',
  'fullAddress',
  'flatNumber',
  'landmark',
  'deliveryTiming',
  'itemCount',
  'itemsSummary',
  'totalWeightKg',
  'subtotal',
  'deliveryCharge',
  'finalTotal',
  'paymentStatus',
  'paymentProvider',
  'razorpayOrderId',
  'razorpayPaymentId',
  'orderStatus',
  'n8nStatus',
  'createdAt',
  'updatedAt',
] as const;

const ALLOWED_ORDER_KEYS = new Set<string>([
  ...REQUIRED_ORDER_KEYS,
  'userEmail',
  'deliveryInstructions',
  'preferredDeliverySlot',
  'deliveryStatus',
  'deliveryAddressSnapshot',
  'deliveryLocation',
  'googleMapsUrl',
  'sheetsSyncStatus',
  'sheetsSyncedAt',
  'sheetsSyncError',
  'sheetsSyncAttempts',
  'sheetsRowNumber',
  'assignedPartnerId',
  'assignedPartnerUid',
  'assignedPartnerEmail',
  'assignedPartnerName',
  'assignedPartnerActive',
  'deliveryDate',
  'deliveryNote',
  'failedReason',
  'deliveredAt',
]);

const REQUIRED_SNAPSHOT_KEYS = [
  'receiverName',
  'receiverMobile',
  'houseFlatNumber',
  'streetRoad',
  'area',
  'city',
  'state',
  'pincode',
  'landmark',
  'fullFormattedAddress',
  'addressType',
  'locationConfirmed',
  'locationMismatchWarning',
] as const;

const ALLOWED_SNAPSHOT_KEYS = new Set<string>([
  ...REQUIRED_SNAPSHOT_KEYS,
  'addressId',
  'alternateMobile',
  'buildingName',
  'deliveryInstructions',
  'latitude',
  'longitude',
  'googleMapsUrl',
  'snapshotCreatedAt',
]);

const ALLOWED_PAYMENT_STATUS = new Set(['pending', 'paid', 'failed', 'refunded']);
const ALLOWED_ORDER_STATUS = new Set([
  'confirmed',
  'packing',
  'out_for_delivery',
  'delivered',
  'cancelled',
]);
const ALLOWED_DELIVERY_STATUS = new Set([
  'Pending',
  'Assigned',
  'Accepted',
  'Picked Up',
  'Out for Delivery',
  'Delivered',
  'Failed Delivery',
  'Cancelled',
]);
const ALLOWED_N8N_STATUS = new Set(['sent', 'not_configured', 'failed']);
const ALLOWED_SHEETS_STATUS = new Set(['PENDING', 'SYNCED', 'FAILED']);
const ALLOWED_ADDRESS_TYPE = new Set(['home', 'office', 'other']);
const ALLOWED_LOCATION_SOURCE = new Set(['gps', 'manual', 'saved_address']);

function sanitizeAddressSnapshot(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  for (const [k, v] of Object.entries(src)) {
    if (v === undefined) continue;
    // Omit optional fields when null or empty string so strict or older rulesets accept them.
    if (
      (k === 'addressId' ||
        k === 'alternateMobile' ||
        k === 'buildingName' ||
        k === 'deliveryInstructions' ||
        k === 'googleMapsUrl' ||
        k === 'snapshotCreatedAt') &&
      (v === null || v === '')
    ) {
      continue;
    }
    if ((k === 'latitude' || k === 'longitude') && v === null) {
      continue;
    }
    out[k] = v;
  }

  return out;
}

/**
 * Strips optional null/empty fields from an order document before writing to Firestore
 * while preserving every required field listed in firestore.rules `isValidOrder`.
 *
 * Also omits `preferredDeliverySlot` from the stored Firestore document because
 * `deliveryTiming` already carries the full evening window label, keeping compatibility
 * with older rulesets that do not include `preferredDeliverySlot` in `hasOnly`.
 */
export function sanitizeOrderPayloadForFirestore(
  orderFields: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  for (const [k, v] of Object.entries(orderFields)) {
    if (v === undefined) continue;
    if (k === 'preferredDeliverySlot') continue;
    if (k === 'deliveryLocation' && v === null) continue;
    if (k === 'sheetsRowNumber' && v === null) continue;
    if (
      (k === 'userEmail' ||
        k === 'deliveryInstructions' ||
        k === 'googleMapsUrl' ||
        k === 'sheetsSyncedAt' ||
        k === 'sheetsSyncError') &&
      (v === null || v === '')
    ) {
      continue;
    }
    if (k === 'deliveryAddressSnapshot') {
      const cleanedSnap = sanitizeAddressSnapshot(v);
      if (cleanedSnap) {
        out[k] = cleanedSnap;
      }
      continue;
    }
    out[k] = v;
  }

  return out;
}

function typeOfValue(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

function isFiniteNumberInRange(v: unknown, min: number, max: number, minExclusive = false): boolean {
  if (typeof v !== 'number' || !Number.isFinite(v)) return false;
  if (minExclusive ? v <= min : v < min) return false;
  return v <= max;
}

/**
 * Validates an order document against the non-timestamp constraints in firestore.rules.
 * Used before REST `:commit` and Web SDK `setDoc` to catch schema drift locally with
 * clear, non-PII diagnostics.
 */
export function validateOrderPayloadForFirestoreRules(
  orderId: string,
  data: Record<string, unknown>,
): OrderPreflightResult {
  const violations: OrderRuleViolation[] = [];
  const push = (field: string, rule: string, value: unknown) => {
    const entry: OrderRuleViolation = {
      field,
      rule,
      actualType: typeOfValue(value),
    };
    if (value === null) entry.isNull = true;
    if (typeof value === 'string') entry.length = value.length;
    violations.push(entry);
  };

  if (!VALID_ID_RE.test(orderId) || orderId.length < 1 || orderId.length > 128) {
    push('orderId', 'validId', orderId);
  }

  for (const key of REQUIRED_ORDER_KEYS) {
    if (key === 'createdAt' || key === 'updatedAt') continue;
    if (!(key in data) || data[key] === undefined) {
      push(key, 'required', undefined);
    }
  }
  for (const key of Object.keys(data)) {
    if (!ALLOWED_ORDER_KEYS.has(key)) {
      push(key, 'unexpectedKey', data[key]);
    }
  }

  if (data.id !== orderId) push('id', 'mustEqualOrderId', data.id);
  if (typeof data.id !== 'string' || !VALID_ID_RE.test(data.id)) {
    push('id', 'validId', data.id);
  }
  if (
    typeof data.orderNumber !== 'string' ||
    data.orderNumber.length < 4 ||
    data.orderNumber.length > 40 ||
    !ORDER_NUMBER_RE.test(data.orderNumber)
  ) {
    push('orderNumber', 'format', data.orderNumber);
  }
  if (typeof data.userId !== 'string' || !VALID_ID_RE.test(data.userId) || data.userId.length > 128) {
    push('userId', 'validId', data.userId);
  }
  if ('userEmail' in data && (typeof data.userEmail !== 'string' || data.userEmail.length > 160)) {
    push('userEmail', 'string<=160', data.userEmail);
  }
  if (typeof data.customerName !== 'string' || data.customerName.length < 2 || data.customerName.length > 120) {
    push('customerName', 'string 2..120', data.customerName);
  }
  if (typeof data.mobileNumber !== 'string' || !MOBILE_RE.test(data.mobileNumber)) {
    push('mobileNumber', 'mobileRegex 10..15', data.mobileNumber);
  }
  if (typeof data.deliveryArea !== 'string' || data.deliveryArea.length < 2 || data.deliveryArea.length > 100) {
    push('deliveryArea', 'string 2..100', data.deliveryArea);
  }
  if (typeof data.fullAddress !== 'string' || data.fullAddress.length < 5 || data.fullAddress.length > 300) {
    push('fullAddress', 'string 5..300', data.fullAddress);
  }
  if (typeof data.flatNumber !== 'string' || data.flatNumber.length < 1 || data.flatNumber.length > 80) {
    push('flatNumber', 'string 1..80', data.flatNumber);
  }
  if (typeof data.landmark !== 'string' || data.landmark.length > 120) {
    push('landmark', 'string<=120', data.landmark);
  }
  if (
    'deliveryInstructions' in data &&
    (typeof data.deliveryInstructions !== 'string' || data.deliveryInstructions.length > 300)
  ) {
    push('deliveryInstructions', 'string<=300', data.deliveryInstructions);
  }
  if (typeof data.deliveryTiming !== 'string' || data.deliveryTiming.length < 1 || data.deliveryTiming.length > 60) {
    push('deliveryTiming', 'string 1..60', data.deliveryTiming);
  }
  if (
    'preferredDeliverySlot' in data &&
    (typeof data.preferredDeliverySlot !== 'string' || data.preferredDeliverySlot.length > 40)
  ) {
    push('preferredDeliverySlot', 'string<=40', data.preferredDeliverySlot);
  }
  if (!isFiniteNumberInRange(data.itemCount, 1, 100)) {
    push('itemCount', 'number 1..100', data.itemCount);
  }
  if (typeof data.itemsSummary !== 'string' || data.itemsSummary.length < 1 || data.itemsSummary.length > 500) {
    push('itemsSummary', 'string 1..500', data.itemsSummary);
  }
  if (!isFiniteNumberInRange(data.totalWeightKg, 0, 500, true)) {
    push('totalWeightKg', 'number >0..500', data.totalWeightKg);
  }
  if (!isFiniteNumberInRange(data.subtotal, 0, 500000, true)) {
    push('subtotal', 'number >0..500000', data.subtotal);
  }
  if (!isFiniteNumberInRange(data.deliveryCharge, 0, 50000)) {
    push('deliveryCharge', 'number 0..50000', data.deliveryCharge);
  }
  if (!isFiniteNumberInRange(data.finalTotal, 0, 550000, true)) {
    push('finalTotal', 'number >0..550000', data.finalTotal);
  }
  if (typeof data.paymentStatus !== 'string' || !ALLOWED_PAYMENT_STATUS.has(data.paymentStatus)) {
    push('paymentStatus', 'enum', data.paymentStatus);
  }
  if (typeof data.paymentProvider !== 'string' || data.paymentProvider.length < 1 || data.paymentProvider.length > 40) {
    push('paymentProvider', 'string 1..40', data.paymentProvider);
  }
  if (typeof data.razorpayOrderId !== 'string' || data.razorpayOrderId.length < 1 || data.razorpayOrderId.length > 100) {
    push('razorpayOrderId', 'string 1..100', data.razorpayOrderId);
  }
  if (typeof data.razorpayPaymentId !== 'string' || data.razorpayPaymentId.length < 1 || data.razorpayPaymentId.length > 100) {
    push('razorpayPaymentId', 'string 1..100', data.razorpayPaymentId);
  }
  if (typeof data.orderStatus !== 'string' || !ALLOWED_ORDER_STATUS.has(data.orderStatus)) {
    push('orderStatus', 'enum', data.orderStatus);
  }
  if (
    'deliveryStatus' in data &&
    (typeof data.deliveryStatus !== 'string' || !ALLOWED_DELIVERY_STATUS.has(data.deliveryStatus))
  ) {
    push('deliveryStatus', 'enum', data.deliveryStatus);
  }
  if (typeof data.n8nStatus !== 'string' || !ALLOWED_N8N_STATUS.has(data.n8nStatus)) {
    push('n8nStatus', 'enum', data.n8nStatus);
  }
  if (
    'googleMapsUrl' in data &&
    (typeof data.googleMapsUrl !== 'string' ||
      data.googleMapsUrl.length > 300 ||
      (data.googleMapsUrl !== '' && !SAFE_MAPS_URL_RE.test(data.googleMapsUrl)))
  ) {
    push('googleMapsUrl', 'safeMapsUrl', data.googleMapsUrl);
  }
  if (
    'sheetsSyncStatus' in data &&
    (typeof data.sheetsSyncStatus !== 'string' || !ALLOWED_SHEETS_STATUS.has(data.sheetsSyncStatus))
  ) {
    push('sheetsSyncStatus', 'enum', data.sheetsSyncStatus);
  }
  if ('sheetsSyncedAt' in data && (typeof data.sheetsSyncedAt !== 'string' || data.sheetsSyncedAt.length > 40)) {
    push('sheetsSyncedAt', 'string<=40', data.sheetsSyncedAt);
  }
  if ('sheetsSyncError' in data && (typeof data.sheetsSyncError !== 'string' || data.sheetsSyncError.length > 240)) {
    push('sheetsSyncError', 'string<=240', data.sheetsSyncError);
  }
  if ('sheetsSyncAttempts' in data && !isFiniteNumberInRange(data.sheetsSyncAttempts, 0, 1000)) {
    push('sheetsSyncAttempts', 'number 0..1000', data.sheetsSyncAttempts);
  }
  if (
    'sheetsRowNumber' in data &&
    data.sheetsRowNumber !== null &&
    !isFiniteNumberInRange(data.sheetsRowNumber, 1, 1000000)
  ) {
    push('sheetsRowNumber', 'null|number 1..1000000', data.sheetsRowNumber);
  }

  if ('deliveryLocation' in data && data.deliveryLocation !== null) {
    const loc = data.deliveryLocation as Record<string, unknown>;
    if (!loc || typeof loc !== 'object' || Array.isArray(loc)) {
      push('deliveryLocation', 'null|map', data.deliveryLocation);
    } else {
      const allowedLoc = new Set(['latitude', 'longitude', 'source', 'confirmed']);
      for (const k of allowedLoc) {
        if (!(k in loc)) push(`deliveryLocation.${k}`, 'required', undefined);
      }
      for (const k of Object.keys(loc)) {
        if (!allowedLoc.has(k)) push(`deliveryLocation.${k}`, 'unexpectedKey', loc[k]);
      }
      if (!isFiniteNumberInRange(loc.latitude, -90, 90)) {
        push('deliveryLocation.latitude', 'number -90..90', loc.latitude);
      }
      if (!isFiniteNumberInRange(loc.longitude, -180, 180)) {
        push('deliveryLocation.longitude', 'number -180..180', loc.longitude);
      }
      if (typeof loc.source !== 'string' || !ALLOWED_LOCATION_SOURCE.has(loc.source)) {
        push('deliveryLocation.source', 'enum', loc.source);
      }
      if (typeof loc.confirmed !== 'boolean') {
        push('deliveryLocation.confirmed', 'bool', loc.confirmed);
      }
    }
  }

  if ('deliveryAddressSnapshot' in data) {
    const snap = data.deliveryAddressSnapshot as Record<string, unknown>;
    if (!snap || typeof snap !== 'object' || Array.isArray(snap)) {
      push('deliveryAddressSnapshot', 'map', data.deliveryAddressSnapshot);
    } else {
      for (const k of REQUIRED_SNAPSHOT_KEYS) {
        if (!(k in snap) || snap[k] === undefined) {
          push(`deliveryAddressSnapshot.${k}`, 'required', undefined);
        }
      }
      for (const k of Object.keys(snap)) {
        if (!ALLOWED_SNAPSHOT_KEYS.has(k)) {
          push(`deliveryAddressSnapshot.${k}`, 'unexpectedKey', snap[k]);
        }
      }
      if (typeof snap.receiverName !== 'string' || snap.receiverName.length < 2 || snap.receiverName.length > 120) {
        push('deliveryAddressSnapshot.receiverName', 'string 2..120', snap.receiverName);
      }
      if (typeof snap.receiverMobile !== 'string' || snap.receiverMobile.length < 10 || snap.receiverMobile.length > 15) {
        push('deliveryAddressSnapshot.receiverMobile', 'string 10..15', snap.receiverMobile);
      }
      if (
        'alternateMobile' in snap &&
        (typeof snap.alternateMobile !== 'string' ||
          (snap.alternateMobile.length > 0 && !MOBILE_RE.test(snap.alternateMobile)))
      ) {
        push('deliveryAddressSnapshot.alternateMobile', 'empty|mobileRegex', snap.alternateMobile);
      }
      if (
        typeof snap.houseFlatNumber !== 'string' ||
        snap.houseFlatNumber.length < 1 ||
        snap.houseFlatNumber.length > 80
      ) {
        push('deliveryAddressSnapshot.houseFlatNumber', 'string 1..80', snap.houseFlatNumber);
      }
      if (
        'buildingName' in snap &&
        (typeof snap.buildingName !== 'string' || snap.buildingName.length > 120)
      ) {
        push('deliveryAddressSnapshot.buildingName', 'string<=120', snap.buildingName);
      }
      if (typeof snap.streetRoad !== 'string' || snap.streetRoad.length < 3 || snap.streetRoad.length > 300) {
        push('deliveryAddressSnapshot.streetRoad', 'string 3..300', snap.streetRoad);
      }
      if (typeof snap.area !== 'string' || snap.area.length < 2 || snap.area.length > 100) {
        push('deliveryAddressSnapshot.area', 'string 2..100', snap.area);
      }
      if (typeof snap.city !== 'string' || snap.city.length < 2 || snap.city.length > 80) {
        push('deliveryAddressSnapshot.city', 'string 2..80', snap.city);
      }
      if (typeof snap.state !== 'string' || snap.state.length < 2 || snap.state.length > 80) {
        push('deliveryAddressSnapshot.state', 'string 2..80', snap.state);
      }
      if (typeof snap.pincode !== 'string' || snap.pincode.length > 10) {
        push('deliveryAddressSnapshot.pincode', 'string<=10', snap.pincode);
      }
      if (typeof snap.landmark !== 'string' || snap.landmark.length > 120) {
        push('deliveryAddressSnapshot.landmark', 'string<=120', snap.landmark);
      }
      if (
        'deliveryInstructions' in snap &&
        (typeof snap.deliveryInstructions !== 'string' || snap.deliveryInstructions.length > 300)
      ) {
        push('deliveryAddressSnapshot.deliveryInstructions', 'string<=300', snap.deliveryInstructions);
      }
      if (
        typeof snap.fullFormattedAddress !== 'string' ||
        snap.fullFormattedAddress.length < 5 ||
        snap.fullFormattedAddress.length > 600
      ) {
        push('deliveryAddressSnapshot.fullFormattedAddress', 'string 5..600', snap.fullFormattedAddress);
      }
      if (typeof snap.addressType !== 'string' || !ALLOWED_ADDRESS_TYPE.has(snap.addressType)) {
        push('deliveryAddressSnapshot.addressType', 'enum', snap.addressType);
      }
      if ('addressId' in snap && (typeof snap.addressId !== 'string' || snap.addressId.length > 128)) {
        push('deliveryAddressSnapshot.addressId', 'string<=128', snap.addressId);
      }
      if (
        'latitude' in snap &&
        snap.latitude !== null &&
        !isFiniteNumberInRange(snap.latitude, -90, 90)
      ) {
        push('deliveryAddressSnapshot.latitude', 'null|number -90..90', snap.latitude);
      }
      if (
        'longitude' in snap &&
        snap.longitude !== null &&
        !isFiniteNumberInRange(snap.longitude, -180, 180)
      ) {
        push('deliveryAddressSnapshot.longitude', 'null|number -180..180', snap.longitude);
      }
      if (
        'googleMapsUrl' in snap &&
        (typeof snap.googleMapsUrl !== 'string' ||
          snap.googleMapsUrl.length > 300 ||
          (snap.googleMapsUrl !== '' && !SAFE_MAPS_URL_RE.test(snap.googleMapsUrl)))
      ) {
        push('deliveryAddressSnapshot.googleMapsUrl', 'safeMapsUrl', snap.googleMapsUrl);
      }
      if (
        'snapshotCreatedAt' in snap &&
        (typeof snap.snapshotCreatedAt !== 'string' || snap.snapshotCreatedAt.length > 40)
      ) {
        push('deliveryAddressSnapshot.snapshotCreatedAt', 'string<=40', snap.snapshotCreatedAt);
      }
      if (typeof snap.locationConfirmed !== 'boolean') {
        push('deliveryAddressSnapshot.locationConfirmed', 'bool', snap.locationConfirmed);
      }
      if (typeof snap.locationMismatchWarning !== 'boolean') {
        push('deliveryAddressSnapshot.locationMismatchWarning', 'bool', snap.locationMismatchWarning);
      }
    }
  }

  return { ok: violations.length === 0, violations };
}

/**
 * Produces a non-PII structural summary of an order payload for permission-denied diagnostics.
 */
export function summarizeOrderFieldShapes(
  data: Record<string, unknown>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === null) {
      out[k] = 'null';
    } else if (typeof v === 'string') {
      out[k] = `string(len=${v.length})`;
    } else if (typeof v === 'number') {
      out[k] = Number.isFinite(v) ? `number(${Number.isInteger(v) ? 'int' : 'float'})` : 'number(NaN/Inf)';
    } else if (typeof v === 'boolean') {
      out[k] = 'bool';
    } else if (k === 'deliveryAddressSnapshot' && typeof v === 'object') {
      out[k] = `map(keys=${Object.keys(v as Record<string, unknown>).sort().join(',')})`;
    } else if (k === 'deliveryLocation' && typeof v === 'object') {
      out[k] = `map(keys=${Object.keys(v as Record<string, unknown>).sort().join(',')})`;
    } else if (typeof v === 'object') {
      out[k] = 'object/sentinel';
    } else {
      out[k] = typeof v;
    }
  }
  return out;
}

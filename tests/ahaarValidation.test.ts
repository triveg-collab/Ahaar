import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SEED_DELIVERY_AREAS,
  SEED_DELIVERY_SETTINGS,
  SEED_PRODUCTS,
} from '../src/data/seedCatalog.ts';
import {
  computeDeliveryCharge,
  computeUnitPrice,
  DEFAULT_DELIVERY_EVENING_SLOTS,
  formatDeliveryTiming,
  normalizeDeliverySlot,
  parseWeightGrams,
  resolveDeliverySlots,
} from '../src/lib/pricing.ts';
import {
  buildGoogleMapsUrl,
  evaluateServiceLocation,
  isValidCoordinates,
} from '../src/lib/location.ts';
import { dirtyDozenPayloads, legitimatePayloads } from '../firestore.rules.test.ts';
import {
  sanitizeOrderPayloadForFirestore,
  summarizeOrderFieldShapes,
  validateOrderPayloadForFirestoreRules,
} from '../src/lib/orderRulesCheck.ts';

test('pricing: delivery fee is ₹50 up to 5 kg and +₹2.50 per extra kg rounded up (no free first order)', () => {
  assert.equal(computeDeliveryCharge(0, SEED_DELIVERY_SETTINGS), 0);
  assert.equal(computeDeliveryCharge(1, SEED_DELIVERY_SETTINGS), 50);
  assert.equal(computeDeliveryCharge(5, SEED_DELIVERY_SETTINGS), 50);
  assert.equal(computeDeliveryCharge(5.1, SEED_DELIVERY_SETTINGS), 52.5);
  assert.equal(computeDeliveryCharge(6, SEED_DELIVERY_SETTINGS), 52.5);
  assert.equal(computeDeliveryCharge(7.2, SEED_DELIVERY_SETTINGS), 57.5);
});

test('pricing: parseWeightGrams and computeUnitPrice handle 100g to 20kg, pcs, and bunches', () => {
  assert.equal(parseWeightGrams('250 g'), 250);
  assert.equal(parseWeightGrams('1.5 kg'), 1500);
  assert.equal(parseWeightGrams('2 bunches'), 400);
  assert.equal(parseWeightGrams('3 pcs'), 1050);
  assert.equal(parseWeightGrams('custom', 750), 750);
  assert.equal(parseWeightGrams('custom', 10), 100);
  assert.equal(parseWeightGrams('custom', 50000), 20000);
  assert.equal(computeUnitPrice(60, 250), 15);
  assert.equal(computeUnitPrice(60, 1000), 60);
});

test('evening delivery slots: resolve, normalize, and fit Firestore 60-char rule limit', () => {
  const slots = resolveDeliverySlots(SEED_DELIVERY_SETTINGS);
  assert.deepEqual(slots, [...DEFAULT_DELIVERY_EVENING_SLOTS]);
  assert.equal(normalizeDeliverySlot('5:00 PM - 7:00 PM', SEED_DELIVERY_SETTINGS), '5:00 PM – 7:00 PM');
  assert.equal(normalizeDeliverySlot('invalid slot', SEED_DELIVERY_SETTINGS), '7:00 PM – 9:00 PM');
  assert.equal(normalizeDeliverySlot(undefined, SEED_DELIVERY_SETTINGS), '7:00 PM – 9:00 PM');

  for (const slot of slots) {
    const timing = formatDeliveryTiming(SEED_DELIVERY_SETTINGS.deliveryTimingLabel, slot);
    assert.ok(timing.length >= 1 && timing.length <= 60, `timing exceeds 60 chars: ${timing}`);
    assert.ok(timing.includes(slot));
  }
  const longTiming = formatDeliveryTiming('Tomorrow Evening Special Harvest Window Label Over Limit', '7:00 PM – 9:00 PM');
  assert.ok(longTiming.length <= 60);
});

test('service area validation: all 9 Vizag neighborhoods are eligible and out-of-area is rejected', () => {
  assert.equal(SEED_DELIVERY_AREAS.length, 9);
  for (const area of SEED_DELIVERY_AREAS) {
    const res = evaluateServiceLocation({
      inputArea: area.name,
      inputPincode: area.pincode,
      areas: SEED_DELIVERY_AREAS,
    });
    assert.equal(res.status, 'exact', `Expected ${area.name} to be eligible`);
    assert.equal(res.matchedArea?.id, area.id);
    assert.equal(res.validatedBy, 'area_name');
  }

  // Coordinate-based geofencing inside MVP Colony
  const mvpCoords = evaluateServiceLocation({
    inputArea: 'MVP Colony',
    latitude: 17.7448,
    longitude: 83.3372,
    areas: SEED_DELIVERY_AREAS,
  });
  assert.equal(mvpCoords.status, 'exact');
  assert.equal(mvpCoords.validatedBy, 'coordinates');

  // Far outside Visakhapatnam (Hyderabad coords) must be rejected
  const outside = evaluateServiceLocation({
    inputArea: 'MVP Colony',
    latitude: 17.385,
    longitude: 78.4867,
    areas: SEED_DELIVERY_AREAS,
  });
  assert.equal(outside.status, 'unavailable');

  // Alias / fuzzy suggestion
  const misspelled = evaluateServiceLocation({
    inputArea: 'Seethamadhara',
    areas: SEED_DELIVERY_AREAS,
  });
  assert.ok(
    misspelled.status === 'exact' || misspelled.status === 'fuzzy_suggestion',
    `Expected exact or fuzzy_suggestion, got ${misspelled.status}`,
  );
});

test('coordinates & locationConfirmed integrity', () => {
  assert.equal(isValidCoordinates(17.7448, 83.3372), true);
  assert.equal(isValidCoordinates(null, null), false);
  assert.equal(isValidCoordinates(0, 0), false);
  assert.equal(isValidCoordinates(95, 83.3), false);
  assert.equal(buildGoogleMapsUrl(null, null), '');
  assert.match(
    buildGoogleMapsUrl(17.7448, 83.3372),
    /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=17\.7448,83\.3372$/,
  );

  // Confirming without coordinates must evaluate to false
  const confirmedWithoutCoords = isValidCoordinates(null, null) && true;
  assert.equal(confirmedWithoutCoords, false);
});

test('catalog integrity: 16 seeded vegetables with bilingual names and valid prices', () => {
  assert.equal(SEED_PRODUCTS.length, 16);
  for (const p of SEED_PRODUCTS) {
    assert.ok(p.name.length >= 2);
    assert.ok(p.teluguName && p.teluguName.length >= 1, `Missing teluguName on ${p.id}`);
    assert.ok(p.pricePerKg > 0);
    assert.ok(p.quantityOptions.length >= 1);
  }
});

test('firestore rules payload contract matches required/allowed keys and regexes', () => {
  assert.ok(dirtyDozenPayloads.length >= 12);
  assert.equal(legitimatePayloads.length, 1);

  const valid = legitimatePayloads[0].payload;
  assert.match(valid.orderNumber, /^[A-Z0-9-]+$/);
  assert.match(valid.mobileNumber, /^[0-9+\-\s]{10,15}$/);
  assert.match(valid.deliveryAddressSnapshot.receiverMobile, /^[0-9+\-\s]{10,15}$/);
  assert.match(valid.deliveryAddressSnapshot.alternateMobile, /^[0-9+\-\s]{10,15}$/);
  assert.ok(valid.deliveryTiming.length <= 60);
  assert.ok(valid.preferredDeliverySlot.length <= 40);
  assert.ok(valid.fullAddress.length >= 5 && valid.fullAddress.length <= 300);
  assert.ok(valid.deliveryAddressSnapshot.streetRoad.length >= 3 && valid.deliveryAddressSnapshot.streetRoad.length <= 300);
  assert.ok(valid.deliveryAddressSnapshot.fullFormattedAddress.length >= 5 && valid.deliveryAddressSnapshot.fullFormattedAddress.length <= 600);
  assert.equal(valid.sheetsSyncStatus, 'PENDING');
  assert.equal(valid.sheetsRowNumber, null);
  assert.equal(valid.sheetsSyncedAt, '');
  assert.match(valid.googleMapsUrl, /^https:\/\/(www|maps)\.google\.com\/.*/);
});

test('unpinned checkout order payload (no map pin, Maddilapalem) matches Firestore rules', () => {
  const orderNumber = 'AHR-261229-A1B2';
  const mobileNumber = '86957412302';
  const preferredDeliverySlot = '7:00 PM – 9:00 PM';
  const deliveryTiming = formatDeliveryTiming('Tomorrow Evening', preferredDeliverySlot);
  const snapshot = {
    addressId: 'addr_123',
    receiverName: 'TRIVEG',
    receiverMobile: mobileNumber,
    houseFlatNumber: '12',
    buildingName: '',
    streetRoad: 'Maddilapalem Main Road',
    area: 'Maddilapalem',
    city: 'Visakhapatnam',
    state: 'Andhra Pradesh',
    pincode: '530013',
    landmark: '',
    deliveryInstructions: '',
    fullFormattedAddress: '12, Maddilapalem Main Road, Maddilapalem, Visakhapatnam, Andhra Pradesh 530013',
    addressType: 'home',
    latitude: null,
    longitude: null,
    googleMapsUrl: '',
    locationConfirmed: false,
    locationMismatchWarning: false,
    snapshotCreatedAt: new Date().toISOString(),
  };

  assert.match(orderNumber, /^[A-Z0-9-]+$/);
  assert.match(mobileNumber, /^[0-9+\-\s]{10,15}$/);
  assert.ok(preferredDeliverySlot.length <= 40);
  assert.ok(deliveryTiming.length <= 60);
  assert.equal(snapshot.latitude, null);
  assert.equal(snapshot.longitude, null);
  assert.equal(snapshot.locationConfirmed, false);
  assert.equal(snapshot.googleMapsUrl, '');
  assert.ok(snapshot.streetRoad.length >= 3 && snapshot.streetRoad.length <= 300);
  assert.ok(snapshot.fullFormattedAddress.length >= 5 && snapshot.fullFormattedAddress.length <= 600);
});

test('orderRulesCheck: sanitizes optional empty/null fields and validates pinned & unpinned orders', () => {
  const pinnedRaw = legitimatePayloads[0].payload as Record<string, unknown>;
  const pinnedSanitized = sanitizeOrderPayloadForFirestore(pinnedRaw);
  assert.equal('preferredDeliverySlot' in pinnedSanitized, false);
  assert.equal('sheetsRowNumber' in pinnedSanitized, false);
  assert.equal('sheetsSyncedAt' in pinnedSanitized, false);
  assert.equal('sheetsSyncError' in pinnedSanitized, false);
  assert.equal(pinnedSanitized.sheetsSyncStatus, 'PENDING');
  assert.equal(validateOrderPayloadForFirestoreRules('ord_valid_1', pinnedSanitized).ok, true);

  const unpinnedOrder: Record<string, unknown> = {
    id: 'ord_1798561133073_vf5699qb',
    orderNumber: 'AHR-261229-A1B2',
    userId: '0iAVWSOMIkRSw921xhKX9e3qimL2',
    userEmail: 'triveg3@gmail.com',
    customerName: 'TRIVEG',
    mobileNumber: '86957412302',
    deliveryArea: 'Maddilapalem',
    fullAddress: 'Maddilapalem Main Road',
    flatNumber: '12',
    landmark: '',
    deliveryInstructions: '',
    deliveryTiming: 'Tomorrow Evening · 7:00 PM – 9:00 PM',
    preferredDeliverySlot: '7:00 PM – 9:00 PM',
    itemCount: 1,
    itemsSummary: 'Farm Coriander (500 g x1)',
    totalWeightKg: 0.5,
    subtotal: 40,
    deliveryCharge: 50,
    finalTotal: 90,
    paymentStatus: 'pending',
    paymentProvider: 'pay_on_delivery',
    razorpayOrderId: 'deferred',
    razorpayPaymentId: 'pending',
    orderStatus: 'confirmed',
    deliveryStatus: 'Pending',
    deliveryAddressSnapshot: {
      addressId: '',
      receiverName: 'TRIVEG',
      receiverMobile: '86957412302',
      houseFlatNumber: '12',
      buildingName: '',
      streetRoad: 'Maddilapalem Main Road',
      area: 'Maddilapalem',
      city: 'Visakhapatnam',
      state: 'Andhra Pradesh',
      pincode: '530013',
      landmark: '',
      deliveryInstructions: '',
      fullFormattedAddress: '12, Maddilapalem Main Road, Maddilapalem, Visakhapatnam, Andhra Pradesh - 530013',
      addressType: 'home',
      latitude: null,
      longitude: null,
      googleMapsUrl: '',
      locationConfirmed: false,
      locationMismatchWarning: false,
      snapshotCreatedAt: '2026-12-29T08:00:00.000Z',
    },
    deliveryLocation: null,
    googleMapsUrl: '',
    n8nStatus: 'not_configured',
    sheetsSyncStatus: 'PENDING',
    sheetsSyncedAt: '',
    sheetsSyncError: '',
    sheetsSyncAttempts: 0,
    sheetsRowNumber: null,
  };

  const sanitizedUnpinned = sanitizeOrderPayloadForFirestore(unpinnedOrder);
  assert.equal('deliveryLocation' in sanitizedUnpinned, false);
  assert.equal('googleMapsUrl' in sanitizedUnpinned, false);
  assert.equal('preferredDeliverySlot' in sanitizedUnpinned, false);
  assert.equal('deliveryInstructions' in sanitizedUnpinned, false);
  assert.equal('sheetsRowNumber' in sanitizedUnpinned, false);
  assert.equal('sheetsSyncedAt' in sanitizedUnpinned, false);
  assert.equal('sheetsSyncError' in sanitizedUnpinned, false);
  const snap = sanitizedUnpinned.deliveryAddressSnapshot as Record<string, unknown>;
  assert.equal('latitude' in snap, false);
  assert.equal('longitude' in snap, false);
  assert.equal('googleMapsUrl' in snap, false);
  assert.equal('addressId' in snap, false);
  assert.equal('buildingName' in snap, false);
  assert.equal('landmark' in snap, true);

  const check = validateOrderPayloadForFirestoreRules('ord_1798561133073_vf5699qb', sanitizedUnpinned);
  assert.equal(check.ok, true, `Unexpected violations: ${JSON.stringify(check.violations)}`);

  // Non-PII diagnostic summary must never leak raw phone/email/address values
  const summary = JSON.stringify(summarizeOrderFieldShapes(sanitizedUnpinned));
  assert.equal(summary.includes('86957412302'), false);
  assert.equal(summary.includes('triveg3@gmail.com'), false);
  assert.equal(summary.includes('Maddilapalem Main Road'), false);

  // Detects unexpected keys & invalid mobile numbers
  const bad = { ...sanitizedUnpinned, mobileNumber: '123abc', shadowFlag: true };
  const badCheck = validateOrderPayloadForFirestoreRules('ord_1798561133073_vf5699qb', bad);
  assert.equal(badCheck.ok, false);
  assert.ok(badCheck.violations.some((v) => v.field === 'mobileNumber'));
  assert.ok(badCheck.violations.some((v) => v.field === 'shadowFlag' && v.rule === 'unexpectedKey'));
});



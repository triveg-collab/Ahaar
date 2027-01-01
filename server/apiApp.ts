import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import * as dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';
import {
  SEED_DELIVERY_AREAS,
  SEED_DELIVERY_SETTINGS,
  SEED_PRODUCTS,
} from '../src/data/seedCatalog.ts';
import {
  computeDeliveryCharge,
  computeUnitPrice,
  formatDeliveryTiming,
  normalizeDeliverySlot,
  parseWeightGrams,
} from '../src/lib/pricing.ts';
import {
  buildGoogleMapsUrl,
  checkAddressGpsConsistency,
  evaluateServiceLocation,
  formatAddressSummary,
  isValidCoordinates,
  parseAddressComponents,
  roundCoord,
  UNAVAILABLE_LOCATION_MESSAGE,
} from '../src/lib/location.ts';
import type {
  AddressType,
  CheckoutFormInput,
  DeliveryArea,
  DeliveryLocation,
  DeliverySettings,
  N8nStatus,
  OrderAddressSnapshot,
  Product,
  SheetsSyncStatus,
} from '../src/types/ahar.ts';
import {
  buildSheetsRowFromOrder,
  getGoogleSheetsStatus,
  syncOrderToGoogleSheets,
  tryPatchOrderSheetsStatusWithServiceAccount,
} from './googleSheets.ts';
import {
  sanitizeOrderPayloadForFirestore,
  summarizeOrderFieldShapes,
  validateOrderPayloadForFirestoreRules,
} from '../src/lib/orderRulesCheck.ts';

dotenv.config();

interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), '../firebase-applet-config.json'),
  ];
  const fallbackDbId =
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    'ai-studio-390b5798-2fdb-4f67-8017-c88b4866c3b1';
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<FirebaseAppletConfig>;
        if (parsed.projectId) {
          return {
            projectId: parsed.projectId,
            appId: parsed.appId || '',
            apiKey: parsed.apiKey || '',
            firestoreDatabaseId: parsed.firestoreDatabaseId || fallbackDbId,
          };
        }
      }
    } catch {
      // Try next candidate or environment variables
    }
  }
  return {
    projectId: process.env.FIREBASE_PROJECT_ID?.trim() || 'gen-lang-client-0401270426',
    appId: process.env.FIREBASE_APP_ID?.trim() || '',
    apiKey: process.env.FIREBASE_API_KEY?.trim() || '',
    firestoreDatabaseId: fallbackDbId,
  };
}

const firebaseConfig = loadFirebaseAppletConfig();

const PRIVATE_ADMIN_EMAIL = 'triveg3@gmail.com';
const SESSION_SECRET =
  process.env.AHAAR_SESSION_SECRET?.trim() ||
  process.env.RAZORPAY_KEY_SECRET?.trim() ||
  crypto.randomBytes(32).toString('hex');

let cachedAdminAuth: Auth | null = null;
function getAdminAuth(): Auth {
  if (!cachedAdminAuth) {
    const adminApp = getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseConfig.projectId });
    cachedAdminAuth = getAuth(adminApp);
  }
  return cachedAdminAuth;
}

const FIRESTORE_BASE_URL = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;

interface AuthRequest extends Request {
  user?: DecodedIdToken;
  idToken?: string;
}

interface PendingCheckoutSession {
  checkoutSessionId: string;
  userId: string;
  userEmail: string;
  orderId: string;
  orderNumber: string;
  razorpayOrderId: string;
  sandboxNonce: string;
  mode: 'live' | 'sandbox';
  amountPaise: number;
  subtotal: number;
  deliveryCharge: number;
  finalTotal: number;
  totalWeightKg: number;
  deliveryTiming: string;
  preferredDeliverySlot?: string;
  deliveryAddressSnapshot?: OrderAddressSnapshot;
  deliveryLocation?: DeliveryLocation | null;
  googleMapsUrl?: string;
  customer: CheckoutFormInput;
  approvedAreaName: string;
  items: {
    id: string;
    productId: string;
    productName: string;
    teluguName?: string;
    quantityLabel: string;
    weightGrams: number;
    units: number;
    unitPrice: number;
    lineTotal: number;
  }[];
  createdAtMs: number;
}

interface VerifiedOrderReceipt {
  orderId: string;
  orderNumber: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  paymentStatus: 'paid';
  paymentProvider: string;
  finalTotal: number;
  subtotal: number;
  deliveryCharge: number;
  totalWeightKg: number;
  deliveryTiming: string;
  preferredDeliverySlot?: string;
  deliveryAddressSnapshot?: OrderAddressSnapshot;
  deliveryLocation?: DeliveryLocation | null;
  googleMapsUrl?: string;
  deliveryArea: string;
  customerName: string;
  mobileNumber: string;
  fullAddress: string;
  flatNumber: string;
  landmark: string;
  deliveryInstructions?: string;
  itemsSummary: string;
  itemCount: number;
  n8nStatus: N8nStatus;
  sheetsSyncStatus?: SheetsSyncStatus;
  sheetsSyncedAt?: string;
  sheetsSyncError?: string;
  sheetsSyncAttempts?: number;
  sheetsRowNumber?: number | null;
  items: PendingCheckoutSession['items'];
}

const pendingSessions = new Map<string, PendingCheckoutSession>();
const processedPayments = new Map<string, VerifiedOrderReceipt>();
const processedDirectOrders = new Map<string, Record<string, unknown>>();

function signStatelessPayload<T extends object>(purpose: string, payload: T): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${purpose}:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyStatelessPayload<T>(purpose: string, token: unknown): T | null {
  if (typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${purpose}:${encoded}`)
    .digest('base64url');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const actualBuf = Buffer.from(sig, 'utf8');
  if (
    expectedBuf.length !== actualBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

function pruneStaleSessions() {
  const cutoff = Date.now() - 45 * 60 * 1000;
  for (const [key, session] of pendingSessions.entries()) {
    if (session.createdAtMs < cutoff) {
      pendingSessions.delete(key);
    }
  }
}

// --- Firestore REST API Helpers (no IAM required; uses public read or caller's Bearer token) ---
type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

function fromFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return val.booleanValue;
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map((entry) => fromFirestoreValue(entry));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val)
      ? { integerValue: String(val) }
      : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

async function fetchFirestoreCollection<T>(
  collectionName: string,
  bearerToken?: string,
): Promise<T[]> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`;
    }
    const res = await fetch(`${FIRESTORE_BASE_URL}:runQuery`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collectionName }],
          limit: 200,
        },
      }),
    });
    if (!res.ok) {
      console.error(`Firestore runQuery failed for ${collectionName} (${res.status})`);
      return [];
    }
    const rawText = await res.text();
    let rows: { document?: { name: string; fields?: Record<string, FirestoreValue> } }[] = [];
    try {
      const parsed = JSON.parse(rawText);
      if (Array.isArray(parsed)) rows = parsed;
    } catch {
      console.error(`Firestore runQuery returned non-JSON for ${collectionName}`);
      return [];
    }
    const results: T[] = [];
    for (const row of rows) {
      if (!row?.document?.name) continue;
      const id = row.document.name.split('/').pop() || '';
      const parsed: Record<string, unknown> = { id };
      for (const [k, v] of Object.entries(row.document.fields || {})) {
        parsed[k] = fromFirestoreValue(v);
      }
      results.push(parsed as T);
    }
    return results;
  } catch (err) {
    console.error(`Firestore runQuery exception for ${collectionName}:`, err);
    return [];
  }
}


async function fetchFirestoreDocument<T>(
  docPath: string,
  bearerToken?: string,
): Promise<T | null> {
  try {
    const headers: Record<string, string> = {};
    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`;
    }
    const res = await fetch(`${FIRESTORE_BASE_URL}/${docPath}`, { headers });
    if (!res.ok) return null;
    const rawText = await res.text();
    let docItem: { name?: string; fields?: Record<string, FirestoreValue> } | null = null;
    try {
      docItem = JSON.parse(rawText) as { name?: string; fields?: Record<string, FirestoreValue> };
    } catch {
      return null;
    }
    if (!docItem?.name) return null;
    const id = docItem.name.split('/').pop() || '';
    const parsed: Record<string, unknown> = { id };
    for (const [k, v] of Object.entries(docItem.fields || {})) {
      parsed[k] = fromFirestoreValue(v);
    }
    return parsed as T;
  } catch {
    return null;
  }
}

async function queryFirestoreWhere<T>(
  collectionName: string,
  filters: { field: string; value: string | boolean }[],
  bearerToken: string,
  limitCount = 100,
): Promise<T[]> {
  try {
    const fieldFilters = filters.map((f) => ({
      fieldFilter: {
        field: { fieldPath: f.field },
        op: 'EQUAL',
        value:
          typeof f.value === 'boolean'
            ? { booleanValue: f.value }
            : { stringValue: f.value },
      },
    }));
    const where =
      fieldFilters.length === 1
        ? fieldFilters[0]
        : { compositeFilter: { op: 'AND', filters: fieldFilters } };
    const res = await fetch(`${FIRESTORE_BASE_URL}:runQuery`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collectionName }],
          where,
          limit: limitCount,
        },
      }),
    });
    if (!res.ok) {
      return [];
    }
    const rawText = await res.text();
    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed)) return [];
    const results: T[] = [];
    for (const row of parsed as { document?: { name: string; fields?: Record<string, FirestoreValue> } }[]) {
      if (!row?.document?.name) continue;
      const id = row.document.name.split('/').pop() || '';
      const item: Record<string, unknown> = { id };
      for (const [k, v] of Object.entries(row.document.fields || {})) {
        item[k] = fromFirestoreValue(v);
      }
      results.push(item as T);
    }
    return results;
  } catch {
    return [];
  }
}

async function commitFirestorePatch(
  bearerToken: string,
  docPath: string,
  fields: Record<string, unknown>,
  updateMaskFields: string[],
  setCreatedAt = false,
): Promise<{ ok: boolean; status: number; errorText: string }> {
  const docBase = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;
  const convertedFields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) {
      convertedFields[k] = toFirestoreValue(v);
    }
  }
  const updateTransforms: { fieldPath: string; setToServerValue: string }[] = [
    { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
  ];
  if (setCreatedAt) {
    updateTransforms.push({ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' });
  }
  const writeObj: Record<string, unknown> = {
    update: {
      name: `${docBase}/${docPath}`,
      fields: convertedFields,
    },
    updateTransforms,
  };
  if (updateMaskFields.length > 0) {
    writeObj.updateMask = { fieldPaths: updateMaskFields };
  } else {
    writeObj.currentDocument = { exists: false };
  }

  const res = await fetch(`${FIRESTORE_BASE_URL}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes: [writeObj] }),
  });
  if (!res.ok) {
    const errorText = (await res.text().catch(() => '')).slice(0, 300);
    return { ok: false, status: res.status, errorText };
  }
  return { ok: true, status: res.status, errorText: '' };
}

class OrderAlreadyExistsError extends Error {
  constructor() {
    super('Order already committed.');
    this.name = 'OrderAlreadyExistsError';
  }
}

class OrderPayloadValidationError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'OrderPayloadValidationError';
  }
}

class FirestorePermissionError extends Error {
  statusCode = 403;
  constructor(message: string) {
    super(message);
    this.name = 'FirestorePermissionError';
  }
}

async function commitOrderToFirestore(
  bearerToken: string,
  orderId: string,
  orderFields: Record<string, unknown>,
  items: PendingCheckoutSession['items'],
): Promise<void> {
  const sanitizedOrderFields = sanitizeOrderPayloadForFirestore(orderFields);
  const preflight = validateOrderPayloadForFirestoreRules(orderId, sanitizedOrderFields);
  if (!preflight.ok) {
    console.error('Order preflight validation failed:', JSON.stringify(preflight.violations));
    throw new OrderPayloadValidationError(
      `Some order details could not be validated (${preflight.violations[0].field}). Please review your name, mobile number, and delivery address.`,
    );
  }

  const docBase = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;

  const toFields = (obj: Record<string, unknown>) => {
    const out: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) {
        out[k] = toFirestoreValue(v);
      }
    }
    return out;
  };

  const orderCommitBody = {
    writes: [
      {
        update: {
          name: `${docBase}/orders/${orderId}`,
          fields: toFields(sanitizedOrderFields),
        },
        currentDocument: { exists: false },
        updateTransforms: [
          { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
      },
    ],
  };

  const orderRes = await fetch(`${FIRESTORE_BASE_URL}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(orderCommitBody),
  });

  if (orderRes.status === 409) {
    throw new OrderAlreadyExistsError();
  }

  if (!orderRes.ok) {
    const rawErr = (await orderRes.text()).replace(/\s+/g, ' ').trim();
    console.error('Firestore order commit failed:', orderRes.status, rawErr);
    if (orderRes.status === 403 || orderRes.status === 401) {
      console.error(
        'Firestore order rejected; field shapes:',
        JSON.stringify(summarizeOrderFieldShapes(sanitizedOrderFields)),
      );
      throw new FirestorePermissionError(
        'Could not save your order because the store database security rules rejected the request. Please ensure your latest firestore.rules are published to database "ai-studio-390b5798-2fdb-4f67-8017-c88b4866c3b1", then refresh your Google sign-in and retry.',
      );
    }
    throw new Error(`Order save failed (${orderRes.status}): ${rawErr.slice(0, 220)}`);
  }

  if (items.length > 0) {
    const itemWrites = items.map((item) => ({
      update: {
        name: `${docBase}/orders/${orderId}/items/${item.id}`,
        fields: toFields({
          id: item.id,
          productId: item.productId,
          productName: item.productName,
          teluguName: item.teluguName || '',
          quantityLabel: item.quantityLabel,
          weightGrams: item.weightGrams,
          units: item.units,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
        }),
      },
      currentDocument: { exists: false },
      updateTransforms: [
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
      ],
    }));

    const itemsRes = await fetch(`${FIRESTORE_BASE_URL}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes: itemWrites }),
    });

    if (!itemsRes.ok) {
      const errText = await itemsRes.text();
      console.error(
        `Order items subcollection write warning (${itemsRes.status}):`,
        errText.slice(0, 400),
      );
    }
  }
}

async function commitOrderSheetsStatusWithAdminToken(
  bearerToken: string,
  orderId: string,
  fields: {
    sheetsSyncStatus: SheetsSyncStatus;
    sheetsSyncedAt: string;
    sheetsSyncError: string;
    sheetsSyncAttempts: number;
    sheetsRowNumber: number | null;
  },
): Promise<boolean> {
  const docBase = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;
  const commitBody = {
    writes: [
      {
        update: {
          name: `${docBase}/orders/${orderId}`,
          fields: {
            sheetsSyncStatus: { stringValue: fields.sheetsSyncStatus },
            sheetsSyncedAt: { stringValue: fields.sheetsSyncedAt.slice(0, 40) },
            sheetsSyncError: { stringValue: fields.sheetsSyncError.slice(0, 240) },
            sheetsSyncAttempts: {
              integerValue: String(
                Math.min(1000, Math.max(0, Math.round(fields.sheetsSyncAttempts))),
              ),
            },
            sheetsRowNumber:
              fields.sheetsRowNumber !== null
                ? { integerValue: String(fields.sheetsRowNumber) }
                : { nullValue: null },
          },
        },
        updateMask: {
          fieldPaths: [
            'sheetsSyncStatus',
            'sheetsSyncedAt',
            'sheetsSyncError',
            'sheetsSyncAttempts',
            'sheetsRowNumber',
          ],
        },
        updateTransforms: [
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
      },
    ],
  };

  try {
    const res = await fetch(`${FIRESTORE_BASE_URL}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commitBody),
    });
    return res.ok;
  } catch (err) {
    console.error('Failed to commit Sheets sync status with admin token:', err);
    return false;
  }
}

// --- SSRF-Safe n8n Webhook Dispatcher ---
function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower === '169.254.169.254' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const parts = lower.split('.').map((p) => Number(p));
  if (parts.length === 4 && parts.every((n) => !Number.isNaN(n))) {
    if (parts[0] === 10) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
  }
  return false;
}

async function triggerN8nWhatsAppWebhook(
  payload: Record<string, unknown>,
): Promise<N8nStatus> {
  const webhookUrl = process.env.N8N_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    return 'not_configured';
  }
  try {
    const parsed = new URL(webhookUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return 'failed';
    }
    if (isPrivateOrLoopbackHost(parsed.hostname)) {
      console.warn('Blocked n8n webhook URL targeting private/loopback host');
      return 'failed';
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const secret = process.env.N8N_WEBHOOK_SECRET?.trim();
    if (secret) {
      headers['X-AHAAR-Webhook-Secret'] = secret;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(parsed.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    return res.ok ? 'sent' : 'failed';
  } catch (err) {
    console.error('n8n webhook dispatch error:', err);
    return 'failed';
  }
}

// --- Auth Middleware ---
async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in with Google to continue.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'A verified email account is required.' });
      return;
    }
    req.user = decoded;
    req.idToken = token;
    next();
  } catch (error) {
    console.error('Firebase ID token verification failed:', error);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}

interface AdminOtpChallenge {
  otpHash: string;
  expiresAt: number;
  requestedAt: number;
  attempts: number;
}

const adminOtpChallenges = new Map<string, AdminOtpChallenge>();

function hashOtp(uid: string, otp: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`admin-otp:${uid}:${otp}`)
    .digest('hex');
}

function issueAdminOtpSessionToken(uid: string): {
  token: string;
  expiresAt: number;
} {
  const expiresAt = Date.now() + 2 * 60 * 60 * 1000; // 2 hours
  const payload = `${uid}.${expiresAt}`;
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`admin-session:${payload}`)
    .digest('hex');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAdminOtpSessionToken(
  tokenHeader: string | undefined,
  expectedUid: string,
): boolean {
  if (!tokenHeader) return false;
  const parts = tokenHeader.trim().split('.');
  if (parts.length !== 3) return false;
  const [uid, expiresStr, sig] = parts;
  if (uid !== expectedUid) return false;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || Date.now() >= expiresAt) return false;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`admin-session:${uid}.${expiresStr}`)
    .digest('hex');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const actualBuf = Buffer.from(sig, 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

function sanitizeEmailHeader(value: string): string {
  return String(value || '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 240);
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getServerEmailMode(): 'resend' | 'smtp' | 'n8n' | 'gmail_oauth' {
  if (process.env.RESEND_API_KEY?.trim()) return 'resend';
  if (
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim()
  ) {
    return 'smtp';
  }
  if (process.env.N8N_OTP_WEBHOOK_URL?.trim()) return 'n8n';
  return 'gmail_oauth';
}

function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim(),
  );
}

function buildGmailRawMimeMessage(params: {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}): string {
  const boundary = `ahaar_${crypto.randomBytes(10).toString('hex')}`;
  const safeFrom = sanitizeEmailHeader(params.from);
  const safeTo = sanitizeEmailHeader(params.to);
  const safeSubject = sanitizeEmailHeader(params.subject);

  const lines = [
    `From: ${safeFrom}`,
    `To: ${safeTo}`,
    `Subject: =?UTF-8?B?${Buffer.from(safeSubject, 'utf8').toString('base64')}?=`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(params.text, 'utf8').toString('base64'),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(params.html, 'utf8').toString('base64'),
    '',
    `--${boundary}--`,
  ];

  return Buffer.from(lines.join('\r\n'), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function sendRealEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  googleAccessToken?: string;
}): Promise<{
  delivered: boolean;
  method: 'resend' | 'smtp' | 'gmail_oauth' | 'none';
  authExpired?: boolean;
  error?: string;
}> {
  const safeTo = sanitizeEmailHeader(params.to);
  const safeSubject = sanitizeEmailHeader(params.subject);
  if (!safeTo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeTo)) {
    return { delivered: false, method: 'none', error: 'Invalid recipient email.' };
  }

  // 1. Resend API (server-side unattended email)
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const fromEmail =
      process.env.RESEND_FROM_EMAIL?.trim() || 'AHAAR Security <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [safeTo],
        subject: safeSubject,
        text: params.text,
        html: params.html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('Resend email delivery failed:', errText.slice(0, 240));
      return {
        delivered: false,
        method: 'resend',
        error: 'Resend could not send the email. Verify RESEND_API_KEY and sender domain.',
      };
    }
    return { delivered: true, method: 'resend' };
  }

  // 2. Real SMTP via nodemailer (Gmail App Password, Brevo, Zoho, SendGrid, etc.)
  if (isSmtpConfigured()) {
    try {
      const host = process.env.SMTP_HOST!.trim();
      const port = Number(process.env.SMTP_PORT?.trim() || 465);
      const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
      const secure = secureEnv ? secureEnv === 'true' || secureEnv === '1' : port === 465;
      const user = process.env.SMTP_USER!.trim();
      const pass = process.env.SMTP_PASS!.trim();
      const from = process.env.SMTP_FROM?.trim() || `AHAAR Fresh <${user}>`;

      const transporter = nodemailer.createTransport({
        host,
        port: Number.isFinite(port) && port > 0 ? port : 465,
        secure,
        auth: { user, pass },
      });
      await transporter.sendMail({
        from,
        to: safeTo,
        subject: safeSubject,
        text: params.text,
        html: params.html,
      });
      return { delivered: true, method: 'smtp' };
    } catch (err) {
      console.error('SMTP email delivery failed:', err instanceof Error ? err.message : err);
      return {
        delivered: false,
        method: 'smtp',
        error: 'SMTP could not send the email. Check SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS.',
      };
    }
  }

  // 3. Real Gmail API (owner-authorized Google Workspace token — never stored on server)
  const gmailToken = params.googleAccessToken?.trim();
  if (gmailToken) {
    try {
      const raw = buildGmailRawMimeMessage({
        from: safeTo,
        to: safeTo,
        subject: safeSubject,
        text: params.text,
        html: params.html,
      });
      const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${gmailToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
      });
      if (res.status === 401 || res.status === 403) {
        return {
          delivered: false,
          method: 'gmail_oauth',
          authExpired: true,
          error: 'Please reconnect Google and grant Gmail send permission to receive your real OTP.',
        };
      }
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.error('Gmail API send failed:', res.status, errText.slice(0, 240));
        return {
          delivered: false,
          method: 'gmail_oauth',
          error: `Gmail could not send the verification code (${res.status}).`,
        };
      }
      return { delivered: true, method: 'gmail_oauth' };
    } catch (err) {
      console.error('Gmail API exception:', err instanceof Error ? err.message : err);
      return {
        delivered: false,
        method: 'gmail_oauth',
        error: 'Network error while sending email through Gmail.',
      };
    }
  }

  return { delivered: false, method: 'none' };
}

async function dispatchAdminOtpEmail(
  otp: string,
  googleAccessToken?: string,
): Promise<{
  delivered: boolean;
  method: 'resend' | 'smtp' | 'n8n' | 'gmail_oauth' | 'needs_gmail_auth';
  authExpired?: boolean;
  error?: string;
}> {
  const subject = 'AHAAR Admin Verification Code';
  const text = `Your AHAAR Admin verification code is ${otp}. This code expires in 5 minutes. If you did not request this, please ignore this email.`;
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
      <p style="margin:0 0 8px;color:#0C831F;font-weight:700;font-size:13px;letter-spacing:0.06em;text-transform:uppercase;">AHAAR Admin Security</p>
      <h2 style="margin:0 0 12px;color:#111827;font-size:20px;">Your Verification Code</h2>
      <p style="margin:0 0 16px;color:#4B5563;font-size:14px;">Enter this 6-digit one-time code to unlock AHAAR Admin controls:</p>
      <div style="background:#F0FDF4;border:1px solid #BBF7D0;border-radius:10px;padding:16px;text-align:center;margin-bottom:16px;">
        <span style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:8px;color:#0C831F;">${otp}</span>
      </div>
      <p style="margin:0;color:#6B7280;font-size:12px;">This code expires in 5 minutes. Never share this code with anyone.</p>
    </div>
  `;

  // Priority 1 & 2: Server-side Resend or SMTP
  if (process.env.RESEND_API_KEY?.trim() || isSmtpConfigured()) {
    const res = await sendRealEmail({
      to: PRIVATE_ADMIN_EMAIL,
      subject,
      text,
      html,
    });
    return {
      delivered: res.delivered,
      method: res.method === 'none' ? 'needs_gmail_auth' : res.method,
      error: res.error,
    };
  }

  // Priority 3: n8n OTP Webhook
  const otpWebhook = process.env.N8N_OTP_WEBHOOK_URL?.trim();
  if (otpWebhook) {
    try {
      const parsed = new URL(otpWebhook);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        !isPrivateOrLoopbackHost(parsed.hostname)
      ) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        const secret = process.env.N8N_WEBHOOK_SECRET?.trim();
        if (secret) headers['X-AHAAR-Webhook-Secret'] = secret;
        const res = await fetch(parsed.toString(), {
          method: 'POST',
          headers,
          body: JSON.stringify({
            event: 'admin.otp',
            email: PRIVATE_ADMIN_EMAIL,
            otp,
            expiresInMinutes: 5,
            requestedAt: new Date().toISOString(),
          }),
        });
        return { delivered: res.ok, method: 'n8n' };
      }
    } catch (err) {
      console.error('n8n OTP webhook error:', err);
    }
    return { delivered: false, method: 'n8n', error: 'n8n OTP webhook failed.' };
  }

  // Priority 4: Real Gmail API using the owner's in-memory Workspace token
  if (googleAccessToken?.trim()) {
    const res = await sendRealEmail({
      to: PRIVATE_ADMIN_EMAIL,
      subject,
      text,
      html,
      googleAccessToken,
    });
    return {
      delivered: res.delivered,
      method: res.method === 'none' ? 'needs_gmail_auth' : res.method,
      authExpired: res.authExpired,
      error: res.error,
    };
  }

  return { delivered: false, method: 'needs_gmail_auth' };
}

async function sendOrderConfirmationEmailBestEffort(params: {
  to: string;
  orderNumber: string;
  customerName: string;
  deliveryArea: string;
  deliveryTiming: string;
  itemsSummary: string;
  subtotal: number;
  deliveryCharge: number;
  finalTotal: number;
}): Promise<void> {
  if (!params.to || (!process.env.RESEND_API_KEY?.trim() && !isSmtpConfigured())) {
    return;
  }
  const deliveryText = params.deliveryCharge === 0 ? 'FREE' : `₹${params.deliveryCharge}`;
  const subject = `AHAAR Order Confirmed — ${params.orderNumber}`;
  const text = [
    `Hi ${params.customerName},`,
    '',
    `Your AHAAR fresh vegetable order ${params.orderNumber} is confirmed!`,
    `Items: ${params.itemsSummary}`,
    `Delivery Area: ${params.deliveryArea}`,
    `Delivery Slot: ${params.deliveryTiming}`,
    `Subtotal: ₹${params.subtotal}`,
    `Delivery Charge: ${deliveryText}`,
    `Total Amount: ₹${params.finalTotal} (Pay on Delivery)`,
    '',
    'Thank you for ordering fresh with AHAAR!',
  ].join('\n');
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
      <p style="margin:0 0 6px;color:#0C831F;font-weight:700;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;">AHAAR Fresh Vegetable Delivery</p>
      <h2 style="margin:0 0 12px;color:#111827;font-size:20px;">Order Confirmed: ${escapeHtml(params.orderNumber)}</h2>
      <p style="margin:0 0 14px;color:#374151;font-size:14px;">Hi ${escapeHtml(params.customerName)}, your morning-harvested vegetables are booked for delivery.</p>
      <div style="background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;padding:14px;font-size:13px;color:#111827;line-height:1.6;">
        <p style="margin:0 0 6px;"><strong>Items:</strong> ${escapeHtml(params.itemsSummary)}</p>
        <p style="margin:0 0 6px;"><strong>Area:</strong> ${escapeHtml(params.deliveryArea)}</p>
        <p style="margin:0 0 6px;"><strong>Slot:</strong> ${escapeHtml(params.deliveryTiming)}</p>
        <p style="margin:0 0 4px;"><strong>Subtotal:</strong> ₹${params.subtotal}</p>
        <p style="margin:0 0 4px;"><strong>Delivery:</strong> <span style="color:#0C831F;font-weight:600;">${escapeHtml(deliveryText)}</span></p>
        <p style="margin:8px 0 0;font-size:15px;"><strong>Total Due on Delivery:</strong> ₹${params.finalTotal}</p>
      </div>
    </div>
  `;
  await sendRealEmail({ to: params.to, subject, text, html }).catch(() => {});
}

function isCallerAdmin(req: AuthRequest): boolean {
  const user = req.user;
  if (!user || !user.email_verified) return false;
  return user.email?.toLowerCase() === PRIVATE_ADMIN_EMAIL;
}

// --- Authoritative Storefront Data Loader ---
async function loadAuthoritativeStoreData(): Promise<{
  products: Product[];
  areas: DeliveryArea[];
  settings: DeliverySettings;
}> {
  const [liveProducts, liveAreas, liveSettings] = await Promise.all([
    fetchFirestoreCollection<Product>('products'),
    fetchFirestoreCollection<DeliveryArea>('deliveryAreas'),
    fetchFirestoreDocument<DeliverySettings>('settings/delivery'),
  ]);

  const isLegacySeedSettings =
    !!liveSettings &&
    (!liveSettings.deliveryWindow ||
      liveSettings.deliveryWindow.trim() === '5:00 PM – 8:30 PM');

  const resolvedSettings: DeliverySettings = liveSettings
    ? {
        ...liveSettings,
        extraChargePerKg:
          isLegacySeedSettings && liveSettings.extraChargePerKg === 15
            ? SEED_DELIVERY_SETTINGS.extraChargePerKg
            : liveSettings.extraChargePerKg,
        deliveryWindow: isLegacySeedSettings
          ? SEED_DELIVERY_SETTINGS.deliveryWindow
          : liveSettings.deliveryWindow,
      }
    : SEED_DELIVERY_SETTINGS;

  return {
    products: liveProducts.length > 0 ? liveProducts : SEED_PRODUCTS,
    areas: liveAreas.length > 0 ? liveAreas : SEED_DELIVERY_AREAS,
    settings: resolvedSettings,
  };
}

function generateOrderNumber(): string {
  const now = new Date();
  const yymmdd = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `AHR-${yymmdd}-${suffix}`;
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/config/integrations', (_req, res) => {
    const razorpayConfigured = Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim(),
    );
    const n8nConfigured = Boolean(process.env.N8N_WEBHOOK_URL?.trim());
    const sheets = getGoogleSheetsStatus();
    const emailMode = getServerEmailMode();
    res.json({
      razorpayConfigured,
      n8nConfigured,
      googleSheetsConfigured: sheets.configured,
      googleSheetsMode: sheets.mode,
      emailConfigured: true,
      emailMode,
    });
  });

  // Server-side proxy for Google Maps Geocoding REST API (avoids browser CORS issues and deprecated JS Geocoder)
  const reverseGeocodeCache = new Map<
    string,
    { expiresAt: number; payload: Record<string, unknown> }
  >();
  app.get('/api/location/reverse', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!isValidCoordinates(lat, lng)) {
      res.status(400).json({ error: 'Valid latitude and longitude are required.' });
      return;
    }
    const apiKey = (
      process.env.GOOGLE_MAPS_SERVER_API_KEY ||
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Google Maps Geocoding API key is not configured on the server.',
        configured: false,
      });
      return;
    }

    const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    const cached = reverseGeocodeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    try {
      const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      url.searchParams.set('latlng', `${roundCoord(lat)},${roundCoord(lng)}`);
      url.searchParams.set('language', 'en');
      url.searchParams.set('region', 'IN');
      url.searchParams.set('key', apiKey);

      const upstream = await fetch(url.toString(), { signal: AbortSignal.timeout(8000) });
      if (upstream.status === 429) {
        res.status(429).json({
          error: 'Location lookup quota reached. You can still edit the address manually.',
          quotaExceeded: true,
        });
        return;
      }
      const data = (await upstream.json().catch(() => null)) as {
        status?: string;
        error_message?: string;
        results?: Array<{
          formatted_address?: string;
          address_components?: Array<{
            long_name?: string;
            short_name?: string;
            types?: string[];
          }>;
        }>;
      } | null;

      if (!data) {
        res.status(502).json({ error: 'Invalid response from Geocoding service.' });
        return;
      }
      if (data.status === 'OVER_QUERY_LIMIT') {
        res.status(429).json({
          error: 'Location lookup quota reached. You can still edit the address manually.',
          quotaExceeded: true,
        });
        return;
      }
      if (data.status === 'REQUEST_DENIED') {
        res.status(403).json({
          error:
            data.error_message ||
            'Geocoding API is not enabled or restricted for this server key. You can edit the address manually.',
          geocodingDenied: true,
        });
        return;
      }
      const top = data.results?.[0];
      if (!top) {
        res.json({ ok: true, formattedAddress: '', parsedFields: {}, fields: {} });
        return;
      }
      const fields = parseAddressComponents(top.address_components || [], top.formatted_address);
      const payload = {
        ok: true,
        formattedAddress: top.formatted_address || '',
        parsedFields: fields,
        fields,
      };
      if (reverseGeocodeCache.size >= 120) {
        const oldestKey = reverseGeocodeCache.keys().next().value;
        if (oldestKey) reverseGeocodeCache.delete(oldestKey);
      }
      reverseGeocodeCache.set(cacheKey, {
        expiresAt: Date.now() + 10 * 60_000,
        payload,
      });
      res.json(payload);
    } catch (err) {
      console.error('Reverse geocode proxy error:', err);
      res.status(502).json({ error: 'Could not look up street address right now.' });
    }
  });

  // Canonical zero-IAM role resolution (never trusts frontend-supplied role)
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const email = String(req.user!.email || '').trim().toLowerCase();
    const displayName = String(req.user!.name || '').trim();
    const emailMode = getServerEmailMode();
    const emailDeliveryConfigured = emailMode !== 'gmail_oauth';

    const otpHeader = req.headers['x-admin-otp-token'];
    const otpToken = Array.isArray(otpHeader) ? otpHeader[0] : otpHeader;

    if (isCallerAdmin(req)) {
      const otpVerified = verifyAdminOtpSessionToken(otpToken, uid);
      res.json({
        uid,
        email,
        displayName,
        role: 'ADMIN',
        isAdmin: true,
        isDeliveryPartner: false,
        otpVerified,
        emailDeliveryConfigured,
        emailMode,
        deliveryPartner: null,
      });
      return;
    }

    const partners = await queryFirestoreWhere<Record<string, unknown>>(
      'deliveryPartners',
      [
        { field: 'email', value: email },
        { field: 'isActive', value: true },
      ],
      req.idToken!,
      5,
    );
    const matched = partners.find(
      (p) => String(p.email || '').trim().toLowerCase() === email && p.isActive === true,
    );

    if (matched && typeof matched.id === 'string') {
      const nowIso = new Date().toISOString();
      if (!matched.uid || String(matched.uid).trim() === '' || matched.uid === uid) {
        await commitFirestorePatch(
          req.idToken!,
          `deliveryPartners/${matched.id}`,
          { uid, lastLoginAt: nowIso },
          ['uid', 'lastLoginAt'],
        ).catch(() => {});
      }
      res.json({
        uid,
        email,
        displayName,
        role: 'DELIVERY_PARTNER',
        isAdmin: false,
        isDeliveryPartner: true,
        otpVerified: false,
        emailDeliveryConfigured,
        emailMode,
        deliveryPartner: {
          ...matched,
          uid,
          lastLoginAt: nowIso,
        },
      });
      return;
    }

    res.json({
      uid,
      email,
      displayName,
      role: 'CUSTOMER',
      isAdmin: false,
      isDeliveryPartner: false,
      otpVerified: false,
      emailDeliveryConfigured,
      emailMode,
      deliveryPartner: null,
    });
  });

  // Delivery Partner: strictly scoped list of their own active assigned orders
  app.get('/api/delivery/orders', requireAuth, async (req: AuthRequest, res: Response) => {
    const email = String(req.user!.email || '').trim().toLowerCase();
    const partners = await queryFirestoreWhere<Record<string, unknown>>(
      'deliveryPartners',
      [
        { field: 'email', value: email },
        { field: 'isActive', value: true },
      ],
      req.idToken!,
      5,
    );
    const partner = partners.find(
      (p) => String(p.email || '').trim().toLowerCase() === email && p.isActive === true,
    );
    if (!partner) {
      res.status(403).json({ error: 'Active delivery partner access required.' });
      return;
    }

    const orders = await queryFirestoreWhere<Record<string, unknown>>(
      'orders',
      [
        { field: 'assignedPartnerEmail', value: email },
        { field: 'assignedPartnerActive', value: true },
      ],
      req.idToken!,
      150,
    );

    const sanitized = orders
      .map((order) => ({
        id: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        mobileNumber: order.mobileNumber,
        deliveryArea: order.deliveryArea,
        fullAddress: order.fullAddress,
        flatNumber: order.flatNumber,
        landmark: order.landmark,
        deliveryInstructions: order.deliveryInstructions || '',
        deliveryTiming: order.deliveryTiming,
        deliveryDate: order.deliveryDate || '',
        itemCount: order.itemCount,
        itemsSummary: order.itemsSummary,
        totalWeightKg: order.totalWeightKg,
        finalTotal: order.finalTotal,
        paymentStatus: order.paymentStatus,
        orderStatus: order.orderStatus,
        deliveryStatus: order.deliveryStatus || 'Assigned',
        deliveryAddressSnapshot: order.deliveryAddressSnapshot,
        deliveryLocation: order.deliveryLocation,
        googleMapsUrl: order.googleMapsUrl || '',
        deliveryNote: order.deliveryNote || '',
        failedReason: order.failedReason || '',
        deliveredAt: order.deliveredAt || '',
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      }))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    res.json({ orders: sanitized, partnerId: partner.id });
  });

  // Delivery Partner: update fulfillment status strictly on an assigned order
  app.post(
    '/api/delivery/orders/:orderId/status',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const orderId = String(req.params.orderId || '').trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }
      const email = String(req.user!.email || '').trim().toLowerCase();
      const body = (req.body || {}) as {
        deliveryStatus?: string;
        deliveryNote?: string;
        failedReason?: string;
      };
      const allowedStatuses = new Set([
        'Assigned',
        'Accepted',
        'Picked Up',
        'Out for Delivery',
        'Delivered',
        'Failed Delivery',
      ]);
      const nextStatus = String(body.deliveryStatus || '').trim();
      if (!allowedStatuses.has(nextStatus)) {
        res.status(400).json({ error: 'Unsupported delivery status transition.' });
        return;
      }
      const failedReason = String(body.failedReason || '').trim().slice(0, 240);
      if (nextStatus === 'Failed Delivery' && failedReason.length < 3) {
        res.status(400).json({ error: 'Please provide a brief reason for failed delivery.' });
        return;
      }

      const existingOrder = await fetchFirestoreDocument<Record<string, unknown>>(
        `orders/${orderId}`,
        req.idToken!,
      );
      if (!existingOrder) {
        res.status(404).json({ error: 'Assigned order not found or access denied.' });
        return;
      }
      if (
        String(existingOrder.assignedPartnerEmail || '').trim().toLowerCase() !== email ||
        existingOrder.assignedPartnerActive !== true
      ) {
        res.status(403).json({ error: 'You are not assigned to this order.' });
        return;
      }

      const orderStatusMap: Record<string, string> = {
        Assigned: 'confirmed',
        Accepted: 'packing',
        'Picked Up': 'packing',
        'Out for Delivery': 'out_for_delivery',
        Delivered: 'delivered',
        'Failed Delivery': 'packing',
      };
      const patchFields: Record<string, unknown> = {
        deliveryStatus: nextStatus,
        orderStatus: orderStatusMap[nextStatus] || 'packing',
        deliveryNote: String(body.deliveryNote || existingOrder.deliveryNote || '').trim().slice(0, 300),
      };
      const mask = ['deliveryStatus', 'orderStatus', 'deliveryNote'];
      if (nextStatus === 'Delivered') {
        patchFields.deliveredAt = new Date().toISOString();
        patchFields.failedReason = '';
        mask.push('deliveredAt', 'failedReason');
      } else if (nextStatus === 'Failed Delivery') {
        patchFields.failedReason = failedReason;
        mask.push('failedReason');
      }

      const result = await commitFirestorePatch(
        req.idToken!,
        `orders/${orderId}`,
        patchFields,
        mask,
      );
      if (!result.ok) {
        res.status(result.status === 403 ? 403 : 500).json({
          error: 'Could not update delivery status. Ensure your partner account is active and rules are published.',
        });
        return;
      }

      // Best-effort customer notification
      if (existingOrder.userId) {
        const notifId = `ntf_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        await commitFirestorePatch(
          req.idToken!,
          `notifications/${notifId}`,
          {
            id: notifId,
            recipientUid: String(existingOrder.userId),
            recipientEmail: String(existingOrder.userEmail || '').toLowerCase(),
            recipientRole: 'CUSTOMER',
            title: `Order ${existingOrder.orderNumber || orderId}: ${nextStatus}`,
            message:
              nextStatus === 'Failed Delivery'
                ? `Delivery attempt could not be completed (${failedReason}). Our team will follow up.`
                : `Your AHAAR delivery status is now "${nextStatus}".`,
            category: 'delivery',
            relatedOrderId: orderId,
            isRead: false,
          },
          [],
          true,
        ).catch(() => {});
      }

      res.json({ ok: true, orderId, ...patchFields });
    },
  );

  // Admin: assign an order to an active delivery partner
  app.post(
    '/api/admin/orders/:orderId/assign',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      if (!isCallerAdmin(req)) {
        res.status(403).json({ error: 'Admin access required.' });
        return;
      }
      const orderId = String(req.params.orderId || '').trim();
      const body = (req.body || {}) as { partnerId?: string; deliveryDate?: string };
      const partnerId = String(body.partnerId || '').trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(orderId) || !/^[a-zA-Z0-9_-]{1,128}$/.test(partnerId)) {
        res.status(400).json({ error: 'Valid orderId and partnerId are required.' });
        return;
      }

      const partner = await fetchFirestoreDocument<Record<string, unknown>>(
        `deliveryPartners/${partnerId}`,
        req.idToken!,
      );
      if (!partner || partner.isActive !== true) {
        res.status(404).json({ error: 'Active delivery partner not found.' });
        return;
      }
      const deliveryDate = String(body.deliveryDate || '').trim().slice(0, 20);
      const patchFields: Record<string, unknown> = {
        assignedPartnerId: partnerId,
        assignedPartnerUid: String(partner.uid || ''),
        assignedPartnerEmail: String(partner.email || '').trim().toLowerCase(),
        assignedPartnerName: String(partner.name || '').trim().slice(0, 120),
        assignedPartnerActive: true,
        deliveryStatus: 'Assigned',
        orderStatus: 'confirmed',
        deliveryDate,
      };
      const result = await commitFirestorePatch(
        req.idToken!,
        `orders/${orderId}`,
        patchFields,
        Object.keys(patchFields),
      );
      if (!result.ok) {
        res.status(result.status === 403 ? 403 : 500).json({
          error: 'Could not assign order. Ensure latest firestore.rules are published.',
        });
        return;
      }

      const notifId = `ntf_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      await commitFirestorePatch(
        req.idToken!,
        `notifications/${notifId}`,
        {
          id: notifId,
          recipientUid: String(partner.uid || ''),
          recipientEmail: String(partner.email || '').trim().toLowerCase(),
          recipientRole: 'DELIVERY_PARTNER',
          title: 'New delivery assigned',
          message: `Order ${orderId} has been assigned to you${deliveryDate ? ` for ${deliveryDate}` : ''}.`,
          category: 'delivery',
          relatedOrderId: orderId,
          isRead: false,
        },
        [],
        true,
      ).catch(() => {});

      res.json({ ok: true, orderId, ...patchFields });
    },
  );

  // Private admin status check (never exposes admin email to non-admins)
  app.get('/api/admin/status', requireAuth, (req: AuthRequest, res: Response) => {
    const isAdmin = isCallerAdmin(req);
    if (!isAdmin) {
      res.json({ isAdmin: false, otpVerified: false });
      return;
    }
    const otpHeader = req.headers['x-admin-otp-token'];
    const otpToken = Array.isArray(otpHeader) ? otpHeader[0] : otpHeader;
    const otpVerified = verifyAdminOtpSessionToken(otpToken, req.user!.uid);
    const emailMode = getServerEmailMode();
    const emailDeliveryConfigured = emailMode !== 'gmail_oauth';
    res.json({ isAdmin: true, otpVerified, emailDeliveryConfigured, emailMode });
  });

  app.post(
    '/api/admin/otp/request',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        if (!isCallerAdmin(req)) {
          res.status(403).json({ error: 'Access restricted.' });
          return;
        }
        const uid = req.user!.uid;
        const existing = adminOtpChallenges.get(uid);
        if (existing && Date.now() - existing.requestedAt < 30_000) {
          const waitSec = Math.ceil((30_000 - (Date.now() - existing.requestedAt)) / 1000);
          res.status(429).json({
            error: `Please wait ${waitSec}s before requesting another verification code.`,
          });
          return;
        }

        const otp = String(crypto.randomInt(100000, 1000000));
        const otpHash = hashOtp(uid, otp);
        const expiresAt = Date.now() + 5 * 60_000;

        adminOtpChallenges.set(uid, {
          otpHash,
          expiresAt,
          requestedAt: Date.now(),
          attempts: 0,
        });

        const challengeToken = signStatelessPayload('otp-challenge', {
          uid,
          otpHash,
          exp: expiresAt,
        });

        const googleTokenHeader = req.headers['x-google-access-token'];
        const googleAccessToken = Array.isArray(googleTokenHeader)
          ? googleTokenHeader[0]
          : googleTokenHeader;

        const dispatch = await dispatchAdminOtpEmail(otp, googleAccessToken);
        if (dispatch.method === 'needs_gmail_auth' || dispatch.authExpired) {
          adminOtpChallenges.delete(uid);
          res.status(dispatch.authExpired ? 401 : 400).json({
            requiresGmailAuth: true,
            error:
              dispatch.error ||
              'Connect your authorized Gmail account to send your real 6-digit verification code.',
          });
          return;
        }

        if (!dispatch.delivered) {
          adminOtpChallenges.delete(uid);
          res.status(502).json({
            error:
              dispatch.error ||
              'Unable to send verification email right now. Please check your email provider settings and try again.',
          });
          return;
        }

        res.json({
          sent: true,
          deliveryMethod: dispatch.method,
          challengeToken,
          message:
            dispatch.method === 'gmail_oauth'
              ? 'A real 6-digit verification code has been sent to your Gmail inbox. Check Inbox (or Spam) and enter it below.'
              : 'A real 6-digit verification code has been sent to your authorized email inbox. Check Inbox (or Spam) and enter it below.',
        });
      } catch (err) {
        console.error('Admin OTP request error:', err);
        res.status(500).json({ error: 'Failed to generate verification code.' });
      }
    },
  );

  app.post('/api/admin/otp/verify', requireAuth, (req: AuthRequest, res: Response) => {
    if (!isCallerAdmin(req)) {
      res.status(403).json({ error: 'Access restricted.' });
      return;
    }
    const uid = req.user!.uid;
    const body = req.body as { otp?: string; challengeToken?: string };
    const submittedOtp = String(body?.otp || '').trim();
    if (!/^\d{6}$/.test(submittedOtp)) {
      res.status(400).json({ error: 'Enter a valid 6-digit numeric code.' });
      return;
    }

    const memChallenge = adminOtpChallenges.get(uid);
    let expectedHash: string | null = null;

    if (body?.challengeToken) {
      const parsed = verifyStatelessPayload<{
        uid: string;
        otpHash: string;
        exp: number;
      }>('otp-challenge', body.challengeToken);
      if (!parsed || parsed.uid !== uid) {
        res.status(400).json({ error: 'Invalid verification challenge. Request a new code.' });
        return;
      }
      if (Date.now() > parsed.exp) {
        adminOtpChallenges.delete(uid);
        res.status(400).json({ error: 'Verification code expired. Request a new code.' });
        return;
      }
      expectedHash = parsed.otpHash;
    } else if (memChallenge) {
      if (Date.now() > memChallenge.expiresAt) {
        adminOtpChallenges.delete(uid);
        res.status(400).json({ error: 'Verification code expired. Request a new code.' });
        return;
      }
      expectedHash = memChallenge.otpHash;
    }

    if (!expectedHash) {
      res.status(400).json({ error: 'Please request a verification code first.' });
      return;
    }

    if (memChallenge && memChallenge.attempts >= 5) {
      adminOtpChallenges.delete(uid);
      res.status(429).json({ error: 'Too many invalid attempts. Request a new code.' });
      return;
    }

    const expectedBuf = Buffer.from(expectedHash, 'utf8');
    const actualBuf = Buffer.from(hashOtp(uid, submittedOtp), 'utf8');
    if (
      expectedBuf.length !== actualBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, actualBuf)
    ) {
      if (memChallenge) {
        memChallenge.attempts += 1;
        if (memChallenge.attempts >= 5) {
          adminOtpChallenges.delete(uid);
        }
      }
      res.status(400).json({ error: 'Invalid verification code.' });
      return;
    }

    adminOtpChallenges.delete(uid);
    const { token, expiresAt } = issueAdminOtpSessionToken(uid);
    res.json({ verified: true, adminOtpToken: token, expiresAt });
  });

  app.post(
    '/api/payments/create-order',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        pruneStaleSessions();
        const body = req.body as {
          items?: {
            productId?: string;
            quantityLabel?: string;
            customGrams?: number;
            units?: number;
          }[];
          customer?: Partial<CheckoutFormInput>;
        };

        if (!Array.isArray(body.items) || body.items.length === 0) {
          res.status(400).json({ error: 'Your cart is empty.' });
          return;
        }
        if (body.items.length > 50) {
          res.status(400).json({ error: 'Too many line items in a single order.' });
          return;
        }

        const customerInput = body.customer || {};
        const customerName = String(customerInput.customerName || '').trim().slice(0, 120);
        const mobileNumber = String(customerInput.mobileNumber || '')
          .replace(/[^0-9+\-\s]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 15);
        const deliveryAreaRaw = String(customerInput.deliveryArea || '').trim().slice(0, 100);
        const fullAddress = String(customerInput.fullAddress || '').trim().slice(0, 300);
        const flatNumber = String(customerInput.flatNumber || '').trim().slice(0, 80);
        const buildingName = String(customerInput.buildingName || '').trim().slice(0, 120);
        const landmark = String(customerInput.landmark || '').trim().slice(0, 120);
        const deliveryInstructions = String(
          customerInput.deliveryInstructions || '',
        )
          .trim()
          .slice(0, 300);

        if (customerName.length < 2 || customerName.length > 120) {
          res.status(400).json({ error: 'Please enter a valid customer name.' });
          return;
        }
        const digitsOnly = mobileNumber.replace(/\D/g, '');
        if (
          digitsOnly.length < 10 ||
          digitsOnly.length > 13 ||
          !/^[0-9+\-\s]{10,15}$/.test(mobileNumber)
        ) {
          res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
          return;
        }
        if (fullAddress.length < 5 || flatNumber.length < 1) {
          res.status(400).json({
            error: 'Please complete your house/flat number and street/road address.',
          });
          return;
        }

        const { products, areas, settings } = await loadAuthoritativeStoreData();

        const serviceEval = evaluateServiceLocation({
          inputArea: deliveryAreaRaw,
          inputPincode: customerInput.pincode,
          latitude: customerInput.latitude,
          longitude: customerInput.longitude,
          areas,
        });
        const approvedArea = serviceEval.status === 'exact' ? serviceEval.matchedArea : undefined;
        if (!approvedArea) {
          res.status(400).json({
            error: UNAVAILABLE_LOCATION_MESSAGE,
          });
          return;
        }

        const productMap = new Map(products.map((p) => [p.id, p]));
        let subtotal = 0;
        let totalGrams = 0;
        const verifiedItems: PendingCheckoutSession['items'] = [];

        for (let idx = 0; idx < body.items.length; idx++) {
          const line = body.items[idx];
          const productId = String(line.productId || '').trim();
          const quantityLabel = String(line.quantityLabel || '').trim();
          const units = Number(line.units || 0);

          const product = productMap.get(productId);
          if (!product) {
            res.status(400).json({ error: `Product "${productId}" was not found.` });
            return;
          }
          if (!product.isAvailable || product.stockKg <= 0) {
            res.status(400).json({
              error: `${product.name} is currently unavailable. Please remove it from your cart.`,
            });
            return;
          }
          if (!Number.isInteger(units) || units < 1 || units > 50) {
            res.status(400).json({ error: `Invalid quantity for ${product.name}.` });
            return;
          }

          const configuredOptions = Array.isArray(product.quantityOptions)
            ? product.quantityOptions
            : [];
          const isConfiguredOption = configuredOptions.includes(quantityLabel);
          if (
            !isConfiguredOption &&
            !(product.allowCustomQuantity && quantityLabel.toLowerCase() === 'custom')
          ) {
            if (!product.allowCustomQuantity) {
              res.status(400).json({
                error: `Selected pack size "${quantityLabel}" is not enabled for ${product.name}.`,
              });
              return;
            }
          }

          const weightGrams = parseWeightGrams(quantityLabel, line.customGrams);
          if (!Number.isFinite(weightGrams) || weightGrams < 50 || weightGrams > 20000) {
            res.status(400).json({
              error: `Invalid weight selected for ${product.name}. Please choose between 50 g and 20 kg.`,
            });
            return;
          }
          const lineWeightKg = (weightGrams * units) / 1000;
          if (lineWeightKg > product.stockKg) {
            res.status(400).json({
              error: `Only ${product.stockKg} kg of ${product.name} is available right now.`,
            });
            return;
          }

          const unitPrice = computeUnitPrice(product.pricePerKg, weightGrams);
          const lineTotal = unitPrice * units;
          subtotal += lineTotal;
          totalGrams += weightGrams * units;

          verifiedItems.push({
            id: `item_${idx + 1}_${crypto.randomBytes(3).toString('hex')}`,
            productId: product.id,
            productName: product.name,
            teluguName: product.teluguName || '',
            quantityLabel:
              quantityLabel.toLowerCase() === 'custom'
                ? `${weightGrams} g`
                : quantityLabel,
            weightGrams,
            units,
            unitPrice,
            lineTotal,
          });
        }

        const totalWeightKg = Number((totalGrams / 1000).toFixed(2));
        const deliveryCharge = computeDeliveryCharge(totalWeightKg, settings);
        const finalTotal = Math.round((subtotal + deliveryCharge) * 100) / 100;
        const amountPaise = Math.round(finalTotal * 100);

        const orderId = `ord_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
        const orderNumber = generateOrderNumber();
        const checkoutSessionId = `chk_${crypto.randomBytes(12).toString('hex')}`;
        const sandboxNonce = crypto
          .createHmac('sha256', SESSION_SECRET)
          .update(`${checkoutSessionId}:${req.user!.uid}:${amountPaise}`)
          .digest('hex');

        const keyId = process.env.RAZORPAY_KEY_ID?.trim();
        const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

        let razorpayOrderId = `order_sandbox_${crypto.randomBytes(6).toString('hex')}`;
        let mode: 'live' | 'sandbox' = 'sandbox';

        if (keyId && keySecret) {
          const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
          const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
            method: 'POST',
            headers: {
              Authorization: `Basic ${authHeader}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              amount: amountPaise,
              currency: 'INR',
              receipt: orderNumber,
              notes: {
                ahaar_order_id: orderId,
                delivery_area: approvedArea.name,
                delivery_timing: settings.deliveryTimingLabel || 'Tomorrow Evening',
              },
            }),
          });

          if (!rzpRes.ok) {
            const errBody = await rzpRes.text();
            console.error('Razorpay create order error:', errBody);
            res.status(502).json({
              error: 'Unable to initialize Razorpay payment order. Please try again.',
            });
            return;
          }

          const rzpData = (await rzpRes.json()) as { id: string };
          razorpayOrderId = rzpData.id;
          mode = 'live';
        }

        const preferredDeliverySlot = normalizeDeliverySlot(
          customerInput.preferredDeliverySlot,
          settings,
        );
        const deliveryTiming = formatDeliveryTiming(
          settings.deliveryTimingLabel,
          preferredDeliverySlot,
        );

        const rzpReceiverName = String(customerInput.receiverName || customerName)
          .trim()
          .slice(0, 120);
        const rzpReceiverMobile = String(customerInput.receiverMobile || mobileNumber)
          .replace(/[^0-9+\-\s]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 15);
        const rzpReceiverDigits = rzpReceiverMobile.replace(/\D/g, '');
        const safeRzpReceiverMobile =
          rzpReceiverDigits.length >= 10 &&
          rzpReceiverDigits.length <= 13 &&
          /^[0-9+\-\s]{10,15}$/.test(rzpReceiverMobile)
            ? rzpReceiverMobile
            : mobileNumber;
        const rzpAltMobile = String(customerInput.alternateMobile || '')
          .replace(/[^0-9+\-\s]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 15);
        const rzpAltDigits = rzpAltMobile.replace(/\D/g, '');
        if (
          rzpAltMobile &&
          (rzpAltDigits.length < 10 ||
            rzpAltDigits.length > 13 ||
            !/^[0-9+\-\s]{10,15}$/.test(rzpAltMobile))
        ) {
          res.status(400).json({
            error: 'Please enter a valid 10-digit alternative mobile number, or leave it blank.',
          });
          return;
        }
        const rzpCity = String(customerInput.city || approvedArea.city || 'Visakhapatnam')
          .trim()
          .slice(0, 80);
        const rzpState = String(customerInput.state || 'Andhra Pradesh')
          .trim()
          .slice(0, 80);
        const rzpPincode = String(customerInput.pincode || approvedArea.pincode || '')
          .replace(/\D/g, '')
          .slice(0, 10);
        const rzpAddressType: AddressType =
          customerInput.addressType === 'office' || customerInput.addressType === 'other'
            ? customerInput.addressType
            : 'home';
        const rzpHasCoords = isValidCoordinates(customerInput.latitude, customerInput.longitude);
        const rzpLat = rzpHasCoords ? roundCoord(customerInput.latitude as number) : null;
        const rzpLng = rzpHasCoords ? roundCoord(customerInput.longitude as number) : null;
        const rzpMapsUrl = rzpHasCoords ? buildGoogleMapsUrl(rzpLat, rzpLng) : '';
        const rzpConsistency = checkAddressGpsConsistency({
          area: approvedArea.name,
          city: rzpCity,
          latitude: rzpLat,
          longitude: rzpLng,
        });
        const rzpPinConfirmed = rzpHasCoords && Boolean(customerInput.locationConfirmed);
        const rzpSnapshot: OrderAddressSnapshot = {
          addressId: String(customerInput.selectedAddressId || '').slice(0, 128),
          receiverName: rzpReceiverName.length >= 2 ? rzpReceiverName : customerName,
          receiverMobile: safeRzpReceiverMobile,
          ...(rzpAltMobile ? { alternateMobile: rzpAltMobile } : {}),
          houseFlatNumber: flatNumber,
          buildingName,
          streetRoad: fullAddress,
          area: approvedArea.name,
          city: rzpCity,
          state: rzpState,
          pincode: rzpPincode,
          landmark,
          deliveryInstructions,
          fullFormattedAddress: formatAddressSummary({
            houseFlatNumber: flatNumber,
            buildingName,
            streetRoad: fullAddress,
            landmark,
            area: approvedArea.name,
            city: rzpCity,
            state: rzpState,
            pincode: rzpPincode,
          }).slice(0, 580),
          addressType: rzpAddressType,
          latitude: rzpLat,
          longitude: rzpLng,
          googleMapsUrl: rzpMapsUrl,
          locationConfirmed: rzpPinConfirmed,
          locationMismatchWarning: Boolean(
            customerInput.locationMismatchWarning || rzpConsistency.mismatch,
          ),
          snapshotCreatedAt: new Date().toISOString(),
        };
        const rzpDeliveryLocation: DeliveryLocation | null = rzpHasCoords
          ? {
              latitude: rzpLat as number,
              longitude: rzpLng as number,
              source:
                customerInput.locationSource === 'gps' ||
                customerInput.locationSource === 'saved_address'
                  ? customerInput.locationSource
                  : 'manual',
              confirmed: rzpPinConfirmed,
            }
          : null;

        const sessionData: PendingCheckoutSession = {
          checkoutSessionId,
          userId: req.user!.uid,
          userEmail: req.user!.email || '',
          orderId,
          orderNumber,
          razorpayOrderId,
          sandboxNonce,
          mode,
          amountPaise,
          subtotal,
          deliveryCharge,
          finalTotal,
          totalWeightKg,
          deliveryTiming,
          preferredDeliverySlot,
          deliveryAddressSnapshot: rzpSnapshot,
          deliveryLocation: rzpDeliveryLocation,
          googleMapsUrl: rzpMapsUrl,
          customer: {
            customerName,
            mobileNumber,
            receiverName: rzpSnapshot.receiverName,
            receiverMobile: rzpSnapshot.receiverMobile,
            alternateMobile: rzpAltMobile,
            deliveryArea: approvedArea.name,
            city: rzpCity,
            state: rzpState,
            pincode: rzpPincode,
            fullAddress,
            flatNumber,
            buildingName,
            landmark,
            deliveryInstructions,
            preferredDeliverySlot,
            latitude: rzpLat,
            longitude: rzpLng,
            googleMapsUrl: rzpMapsUrl,
            locationConfirmed: rzpPinConfirmed,
          },
          approvedAreaName: approvedArea.name,
          items: verifiedItems,
          createdAtMs: Date.now(),
        };

        pendingSessions.set(checkoutSessionId, sessionData);
        const sessionToken = signStatelessPayload('checkout-session', {
          ...sessionData,
          exp: Date.now() + 45 * 60_000,
        });

        res.json({
          checkoutSessionId,
          sessionToken,
          orderId,
          orderNumber,
          razorpayOrderId,
          keyId: mode === 'live' ? keyId : undefined,
          sandboxNonce: mode === 'sandbox' ? sandboxNonce : undefined,
          amountPaise,
          currency: 'INR',
          mode,
          summary: {
            subtotal,
            deliveryCharge,
            finalTotal,
            totalWeightKg,
            deliveryTiming: settings.deliveryTimingLabel || 'Tomorrow Evening',
            deliveryArea: approvedArea.name,
            items: verifiedItems,
          },
        });
      } catch (err) {
        console.error('Create order error:', err);
        res.status(500).json({ error: 'Failed to prepare checkout order.' });
      }
    },
  );

  app.post(
    '/api/payments/verify',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const body = req.body as {
          checkoutSessionId?: string;
          sessionToken?: string;
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
          sandboxNonce?: string;
        };

        const checkoutSessionId = String(body.checkoutSessionId || '').trim();
        if (!checkoutSessionId) {
          res.status(400).json({ error: 'Missing checkout session ID.' });
          return;
        }

        // Duplicate payment idempotency check (in-memory fast path)
        const existingReceipt = processedPayments.get(checkoutSessionId);
        if (existingReceipt) {
          res.json({ verified: true, duplicatePrevented: true, order: existingReceipt });
          return;
        }

        let session: PendingCheckoutSession | null =
          pendingSessions.get(checkoutSessionId) || null;

        if (!session && body.sessionToken) {
          const decodedSession = verifyStatelessPayload<
            PendingCheckoutSession & { exp: number }
          >('checkout-session', body.sessionToken);
          if (
            decodedSession &&
            decodedSession.checkoutSessionId === checkoutSessionId &&
            Date.now() <= decodedSession.exp
          ) {
            session = decodedSession;
          }
        }

        if (!session) {
          res.status(404).json({
            error: 'Checkout session expired or not found. Please start checkout again.',
          });
          return;
        }

        if (session.userId !== req.user!.uid) {
          res.status(403).json({ error: 'Forbidden: session owner mismatch.' });
          return;
        }

        let verifiedPaymentId = '';
        let paymentProvider = 'razorpay';

        if (session.mode === 'live') {
          const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
          const rzpOrderId = String(body.razorpay_order_id || '').trim();
          const rzpPaymentId = String(body.razorpay_payment_id || '').trim();
          const rzpSignature = String(body.razorpay_signature || '').trim();

          if (!rzpOrderId || !rzpPaymentId || !rzpSignature) {
            res.status(400).json({ error: 'Incomplete Razorpay payment response.' });
            return;
          }
          if (rzpOrderId !== session.razorpayOrderId) {
            res.status(400).json({ error: 'Razorpay order ID mismatch.' });
            return;
          }

          for (const prev of processedPayments.values()) {
            if (prev.razorpayPaymentId === rzpPaymentId) {
              res.json({ verified: true, duplicatePrevented: true, order: prev });
              return;
            }
          }

          const expectedSig = crypto
            .createHmac('sha256', keySecret)
            .update(`${rzpOrderId}|${rzpPaymentId}`)
            .digest('hex');

          const expectedBuf = Buffer.from(expectedSig, 'utf8');
          const actualBuf = Buffer.from(rzpSignature, 'utf8');
          if (
            expectedBuf.length !== actualBuf.length ||
            !crypto.timingSafeEqual(expectedBuf, actualBuf)
          ) {
            res.status(400).json({
              error: 'Payment signature verification failed. Order was not confirmed.',
            });
            return;
          }

          verifiedPaymentId = rzpPaymentId;
          paymentProvider = 'razorpay';
        } else {
          const providedNonce = String(body.sandboxNonce || '').trim();
          const expectedBuf = Buffer.from(session.sandboxNonce, 'utf8');
          const actualBuf = Buffer.from(providedNonce, 'utf8');
          if (
            expectedBuf.length !== actualBuf.length ||
            !crypto.timingSafeEqual(expectedBuf, actualBuf)
          ) {
            res.status(400).json({ error: 'Sandbox payment verification token mismatch.' });
            return;
          }
          verifiedPaymentId = `pay_sandbox_${crypto.randomBytes(6).toString('hex')}`;
          paymentProvider = 'razorpay_sandbox';
        }

        const itemsSummary = session.items
          .map((i) => `${i.productName} (${i.quantityLabel} x${i.units})`)
          .join(', ')
          .slice(0, 490);

        const n8nStatus = await triggerN8nWhatsAppWebhook({
          event: 'order.confirmed',
          orderId: session.orderId,
          orderNumber: session.orderNumber,
          customerName: session.customer.customerName,
          mobileNumber: session.customer.mobileNumber,
          deliveryArea: session.approvedAreaName,
          fullAddress: session.customer.fullAddress,
          flatNumber: session.customer.flatNumber,
          landmark: session.customer.landmark,
          deliveryInstructions: session.customer.deliveryInstructions || '',
          deliveryTiming: session.deliveryTiming,
          itemsSummary,
          items: session.items,
          totalWeightKg: session.totalWeightKg,
          subtotal: session.subtotal,
          deliveryCharge: session.deliveryCharge,
          finalTotal: session.finalTotal,
          paymentStatus: 'paid',
          paymentProvider,
          razorpayOrderId: session.razorpayOrderId,
          razorpayPaymentId: verifiedPaymentId,
          confirmedAt: new Date().toISOString(),
        });

        const orderDocFields: Record<string, unknown> = {
          id: session.orderId,
          orderNumber: session.orderNumber,
          userId: session.userId,
          userEmail: session.userEmail,
          customerName: session.customer.customerName,
          mobileNumber: session.customer.mobileNumber,
          deliveryArea: session.approvedAreaName,
          fullAddress: session.customer.fullAddress,
          flatNumber: session.customer.flatNumber,
          landmark: session.customer.landmark,
          deliveryInstructions: session.customer.deliveryInstructions || '',
          deliveryTiming: session.deliveryTiming,
          ...(session.preferredDeliverySlot
            ? { preferredDeliverySlot: session.preferredDeliverySlot }
            : {}),
          itemCount: session.items.length,
          itemsSummary,
          totalWeightKg: session.totalWeightKg,
          subtotal: session.subtotal,
          deliveryCharge: session.deliveryCharge,
          finalTotal: session.finalTotal,
          paymentStatus: 'paid',
          paymentProvider,
          razorpayOrderId: session.razorpayOrderId,
          razorpayPaymentId: verifiedPaymentId,
          orderStatus: 'confirmed',
          deliveryStatus: 'Pending',
          ...(session.deliveryAddressSnapshot
            ? { deliveryAddressSnapshot: session.deliveryAddressSnapshot }
            : {}),
          ...(session.deliveryLocation !== undefined
            ? { deliveryLocation: session.deliveryLocation }
            : {}),
          googleMapsUrl: session.googleMapsUrl || '',
          n8nStatus,
          sheetsSyncStatus: 'PENDING',
          sheetsSyncedAt: '',
          sheetsSyncError: '',
          sheetsSyncAttempts: 0,
          sheetsRowNumber: null,
        };

        try {
          await commitOrderToFirestore(
            req.idToken!,
            session.orderId,
            orderDocFields,
            session.items,
          );
        } catch (commitErr) {
          if (commitErr instanceof OrderAlreadyExistsError) {
            const existingOrder = await fetchFirestoreDocument<VerifiedOrderReceipt>(
              `orders/${session.orderId}`,
              req.idToken,
            );
            if (existingOrder) {
              res.json({
                verified: true,
                duplicatePrevented: true,
                order: { ...existingOrder, items: session.items },
              });
              return;
            }
          }
          throw commitErr;
        }

        // Step 3–5: After confirmed Firestore save, sync delivery row to Google Sheets
        const sheetsResult = await syncOrderToGoogleSheets(
          buildSheetsRowFromOrder(orderDocFields),
        );
        const sheetsAttempts = sheetsResult.mode === 'none' ? 0 : 1;
        await tryPatchOrderSheetsStatusWithServiceAccount(
          FIRESTORE_BASE_URL,
          session.orderId,
          {
            sheetsSyncStatus: sheetsResult.status,
            sheetsSyncedAt: sheetsResult.syncedAt,
            sheetsSyncError: sheetsResult.error,
            sheetsSyncAttempts: sheetsAttempts,
            sheetsRowNumber: sheetsResult.rowNumber,
          },
        );

        const receipt: VerifiedOrderReceipt = {
          orderId: session.orderId,
          orderNumber: session.orderNumber,
          razorpayOrderId: session.razorpayOrderId,
          razorpayPaymentId: verifiedPaymentId,
          paymentStatus: 'paid',
          paymentProvider,
          finalTotal: session.finalTotal,
          subtotal: session.subtotal,
          deliveryCharge: session.deliveryCharge,
          totalWeightKg: session.totalWeightKg,
          deliveryTiming: session.deliveryTiming,
          preferredDeliverySlot: session.preferredDeliverySlot,
          deliveryAddressSnapshot: session.deliveryAddressSnapshot,
          deliveryLocation: session.deliveryLocation,
          googleMapsUrl: session.googleMapsUrl || '',
          deliveryArea: session.approvedAreaName,
          customerName: session.customer.customerName,
          mobileNumber: session.customer.mobileNumber,
          fullAddress: session.customer.fullAddress,
          flatNumber: session.customer.flatNumber,
          landmark: session.customer.landmark,
          deliveryInstructions: session.customer.deliveryInstructions || '',
          itemsSummary,
          itemCount: session.items.length,
          n8nStatus,
          sheetsSyncStatus: sheetsResult.status,
          sheetsSyncedAt: sheetsResult.syncedAt,
          sheetsSyncError: sheetsResult.error,
          sheetsSyncAttempts: sheetsAttempts,
          sheetsRowNumber: sheetsResult.rowNumber,
          items: session.items,
        };

        processedPayments.set(checkoutSessionId, receipt);
        pendingSessions.delete(checkoutSessionId);

        res.json({ verified: true, order: receipt });
      } catch (err) {
        console.error('Payment verification error:', err);
        const statusCode =
          err instanceof OrderPayloadValidationError || err instanceof FirestorePermissionError
            ? err.statusCode
            : 500;
        res.status(statusCode).json({
          error:
            err instanceof Error
              ? err.message
              : 'Payment verification failed on server.',
        });
      }
    },
  );

  // Direct order placement (payment step deferred per store preference)
  app.post(
    '/api/orders/place',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const body = req.body as {
          clientRequestId?: string;
          items?: {
            productId?: string;
            quantityLabel?: string;
            customGrams?: number;
            units?: number;
          }[];
          customer?: Partial<CheckoutFormInput>;
        };

        const clientRequestId =
          typeof body.clientRequestId === 'string'
            ? body.clientRequestId.trim().slice(0, 80)
            : '';
        const idempotencyKey = clientRequestId
          ? `${req.user!.uid}:${clientRequestId}`
          : '';
        if (idempotencyKey && processedDirectOrders.has(idempotencyKey)) {
          res.json({
            placed: true,
            duplicatePrevented: true,
            order: processedDirectOrders.get(idempotencyKey),
          });
          return;
        }

        if (!Array.isArray(body.items) || body.items.length === 0) {
          res.status(400).json({ error: 'Your cart is empty.' });
          return;
        }
        if (body.items.length > 50) {
          res.status(400).json({ error: 'Too many line items in a single order.' });
          return;
        }

        const customerInput = body.customer || {};
        const customerName = String(customerInput.customerName || '').trim().slice(0, 120);
        const rawMobile = String(customerInput.mobileNumber || '').trim();
        const sanitizedMobile = rawMobile.replace(/[^0-9+\-\s]/g, '').replace(/\s+/g, ' ').trim();
        const deliveryAreaRaw = String(customerInput.deliveryArea || '').trim().slice(0, 100);
        const fullAddress = String(customerInput.fullAddress || '').trim().slice(0, 300);
        const flatNumber = String(customerInput.flatNumber || '').trim().slice(0, 80);
        const buildingName = String(customerInput.buildingName || '').trim().slice(0, 120);
        const landmark = String(customerInput.landmark || '').trim().slice(0, 120);
        const deliveryInstructions = String(
          customerInput.deliveryInstructions || '',
        ).trim().slice(0, 300);

        if (customerName.length < 2) {
          res.status(400).json({ error: 'Please enter a valid customer name.' });
          return;
        }
        const digitsOnly = sanitizedMobile.replace(/\D/g, '');
        if (
          digitsOnly.length < 10 ||
          digitsOnly.length > 13 ||
          !/^[0-9+\-\s]{10,15}$/.test(sanitizedMobile)
        ) {
          res.status(400).json({
            error: 'Please enter a valid 10-digit mobile number (digits, spaces, +, or - only).',
          });
          return;
        }
        if (fullAddress.length < 5 || flatNumber.length < 1) {
          res.status(400).json({
            error: 'Please complete your house/flat number and street/road address.',
          });
          return;
        }
        const mobileNumber = sanitizedMobile;

        const { products, areas, settings } = await loadAuthoritativeStoreData();

        const serviceEval = evaluateServiceLocation({
          inputArea: deliveryAreaRaw,
          inputPincode: customerInput.pincode,
          latitude: customerInput.latitude,
          longitude: customerInput.longitude,
          areas,
        });
        const approvedArea = serviceEval.status === 'exact' ? serviceEval.matchedArea : undefined;
        if (!approvedArea) {
          res.status(400).json({
            error: UNAVAILABLE_LOCATION_MESSAGE,
          });
          return;
        }

        const productMap = new Map(products.map((p) => [p.id, p]));
        let subtotal = 0;
        let totalGrams = 0;
        const verifiedItems: PendingCheckoutSession['items'] = [];

        for (let idx = 0; idx < body.items.length; idx++) {
          const line = body.items[idx];
          const productId = String(line.productId || '').trim();
          const quantityLabel = String(line.quantityLabel || '').trim();
          const units = Number(line.units || 0);

          const product = productMap.get(productId);
          if (!product) {
            res.status(400).json({ error: `Product "${productId}" was not found.` });
            return;
          }
          if (!product.isAvailable || product.stockKg <= 0) {
            res.status(400).json({
              error: `${product.name} is currently unavailable. Please remove it from your cart.`,
            });
            return;
          }
          if (!Number.isInteger(units) || units < 1 || units > 50) {
            res.status(400).json({ error: `Invalid quantity for ${product.name}.` });
            return;
          }

          const configuredOptions = Array.isArray(product.quantityOptions)
            ? product.quantityOptions
            : [];
          const isConfiguredOption = configuredOptions.includes(quantityLabel);
          const isCustomBasketLabel = /^\d+(?:\.\d+)?\s*(g|kg|pcs?|bunch(?:es)?)$/i.test(
            quantityLabel,
          );
          if (
            !isConfiguredOption &&
            !isCustomBasketLabel &&
            !(product.allowCustomQuantity && quantityLabel.toLowerCase() === 'custom') &&
            !product.allowCustomQuantity
          ) {
            res.status(400).json({
              error: `Selected pack size "${quantityLabel}" is not enabled for ${product.name}.`,
            });
            return;
          }

          const weightGrams = parseWeightGrams(quantityLabel, line.customGrams);
          if (!Number.isFinite(weightGrams) || weightGrams < 50 || weightGrams > 20000) {
            res.status(400).json({
              error: `Invalid weight selected for ${product.name}. Please choose between 50 g and 20 kg.`,
            });
            return;
          }
          const lineWeightKg = (weightGrams * units) / 1000;
          if (lineWeightKg > product.stockKg) {
            res.status(400).json({
              error: `Only ${product.stockKg} kg of ${product.name} is available right now.`,
            });
            return;
          }

          const unitPrice = computeUnitPrice(product.pricePerKg, weightGrams);
          const lineTotal = unitPrice * units;
          subtotal += lineTotal;
          totalGrams += weightGrams * units;

          verifiedItems.push({
            id: `item_${idx + 1}_${crypto.randomBytes(3).toString('hex')}`,
            productId: product.id,
            productName: product.name,
            teluguName: product.teluguName || '',
            quantityLabel:
              quantityLabel.toLowerCase() === 'custom'
                ? `${weightGrams} g`
                : quantityLabel,
            weightGrams,
            units,
            unitPrice,
            lineTotal,
          });
        }

        const totalWeightKg = Number((totalGrams / 1000).toFixed(2));
        const deliveryCharge = computeDeliveryCharge(totalWeightKg, settings);
        const finalTotal = Math.round((subtotal + deliveryCharge) * 100) / 100;
        const orderId = `ord_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
        const orderNumber = generateOrderNumber();
        const preferredDeliverySlot = normalizeDeliverySlot(
          customerInput.preferredDeliverySlot,
          settings,
        );
        const deliveryTiming = formatDeliveryTiming(
          settings.deliveryTimingLabel,
          preferredDeliverySlot,
        );
        const itemsSummary = verifiedItems
          .map((i) => `${i.productName} (${i.quantityLabel} x${i.units})`)
          .join(', ')
          .slice(0, 490);

        const receiverName = String(customerInput.receiverName || customerName)
          .trim()
          .slice(0, 120);
        const rawReceiverMobile = String(
          customerInput.receiverMobile || mobileNumber,
        ).trim();
        const cleanedReceiverMobile = rawReceiverMobile
          .replace(/[^0-9+\-\s]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 15);
        const receiverDigits = cleanedReceiverMobile.replace(/\D/g, '');
        if (
          cleanedReceiverMobile &&
          (receiverDigits.length < 10 ||
            receiverDigits.length > 13 ||
            !/^[0-9+\-\s]{10,15}$/.test(cleanedReceiverMobile))
        ) {
          res.status(400).json({
            error: 'Please enter a valid 10-digit receiver mobile number.',
          });
          return;
        }
        const receiverMobile =
          receiverDigits.length >= 10 ? cleanedReceiverMobile : mobileNumber;
        const alternateMobile = String(customerInput.alternateMobile || '')
          .replace(/[^0-9+\-\s]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 15);
        const altDigits = alternateMobile.replace(/\D/g, '');
        if (
          alternateMobile &&
          (altDigits.length < 10 ||
            altDigits.length > 13 ||
            !/^[0-9+\-\s]{10,15}$/.test(alternateMobile))
        ) {
          res.status(400).json({
            error: 'Please enter a valid 10-digit alternative mobile number, or leave it blank.',
          });
          return;
        }
        const city = String(customerInput.city || approvedArea.city || 'Visakhapatnam')
          .trim()
          .slice(0, 80);
        const state = String(customerInput.state || 'Andhra Pradesh')
          .trim()
          .slice(0, 80);
        const pincode = String(customerInput.pincode || approvedArea.pincode || '')
          .replace(/\D/g, '')
          .slice(0, 10);
        const addressType: AddressType =
          customerInput.addressType === 'office' || customerInput.addressType === 'other'
            ? customerInput.addressType
            : 'home';

        const hasValidCoords = isValidCoordinates(
          customerInput.latitude,
          customerInput.longitude,
        );
        const lat = hasValidCoords ? roundCoord(customerInput.latitude as number) : null;
        const lng = hasValidCoords ? roundCoord(customerInput.longitude as number) : null;
        const googleMapsUrl = hasValidCoords ? buildGoogleMapsUrl(lat, lng) : '';
        const consistency = checkAddressGpsConsistency({
          area: approvedArea.name,
          city,
          latitude: lat,
          longitude: lng,
        });
        const pinConfirmed = hasValidCoords && Boolean(customerInput.locationConfirmed);

        const snapshotCreatedAt = new Date().toISOString();
        const deliveryAddressSnapshot: OrderAddressSnapshot = {
          addressId: String(customerInput.selectedAddressId || '').slice(0, 128),
          receiverName: receiverName.length >= 2 ? receiverName : customerName,
          receiverMobile,
          ...(alternateMobile ? { alternateMobile } : {}),
          houseFlatNumber: flatNumber,
          buildingName,
          streetRoad: fullAddress,
          area: approvedArea.name,
          city,
          state,
          pincode,
          landmark,
          deliveryInstructions,
          fullFormattedAddress: formatAddressSummary({
            houseFlatNumber: flatNumber,
            buildingName,
            streetRoad: fullAddress,
            landmark,
            area: approvedArea.name,
            city,
            state,
            pincode,
          }).slice(0, 580),
          addressType,
          latitude: lat,
          longitude: lng,
          googleMapsUrl,
          locationConfirmed: pinConfirmed,
          locationMismatchWarning: Boolean(
            customerInput.locationMismatchWarning || consistency.mismatch,
          ),
          snapshotCreatedAt,
        };

        const deliveryLocation: DeliveryLocation | null = hasValidCoords
          ? {
              latitude: lat as number,
              longitude: lng as number,
              source:
                customerInput.locationSource === 'gps' ||
                customerInput.locationSource === 'saved_address'
                  ? customerInput.locationSource
                  : 'manual',
              confirmed: pinConfirmed,
            }
          : null;

        const n8nStatus = await triggerN8nWhatsAppWebhook({
          event: 'order.placed',
          orderId,
          orderNumber,
          customerName,
          mobileNumber,
          receiverName: deliveryAddressSnapshot.receiverName,
          receiverMobile: deliveryAddressSnapshot.receiverMobile,
          ...(deliveryAddressSnapshot.alternateMobile
            ? { alternateMobile: deliveryAddressSnapshot.alternateMobile }
            : {}),
          deliveryArea: approvedArea.name,
          fullAddress,
          flatNumber,
          landmark,
          googleMapsUrl,
          latitude: lat,
          longitude: lng,
          deliveryInstructions,
          deliveryTiming,
          itemsSummary,
          items: verifiedItems,
          totalWeightKg,
          subtotal,
          deliveryCharge,
          finalTotal,
          paymentStatus: 'pending',
          paymentProvider: 'pay_on_delivery',
          placedAt: new Date().toISOString(),
        });

        const orderDocFields: Record<string, unknown> = {
          id: orderId,
          orderNumber,
          userId: req.user!.uid,
          userEmail: req.user!.email || '',
          customerName,
          mobileNumber,
          deliveryArea: approvedArea.name,
          fullAddress,
          flatNumber,
          landmark,
          deliveryInstructions,
          deliveryTiming,
          preferredDeliverySlot,
          itemCount: verifiedItems.length,
          itemsSummary,
          totalWeightKg,
          subtotal,
          deliveryCharge,
          finalTotal,
          paymentStatus: 'pending',
          paymentProvider: 'pay_on_delivery',
          razorpayOrderId: 'deferred',
          razorpayPaymentId: 'pending',
          orderStatus: 'confirmed',
          deliveryStatus: 'Pending',
          deliveryAddressSnapshot,
          deliveryLocation,
          googleMapsUrl,
          n8nStatus,
          sheetsSyncStatus: 'PENDING',
          sheetsSyncedAt: '',
          sheetsSyncError: '',
          sheetsSyncAttempts: 0,
          sheetsRowNumber: null,
        };

        // Step 2: Commit authoritative order to Firebase Firestore FIRST
        await commitOrderToFirestore(
          req.idToken!,
          orderId,
          orderDocFields,
          verifiedItems,
        );

        // Step 3–5: Only after Firestore confirms success, sync secondary row to Google Sheets
        const sheetsResult = await syncOrderToGoogleSheets(
          buildSheetsRowFromOrder(orderDocFields),
        );
        const sheetsAttempts = sheetsResult.mode === 'none' ? 0 : 1;
        await tryPatchOrderSheetsStatusWithServiceAccount(
          FIRESTORE_BASE_URL,
          orderId,
          {
            sheetsSyncStatus: sheetsResult.status,
            sheetsSyncedAt: sheetsResult.syncedAt,
            sheetsSyncError: sheetsResult.error,
            sheetsSyncAttempts: sheetsAttempts,
            sheetsRowNumber: sheetsResult.rowNumber,
          },
        );

        // Best-effort real order confirmation email via configured SMTP / Resend
        void sendOrderConfirmationEmailBestEffort({
          to: req.user!.email || '',
          orderNumber,
          customerName,
          deliveryArea: approvedArea.name,
          deliveryTiming,
          itemsSummary,
          subtotal,
          deliveryCharge,
          finalTotal,
        });

        const responseOrder = {
          id: orderId,
          orderId,
          orderNumber,
          razorpayOrderId: 'deferred',
          razorpayPaymentId: 'pending',
          paymentStatus: 'pending',
          paymentProvider: 'pay_on_delivery',
          orderStatus: 'confirmed',
          deliveryStatus: 'Pending',
          deliveryAddressSnapshot,
          deliveryLocation,
          googleMapsUrl,
          finalTotal,
          subtotal,
          deliveryCharge,
          totalWeightKg,
          deliveryTiming,
          preferredDeliverySlot,
          deliveryArea: approvedArea.name,
          customerName,
          mobileNumber,
          fullAddress,
          flatNumber,
          landmark,
          deliveryInstructions,
          itemsSummary,
          itemCount: verifiedItems.length,
          n8nStatus,
          sheetsSyncStatus: sheetsResult.status,
          sheetsSyncedAt: sheetsResult.syncedAt,
          sheetsSyncError: sheetsResult.error,
          sheetsSyncAttempts: sheetsAttempts,
          sheetsRowNumber: sheetsResult.rowNumber,
          items: verifiedItems,
        };

        if (idempotencyKey) {
          processedDirectOrders.set(idempotencyKey, responseOrder);
          if (processedDirectOrders.size > 200) {
            const firstKey = processedDirectOrders.keys().next().value;
            if (firstKey) processedDirectOrders.delete(firstKey);
          }
        }

        res.json({
          placed: true,
          order: responseOrder,
        });
      } catch (err) {
        console.error('Direct order place error:', err);
        const statusCode =
          err instanceof OrderPayloadValidationError || err instanceof FirestorePermissionError
            ? err.statusCode
            : 500;
        res.status(statusCode).json({
          error:
            err instanceof Error ? err.message : 'Unable to place order right now.',
        });
      }
    },
  );

  app.post(
    '/api/orders/:orderId/resend-webhook',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const otpHeader = req.headers['x-admin-otp-token'];
        const otpToken = Array.isArray(otpHeader) ? otpHeader[0] : otpHeader;
        if (!isCallerAdmin(req) || !verifyAdminOtpSessionToken(otpToken, req.user!.uid)) {
          res.status(403).json({ error: 'Verified admin OTP session required.' });
          return;
        }
        const orderId = String(req.params.orderId || '').trim();
        if (!/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
          res.status(400).json({ error: 'Invalid order ID.' });
          return;
        }
        const order = await fetchFirestoreDocument<Record<string, unknown>>(
          `orders/${orderId}`,
          req.idToken,
        );
        if (!order) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }
        const n8nStatus = await triggerN8nWhatsAppWebhook({
          event: 'order.confirmed.resend',
          ...order,
          resentAt: new Date().toISOString(),
        });
        res.json({ n8nStatus });
      } catch (err) {
        console.error('Resend webhook error:', err);
        res.status(500).json({ error: 'Failed to trigger n8n webhook.' });
      }
    },
  );

  // Authenticated post-order Sheets sync trigger (used after direct Firestore fallback placement)
  app.post(
    '/api/orders/:orderId/sync-sheets-trigger',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const orderId = String(req.params.orderId || '').trim();
        if (!/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
          res.status(400).json({ error: 'Invalid order ID.' });
          return;
        }
        const order = await fetchFirestoreDocument<Record<string, unknown>>(
          `orders/${orderId}`,
          req.idToken,
        );
        if (!order) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }
        const isOwner = String(order.userId || '') === req.user!.uid;
        if (!isOwner && !isCallerAdmin(req)) {
          res.status(403).json({ error: 'Forbidden: order ownership mismatch.' });
          return;
        }
        if (order.sheetsSyncStatus === 'SYNCED') {
          res.json({
            sheetsSyncStatus: 'SYNCED',
            sheetsSyncedAt: String(order.sheetsSyncedAt || ''),
            sheetsSyncError: '',
            sheetsSyncAttempts: Number(order.sheetsSyncAttempts || 1),
            sheetsRowNumber:
              typeof order.sheetsRowNumber === 'number' ? order.sheetsRowNumber : null,
            duplicatePrevented: true,
          });
          return;
        }

        const result = await syncOrderToGoogleSheets(buildSheetsRowFromOrder(order));
        const prevAttempts = Number(order.sheetsSyncAttempts || 0);
        const nextAttempts =
          result.mode === 'none' ? prevAttempts : Math.min(1000, prevAttempts + 1);
        const fields = {
          sheetsSyncStatus: result.status,
          sheetsSyncedAt: result.syncedAt,
          sheetsSyncError: result.error,
          sheetsSyncAttempts: nextAttempts,
          sheetsRowNumber: result.rowNumber,
        };
        await tryPatchOrderSheetsStatusWithServiceAccount(
          FIRESTORE_BASE_URL,
          orderId,
          fields,
        );
        res.json({ ...fields, duplicatePrevented: result.duplicatePrevented });
      } catch (err) {
        console.error('Sheets sync trigger error:', err);
        res.status(500).json({ error: 'Unable to sync order to Google Sheets.' });
      }
    },
  );

  // Admin-only single-order Google Sheets retry & Firestore status persistence
  app.post(
    '/api/orders/:orderId/sync-sheets',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const otpHeader = req.headers['x-admin-otp-token'];
        const otpToken = Array.isArray(otpHeader) ? otpHeader[0] : otpHeader;
        if (!isCallerAdmin(req) || !verifyAdminOtpSessionToken(otpToken, req.user!.uid)) {
          res.status(403).json({ error: 'Verified admin OTP session required.' });
          return;
        }
        const orderId = String(req.params.orderId || '').trim();
        if (!/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
          res.status(400).json({ error: 'Invalid order ID.' });
          return;
        }
        const order = await fetchFirestoreDocument<Record<string, unknown>>(
          `orders/${orderId}`,
          req.idToken,
        );
        if (!order) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }

        const result = await syncOrderToGoogleSheets(buildSheetsRowFromOrder(order));
        const prevAttempts = Number(order.sheetsSyncAttempts || 0);
        const nextAttempts =
          result.mode === 'none' ? prevAttempts : Math.min(1000, prevAttempts + 1);
        const fields = {
          sheetsSyncStatus: result.status,
          sheetsSyncedAt: result.syncedAt,
          sheetsSyncError: result.error,
          sheetsSyncAttempts: nextAttempts,
          sheetsRowNumber: result.rowNumber,
        };
        const persisted = await commitOrderSheetsStatusWithAdminToken(
          req.idToken!,
          orderId,
          fields,
        );
        res.json({
          ...fields,
          duplicatePrevented: result.duplicatePrevented,
          persisted,
          mode: result.mode,
        });
      } catch (err) {
        console.error('Admin Sheets sync error:', err);
        res.status(500).json({ error: 'Failed to sync order to Google Sheets.' });
      }
    },
  );

  // Admin-only batch retry for PENDING/FAILED orders (capped at 25 per call, deduplicated)
  app.post(
    '/api/orders/sync-sheets-batch',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const otpHeader = req.headers['x-admin-otp-token'];
        const otpToken = Array.isArray(otpHeader) ? otpHeader[0] : otpHeader;
        if (!isCallerAdmin(req) || !verifyAdminOtpSessionToken(otpToken, req.user!.uid)) {
          res.status(403).json({ error: 'Verified admin OTP session required.' });
          return;
        }
        const sheetsInfo = getGoogleSheetsStatus();
        if (!sheetsInfo.configured) {
          res.status(400).json({
            error:
              'Google Sheets backend credentials are not configured yet. Add GOOGLE_SHEETS_* secrets on the server first.',
          });
          return;
        }

        const allOrders = await fetchFirestoreCollection<Record<string, unknown>>(
          'orders',
          req.idToken,
        );
        const unsynced = allOrders
          .filter((o) => o.sheetsSyncStatus !== 'SYNCED')
          .slice(0, 25);

        let synced = 0;
        let failed = 0;
        let pending = 0;
        let skipped = allOrders.length - unsynced.length;
        const updates: Record<string, unknown>[] = [];

        for (const order of unsynced) {
          const orderId = String(order.id || '').trim();
          if (!orderId) {
            skipped += 1;
            continue;
          }
          const result = await syncOrderToGoogleSheets(buildSheetsRowFromOrder(order));
          const prevAttempts = Number(order.sheetsSyncAttempts || 0);
          const nextAttempts = Math.min(1000, prevAttempts + 1);
          const fields = {
            orderId,
            sheetsSyncStatus: result.status,
            sheetsSyncedAt: result.syncedAt,
            sheetsSyncError: result.error,
            sheetsSyncAttempts: nextAttempts,
            sheetsRowNumber: result.rowNumber,
            duplicatePrevented: result.duplicatePrevented,
          };
          await commitOrderSheetsStatusWithAdminToken(req.idToken!, orderId, fields);
          updates.push(fields);
          if (result.status === 'SYNCED') synced += 1;
          else if (result.status === 'FAILED') failed += 1;
          else pending += 1;
        }

        res.json({
          totalChecked: unsynced.length,
          synced,
          failed,
          pending,
          skipped,
          updates,
        });
      } catch (err) {
        console.error('Admin batch Sheets sync error:', err);
        res.status(500).json({ error: 'Batch Google Sheets sync failed.' });
      }
    },
  );

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled API error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Internal server error.',
      });
    }
  });

  return app;
}

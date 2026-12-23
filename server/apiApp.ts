import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import * as dotenv from 'dotenv';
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
  findApprovedDeliveryArea,
  parseWeightGrams,
} from '../src/lib/pricing.ts';
import type {
  CheckoutFormInput,
  DeliveryArea,
  DeliverySettings,
  N8nStatus,
  Product,
} from '../src/types/ahar.ts';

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
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<FirebaseAppletConfig>;
        if (parsed.projectId && parsed.firestoreDatabaseId) {
          return {
            projectId: parsed.projectId,
            appId: parsed.appId || '',
            apiKey: parsed.apiKey || '',
            firestoreDatabaseId: parsed.firestoreDatabaseId,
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
    firestoreDatabaseId:
      process.env.FIREBASE_DATABASE_ID?.trim() ||
      'ai-studio-390b5798-2fdb-4f67-8017-c88b4866c3b1',
  };
}

const firebaseConfig = loadFirebaseAppletConfig();

const PRIVATE_ADMIN_EMAIL = 'triveg3@gmail.com';
const SESSION_SECRET =
  process.env.AHAAR_SESSION_SECRET?.trim() ||
  crypto
    .createHmac('sha256', firebaseConfig.appId || firebaseConfig.projectId)
    .update(process.env.RAZORPAY_KEY_SECRET?.trim() || firebaseConfig.apiKey || firebaseConfig.projectId)
    .digest('hex');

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
    const rows = (await res.json()) as {
      document?: { name: string; fields?: Record<string, FirestoreValue> };
    }[];
    if (!Array.isArray(rows)) return [];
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
    const docItem = (await res.json()) as {
      name: string;
      fields?: Record<string, FirestoreValue>;
    };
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

class OrderAlreadyExistsError extends Error {
  constructor() {
    super('Order already committed.');
    this.name = 'OrderAlreadyExistsError';
  }
}

async function commitOrderToFirestore(
  bearerToken: string,
  orderId: string,
  orderFields: Record<string, unknown>,
  items: PendingCheckoutSession['items'],
): Promise<void> {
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
          fields: toFields(orderFields),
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
    const errText = await orderRes.text();
    throw new Error(`Order save failed (${orderRes.status}): ${errText}`);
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
      console.error('Order items subcollection write warning:', errText);
    }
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

async function dispatchAdminOtpEmail(
  otp: string,
): Promise<{ delivered: boolean; method: 'resend' | 'n8n' | 'preview' }> {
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
        to: [PRIVATE_ADMIN_EMAIL],
        subject: 'AHAAR Admin Verification Code',
        text: `Your AHAAR Admin verification code is ${otp}. This code expires in 5 minutes.`,
        html: `<p>Your <strong>AHAAR Admin</strong> verification code is:</p><h2 style="letter-spacing:4px;font-family:monospace;">${otp}</h2><p>This code expires in 5 minutes.</p>`,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      console.error('Resend OTP delivery failed:', errText);
      return { delivered: false, method: 'resend' };
    }
    return { delivered: true, method: 'resend' };
  }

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
    return { delivered: false, method: 'n8n' };
  }

  return { delivered: false, method: 'preview' };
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
    res.json({ razorpayConfigured, n8nConfigured });
  });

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
    const emailDeliveryConfigured = Boolean(
      process.env.RESEND_API_KEY?.trim() || process.env.N8N_OTP_WEBHOOK_URL?.trim(),
    );
    res.json({ isAdmin: true, otpVerified, emailDeliveryConfigured });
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

        const dispatch = await dispatchAdminOtpEmail(otp);
        if (dispatch.method === 'preview') {
          res.json({
            sent: true,
            deliveryMethod: 'preview',
            challengeToken,
            previewOtp: otp,
            message:
              'Preview verification mode is active because no email provider (RESEND_API_KEY or N8N_OTP_WEBHOOK_URL) is connected yet. Use the code below to unlock the Admin Panel, or add either key in your environment secrets to send real emails.',
          });
          return;
        }

        if (!dispatch.delivered) {
          res.status(502).json({
            error:
              'Unable to send verification email. Verify your RESEND_API_KEY (and sender domain) or N8N_OTP_WEBHOOK_URL in environment secrets.',
          });
          return;
        }

        res.json({
          sent: true,
          deliveryMethod: dispatch.method,
          challengeToken,
          message: 'A 6-digit verification code has been sent to your registered email.',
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
        const customerName = String(customerInput.customerName || '').trim();
        const mobileNumber = String(customerInput.mobileNumber || '').trim();
        const deliveryAreaRaw = String(customerInput.deliveryArea || '').trim();
        const fullAddress = String(customerInput.fullAddress || '').trim();
        const flatNumber = String(customerInput.flatNumber || '').trim();
        const landmark = String(customerInput.landmark || '').trim();
        const deliveryInstructions = String(
          customerInput.deliveryInstructions || '',
        ).trim();

        if (customerName.length < 2 || customerName.length > 120) {
          res.status(400).json({ error: 'Please enter a valid customer name.' });
          return;
        }
        const digitsOnly = mobileNumber.replace(/\D/g, '');
        if (digitsOnly.length < 10 || digitsOnly.length > 13) {
          res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
          return;
        }
        if (fullAddress.length < 5 || flatNumber.length < 1 || landmark.length < 1) {
          res.status(400).json({
            error: 'Please complete your flat/house number, full address, and landmark.',
          });
          return;
        }

        const { products, areas, settings } = await loadAuthoritativeStoreData();

        const approvedArea = findApprovedDeliveryArea(deliveryAreaRaw, areas);
        if (!approvedArea) {
          const activeNames = areas
            .filter((a) => a.isActive)
            .map((a) => a.name)
            .join(', ');
          res.status(400).json({
            error: `Sorry, we do not currently deliver to "${deliveryAreaRaw || 'this location'}". Approved AHAAR delivery areas are: ${activeNames}.`,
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
          deliveryTiming: settings.deliveryTimingLabel || 'Tomorrow Evening',
          customer: {
            customerName,
            mobileNumber,
            deliveryArea: approvedArea.name,
            fullAddress,
            flatNumber,
            landmark,
            deliveryInstructions,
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
          n8nStatus,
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
          items: session.items,
        };

        processedPayments.set(checkoutSessionId, receipt);
        pendingSessions.delete(checkoutSessionId);

        res.json({ verified: true, order: receipt });
      } catch (err) {
        console.error('Payment verification error:', err);
        res.status(500).json({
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
        if (fullAddress.length < 5 || flatNumber.length < 1 || landmark.length < 1) {
          res.status(400).json({
            error: 'Please complete your flat/house number, full address, and landmark.',
          });
          return;
        }
        const mobileNumber = sanitizedMobile;

        const { products, areas, settings } = await loadAuthoritativeStoreData();

        const approvedArea = findApprovedDeliveryArea(deliveryAreaRaw, areas);
        if (!approvedArea) {
          const activeNames = areas
            .filter((a) => a.isActive)
            .map((a) => a.name)
            .join(', ');
          res.status(400).json({
            error: `Sorry, we do not currently deliver to "${deliveryAreaRaw || 'this location'}". Approved AHAAR delivery areas are: ${activeNames}.`,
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
            !(product.allowCustomQuantity && quantityLabel.toLowerCase() === 'custom') &&
            !product.allowCustomQuantity
          ) {
            res.status(400).json({
              error: `Selected pack size "${quantityLabel}" is not enabled for ${product.name}.`,
            });
            return;
          }

          const weightGrams = parseWeightGrams(quantityLabel, line.customGrams);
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
        const deliveryTiming = `${settings.deliveryTimingLabel || 'Tomorrow Evening'} (${settings.deliveryWindow || '5:30 PM – 10:00 PM'})`.slice(0, 60);
        const itemsSummary = verifiedItems
          .map((i) => `${i.productName} (${i.quantityLabel} x${i.units})`)
          .join(', ')
          .slice(0, 490);

        const n8nStatus = await triggerN8nWhatsAppWebhook({
          event: 'order.placed',
          orderId,
          orderNumber,
          customerName,
          mobileNumber,
          deliveryArea: approvedArea.name,
          fullAddress,
          flatNumber,
          landmark,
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
          n8nStatus,
        };

        await commitOrderToFirestore(
          req.idToken!,
          orderId,
          orderDocFields,
          verifiedItems,
        );

        const responseOrder = {
          id: orderId,
          orderId,
          orderNumber,
          razorpayOrderId: 'deferred',
          razorpayPaymentId: 'pending',
          paymentStatus: 'pending',
          paymentProvider: 'pay_on_delivery',
          orderStatus: 'confirmed',
          finalTotal,
          subtotal,
          deliveryCharge,
          totalWeightKg,
          deliveryTiming,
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
        res.status(500).json({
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

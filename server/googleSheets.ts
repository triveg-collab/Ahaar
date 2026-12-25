import crypto from 'node:crypto';
import type { SheetsSyncStatus } from '../src/types/ahar.ts';

export const SHEETS_HEADER_COLUMNS = [
  'Order Number',
  'Customer Name',
  'Customer Mobile Number',
  'Delivery Address',
  'Area',
  'Latitude',
  'Longitude',
  'Google Maps Link',
] as const;

export type GoogleSheetsMode = 'service_account' | 'webhook' | 'none';

export interface SheetsOrderRowInput {
  orderNumber: string;
  customerName: string;
  mobileNumber: string;
  deliveryAddress: string;
  area: string;
  latitude: number | null;
  longitude: number | null;
  googleMapsUrl: string;
}

export interface SheetsSyncResult {
  status: SheetsSyncStatus;
  syncedAt: string;
  error: string;
  rowNumber: number | null;
  duplicatePrevented: boolean;
  mode: GoogleSheetsMode;
}

interface CachedAccessToken {
  accessToken: string;
  expiresAtMs: number;
  clientEmail: string;
}

let cachedServiceToken: CachedAccessToken | null = null;
const inFlightByOrderNumber = new Map<string, Promise<SheetsSyncResult>>();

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

function getServiceAccountConfig(): {
  spreadsheetId: string;
  tabName: string;
  clientEmail: string;
  privateKey: string;
} | null {
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim() || '';
  const clientEmail = process.env.GOOGLE_SHEETS_CLIENT_EMAIL?.trim() || '';
  const rawKey = process.env.GOOGLE_SHEETS_PRIVATE_KEY || '';
  const privateKey = rawKey.replace(/\\n/g, '\n').trim();
  const tabName = (process.env.GOOGLE_SHEETS_TAB_NAME?.trim() || 'Orders')
    .replace(/['[\]\\/?*:]/g, '')
    .slice(0, 64) || 'Orders';

  if (!spreadsheetId || !clientEmail || !privateKey) {
    return null;
  }
  return { spreadsheetId, tabName, clientEmail, privateKey };
}

function getWebhookConfig(): { url: string; secret: string } | null {
  const url = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() || '';
  if (!url) return null;
  const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET?.trim() || '';
  return { url, secret };
}

export function getGoogleSheetsStatus(): {
  configured: boolean;
  mode: GoogleSheetsMode;
} {
  if (getServiceAccountConfig()) {
    return { configured: true, mode: 'service_account' };
  }
  if (getWebhookConfig()) {
    return { configured: true, mode: 'webhook' };
  }
  return { configured: false, mode: 'none' };
}

/**
 * Prevents spreadsheet formula injection (CSV/Sheets injection) if a cell
 * starts with =, +, -, @, tab, or carriage return.
 */
function sanitizeSheetText(value: unknown, maxLength = 500): string {
  const str = String(value ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
  if (!str) return '';
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function isValidCoordPair(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function isSafeMapsUrl(url: string): boolean {
  return (
    url.length <= 300 &&
    /^https:\/\/(www|maps)\.google\.com\//.test(url)
  );
}

export function buildSheetsRowFromOrder(
  order: Record<string, unknown>,
): SheetsOrderRowInput {
  const snapshot =
    order.deliveryAddressSnapshot && typeof order.deliveryAddressSnapshot === 'object'
      ? (order.deliveryAddressSnapshot as Record<string, unknown>)
      : null;
  const deliveryLocation =
    order.deliveryLocation && typeof order.deliveryLocation === 'object'
      ? (order.deliveryLocation as Record<string, unknown>)
      : null;

  const orderNumber = String(order.orderNumber || '').trim();
  const customerName = String(
    order.customerName || snapshot?.receiverName || '',
  ).trim();
  const primaryMobile = String(
    order.mobileNumber || snapshot?.receiverMobile || '',
  ).trim();
  const altMobile = String(snapshot?.alternateMobile || '').trim();
  const mobileNumber = altMobile ? `${primaryMobile} / Alt: ${altMobile}` : primaryMobile;
  const area = String(snapshot?.area || order.deliveryArea || '').trim();

  const formattedFromSnapshot = String(snapshot?.fullFormattedAddress || '').trim();
  const fallbackAddressParts = [
    String(order.flatNumber || '').trim(),
    String(order.fullAddress || '').trim(),
    order.landmark ? `Near ${String(order.landmark).trim()}` : '',
    area,
  ].filter(Boolean);
  const deliveryAddress =
    formattedFromSnapshot || fallbackAddressParts.join(', ');

  const rawLat = snapshot?.latitude ?? deliveryLocation?.latitude ?? null;
  const rawLng = snapshot?.longitude ?? deliveryLocation?.longitude ?? null;
  const hasCoords = isValidCoordPair(rawLat, rawLng);
  const latitude = hasCoords ? Number((rawLat as number).toFixed(6)) : null;
  const longitude = hasCoords ? Number((rawLng as number).toFixed(6)) : null;

  const rawMapsUrl = String(
    snapshot?.googleMapsUrl || order.googleMapsUrl || '',
  ).trim();
  const googleMapsUrl =
    isSafeMapsUrl(rawMapsUrl)
      ? rawMapsUrl
      : hasCoords
        ? `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
        : '';

  return {
    orderNumber,
    customerName,
    mobileNumber,
    deliveryAddress,
    area,
    latitude,
    longitude,
    googleMapsUrl,
  };
}

function toSheetCells(row: SheetsOrderRowInput): (string | number)[] {
  return [
    sanitizeSheetText(row.orderNumber, 40),
    sanitizeSheetText(row.customerName, 120),
    sanitizeSheetText(row.mobileNumber, 20),
    sanitizeSheetText(row.deliveryAddress, 600),
    sanitizeSheetText(row.area, 100),
    row.latitude !== null ? row.latitude : '',
    row.longitude !== null ? row.longitude : '',
    row.googleMapsUrl && isSafeMapsUrl(row.googleMapsUrl)
      ? row.googleMapsUrl
      : '',
  ];
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

async function getGoogleAccessToken(
  clientEmail: string,
  privateKey: string,
  scopes: string[],
): Promise<string> {
  if (
    cachedServiceToken &&
    cachedServiceToken.clientEmail === clientEmail &&
    Date.now() < cachedServiceToken.expiresAtMs - 60_000
  ) {
    return cachedServiceToken.accessToken;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: scopes.join(' '),
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );
  const signingInput = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKey).toString('base64url');
  const assertion = `${signingInput}.${signature}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Google OAuth token exchange failed (${res.status}).`);
    }
    const data = (await res.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!data.access_token) {
      throw new Error('Google OAuth token response missing access_token.');
    }
    cachedServiceToken = {
      accessToken: data.access_token,
      expiresAtMs: Date.now() + Number(data.expires_in || 3600) * 1000,
      clientEmail,
    };
    return data.access_token;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 10_000,
): Promise<{ ok: boolean; status: number; json: Record<string, unknown> | null; text: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object') {
        json = parsed as Record<string, unknown>;
      }
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, json, text };
  } finally {
    clearTimeout(timeout);
  }
}

function encodeRange(tabName: string, cellRange: string): string {
  const escapedTab = tabName.replace(/'/g, "''");
  return encodeURIComponent(`'${escapedTab}'!${cellRange}`);
}

function parseAppendedRowNumber(updatedRange: string | undefined): number | null {
  if (!updatedRange) return null;
  const match = updatedRange.match(/![A-Z]+(\d+)/i);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isInteger(num) && num >= 1 && num <= 1_000_000 ? num : null;
}

async function syncViaServiceAccount(
  row: SheetsOrderRowInput,
): Promise<SheetsSyncResult> {
  const cfg = getServiceAccountConfig()!;
  const accessToken = await getGoogleAccessToken(cfg.clientEmail, cfg.privateKey, [
    'https://www.googleapis.com/auth/spreadsheets',
  ]);
  const baseUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cfg.spreadsheetId)}`;
  const authHeaders = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  // 1. Ensure header row exists with exact required columns
  const headerRange = encodeRange(cfg.tabName, 'A1:H1');
  const headerGet = await fetchJsonWithTimeout(`${baseUrl}/values/${headerRange}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!headerGet.ok) {
    throw new Error(
      `Unable to read Google Sheet tab "${cfg.tabName}" (${headerGet.status}). Verify spreadsheet sharing and tab name.`,
    );
  }
  const existingHeaderRows = Array.isArray(headerGet.json?.values)
    ? (headerGet.json.values as unknown[][])
    : [];
  const firstRow = existingHeaderRows[0] || [];
  if (firstRow.length === 0 || String(firstRow[0] || '').trim() === '') {
    const headerPut = await fetchJsonWithTimeout(
      `${baseUrl}/values/${headerRange}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          range: `'${cfg.tabName}'!A1:H1`,
          majorDimension: 'ROWS',
          values: [[...SHEETS_HEADER_COLUMNS]],
        }),
      },
    );
    if (!headerPut.ok) {
      throw new Error(`Unable to initialize Google Sheet headers (${headerPut.status}).`);
    }
  }

  // 2. Deduplicate strictly by unique Order Number in Column A
  const colARange = encodeRange(cfg.tabName, 'A:A');
  const colAGet = await fetchJsonWithTimeout(`${baseUrl}/values/${colARange}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!colAGet.ok) {
    throw new Error(`Unable to check duplicate orders in Google Sheet (${colAGet.status}).`);
  }
  const targetOrderNo = row.orderNumber.trim().toUpperCase();
  const colARows = Array.isArray(colAGet.json?.values)
    ? (colAGet.json.values as unknown[][])
    : [];
  for (let i = 0; i < colARows.length; i++) {
    const cellVal = String(colARows[i]?.[0] ?? '')
      .replace(/^'/, '')
      .trim()
      .toUpperCase();
    if (cellVal && cellVal === targetOrderNo) {
      return {
        status: 'SYNCED',
        syncedAt: new Date().toISOString(),
        error: '',
        rowNumber: i + 1,
        duplicatePrevented: true,
        mode: 'service_account',
      };
    }
  }

  // 3. Append exactly one row using RAW valueInputOption (blocks formula injection)
  const appendRange = encodeRange(cfg.tabName, 'A:H');
  const appendRes = await fetchJsonWithTimeout(
    `${baseUrl}/values/${appendRange}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: [toSheetCells(row)],
      }),
    },
  );
  if (!appendRes.ok) {
    throw new Error(`Failed to append order row to Google Sheet (${appendRes.status}).`);
  }
  const updates =
    appendRes.json?.updates && typeof appendRes.json.updates === 'object'
      ? (appendRes.json.updates as Record<string, unknown>)
      : null;
  const rowNumber = parseAppendedRowNumber(
    typeof updates?.updatedRange === 'string' ? updates.updatedRange : undefined,
  );

  return {
    status: 'SYNCED',
    syncedAt: new Date().toISOString(),
    error: '',
    rowNumber,
    duplicatePrevented: false,
    mode: 'service_account',
  };
}

async function syncViaWebhook(
  row: SheetsOrderRowInput,
): Promise<SheetsSyncResult> {
  const cfg = getWebhookConfig()!;
  let parsed: URL;
  try {
    parsed = new URL(cfg.url);
  } catch {
    throw new Error('GOOGLE_SHEETS_WEBHOOK_URL is not a valid URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('GOOGLE_SHEETS_WEBHOOK_URL must use HTTPS.');
  }
  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    throw new Error('GOOGLE_SHEETS_WEBHOOK_URL cannot target private or local hosts.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (cfg.secret) {
    headers['X-AHAAR-Sheets-Secret'] = cfg.secret;
  }

  const cells = toSheetCells(row);
  const res = await fetchJsonWithTimeout(parsed.toString(), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      idempotencyKey: row.orderNumber,
      columns: [...SHEETS_HEADER_COLUMNS],
      row: cells,
      record: {
        'Order Number': cells[0],
        'Customer Name': cells[1],
        'Customer Mobile Number': cells[2],
        'Delivery Address': cells[3],
        Area: cells[4],
        Latitude: cells[5],
        Longitude: cells[6],
        'Google Maps Link': cells[7],
      },
      syncedAt: new Date().toISOString(),
    }),
  });

  if (!res.ok) {
    throw new Error(`Google Sheets webhook returned HTTP ${res.status}.`);
  }

  const rawRowNum = res.json?.rowNumber;
  const rowNumber =
    typeof rawRowNum === 'number' &&
    Number.isInteger(rawRowNum) &&
    rawRowNum >= 1 &&
    rawRowNum <= 1_000_000
      ? rawRowNum
      : null;

  return {
    status: 'SYNCED',
    syncedAt: new Date().toISOString(),
    error: '',
    rowNumber,
    duplicatePrevented: Boolean(res.json?.duplicatePrevented),
    mode: 'webhook',
  };
}

export async function syncOrderToGoogleSheets(
  row: SheetsOrderRowInput,
): Promise<SheetsSyncResult> {
  const orderKey = row.orderNumber.trim().toUpperCase();
  if (!orderKey) {
    return {
      status: 'FAILED',
      syncedAt: '',
      error: 'Missing unique Order Number for Google Sheets sync.',
      rowNumber: null,
      duplicatePrevented: false,
      mode: getGoogleSheetsStatus().mode,
    };
  }

  // Prevent concurrent duplicate appends for the same Order Number
  const existingPromise = inFlightByOrderNumber.get(orderKey);
  if (existingPromise) {
    return existingPromise;
  }

  const { configured, mode } = getGoogleSheetsStatus();
  if (!configured) {
    return {
      status: 'PENDING',
      syncedAt: '',
      error:
        'Google Sheets backend credentials are not configured yet. Add GOOGLE_SHEETS_* secrets to enable automatic sync.',
      rowNumber: null,
      duplicatePrevented: false,
      mode: 'none',
    };
  }

  const work = (async (): Promise<SheetsSyncResult> => {
    try {
      return mode === 'service_account'
        ? await syncViaServiceAccount(row)
        : await syncViaWebhook(row);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Google Sheets synchronization failed.';
      console.error('Google Sheets sync error:', msg);
      return {
        status: 'FAILED',
        syncedAt: '',
        error: msg.slice(0, 235),
        rowNumber: null,
        duplicatePrevented: false,
        mode,
      };
    } finally {
      inFlightByOrderNumber.delete(orderKey);
    }
  })();

  inFlightByOrderNumber.set(orderKey, work);
  return work;
}

/**
 * Best-effort server-side Firestore patch using the Google Service Account token
 * (only when the configured service account also has Firestore IAM permissions).
 * Never throws; returns false if unavailable so order placement is never disrupted.
 */
export async function tryPatchOrderSheetsStatusWithServiceAccount(
  firestoreBaseUrl: string,
  orderId: string,
  fields: {
    sheetsSyncStatus: SheetsSyncStatus;
    sheetsSyncedAt: string;
    sheetsSyncError: string;
    sheetsSyncAttempts: number;
    sheetsRowNumber: number | null;
  },
): Promise<boolean> {
  const cfg = getServiceAccountConfig();
  if (!cfg) return false;
  try {
    const token = await getGoogleAccessToken(cfg.clientEmail, cfg.privateKey, [
      'https://www.googleapis.com/auth/datastore',
    ]);
    const updateMask = [
      'sheetsSyncStatus',
      'sheetsSyncedAt',
      'sheetsSyncError',
      'sheetsSyncAttempts',
      'sheetsRowNumber',
    ]
      .map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`)
      .join('&');
    const url = `${firestoreBaseUrl}/orders/${encodeURIComponent(orderId)}?${updateMask}`;
    const res = await fetchJsonWithTimeout(
      url,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            sheetsSyncStatus: { stringValue: fields.sheetsSyncStatus },
            sheetsSyncedAt: { stringValue: fields.sheetsSyncedAt.slice(0, 40) },
            sheetsSyncError: { stringValue: fields.sheetsSyncError.slice(0, 240) },
            sheetsSyncAttempts: { integerValue: String(Math.min(1000, Math.max(0, Math.round(fields.sheetsSyncAttempts)))) },
            sheetsRowNumber:
              fields.sheetsRowNumber !== null
                ? { integerValue: String(fields.sheetsRowNumber) }
                : { nullValue: null },
          },
        }),
      },
      6000,
    );
    return res.ok;
  } catch {
    return false;
  }
}

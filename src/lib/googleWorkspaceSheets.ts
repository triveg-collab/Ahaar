import type { GoogleSheetsConfig, Order, SheetsSyncStatus } from '../types/ahar.ts';
import { clearWorkspaceAccessToken } from './firebase.ts';
import { buildGoogleMapsUrl, getOrderSnapshot, isSafeGoogleMapsUrl, isValidCoordinates } from './location.ts';

export const AHAAR_SHEETS_HEADERS = [
  'Order Number',
  'Customer Name',
  'Customer Mobile Number',
  'Delivery Address',
  'Area',
  'Latitude',
  'Longitude',
  'Google Maps Link',
] as const;

export class WorkspaceAuthExpiredError extends Error {
  constructor(message = 'Your Google Sheets connection expired. Please click Reconnect Google Sheets and try again.') {
    super(message);
    this.name = 'WorkspaceAuthExpiredError';
  }
}

export interface ClientSheetsSyncResult {
  status: SheetsSyncStatus;
  syncedAt: string;
  error: string;
  rowNumber: number | null;
  duplicatePrevented: boolean;
}

/**
 * Prevents spreadsheet formula injection if a cell starts with =, +, -, @, tab, or CR.
 */
function sanitizeCell(value: unknown, maxLength = 500): string {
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

export function buildClientSheetsRowFromOrder(order: Order): (string | number)[] {
  const snap = getOrderSnapshot(order);
  const hasCoords = isValidCoordinates(snap.latitude, snap.longitude);
  const lat = hasCoords ? Number((snap.latitude as number).toFixed(6)) : '';
  const lng = hasCoords ? Number((snap.longitude as number).toFixed(6)) : '';
  const mapsUrl =
    snap.googleMapsUrl && isSafeGoogleMapsUrl(snap.googleMapsUrl)
      ? snap.googleMapsUrl
      : hasCoords
        ? buildGoogleMapsUrl(snap.latitude, snap.longitude)
        : '';

  return [
    sanitizeCell(order.orderNumber, 40),
    sanitizeCell(order.customerName || snap.receiverName, 120),
    sanitizeCell(
      `${order.mobileNumber || snap.receiverMobile || ''}${
        snap.alternateMobile ? ` / Alt: ${snap.alternateMobile}` : ''
      }`,
      45,
    ),
    sanitizeCell(snap.fullFormattedAddress, 600),
    sanitizeCell(snap.area || order.deliveryArea, 100),
    lat,
    lng,
    mapsUrl && isSafeGoogleMapsUrl(mapsUrl) ? mapsUrl : '',
  ];
}

function encodeSheetRange(tabName: string, cellRange: string): string {
  const escaped = tabName.replace(/'/g, "''");
  return encodeURIComponent(`'${escaped}'!${cellRange}`);
}

function parseRowNumber(updatedRange: string | undefined): number | null {
  if (!updatedRange) return null;
  const match = updatedRange.match(/![A-Z]+(\d+)/i);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isInteger(n) && n >= 1 && n <= 1_000_000 ? n : null;
}

async function sheetsFetch(url: string, accessToken: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new WorkspaceAuthExpiredError();
  }
  return res;
}

/**
 * Creates a brand-new formatted "AHAAR Orders – Delivery Records" Google Sheet
 * in the connected admin's Google Drive with the exact 8 required delivery columns.
 */
export async function createAhaarOrdersSpreadsheet(
  accessToken: string,
  connectedByEmail: string,
): Promise<Omit<GoogleSheetsConfig, 'updatedAt'>> {
  const title = 'AHAAR Orders – Delivery Records';
  const tabName = 'Orders';

  const createRes = await sheetsFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title },
        sheets: [
          {
            properties: {
              title: tabName,
              index: 0,
              gridProperties: {
                rowCount: 1000,
                columnCount: 8,
                frozenRowCount: 1,
              },
            },
          },
        ],
      }),
    },
  );

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '');
    throw new Error(
      `Google Sheets creation failed (${createRes.status}). ${errText.slice(0, 180)}`.trim(),
    );
  }

  const created = (await createRes.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    sheets?: { properties?: { sheetId?: number; title?: string } }[];
  };

  const spreadsheetId = created.spreadsheetId || '';
  if (!spreadsheetId) {
    throw new Error('Google Sheets API did not return a spreadsheet ID.');
  }
  const actualTabName = created.sheets?.[0]?.properties?.title || tabName;
  const sheetId = created.sheets?.[0]?.properties?.sheetId ?? 0;
  const spreadsheetUrl =
    created.spreadsheetUrl ||
    `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`;

  // Write the exact 8 column headers using RAW valueInputOption
  const headerRange = encodeSheetRange(actualTabName, 'A1:H1');
  const headerRes = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${headerRange}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: `'${actualTabName}'!A1:H1`,
        majorDimension: 'ROWS',
        values: [[...AHAAR_SHEETS_HEADERS]],
      }),
    },
  );
  if (!headerRes.ok) {
    throw new Error(`Created sheet, but failed to write header row (${headerRes.status}).`);
  }

  // Apply clean header styling and readable column widths (best-effort)
  const colWidths = [150, 170, 165, 340, 160, 115, 115, 280];
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            repeatCell: {
              range: {
                sheetId,
                startRowIndex: 0,
                endRowIndex: 1,
                startColumnIndex: 0,
                endColumnIndex: 8,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.047, green: 0.514, blue: 0.122 },
                  textFormat: {
                    foregroundColor: { red: 1, green: 1, blue: 1 },
                    bold: true,
                    fontSize: 10,
                  },
                  horizontalAlignment: 'LEFT',
                  verticalAlignment: 'MIDDLE',
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
            },
          },
          ...colWidths.map((pixelSize, idx) => ({
            updateDimensionProperties: {
              range: {
                sheetId,
                dimension: 'COLUMNS',
                startIndex: idx,
                endIndex: idx + 1,
              },
              properties: { pixelSize },
              fields: 'pixelSize',
            },
          })),
        ],
      }),
    },
  ).catch(() => {});

  return {
    spreadsheetId,
    spreadsheetUrl,
    tabName: actualTabName,
    title,
    connectedByEmail: connectedByEmail.slice(0, 160),
  };
}

async function resolveTabName(
  accessToken: string,
  spreadsheetId: string,
  preferredTab: string,
): Promise<string> {
  const res = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties.title`,
    accessToken,
  );
  if (!res.ok) {
    throw new Error(`Unable to access linked Google Sheet (${res.status}). Check that you signed in with the owner Google account.`);
  }
  const meta = (await res.json()) as {
    sheets?: { properties?: { title?: string } }[];
  };
  const titles = (meta.sheets || [])
    .map((s) => s.properties?.title || '')
    .filter(Boolean);
  if (titles.length === 0) {
    throw new Error('The linked Google Sheet has no tabs.');
  }
  return titles.includes(preferredTab) ? preferredTab : titles[0];
}

/**
 * Deduplicates strictly by Order Number in Column A, ensures the 8 headers exist,
 * and appends exactly one row using RAW mode (blocking formula injection).
 */
export async function syncOrderRowWithAccessToken(
  accessToken: string,
  config: GoogleSheetsConfig,
  order: Order,
): Promise<ClientSheetsSyncResult> {
  const tabName = await resolveTabName(accessToken, config.spreadsheetId, config.tabName);
  const baseUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(config.spreadsheetId)}`;

  // 1. Ensure header row exists
  const headerRange = encodeSheetRange(tabName, 'A1:H1');
  const headerGet = await sheetsFetch(`${baseUrl}/values/${headerRange}`, accessToken);
  if (headerGet.ok) {
    const headerJson = (await headerGet.json()) as { values?: unknown[][] };
    const firstRow = headerJson.values?.[0] || [];
    if (firstRow.length === 0 || String(firstRow[0] || '').trim() === '') {
      await sheetsFetch(`${baseUrl}/values/${headerRange}?valueInputOption=RAW`, accessToken, {
        method: 'PUT',
        body: JSON.stringify({
          range: `'${tabName}'!A1:H1`,
          majorDimension: 'ROWS',
          values: [[...AHAAR_SHEETS_HEADERS]],
        }),
      });
    }
  }

  // 2. Deduplicate strictly by unique Order Number in Column A
  const colARange = encodeSheetRange(tabName, 'A:A');
  const colAGet = await sheetsFetch(`${baseUrl}/values/${colARange}`, accessToken);
  if (!colAGet.ok) {
    throw new Error(`Unable to verify existing orders in sheet (${colAGet.status}).`);
  }
  const colAJson = (await colAGet.json()) as { values?: unknown[][] };
  const targetOrderNo = order.orderNumber.trim().toUpperCase();
  const rows = colAJson.values || [];
  for (let i = 0; i < rows.length; i++) {
    const val = String(rows[i]?.[0] ?? '')
      .replace(/^'/, '')
      .trim()
      .toUpperCase();
    if (val && val === targetOrderNo) {
      return {
        status: 'SYNCED',
        syncedAt: new Date().toISOString(),
        error: '',
        rowNumber: i + 1,
        duplicatePrevented: true,
      };
    }
  }

  // 3. Append exactly one row using RAW valueInputOption
  const appendRange = encodeSheetRange(tabName, 'A:H');
  const appendRes = await sheetsFetch(
    `${baseUrl}/values/${appendRange}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: [buildClientSheetsRowFromOrder(order)],
      }),
    },
  );
  if (!appendRes.ok) {
    throw new Error(`Failed to append order row (${appendRes.status}).`);
  }
  const appended = (await appendRes.json()) as {
    updates?: { updatedRange?: string };
  };
  return {
    status: 'SYNCED',
    syncedAt: new Date().toISOString(),
    error: '',
    rowNumber: parseRowNumber(appended.updates?.updatedRange),
    duplicatePrevented: false,
  };
}

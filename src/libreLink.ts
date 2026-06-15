import * as Crypto from 'expo-crypto';

export type LibreTrend = 'Flat' | 'Rising' | 'Falling' | 'Unknown';

export type LibreGlucoseReading = {
  valueMgDl: number;
  timestamp: string;
  trend: LibreTrend;
  isHigh: boolean;
  isLow: boolean;
  source: 'current' | 'graph' | 'logbook';
};

export type LibreConnectionSummary = {
  patientId: string;
  displayName: string;
  country: string;
  targetLow?: number;
  targetHigh?: number;
};

export type LibreLoginSession = {
  apiBaseUrl: string;
  accessToken: string;
  accountIdHash?: string;
  userSummary: string;
};

export type LibreLoginResult = {
  session: LibreLoginSession;
  connections: LibreConnectionSummary[];
  currentReading: LibreGlucoseReading | null;
  graphReadings: LibreGlucoseReading[];
};

export type LibreLinkUpClientOptions = {
  apiBaseUrl?: string;
  libreLinkUpVersion?: string;
  fetchImpl?: typeof fetch;
};

const defaultApiBaseUrl = 'https://api-us.libreview.io';
const countryConfigEndpoint = 'llu/config/country?country=DE';

const sensitiveKeyPattern = /token|password|secret|auth|ticket|trustedDeviceToken/i;

// Open-source safety rule: all diagnostic output must pass through redaction before it is
// shown, persisted, or attached to an issue. This is intentionally conservative.
export function redactSensitiveLibreData<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveLibreData(item)) as T;
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [
        key,
        sensitiveKeyPattern.test(key) ? '[REDACTED]' : redactSensitiveLibreData(child),
      ])
    ) as T;
  }

  return value;
}

export function summarizeConnection(raw: Record<string, unknown>): LibreConnectionSummary {
  const firstName = asString(raw.firstName);
  const lastName = asString(raw.lastName);
  const displayName = [firstName, lastName].filter(Boolean).join(' ').trim() || 'Libre user';

  return {
    patientId: asString(raw.patientId),
    displayName,
    country: asString(raw.country),
    targetLow: asOptionalNumber(raw.targetLow),
    targetHigh: asOptionalNumber(raw.targetHigh),
  };
}

export function parseGlucoseReading(raw: Record<string, unknown>, source: LibreGlucoseReading['source']): LibreGlucoseReading | null {
  const valueMgDl = asOptionalNumber(raw.ValueInMgPerDl);
  const timestamp = normalizeLibreTimestamp(asString(raw.Timestamp));

  if (valueMgDl === undefined || !timestamp) {
    return null;
  }

  return {
    valueMgDl,
    timestamp,
    trend: parseTrend(asOptionalNumber(raw.TrendArrow)),
    isHigh: asBoolean(raw.isHigh),
    isLow: asBoolean(raw.isLow),
    source,
  };
}

export async function loginToLibreLinkUp(email: string, password: string, options: LibreLinkUpClientOptions = {}): Promise<LibreLoginResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  let apiBaseUrl = (options.apiBaseUrl ?? defaultApiBaseUrl).replace(/\/$/, '');
  const lluVersion = options.libreLinkUpVersion ?? '4.16.0';

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const loginResponse = await sendLibreRequest(fetchImpl, apiBaseUrl, 'llu/auth/login', {
      method: 'POST',
      body: { email, password },
      lluVersion,
    });

    if (asOptionalNumber(loginResponse.status) === 2) {
      throw new Error('LibreLinkUp rejected the credentials. Verify they work in the LibreLinkUp app.');
    }

    const data = loginResponse.data as Record<string, unknown> | undefined;
    if (!data) {
      throw new Error('LibreLinkUp login response did not include a data object.');
    }

    if (data.redirect === true) {
      const region = asString(data.region);
      if (!region) {
        throw new Error('LibreLinkUp requested a regional redirect but did not include a region.');
      }

      apiBaseUrl = await findRegionalApiBaseUrl(fetchImpl, apiBaseUrl, region, lluVersion);
      continue;
    }

    const authTicket = data.authTicket as Record<string, unknown> | undefined;
    const accessToken = asString(authTicket?.token);
    if (!accessToken) {
      throw new Error('LibreLinkUp login succeeded but did not return an auth token.');
    }

    const user = data.user as Record<string, unknown> | undefined;
    const userId = asString(user?.id);
    const accountIdHash = userId ? await sha256Hex(userId) : undefined;
    const headers = buildLibreHeaders(lluVersion, accessToken, accountIdHash);
    const connectionsResponse = await sendLibreRequest(fetchImpl, apiBaseUrl, 'llu/connections', { method: 'GET', headers, lluVersion });
    const connectionsRaw = Array.isArray(connectionsResponse.data) ? connectionsResponse.data : [];
    const connections = connectionsRaw
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map(summarizeConnection)
      .filter((connection) => !!connection.patientId);

    const firstPatientId = connections[0]?.patientId;
    let currentReading: LibreGlucoseReading | null = null;
    let graphReadings: LibreGlucoseReading[] = [];

    if (firstPatientId) {
      const graphResponse = await sendLibreRequest(
        fetchImpl,
        apiBaseUrl,
        `llu/connections/${encodeURIComponent(firstPatientId)}/graph`,
        { method: 'GET', headers, lluVersion }
      );
      currentReading = extractCurrentReading(graphResponse);
      graphReadings = extractGraphReadings(graphResponse);
    }

    return {
      session: {
        apiBaseUrl,
        accessToken,
        accountIdHash,
        userSummary: summarizeUser(user),
      },
      connections,
      currentReading,
      graphReadings,
    };
  }

  throw new Error('LibreLinkUp kept redirecting between regions. Try again later or verify the account region.');
}

export function extractCurrentReading(graphResponse: Record<string, unknown>): LibreGlucoseReading | null {
  const data = graphResponse.data as Record<string, unknown> | undefined;
  const connection = data?.connection as Record<string, unknown> | undefined;
  const current = (connection?.glucoseItem ?? connection?.glucoseMeasurement) as Record<string, unknown> | undefined;
  return current ? parseGlucoseReading(current, 'current') : null;
}

export function extractGraphReadings(graphResponse: Record<string, unknown>): LibreGlucoseReading[] {
  const data = graphResponse.data as Record<string, unknown> | undefined;
  const graphData = Array.isArray(data?.graphData) ? data.graphData : [];

  return graphData
    .map((item) => (item && typeof item === 'object' ? parseGlucoseReading(item as Record<string, unknown>, 'graph') : null))
    .filter((item): item is LibreGlucoseReading => item !== null);
}

export function parseTrend(trendArrow?: number): LibreTrend {
  switch (trendArrow) {
    case 1:
    case 2:
      return 'Falling';
    case 3:
      return 'Flat';
    case 4:
    case 5:
      return 'Rising';
    default:
      return 'Unknown';
  }
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asOptionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function asBoolean(value: unknown): boolean {
  return typeof value === 'boolean' ? value : false;
}

export function normalizeLibreTimestamp(value: string): string {
  if (!value) {
    return '';
  }

  const direct = new Date(value);
  if (Number.isFinite(direct.getTime())) {
    return direct.toISOString();
  }

  const match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!match) {
    return '';
  }

  const [, monthRaw, dayRaw, yearRaw, hourRaw, minuteRaw, secondRaw = '0', meridiem] = match;
  const month = Number(monthRaw) - 1;
  const day = Number(dayRaw);
  const year = Number(yearRaw);
  let hour = Number(hourRaw);
  const minute = Number(minuteRaw);
  const second = Number(secondRaw);

  if (meridiem.toUpperCase() === 'PM' && hour < 12) {
    hour += 12;
  }
  if (meridiem.toUpperCase() === 'AM' && hour === 12) {
    hour = 0;
  }

  const parsed = new Date(year, month, day, hour, minute, second);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : '';
}

function summarizeUser(user?: Record<string, unknown>): string {
  if (!user) {
    return 'LibreLinkUp user';
  }

  const name = [asString(user.firstName), asString(user.lastName)].filter(Boolean).join(' ').trim();
  const country = asString(user.country);
  return [name || 'LibreLinkUp user', country].filter(Boolean).join(' - ');
}

async function findRegionalApiBaseUrl(fetchImpl: typeof fetch, apiBaseUrl: string, region: string, lluVersion: string): Promise<string> {
  const config = await sendLibreRequest(fetchImpl, apiBaseUrl, countryConfigEndpoint, { method: 'GET', lluVersion });
  const data = config.data as Record<string, unknown> | undefined;
  const regionalMap = data?.regionalMap as Record<string, unknown> | undefined;
  const regionConfig = regionalMap?.[region] as Record<string, unknown> | undefined;
  const lslApi = asString(regionConfig?.lslApi);

  if (!lslApi) {
    throw new Error(`LibreLinkUp did not return an API URL for region ${region}.`);
  }

  return lslApi.replace(/\/$/, '');
}

async function sendLibreRequest(
  fetchImpl: typeof fetch,
  apiBaseUrl: string,
  endpoint: string,
  options: {
    method: 'GET' | 'POST';
    body?: Record<string, unknown>;
    headers?: Record<string, string>;
    lluVersion: string;
  }
): Promise<Record<string, unknown>> {
  const response = await fetchImpl(`${apiBaseUrl}/${endpoint}`, {
    method: options.method,
    headers: {
      ...buildLibreHeaders(options.lluVersion),
      ...options.headers,
      ...(options.body ? { 'content-type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const responseText = await response.text();
  let parsed: unknown;

  try {
    parsed = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error(`LibreLinkUp returned a non-JSON response (${response.status}).`);
  }

  if (!response.ok) {
    const redacted = JSON.stringify(redactSensitiveLibreData(parsed));
    throw new Error(`LibreLinkUp request failed (${response.status}). ${redacted}`);
  }

  return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
}

function buildLibreHeaders(lluVersion: string, accessToken?: string, accountIdHash?: string): Record<string, string> {
  return {
    product: 'llu.android',
    version: lluVersion,
    'cache-control': 'no-cache',
    'User-Agent': 'okhttp/4.12.0',
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...(accountIdHash ? { 'Account-Id': accountIdHash } : {}),
  };
}

async function sha256Hex(value: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value);
}

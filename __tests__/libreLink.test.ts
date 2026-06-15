/// <reference types="jest" />

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: jest.fn(async (_algorithm: string, value: string) => `hashed-${value}`),
}));

import {
  extractCurrentReading,
  extractGraphReadings,
  loginToLibreLinkUp,
  normalizeLibreTimestamp,
  parseGlucoseReading,
  parseTrend,
  redactSensitiveLibreData,
  summarizeConnection,
} from '../src/libreLink';

describe('LibreLinkUp data helpers', () => {
  it('redacts obvious top-level secrets', () => {
    const result = redactSensitiveLibreData({
      token: 'abc',
      password: 'secret',
      trustedDeviceToken: 'device',
      email: 'person@example.com',
    });

    expect(result).toEqual({
      token: '[REDACTED]',
      password: '[REDACTED]',
      trustedDeviceToken: '[REDACTED]',
      email: 'person@example.com',
    });
  });

  it('redacts nested auth tickets and tokens', () => {
    const result = redactSensitiveLibreData({
      data: {
        authTicket: { token: 'abc', expires: 123 },
        user: { firstName: 'Ava' },
      },
    });

    expect(result).toEqual({
      data: {
        authTicket: '[REDACTED]',
        user: { firstName: 'Ava' },
      },
    });
  });

  it('redacts secret values inside arrays', () => {
    const result = redactSensitiveLibreData([{ token: 'a' }, { child: { refreshSecret: 'b' } }]);

    expect(result).toEqual([{ token: '[REDACTED]' }, { child: { refreshSecret: '[REDACTED]' } }]);
  });

  it('does not mutate the original payload while redacting', () => {
    const payload = { token: 'abc', nested: { password: 'def' } };

    redactSensitiveLibreData(payload);

    expect(payload).toEqual({ token: 'abc', nested: { password: 'def' } });
  });

  it('summarizes a connection with patient name and targets', () => {
    expect(
      summarizeConnection({
        patientId: 'patient-1',
        firstName: 'Rina',
        lastName: 'Patel',
        country: 'US',
        targetLow: 70,
        targetHigh: 180,
      })
    ).toEqual({
      patientId: 'patient-1',
      displayName: 'Rina Patel',
      country: 'US',
      targetLow: 70,
      targetHigh: 180,
    });
  });

  it('uses a safe fallback display name when names are absent', () => {
    expect(summarizeConnection({ patientId: 'p1' }).displayName).toBe('Libre user');
  });

  const trendCases: ReadonlyArray<readonly [number | undefined, ReturnType<typeof parseTrend>]> = [
    [1, 'Falling'],
    [2, 'Falling'],
    [3, 'Flat'],
    [4, 'Rising'],
    [5, 'Rising'],
    [0, 'Unknown'],
    [undefined, 'Unknown'],
  ];

  it.each(trendCases)('maps trend arrow %s to %s', (trendArrow, expected) => {
    expect(parseTrend(trendArrow)).toBe(expected);
  });

  it('parses a valid glucose reading', () => {
    expect(
      parseGlucoseReading(
        {
          ValueInMgPerDl: 154,
          Timestamp: '2026-06-13T07:55:00Z',
          TrendArrow: 3,
          isHigh: false,
          isLow: false,
        },
        'current'
      )
    ).toEqual({
      valueMgDl: 154,
      timestamp: '2026-06-13T07:55:00.000Z',
      trend: 'Flat',
      isHigh: false,
      isLow: false,
      source: 'current',
    });
  });

  it('normalizes Libre US date timestamps before health-store writes', () => {
    const timestamp = normalizeLibreTimestamp('6/14/2026 7:47:30 AM');

    expect(timestamp).toMatch(/^2026-06-14T/);
    expect(Number.isFinite(new Date(timestamp).getTime())).toBe(true);
  });

  it('drops readings with unparseable timestamps', () => {
    expect(parseGlucoseReading({ ValueInMgPerDl: 132, Timestamp: 'not a date' }, 'current')).toBeNull();
  });

  it('returns null when glucose value is missing', () => {
    expect(parseGlucoseReading({ Timestamp: '2026-06-13T07:55:00Z' }, 'graph')).toBeNull();
  });

  it('returns null when timestamp is missing', () => {
    expect(parseGlucoseReading({ ValueInMgPerDl: 154 }, 'graph')).toBeNull();
  });

  it('extracts the current glucoseItem from a graph response', () => {
    const response = {
      data: {
        connection: {
          glucoseItem: {
            ValueInMgPerDl: 160,
            Timestamp: '2026-06-13T08:00:00Z',
            TrendArrow: 4,
            isHigh: false,
            isLow: false,
          },
        },
      },
    };

    expect(extractCurrentReading(response)?.valueMgDl).toBe(160);
    expect(extractCurrentReading(response)?.trend).toBe('Rising');
  });

  it('falls back to glucoseMeasurement when glucoseItem is absent', () => {
    const response = {
      data: {
        connection: {
          glucoseMeasurement: {
            ValueInMgPerDl: 88,
            Timestamp: '2026-06-13T08:05:00Z',
            TrendArrow: 2,
            isHigh: false,
            isLow: false,
          },
        },
      },
    };

    expect(extractCurrentReading(response)?.valueMgDl).toBe(88);
    expect(extractCurrentReading(response)?.trend).toBe('Falling');
  });

  it('extracts graph readings and drops malformed entries', () => {
    const response = {
      data: {
        graphData: [
          { ValueInMgPerDl: 101, Timestamp: '2026-06-13T08:10:00Z', TrendArrow: 3 },
          { ValueInMgPerDl: 102 },
          null,
          { ValueInMgPerDl: 103, Timestamp: '2026-06-13T08:20:00Z', TrendArrow: 5 },
        ],
      },
    };

    expect(extractGraphReadings(response)).toEqual([
      {
        valueMgDl: 101,
        timestamp: '2026-06-13T08:10:00.000Z',
        trend: 'Flat',
        isHigh: false,
        isLow: false,
        source: 'graph',
      },
      {
        valueMgDl: 103,
        timestamp: '2026-06-13T08:20:00.000Z',
        trend: 'Rising',
        isHigh: false,
        isLow: false,
        source: 'graph',
      },
    ]);
  });

  it('logs in, follows regional redirects, fetches connections, and fetches graph data', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ data: { redirect: true, region: 'us' } }))
      .mockResolvedValueOnce(jsonResponse({ data: { regionalMap: { us: { lslApi: 'https://api-us.libreview.io' } } } }))
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            authTicket: { token: 'token-1' },
            user: { id: 'user-1', firstName: 'Rina', lastName: 'Patel', country: 'US' },
          },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: [{ patientId: 'patient-1', firstName: 'Ava', lastName: 'Patel', country: 'US', targetLow: 70, targetHigh: 180 }],
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            connection: {
              glucoseItem: { ValueInMgPerDl: 142, Timestamp: '2026-06-14T10:00:00Z', TrendArrow: 3 },
            },
            graphData: [{ ValueInMgPerDl: 140, Timestamp: '2026-06-14T09:55:00Z', TrendArrow: 4 }],
          },
        })
      );

    const result = await loginToLibreLinkUp('person@example.com', 'secret', { fetchImpl });

    expect(result.session.apiBaseUrl).toBe('https://api-us.libreview.io');
    expect(result.session.accessToken).toBe('token-1');
    expect(result.session.accountIdHash).toBe('hashed-user-1');
    expect(result.session.userSummary).toBe('Rina Patel - US');
    expect(result.connections[0]).toEqual({
      patientId: 'patient-1',
      displayName: 'Ava Patel',
      country: 'US',
      targetLow: 70,
      targetHigh: 180,
    });
    expect(result.currentReading?.valueMgDl).toBe(142);
    expect(result.graphReadings).toHaveLength(1);
    expect(fetchImpl).toHaveBeenLastCalledWith(
      'https://api-us.libreview.io/llu/connections/patient-1/graph',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer token-1',
          'Account-Id': 'hashed-user-1',
          product: 'llu.android',
        }),
      })
    );
  });

  it('reports rejected LibreLinkUp credentials without exposing the password', async () => {
    const fetchImpl = jest.fn().mockResolvedValueOnce(jsonResponse({ status: 2, data: {} }));

    await expect(loginToLibreLinkUp('person@example.com', 'secret', { fetchImpl })).rejects.toThrow(
      'LibreLinkUp rejected the credentials'
    );
  });
});

function jsonResponse(body: Record<string, unknown>, ok = true, status = 200): Response {
  return {
    ok,
    status,
    text: jest.fn(async () => JSON.stringify(body)),
  } as unknown as Response;
}

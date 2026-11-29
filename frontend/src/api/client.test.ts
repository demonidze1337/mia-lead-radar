import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from './client';

interface FakeResponseInit {
  status?: number;
  statusText?: string;
  contentType?: string;
  body?: string;
}

function fakeResponse(init: FakeResponseInit = {}): Response {
  const status = init.status ?? 200;
  const body = init.body ?? '{}';
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: init.statusText ?? '',
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? init.contentType ?? '' : null),
    },
    json: async () => JSON.parse(body),
    text: async () => body,
  } as unknown as Response;
}

function jsonResponse(body: unknown, status = 200): Response {
  return fakeResponse({ status, contentType: 'application/json; charset=utf-8', body: JSON.stringify(body) });
}

function installFetch(response: Response) {
  const mock = vi.fn(async (_path: string, _options?: RequestInit) => response);
  vi.stubGlobal('fetch', mock);
  return mock;
}

function firstCall(mock: ReturnType<typeof installFetch>) {
  const [path, options] = mock.mock.calls[0];
  return { path, options: (options ?? {}) as RequestInit };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api client transport', () => {
  it('sends same-origin credentialed GET requests without a body', async () => {
    const mock = installFetch(jsonResponse({ status: 'ok' }));
    await expect(api.health()).resolves.toEqual({ status: 'ok' });
    expect(mock).toHaveBeenCalledTimes(1);
    const { path, options } = firstCall(mock);
    expect(path).toBe('/api/health');
    expect(options.credentials).toBe('same-origin');
    expect(options.body).toBeUndefined();
    expect(options.headers).toEqual({});
  });

  it('encodes JSON bodies with an explicit content type', async () => {
    const mock = installFetch(jsonResponse({ token: 'abc' }));
    await expect(api.authLocal('secret code')).resolves.toEqual({ token: 'abc' });
    const { path, options } = firstCall(mock);
    expect(path).toBe('/api/auth/local');
    expect(options.method).toBe('POST');
    expect(options.body).toBe(JSON.stringify({ access_code: 'secret code' }));
    expect((options.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('parses ApiError status and JSON message', async () => {
    installFetch(fakeResponse({ status: 401, statusText: 'Unauthorized', contentType: 'application/json', body: '{"error":"unauthorized"}' }));
    await expect(api.getSettings()).rejects.toMatchObject({
      name: 'Error',
      status: 401,
      message: 'unauthorized',
    });
    await expect(api.getSettings()).rejects.toBeInstanceOf(ApiError);
  });

  it('falls back to statusText for non-JSON and malformed JSON errors', async () => {
    installFetch(fakeResponse({ status: 500, statusText: 'Internal Server Error', contentType: 'text/plain', body: 'boom' }));
    const plain = (await api.health().catch((error: unknown) => error)) as ApiError;
    expect(plain).toBeInstanceOf(ApiError);
    expect(plain.status).toBe(500);
    expect(plain.message).toBe('Internal Server Error');

    installFetch(fakeResponse({ status: 502, statusText: 'Bad Gateway', contentType: 'application/json', body: '{not json' }));
    const malformed = (await api.health().catch((error: unknown) => error)) as ApiError;
    expect(malformed).toBeInstanceOf(ApiError);
    expect(malformed.status).toBe(502);
    expect(malformed.message).toBe('Bad Gateway');
  });

  it('resolves 204 responses without parsing a body', async () => {
    installFetch(fakeResponse({ status: 204 }));
    await expect(api.deleteAccount(9)).resolves.toBeUndefined();
  });
});

describe('api client query building', () => {
  it('encodes lead filters and drops undefined values', async () => {
    const mock = installFetch(jsonResponse({ leads: [], total: 0, limit: 10, offset: 0 }));
    await api.listLeads({
      query: '100% buyer & co',
      limit: 10,
      offset: 0,
      status: undefined,
      include_hidden: false,
      radar_id: 7,
    });
    const { path } = firstCall(mock);
    const expected = new URLSearchParams();
    expected.set('query', '100% buyer & co');
    expected.set('limit', '10');
    expected.set('offset', '0');
    expected.set('include_hidden', 'false');
    expected.set('radar_id', '7');
    expect(path).toBe(`/api/leads?${expected.toString()}`);
    expect(path).not.toContain('status=');
    expect(path).toContain('query=100%25+buyer+%26+co');
  });

  it('encodes chat filters and consultant session keys', async () => {
    const chatsMock = installFetch(jsonResponse([]));
    await api.listChats({ status: 'joined,bad', limit: 5, account_id: undefined });
    expect(firstCall(chatsMock).path).toBe('/api/chats?status=joined%2Cbad&limit=5');

    const historyMock = installFetch(jsonResponse([]));
    await api.consultantHistory('audit-1 & more');
    expect(firstCall(historyMock).path).toBe('/api/consultant/history?session_key=audit-1%20%26%20more');
  });

  it('builds export URLs with optional radar scoping', () => {
    expect(api.exportLeadsURL('csv')).toBe('/api/leads/export?format=csv');
    expect(api.exportLeadsURL('json', 42)).toBe('/api/leads/export?format=json&radar_id=42');
    expect(api.exportLeadsURL('csv', 0)).toBe('/api/leads/export?format=csv');
  });
});

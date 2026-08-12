import { API_ERROR_CATEGORIES, ApiError } from './apiErrors.js';

const DEFAULT_TIMEOUT_MS = 15_000;

function configuredBaseUrl() {
  return import.meta.env?.VITE_API_BASE_URL || '';
}

function isAbsoluteUrl(value) {
  return /^https?:\/\//i.test(value);
}

function trimTrailingSlashes(value) {
  return value.replace(/\/+$/, '');
}

export function normalizeApiBase(baseUrl = '') {
  const trimmed = trimTrailingSlashes(String(baseUrl || '').trim());
  if (!trimmed) return '/api';
  if (isAbsoluteUrl(trimmed)) {
    const parsed = new URL(trimmed);
    const pathname = trimTrailingSlashes(parsed.pathname);
    parsed.pathname = pathname.endsWith('/api') ? pathname : `${pathname}/api`;
    parsed.search = '';
    parsed.hash = '';
    return trimTrailingSlashes(parsed.toString());
  }
  const relative = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return relative.endsWith('/api') ? relative : `${relative}/api`;
}

export function buildApiUrl(baseUrl, endpoint) {
  const rawEndpoint = String(endpoint || '');
  if (isAbsoluteUrl(rawEndpoint)) return rawEndpoint;

  const base = normalizeApiBase(baseUrl);
  let path = rawEndpoint.replace(/^\/+/, '');
  if (path === 'api') path = '';
  else if (path.startsWith('api/')) path = path.slice(4);
  return path ? `${base}/${path}` : base;
}

function appendQuery(url, query = {}) {
  const [withoutHash, hash = ''] = url.split('#', 2);
  const [path, existing = ''] = withoutHash.split('?', 2);
  const params = new URLSearchParams(existing);
  for (const [key, rawValue] of Object.entries(query || {})) {
    if (rawValue === undefined) continue;
    const values = Array.isArray(rawValue) ? rawValue : [rawValue];
    for (const value of values) params.append(key, value === null ? '' : String(value));
  }
  const encoded = params.toString();
  return `${path}${encoded ? `?${encoded}` : ''}${hash ? `#${hash}` : ''}`;
}

function clientRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function requestHeaders(inputHeaders, hasJsonBody) {
  const headers = new Headers(inputHeaders || {});
  if (hasJsonBody && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (!headers.has('X-Client-Request-ID')) headers.set('X-Client-Request-ID', clientRequestId());
  return headers;
}

function responseRequestId(response, fallback) {
  return response.headers?.get?.('x-request-id')
    || response.headers?.get?.('x-vercel-id')
    || fallback
    || null;
}

async function parseSuccessResponse(response, endpoint, requestId) {
  if (response.status === 204 || response.status === 205) return null;
  const text = await response.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw new ApiError('API returned an invalid JSON response', {
      category: API_ERROR_CATEGORIES.INVALID_RESPONSE,
      status: response.status,
      endpoint,
      requestId,
      cause,
    });
  }
}

export function createHttpClient({
  baseUrl = configuredBaseUrl(),
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  async function request(endpoint, options = {}) {
    if (typeof fetchImpl !== 'function') {
      throw new ApiError('API service is unavailable in this environment', {
        category: API_ERROR_CATEGORIES.UNAVAILABLE,
        endpoint,
      });
    }

    const method = String(options.method || 'GET').toUpperCase();
    const url = appendQuery(buildApiUrl(baseUrl, endpoint), options.query);
    const hasBody = options.body !== undefined;
    const headers = requestHeaders(options.headers, hasBody);
    const requestId = headers.get('X-Client-Request-ID');
    const controller = new AbortController();
    const externalSignal = options.signal;
    let timedOut = false;
    const abortFromExternal = () => controller.abort(externalSignal.reason);
    if (externalSignal?.aborted) abortFromExternal();
    else externalSignal?.addEventListener('abort', abortFromExternal, { once: true });

    const requestedTimeout = options.timeoutMs ?? timeoutMs;
    const timer = Number.isFinite(requestedTimeout) && requestedTimeout > 0
      ? setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, requestedTimeout)
      : null;

    try {
      const response = await fetchImpl(url, {
        method,
        headers,
        signal: controller.signal,
        body: hasBody ? JSON.stringify(options.body) : undefined,
      });
      const responseId = responseRequestId(response, requestId);
      if (!response.ok) {
        const unavailable = response.status === 502 || response.status === 503 || response.status === 504;
        throw new ApiError(
          unavailable ? 'API service is unavailable' : `API request failed with HTTP ${response.status}`,
          {
            category: unavailable ? API_ERROR_CATEGORIES.UNAVAILABLE : API_ERROR_CATEGORIES.HTTP,
            status: response.status,
            endpoint,
            requestId: responseId,
          },
        );
      }
      return await parseSuccessResponse(response, endpoint, responseId);
    } catch (cause) {
      if (cause instanceof ApiError) throw cause;
      if (timedOut) {
        throw new ApiError('API request timed out', {
          category: API_ERROR_CATEGORIES.TIMEOUT,
          endpoint,
          requestId,
          cause,
        });
      }
      if (externalSignal?.aborted || cause?.name === 'AbortError') {
        throw new ApiError('API request was aborted', {
          category: API_ERROR_CATEGORIES.ABORTED,
          endpoint,
          requestId,
          cause,
        });
      }
      throw new ApiError('Unable to reach the API service', {
        category: API_ERROR_CATEGORIES.NETWORK,
        endpoint,
        requestId,
        cause,
      });
    } finally {
      if (timer) clearTimeout(timer);
      externalSignal?.removeEventListener('abort', abortFromExternal);
    }
  }

  return Object.freeze({
    request,
    get: (endpoint, options = {}) => request(endpoint, { ...options, method: 'GET' }),
    post: (endpoint, body, options = {}) => request(endpoint, { ...options, method: 'POST', body }),
    baseUrl: normalizeApiBase(baseUrl),
  });
}

export const httpClient = createHttpClient();

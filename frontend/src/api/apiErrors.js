export const API_ERROR_CATEGORIES = Object.freeze({
  HTTP: 'http',
  NETWORK: 'network',
  TIMEOUT: 'timeout',
  ABORTED: 'aborted',
  INVALID_RESPONSE: 'invalid_response',
  UNAVAILABLE: 'unavailable',
  UNSUPPORTED: 'unsupported',
  NOT_CONFIGURED: 'not_configured',
});

function safeEndpoint(endpoint) {
  if (typeof endpoint !== 'string') return 'unknown';
  return endpoint.split(/[?#]/, 1)[0] || 'unknown';
}

export class ApiError extends Error {
  constructor(message, {
    category,
    status = null,
    endpoint = 'unknown',
    requestId = null,
    cause,
  } = {}) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'ApiError';
    this.category = category || API_ERROR_CATEGORIES.NETWORK;
    this.status = Number.isInteger(status) ? status : null;
    this.endpoint = safeEndpoint(endpoint);
    this.requestId = requestId || null;
  }
}

export function isApiError(value) {
  return value instanceof ApiError;
}

export function unsupportedOperation(operation, category = API_ERROR_CATEGORIES.NOT_CONFIGURED) {
  return new ApiError(`Control operation is not configured: ${operation}`, {
    category,
    endpoint: `control:${operation}`,
  });
}

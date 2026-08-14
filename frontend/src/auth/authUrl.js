const AUTH_PARAMETERS = new Set([
  'access_token', 'refresh_token', 'provider_token', 'provider_refresh_token',
  'token_hash', 'token', 'code', 'type', 'expires_in', 'expires_at', 'token_type',
  'error', 'error_code', 'error_description',
]);

function fragmentParameters(url) {
  const fragment = url.hash.replace(/^#/, '');
  return fragment.includes('=') ? new URLSearchParams(fragment) : null;
}

export function isInvitationUrl(value) {
  const url = new URL(value, 'http://localhost');
  const hash = fragmentParameters(url);
  const type = url.searchParams.get('type') || hash?.get('type');
  return type === 'invite' || type === 'recovery' || /\/auth\/confirm\/?$/i.test(url.pathname);
}

export function sanitizedAuthUrl(value) {
  const url = new URL(value, 'http://localhost');
  for (const key of [...url.searchParams.keys()]) {
    if (AUTH_PARAMETERS.has(key)) url.searchParams.delete(key);
  }
  const hash = fragmentParameters(url);
  if (hash && [...hash.keys()].some(key => AUTH_PARAMETERS.has(key))) url.hash = '';
  const query = url.searchParams.toString();
  return `${url.pathname}${query ? `?${query}` : ''}${url.hash}`;
}

/**
 * Sanitization & privacy masking helpers.
 * Keeps sensitive credentials/tokens out of exported reports by default.
 */

const SECRET_QUERY_PARAMS = new Set([
  'token',
  'access_token',
  'id_token',
  'refresh_token',
  'api_key',
  'apikey',
  'key',
  'secret',
  'password',
  'passwd',
  'pwd',
  'auth',
  'authorization',
  'session',
  'session_id',
  'sid',
  'jwt',
  'signature',
  'sig',
  'code',
]);

/**
 * Escapes HTML special characters for safe interpolation inside exported HTML reports.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Redacts sensitive query parameters from a URL string (e.g. ?token=abc -> ?token=[REDACTED]).
 * @param {string} rawUrl
 * @returns {string}
 */
export function sanitizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const parsed = new URL(rawUrl);
    let mutated = false;
    for (const key of Array.from(parsed.searchParams.keys())) {
      const normalized = key.toLowerCase();
      if (
        SECRET_QUERY_PARAMS.has(normalized) ||
        normalized.includes('token') ||
        normalized.includes('secret') ||
        normalized.includes('password') ||
        normalized.includes('apikey')
      ) {
        parsed.searchParams.set(key, '[REDACTED]');
        mutated = true;
      }
    }
    return mutated ? parsed.toString() : rawUrl;
  } catch {
    return rawUrl;
  }
}

/**
 * Masks Bearer tokens and obvious secret patterns inside log lines or error snippets.
 * @param {string} text
 * @returns {string}
 */
export function maskSensitiveText(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[JWT_REDACTED]')
    .replace(/(sk|pk)_(live|test)_[A-Za-z0-9]{12,}/g, '[API_KEY_REDACTED]');
}

/**
 * Truncates text cleanly without splitting in awkward places.
 * @param {string} text
 * @param {number} maxLen
 * @returns {string}
 */
export function truncateText(text, maxLen = 400) {
  const str = String(text ?? '');
  if (str.length <= maxLen) return str;
  return `${str.slice(0, Math.max(0, maxLen - 1))}…`;
}

/**
 * Creates a safe filesystem slug from a bug title.
 * @param {string} title
 * @returns {string}
 */
export function slugifyFilename(title) {
  const clean = String(title ?? 'bug-report')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return clean || 'bug-report';
}

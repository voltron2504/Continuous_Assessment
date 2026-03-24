/**
 * HTML sanitization utilities for preventing XSS in dynamically generated
 * HTML content (PDF templates, innerHTML assignments, etc.).
 */

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '/': '&#x2F;',
  '`': '&#96;',
};

const HTML_ESCAPE_REGEX = /[&<>"'/`]/g;

/**
 * Escapes a string for safe insertion into HTML.
 * Converts characters that have special meaning in HTML into their
 * corresponding HTML entities, preventing script injection.
 *
 * @example
 * escapeHtml('<script>alert("xss")</script>')
 * // '&lt;script&gt;alert(&quot;xss&quot;)&lt;&#x2F;script&gt;'
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  return str.replace(HTML_ESCAPE_REGEX, (char) => HTML_ESCAPE_MAP[char] || char);
}

/**
 * Sanitizes a URL for use in HTML src/href attributes.
 * Only allows http:, https:, and data: URIs. Blocks javascript:, vbscript:, etc.
 * Returns an empty string for disallowed schemes.
 */
export function sanitizeUrl(url: unknown): string {
  if (url === null || url === undefined) return '';
  const str = String(url).trim();
  // Allow only safe protocols
  if (/^(https?:|data:image\/)/i.test(str)) {
    // Escape HTML entities within the URL to prevent attribute breakout
    return escapeHtml(str);
  }
  return '';
}

/**
 * Sanitizes a string for safe insertion into HTML content areas.
 * Alias for escapeHtml that also handles plain-text question and answer bodies.
 */
export const sanitizeHtml = escapeHtml;

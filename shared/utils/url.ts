/**
 * A URL stripped of scheme, a leading "www.", trailing slash, query string
 * and fragment, so the same posting reached through different tracking
 * parameters or http/https/www still compares equal. Falls back to a trimmed
 * lowercase string for anything that doesn't parse as a URL.
 */
export function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    const path = u.pathname.replace(/\/+$/, '');
    return `${host}${path}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

/** Whether two URLs likely point to the same posting (see normalizeUrl). */
export function sameUrl(a: string | undefined, b: string | undefined): boolean {
  return !!a && !!b && normalizeUrl(a) === normalizeUrl(b);
}

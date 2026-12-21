/**
 * A website's address on its way from www's homepage field to the portal:
 * the parameter that carries it, the check both apps run on it and the form
 * the portal stores it in (specs/home-first-impression.md §4.1,
 * specs/free-first-article.md §2.1). www checks an address with
 * {@link siteLinkAddress} before it sends it and the portal checks it again
 * on arrival, so the rule lives here once and the two never disagree.
 */

/** Brings a website's address to Start: on `/signup` and `/login`, then `/dashboard`. */
export const SITE_PARAM = "site";

/**
 * The longest address a link may bring, in characters after trimming. A typed
 * address has no limit, but anyone can write a link; 2,048 is a common URL limit.
 */
export const SITE_LINK_MAX_LENGTH = 2048;

/**
 * Returns the address the way the site is stored: trimmed, `https://` added
 * when no scheme was typed, the host lowercased, no trailing slash, no
 * fragment. Unparseable input comes back trimmed, with the scheme added.
 */
export function normalizeSiteUrl(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === "") return "";
  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    const path = url.pathname.replace(/\/+$/, "");
    return `${url.protocol}//${url.host}${path}${url.search}`;
  } catch {
    return withScheme;
  }
}

/** Returns whether `raw` is an address we can check: http(s) with a dotted host. */
export function isValidSiteAddress(raw: string): boolean {
  const normalized = normalizeSiteUrl(raw);
  if (normalized === "") return false;
  try {
    const url = new URL(normalized);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.hostname.includes(".") &&
      !url.hostname.endsWith(".")
    );
  } catch {
    return false;
  }
}

/**
 * Returns the address a link may bring, trimmed and otherwise as typed, or
 * null when it is longer than {@link SITE_LINK_MAX_LENGTH} or
 * {@link isValidSiteAddress} refuses it.
 */
export function siteLinkAddress(raw: string): string | null {
  const site = raw.trim();
  return site.length <= SITE_LINK_MAX_LENGTH && isValidSiteAddress(site) ? site : null;
}

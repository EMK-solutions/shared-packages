const DUMMY_BASE = "https://same-site.invalid";

/** `api` and `auth`, with or without a language before them. */
const RESERVED_PATH = /^([a-z]{2}(-[a-z]{2})?\/)?(api|auth)(\/|$)/i;

/**
 * True for an API route or a sign-in page. Opening an API route can do something for the person who just
 * signed in, and a sign-in page is no place to return to. Servers decode a path in different ways, so every
 * level of encoding counts, and a path that cannot be read counts too.
 */
function isReservedPath(pathname: string): boolean {
  let path = pathname;
  try {
    // Ends, because decoding makes the text shorter each time.
    for (let decoded = decodeURIComponent(path); decoded !== path; decoded = decodeURIComponent(path)) {
      path = decoded;
    }
  } catch {
    return true;
  }
  const segments = path.split(/[/\\]+/).filter(Boolean);
  return segments.some((segment) => segment === "." || segment === "..") || RESERVED_PATH.test(segments.join("/"));
}

/**
 * Validates a post-login `next` target: a same-site path, or an absolute URL on an allowed origin.
 * It parses first and decides on the parsed result, because URL parsers drop tabs and newlines
 * and turn `/\` into `//`. Returns null for anything else, and for an API route or a sign-in page.
 */
export function resolveSafeNext(next: string | null | undefined, allowedOrigins: readonly string[]): string | null {
  if (!next) {
    return null;
  }
  let url: URL;
  try {
    url = next.startsWith("/") ? new URL(next, DUMMY_BASE) : new URL(next);
  } catch {
    return null;
  }
  if (isReservedPath(url.pathname)) {
    return null;
  }
  if (next.startsWith("/")) {
    if (url.origin !== DUMMY_BASE) {
      return null;
    }
    const path = `${url.pathname}${url.search}${url.hash}`;
    return path.startsWith("//") ? null : path;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return null;
  }
  if (url.username !== "" || url.password !== "") {
    return null;
  }
  return allowedOrigins.includes(url.origin) ? url.toString() : null;
}

export function isAbsoluteUrl(target: string): boolean {
  return /^https?:\/\//i.test(target);
}

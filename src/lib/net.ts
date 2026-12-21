// Network helpers for weak or unstable connections.

/** Default deadline for catalogue/API reads. Uploads are exempt (large files on slow links). */
export const API_TIMEOUT_MS = 15_000;

/**
 * Wrap fetch so database API requests cannot hang forever on a stalled
 * mobile connection. Storage uploads/downloads keep the browser's own
 * behaviour, because a 50 MB campaign video can legitimately take minutes.
 */
export function withTimeout(baseFetch: typeof fetch, timeoutMs = API_TIMEOUT_MS): typeof fetch {
  return (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.includes("/rest/v1/") || typeof AbortSignal === "undefined" || typeof AbortSignal.timeout !== "function") {
      return baseFetch(input, init);
    }
    const timeout = AbortSignal.timeout(timeoutMs);
    let signal: AbortSignal = timeout;
    if (init?.signal) {
      // Older browsers without AbortSignal.any keep the caller's signal only.
      if (typeof AbortSignal.any !== "function") return baseFetch(input, init);
      signal = AbortSignal.any([init.signal, timeout]);
    }
    return baseFetch(input, { ...init, signal });
  };
}

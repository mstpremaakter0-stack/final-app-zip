import { lazy, ComponentType } from 'react';

/**
 * ChunkLoad retry wrapper for React.lazy.
 *
 * Vite's code-splitting uses content-hashed filenames. After a deploy the old
 * chunks are removed from the CDN, so users who still have the previous HTML/JS
 * in memory will get a 404 when a lazy route is navigated to.
 *
 * This helper:
 * 1. Retries the dynamic import up to 3 times with exponential back-off.
 * 2. On final failure it forces a full page reload (which fetches the new HTML
 *    with updated chunk hashes) instead of letting the ErrorBoundary render.
 *
 * Usage: replace `lazy(() => import('./pages/Foo'))` with
 *        `lazyWithRetry(() => import('./pages/Foo'))`
 */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const CHUNK_FAIL_RE = /Failed to fetch dynamically imported module|error loading dynamically imported module|ChunkLoadError|Loading chunk/i;

export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<any>,
  retries = 3
) {
  return lazy(() => retryImport<T>(factory, retries));
}

async function retryImport<T>(
  factory: () => Promise<any>,
  retriesLeft: number
): Promise<{ default: T }> {
  try {
    return await factory();
  } catch (err: any) {
    const msg = err?.message || '';
    const isChunkError = CHUNK_FAIL_RE.test(msg);

    if (retriesLeft <= 0) {
      // If it's a chunk error, the fastest recovery is a full page reload.
      if (isChunkError && typeof window !== 'undefined') {
        // Give the user a split-second to see nothing went wrong before reload.
        window.location.reload();
      }
      throw err;
    }

    if (isChunkError) {
      // Exponential back-off: 400ms, 800ms, 1600ms…
      await sleep(400 * (4 - retriesLeft));
    } else {
      // Non-chunk errors retry quickly.
      await sleep(200);
    }

    return retryImport<T>(factory, retriesLeft - 1);
  }
}

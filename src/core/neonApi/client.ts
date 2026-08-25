/** Typed fetch wrapper for the Neon API with auth, timeouts, and retries. */

const BASE_URL = 'https://console.neon.tech/api/v2';

export class NeonApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'NeonApiError';
  }
}

export interface FetchOptions {
  /** Milliseconds before the request is aborted. */
  timeoutMs?: number;
  /** Retries for transient failures (429/5xx/network). */
  retries?: number;
}

async function request<T>(
  apiKey: string,
  path: string,
  params?: Record<string, string | number | undefined>,
  options: FetchOptions = {},
): Promise<T> {
  const { timeoutMs = 15_000, retries = 2 } = options;

  // Note: string concatenation, not `new URL(path, BASE_URL)` — a leading "/"
  // in `path` would be treated as root-relative and drop the /api/v2 prefix.
  const url = new URL(`${BASE_URL}${path}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
  }

  let lastError: Error | undefined;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      // Exponential backoff: 1s, 2s...
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** (attempt - 1)));
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
      });
      if (!response.ok) {
        const body = await response.text().catch(() => '');
        // Do not retry client errors (except 429 rate limit).
        if (response.status < 500 && response.status !== 429) {
          throw new NeonApiError(
            response.status,
            response.status === 401
              ? 'Invalid or expired API key'
              : `Neon API error ${response.status}: ${body.slice(0, 200)}`,
          );
        }
        lastError = new NeonApiError(response.status, `Neon API error ${response.status}`);
        continue;
      }
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof NeonApiError && error.status < 500 && error.status !== 429) throw error;
      lastError = error instanceof Error ? error : new Error(String(error));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new Error('Neon API request failed');
}

/** Creates an API client bound to an API key. */
export function createNeonClient(apiKey: string, options?: FetchOptions) {
  return {
    get: <T>(path: string, params?: Record<string, string | number | undefined>) =>
      request<T>(apiKey, path, params, options),
  };
}

export type NeonClient = ReturnType<typeof createNeonClient>;

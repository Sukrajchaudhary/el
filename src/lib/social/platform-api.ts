type RequestOptions = {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  retries?: number;
};

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callPlatformApi<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const retries = options.retries ?? 3;
  let attempt = 0;
  let lastError: Error | null = null;

  while (attempt <= retries) {
    attempt += 1;

    try {
      const response = await fetch(url, {
        method: options.method || "GET",
        headers: {
          "Content-Type": "application/json",
          ...options.headers,
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });

      if (response.ok) {
        return (await response.json()) as T;
      }

      const message = await response.text();
      if (!RETRYABLE_STATUS.has(response.status) || attempt > retries) {
        throw new Error(`Platform API failed (${response.status}): ${message}`);
      }

      const backoffMs = Math.min(1000 * 2 ** (attempt - 1), 8000);
      await wait(backoffMs);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error("Unknown platform API error");
      if (attempt > retries) {
        break;
      }
      const backoffMs = Math.min(1000 * 2 ** (attempt - 1), 8000);
      await wait(backoffMs);
    }
  }

  throw lastError || new Error("Platform API request failed");
}

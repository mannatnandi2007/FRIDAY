export class ApiClientError extends Error {
  status?: number;
  code: string;

  constructor(message: string, code = 'API_ERROR', status?: number) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
  }
}

const DEFAULT_TIMEOUT_MS = 15000;
const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || ''
)
  .trim()
  .replace(/\/+$/, '');

// Held strictly in JS memory
let memoryAccessToken: string | null = null;
const unauthorizedListeners = new Set<() => void>();

export function setAccessToken(token: string | null): void {
  memoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return memoryAccessToken;
}

export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export function getVoiceWebSocketUrl(): string {
  const token = memoryAccessToken;
  const query = token ? `?token=${encodeURIComponent(token)}` : '';
  if (API_BASE_URL) {
    const wsBase = API_BASE_URL.replace(/^http:/i, 'ws:').replace(
      /^https:/i,
      'wss:',
    );
    return `${wsBase}/ws/voice${query}`;
  }
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/voice${query}`;
  }
  return `/ws/voice${query}`;
}

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
}

async function executeFetch<T>(
  url: string,
  options: RequestOptions,
): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  // Forward caller abort signal if provided
  const callerSignal = options.signal;
  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  const authHeader: Record<string, string> = memoryAccessToken
    ? { Authorization: `Bearer ${memoryAccessToken}` }
    : {};

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...authHeader,
        ...(options.headers || {}),
      },
    });

    if (!response.ok) {
      let parsedErr: { error?: string; message?: string; detail?: string } = {};
      try {
        parsedErr = await response.json();
      } catch {
        // non-json response
      }

      if (response.status === 401) {
        memoryAccessToken = null;
        unauthorizedListeners.forEach((fn) => fn());
      }

      const message =
        parsedErr.message ||
        parsedErr.detail ||
        `Request failed with status ${response.status}`;
      throw new ApiClientError(
        message,
        parsedErr.error || 'HTTP_ERROR',
        response.status,
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (callerSignal?.aborted) {
        throw new ApiClientError('Request was cancelled.', 'ABORTED');
      }
      throw new ApiClientError(
        `Request timed out after ${Math.round(timeoutMs / 1000)}s.`,
        'TIMEOUT',
      );
    }
    throw new ApiClientError(
      'Unable to reach the FRIDAY backend service.',
      'NETWORK_UNREACHABLE',
    );
  } finally {
    window.clearTimeout(timer);
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE_URL}${normalizedPath}`;
  const method = (options.method || 'GET').toUpperCase();
  const isIdempotentGet = method === 'GET';

  try {
    return await executeFetch<T>(url, options);
  } catch (err) {
    const shouldRetry =
      isIdempotentGet &&
      err instanceof ApiClientError &&
      err.code !== 'ABORTED' &&
      (err.code === 'NETWORK_UNREACHABLE' ||
        (typeof err.status === 'number' && err.status >= 502 && err.status <= 504));

    if (!shouldRetry) {
      throw err;
    }

    await new Promise((resolve) => window.setTimeout(resolve, 400));
    return executeFetch<T>(url, options);
  }
}

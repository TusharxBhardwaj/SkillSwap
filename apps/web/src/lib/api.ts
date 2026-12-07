import { apiErrorSchema, pingResponseSchema, type AuthUser, type PingResponse } from '@skillswap/shared';
import { useAuthStore } from './auth';

export const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    requestId?: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

interface RequestOptions extends RequestInit {
  retries?: number;
  skipRefresh?: boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let refreshPromise: Promise<string | null> | null = null;

export async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
      });
      if (!res.ok) {
        useAuthStore.getState().clearSession();
        return null;
      }
      const data = (await res.json()) as { accessToken: string; user: AuthUser };
      useAuthStore.getState().setSession(data.accessToken, data.user);
      return data.accessToken;
    } catch {
      useAuthStore.getState().clearSession();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const isIdempotentGet = method === 'GET' || method === 'HEAD';
  const maxRetries = options.retries ?? (isIdempotentGet ? 2 : 0);

  let attempt = 0;
  let retriedAuth = false;

  while (true) {
    try {
      const token = useAuthStore.getState().accessToken;
      const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

      const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        method,
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
          ...options.headers,
        },
        credentials: 'include',
      });

      if (
        response.status === 401 &&
        !retriedAuth &&
        !options.skipRefresh &&
        !path.startsWith('/api/v1/auth/login') &&
        !path.startsWith('/api/v1/auth/refresh')
      ) {
        retriedAuth = true;
        const nextToken = await refreshAccessToken();
        if (nextToken) {
          continue;
        }
      }

      const headerRequestId = response.headers.get('x-request-id') ?? undefined;

      if (!response.ok) {
        let errorPayload: unknown;
        try {
          errorPayload = await response.json();
        } catch {
          errorPayload = null;
        }
        const parsed = apiErrorSchema.safeParse(errorPayload);
        if (parsed.success) {
          throw new ApiClientError(
            response.status,
            parsed.data.error.code,
            parsed.data.error.message,
            parsed.data.error.requestId,
            parsed.data.error.details,
          );
        }
        throw new ApiClientError(
          response.status,
          `HTTP_${response.status}`,
          `Request failed with status ${response.status}`,
          headerRequestId,
        );
      }

      if (response.status === 204) {
        return undefined as T;
      }

      return (await response.json()) as T;
    } catch (err) {
      if (err instanceof ApiClientError && err.status < 500 && err.status !== 429) {
        throw err;
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      if (!isIdempotentGet || attempt >= maxRetries) {
        throw err;
      }
      attempt += 1;
      await sleep(150 * 2 ** (attempt - 1));
    }
  }
}

export async function fetchPing(signal?: AbortSignal): Promise<PingResponse> {
  const data = await apiFetch<unknown>('/api/v1/ping', { signal });
  return pingResponseSchema.parse(data);
}

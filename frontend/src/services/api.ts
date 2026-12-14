const TOKEN_STORAGE_KEY = 'garment_auth_token';
const API_URL_STORAGE_KEY = 'garment_api_base_url';

export class ApiError extends Error {
  status: number;
  code: string;
  isNetworkError: boolean;
  isDatabaseError: boolean;

  constructor(
    message: string,
    status = 500,
    code = 'API_ERROR',
    isNetworkError = false,
    isDatabaseError = false
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.isNetworkError = isNetworkError;
    this.isDatabaseError = isDatabaseError;
  }
}

export function getApiBaseUrl(): string {
  const stored = typeof window !== 'undefined' ? window.localStorage.getItem(API_URL_STORAGE_KEY) : null;
  if (stored && stored.trim()) return stored.trim().replace(/\/+$/, '');
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl && envUrl.trim()) return envUrl.trim().replace(/\/+$/, '');
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return 'http://localhost:5001/api';
  }
  return '/api';
}

export function setApiBaseUrl(url: string): void {
  if (typeof window === 'undefined') return;
  if (!url.trim()) {
    window.localStorage.removeItem(API_URL_STORAGE_KEY);
  } else {
    window.localStorage.setItem(API_URL_STORAGE_KEY, url.trim().replace(/\/+$/, ''));
  }
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler): void {
  onUnauthorized = handler;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const token = getStoredToken();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 20000);

  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await response.json()
      : { error: await response.text() };

    if (!response.ok) {
      const code = data?.code || 'HTTP_ERROR';
      const isDatabaseError = response.status === 503 || code === 'DB_UNAVAILABLE';
      if (response.status === 401 && onUnauthorized && !path.includes('/auth/login')) {
        onUnauthorized();
      }
      throw new ApiError(
        data?.error || `Request failed with status ${response.status}`,
        response.status,
        code,
        false,
        isDatabaseError
      );
    }

    return data as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        'Server request timed out. Please check your internet connection or API server.',
        0,
        'TIMEOUT',
        true,
        false
      );
    }
    throw new ApiError(
      'Unable to connect to the server. Verify your network connection and backend server status.',
      0,
      'NETWORK_ERROR',
      true,
      false
    );
  } finally {
    clearTimeout(timeout);
  }
}

const MINUTE_MS = 60_000;

export const AUTH_RATE_LIMIT_WINDOW_MS = 15 * MINUTE_MS;
export const AUTH_RATE_LIMIT_MAX = 10;

export const REQUEST_ID_HEADER = "X-Request-Id";

export const CORS_EXPOSED_HEADERS = [REQUEST_ID_HEADER, "RateLimit", "RateLimit-Policy", "Retry-After"];

import { MemoryStore, rateLimit } from "express-rate-limit";
import { ERROR_MESSAGE } from "../constants/errors.ts";
import { AUTH_RATE_LIMIT_MAX, AUTH_RATE_LIMIT_WINDOW_MS } from "../constants/security.ts";

export const authRateLimitStore = new MemoryStore();

export const authRateLimiter = rateLimit({
  windowMs: AUTH_RATE_LIMIT_WINDOW_MS,
  limit: AUTH_RATE_LIMIT_MAX,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  store: authRateLimitStore,
  message: { error: ERROR_MESSAGE.TOO_MANY_REQUESTS },
});

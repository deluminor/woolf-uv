import type { NextFunction } from "express";
import createHttpError from "http-errors";
import { BEARER_SCHEME, TOKEN_TYPE } from "../constants/auth.ts";
import { ERROR_MESSAGE } from "../constants/errors.ts";
import type { AuthenticatableRequest, AuthUser } from "../types/auth.ts";
import { verifyToken } from "../utils/jwt.ts";

function extractBearerToken(header: string | undefined): string | null {
  if (!header) {
    return null;
  }

  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  const isBearer = scheme?.toLowerCase() === BEARER_SCHEME;

  if (!isBearer || !token || rest.length > 0) {
    return null;
  }

  return token;
}

export function authenticate(req: AuthenticatableRequest, _res: unknown, next: NextFunction): void {
  const token = extractBearerToken(req.headers.authorization);

  if (!token) {
    throw createHttpError(401, ERROR_MESSAGE.MISSING_TOKEN);
  }

  const user = verifyToken(token, TOKEN_TYPE.ACCESS);

  if (!user) {
    throw createHttpError(401, ERROR_MESSAGE.INVALID_TOKEN);
  }

  req.user = user;
  next();
}

export function requireUser(req: Pick<AuthenticatableRequest, "user">): AuthUser {
  if (!req.user) {
    throw createHttpError(401, ERROR_MESSAGE.MISSING_TOKEN);
  }

  return req.user;
}

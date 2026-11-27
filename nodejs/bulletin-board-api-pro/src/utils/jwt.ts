import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.ts";
import {
  ACCESS_TOKEN_TTL,
  JWT_ALGORITHM,
  REFRESH_TOKEN_TTL,
  TOKEN_TYPE,
} from "../constants/auth.ts";
import type { AuthUser, TokenType } from "../types/auth.ts";

const tokenPayloadSchema = z.object({
  sub: z.number().int().positive(),
  type: z.enum([TOKEN_TYPE.ACCESS, TOKEN_TYPE.REFRESH]),
});

export function signAccessToken(userId: number): string {
  return jwt.sign({ sub: userId, type: TOKEN_TYPE.ACCESS }, env.JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: ACCESS_TOKEN_TTL,
  });
}

export function signRefreshToken(userId: number): string {
  return jwt.sign({ sub: userId, type: TOKEN_TYPE.REFRESH }, env.JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: REFRESH_TOKEN_TTL,
    jwtid: randomUUID(),
  });
}

export function verifyToken(token: string, expectedType: TokenType): AuthUser | null {
  let decoded: unknown;

  try {
    decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return null;
    }

    throw error;
  }

  const payload = tokenPayloadSchema.safeParse(decoded);

  if (!payload.success || payload.data.type !== expectedType) {
    return null;
  }

  return { sub: payload.data.sub };
}

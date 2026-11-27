import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../../src/config/env.ts";
import { JWT_ALGORITHM, TOKEN_TYPE } from "../../src/constants/auth.ts";

const SECONDS_PER_MINUTE = 60;

const decodedClaimsSchema = z.object({
  sub: z.number(),
  type: z.string(),
  iat: z.number(),
  exp: z.number(),
  jti: z.string().optional(),
});

export function decodeClaims(token: string): z.infer<typeof decodedClaimsSchema> {
  return decodedClaimsSchema.parse(jwt.decode(token));
}

export function expiredAccessToken(userId: number): string {
  const now = Math.floor(Date.now() / 1000);

  return jwt.sign(
    { sub: userId, type: TOKEN_TYPE.ACCESS, iat: now - 20 * SECONDS_PER_MINUTE, exp: now - SECONDS_PER_MINUTE },
    env.JWT_SECRET,
    { algorithm: JWT_ALGORITHM },
  );
}

export function expiredRefreshToken(userId: number): string {
  const now = Math.floor(Date.now() / 1000);

  return jwt.sign(
    { sub: userId, type: TOKEN_TYPE.REFRESH, iat: now - 20 * SECONDS_PER_MINUTE, exp: now - SECONDS_PER_MINUTE },
    env.JWT_SECRET,
    { algorithm: JWT_ALGORITHM },
  );
}

export function foreignSecretToken(userId: number, type: string): string {
  return jwt.sign({ sub: userId, type }, "a-different-secret-that-is-long-enough-123", {
    algorithm: JWT_ALGORITHM,
    expiresIn: "15m",
  });
}

export function validTokenWithClaims(claims: Record<string, unknown>): string {
  return jwt.sign(claims, env.JWT_SECRET, { algorithm: JWT_ALGORITHM, expiresIn: "15m" });
}

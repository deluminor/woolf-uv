import type { Prisma } from "../../generated/prisma/client.ts";
import type { TokenPair } from "../types/auth.ts";
import { signAccessToken, signRefreshToken } from "../utils/jwt.ts";

export function createTokenPair(userId: number): TokenPair {
  return {
    accessToken: signAccessToken(userId),
    refreshToken: signRefreshToken(userId),
  };
}

export async function lockUserSessions(
  tx: Prisma.TransactionClient,
  userId: number,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
}

export async function startSession(
  tx: Prisma.TransactionClient,
  userId: number,
): Promise<TokenPair> {
  const tokens = createTokenPair(userId);

  await lockUserSessions(tx, userId);
  await tx.refreshToken.deleteMany({ where: { userId } });
  await tx.refreshToken.create({
    data: { token: tokens.refreshToken, userId },
  });

  return tokens;
}

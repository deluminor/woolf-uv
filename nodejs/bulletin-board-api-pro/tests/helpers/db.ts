import prisma from "../../prisma/client.ts";
import { env } from "../../src/config/env.ts";

const TEST_DB_SUFFIX = "_test";

function databaseName(): string {
  return new URL(env.DATABASE_URL).pathname.replace(/^\//, "");
}

export async function resetDatabase(): Promise<void> {
  const name = databaseName();

  if (!name.endsWith(TEST_DB_SUFFIX)) {
    throw new Error(`Refusing to truncate "${name}": test database name must end with "${TEST_DB_SUFFIX}"`);
  }

  await prisma.$executeRaw`TRUNCATE TABLE "Announcement", "RefreshToken", "User" RESTART IDENTITY CASCADE`;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}

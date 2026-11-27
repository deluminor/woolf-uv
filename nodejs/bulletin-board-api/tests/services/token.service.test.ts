import assert from "node:assert/strict";
import { describe, it } from "node:test";
import prisma from "../../prisma/client.ts";
import { startSession } from "../../src/services/token.service.ts";
import { registerUser } from "../helpers/factories.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();
const CONCURRENT_SESSIONS = 8;

describe("startSession", () => {
  it("leaves exactly one refresh token when sessions start concurrently", async () => {
    const { user } = await registerUser(api());

    const issued = await Promise.all(
      Array.from({ length: CONCURRENT_SESSIONS }, () =>
        prisma.$transaction((tx) => startSession(tx, user.id)),
      ),
    );

    const stored = await prisma.refreshToken.findMany({
      where: { userId: user.id },
    });

    assert.equal(stored.length, 1);
    assert.ok(
      issued.some((tokens) => tokens.refreshToken === stored[0]?.token),
    );
  });
});

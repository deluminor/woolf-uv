import assert from "node:assert/strict";
import { describe, it } from "node:test";
import prisma from "../../prisma/client.ts";
import { TokenPairSchema } from "../../src/docs/schemas.ts";
import { signRefreshToken } from "../../src/utils/jwt.ts";
import { registerUser } from "../helpers/factories.ts";
import { keysOf, parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";
import { expiredRefreshToken, foreignSecretToken } from "../helpers/tokens.ts";

const api = setupTestServer();

async function refresh(refreshToken: string) {
  return api()("POST", "/auth/refresh", { body: { refreshToken } });
}

describe("POST /auth/refresh", () => {
  it("returns a new token pair and rotates the stored refresh token", async () => {
    const registered = await registerUser(api());
    const response = await refresh(registered.refreshToken);
    const tokens = parseBody(TokenPairSchema, response);

    assert.equal(response.status, 200);
    assert.deepEqual(keysOf(response.body), ["accessToken", "refreshToken"]);
    assert.notEqual(tokens.refreshToken, registered.refreshToken);
    assert.equal(await prisma.refreshToken.count({ where: { token: registered.refreshToken } }), 0);

    const stored = await prisma.refreshToken.findUnique({ where: { token: tokens.refreshToken } });

    assert.equal(stored?.userId, registered.user.id);
  });

  it("issues an access token that works on protected routes", async () => {
    const registered = await registerUser(api());
    const tokens = parseBody(TokenPairSchema, await refresh(registered.refreshToken));
    const me = await api()("GET", "/auth/me", { token: tokens.accessToken });

    assert.equal(me.status, 200);
  });

  it("returns 401 when a rotated (already used) refresh token is reused", async () => {
    const registered = await registerUser(api());

    assert.equal((await refresh(registered.refreshToken)).status, 200);
    assert.equal((await refresh(registered.refreshToken)).status, 401);
  });

  it("accepts only one of two concurrent refreshes with the same token", async () => {
    const registered = await registerUser(api());
    const results = await Promise.all([
      refresh(registered.refreshToken),
      refresh(registered.refreshToken),
    ]);
    const statuses = results.map((result) => result.status).sort();

    assert.deepEqual(statuses, [200, 401]);
    assert.equal(await prisma.refreshToken.count({ where: { userId: registered.user.id } }), 1);
  });

  it("returns 401 for a token with an invalid signature", async () => {
    const registered = await registerUser(api());
    const response = await refresh(foreignSecretToken(registered.user.id, "refresh"));

    assert.equal(response.status, 401);
  });

  it("returns 401 for a validly signed token that is not stored in the database", async () => {
    const registered = await registerUser(api());
    const response = await refresh(signRefreshToken(registered.user.id));

    assert.equal(response.status, 401);
  });

  it("returns 401 for an expired refresh token", async () => {
    const registered = await registerUser(api());
    const response = await refresh(expiredRefreshToken(registered.user.id));

    assert.equal(response.status, 401);
  });

  it("returns 401 when an access token is sent as a refresh token", async () => {
    const registered = await registerUser(api());
    const response = await refresh(registered.accessToken);

    assert.equal(response.status, 401);
  });

  it("returns 401 for a malformed token", async () => {
    const response = await refresh("not-a-jwt");

    assert.equal(response.status, 401);
  });

  it("returns 400 when the refresh token is missing", async () => {
    const response = await api()("POST", "/auth/refresh", { body: {} });

    assert.equal(response.status, 400);
  });
});

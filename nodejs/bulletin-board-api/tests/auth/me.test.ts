import assert from "node:assert/strict";
import { describe, it } from "node:test";
import prisma from "../../prisma/client.ts";
import { UserProfileSchema } from "../../src/docs/schemas.ts";
import { registerUser } from "../helpers/factories.ts";
import { keysOf, parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

describe("GET /auth/me", () => {
  it("returns 401 without an access token", async () => {
    const response = await api()("GET", "/auth/me");

    assert.equal(response.status, 401);
  });

  it("returns 401 with an invalid access token", async () => {
    const response = await api()("GET", "/auth/me", { token: "invalid.token.value" });

    assert.equal(response.status, 401);
  });

  it("returns the current user's profile without the password", async () => {
    const registered = await registerUser(api());
    const response = await api()("GET", "/auth/me", { token: registered.accessToken });
    const profile = parseBody(UserProfileSchema, response);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: registered.user.id } });

    assert.equal(response.status, 200);
    assert.deepEqual(keysOf(response.body), ["createdAt", "email", "id", "name", "username"]);
    assert.deepEqual(
      { id: profile.id, username: profile.username, email: profile.email, name: profile.name },
      registered.user,
    );
    assert.equal(profile.createdAt, stored.createdAt.toISOString());
    assert.doesNotMatch(response.text, /password/i);
  });

  it("returns the profile of the token owner, not another user", async () => {
    await registerUser(api());
    const bob = await registerUser(api());
    const response = await api()("GET", "/auth/me", { token: bob.accessToken });

    assert.equal(parseBody(UserProfileSchema, response).id, bob.user.id);
  });
});

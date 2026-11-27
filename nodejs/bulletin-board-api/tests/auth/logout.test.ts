import assert from "node:assert/strict";
import { describe, it } from "node:test";
import prisma from "../../prisma/client.ts";
import { registerUser } from "../helpers/factories.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

describe("POST /auth/logout", () => {
  it("returns 401 without an access token", async () => {
    const response = await api()("POST", "/auth/logout");

    assert.equal(response.status, 401);
  });

  it("returns 401 with an invalid access token", async () => {
    const response = await api()("POST", "/auth/logout", { token: "invalid.token.value" });

    assert.equal(response.status, 401);
  });

  it("deletes the user's refresh tokens and returns 204 with no body", async () => {
    const registered = await registerUser(api());
    const response = await api()("POST", "/auth/logout", { token: registered.accessToken });

    assert.equal(response.status, 204);
    assert.equal(response.text, "");
    assert.equal(await prisma.refreshToken.count({ where: { userId: registered.user.id } }), 0);

    const refresh = await api()("POST", "/auth/refresh", {
      body: { refreshToken: registered.refreshToken },
    });

    assert.equal(refresh.status, 401);
  });

  it("returns 204 even when no refresh token is stored", async () => {
    const registered = await registerUser(api());

    await api()("POST", "/auth/logout", { token: registered.accessToken });
    const second = await api()("POST", "/auth/logout", { token: registered.accessToken });

    assert.equal(second.status, 204);
  });

  it("keeps other users' refresh tokens", async () => {
    const alice = await registerUser(api());
    const bob = await registerUser(api());

    await api()("POST", "/auth/logout", { token: alice.accessToken });

    assert.equal(await prisma.refreshToken.count({ where: { userId: bob.user.id } }), 1);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import prisma from "../../prisma/client.ts";
import { AuthResponseSchema, ErrorSchema } from "../../src/docs/schemas.ts";
import { registerUser } from "../helpers/factories.ts";
import { keysOf, parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

describe("POST /auth/login", () => {
  it("returns 200 with the public user and a new token pair", async () => {
    const registered = await registerUser(api());
    const response = await api()("POST", "/auth/login", {
      body: { username: registered.user.username, password: registered.password },
    });
    const body = parseBody(AuthResponseSchema, response);

    assert.equal(response.status, 200);
    assert.deepEqual(keysOf(response.body), ["accessToken", "refreshToken", "user"]);
    assert.deepEqual(body.user, registered.user);
    assert.doesNotMatch(response.text, /password/i);
  });

  it("returns the same 401 message for an unknown username and a wrong password", async () => {
    const registered = await registerUser(api());

    const unknownUser = await api()("POST", "/auth/login", {
      body: { username: "nobody_here", password: registered.password },
    });
    const wrongPassword = await api()("POST", "/auth/login", {
      body: { username: registered.user.username, password: "wrong-password" },
    });

    assert.equal(unknownUser.status, 401);
    assert.equal(wrongPassword.status, 401);
    assert.deepEqual(parseBody(ErrorSchema, unknownUser), { error: "Invalid credentials" });
    assert.deepEqual(wrongPassword.body, unknownUser.body);
  });

  it("replaces the user's old refresh token with the new one", async () => {
    const registered = await registerUser(api());
    const response = await api()("POST", "/auth/login", {
      body: { username: registered.user.username, password: registered.password },
    });
    const { refreshToken } = parseBody(AuthResponseSchema, response);
    const stored = await prisma.refreshToken.findMany({ where: { userId: registered.user.id } });

    assert.notEqual(refreshToken, registered.refreshToken);
    assert.deepEqual(
      stored.map((row) => row.token),
      [refreshToken],
    );

    const reuseOld = await api()("POST", "/auth/refresh", {
      body: { refreshToken: registered.refreshToken },
    });

    assert.equal(reuseOld.status, 401);
  });

  it("returns 400 when credentials are missing", async () => {
    const response = await api()("POST", "/auth/login", { body: { username: "someone" } });

    assert.equal(response.status, 400);
  });
});

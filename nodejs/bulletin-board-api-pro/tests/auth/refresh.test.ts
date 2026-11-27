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

    expect(response.status).toBe(200);
    expect(keysOf(response.body)).toEqual(["accessToken", "refreshToken"]);
    expect(tokens.refreshToken).not.toBe(registered.refreshToken);
    expect(await prisma.refreshToken.count({ where: { token: registered.refreshToken } })).toBe(0);

    const stored = await prisma.refreshToken.findUnique({ where: { token: tokens.refreshToken } });

    expect(stored?.userId).toBe(registered.user.id);
  });

  it("issues an access token that works on protected routes", async () => {
    const registered = await registerUser(api());
    const tokens = parseBody(TokenPairSchema, await refresh(registered.refreshToken));
    const me = await api()("GET", "/auth/me", { token: tokens.accessToken });

    expect(me.status).toBe(200);
  });

  it("returns 401 when a rotated (already used) refresh token is reused", async () => {
    const registered = await registerUser(api());

    expect((await refresh(registered.refreshToken)).status).toBe(200);
    expect((await refresh(registered.refreshToken)).status).toBe(401);
  });

  it("accepts only one of two concurrent refreshes with the same token", async () => {
    const registered = await registerUser(api());
    const results = await Promise.all([
      refresh(registered.refreshToken),
      refresh(registered.refreshToken),
    ]);
    const statuses = results.map((result) => result.status).sort();

    expect(statuses).toEqual([200, 401]);
    expect(await prisma.refreshToken.count({ where: { userId: registered.user.id } })).toBe(1);
  });

  it("returns 401 for a token with an invalid signature", async () => {
    const registered = await registerUser(api());
    const response = await refresh(foreignSecretToken(registered.user.id, "refresh"));

    expect(response.status).toBe(401);
  });

  it("returns 401 for a validly signed token that is not stored in the database", async () => {
    const registered = await registerUser(api());
    const response = await refresh(signRefreshToken(registered.user.id));

    expect(response.status).toBe(401);
  });

  it("returns 401 for an expired refresh token", async () => {
    const registered = await registerUser(api());
    const response = await refresh(expiredRefreshToken(registered.user.id));

    expect(response.status).toBe(401);
  });

  it("returns 401 when an access token is sent as a refresh token", async () => {
    const registered = await registerUser(api());
    const response = await refresh(registered.accessToken);

    expect(response.status).toBe(401);
  });

  it("returns 401 for a malformed token", async () => {
    const response = await refresh("not-a-jwt");

    expect(response.status).toBe(401);
  });

  it("returns 400 when the refresh token is missing", async () => {
    const response = await api()("POST", "/auth/refresh", { body: {} });

    expect(response.status).toBe(400);
  });
});

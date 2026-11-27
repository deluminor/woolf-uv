import prisma from "../../prisma/client.ts";
import { registerUser } from "../helpers/factories.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

describe("POST /auth/logout", () => {
  it("returns 401 without an access token", async () => {
    const response = await api()("POST", "/auth/logout");

    expect(response.status).toBe(401);
  });

  it("returns 401 with an invalid access token", async () => {
    const response = await api()("POST", "/auth/logout", { token: "invalid.token.value" });

    expect(response.status).toBe(401);
  });

  it("deletes the user's refresh tokens and returns 204 with no body", async () => {
    const registered = await registerUser(api());
    const response = await api()("POST", "/auth/logout", { token: registered.accessToken });

    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    expect(await prisma.refreshToken.count({ where: { userId: registered.user.id } })).toBe(0);

    const refresh = await api()("POST", "/auth/refresh", {
      body: { refreshToken: registered.refreshToken },
    });

    expect(refresh.status).toBe(401);
  });

  it("returns 204 even when no refresh token is stored", async () => {
    const registered = await registerUser(api());

    await api()("POST", "/auth/logout", { token: registered.accessToken });
    const second = await api()("POST", "/auth/logout", { token: registered.accessToken });

    expect(second.status).toBe(204);
  });

  it("keeps other users' refresh tokens", async () => {
    const alice = await registerUser(api());
    const bob = await registerUser(api());

    await api()("POST", "/auth/logout", { token: alice.accessToken });

    expect(await prisma.refreshToken.count({ where: { userId: bob.user.id } })).toBe(1);
  });
});

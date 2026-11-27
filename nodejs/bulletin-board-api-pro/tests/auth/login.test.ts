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

    expect(response.status).toBe(200);
    expect(keysOf(response.body)).toEqual(["accessToken", "refreshToken", "user"]);
    expect(body.user).toEqual(registered.user);
    expect(response.text).not.toMatch(/password/i);
  });

  it("returns the same 401 message for an unknown username and a wrong password", async () => {
    const registered = await registerUser(api());

    const unknownUser = await api()("POST", "/auth/login", {
      body: { username: "nobody_here", password: registered.password },
    });
    const wrongPassword = await api()("POST", "/auth/login", {
      body: { username: registered.user.username, password: "wrong-password" },
    });

    expect(unknownUser.status).toBe(401);
    expect(wrongPassword.status).toBe(401);
    expect(parseBody(ErrorSchema, unknownUser)).toEqual({ error: "Invalid credentials" });
    expect(wrongPassword.body).toEqual(unknownUser.body);
  });

  it("replaces the user's old refresh token with the new one", async () => {
    const registered = await registerUser(api());
    const response = await api()("POST", "/auth/login", {
      body: { username: registered.user.username, password: registered.password },
    });
    const { refreshToken } = parseBody(AuthResponseSchema, response);
    const stored = await prisma.refreshToken.findMany({ where: { userId: registered.user.id } });

    expect(refreshToken).not.toBe(registered.refreshToken);
    expect(stored.map((row) => row.token)).toEqual([refreshToken]);

    const reuseOld = await api()("POST", "/auth/refresh", {
      body: { refreshToken: registered.refreshToken },
    });

    expect(reuseOld.status).toBe(401);
  });

  it("returns 400 when credentials are missing", async () => {
    const response = await api()("POST", "/auth/login", { body: { username: "someone" } });

    expect(response.status).toBe(400);
  });
});

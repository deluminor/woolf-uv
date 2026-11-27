import bcrypt from "bcrypt";
import { BCRYPT_ROUNDS, TOKEN_TYPE } from "../src/constants/auth.ts";
import { AuthResponseSchema } from "../src/docs/schemas.ts";
import { createTokenPair } from "../src/services/token.service.ts";
import { verifyToken } from "../src/utils/jwt.ts";
import { registerUser, userInput } from "./helpers/factories.ts";
import { parseBody } from "./helpers/http.ts";
import { setupTestServer } from "./helpers/setup.ts";
import { decodeClaims } from "./helpers/tokens.ts";

const api = setupTestServer();

describe("token generation", () => {
  it("issues an access and a refresh token bound to the user id", () => {
    const tokens = createTokenPair(42);

    expect(verifyToken(tokens.accessToken, TOKEN_TYPE.ACCESS)).toMatchObject({ sub: 42 });
    expect(verifyToken(tokens.refreshToken, TOKEN_TYPE.REFRESH)).toMatchObject({ sub: 42 });
  });

  it("does not accept an access token as a refresh token", () => {
    const { accessToken } = createTokenPair(7);

    expect(verifyToken(accessToken, TOKEN_TYPE.REFRESH)).toBeNull();
    expect(decodeClaims(accessToken).type).toBe(TOKEN_TYPE.ACCESS);
  });
});

describe("password hashing", () => {
  it("hashes with bcrypt and verifies only the original password", async () => {
    const hash = await bcrypt.hash("secret123", BCRYPT_ROUNDS);

    expect(hash).not.toBe("secret123");
    expect(hash).toMatch(/^\$2[aby]\$12\$/);
    await expect(bcrypt.compare("secret123", hash)).resolves.toBe(true);
    await expect(bcrypt.compare("wrong-password", hash)).resolves.toBe(false);
  });
});

describe("POST /auth/register", () => {
  it("returns 201 for valid data", async () => {
    const input = userInput();
    const response = await api()("POST", "/auth/register", { body: input });

    expect(response.status).toBe(201);
    expect(parseBody(AuthResponseSchema, response).user.username).toBe(input.username);
  });
});

describe("POST /auth/login", () => {
  it("returns 401 for a wrong password", async () => {
    const registered = await registerUser(api());
    const response = await api()("POST", "/auth/login", {
      body: { username: registered.user.username, password: "wrong-password" },
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "Invalid credentials" });
  });
});

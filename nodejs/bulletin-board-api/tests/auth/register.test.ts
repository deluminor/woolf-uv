import assert from "node:assert/strict";
import { describe, it } from "node:test";
import bcrypt from "bcrypt";
import prisma from "../../prisma/client.ts";
import { PUBLIC_USER_SELECT } from "../../src/constants/selects.ts";
import { AuthResponseSchema, ErrorSchema, ValidationErrorSchema } from "../../src/docs/schemas.ts";
import { registerUser, userInput } from "../helpers/factories.ts";
import { keysOf, parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";
import { decodeClaims } from "../helpers/tokens.ts";

const api = setupTestServer();

describe("POST /auth/register", () => {
  it("returns 201 with the public user and a token pair, never the password", async () => {
    const input = userInput({ username: "ivan_petrenko", email: "ivan@example.com", name: "Іван" });
    const response = await api()("POST", "/auth/register", { body: input });

    assert.equal(response.status, 201);
    assert.deepEqual(keysOf(response.body), ["accessToken", "refreshToken", "user"]);

    const stored = await prisma.user.findUniqueOrThrow({
      where: { username: "ivan_petrenko" },
      select: PUBLIC_USER_SELECT,
    });

    assert.deepEqual(parseBody(AuthResponseSchema, response).user, stored);
    assert.deepEqual(stored, { id: 1, username: "ivan_petrenko", email: "ivan@example.com", name: "Іван" });
    assert.doesNotMatch(response.text, /password/i);
  });

  it("stores the password as a bcrypt hash", async () => {
    const { user, password } = await registerUser(api());
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });

    assert.notEqual(stored.password, password);
    assert.match(stored.password, /^\$2[aby]\$12\$/);
    assert.equal(await bcrypt.compare(password, stored.password), true);
  });

  it("stores the refresh token in the database with the user id", async () => {
    const { user, refreshToken } = await registerUser(api());
    const stored = await prisma.refreshToken.findUnique({ where: { token: refreshToken } });

    assert.equal(stored?.userId, user.id);
  });

  it("issues a 15-minute access token and a 7-day refresh token", async () => {
    const { user, accessToken, refreshToken } = await registerUser(api());
    const access = decodeClaims(accessToken);
    const refresh = decodeClaims(refreshToken);

    assert.equal(access.sub, user.id);
    assert.equal(access.exp - access.iat, 15 * 60);
    assert.equal(refresh.sub, user.id);
    assert.equal(refresh.exp - refresh.iat, 7 * 24 * 60 * 60);
  });

  it("returns 409 when the username is already taken", async () => {
    await registerUser(api(), { username: "taken_name" });
    const response = await api()("POST", "/auth/register", {
      body: userInput({ username: "taken_name" }),
    });

    assert.equal(response.status, 409);
    assert.deepEqual(parseBody(ErrorSchema, response), { error: "Username or email already taken" });
  });

  it("returns 409 when the email is already taken, ignoring case", async () => {
    await registerUser(api(), { email: "dup@example.com" });
    const response = await api()("POST", "/auth/register", {
      body: userInput({ email: "DUP@Example.com" }),
    });

    assert.equal(response.status, 409);
    assert.deepEqual(parseBody(ErrorSchema, response), { error: "Username or email already taken" });
  });

  it("accepts boundary values", async () => {
    const short = await api()("POST", "/auth/register", {
      body: userInput({ username: "abc", password: "123456", name: "Ів" }),
    });
    const long = await api()("POST", "/auth/register", {
      body: userInput({ username: "a".repeat(30) }),
    });

    assert.equal(short.status, 201);
    assert.equal(long.status, 201);
  });

  it("limits the password to 72 UTF-8 bytes, not characters", async () => {
    const atLimit = await api()("POST", "/auth/register", {
      body: userInput({ password: "ї".repeat(36) }),
    });
    const overLimit = await api()("POST", "/auth/register", {
      body: userInput({ password: "ї".repeat(37) }),
    });

    assert.equal(atLimit.status, 201);
    assert.equal(overLimit.status, 400);
    assert.deepEqual(parseBody(ValidationErrorSchema, overLimit).details.body, [
      "password: Password must be at most 72 bytes",
    ]);
  });

  const invalidCases: Array<[string, Record<string, unknown>, string]> = [
    ["username shorter than 3", { username: "ab" }, "username"],
    ["username longer than 30", { username: "a".repeat(31) }, "username"],
    ["invalid email", { email: "not-an-email" }, "email"],
    ["password shorter than 6", { password: "12345" }, "password"],
    ["name shorter than 2", { name: "A" }, "name"],
    ["username missing", { username: undefined }, "username"],
    ["email missing", { email: undefined }, "email"],
    ["password missing", { password: undefined }, "password"],
    ["name missing", { name: undefined }, "name"],
  ];

  for (const [label, overrides, field] of invalidCases) {
    it(`returns 400 when ${label}`, async () => {
      const response = await api()("POST", "/auth/register", {
        body: { ...userInput(), ...overrides },
      });
      const body = parseBody(ValidationErrorSchema, response);

      assert.equal(response.status, 400);
      assert.ok(body.details.body?.some((message) => message.startsWith(`${field}:`)));
      assert.equal(await prisma.user.count(), 0);
    });
  }
});


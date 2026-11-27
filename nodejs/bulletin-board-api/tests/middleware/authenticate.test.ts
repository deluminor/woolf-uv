import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AnnouncementSchema, ErrorSchema, UserProfileSchema } from "../../src/docs/schemas.ts";
import { announcementInput, registerUser } from "../helpers/factories.ts";
import { parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";
import { expiredAccessToken, foreignSecretToken, validTokenWithClaims } from "../helpers/tokens.ts";

const api = setupTestServer();

async function meWithHeader(authorization: string) {
  return api()("GET", "/auth/me", { headers: { authorization } });
}

describe("authenticate middleware", () => {
  it("returns 401 when the Authorization header is missing", async () => {
    const response = await api()("GET", "/auth/me");

    assert.equal(response.status, 401);
    assert.deepEqual(parseBody(ErrorSchema, response), { error: "Authorization token missing" });
  });

  const malformedHeaders: Array<[string, string]> = [
    ["a non-Bearer scheme", "Basic dXNlcjpwYXNz"],
    ["Bearer without a token", "Bearer"],
    ["Bearer with extra parts", "Bearer one two"],
  ];

  for (const [label, header] of malformedHeaders) {
    it(`returns 401 for ${label}`, async () => {
      const response = await meWithHeader(header);

      assert.equal(response.status, 401);
    });
  }

  it("returns 401 for a malformed token", async () => {
    const response = await meWithHeader("Bearer not-a-jwt");

    assert.equal(response.status, 401);
    assert.deepEqual(parseBody(ErrorSchema, response), { error: "Invalid or expired token" });
  });

  it("returns 401 for a token signed with another secret", async () => {
    const { user } = await registerUser(api());
    const response = await meWithHeader(`Bearer ${foreignSecretToken(user.id, "access")}`);

    assert.equal(response.status, 401);
  });

  it("returns 401 for an expired access token", async () => {
    const { user } = await registerUser(api());
    const response = await meWithHeader(`Bearer ${expiredAccessToken(user.id)}`);

    assert.equal(response.status, 401);
    assert.deepEqual(parseBody(ErrorSchema, response), { error: "Invalid or expired token" });
  });

  it("returns 401 when a refresh token is used as an access token", async () => {
    const { refreshToken } = await registerUser(api());
    const response = await meWithHeader(`Bearer ${refreshToken}`);

    assert.equal(response.status, 401);
  });

  it("returns 401 for a correctly signed token with an invalid payload", async () => {
    const response = await meWithHeader(`Bearer ${validTokenWithClaims({ sub: "1", type: "access" })}`);

    assert.equal(response.status, 401);
  });

  it("accepts a valid token and sets req.user to the token owner", async () => {
    const { user, accessToken } = await registerUser(api());
    const response = await meWithHeader(`Bearer ${accessToken}`);

    assert.equal(response.status, 200);
    assert.equal(parseBody(UserProfileSchema, response).id, user.id);
  });

  it("treats the Bearer scheme case-insensitively", async () => {
    const { accessToken } = await registerUser(api());
    const response = await meWithHeader(`bearer ${accessToken}`);

    assert.equal(response.status, 200);
  });

  it("passes req.user to controllers that write data", async () => {
    const { user, accessToken } = await registerUser(api());
    const response = await api()("POST", "/announcements", {
      token: accessToken,
      body: announcementInput(),
    });

    assert.equal(parseBody(AnnouncementSchema, response).user.id, user.id);
  });
});

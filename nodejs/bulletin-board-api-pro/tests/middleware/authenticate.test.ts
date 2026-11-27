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

    expect(response.status).toBe(401);
    expect(parseBody(ErrorSchema, response)).toEqual({ error: "Authorization token missing" });
  });

  const malformedHeaders: Array<[string, string]> = [
    ["a non-Bearer scheme", "Basic dXNlcjpwYXNz"],
    ["Bearer without a token", "Bearer"],
    ["Bearer with extra parts", "Bearer one two"],
  ];

  for (const [label, header] of malformedHeaders) {
    it(`returns 401 for ${label}`, async () => {
      const response = await meWithHeader(header);

      expect(response.status).toBe(401);
    });
  }

  it("returns 401 for a malformed token", async () => {
    const response = await meWithHeader("Bearer not-a-jwt");

    expect(response.status).toBe(401);
    expect(parseBody(ErrorSchema, response)).toEqual({ error: "Invalid or expired token" });
  });

  it("returns 401 for a token signed with another secret", async () => {
    const { user } = await registerUser(api());
    const response = await meWithHeader(`Bearer ${foreignSecretToken(user.id, "access")}`);

    expect(response.status).toBe(401);
  });

  it("returns 401 for an expired access token", async () => {
    const { user } = await registerUser(api());
    const response = await meWithHeader(`Bearer ${expiredAccessToken(user.id)}`);

    expect(response.status).toBe(401);
    expect(parseBody(ErrorSchema, response)).toEqual({ error: "Invalid or expired token" });
  });

  it("returns 401 when a refresh token is used as an access token", async () => {
    const { refreshToken } = await registerUser(api());
    const response = await meWithHeader(`Bearer ${refreshToken}`);

    expect(response.status).toBe(401);
  });

  it("returns 401 for a correctly signed token with an invalid payload", async () => {
    const response = await meWithHeader(`Bearer ${validTokenWithClaims({ sub: "1", type: "access" })}`);

    expect(response.status).toBe(401);
  });

  it("accepts a valid token and sets req.user to the token owner", async () => {
    const { user, accessToken } = await registerUser(api());
    const response = await meWithHeader(`Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(parseBody(UserProfileSchema, response).id).toBe(user.id);
  });

  it("treats the Bearer scheme case-insensitively", async () => {
    const { accessToken } = await registerUser(api());
    const response = await meWithHeader(`bearer ${accessToken}`);

    expect(response.status).toBe(200);
  });

  it("passes req.user to controllers that write data", async () => {
    const { user, accessToken } = await registerUser(api());
    const response = await api()("POST", "/announcements", {
      token: accessToken,
      body: announcementInput(),
    });

    expect(parseBody(AnnouncementSchema, response).user.id).toBe(user.id);
  });
});

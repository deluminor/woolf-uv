import { AUTH_RATE_LIMIT_MAX } from "../../src/constants/security.ts";
import type { ApiResponse } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

const TOO_MANY = { error: "Too many requests, please try again later" };
const LOGIN_BODY = { body: { username: "nobody_here", password: "secret123" } };

async function sequential(count: number, send: (index: number) => Promise<ApiResponse>): Promise<ApiResponse[]> {
  const responses: ApiResponse[] = [];

  for (let index = 0; index < count; index += 1) {
    responses.push(await send(index));
  }

  return responses;
}

describe("auth rate limiting", () => {
  it("is configured as 10 requests per 15 minutes", async () => {
    const response = await api()("POST", "/auth/login", LOGIN_BODY);

    expect(AUTH_RATE_LIMIT_MAX).toBe(10);
    expect(response.headers.get("ratelimit-policy")).toBe("10;w=900");
    expect(response.headers.get("ratelimit")).toBe("limit=10, remaining=9, reset=900");
  });

  it("allows 10 requests and answers the 11th with 429", async () => {
    const allowed = await sequential(10, () => api()("POST", "/auth/login", LOGIN_BODY));
    const blocked = await api()("POST", "/auth/login", LOGIN_BODY);

    expect(allowed.map((response) => response.status)).toEqual(Array(10).fill(401));
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual(TOO_MANY);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("shares one counter across every auth route", async () => {
    const routes: Array<[string, string]> = [
      ["POST", "/auth/register"],
      ["POST", "/auth/login"],
      ["POST", "/auth/refresh"],
      ["POST", "/auth/logout"],
      ["GET", "/auth/me"],
    ];

    await sequential(10, (index) => {
      const [method, path] = routes[index % routes.length] ?? ["GET", "/auth/me"];
      return api()(method, path, method === "POST" ? { body: {} } : {});
    });

    const blocked = await api()("GET", "/auth/me");

    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual(TOO_MANY);
  });

  it("does not limit non-auth routes", async () => {
    const responses = await sequential(15, () => api()("GET", "/announcements"));

    expect(responses.every((response) => response.status === 200)).toBe(true);
    expect(responses.at(-1)?.headers.get("ratelimit")).toBeNull();
  });
});

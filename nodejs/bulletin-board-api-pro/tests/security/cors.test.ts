import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

const ALLOWED = "http://allowed.example";
const DISALLOWED = "http://evil.example";

describe("CORS", () => {
  it("allows an origin listed in ALLOWED_ORIGINS", async () => {
    const response = await api()("GET", "/announcements", { headers: { origin: ALLOWED } });

    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(ALLOWED);
    expect(response.headers.get("vary")).toMatch(/Origin/);
    expect(response.headers.get("access-control-expose-headers")).toMatch(/X-Request-Id/);
  });

  it("answers a preflight from an allowed origin", async () => {
    const response = await api()("OPTIONS", "/announcements/1", {
      headers: {
        origin: ALLOWED,
        "access-control-request-method": "PATCH",
        "access-control-request-headers": "authorization,content-type",
      },
    });

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(ALLOWED);
    expect(response.headers.get("access-control-allow-methods")).toMatch(/PATCH/);
    expect(response.headers.get("access-control-allow-headers")).toBe("authorization,content-type");
  });

  it("rejects a disallowed origin with 403 and no CORS headers", async () => {
    const response = await api()("GET", "/announcements", { headers: { origin: DISALLOWED } });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: "Not allowed by CORS" });
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("rejects a disallowed preflight and write request", async () => {
    const preflight = await api()("OPTIONS", "/auth/login", {
      headers: { origin: DISALLOWED, "access-control-request-method": "POST" },
    });
    const login = await api()("POST", "/auth/login", {
      headers: { origin: DISALLOWED },
      body: { username: "someone", password: "secret123" },
    });

    expect(preflight.status).toBe(403);
    expect(login.status).toBe(403);
    expect(login.body).toEqual({ error: "Not allowed by CORS" });
  });

  it("serves requests without an Origin header (curl, server-to-server)", async () => {
    const response = await api()("GET", "/announcements");

    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("allows same-origin browser requests such as Swagger UI", async () => {
    const sameOrigin = new URL(api.baseUrl()).origin;
    const response = await api()("POST", "/announcements", { headers: { origin: sameOrigin }, body: {} });

    expect(response.status).toBe(401);
  });
});

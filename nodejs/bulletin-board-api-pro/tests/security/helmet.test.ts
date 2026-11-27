import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

const PATHS = ["/announcements", "/does-not-exist", "/api-docs/", "/auth/me"];

describe("helmet security headers", () => {
  for (const path of PATHS) {
    it(`sets secure headers on GET ${path}`, async () => {
      const { headers } = await api()("GET", path);

      expect(headers.get("x-content-type-options")).toBe("nosniff");
      expect(headers.get("x-frame-options")).toBe("SAMEORIGIN");
      expect(headers.get("strict-transport-security")).toMatch(/max-age=\d+/);
      expect(headers.get("cross-origin-opener-policy")).toBe("same-origin");
      expect(headers.get("referrer-policy")).toBe("no-referrer");
      expect(headers.get("content-security-policy")).toMatch(/default-src 'self'/);
      expect(headers.get("x-powered-by")).toBeNull();
    });
  }

  it("keeps Swagger UI working under the CSP", async () => {
    const page = await api()("GET", "/api-docs/");
    const script = await api()("GET", "/api-docs/swagger-ui-init.js");
    const csp = page.headers.get("content-security-policy") ?? "";

    expect(page.status).toBe(200);
    expect(page.text).toMatch(/<script src="\.\/swagger-ui-init\.js">/);
    expect(page.text).not.toMatch(/<script>/);
    expect(script.status).toBe(200);
    expect(csp).toMatch(/script-src 'self'/);
    expect(csp).toMatch(/style-src 'self' https: 'unsafe-inline'/);
    expect(csp).not.toMatch(/upgrade-insecure-requests/);
  });
});

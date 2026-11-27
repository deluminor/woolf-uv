import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generateOpenApiDocument } from "../src/openapi.ts";
import { setupTestServer } from "./helpers/setup.ts";

const api = setupTestServer();
const document = generateOpenApiDocument();

const HTTP_METHODS = ["get", "post", "put", "patch", "delete"] as const;

const PUBLIC_OPERATIONS = [
  "POST /auth/register",
  "POST /auth/login",
  "POST /auth/refresh",
  "GET /announcements",
  "GET /announcements/{id}",
];

const PROTECTED_OPERATIONS = [
  "POST /auth/logout",
  "GET /auth/me",
  "POST /announcements",
  "PATCH /announcements/{id}",
  "DELETE /announcements/{id}",
];

interface DocumentedOperation {
  key: string;
  secured: boolean;
}

function documentedOperations(): DocumentedOperation[] {
  return Object.entries(document.paths ?? {}).flatMap(([path, item]) =>
    HTTP_METHODS.flatMap((method) => {
      const operation = item[method];

      if (!operation) return [];

      const secured = (operation.security ?? []).some(
        (requirement) => "bearerAuth" in requirement,
      );

      return [{ key: `${method.toUpperCase()} ${path}`, secured }];
    }),
  );
}

describe("OpenAPI documentation", () => {
  it("documents every auth and announcement route", () => {
    const keys = documentedOperations()
      .map((operation) => operation.key)
      .sort();

    assert.deepEqual(
      keys,
      [...PUBLIC_OPERATIONS, ...PROTECTED_OPERATIONS].sort(),
    );
  });

  it("registers the bearerAuth security scheme", () => {
    assert.deepEqual(document.components?.securitySchemes?.bearerAuth, {
      type: "http",
      scheme: "bearer",
      bearerFormat: "JWT",
    });
  });

  it("marks exactly the protected routes with bearerAuth", () => {
    const secured = documentedOperations()
      .filter((operation) => operation.secured)
      .map((operation) => operation.key)
      .sort();

    assert.deepEqual(secured, [...PROTECTED_OPERATIONS].sort());
  });

  it("serves Swagger UI at /api-docs", async () => {
    const response = await api()("GET", "/api-docs/");

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /text\/html/);
    assert.match(response.text, /swagger-ui/i);
  });

  it("returns JSON 404 for unknown routes", async () => {
    const response = await api()("GET", "/does-not-exist");

    assert.equal(response.status, 404);
    assert.deepEqual(response.body, { error: "Not found" });
  });
});

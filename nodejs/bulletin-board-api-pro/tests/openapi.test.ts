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

    expect(keys).toEqual([...PUBLIC_OPERATIONS, ...PROTECTED_OPERATIONS].sort());
  });

  it("uses a relative server URL so Try it out stays same-origin on any host", () => {
    expect(document.servers).toEqual([{ url: "/" }]);
  });

  it("registers the bearerAuth security scheme", () => {
    expect(document.components?.securitySchemes?.bearerAuth).toEqual({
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

    expect(secured).toEqual([...PROTECTED_OPERATIONS].sort());
  });

  for (const [method, path] of [["post", "/announcements"], ["patch", "/announcements/{id}"]] as const) {
    it(`documents JSON and multipart/form-data bodies with a binary photo for ${method.toUpperCase()} ${path}`, () => {
      const content = document.paths?.[path]?.[method]?.requestBody;
      const multipart = content && "content" in content ? content.content["multipart/form-data"] : undefined;
      const schemaRef = multipart?.schema && "$ref" in multipart.schema ? multipart.schema.$ref : "";
      const schemaName = schemaRef.split("/").at(-1) ?? "";
      const schema = document.components?.schemas?.[schemaName];
      const photo = schema && "properties" in schema ? schema.properties?.photo : undefined;

      expect(content && "content" in content ? Object.keys(content.content).sort() : []).toEqual([
        "application/json",
        "multipart/form-data",
      ]);
      expect(photo).toMatchObject({ type: "string", format: "binary" });
      expect(schema && "required" in schema ? schema.required : []).not.toContain("photo");
    });
  }

  it("documents imageUrl as a nullable string on Announcement", () => {
    const schema = document.components?.schemas?.Announcement;
    const imageUrl = schema && "properties" in schema ? schema.properties?.imageUrl : undefined;

    expect(imageUrl).toMatchObject({ type: "string", nullable: true });
  });

  it("documents the 429 response on every auth route", () => {
    const authOperations = documentedOperations().filter((operation) => operation.key.includes("/auth/"));

    expect(authOperations).toHaveLength(5);

    for (const { key } of authOperations) {
      const [verb = "", path = ""] = key.split(" ");
      const method = HTTP_METHODS.find((candidate) => candidate === verb.toLowerCase());
      const operation = method ? document.paths?.[path]?.[method] : undefined;

      expect(operation?.responses?.["429"]).toBeDefined();
    }
  });

  it("serves Swagger UI at /api-docs", async () => {
    const response = await api()("GET", "/api-docs/");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type") ?? "").toMatch(/text\/html/);
    expect(response.text).toMatch(/swagger-ui/i);
  });

  it("returns JSON 404 for unknown routes", async () => {
    const response = await api()("GET", "/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: "Not found" });
  });
});

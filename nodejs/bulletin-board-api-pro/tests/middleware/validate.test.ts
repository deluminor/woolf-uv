import { AnnouncementListSchema, ValidationErrorSchema } from "../../src/docs/schemas.ts";
import { keysOf, parseBody, type ApiResponse } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

function assertValidationError(response: ApiResponse, location: string): string[] {
  const body = parseBody(ValidationErrorSchema, response);
  const messages = body.details[location] ?? [];

  expect(response.status).toBe(400);
  expect(body.error).toBe("Validation failed");
  expect(keysOf(body.details)).toEqual([location]);
  expect(messages.length).toBeGreaterThan(0);

  return messages;
}

describe("validateBody", () => {
  it("returns 400 with details for every invalid body field", async () => {
    const response = await api()("POST", "/auth/register", { body: {} });
    const messages = assertValidationError(response, "body");
    const fields = messages.map((message) => message.split(":")[0]).sort();

    expect(fields).toEqual(["email", "name", "password", "username"]);
  });

  it("returns 400 for malformed JSON", async () => {
    const response = await api()("POST", "/auth/register", { rawBody: "{ not json" });

    expect(assertValidationError(response, "body")).toEqual(["Invalid JSON format in request body"]);
  });

  it("returns 400 when the body is not an object", async () => {
    const response = await api()("POST", "/auth/login", { rawBody: "[]" });

    assertValidationError(response, "body");
  });
});

describe("validateParams", () => {
  for (const id of ["abc", "0", "-1", "1.5", "99999999999", "%201", "0x1", "1e0", "+1"]) {
    it(`returns 400 for id "${id}"`, async () => {
      const response = await api()("GET", `/announcements/${id}`);

      expect(assertValidationError(response, "params")[0] ?? "").toMatch(/^id:/);
    });
  }
});

describe("validateQuery", () => {
  const invalidQueries = ["sort=random", "page=0", "page=-1", "page=abc", "page=1.5", "page=1&page=2"];

  for (const query of invalidQueries) {
    it(`returns 400 for "${query}"`, async () => {
      const response = await api()("GET", `/announcements?${query}`);

      assertValidationError(response, "query");
    });
  }

  it("applies defaults and coerces values for the controller", async () => {
    const defaults = parseBody(AnnouncementListSchema, await api()("GET", "/announcements"));
    const second = parseBody(AnnouncementListSchema, await api()("GET", "/announcements?page=2"));

    expect(defaults.pagination.page).toBe(1);
    expect(second.pagination.page).toBe(2);
  });
});

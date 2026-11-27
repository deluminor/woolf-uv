import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AnnouncementListSchema, ValidationErrorSchema } from "../../src/docs/schemas.ts";
import { keysOf, parseBody, type ApiResponse } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

function assertValidationError(response: ApiResponse, location: string): string[] {
  const body = parseBody(ValidationErrorSchema, response);
  const messages = body.details[location] ?? [];

  assert.equal(response.status, 400);
  assert.equal(body.error, "Validation failed");
  assert.deepEqual(keysOf(body.details), [location]);
  assert.ok(messages.length > 0);

  return messages;
}

describe("validateBody", () => {
  it("returns 400 with details for every invalid body field", async () => {
    const response = await api()("POST", "/auth/register", { body: {} });
    const messages = assertValidationError(response, "body");
    const fields = messages.map((message) => message.split(":")[0]).sort();

    assert.deepEqual(fields, ["email", "name", "password", "username"]);
  });

  it("returns 400 for malformed JSON", async () => {
    const response = await api()("POST", "/auth/register", { rawBody: "{ not json" });

    assert.deepEqual(assertValidationError(response, "body"), ["Invalid JSON format in request body"]);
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

      assert.match(assertValidationError(response, "params")[0] ?? "", /^id:/);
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

    assert.equal(defaults.pagination.page, 1);
    assert.equal(second.pagination.page, 2);
  });
});

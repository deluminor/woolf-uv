import assert from "node:assert/strict";
import { describe, it } from "node:test";
import prisma from "../../prisma/client.ts";
import { AnnouncementSchema, ValidationErrorSchema } from "../../src/docs/schemas.ts";
import { announcementInput, registerUser } from "../helpers/factories.ts";
import { parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

describe("POST /announcements", () => {
  it("returns 401 without an access token", async () => {
    const response = await api()("POST", "/announcements", { body: announcementInput() });

    assert.equal(response.status, 401);
    assert.equal(await prisma.announcement.count(), 0);
  });

  it("returns 401 with an invalid access token", async () => {
    const response = await api()("POST", "/announcements", {
      token: "invalid.token.value",
      body: announcementInput(),
    });

    assert.equal(response.status, 401);
  });

  it("creates the announcement for the token owner and returns 201 with the author", async () => {
    const author = await registerUser(api());
    const input = announcementInput();
    const response = await api()("POST", "/announcements", { token: author.accessToken, body: input });
    const created = parseBody(AnnouncementSchema, response);
    const stored = await prisma.announcement.findUniqueOrThrow({ where: { id: created.id } });

    assert.equal(response.status, 201);
    assert.deepEqual(
      { title: created.title, description: created.description, price: created.price, category: created.category },
      input,
    );
    assert.deepEqual(created.user, author.user);
    assert.equal(stored.userId, author.user.id);
  });

  it("ignores a userId sent in the body and uses the token owner", async () => {
    const victim = await registerUser(api());
    const author = await registerUser(api());
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      body: { ...announcementInput(), userId: victim.user.id },
    });
    const created = parseBody(AnnouncementSchema, response);

    assert.equal(response.status, 201);
    assert.equal(created.user.id, author.user.id);
  });

  it("accepts boundary values", async () => {
    const author = await registerUser(api());
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      body: announcementInput({ title: "a".repeat(5), description: "b".repeat(10), price: 0.01 }),
    });
    const longTitle = await api()("POST", "/announcements", {
      token: author.accessToken,
      body: announcementInput({ title: "a".repeat(50) }),
    });

    assert.equal(response.status, 201);
    assert.equal(longTitle.status, 201);
  });

  const invalidCases: Array<[string, Record<string, unknown>, string]> = [
    ["title shorter than 5", { title: "abcd" }, "title"],
    ["title longer than 50", { title: "a".repeat(51) }, "title"],
    ["title missing", { title: undefined }, "title"],
    ["description shorter than 10", { description: "too short" }, "description"],
    ["description missing", { description: undefined }, "description"],
    ["price equal to 0", { price: 0 }, "price"],
    ["negative price", { price: -1 }, "price"],
    ["price as a string", { price: "8000" }, "price"],
    ["price missing", { price: undefined }, "price"],
    ["unknown category", { category: "car" }, "category"],
    ["category missing", { category: undefined }, "category"],
  ];

  for (const [label, overrides, field] of invalidCases) {
    it(`returns 400 when ${label}`, async () => {
      const author = await registerUser(api());
      const response = await api()("POST", "/announcements", {
        token: author.accessToken,
        body: { ...announcementInput(), ...overrides },
      });
      const body = parseBody(ValidationErrorSchema, response);

      assert.equal(response.status, 400);
      assert.ok(body.details.body?.some((message) => message.startsWith(`${field}:`)));
      assert.equal(await prisma.announcement.count(), 0);
    });
  }
});

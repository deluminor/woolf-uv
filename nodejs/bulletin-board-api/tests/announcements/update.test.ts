import assert from "node:assert/strict";
import { describe, it } from "node:test";
import prisma from "../../prisma/client.ts";
import { AnnouncementSchema, ValidationErrorSchema } from "../../src/docs/schemas.ts";
import { announcementInput, registerUser, type RegisteredUser } from "../helpers/factories.ts";
import { parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

async function createOwned(author: RegisteredUser) {
  const response = await api()("POST", "/announcements", {
    token: author.accessToken,
    body: announcementInput(),
  });

  return parseBody(AnnouncementSchema, response);
}

describe("PATCH /announcements/:id", () => {
  it("returns 401 without an access token", async () => {
    const author = await registerUser(api());
    const created = await createOwned(author);
    const response = await api()("PATCH", `/announcements/${created.id}`, { body: { price: 1 } });

    assert.equal(response.status, 401);
  });

  it("updates only the provided fields", async () => {
    const author = await registerUser(api());
    const created = await createOwned(author);
    const response = await api()("PATCH", `/announcements/${created.id}`, {
      token: author.accessToken,
      body: { price: 6500 },
    });
    const updated = parseBody(AnnouncementSchema, response);

    assert.equal(response.status, 200);
    assert.equal(updated.price, 6500);
    assert.equal(updated.title, created.title);
    assert.equal(updated.description, created.description);
    assert.equal(updated.category, created.category);
    assert.deepEqual(updated.user, author.user);
  });

  it("rejects an empty object", async () => {
    const author = await registerUser(api());
    const created = await createOwned(author);
    const response = await api()("PATCH", `/announcements/${created.id}`, {
      token: author.accessToken,
      body: {},
    });

    assert.equal(response.status, 400);
    assert.deepEqual(parseBody(ValidationErrorSchema, response).details, {
      body: ["At least one field must be provided"],
    });
  });

  it("rejects a body with only unknown fields", async () => {
    const author = await registerUser(api());
    const created = await createOwned(author);
    const response = await api()("PATCH", `/announcements/${created.id}`, {
      token: author.accessToken,
      body: { userId: 999 },
    });

    assert.equal(response.status, 400);
  });

  it("validates provided fields with the create rules", async () => {
    const author = await registerUser(api());
    const created = await createOwned(author);
    const response = await api()("PATCH", `/announcements/${created.id}`, {
      token: author.accessToken,
      body: { title: "abc", price: 0 },
    });
    const fields = (parseBody(ValidationErrorSchema, response).details.body ?? [])
      .map((message) => message.split(":")[0])
      .sort();

    assert.equal(response.status, 400);
    assert.deepEqual(fields, ["price", "title"]);
  });

  it("updates updatedAt automatically and keeps createdAt", async () => {
    const author = await registerUser(api());
    const created = await createOwned(author);
    const past = new Date("2020-01-01T00:00:00.000Z");

    await prisma.announcement.update({
      where: { id: created.id },
      data: { createdAt: past, updatedAt: past },
    });

    const response = await api()("PATCH", `/announcements/${created.id}`, {
      token: author.accessToken,
      body: { title: "Продам велосипед терміново" },
    });
    const updated = parseBody(AnnouncementSchema, response);

    assert.equal(updated.createdAt, past.toISOString());
    assert.ok(new Date(updated.updatedAt).getTime() > past.getTime());
  });

  it("returns 404 for an id that does not exist", async () => {
    const author = await registerUser(api());
    const response = await api()("PATCH", "/announcements/999", {
      token: author.accessToken,
      body: { price: 1 },
    });

    assert.equal(response.status, 404);
  });
});

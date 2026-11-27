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

    expect(response.status).toBe(401);
  });

  it("updates only the provided fields", async () => {
    const author = await registerUser(api());
    const created = await createOwned(author);
    const response = await api()("PATCH", `/announcements/${created.id}`, {
      token: author.accessToken,
      body: { price: 6500 },
    });
    const updated = parseBody(AnnouncementSchema, response);

    expect(response.status).toBe(200);
    expect(updated.price).toBe(6500);
    expect(updated.title).toBe(created.title);
    expect(updated.description).toBe(created.description);
    expect(updated.category).toBe(created.category);
    expect(updated.user).toEqual(author.user);
  });

  it("rejects an empty object", async () => {
    const author = await registerUser(api());
    const created = await createOwned(author);
    const response = await api()("PATCH", `/announcements/${created.id}`, {
      token: author.accessToken,
      body: {},
    });

    expect(response.status).toBe(400);
    expect(parseBody(ValidationErrorSchema, response).details).toEqual({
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

    expect(response.status).toBe(400);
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

    expect(response.status).toBe(400);
    expect(fields).toEqual(["price", "title"]);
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

    expect(updated.createdAt).toBe(past.toISOString());
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThan(past.getTime());
  });

  it("returns 404 for an id that does not exist", async () => {
    const author = await registerUser(api());
    const response = await api()("PATCH", "/announcements/999", {
      token: author.accessToken,
      body: { price: 1 },
    });

    expect(response.status).toBe(404);
  });
});

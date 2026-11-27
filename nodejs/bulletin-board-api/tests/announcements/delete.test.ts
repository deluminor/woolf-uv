import assert from "node:assert/strict";
import { describe, it } from "node:test";
import prisma from "../../prisma/client.ts";
import { AnnouncementSchema } from "../../src/docs/schemas.ts";
import { announcementInput, registerUser } from "../helpers/factories.ts";
import { parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

describe("DELETE /announcements/:id", () => {
  it("returns 401 without an access token", async () => {
    const author = await registerUser(api());
    const created = parseBody(
      AnnouncementSchema,
      await api()("POST", "/announcements", { token: author.accessToken, body: announcementInput() }),
    );
    const response = await api()("DELETE", `/announcements/${created.id}`);

    assert.equal(response.status, 401);
    assert.equal(await prisma.announcement.count(), 1);
  });

  it("deletes the owner's announcement and returns 204 without a body", async () => {
    const author = await registerUser(api());
    const created = parseBody(
      AnnouncementSchema,
      await api()("POST", "/announcements", { token: author.accessToken, body: announcementInput() }),
    );
    const response = await api()("DELETE", `/announcements/${created.id}`, { token: author.accessToken });

    assert.equal(response.status, 204);
    assert.equal(response.text, "");
    assert.equal(response.headers.get("content-type"), null);
    assert.equal(await prisma.announcement.count(), 0);
    assert.equal((await api()("GET", `/announcements/${created.id}`)).status, 404);
  });

  it("returns 404 for an id that does not exist", async () => {
    const author = await registerUser(api());
    const response = await api()("DELETE", "/announcements/999", { token: author.accessToken });

    assert.equal(response.status, 404);
  });
});

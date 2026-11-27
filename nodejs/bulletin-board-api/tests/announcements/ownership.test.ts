import assert from "node:assert/strict";
import { describe, it } from "node:test";
import prisma from "../../prisma/client.ts";
import { AnnouncementSchema, ErrorSchema } from "../../src/docs/schemas.ts";
import { announcementInput, registerUser } from "../helpers/factories.ts";
import { parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

async function setupForeignAnnouncement() {
  const owner = await registerUser(api());
  const intruder = await registerUser(api());
  const announcement = parseBody(
    AnnouncementSchema,
    await api()("POST", "/announcements", { token: owner.accessToken, body: announcementInput() }),
  );

  return { owner, intruder, announcement };
}

describe("ownership", () => {
  it("returns 403 when updating someone else's announcement and leaves it unchanged", async () => {
    const { intruder, announcement } = await setupForeignAnnouncement();
    const response = await api()("PATCH", `/announcements/${announcement.id}`, {
      token: intruder.accessToken,
      body: { price: 1 },
    });
    const stored = await prisma.announcement.findUniqueOrThrow({ where: { id: announcement.id } });

    assert.equal(response.status, 403);
    assert.deepEqual(parseBody(ErrorSchema, response), { error: "Access denied" });
    assert.equal(stored.price, announcement.price);
  });

  it("returns 403 when deleting someone else's announcement and keeps it", async () => {
    const { intruder, announcement } = await setupForeignAnnouncement();
    const response = await api()("DELETE", `/announcements/${announcement.id}`, {
      token: intruder.accessToken,
    });

    assert.equal(response.status, 403);
    assert.deepEqual(parseBody(ErrorSchema, response), { error: "Access denied" });
    assert.equal(await prisma.announcement.count({ where: { id: announcement.id } }), 1);
  });

  it("still lets the owner update and delete", async () => {
    const { owner, announcement } = await setupForeignAnnouncement();
    const path = `/announcements/${announcement.id}`;

    assert.equal((await api()("PATCH", path, { token: owner.accessToken, body: { price: 1 } })).status, 200);
    assert.equal((await api()("DELETE", path, { token: owner.accessToken })).status, 204);
  });

  it("checks existence before ownership", async () => {
    const { intruder } = await setupForeignAnnouncement();
    const response = await api()("DELETE", "/announcements/999", { token: intruder.accessToken });

    assert.equal(response.status, 404);
  });
});

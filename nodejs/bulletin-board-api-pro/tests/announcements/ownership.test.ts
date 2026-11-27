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

    expect(response.status).toBe(403);
    expect(parseBody(ErrorSchema, response)).toEqual({ error: "Access denied" });
    expect(stored.price).toBe(announcement.price);
  });

  it("returns 403 when deleting someone else's announcement and keeps it", async () => {
    const { intruder, announcement } = await setupForeignAnnouncement();
    const response = await api()("DELETE", `/announcements/${announcement.id}`, {
      token: intruder.accessToken,
    });

    expect(response.status).toBe(403);
    expect(parseBody(ErrorSchema, response)).toEqual({ error: "Access denied" });
    expect(await prisma.announcement.count({ where: { id: announcement.id } })).toBe(1);
  });

  it("still lets the owner update and delete", async () => {
    const { owner, announcement } = await setupForeignAnnouncement();
    const path = `/announcements/${announcement.id}`;

    expect((await api()("PATCH", path, { token: owner.accessToken, body: { price: 1 } })).status).toBe(200);
    expect((await api()("DELETE", path, { token: owner.accessToken })).status).toBe(204);
  });

  it("checks existence before ownership", async () => {
    const { intruder } = await setupForeignAnnouncement();
    const response = await api()("DELETE", "/announcements/999", { token: intruder.accessToken });

    expect(response.status).toBe(404);
  });
});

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

    expect(response.status).toBe(401);
    expect(await prisma.announcement.count()).toBe(1);
  });

  it("deletes the owner's announcement and returns 204 without a body", async () => {
    const author = await registerUser(api());
    const created = parseBody(
      AnnouncementSchema,
      await api()("POST", "/announcements", { token: author.accessToken, body: announcementInput() }),
    );
    const response = await api()("DELETE", `/announcements/${created.id}`, { token: author.accessToken });

    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    expect(response.headers.get("content-type")).toBe(null);
    expect(await prisma.announcement.count()).toBe(0);
    expect((await api()("GET", `/announcements/${created.id}`)).status).toBe(404);
  });

  it("returns 404 for an id that does not exist", async () => {
    const author = await registerUser(api());
    const response = await api()("DELETE", "/announcements/999", { token: author.accessToken });

    expect(response.status).toBe(404);
  });
});

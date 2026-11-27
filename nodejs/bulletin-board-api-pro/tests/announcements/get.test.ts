import { AnnouncementSchema, ErrorSchema } from "../../src/docs/schemas.ts";
import { announcementInput, registerUser } from "../helpers/factories.ts";
import { parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

describe("GET /announcements/:id", () => {
  it("returns one announcement with its author, without authentication", async () => {
    const author = await registerUser(api());
    const created = parseBody(
      AnnouncementSchema,
      await api()("POST", "/announcements", { token: author.accessToken, body: announcementInput() }),
    );

    const response = await api()("GET", `/announcements/${created.id}`);

    expect(response.status).toBe(200);
    expect(parseBody(AnnouncementSchema, response)).toEqual(created);
    expect(created.user).toEqual(author.user);
    expect(response.text).not.toMatch(/password/i);
  });

  it("returns 404 for an id that does not exist", async () => {
    const response = await api()("GET", "/announcements/999");

    expect(response.status).toBe(404);
    expect(parseBody(ErrorSchema, response)).toEqual({ error: "Announcement not found" });
  });
});

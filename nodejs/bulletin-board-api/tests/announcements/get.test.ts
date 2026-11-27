import assert from "node:assert/strict";
import { describe, it } from "node:test";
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

    assert.equal(response.status, 200);
    assert.deepEqual(parseBody(AnnouncementSchema, response), created);
    assert.deepEqual(created.user, author.user);
    assert.doesNotMatch(response.text, /password/i);
  });

  it("returns 404 for an id that does not exist", async () => {
    const response = await api()("GET", "/announcements/999");

    assert.equal(response.status, 404);
    assert.deepEqual(parseBody(ErrorSchema, response), { error: "Announcement not found" });
  });
});

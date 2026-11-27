import { existsSync } from "node:fs";
import prisma from "../../prisma/client.ts";
import { announcementInput, registerUser } from "../helpers/factories.ts";
import { setupTestServer } from "../helpers/setup.ts";
import { announcementForm, listUploads, pngBlob } from "../helpers/uploads.ts";

vi.mock("../../src/clients/cloudinary.ts", () => ({ cloudinaryClient: null }));

const api = setupTestServer();

describe("photo upload without Cloudinary credentials", () => {
  it("returns 503, keeps no temp file and creates nothing", async () => {
    const author = await registerUser(api());
    const { title, description, price, category } = announcementInput();
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      form: announcementForm({ title, description, price: String(price), category }, { blob: pngBlob() }),
    });

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: "Image upload is not configured" });
    expect(await listUploads()).toEqual([]);
    expect(await prisma.announcement.count()).toBe(0);
    expect(existsSync("uploads/.gitkeep")).toBe(true);
  });

  it("still creates announcements without a photo", async () => {
    const author = await registerUser(api());
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      body: announcementInput(),
    });

    expect(response.status).toBe(201);
  });
});

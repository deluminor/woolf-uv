import prisma from "../../prisma/client.ts";
import { AnnouncementSchema } from "../../src/docs/schemas.ts";
import { announcementInput, registerUser, type RegisteredUser } from "../helpers/factories.ts";
import { parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";
import { announcementForm, FAKE_CLOUDINARY_URL, FAKE_PUBLIC_ID, listUploads, pngBlob } from "../helpers/uploads.ts";

const cloudinary = vi.hoisted(() => ({ upload: vi.fn(), destroy: vi.fn() }));

vi.mock("cloudinary", () => ({
  v2: { config: vi.fn(), uploader: { upload: cloudinary.upload, destroy: cloudinary.destroy } },
}));

const api = setupTestServer();

const SECOND_URL = "https://res.cloudinary.com/test-cloud/image/upload/v2/announcements/second.png";
const SECOND_PUBLIC_ID = "announcements/second";
const DESTROY_OPTIONS = { resource_type: "image" };

function photoForm(fields: Record<string, string> = {}): FormData {
  return announcementForm(fields, { blob: pngBlob() });
}

async function createWithPhoto(author: RegisteredUser): Promise<number> {
  const { title, description, price, category } = announcementInput();
  const response = await api()("POST", "/announcements", {
    token: author.accessToken,
    form: photoForm({ title, description, price: String(price), category }),
  });

  return parseBody(AnnouncementSchema, response).id;
}

beforeEach(() => {
  cloudinary.upload.mockReset();
  cloudinary.destroy.mockReset();
  cloudinary.upload
    .mockResolvedValueOnce({ secure_url: FAKE_CLOUDINARY_URL, public_id: FAKE_PUBLIC_ID })
    .mockResolvedValue({ secure_url: SECOND_URL, public_id: SECOND_PUBLIC_ID });
  cloudinary.destroy.mockResolvedValue({ result: "ok" });
});

afterEach(async () => {
  await vi.waitFor(async () => {
    expect(await listUploads()).toEqual([]);
  });
});

describe("Cloudinary cleanup of replaced and deleted photos", () => {
  it("deletes the previous image after a photo is replaced", async () => {
    const author = await registerUser(api());
    const id = await createWithPhoto(author);
    const response = await api()("PATCH", `/announcements/${id}`, { token: author.accessToken, form: photoForm() });
    const stored = await prisma.announcement.findUniqueOrThrow({ where: { id } });

    expect(response.status).toBe(200);
    expect(stored.imageUrl).toBe(SECOND_URL);
    expect(cloudinary.destroy).toHaveBeenCalledExactlyOnceWith(FAKE_PUBLIC_ID, DESTROY_OPTIONS);
  });

  it("keeps the image when only text fields change", async () => {
    const author = await registerUser(api());
    const id = await createWithPhoto(author);
    const response = await api()("PATCH", `/announcements/${id}`, {
      token: author.accessToken,
      body: { price: 100 },
    });

    expect(response.status).toBe(200);
    expect(cloudinary.destroy).not.toHaveBeenCalled();
  });

  it("deletes the image together with the announcement", async () => {
    const author = await registerUser(api());
    const id = await createWithPhoto(author);
    const response = await api()("DELETE", `/announcements/${id}`, { token: author.accessToken });

    expect(response.status).toBe(204);
    expect(await prisma.announcement.count()).toBe(0);
    expect(cloudinary.destroy).toHaveBeenCalledExactlyOnceWith(FAKE_PUBLIC_ID, DESTROY_OPTIONS);
  });

  it("does not call Cloudinary when a deleted announcement has no image", async () => {
    const author = await registerUser(api());
    const created = await api()("POST", "/announcements", { token: author.accessToken, body: announcementInput() });
    const { id } = parseBody(AnnouncementSchema, created);

    expect((await api()("DELETE", `/announcements/${id}`, { token: author.accessToken })).status).toBe(204);
    expect(cloudinary.destroy).not.toHaveBeenCalled();
  });

  it("never fails the request when Cloudinary cannot delete the old image", async () => {
    cloudinary.destroy.mockRejectedValue(new Error("Cloudinary is down"));

    const author = await registerUser(api());
    const id = await createWithPhoto(author);
    const patched = await api()("PATCH", `/announcements/${id}`, { token: author.accessToken, form: photoForm() });
    const deleted = await api()("DELETE", `/announcements/${id}`, { token: author.accessToken });

    expect(patched.status).toBe(200);
    expect(deleted.status).toBe(204);
    expect(cloudinary.destroy).toHaveBeenCalledTimes(2);
  });

  it("skips URLs that are not this cloud's announcement assets", async () => {
    const author = await registerUser(api());
    const id = await createWithPhoto(author);

    await prisma.announcement.update({ where: { id }, data: { imageUrl: "https://example.com/announcements/x.jpg" } });

    const response = await api()("DELETE", `/announcements/${id}`, { token: author.accessToken });

    expect(response.status).toBe(204);
    expect(cloudinary.destroy).not.toHaveBeenCalled();
  });
});

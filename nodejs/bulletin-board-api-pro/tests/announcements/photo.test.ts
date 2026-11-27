import { existsSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import prisma from "../../prisma/client.ts";
import { UPLOADS_DIR } from "../../src/constants/uploads.ts";
import { AnnouncementSchema, ErrorSchema, ValidationErrorSchema } from "../../src/docs/schemas.ts";
import { announcementInput, registerUser, type RegisteredUser } from "../helpers/factories.ts";
import { parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";
import {
  announcementForm,
  FAKE_CLOUDINARY_URL,
  FAKE_PUBLIC_ID,
  listUploads,
  pngBlob,
} from "../helpers/uploads.ts";

const cloudinary = vi.hoisted(() => ({ upload: vi.fn(), destroy: vi.fn() }));

vi.mock("cloudinary", () => ({
  v2: { config: vi.fn(), uploader: { upload: cloudinary.upload, destroy: cloudinary.destroy } },
}));

const api = setupTestServer();

const TEMP_NAME = /^[0-9a-f-]{36}\.png$/;

interface UploadObservation {
  path: string;
  existedDuringUpload: boolean;
}

let observations: UploadObservation[] = [];

function textFields(): Record<string, string> {
  const { title, description, price, category } = announcementInput();

  return { title, description, price: String(price), category };
}

async function expectUploadsEmpty(): Promise<void> {
  await vi.waitFor(async () => {
    expect(await listUploads()).toEqual([]);
  });
}

async function createWithPhoto(author: RegisteredUser): Promise<number> {
  const response = await api()("POST", "/announcements", {
    token: author.accessToken,
    form: announcementForm(textFields(), { blob: pngBlob() }),
  });

  return parseBody(AnnouncementSchema, response).id;
}

beforeEach(() => {
  observations = [];
  cloudinary.upload.mockReset();
  cloudinary.destroy.mockReset();
  cloudinary.upload.mockImplementation(async (path: string) => {
    observations.push({ path, existedDuringUpload: existsSync(path) });
    return { secure_url: FAKE_CLOUDINARY_URL, public_id: FAKE_PUBLIC_ID };
  });
});

afterEach(expectUploadsEmpty);

describe("POST /announcements with multipart/form-data", () => {
  it("stores the photo temporarily in uploads/, uploads it and persists only the URL", async () => {
    const author = await registerUser(api());
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      form: announcementForm(textFields(), { blob: pngBlob() }),
    });
    const created = parseBody(AnnouncementSchema, response);
    const stored = await prisma.announcement.findUniqueOrThrow({ where: { id: created.id } });
    const [observed] = observations;

    expect(response.status).toBe(201);
    expect(created.imageUrl).toBe(FAKE_CLOUDINARY_URL);
    expect(created.price).toBe(8000);
    expect(created.user).toEqual(author.user);
    expect(stored.imageUrl).toBe(FAKE_CLOUDINARY_URL);
    expect(observations).toHaveLength(1);
    expect(resolve(dirname(observed?.path ?? ""))).toBe(resolve(UPLOADS_DIR));
    expect(basename(observed?.path ?? "")).toMatch(TEMP_NAME);
    expect(observed?.existedDuringUpload).toBe(true);
    expect(existsSync(observed?.path ?? "")).toBe(false);
    expect(await listUploads()).toEqual([]);
  });

  it("creates an announcement without a photo (imageUrl is optional)", async () => {
    const author = await registerUser(api());
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      form: announcementForm(textFields()),
    });

    expect(response.status).toBe(201);
    expect(parseBody(AnnouncementSchema, response).imageUrl).toBeNull();
    expect(cloudinary.upload).not.toHaveBeenCalled();
  });

  it("still accepts JSON and returns imageUrl null", async () => {
    const author = await registerUser(api());
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      body: announcementInput(),
    });

    expect(response.status).toBe(201);
    expect(parseBody(AnnouncementSchema, response).imageUrl).toBeNull();
  });

  it("returns 502, removes the temp file and saves nothing when Cloudinary fails", async () => {
    cloudinary.upload.mockImplementation(async (path: string) => {
      observations.push({ path, existedDuringUpload: existsSync(path) });
      throw new Error("Cloudinary is down");
    });

    const author = await registerUser(api());
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      form: announcementForm(textFields(), { blob: pngBlob() }),
    });

    expect(response.status).toBe(502);
    expect(parseBody(ErrorSchema, response)).toEqual({ error: "Image upload failed" });
    expect(observations[0]?.existedDuringUpload).toBe(true);
    expect(existsSync(observations[0]?.path ?? "")).toBe(false);
    expect(await prisma.announcement.count()).toBe(0);
  });

  it("returns 400 for a non-image file without uploading", async () => {
    const author = await registerUser(api());
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      form: announcementForm(textFields(), { blob: new Blob(["hello"], { type: "text/plain" }), name: "a.txt" }),
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: "Only JPEG, PNG or WEBP images are allowed" });
    expect(cloudinary.upload).not.toHaveBeenCalled();
  });

  it("returns 400 for a file over 5 MB", async () => {
    const author = await registerUser(api());
    const oversized = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/png" });
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      form: announcementForm(textFields(), { blob: oversized }),
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: "File too large (max 5 MB)" });
    expect(cloudinary.upload).not.toHaveBeenCalled();
  });

  it("returns 400 for a file whose content is not an image even if declared as PNG", async () => {
    const author = await registerUser(api());
    const fakePng = new Blob(["definitely not a png"], { type: "image/png" });
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      form: announcementForm(textFields(), { blob: fakePng, name: "fake.png" }),
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: "Only JPEG, PNG or WEBP images are allowed" });
    expect(cloudinary.upload).not.toHaveBeenCalled();
    expect(await prisma.announcement.count()).toBe(0);
  });

  it("returns 400 for a file sent under another field name", async () => {
    const author = await registerUser(api());
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      form: announcementForm(textFields(), { blob: pngBlob(), field: "image" }),
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Unexpected file field, use "photo"' });
  });

  it("validates multipart text fields and cleans up the stored file", async () => {
    const author = await registerUser(api());
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      form: announcementForm({ ...textFields(), price: "abc" }, { blob: pngBlob() }),
    });
    const body = parseBody(ValidationErrorSchema, response);

    expect(response.status).toBe(400);
    expect(body.details.body?.some((message) => message.startsWith("price:"))).toBe(true);
    expect(cloudinary.upload).not.toHaveBeenCalled();
    expect(await prisma.announcement.count()).toBe(0);
  });

  it("returns 401 without a token and never writes a file", async () => {
    const response = await api()("POST", "/announcements", {
      form: announcementForm(textFields(), { blob: pngBlob() }),
    });

    expect(response.status).toBe(401);
    expect(await listUploads()).toEqual([]);
  });
});

describe("PATCH /announcements/:id with multipart/form-data", () => {
  it("replaces only the photo when a photo is the single field", async () => {
    const author = await registerUser(api());
    const created = await api()("POST", "/announcements", { token: author.accessToken, body: announcementInput() });
    const { id, title } = parseBody(AnnouncementSchema, created);
    const response = await api()("PATCH", `/announcements/${id}`, {
      token: author.accessToken,
      form: announcementForm({}, { blob: pngBlob() }),
    });
    const updated = parseBody(AnnouncementSchema, response);

    expect(response.status).toBe(200);
    expect(updated.imageUrl).toBe(FAKE_CLOUDINARY_URL);
    expect(updated.title).toBe(title);
    expect(existsSync(observations[0]?.path ?? "")).toBe(false);
  });

  it("updates text fields, coerces price and ignores blank fields sent by forms", async () => {
    const author = await registerUser(api());
    const id = await createWithPhoto(author);
    const response = await api()("PATCH", `/announcements/${id}`, {
      token: author.accessToken,
      form: announcementForm({ title: "", price: "9900.5" }),
    });
    const updated = parseBody(AnnouncementSchema, response);

    expect(response.status).toBe(200);
    expect(updated.price).toBe(9900.5);
    expect(updated.title).toBe(announcementInput().title);
    expect(updated.imageUrl).toBe(FAKE_CLOUDINARY_URL);
  });

  it("returns 400 when neither fields nor a photo are sent", async () => {
    const author = await registerUser(api());
    const id = await createWithPhoto(author);
    const response = await api()("PATCH", `/announcements/${id}`, {
      token: author.accessToken,
      form: announcementForm({ title: "" }),
    });

    expect(response.status).toBe(400);
    expect(parseBody(ValidationErrorSchema, response).details).toEqual({
      body: ["At least one field must be provided"],
    });
  });

  it("returns 403 for another user's announcement without uploading and removes the temp file", async () => {
    const owner = await registerUser(api());
    const intruder = await registerUser(api());
    const id = await createWithPhoto(owner);

    cloudinary.upload.mockClear();

    const response = await api()("PATCH", `/announcements/${id}`, {
      token: intruder.accessToken,
      form: announcementForm({}, { blob: pngBlob() }),
    });

    expect(response.status).toBe(403);
    expect(cloudinary.upload).not.toHaveBeenCalled();
    await expectUploadsEmpty();
  });

  it("returns 404 for a missing announcement and removes the temp file", async () => {
    const author = await registerUser(api());
    const response = await api()("PATCH", "/announcements/999999", {
      token: author.accessToken,
      form: announcementForm({}, { blob: pngBlob() }),
    });

    expect(response.status).toBe(404);
    await expectUploadsEmpty();
  });
});

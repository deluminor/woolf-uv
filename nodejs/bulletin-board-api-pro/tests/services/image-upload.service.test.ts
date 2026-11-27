import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isHttpError } from "http-errors";
import { UPLOADS_DIR } from "../../src/constants/uploads.ts";
import {
  discardUploadedImage,
  uploadAnnouncementImage,
} from "../../src/services/image-upload.service.ts";
import { FAKE_CLOUDINARY_URL, FAKE_PUBLIC_ID, listUploads } from "../helpers/uploads.ts";

const cloudinary = vi.hoisted(() => ({ upload: vi.fn(), destroy: vi.fn(), config: vi.fn() }));

vi.mock("cloudinary", () => ({
  v2: { config: cloudinary.config, uploader: { upload: cloudinary.upload, destroy: cloudinary.destroy } },
}));

const sdkConfigCalls = [...cloudinary.config.mock.calls];

async function tempUpload(): Promise<string> {
  const path = join(UPLOADS_DIR, `unit-${Date.now()}.png`);

  await writeFile(path, "fake image");
  return path;
}

describe("uploadAnnouncementImage", () => {
  beforeEach(() => {
    cloudinary.upload.mockReset();
    cloudinary.destroy.mockReset();
  });

  it("configures the SDK from the environment", () => {
    expect(sdkConfigCalls).toEqual([
      [{ cloud_name: "test-cloud", api_key: "test-key", api_secret: "test-secret", secure: true }],
    ]);
  });

  it("uploads the temp file to the announcements folder, then deletes it", async () => {
    const path = await tempUpload();
    let existedDuringUpload = false;

    cloudinary.upload.mockImplementation(async (uploadedPath: string) => {
      existedDuringUpload = existsSync(uploadedPath);
      return { secure_url: FAKE_CLOUDINARY_URL, public_id: FAKE_PUBLIC_ID };
    });

    await expect(uploadAnnouncementImage(path)).resolves.toEqual({
      url: FAKE_CLOUDINARY_URL,
      publicId: FAKE_PUBLIC_ID,
    });
    expect(cloudinary.upload).toHaveBeenCalledWith(path, { folder: "announcements", resource_type: "image" });
    expect(existedDuringUpload).toBe(true);
    expect(existsSync(path)).toBe(false);
  });

  it("deletes the temp file and throws 502 when Cloudinary fails", async () => {
    const path = await tempUpload();

    cloudinary.upload.mockRejectedValue(new Error("network down"));

    const error: unknown = await uploadAnnouncementImage(path).catch((caught: unknown) => caught);

    expect(isHttpError(error) && error.status).toBe(502);
    expect(isHttpError(error) && error.message).toBe("Image upload failed");
    expect(existsSync(path)).toBe(false);
    expect(await listUploads()).toEqual([]);
  });

  it("does not throw when the temp file is already gone", async () => {
    cloudinary.upload.mockResolvedValue({ secure_url: FAKE_CLOUDINARY_URL, public_id: FAKE_PUBLIC_ID });

    await expect(uploadAnnouncementImage(join(UPLOADS_DIR, "missing.png"))).resolves.toMatchObject({
      url: FAKE_CLOUDINARY_URL,
    });
  });
});

describe("discardUploadedImage", () => {
  it("destroys the asset and swallows Cloudinary errors", async () => {
    cloudinary.destroy.mockRejectedValueOnce(new Error("gone"));

    await expect(discardUploadedImage(FAKE_PUBLIC_ID)).resolves.toBeUndefined();
    expect(cloudinary.destroy).toHaveBeenCalledWith(FAKE_PUBLIC_ID, { resource_type: "image" });
  });
});

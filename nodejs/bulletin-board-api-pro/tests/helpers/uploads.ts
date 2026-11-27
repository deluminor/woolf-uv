import { readdir } from "node:fs/promises";
import { UPLOADS_DIR } from "../../src/constants/uploads.ts";

const KEEP_FILE = ".gitkeep";

const ONE_PIXEL_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

export const FAKE_CLOUDINARY_URL = "https://res.cloudinary.com/test-cloud/image/upload/v1/announcements/abc123.jpg";
export const FAKE_PUBLIC_ID = "announcements/abc123";

export async function listUploads(): Promise<string[]> {
  const entries = await readdir(UPLOADS_DIR);

  return entries.filter((entry) => entry !== KEEP_FILE);
}

export function pngBlob(): Blob {
  return new Blob([Buffer.from(ONE_PIXEL_PNG_BASE64, "base64")], { type: "image/png" });
}

export function announcementForm(fields: Record<string, string>, photo?: { blob: Blob; field?: string; name?: string }): FormData {
  const form = new FormData();

  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value);
  }

  if (photo) {
    form.append(photo.field ?? "photo", photo.blob, photo.name ?? "photo.png");
  }

  return form;
}

import { fileURLToPath } from "node:url";

const BYTES_PER_MB = 1024 * 1024;

export const UPLOADS_DIR = fileURLToPath(new URL("../../uploads/", import.meta.url));

export const PHOTO_FIELD = "photo";
export const MAX_PHOTO_SIZE_MB = 5;
export const MAX_PHOTO_SIZE_BYTES = MAX_PHOTO_SIZE_MB * BYTES_PER_MB;
export const MAX_MULTIPART_FIELDS = 10;
export const MAX_MULTIPART_FIELD_BYTES = 16 * 1024;

export const IMAGE_EXTENSION_BY_MIME: Readonly<Record<string, string>> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export const CLOUDINARY_FOLDER = "announcements";

export const MULTIPART_CONTENT_TYPE = "multipart/form-data";

export const IMAGE_HEADER_BYTES = 12;

export const CLOUDINARY_HOST = "res.cloudinary.com";

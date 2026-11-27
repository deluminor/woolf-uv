import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import createHttpError from "http-errors";
import multer from "multer";
import { ERROR_MESSAGE } from "../constants/errors.ts";
import {
  IMAGE_EXTENSION_BY_MIME,
  IMAGE_HEADER_BYTES,
  MAX_MULTIPART_FIELD_BYTES,
  MAX_MULTIPART_FIELDS,
  MAX_PHOTO_SIZE_BYTES,
  PHOTO_FIELD,
  UPLOADS_DIR,
} from "../constants/uploads.ts";
import { readFileHeader, removeTempFile } from "../services/temp-file.service.ts";
import { detectImageMime } from "../utils/image-signature.ts";

function extensionFor(mimetype: string): string | undefined {
  return Object.hasOwn(IMAGE_EXTENSION_BY_MIME, mimetype) ? IMAGE_EXTENSION_BY_MIME[mimetype] : undefined;
}

const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (_req, file, callback) => {
    callback(null, `${randomUUID()}${extensionFor(file.mimetype) ?? ""}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_PHOTO_SIZE_BYTES,
    files: 1,
    fields: MAX_MULTIPART_FIELDS,
    fieldSize: MAX_MULTIPART_FIELD_BYTES,
  },
  fileFilter: (_req, file, callback) => {
    if (!extensionFor(file.mimetype)) {
      callback(createHttpError(400, ERROR_MESSAGE.INVALID_IMAGE_TYPE));
      return;
    }

    callback(null, true);
  },
});

async function assertImageContent(path: string): Promise<void> {
  const detected = detectImageMime(await readFileHeader(path, IMAGE_HEADER_BYTES));

  if (!detected || !extensionFor(detected)) {
    throw createHttpError(400, ERROR_MESSAGE.INVALID_IMAGE_TYPE);
  }
}

interface MultipartParser {
  // Method syntax keeps parameters bivariant, so routes with typed params (e.g. { id: number }) can reuse multer's handler.
  parse(req: Request<unknown>, res: Response, next: NextFunction): void;
}

const photoParser: MultipartParser = { parse: upload.single(PHOTO_FIELD) };

export function uploadAnnouncementPhoto<P>(req: Request<P>, res: Response, next: NextFunction): void {
  res.once("close", () => {
    void removeTempFile(req.file?.path);
  });

  photoParser.parse(req, res, (error?: unknown) => {
    if (error || !req.file) {
      next(error);
      return;
    }

    assertImageContent(req.file.path).then(() => next(), next);
  });
}

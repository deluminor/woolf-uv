import createHttpError from "http-errors";
import { cloudinaryClient } from "../clients/cloudinary.ts";
import { env } from "../config/env.ts";
import { ERROR_MESSAGE } from "../constants/errors.ts";
import { LOG_EVENT } from "../constants/log-events.ts";
import { CLOUDINARY_FOLDER } from "../constants/uploads.ts";
import logger from "../logger.ts";
import { cloudinaryPublicIdFromUrl } from "../utils/cloudinary-public-id.ts";
import { removeTempFile } from "./temp-file.service.ts";

export interface UploadedImage {
  url: string;
  publicId: string;
}

async function uploadToCloudinary(filePath: string): Promise<UploadedImage> {
  if (!cloudinaryClient) {
    throw createHttpError(503, ERROR_MESSAGE.IMAGE_UPLOAD_NOT_CONFIGURED, { expose: true });
  }

  try {
    const result = await cloudinaryClient.uploader.upload(filePath, {
      folder: CLOUDINARY_FOLDER,
      resource_type: "image",
    });

    return { url: result.secure_url, publicId: result.public_id };
  } catch (error) {
    logger.error({ err: error, event: LOG_EVENT.PHOTO_UPLOAD_FAILED }, "Cloudinary upload failed");
    throw createHttpError(502, ERROR_MESSAGE.IMAGE_UPLOAD_FAILED, { expose: true });
  }
}

export async function uploadAnnouncementImage(filePath: string): Promise<UploadedImage> {
  try {
    return await uploadToCloudinary(filePath);
  } finally {
    await removeTempFile(filePath);
  }
}

export async function discardUploadedImage(publicId: string): Promise<void> {
  if (!cloudinaryClient) {
    return;
  }

  try {
    const { result } = await cloudinaryClient.uploader.destroy(publicId, { resource_type: "image" });

    logger.info({ event: LOG_EVENT.PHOTO_DELETED, publicId, result }, "Cloudinary image deleted");
  } catch (error) {
    logger.warn({ err: error, publicId, event: LOG_EVENT.PHOTO_DELETE_FAILED }, "Failed to delete Cloudinary image");
  }
}

export async function discardImageByUrl(imageUrl: string): Promise<void> {
  if (!cloudinaryClient || !env.CLOUDINARY_CLOUD_NAME) {
    return;
  }

  const publicId = cloudinaryPublicIdFromUrl(imageUrl, env.CLOUDINARY_CLOUD_NAME);

  if (!publicId) {
    logger.warn({ event: LOG_EVENT.PHOTO_DELETE_SKIPPED, imageUrl }, "Image URL is not an owned Cloudinary asset");
    return;
  }

  await discardUploadedImage(publicId);
}

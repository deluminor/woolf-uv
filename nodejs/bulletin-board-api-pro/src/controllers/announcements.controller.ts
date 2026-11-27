import type { Request, Response } from "express";
import createHttpError from "http-errors";
import type { Prisma } from "../../generated/prisma/client.ts";
import prisma from "../../prisma/client.ts";
import {
  ANNOUNCEMENTS_PER_PAGE,
  SORT_ORDER,
} from "../constants/announcements.ts";
import { ERROR_MESSAGE } from "../constants/errors.ts";
import { LOG_EVENT } from "../constants/log-events.ts";
import { ANNOUNCEMENT_SELECT } from "../constants/selects.ts";
import logger from "../logger.ts";
import { requireUser } from "../middleware/authenticate.ts";
import {
  discardImageByUrl,
  discardUploadedImage,
  uploadAnnouncementImage,
  type UploadedImage,
} from "../services/image-upload.service.ts";
import { escapeLikePattern } from "../utils/escape-like.ts";
import type {
  AnnouncementIdParams,
  CreateAnnouncementInput,
  ListAnnouncementsQuery,
  UpdateAnnouncementInput,
} from "../validators/announcements.validator.ts";

type RouteParams = Record<string, string>;

async function uploadPhotoIfPresent(
  file: Express.Multer.File | undefined,
  userId: number,
): Promise<UploadedImage | undefined> {
  if (!file) {
    return undefined;
  }

  const image = await uploadAnnouncementImage(file.path);

  logger.info(
    { event: LOG_EVENT.PHOTO_UPLOADED, userId, publicId: image.publicId, bytes: file.size },
    "Announcement photo uploaded",
  );

  return image;
}

async function persistWithImageRollback<T>(
  image: UploadedImage | undefined,
  write: () => Promise<T>,
): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (image) {
      await discardUploadedImage(image.publicId);
    }

    throw error;
  }
}

async function findOwnedAnnouncement(id: number, userId: number): Promise<{ imageUrl: string | null }> {
  const announcement = await prisma.announcement.findUnique({
    where: { id },
    select: { userId: true, imageUrl: true },
  });

  if (!announcement) {
    throw createHttpError(404, ERROR_MESSAGE.ANNOUNCEMENT_NOT_FOUND);
  }

  if (announcement.userId !== userId) {
    throw createHttpError(403, ERROR_MESSAGE.ACCESS_DENIED);
  }

  return { imageUrl: announcement.imageUrl };
}

export async function listAnnouncements(
  req: Request<RouteParams, unknown, unknown, ListAnnouncementsQuery>,
  res: Response,
): Promise<void> {
  const { search, sort, page } = req.query;

  const where: Prisma.AnnouncementWhereInput = search
    ? { title: { contains: escapeLikePattern(search), mode: "insensitive" } }
    : {};

  const direction: Prisma.SortOrder =
    sort === SORT_ORDER.OLDEST ? "asc" : "desc";

  const [total, data] = await Promise.all([
    prisma.announcement.count({ where }),
    prisma.announcement.findMany({
      where,
      orderBy: [{ createdAt: direction }, { id: direction }],
      skip: (page - 1) * ANNOUNCEMENTS_PER_PAGE,
      take: ANNOUNCEMENTS_PER_PAGE,
      select: ANNOUNCEMENT_SELECT,
    }),
  ]);

  res.json({
    data,
    pagination: {
      total,
      page,
      totalPages: Math.ceil(total / ANNOUNCEMENTS_PER_PAGE),
      perPage: ANNOUNCEMENTS_PER_PAGE,
    },
  });
}

export async function getAnnouncement(
  req: Request<AnnouncementIdParams>,
  res: Response,
): Promise<void> {
  const announcement = await prisma.announcement.findUnique({
    where: { id: req.params.id },
    select: ANNOUNCEMENT_SELECT,
  });

  if (!announcement) {
    throw createHttpError(404, ERROR_MESSAGE.ANNOUNCEMENT_NOT_FOUND);
  }

  res.json(announcement);
}

export async function createAnnouncement(
  req: Request<RouteParams, unknown, CreateAnnouncementInput>,
  res: Response,
): Promise<void> {
  const { sub } = requireUser(req);
  const { title, description, price, category } = req.body;
  const image = await uploadPhotoIfPresent(req.file, sub);

  const announcement = await persistWithImageRollback(image, () =>
    prisma.announcement.create({
      data: { title, description, price, category, imageUrl: image?.url, userId: sub },
      select: ANNOUNCEMENT_SELECT,
    }),
  );

  logger.info(
    { event: LOG_EVENT.ANNOUNCEMENT_CREATED, userId: sub, announcementId: announcement.id, hasImage: Boolean(image) },
    "Announcement created",
  );

  res.status(201).json(announcement);
}

export async function updateAnnouncement(
  req: Request<AnnouncementIdParams, unknown, UpdateAnnouncementInput>,
  res: Response,
): Promise<void> {
  const { sub } = requireUser(req);
  const { id } = req.params;

  const previous = await findOwnedAnnouncement(id, sub);
  const image = await uploadPhotoIfPresent(req.file, sub);

  const announcement = await persistWithImageRollback(image, () =>
    prisma.announcement.update({
      where: { id },
      data: { ...req.body, ...(image ? { imageUrl: image.url } : {}) },
      select: ANNOUNCEMENT_SELECT,
    }),
  );

  if (image && previous.imageUrl && previous.imageUrl !== image.url) {
    await discardImageByUrl(previous.imageUrl);
  }

  logger.info(
    { event: LOG_EVENT.ANNOUNCEMENT_UPDATED, userId: sub, announcementId: id, hasImage: Boolean(image) },
    "Announcement updated",
  );

  res.json(announcement);
}

export async function deleteAnnouncement(
  req: Request<AnnouncementIdParams>,
  res: Response,
): Promise<void> {
  const { sub } = requireUser(req);
  const { id } = req.params;

  const { imageUrl } = await findOwnedAnnouncement(id, sub);

  await prisma.announcement.delete({ where: { id } });

  if (imageUrl) {
    await discardImageByUrl(imageUrl);
  }

  res.status(204).end();
}

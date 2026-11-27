import type { Request, Response } from "express";
import createHttpError from "http-errors";
import type { Prisma } from "../../generated/prisma/client.ts";
import prisma from "../../prisma/client.ts";
import {
  ANNOUNCEMENTS_PER_PAGE,
  SORT_ORDER,
} from "../constants/announcements.ts";
import { ERROR_MESSAGE } from "../constants/errors.ts";
import { ANNOUNCEMENT_SELECT } from "../constants/selects.ts";
import { requireUser } from "../middleware/authenticate.ts";
import { escapeLikePattern } from "../utils/escape-like.ts";
import type {
  AnnouncementIdParams,
  CreateAnnouncementInput,
  ListAnnouncementsQuery,
  UpdateAnnouncementInput,
} from "../validators/announcements.validator.ts";

type RouteParams = Record<string, string>;

async function assertOwnership(id: number, userId: number): Promise<void> {
  const announcement = await prisma.announcement.findUnique({
    where: { id },
    select: { userId: true },
  });

  if (!announcement) {
    throw createHttpError(404, ERROR_MESSAGE.ANNOUNCEMENT_NOT_FOUND);
  }

  if (announcement.userId !== userId) {
    throw createHttpError(403, ERROR_MESSAGE.ACCESS_DENIED);
  }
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

  const announcement = await prisma.announcement.create({
    data: { title, description, price, category, userId: sub },
    select: ANNOUNCEMENT_SELECT,
  });

  res.status(201).json(announcement);
}

export async function updateAnnouncement(
  req: Request<AnnouncementIdParams, unknown, UpdateAnnouncementInput>,
  res: Response,
): Promise<void> {
  const { sub } = requireUser(req);
  const { id } = req.params;

  await assertOwnership(id, sub);

  const announcement = await prisma.announcement.update({
    where: { id },
    data: req.body,
    select: ANNOUNCEMENT_SELECT,
  });

  res.json(announcement);
}

export async function deleteAnnouncement(
  req: Request<AnnouncementIdParams>,
  res: Response,
): Promise<void> {
  const { sub } = requireUser(req);
  const { id } = req.params;

  await assertOwnership(id, sub);
  await prisma.announcement.delete({ where: { id } });

  res.status(204).end();
}

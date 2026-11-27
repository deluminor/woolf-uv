import type { Prisma } from "../../generated/prisma/client.ts";

export const PUBLIC_USER_SELECT = {
  id: true,
  username: true,
  email: true,
  name: true,
} as const satisfies Prisma.UserSelect;

export const USER_PROFILE_SELECT = {
  ...PUBLIC_USER_SELECT,
  createdAt: true,
} as const satisfies Prisma.UserSelect;

export const ANNOUNCEMENT_SELECT = {
  id: true,
  title: true,
  description: true,
  price: true,
  category: true,
  imageUrl: true,
  createdAt: true,
  updatedAt: true,
  user: { select: PUBLIC_USER_SELECT },
} as const satisfies Prisma.AnnouncementSelect;

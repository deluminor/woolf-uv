import type { z } from "zod";
import { Category } from "../../generated/prisma/enums.ts";
import prisma from "../../prisma/client.ts";
import { AuthResponseSchema } from "../../src/docs/schemas.ts";
import type { CreateAnnouncementInput } from "../../src/validators/announcements.validator.ts";
import type { RegisterInput } from "../../src/validators/auth.validator.ts";
import { parseBody, type ApiClient } from "./http.ts";

const BASE_DATE = Date.UTC(2025, 0, 1);
const MINUTE_MS = 60_000;

let sequence = 0;

export function userInput(overrides: Partial<RegisterInput> = {}): RegisterInput {
  sequence += 1;

  return {
    username: `user_${sequence}`,
    email: `user${sequence}@example.com`,
    password: "secret123",
    name: "Test User",
    ...overrides,
  };
}

export function announcementInput(
  overrides: Partial<CreateAnnouncementInput> = {},
): CreateAnnouncementInput {
  return {
    title: "Продам велосипед",
    description: "Гірський велосипед, 21 швидкість",
    price: 8000,
    category: Category.sale,
    ...overrides,
  };
}

export type RegisteredUser = z.infer<typeof AuthResponseSchema> & { password: string };

export async function registerUser(
  api: ApiClient,
  overrides: Partial<RegisterInput> = {},
): Promise<RegisteredUser> {
  const input = userInput(overrides);
  const response = await api("POST", "/auth/register", { body: input });

  if (response.status !== 201) {
    throw new Error(`registerUser failed with ${response.status}: ${response.text}`);
  }

  return { ...parseBody(AuthResponseSchema, response), password: input.password };
}

export async function seedAnnouncements(
  userId: number,
  titles: readonly string[],
): Promise<void> {
  await prisma.announcement.createMany({
    data: titles.map((title, index) => ({
      ...announcementInput({ title }),
      userId,
      createdAt: new Date(BASE_DATE + index * MINUTE_MS),
    })),
  });
}

export function numberedTitles(count: number, prefix = "Оголошення"): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix} ${String(index + 1).padStart(2, "0")}`);
}

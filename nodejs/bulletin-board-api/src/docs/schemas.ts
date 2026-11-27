import { Category } from "../../generated/prisma/enums.ts";
import { z } from "../lib/zod.ts";

export const PublicUserSchema = z
  .object({
    id: z.number().int().openapi({ example: 1 }),
    username: z.string().openapi({ example: "john_doe" }),
    email: z.string().openapi({ example: "john@example.com" }),
    name: z.string().openapi({ example: "John" }),
  })
  .openapi("PublicUser");

export const UserProfileSchema = PublicUserSchema.extend({
  createdAt: z.iso.datetime().openapi({ example: "2025-01-10T12:00:00.000Z" }),
}).openapi("UserProfile");

export const TokenPairSchema = z
  .object({
    accessToken: z.string().openapi({ example: "eyJhbGci..." }),
    refreshToken: z.string().openapi({ example: "eyJhbGci..." }),
  })
  .openapi("TokenPair");

export const AuthResponseSchema = TokenPairSchema.extend({
  user: PublicUserSchema,
}).openapi("AuthResponse");

export const AnnouncementSchema = z
  .object({
    id: z.number().int().openapi({ example: 5 }),
    title: z.string().openapi({ example: "Selling an ASUS laptop" }),
    description: z.string().openapi({ example: "Excellent condition, 16GB RAM" }),
    price: z.number().openapi({ example: 18000 }),
    category: z.enum(Category),
    createdAt: z.iso.datetime().openapi({ example: "2025-01-10T12:00:00.000Z" }),
    updatedAt: z.iso.datetime().openapi({ example: "2025-01-10T12:00:00.000Z" }),
    user: PublicUserSchema,
  })
  .openapi("Announcement");

export const AnnouncementListSchema = z
  .object({
    data: z.array(AnnouncementSchema),
    pagination: z.object({
      total: z.number().int().openapi({ example: 23 }),
      page: z.number().int().openapi({ example: 2 }),
      totalPages: z.number().int().openapi({ example: 3 }),
      perPage: z.number().int().openapi({ example: 10 }),
    }),
  })
  .openapi("AnnouncementList");

export const ErrorSchema = z
  .object({
    error: z.string().openapi({ example: "Access denied" }),
  })
  .openapi("Error");

export const ValidationErrorSchema = z
  .object({
    error: z.string().openapi({ example: "Validation failed" }),
    details: z
      .record(z.string(), z.array(z.string()))
      .openapi({ example: { body: ["title: Too small: expected string to have >=5 characters"] } }),
  })
  .openapi("ValidationError");

import { Category } from "../../generated/prisma/enums.ts";
import {
  DESCRIPTION_MAX_LENGTH,
  DESCRIPTION_MIN_LENGTH,
  MAX_PAGE,
  POSTGRES_INT_MAX,
  SEARCH_MAX_LENGTH,
  SORT_ORDER,
  TITLE_MAX_LENGTH,
  TITLE_MIN_LENGTH,
} from "../constants/announcements.ts";
import { ERROR_MESSAGE } from "../constants/errors.ts";
import type { ZodType } from "zod";
import { z } from "../lib/zod.ts";
import { blankAsUndefined } from "../utils/blank-as-undefined.ts";

const DIGITS_ONLY = /^\d+$/;
const DECIMAL_NUMBER = /^\d+(\.\d+)?$/;

export const announcementFields = {
  title: z
    .string()
    .trim()
    .min(TITLE_MIN_LENGTH)
    .max(TITLE_MAX_LENGTH)
    .openapi({ example: "Selling a bicycle" }),
  description: z
    .string()
    .trim()
    .min(DESCRIPTION_MIN_LENGTH)
    .max(DESCRIPTION_MAX_LENGTH)
    .openapi({ example: "Mountain bike, 21 gears" }),
  price: z.number().positive().openapi({ example: 8000 }),
  category: z.enum(Category).openapi({ example: Category.sale }),
};

export const createAnnouncementSchema = z
  .object(announcementFields)
  .openapi("CreateAnnouncementInput");

export const updateAnnouncementSchema = z
  .object(announcementFields)
  .partial()
  .refine((input) => Object.keys(input).length > 0, { message: ERROR_MESSAGE.EMPTY_UPDATE })
  .openapi("UpdateAnnouncementInput");

const formPrice = z
  .string()
  .trim()
  .regex(DECIMAL_NUMBER, { message: "Expected a positive number" })
  .transform(Number)
  .pipe(announcementFields.price);

function formField<T extends ZodType>(schema: T): z.ZodPreprocess<T> {
  return z.preprocess(blankAsUndefined, schema);
}

export const createAnnouncementFormSchema = z.object({
  title: formField(announcementFields.title),
  description: formField(announcementFields.description),
  price: formField(formPrice),
  category: formField(announcementFields.category),
});

export const updateAnnouncementFormSchema = z.object({
  title: formField(announcementFields.title.optional()),
  description: formField(announcementFields.description.optional()),
  price: formField(formPrice.optional()),
  category: formField(announcementFields.category.optional()),
});

export const announcementIdSchema = z.object({
  id: z
    .string()
    .regex(DIGITS_ONLY, { message: "Expected a positive integer" })
    .transform(Number)
    .pipe(z.number().int().positive().max(POSTGRES_INT_MAX))
    .openapi({ param: { name: "id", in: "path" }, example: "5" }),
});

export const listAnnouncementsQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(SEARCH_MAX_LENGTH)
    .optional()
    .openapi({ description: "Case-insensitive substring of the title", example: "laptop" }),
  sort: z
    .enum([SORT_ORDER.NEWEST, SORT_ORDER.OLDEST])
    .default(SORT_ORDER.NEWEST)
    .openapi({ description: "Sort by creation date" }),
  page: z.coerce
    .number()
    .int()
    .positive()
    .max(MAX_PAGE)
    .default(1)
    .openapi({ description: "Page number, 10 items per page", example: 1 }),
});

export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;
export type UpdateAnnouncementInput = z.infer<typeof updateAnnouncementSchema>;
export type AnnouncementIdParams = z.infer<typeof announcementIdSchema>;
export type ListAnnouncementsQuery = z.infer<typeof listAnnouncementsQuerySchema>;

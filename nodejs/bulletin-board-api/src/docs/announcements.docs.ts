import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import {
  announcementIdSchema,
  createAnnouncementSchema,
  listAnnouncementsQuerySchema,
  updateAnnouncementSchema,
} from "../validators/announcements.validator.ts";
import {
  BEARER_SECURITY,
  errorResponse,
  jsonContent,
  jsonResponse,
  UNAUTHORIZED_RESPONSE,
  VALIDATION_ERROR_RESPONSE,
} from "./responses.ts";
import { AnnouncementListSchema, AnnouncementSchema } from "./schemas.ts";

const TAG = "Announcements";
const NOT_FOUND_RESPONSE = errorResponse("Announcement not found");
const FORBIDDEN_RESPONSE = errorResponse("Access denied — not the owner");

export function registerAnnouncementDocs(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "get",
    path: "/announcements",
    tags: [TAG],
    summary: "List announcements with pagination, search and sorting",
    request: { query: listAnnouncementsQuerySchema },
    responses: {
      200: jsonResponse("Page of announcements", AnnouncementListSchema),
      400: VALIDATION_ERROR_RESPONSE,
    },
  });

  registry.registerPath({
    method: "get",
    path: "/announcements/{id}",
    tags: [TAG],
    summary: "Get one announcement with its author",
    request: { params: announcementIdSchema },
    responses: {
      200: jsonResponse("Announcement", AnnouncementSchema),
      400: VALIDATION_ERROR_RESPONSE,
      404: NOT_FOUND_RESPONSE,
    },
  });

  registry.registerPath({
    method: "post",
    path: "/announcements",
    tags: [TAG],
    summary: "Create an announcement as the current user",
    security: BEARER_SECURITY,
    request: { body: { required: true, content: jsonContent(createAnnouncementSchema) } },
    responses: {
      201: jsonResponse("Announcement created", AnnouncementSchema),
      400: VALIDATION_ERROR_RESPONSE,
      401: UNAUTHORIZED_RESPONSE,
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/announcements/{id}",
    tags: [TAG],
    summary: "Partially update own announcement (at least one field)",
    security: BEARER_SECURITY,
    request: {
      params: announcementIdSchema,
      body: { required: true, content: jsonContent(updateAnnouncementSchema) },
    },
    responses: {
      200: jsonResponse("Announcement updated", AnnouncementSchema),
      400: VALIDATION_ERROR_RESPONSE,
      401: UNAUTHORIZED_RESPONSE,
      403: FORBIDDEN_RESPONSE,
      404: NOT_FOUND_RESPONSE,
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/announcements/{id}",
    tags: [TAG],
    summary: "Delete own announcement",
    security: BEARER_SECURITY,
    request: { params: announcementIdSchema },
    responses: {
      204: { description: "Deleted, no body" },
      400: VALIDATION_ERROR_RESPONSE,
      401: UNAUTHORIZED_RESPONSE,
      403: FORBIDDEN_RESPONSE,
      404: NOT_FOUND_RESPONSE,
    },
  });
}

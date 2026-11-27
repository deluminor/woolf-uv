import { MAX_PHOTO_SIZE_MB, PHOTO_FIELD } from "./uploads.ts";

export const ERROR_MESSAGE = {
  USER_TAKEN: "Username or email already taken",
  INVALID_CREDENTIALS: "Invalid credentials",
  INVALID_REFRESH_TOKEN: "Invalid refresh token",
  MISSING_TOKEN: "Authorization token missing",
  INVALID_TOKEN: "Invalid or expired token",
  ACCESS_DENIED: "Access denied",
  ANNOUNCEMENT_NOT_FOUND: "Announcement not found",
  ROUTE_NOT_FOUND: "Not found",
  RESOURCE_NOT_FOUND: "Resource not found",
  UNIQUE_VIOLATION: "Unique constraint violation",
  FOREIGN_KEY_VIOLATION: "Foreign key constraint failed",
  VALIDATION_FAILED: "Validation failed",
  INVALID_JSON: "Invalid JSON format in request body",
  EMPTY_UPDATE: "At least one field must be provided",
  INTERNAL: "Internal server error",
  TOO_MANY_REQUESTS: "Too many requests, please try again later",
  CORS_NOT_ALLOWED: "Not allowed by CORS",
  INVALID_IMAGE_TYPE: "Only JPEG, PNG or WEBP images are allowed",
  FILE_TOO_LARGE: `File too large (max ${MAX_PHOTO_SIZE_MB} MB)`,
  UNEXPECTED_FILE_FIELD: `Unexpected file field, use "${PHOTO_FIELD}"`,
  IMAGE_UPLOAD_FAILED: "Image upload failed",
  IMAGE_UPLOAD_NOT_CONFIGURED: "Image upload is not configured",
} as const;

export const PRISMA_ERROR_CODE = {
  UNIQUE_VIOLATION: "P2002",
  FOREIGN_KEY_VIOLATION: "P2003",
  RECORD_NOT_FOUND: "P2025",
} as const;

export const VALIDATION_LOCATION = {
  BODY: "body",
  PARAMS: "params",
  QUERY: "query",
} as const;

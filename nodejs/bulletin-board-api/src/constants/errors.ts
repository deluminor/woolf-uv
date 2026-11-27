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

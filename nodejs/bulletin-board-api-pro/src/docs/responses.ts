import type { ResponseConfig } from "@asteasolutions/zod-to-openapi";
import type { ZodType } from "zod";
import { ERROR_MESSAGE } from "../constants/errors.ts";
import { MULTIPART_CONTENT_TYPE } from "../constants/uploads.ts";
import { ErrorSchema, ValidationErrorSchema } from "./schemas.ts";

export const BEARER_SECURITY = [{ bearerAuth: [] }];

export function jsonContent(schema: ZodType): NonNullable<ResponseConfig["content"]> {
  return { "application/json": { schema } };
}

export function multipartContent(schema: ZodType): NonNullable<ResponseConfig["content"]> {
  return { [MULTIPART_CONTENT_TYPE]: { schema } };
}

export function jsonResponse(description: string, schema: ZodType): ResponseConfig {
  return { description, content: jsonContent(schema) };
}

export function errorResponse(description: string): ResponseConfig {
  return jsonResponse(description, ErrorSchema);
}

export const VALIDATION_ERROR_RESPONSE = jsonResponse("Validation failed", ValidationErrorSchema);
export const UNAUTHORIZED_RESPONSE = errorResponse("Missing, invalid or expired access token");
export const TOO_MANY_REQUESTS_RESPONSE = errorResponse(
  `${ERROR_MESSAGE.TOO_MANY_REQUESTS} — more than 10 auth requests from one IP in 15 minutes`,
);
export const UPLOAD_FAILED_RESPONSE = errorResponse(ERROR_MESSAGE.IMAGE_UPLOAD_FAILED);
export const UPLOAD_NOT_CONFIGURED_RESPONSE = errorResponse(
  `${ERROR_MESSAGE.IMAGE_UPLOAD_NOT_CONFIGURED} (Cloudinary credentials missing)`,
);

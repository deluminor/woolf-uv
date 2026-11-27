import type { ResponseConfig } from "@asteasolutions/zod-to-openapi";
import type { ZodType } from "zod";
import { ErrorSchema, ValidationErrorSchema } from "./schemas.ts";

export const BEARER_SECURITY = [{ bearerAuth: [] }];

export function jsonContent(schema: ZodType): NonNullable<ResponseConfig["content"]> {
  return { "application/json": { schema } };
}

export function jsonResponse(description: string, schema: ZodType): ResponseConfig {
  return { description, content: jsonContent(schema) };
}

export function errorResponse(description: string): ResponseConfig {
  return jsonResponse(description, ErrorSchema);
}

export const VALIDATION_ERROR_RESPONSE = jsonResponse("Validation failed", ValidationErrorSchema);
export const UNAUTHORIZED_RESPONSE = errorResponse("Missing, invalid or expired access token");

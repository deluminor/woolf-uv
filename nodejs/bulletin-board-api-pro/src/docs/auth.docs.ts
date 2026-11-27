import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { loginSchema, refreshSchema, registerSchema } from "../validators/auth.validator.ts";
import {
  BEARER_SECURITY,
  errorResponse,
  jsonContent,
  jsonResponse,
  TOO_MANY_REQUESTS_RESPONSE,
  UNAUTHORIZED_RESPONSE,
  VALIDATION_ERROR_RESPONSE,
} from "./responses.ts";
import { AuthResponseSchema, TokenPairSchema, UserProfileSchema } from "./schemas.ts";

const TAG = "Auth";

export function registerAuthDocs(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: "post",
    path: "/auth/register",
    tags: [TAG],
    summary: "Register a new user",
    request: { body: { required: true, content: jsonContent(registerSchema) } },
    responses: {
      429: TOO_MANY_REQUESTS_RESPONSE,
      201: jsonResponse("User created, token pair issued", AuthResponseSchema),
      400: VALIDATION_ERROR_RESPONSE,
      409: errorResponse("Username or email already taken"),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/auth/login",
    tags: [TAG],
    summary: "Log in with username and password",
    request: { body: { required: true, content: jsonContent(loginSchema) } },
    responses: {
      429: TOO_MANY_REQUESTS_RESPONSE,
      200: jsonResponse("Logged in; previous refresh token replaced", AuthResponseSchema),
      400: VALIDATION_ERROR_RESPONSE,
      401: errorResponse("Invalid credentials"),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/auth/refresh",
    tags: [TAG],
    summary: "Rotate the refresh token and issue a new token pair",
    request: { body: { required: true, content: jsonContent(refreshSchema) } },
    responses: {
      429: TOO_MANY_REQUESTS_RESPONSE,
      200: jsonResponse("New token pair; the old refresh token is revoked", TokenPairSchema),
      400: VALIDATION_ERROR_RESPONSE,
      401: errorResponse("Invalid, expired or revoked refresh token"),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/auth/logout",
    tags: [TAG],
    summary: "Revoke the current user's refresh tokens",
    security: BEARER_SECURITY,
    responses: {
      429: TOO_MANY_REQUESTS_RESPONSE,
      204: { description: "Logged out" },
      401: UNAUTHORIZED_RESPONSE,
    },
  });

  registry.registerPath({
    method: "get",
    path: "/auth/me",
    tags: [TAG],
    summary: "Current user profile",
    security: BEARER_SECURITY,
    responses: {
      429: TOO_MANY_REQUESTS_RESPONSE,
      200: jsonResponse("Current user", UserProfileSchema),
      401: UNAUTHORIZED_RESPONSE,
    },
  });
}

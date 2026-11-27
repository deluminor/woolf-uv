import {
  NAME_MAX_LENGTH,
  NAME_MIN_LENGTH,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
} from "../constants/auth.ts";
import { z } from "../lib/zod.ts";

export const registerSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(USERNAME_MIN_LENGTH)
      .max(USERNAME_MAX_LENGTH)
      .openapi({ example: "john_doe" }),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email())
      .openapi({ example: "john@example.com" }),
    password: z
      .string()
      .min(PASSWORD_MIN_LENGTH)
      .refine((password) => Buffer.byteLength(password, "utf8") <= PASSWORD_MAX_BYTES, {
        message: `Password must be at most ${PASSWORD_MAX_BYTES} bytes`,
      })
      .openapi({
        description: `At least ${PASSWORD_MIN_LENGTH} characters and at most ${PASSWORD_MAX_BYTES} UTF-8 bytes`,
        example: "secret123",
      }),
    name: z
      .string()
      .trim()
      .min(NAME_MIN_LENGTH)
      .max(NAME_MAX_LENGTH)
      .openapi({ example: "John" }),
  })
  .openapi("RegisterInput");

export const loginSchema = z
  .object({
    username: z.string().trim().min(1).openapi({ example: "john_doe" }),
    password: z.string().min(1).openapi({ example: "secret123" }),
  })
  .openapi("LoginInput");

export const refreshSchema = z
  .object({
    refreshToken: z.string().min(1).openapi({ example: "eyJhbGci..." }),
  })
  .openapi("RefreshInput");

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;

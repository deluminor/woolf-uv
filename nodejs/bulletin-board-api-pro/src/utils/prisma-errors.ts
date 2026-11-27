import { Prisma } from "../../generated/prisma/client.ts";
import type { PRISMA_ERROR_CODE } from "../constants/errors.ts";

type PrismaErrorCode = (typeof PRISMA_ERROR_CODE)[keyof typeof PRISMA_ERROR_CODE];

export function isPrismaError(error: unknown, code: PrismaErrorCode): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

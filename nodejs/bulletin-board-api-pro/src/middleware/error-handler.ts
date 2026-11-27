import type { ErrorRequestHandler, RequestHandler } from "express";
import { isHttpError } from "http-errors";
import multer from "multer";
import { ERROR_MESSAGE, PRISMA_ERROR_CODE, VALIDATION_LOCATION } from "../constants/errors.ts";
import { LOG_EVENT } from "../constants/log-events.ts";
import logger from "../logger.ts";
import { isPrismaError } from "../utils/prisma-errors.ts";

const BODY_PARSE_FAILED = "entity.parse.failed";

const MULTER_ERROR_MESSAGE: Partial<Record<multer.ErrorCode, string>> = {
  LIMIT_FILE_SIZE: ERROR_MESSAGE.FILE_TOO_LARGE,
  LIMIT_UNEXPECTED_FILE: ERROR_MESSAGE.UNEXPECTED_FILE_FIELD,
};

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: ERROR_MESSAGE.ROUTE_NOT_FOUND });
};

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, _next) => {
  if (isHttpError(error) && error.type === BODY_PARSE_FAILED) {
    res.status(400).json({
      error: ERROR_MESSAGE.VALIDATION_FAILED,
      details: { [VALIDATION_LOCATION.BODY]: [ERROR_MESSAGE.INVALID_JSON] },
    });
    return;
  }

  if (error instanceof multer.MulterError) {
    res.status(400).json({ error: MULTER_ERROR_MESSAGE[error.code] ?? error.message });
    return;
  }

  if (isHttpError(error) && error.expose) {
    res.status(error.status).json({ error: error.message });
    return;
  }

  if (isPrismaError(error, PRISMA_ERROR_CODE.RECORD_NOT_FOUND)) {
    res.status(404).json({ error: ERROR_MESSAGE.RESOURCE_NOT_FOUND });
    return;
  }

  if (isPrismaError(error, PRISMA_ERROR_CODE.UNIQUE_VIOLATION)) {
    res.status(409).json({ error: ERROR_MESSAGE.UNIQUE_VIOLATION });
    return;
  }

  if (isPrismaError(error, PRISMA_ERROR_CODE.FOREIGN_KEY_VIOLATION)) {
    res.status(400).json({ error: ERROR_MESSAGE.FOREIGN_KEY_VIOLATION });
    return;
  }

  logger.error(
    { err: error, method: req.method, path: req.path, event: LOG_EVENT.UNHANDLED_ERROR },
    "Unhandled request error",
  );

  res.status(500).json({ error: ERROR_MESSAGE.INTERNAL });
};

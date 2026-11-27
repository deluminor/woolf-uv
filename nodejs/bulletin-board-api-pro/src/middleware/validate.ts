import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ZodError, ZodType, z } from "zod";
import { ERROR_MESSAGE, VALIDATION_LOCATION } from "../constants/errors.ts";
import { MULTIPART_CONTENT_TYPE } from "../constants/uploads.ts";

type ValidationLocation =
  (typeof VALIDATION_LOCATION)[keyof typeof VALIDATION_LOCATION];
type RouteParams = Record<string, string>;

function formatIssues(issues: ZodError["issues"]): string[] {
  return issues.map((issue) => {
    const path = issue.path.map(String).join(".");
    return path ? `${path}: ${issue.message}` : issue.message;
  });
}

function sendValidationError(
  res: Response,
  location: ValidationLocation,
  error: ZodError,
): void {
  res.status(400).json({
    error: ERROR_MESSAGE.VALIDATION_FAILED,
    details: { [location]: formatIssues(error.issues) },
  });
}

export function validateBody<S extends ZodType, P = RouteParams>(
  schema: S,
): RequestHandler<P, unknown, z.output<S>> {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      sendValidationError(res, VALIDATION_LOCATION.BODY, result.error);
      return;
    }

    req.body = result.data;
    next();
  };
}

interface BodySchemas<J extends ZodType, M extends ZodType> {
  json: J;
  multipart: M;
}

export function validateBodyFor<J extends ZodType, M extends ZodType, P = RouteParams>(
  schemas: BodySchemas<J, M>,
): RequestHandler<P, unknown, z.output<J> | z.output<M>> {
  return (req, res, next) => {
    const result = req.is(MULTIPART_CONTENT_TYPE)
      ? schemas.multipart.safeParse(req.body)
      : schemas.json.safeParse(req.body);

    if (!result.success) {
      sendValidationError(res, VALIDATION_LOCATION.BODY, result.error);
      return;
    }

    req.body = result.data;
    next();
  };
}

function hasProvidedValue(body: unknown): boolean {
  return typeof body === "object" && body !== null && Object.values(body).some((value) => value !== undefined);
}

export function requireMultipartUpdate<P, B>(req: Request<P, unknown, B>, res: Response, next: NextFunction): void {
  if (!req.is(MULTIPART_CONTENT_TYPE) || req.file || hasProvidedValue(req.body)) {
    next();
    return;
  }

  res.status(400).json({
    error: ERROR_MESSAGE.VALIDATION_FAILED,
    details: { [VALIDATION_LOCATION.BODY]: [ERROR_MESSAGE.EMPTY_UPDATE] },
  });
}

export function validateParams<S extends ZodType, B = unknown>(
  schema: S,
): RequestHandler<z.output<S>, unknown, B> {
  return (req, res, next) => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      sendValidationError(res, VALIDATION_LOCATION.PARAMS, result.error);
      return;
    }

    req.params = result.data;
    next();
  };
}

export function validateQuery<S extends ZodType>(
  schema: S,
): RequestHandler<RouteParams, unknown, unknown, z.output<S>> {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);

    if (!result.success) {
      sendValidationError(res, VALIDATION_LOCATION.QUERY, result.error);
      return;
    }

    Object.defineProperty(req, "query", {
      value: result.data,
      writable: true,
      enumerable: true,
      configurable: true,
    });
    next();
  };
}

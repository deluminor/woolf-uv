import cors, { type CorsOptionsDelegate } from "cors";
import type { Request } from "express";
import createHttpError from "http-errors";
import { env } from "../config/env.ts";
import { ERROR_MESSAGE } from "../constants/errors.ts";
import { CORS_EXPOSED_HEADERS } from "../constants/security.ts";

const allowedOrigins = new Set(env.ALLOWED_ORIGINS);

function isSameOrigin(req: Request, origin: string): boolean {
  return origin === `${req.protocol}://${req.get("host")}`;
}

function isOriginAllowed(req: Request, origin: string | undefined): boolean {
  return origin === undefined || allowedOrigins.has(origin) || isSameOrigin(req, origin);
}

const corsOptions: CorsOptionsDelegate<Request> = (req, callback) => {
  if (!isOriginAllowed(req, req.header("origin"))) {
    callback(createHttpError(403, ERROR_MESSAGE.CORS_NOT_ALLOWED));
    return;
  }

  callback(null, { origin: true, exposedHeaders: CORS_EXPOSED_HEADERS });
};

export const corsMiddleware = cors(corsOptions);

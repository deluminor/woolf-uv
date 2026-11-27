import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { pinoHttp } from "pino-http";
import type { LevelWithSilent } from "pino";
import { REQUEST_ID_HEADER } from "../constants/security.ts";
import logger from "../logger.ts";

function generateRequestId(_req: IncomingMessage, res: ServerResponse): string {
  const id = randomUUID();

  res.setHeader(REQUEST_ID_HEADER, id);
  return id;
}

function levelForResponse(_req: IncomingMessage, res: ServerResponse, error?: Error): LevelWithSilent {
  if (error || res.statusCode >= 500) {
    return "error";
  }

  if (res.statusCode >= 400) {
    return "warn";
  }

  return "info";
}

export const httpLogger = pinoHttp({
  logger,
  genReqId: generateRequestId,
  customLogLevel: levelForResponse,
});

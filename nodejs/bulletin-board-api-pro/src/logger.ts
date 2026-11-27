import pino, { type Logger, type LoggerOptions } from "pino";
import { env } from "./config/env.ts";
import { NODE_ENV } from "./constants/env.ts";

const REDACTED_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
];

const prettyTransport: LoggerOptions["transport"] = {
  target: "pino-pretty",
  options: { colorize: true, translateTime: "SYS:standard", ignore: "pid,hostname" },
};

const logger: Logger = pino({
  level: env.LOG_LEVEL,
  redact: { paths: REDACTED_PATHS, censor: "[REDACTED]" },
  ...(env.NODE_ENV === NODE_ENV.DEVELOPMENT ? { transport: prettyTransport } : {}),
});

export default logger;

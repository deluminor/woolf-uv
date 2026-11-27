import type { Express } from "express";
import type { Server } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import prisma from "../prisma/client.ts";
import { env } from "./config/env.ts";
import { LOG_EVENT } from "./constants/log-events.ts";
import logger from "./logger.ts";

export function isEntryModule(moduleUrl: string): boolean {
  const entry = process.argv[1];
  return entry !== undefined && resolve(entry) === fileURLToPath(moduleUrl);
}

export function startServer(app: Express): Server {
  const server = app.listen(env.PORT, () => {
    const address = server.address();
    const port =
      typeof address === "object" && address ? address.port : env.PORT;

    logger.info(
      { event: LOG_EVENT.SERVER_STARTED, port },
      `Server is running on port ${port}: http://localhost:${port}/api-docs`,
    );
  });

  const shutdown = (signal: NodeJS.Signals): void => {
    logger.info({ event: LOG_EVENT.SERVER_STOPPING, signal }, `${signal} received, shutting down`);

    server.close(() => {
      prisma.$disconnect().then(
        () => process.exit(0),
        (error: unknown) => {
          logger.error({ err: error }, "Failed to disconnect Prisma");
          process.exit(1);
        },
      );
    });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  return server;
}

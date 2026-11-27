import { authRateLimitStore } from "../../src/middleware/rate-limit.ts";
import { disconnectDatabase, resetDatabase } from "./db.ts";
import type { ApiClient } from "./http.ts";
import { startServer, type TestServer } from "./server.ts";

export interface TestServerAccessor {
  (): ApiClient;
  baseUrl: () => string;
}

export function setupTestServer(): TestServerAccessor {
  let server: TestServer | undefined;

  beforeAll(async () => {
    server = await startServer();
  });

  beforeEach(async () => {
    await Promise.all([resetDatabase(), authRateLimitStore.resetAll()]);
  });

  afterAll(async () => {
    await server?.close();
    await disconnectDatabase();
  });

  const running = (): TestServer => {
    if (!server) {
      throw new Error("Test server is not running");
    }

    return server;
  };

  return Object.assign(() => running().api, { baseUrl: () => running().baseUrl });
}

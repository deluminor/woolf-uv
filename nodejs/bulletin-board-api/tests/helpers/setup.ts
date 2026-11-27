import { after, before, beforeEach } from "node:test";
import { disconnectDatabase, resetDatabase } from "./db.ts";
import type { ApiClient } from "./http.ts";
import { startServer, type TestServer } from "./server.ts";

export function setupTestServer(): () => ApiClient {
  let server: TestServer | undefined;

  before(async () => {
    server = await startServer();
  });

  beforeEach(resetDatabase);

  after(async () => {
    await server?.close();
    await disconnectDatabase();
  });

  return () => {
    if (!server) {
      throw new Error("Test server is not running");
    }

    return server.api;
  };
}

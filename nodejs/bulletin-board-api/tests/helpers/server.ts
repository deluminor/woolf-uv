import { once } from "node:events";
import app from "../../app.ts";
import { createApiClient, type ApiClient } from "./http.ts";

export interface TestServer {
  api: ApiClient;
  baseUrl: string;
  close: () => Promise<void>;
}

export async function startServer(): Promise<TestServer> {
  const server = app.listen(0, "127.0.0.1");

  await once(server, "listening");

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("Test server did not bind to a TCP port");
  }

  const baseUrl = `http://127.0.0.1:${address.port}`;

  const close = (): Promise<void> =>
    new Promise((resolve, reject) => {
      server.closeAllConnections();
      server.close((error) => (error ? reject(error) : resolve()));
    });

  return { api: createApiClient(baseUrl), baseUrl, close };
}

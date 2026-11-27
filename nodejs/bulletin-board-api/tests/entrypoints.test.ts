import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const PROJECT_ROOT = fileURLToPath(new URL("..", import.meta.url));
const STARTUP_TIMEOUT_MS = 20_000;
const READY_LINE = /Server is running on port (\d+)/;

function waitForPort(child: ChildProcess): Promise<number> {
  return new Promise((resolve, reject) => {
    let output = "";

    const timer = setTimeout(() => {
      reject(new Error(`Server did not start in time. Output:\n${output}`));
    }, STARTUP_TIMEOUT_MS);

    child.stdout?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
      const match = READY_LINE.exec(output);

      if (match?.[1]) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });

    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(
        new Error(`Server exited early with code ${code}. Output:\n${output}`),
      );
    });
  });
}

async function assertEntryServesDocs(entry: string): Promise<void> {
  const child = spawn(process.execPath, ["--import", "tsx", entry], {
    cwd: PROJECT_ROOT,
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });

  try {
    const port = await waitForPort(child);
    const response = await fetch(`http://127.0.0.1:${port}/api-docs/`);

    assert.equal(response.status, 200);
  } finally {
    const exited = once(child, "exit");

    child.kill("SIGTERM");
    const [code] = await exited;

    assert.equal(code, 0);
  }
}

describe("entry points", () => {
  it("starts the server when app.ts is executed directly", async () => {
    await assertEntryServesDocs("app.ts");
  });

  it("starts the server through server.ts", async () => {
    await assertEntryServesDocs("server.ts");
  });
});

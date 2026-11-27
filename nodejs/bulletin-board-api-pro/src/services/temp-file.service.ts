import { open, unlink } from "node:fs/promises";
import { LOG_EVENT } from "../constants/log-events.ts";
import logger from "../logger.ts";

function isMissingFileError(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

export async function removeTempFile(path: string | undefined): Promise<void> {
  if (!path) {
    return;
  }

  try {
    await unlink(path);
  } catch (error) {
    if (isMissingFileError(error)) {
      return;
    }

    logger.warn({ err: error, path, event: LOG_EVENT.TEMP_FILE_CLEANUP_FAILED }, "Failed to remove temp upload");
  }
}

export async function readFileHeader(path: string, length: number): Promise<Uint8Array> {
  const file = await open(path, "r");

  try {
    const buffer = new Uint8Array(length);
    const { bytesRead } = await file.read(buffer, 0, length, 0);

    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

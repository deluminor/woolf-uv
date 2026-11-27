import { execFile } from "node:child_process";
import { readdir } from "node:fs/promises";
import { promisify } from "node:util";
import { z } from "zod";
import prisma from "../prisma/client.ts";
import { disconnectDatabase } from "./helpers/db.ts";

const execFileAsync = promisify(execFile);
const MODEL_TABLES = ["Announcement", "RefreshToken", "User"];

afterAll(disconnectDatabase);

async function columnsOf(table: string): Promise<string[]> {
  const rows = z
    .array(z.object({ column_name: z.string() }))
    .parse(
      await prisma.$queryRaw`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ${table}`,
    );

  return rows.map((row) => row.column_name).sort();
}

describe("Prisma schema and migration", () => {
  it("creates User, RefreshToken and Announcement tables", async () => {
    const rows = z
      .array(z.object({ table_name: z.string() }))
      .parse(
        await prisma.$queryRaw`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
      );
    const tables = rows.map((row) => row.table_name);

    for (const table of MODEL_TABLES) {
      expect(tables).toContain(table);
    }
  });

  it("defines the expected columns including createdAt and updatedAt", async () => {
    expect(await columnsOf("User")).toEqual([
      "createdAt",
      "email",
      "id",
      "name",
      "password",
      "username",
    ]);
    expect(await columnsOf("RefreshToken")).toEqual(["createdAt", "id", "token", "userId"]);
    expect(await columnsOf("Announcement")).toEqual([
      "category",
      "createdAt",
      "description",
      "id",
      "imageUrl",
      "price",
      "title",
      "updatedAt",
      "userId",
    ]);
  });

  it("enforces unique username, email and refresh token", async () => {
    const rows = z
      .array(z.object({ indexname: z.string() }))
      .parse(
        await prisma.$queryRaw`SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexdef LIKE 'CREATE UNIQUE INDEX%'`,
      );
    const indexes = rows.map((row) => row.indexname);

    for (const name of ["User_username_key", "User_email_key", "RefreshToken_token_key"]) {
      expect(indexes).toContain(name);
    }
  });

  it("links RefreshToken and Announcement to User with foreign keys", async () => {
    const rows = z
      .array(z.object({ source: z.string(), target: z.string() }))
      .parse(
        await prisma.$queryRaw`
          SELECT tc.table_name AS source, ccu.table_name AS target
          FROM information_schema.table_constraints tc
          JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name
          WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'`,
      );
    const links = rows.map((row) => `${row.source}->${row.target}`).sort();

    expect(links).toEqual(["Announcement->User", "RefreshToken->User"]);
  });

  it("has the init migration committed on disk and applied in the database", async () => {
    const folders = await readdir(new URL("../prisma/migrations/", import.meta.url));
    const initFolder = folders.find((folder) => folder.endsWith("_init"));

    expect(initFolder).toBeDefined();

    const applied = z
      .array(z.object({ migration_name: z.string(), finished_at: z.date().nullable() }))
      .parse(await prisma.$queryRaw`SELECT migration_name, finished_at FROM "_prisma_migrations"`);

    expect(applied.some((row) => row.migration_name === initFolder && row.finished_at !== null)).toBe(true);
  });

  it("reports the database schema as up to date", async () => {
    const prismaBin = new URL("../node_modules/.bin/prisma", import.meta.url).pathname;
    const { stdout } = await execFileAsync(prismaBin, ["migrate", "status"], { env: process.env });

    expect(stdout).toMatch(/Database schema is up to date/);
  });
});

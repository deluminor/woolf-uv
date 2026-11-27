import { parseEnv } from "../../src/config/env.ts";

const ALLOWED = "http://allowed.example";

const BASE_ENV = {
  DATABASE_URL: "postgresql://localhost/db",
  JWT_SECRET: "x".repeat(32),
};

describe("environment parsing", () => {
  it("splits, trims and normalizes the list", () => {
    const env = parseEnv({ ...BASE_ENV, ALLOWED_ORIGINS: " http://localhost:5173 , http://localhost:3000/ " });

    expect(env.ALLOWED_ORIGINS).toEqual(["http://localhost:5173", "http://localhost:3000"]);
  });

  for (const value of ["", " , ", "not-a-url", "http://site.example/path", "ftp://files.example"]) {
    it(`rejects ${JSON.stringify(value)}`, () => {
      expect(() => parseEnv({ ...BASE_ENV, ALLOWED_ORIGINS: value })).toThrow(/ALLOWED_ORIGINS/);
    });
  }

  it("treats blank optional variables as unset", () => {
    const env = parseEnv({ ...BASE_ENV, ALLOWED_ORIGINS: ALLOWED, PORT: "", NODE_ENV: "", LOG_LEVEL: "" });

    expect(env).toMatchObject({ PORT: 3000, NODE_ENV: "development", LOG_LEVEL: "info" });
  });

  it("requires all Cloudinary variables or none", () => {
    expect(() =>
      parseEnv({ ...BASE_ENV, ALLOWED_ORIGINS: ALLOWED, CLOUDINARY_CLOUD_NAME: "demo" }),
    ).toThrow(/CLOUDINARY/);
    expect(parseEnv({ ...BASE_ENV, ALLOWED_ORIGINS: ALLOWED, CLOUDINARY_API_KEY: "" }).CLOUDINARY_API_KEY).toBeUndefined();
  });
});

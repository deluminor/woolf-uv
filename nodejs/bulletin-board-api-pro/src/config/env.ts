import { config } from "dotenv";
import { z } from "zod";
import { LOG_LEVELS, NODE_ENV } from "../constants/env.ts";
import { blankAsUndefined } from "../utils/blank-as-undefined.ts";

config({ path: process.env.DOTENV_CONFIG_PATH ?? ".env", quiet: true });

const optionalSecret = z.preprocess(blankAsUndefined, z.string().trim().min(1).optional());

function isBareOrigin(value: string): boolean {
  return URL.canParse(value) && new URL(value).origin === value.replace(/\/$/, "");
}

const originSchema = z
  .url({ protocol: /^https?$/ })
  .refine(isBareOrigin, { message: "Expected an origin without path, query or hash" });

const allowedOriginsSchema = z
  .string()
  .transform((value) =>
    value
      .split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
  )
  .pipe(z.array(originSchema).min(1))
  .transform((origins) => origins.map((origin) => new URL(origin).origin));

const envSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    JWT_SECRET: z.string().min(32),
    PORT: z.preprocess(blankAsUndefined, z.coerce.number().int().min(0).max(65_535).default(3000)),
    NODE_ENV: z.preprocess(blankAsUndefined, z.enum(Object.values(NODE_ENV)).default(NODE_ENV.DEVELOPMENT)),
    LOG_LEVEL: z.preprocess(blankAsUndefined, z.enum(LOG_LEVELS).default("info")),
    ALLOWED_ORIGINS: allowedOriginsSchema,
    CLOUDINARY_CLOUD_NAME: optionalSecret,
    CLOUDINARY_API_KEY: optionalSecret,
    CLOUDINARY_API_SECRET: optionalSecret,
  })
  .refine(
    (value) => {
      const provided = [
        value.CLOUDINARY_CLOUD_NAME,
        value.CLOUDINARY_API_KEY,
        value.CLOUDINARY_API_SECRET,
      ].filter(Boolean).length;

      return provided === 0 || provided === 3;
    },
    { message: "Set all three Cloudinary variables or none", path: ["CLOUDINARY_*"] },
  );

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const fields = parsed.error.issues
      .map((issue) => issue.path.join("."))
      .join(", ");
    throw new Error(`Invalid environment configuration: ${fields}`);
  }

  return parsed.data;
}

export const env: Env = parseEnv(process.env);

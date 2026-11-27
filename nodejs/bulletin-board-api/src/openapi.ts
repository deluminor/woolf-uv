import { OpenApiGeneratorV3, OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { env } from "./config/env.ts";
import { registerAnnouncementDocs } from "./docs/announcements.docs.ts";
import { registerAuthDocs } from "./docs/auth.docs.ts";

type OpenApiDocument = ReturnType<OpenApiGeneratorV3["generateDocument"]>;

export const registry = new OpenAPIRegistry();

registry.registerComponent("securitySchemes", "bearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
});

registerAuthDocs(registry);
registerAnnouncementDocs(registry);

export function generateOpenApiDocument(): OpenApiDocument {
  const generator = new OpenApiGeneratorV3(registry.definitions);

  return generator.generateDocument({
    openapi: "3.0.0",
    info: {
      title: "Bulletin Board API",
      version: "1.0.0",
      description:
        "JSON REST API for a bulletin board: JWT auth with rotating refresh tokens, announcements CRUD with ownership checks.",
    },
    servers: [{ url: `http://localhost:${env.PORT}` }],
  });
}

import { OpenApiGeneratorV3, OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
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
      title: "Bulletin Board API Pro",
      version: "2.0.0",
      description:
        "REST API for a bulletin board: JWT auth with rotating refresh tokens, announcements CRUD with ownership checks and optional Cloudinary photos. Auth routes are rate limited (10 requests per IP per 15 minutes). Browser requests from origins outside ALLOWED_ORIGINS get 403.",
    },
    servers: [{ url: "/" }],
  });
}

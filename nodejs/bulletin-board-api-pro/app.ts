import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { corsMiddleware } from "./src/middleware/cors.ts";
import { errorHandler, notFoundHandler } from "./src/middleware/error-handler.ts";
import { httpLogger } from "./src/middleware/http-logger.ts";
import { generateOpenApiDocument } from "./src/openapi.ts";
import { announcementsRouter } from "./src/routes/announcements.routes.ts";
import { authRouter } from "./src/routes/auth.routes.ts";
import { isEntryModule, startServer } from "./src/start-server.ts";

const app = express();

app.use(httpLogger);
app.use(
  helmet({
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
  }),
);
app.use(corsMiddleware);
app.use(express.json());
app.use(cookieParser());

const openApiDocument = generateOpenApiDocument();
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

app.use("/auth", authRouter);
app.use("/announcements", announcementsRouter);

app.use(notFoundHandler);
app.use(errorHandler);

if (isEntryModule(import.meta.url)) {
  startServer(app);
}

export default app;

import cookieParser from "cookie-parser";
import express from "express";
import swaggerUi from "swagger-ui-express";
import { errorHandler, notFoundHandler } from "./src/middleware/error-handler.ts";
import { generateOpenApiDocument } from "./src/openapi.ts";
import { announcementsRouter } from "./src/routes/announcements.routes.ts";
import { authRouter } from "./src/routes/auth.routes.ts";
import { isEntryModule, startServer } from "./src/start-server.ts";

const app = express();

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

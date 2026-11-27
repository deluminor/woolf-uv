import { Router } from "express";
import { login, logout, me, refresh, register } from "../controllers/auth.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";
import { authRateLimiter } from "../middleware/rate-limit.ts";
import { validateBody } from "../middleware/validate.ts";
import { loginSchema, refreshSchema, registerSchema } from "../validators/auth.validator.ts";

export const authRouter = Router();

authRouter.use(authRateLimiter);

authRouter.post("/register", validateBody(registerSchema), register);
authRouter.post("/login", validateBody(loginSchema), login);
authRouter.post("/refresh", validateBody(refreshSchema), refresh);
authRouter.post("/logout", authenticate, logout);
authRouter.get("/me", authenticate, me);

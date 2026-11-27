import bcrypt from "bcrypt";
import type { Request, Response } from "express";
import createHttpError from "http-errors";
import prisma from "../../prisma/client.ts";
import {
  BCRYPT_ROUNDS,
  DUMMY_PASSWORD_HASH,
  TOKEN_TYPE,
} from "../constants/auth.ts";
import { ERROR_MESSAGE, PRISMA_ERROR_CODE } from "../constants/errors.ts";
import { LOG_EVENT } from "../constants/log-events.ts";
import {
  PUBLIC_USER_SELECT,
  USER_PROFILE_SELECT,
} from "../constants/selects.ts";
import logger from "../logger.ts";
import { requireUser } from "../middleware/authenticate.ts";
import {
  createTokenPair,
  lockUserSessions,
  startSession,
} from "../services/token.service.ts";
import { verifyToken } from "../utils/jwt.ts";
import { isPrismaError } from "../utils/prisma-errors.ts";
import type {
  LoginInput,
  RefreshInput,
  RegisterInput,
} from "../validators/auth.validator.ts";

type BodyRequest<B> = Request<Record<string, string>, unknown, B>;

export async function register(
  req: BodyRequest<RegisterInput>,
  res: Response,
): Promise<void> {
  const { username, email, password, name } = req.body;

  const existing = await prisma.user.findFirst({
    where: { OR: [{ username }, { email }] },
    select: { id: true },
  });

  if (existing) {
    throw createHttpError(409, ERROR_MESSAGE.USER_TAKEN);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { username, email, name, password: passwordHash },
        select: PUBLIC_USER_SELECT,
      });

      const tokens = await startSession(tx, user.id);
      return { user, ...tokens };
    });

    logger.info({ event: LOG_EVENT.USER_REGISTERED, userId: result.user.id }, "User registered");

    res.status(201).json(result);
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERROR_CODE.UNIQUE_VIOLATION)) {
      throw createHttpError(409, ERROR_MESSAGE.USER_TAKEN);
    }

    throw error;
  }
}

export async function login(
  req: BodyRequest<LoginInput>,
  res: Response,
): Promise<void> {
  const { username, password } = req.body;

  const user = await prisma.user.findUnique({
    where: { username },
    select: { ...PUBLIC_USER_SELECT, password: true },
  });

  if (!user) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    logger.warn({ event: LOG_EVENT.LOGIN_FAILED, reason: "unknown_user" }, "Login failed");
    throw createHttpError(401, ERROR_MESSAGE.INVALID_CREDENTIALS);
  }

  const { password: passwordHash, ...publicUser } = user;
  const passwordMatches = await bcrypt.compare(password, passwordHash);

  if (!passwordMatches) {
    logger.warn({ event: LOG_EVENT.LOGIN_FAILED, reason: "wrong_password", userId: user.id }, "Login failed");
    throw createHttpError(401, ERROR_MESSAGE.INVALID_CREDENTIALS);
  }

  const tokens = await prisma.$transaction((tx) => startSession(tx, user.id));

  logger.info({ event: LOG_EVENT.USER_LOGGED_IN, userId: user.id }, "User logged in");

  res.json({ user: publicUser, ...tokens });
}

export async function refresh(
  req: BodyRequest<RefreshInput>,
  res: Response,
): Promise<void> {
  const { refreshToken } = req.body;
  const payload = verifyToken(refreshToken, TOKEN_TYPE.REFRESH);

  if (!payload) {
    throw createHttpError(401, ERROR_MESSAGE.INVALID_REFRESH_TOKEN);
  }

  const tokens = await prisma.$transaction(async (tx) => {
    await lockUserSessions(tx, payload.sub);

    const stored = await tx.refreshToken.findUnique({
      where: { token: refreshToken },
    });

    if (!stored || stored.userId !== payload.sub) {
      return null;
    }

    const { count } = await tx.refreshToken.deleteMany({
      where: { id: stored.id },
    });

    if (count !== 1) {
      return null;
    }

    const rotated = createTokenPair(payload.sub);

    await tx.refreshToken.create({
      data: { token: rotated.refreshToken, userId: payload.sub },
    });

    return rotated;
  });

  if (!tokens) {
    throw createHttpError(401, ERROR_MESSAGE.INVALID_REFRESH_TOKEN);
  }

  res.json(tokens);
}

export async function logout(req: Request, res: Response): Promise<void> {
  const { sub } = requireUser(req);
  await prisma.refreshToken.deleteMany({ where: { userId: sub } });

  res.status(204).end();
}

export async function me(req: Request, res: Response): Promise<void> {
  const { sub } = requireUser(req);

  const user = await prisma.user.findUnique({
    where: { id: sub },
    select: USER_PROFILE_SELECT,
  });

  if (!user) {
    throw createHttpError(401, ERROR_MESSAGE.INVALID_TOKEN);
  }

  res.json(user);
}

export const ACCESS_TOKEN_TTL = "15m";
export const REFRESH_TOKEN_TTL = "7d";
export const JWT_ALGORITHM = "HS256";
export const BCRYPT_ROUNDS = 12;

export const TOKEN_TYPE = {
  ACCESS: "access",
  REFRESH: "refresh",
} as const;

export const BEARER_SCHEME = "bearer";

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;
export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_BYTES = 72;
export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 100;

export const DUMMY_PASSWORD_HASH =
  "$2b$12$g/2SYcxNN93k1u8enFFQCuOUQpMwvFXMqrmFFLzi5gqktJo28iwcK";

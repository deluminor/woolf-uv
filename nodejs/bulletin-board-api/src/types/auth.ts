import type { IncomingHttpHeaders } from "node:http";
import type { TOKEN_TYPE } from "../constants/auth.ts";

export type TokenType = (typeof TOKEN_TYPE)[keyof typeof TOKEN_TYPE];

export interface AuthUser {
  sub: number;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AuthenticatableRequest {
  headers: IncomingHttpHeaders;
  user?: AuthUser;
}

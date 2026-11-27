import type { ZodType, z } from "zod";

export interface ApiResponse {
  status: number;
  headers: Headers;
  text: string;
  body: unknown;
}

export interface RequestOptions {
  token?: string;
  body?: unknown;
  rawBody?: string;
  form?: FormData;
  headers?: Record<string, string>;
}

export type ApiClient = (
  method: string,
  path: string,
  options?: RequestOptions,
) => Promise<ApiResponse>;

function serializeBody(options: RequestOptions): string | undefined {
  if (options.form) {
    return undefined;
  }

  if (options.rawBody !== undefined) {
    return options.rawBody;
  }

  return options.body === undefined ? undefined : JSON.stringify(options.body);
}

export function createApiClient(baseUrl: string): ApiClient {
  return async (method, path, options = {}) => {
    const headers: Record<string, string> = { ...options.headers };
    const payload = serializeBody(options);

    if (options.token) {
      headers.authorization = `Bearer ${options.token}`;
    }

    if (payload !== undefined) {
      headers["content-type"] = "application/json";
    }

    const response = await fetch(`${baseUrl}${path}`, { method, headers, body: options.form ?? payload });
    const text = await response.text();
    const isJson = response.headers.get("content-type")?.includes("application/json") ?? false;

    return {
      status: response.status,
      headers: response.headers,
      text,
      body: isJson && text ? JSON.parse(text) : null,
    };
  };
}

export function parseBody<S extends ZodType>(schema: S, response: ApiResponse): z.output<S> {
  return schema.parse(response.body);
}

export function keysOf(value: unknown): string[] {
  if (typeof value !== "object" || value === null) {
    throw new TypeError("Expected a JSON object");
  }

  return Object.keys(value).sort();
}

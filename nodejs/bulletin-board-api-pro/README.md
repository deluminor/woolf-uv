# bulletin-board-api-pro

The bulletin board REST API from the previous homework, hardened for production: helmet security headers, a CORS allow-list, rate limiting on auth routes, structured logging with pino, optional announcement photos stored in Cloudinary, multipart OpenAPI docs and a Vitest suite. Built for the Node.js course (Neoversity / Woolf).

## Stack

| Technology                          | Purpose                                                      |
| ----------------------------------- | ------------------------------------------------------------ |
| Node.js ≥ 20.19, TypeScript 6, tsx  | Runtime and type checking                                    |
| Express 5                           | HTTP server; async errors reach the error handler            |
| Prisma 7 + `@prisma/adapter-pg`     | PostgreSQL ORM, client generated to `generated/prisma`       |
| Zod 4                               | Validation of body, params, query and env variables          |
| bcrypt, jsonwebtoken                | Password hashing (cost 12), access + rotating refresh tokens |
| helmet, cors, express-rate-limit    | Security headers, origin allow-list, auth rate limiting      |
| pino, pino-http, pino-pretty        | Structured logs; pretty output in development only           |
| multer, cloudinary                  | Multipart photo upload via a temp file in `uploads/`         |
| zod-to-openapi + swagger-ui         | OpenAPI 3 document and Swagger UI at `/api-docs`             |
| Vitest                              | Unit and E2E tests (`npm test`)                              |

## Setup

```bash
cd nodejs/bulletin-board-api-pro
npm ci                      # also runs prisma generate (postinstall)

createdb bulletin_board_pro
createdb bulletin_board_pro_test

cp .env.example .env
cp .env.test.example .env.test
# fill in the values (see the table below)

npm run prisma:migrate      # applies prisma/migrations to the database in .env
npm run dev                 # http://localhost:3000/api-docs
```

`package.json` contains an `allowScripts` list because npm ≥ 12 blocks dependency install scripts by default. Prisma, its engines, esbuild and bcrypt are allowed; `@scarf/scarf` (telemetry) and `fsevents` are denied.

### Environment variables

| Variable                | Required | Description                                                                  |
| ----------------------- | -------- | ---------------------------------------------------------------------------- |
| `DATABASE_URL`          | yes      | PostgreSQL connection string                                                 |
| `JWT_SECRET`            | yes      | Secret used to sign JWTs, at least 32 characters                             |
| `PORT`                  | no       | Server port, defaults to `3000`                                              |
| `NODE_ENV`              | no       | `development` (default, pretty logs), `production` or `test` (JSON logs). Set `production` on servers: `pino-pretty` is a dev dependency |
| `LOG_LEVEL`             | no       | pino level, defaults to `info`; `.env.test` uses `silent`                    |
| `ALLOWED_ORIGINS`       | yes      | Comma-separated origins allowed by CORS, e.g. `http://localhost:5173,http://localhost:3000` |
| `CLOUDINARY_CLOUD_NAME` | no\*     | Cloudinary cloud name                                                        |
| `CLOUDINARY_API_KEY`    | no\*     | Cloudinary API key                                                           |
| `CLOUDINARY_API_SECRET` | no\*     | Cloudinary API secret                                                        |

\* Set all three Cloudinary variables or leave all three empty. Without them the API still works; a request that carries a photo gets `503 Image upload is not configured`.

`DATABASE_URL` examples:

```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/bulletin_board_pro
DATABASE_URL=postgresql://<os-user>@localhost/bulletin_board_pro?host=/tmp
```

Generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.

All variables are checked by a Zod schema on startup (`src/config/env.ts`). If one is missing or invalid, the server does not start.

## Scripts

| Command                   | Description                                                            |
| ------------------------- | ---------------------------------------------------------------------- |
| `npm run dev`             | `tsx --watch server.ts` (`NODE_ENV` defaults to `development`)         |
| `npm start`               | Start the server                                                       |
| `npm run typecheck`       | `tsc --noEmit` in strict mode                                          |
| `npm test`                | Migrate the test database (`pretest`), then `vitest`                   |
| `npm run test:run`        | `vitest run` (single run, no watch)                                    |
| `npm run test:coverage`   | Single run with V8 coverage                                            |
| `npm run prisma:migrate`  | `prisma migrate dev` against the database in `.env`                    |
| `npm run prisma:generate` | Generate the Prisma Client                                             |

`vitest` watches files only in an interactive terminal. In CI or any non-TTY shell (and with `CI=true`) `npm test` runs once and exits with the test result.

## Production features

### Security

- **Helmet** is the first middleware in `app.ts`, so every response (routes, 404s, Swagger UI) carries `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Cross-Origin-Opener-Policy`, `Referrer-Policy` and no `X-Powered-By`. The default CSP works with Swagger UI because it loads its scripts from same-origin files. `upgrade-insecure-requests` is disabled because the app is served over plain HTTP.
- **CORS** (`src/middleware/cors.ts`) allows only origins from `ALLOWED_ORIGINS`. Requests without an `Origin` header (curl, server-to-server) and same-origin browser requests (Swagger UI "Try it out") are allowed too. Any other origin gets `403 {"error":"Not allowed by CORS"}` without CORS headers, including preflights.
- **Rate limiting** (`src/middleware/rate-limit.ts`) is applied only in `src/routes/auth.routes.ts` with `authRouter.use(authRateLimiter)`: 10 requests per IP per 15 minutes across all `/auth/*` routes. The 11th request gets `429 {"error":"Too many requests, please try again later"}` with `RateLimit`, `RateLimit-Policy` and `Retry-After` headers.

### Logging

- `src/logger.ts` creates the only pino instance. In development it uses `pino-pretty`; in production and tests it writes JSON. The `authorization`, `cookie` and `set-cookie` headers are redacted.
- `pino-http` (`src/middleware/http-logger.ts`) is the first middleware, so it logs every request with its status and duration, including CORS rejections and preflights (`warn` for 4xx, `error` for 5xx). It returns the request id in `X-Request-Id`.
- Controllers log events with an `event` field: `user.registered`, `user.logged_in`, `user.login_failed`, `announcement.created`, `announcement.updated`, `photo.uploaded`, plus `photo.upload_failed` from the upload service. Passwords and tokens are never logged.

### Announcement photos

`POST /announcements` and `PATCH /announcements/:id` accept either JSON (as before) or `multipart/form-data` with an optional `photo` file.

1. Multer stores the file in `uploads/<uuid>.<ext>` (JPEG, PNG or WEBP, up to 5 MB, one file). Both the declared type and the file signature (magic bytes) are checked, so a text file renamed to `.png` gets 400 before anything is sent to Cloudinary.
2. The upload service sends it to Cloudinary (`announcements` folder) and deletes the temp file with `fs.unlink` in a `finally` block, so it is removed on failure too.
3. Only the returned `secure_url` is stored in `Announcement.imageUrl` (`String?`). Announcements without a photo have `imageUrl: null`.
4. A safety net in the upload middleware deletes the temp file when the response closes, so requests rejected after multer (validation 400, 403, 404) leave nothing on disk.

In multipart requests `price` arrives as text and is converted to a number; blank fields are ignored. A multipart PATCH needs at least one field or a photo.

| Situation                          | Response                                        |
| ---------------------------------- | ----------------------------------------------- |
| File is not JPEG, PNG or WEBP      | `400 Only JPEG, PNG or WEBP images are allowed` |
| File over 5 MB                     | `400 File too large (max 5 MB)`                 |
| File in a field other than `photo` | `400 Unexpected file field, use "photo"`        |
| Cloudinary upload fails            | `502 Image upload failed`                       |
| Cloudinary credentials not set     | `503 Image upload is not configured`            |

Cloudinary assets are cleaned up best-effort (failures are logged and never fail the request):

- the database write fails after a successful upload → the new image is deleted;
- a photo is replaced on PATCH → the previous image is deleted after the update succeeds;
- an announcement is deleted → its image is deleted.

Only the URL is stored, so the public id is derived from it (`src/utils/cloudinary-public-id.ts`). Only plain `https://res.cloudinary.com/<your cloud>/image/upload/[v<n>/]announcements/<id>.<ext>` URLs qualify; anything else is skipped and logged.

## Routes

| Method | Path                 | Description                                          | Auth |
| ------ | -------------------- | ---------------------------------------------------- | ---- |
| POST   | `/auth/register`     | Register; returns the user and a token pair          | No   |
| POST   | `/auth/login`        | Log in; replaces the old refresh token               | No   |
| POST   | `/auth/refresh`      | Rotate the refresh token, get a new pair             | No   |
| POST   | `/auth/logout`       | Delete the user's refresh token, 204                 | Yes  |
| GET    | `/auth/me`           | Current user profile                                 | Yes  |
| GET    | `/announcements`     | List with pagination, search and sorting             | No   |
| GET    | `/announcements/:id` | One announcement with its author, 404 if absent      | No   |
| POST   | `/announcements`     | Create (JSON or multipart with optional `photo`)     | Yes  |
| PATCH  | `/announcements/:id` | Update own announcement (JSON or multipart)          | Yes  |
| DELETE | `/announcements/:id` | Delete own announcement, 204                         | Yes  |

All `/auth/*` routes share the rate limit. Validation rules are unchanged from the previous homework: `title` 5–50 characters, `description` at least 10, `price` > 0, `category` one of `sale | service | job | other`, `{}` on PATCH returns 400.

Example response for `POST /announcements` with a photo:

```json
{
  "id": 1,
  "title": "Selling a bicycle",
  "description": "Trek in great condition, frame size L, 29-inch wheels, hydraulic brakes",
  "price": 8500,
  "category": "sale",
  "imageUrl": "https://res.cloudinary.com/demo/image/upload/v1/announcements/abc123.jpg",
  "createdAt": "2025-03-02T10:00:00.000Z",
  "updatedAt": "2025-03-02T10:00:00.000Z",
  "user": { "id": 1, "username": "john_doe", "email": "john@example.com", "name": "John" }
}
```

## Examples (curl)

```bash
API=http://localhost:3000

curl -s -X POST $API/auth/register -H 'Content-Type: application/json' \
  -d '{"username":"john_doe","email":"john@example.com","password":"secret123","name":"John"}'
ACCESS=<accessToken>

# Create with a photo (multipart)
curl -s -X POST $API/announcements -H "Authorization: Bearer $ACCESS" \
  -F title='Selling a bicycle' -F description='Trek in great condition, frame size L' \
  -F price=8500 -F category=sale -F photo=@./bike.jpg

# Create without a photo (JSON still works)
curl -s -X POST $API/announcements -H "Authorization: Bearer $ACCESS" -H 'Content-Type: application/json' \
  -d '{"title":"Selling a bicycle","description":"Mountain bike, 21 gears","price":8000,"category":"sale"}'

# Replace only the photo
curl -s -X PATCH $API/announcements/1 -H "Authorization: Bearer $ACCESS" -F photo=@./bike-2.png

# CORS: a disallowed origin gets 403
curl -s -i $API/announcements -H 'Origin: http://evil.example'

# Rate limit: the 11th auth request within 15 minutes gets 429
for i in $(seq 1 11); do
  curl -s -o /dev/null -w '%{http_code}\n' -X POST $API/auth/login \
    -H 'Content-Type: application/json' -d '{"username":"x","password":"secret123"}'
done
```

## API docs

Swagger UI: <http://localhost:3000/api-docs>. The OpenAPI server URL is relative (`/`), so "Try it out" stays same-origin whether you open the docs via `localhost` or `127.0.0.1`. Click **Authorize** and paste an access token. For POST and PATCH on `/announcements`, pick `multipart/form-data` in the request body dropdown to get a file picker for `photo`. Auth routes document the 429 response.

## Real Cloudinary upload (manual check)

1. Create a free account at cloudinary.com and copy the cloud name, API key and API secret from the dashboard.
2. Put them into `.env` (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) and restart `npm run dev`.
3. Create an announcement with `-F photo=@./bike.jpg` (see above) or through Swagger UI.
4. Check that `imageUrl` starts with `https://res.cloudinary.com/<cloud>/image/upload/` and opens the image, the file shows up under `announcements/` in the Cloudinary Media Library, the dev log has a `photo.uploaded` event, and `ls uploads` shows only `.gitkeep`.

## Tests

```bash
npm run typecheck
npm test
```

`npm test` applies migrations to the database from `.env.test` (`pretest`), then runs Vitest (`vitest.config.ts`: `globals: true`, files run one after another because they share the test database). Tables are truncated and the rate limiter store is reset before each test. The helpers refuse to truncate a database whose name does not end in `_test`. The Cloudinary SDK is mocked with `vi.mock("cloudinary")`, so tests make no network calls and need no real keys.

| File                                          | What it checks                                                                 |
| --------------------------------------------- | ------------------------------------------------------------------------------ |
| `tests/auth.test.ts`                          | Token generation, bcrypt hashing, register → 201, wrong password → 401         |
| `tests/security/helmet.test.ts`               | Helmet headers on routes, 404 and `/api-docs`; CSP compatible with Swagger UI  |
| `tests/security/cors.test.ts`                 | Allowed origin and preflight, 403 for other origins, no-Origin and same-origin requests |
| `tests/config/env.test.ts`                    | `ALLOWED_ORIGINS` parsing, blank optional variables, Cloudinary all-or-none |
| `tests/security/rate-limit.test.ts`           | 10/15 min policy, 11th request → 429 with the message, shared counter, non-auth routes not limited |
| `tests/logging.test.ts`                       | Single pino logger, pino-http request logs and `X-Request-Id`, register/login/create/photo events, no secrets |
| `tests/announcements/photo.test.ts`           | Temp file in `uploads/` during upload, URL persisted, file deleted (also on 502, 400, 403, 404), optional photo, type/size/field limits, multipart PATCH |
| `tests/announcements/photo-unconfigured.test.ts` | 503 without Cloudinary keys, no temp file left                              |
| `tests/announcements/photo-cleanup.test.ts`   | Old image destroyed on photo replace and on delete; failures and foreign URLs never fail the request |
| `tests/utils/*.test.ts`                       | Image signature detection, public id derivation from Cloudinary URLs           |
| `tests/services/image-upload.service.test.ts` | SDK config from env, upload + `unlink` in `finally`, 502 mapping, rollback     |
| `tests/schema.test.ts`                        | Tables, columns including `imageUrl`, indexes, foreign keys, `migrate status`  |
| `tests/openapi.test.ts`                       | All operations, `bearerAuth`, multipart bodies with binary `photo`, 429 docs, `/api-docs` |
| `tests/auth/*`, `tests/announcements/*`, `tests/middleware/*`, `tests/entrypoints.test.ts` | The previous homework's suite, migrated from `node:test` to Vitest |

## Grading criteria map

| Criterion (points)          | Code                                                                               | Tests                                           |
| --------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------- |
| 1. Helmet (8)               | `app.ts`                                                                           | `security/helmet.test.ts`                       |
| 2. CORS (10)                | `src/middleware/cors.ts`, `src/config/env.ts`, `app.ts`                            | `security/cors.test.ts`                         |
| 3. Rate limiting (12)       | `src/middleware/rate-limit.ts`, `src/routes/auth.routes.ts`                        | `security/rate-limit.test.ts`                   |
| 4. Logging with pino (20)   | `src/logger.ts`, `src/middleware/http-logger.ts`, controllers                      | `logging.test.ts`                               |
| 5. Database schema (5)      | `prisma/schema.prisma`, `prisma/migrations/*_add_announcement_image_url`           | `schema.test.ts`                                |
| 6. Photo upload (20)        | `src/middleware/upload.ts`, `src/services/image-upload.service.ts`, `src/clients/cloudinary.ts` | `announcements/photo*.test.ts`, `services/image-upload.service.test.ts` |
| 7. OpenAPI docs (15)        | `src/docs/*`, `src/openapi.ts`                                                     | `openapi.test.ts`, `security/helmet.test.ts`    |
| 8. Testing (10)             | `vitest.config.ts`, `package.json` (`"test": "vitest"`)                            | whole suite, `tests/auth.test.ts`               |

## Project structure

```
bulletin-board-api-pro/
├── prisma/                           # schema, client, migrations (init + add_announcement_image_url)
├── src/
│   ├── clients/cloudinary.ts         # SDK configured from env, null when keys are missing
│   ├── config/env.ts                 # Zod validation of env variables
│   ├── constants/                    # limits, error messages, log events, upload settings
│   ├── controllers/
│   ├── docs/                         # registerPath for every route, schemas, responses
│   ├── middleware/
│   │   ├── upload.ts                 # multer disk storage in uploads/ + temp file safety net
│   │   ├── cors.ts
│   │   ├── rate-limit.ts
│   │   ├── http-logger.ts            # pino-http
│   │   ├── authenticate.ts
│   │   ├── validate.ts
│   │   └── error-handler.ts
│   ├── routes/
│   ├── services/                     # tokens, Cloudinary upload, temp file removal
│   ├── validators/
│   ├── logger.ts                     # the single pino logger
│   └── openapi.ts
├── tests/
│   └── auth.test.ts
├── uploads/                          # temp files only, contents git-ignored
├── docs/specs/bulletin-board-api-pro/ # spec, plan and tasks
├── app.ts
├── server.ts
└── vitest.config.ts
```

## Notes

- The previous homework (`nodejs/bulletin-board-api`) is left unchanged; this project uses its own databases.
- `app.ts` builds and exports the app and listens only when run directly; `server.ts` is the entry point for `npm run dev` / `npm start`.
- `npm audit` reports high-severity issues in `effect`, a dependency of Prisma's config package; the only fix npm offers is a downgrade to Prisma 6.

## License

ISC

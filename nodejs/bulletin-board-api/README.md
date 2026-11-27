# bulletin-board-api

A JSON REST API for a bulletin board. It has JWT authentication (access tokens plus rotating refresh tokens), protected routes, ownership checks, Zod validation and OpenAPI docs. Built for the Node.js course (Neoversity / Woolf) on top of the [official boilerplate](https://github.com/BetterED-Neoversity/Boilerplate-REST-API-Nodejs).

## Stack

| Technology                         | Purpose                                              |
| ---------------------------------- | ---------------------------------------------------- |
| Node.js ≥ 20.19, TypeScript 6, tsx | Runtime and type checking                            |
| Express 5                          | HTTP server; async errors reach the error handler    |
| Prisma 7 + `@prisma/adapter-pg`    | PostgreSQL ORM, client generated to `generated/prisma` |
| Zod 4                              | Validation of body, params, query and env variables  |
| bcrypt                             | Password hashing (cost 12)                           |
| jsonwebtoken                       | Access (15 min) and refresh (7 days) tokens, HS256   |
| zod-to-openapi + swagger-ui        | OpenAPI 3 document and Swagger UI at `/api-docs`     |

## Setup

```bash
cd nodejs/bulletin-board-api
npm ci                      # also runs prisma generate (postinstall)

createdb bulletin_board
createdb bulletin_board_test

cp .env.example .env
cp .env.test.example .env.test
# set DATABASE_URL and JWT_SECRET (at least 32 characters) in both files

npm run prisma:migrate      # applies prisma/migrations to the database in .env
npm run dev                 # http://localhost:3000/api-docs (or: npx tsx app.ts)
```

### Environment variables

| Variable       | Description                                  |
| -------------- | -------------------------------------------- |
| `DATABASE_URL` | PostgreSQL connection string                 |
| `JWT_SECRET`   | Secret used to sign JWTs, at least 32 chars  |
| `PORT`         | Server port, defaults to `3000`              |

`DATABASE_URL` examples:

```env
# TCP with a password
DATABASE_URL=postgresql://postgres:password@localhost:5432/bulletin_board
# Unix socket (peer authentication as the local OS user)
DATABASE_URL=postgresql://<os-user>@localhost/bulletin_board?host=/tmp
```

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

The variables are checked by a Zod schema on startup (`src/config/env.ts`). If any is missing or invalid, the server does not start.

## Scripts

| Command                   | Description                                             |
| ------------------------- | ------------------------------------------------------- |
| `npm run dev`             | Start and restart on changes (`tsx --watch server.ts`)  |
| `npm start`               | Start the server                                        |
| `npm run typecheck`       | `tsc --noEmit` in strict mode                           |
| `npm test`                | Migrate the test database, then run all E2E tests       |
| `npm run test:coverage`   | Same, with Node's built-in coverage report              |
| `npm run prisma:migrate`  | `prisma migrate dev` against the database in `.env`     |
| `npm run prisma:generate` | Generate the Prisma Client                              |

## Routes

### Auth

| Method | Path             | Description                                  | Auth |
| ------ | ---------------- | -------------------------------------------- | ---- |
| POST   | `/auth/register` | Register; returns the user and a token pair  | No   |
| POST   | `/auth/login`    | Log in; replaces the old refresh token       | No   |
| POST   | `/auth/refresh`  | Rotate the refresh token, get a new pair     | No   |
| POST   | `/auth/logout`   | Delete the user's refresh token, 204         | Yes  |
| GET    | `/auth/me`       | Current user profile                         | Yes  |

### Announcements

| Method | Path                 | Description                                     | Auth |
| ------ | -------------------- | ----------------------------------------------- | ---- |
| GET    | `/announcements`     | List with pagination, search and sorting        | No   |
| GET    | `/announcements/:id` | One announcement with its author, 404 if absent | No   |
| POST   | `/announcements`     | Create as the token owner                       | Yes  |
| PATCH  | `/announcements/:id` | Partially update your own announcement          | Yes  |
| DELETE | `/announcements/:id` | Delete your own announcement, 204               | Yes  |

### Validation rules

| Request                | Field / parameter | Rule                                                        |
| ---------------------- | ----------------- | ----------------------------------------------------------- |
| `POST /auth/register`  | `username`        | string, 3–30 characters                                     |
|                        | `email`           | valid email, stored in lowercase                            |
|                        | `password`        | at least 6 characters, at most 72 UTF-8 bytes (bcrypt limit) |
|                        | `name`            | string, at least 2 characters                               |
| `POST /announcements`  | `title`           | string, 5–50 characters                                     |
|                        | `description`     | string, at least 10 characters                              |
|                        | `price`           | number > 0                                                  |
|                        | `category`        | `sale` \| `service` \| `job` \| `other`                     |
| `PATCH /announcements` | all fields        | same rules, all optional; `{}` returns 400                  |
| `GET /announcements`   | `search`          | case-insensitive substring of `title`; `%` and `_` match literally |
|                        | `sort`            | `newest` (default) or `oldest`                              |
|                        | `page`            | integer > 0, defaults to 1, 10 items per page               |
| `/:id`                 | `id`              | digits only, integer from 1 to 2147483647                   |

A validation error returns `400`:

```json
{ "error": "Validation failed", "details": { "body": ["title: Too small: expected string to have >=5 characters"] } }
```

The key in `details` is `body`, `params` or `query`. All other errors look like `{ "error": "<message>" }`.

## Examples (curl)

```bash
API=http://localhost:3000

# Register
curl -s -X POST $API/auth/register -H 'Content-Type: application/json' \
  -d '{"username":"john_doe","email":"john@example.com","password":"secret123","name":"John"}'

# Log in and keep the tokens
curl -s -X POST $API/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"john_doe","password":"secret123"}'
ACCESS=<accessToken>
REFRESH=<refreshToken>

# Profile
curl -s $API/auth/me -H "Authorization: Bearer $ACCESS"

# Create an announcement
curl -s -X POST $API/announcements -H "Authorization: Bearer $ACCESS" -H 'Content-Type: application/json' \
  -d '{"title":"Selling a bicycle","description":"Mountain bike, 21 gears","price":8000,"category":"sale"}'

# List: search, sort, page
curl -s -G "$API/announcements" --data-urlencode "search=bicycle" -d sort=oldest -d page=1

# One announcement
curl -s $API/announcements/1

# Partial update
curl -s -X PATCH $API/announcements/1 -H "Authorization: Bearer $ACCESS" -H 'Content-Type: application/json' \
  -d '{"price":6500}'

# Delete (204, no body)
curl -s -i -X DELETE $API/announcements/1 -H "Authorization: Bearer $ACCESS"

# Refresh tokens (the old refresh token stops working)
curl -s -X POST $API/auth/refresh -H 'Content-Type: application/json' -d "{\"refreshToken\":\"$REFRESH\"}"

# Log out
curl -s -i -X POST $API/auth/logout -H "Authorization: Bearer $ACCESS"
```

The examples use id `1`, which matches a fresh database. Otherwise use the `id` returned by the create call. Non-ASCII search terms must be URL-encoded, which is what `--data-urlencode` does.

## API docs

Swagger UI: <http://localhost:3000/api-docs>. Protected routes show a padlock. Click **Authorize** and paste an access token (without the `Bearer` prefix).

## How authentication works

- **Token payload:** `{ sub: <user id>, type: "access" | "refresh" }`. Refresh tokens also carry a `jti` (random UUID), so two tokens issued in the same second are still different. The `type` claim stops a refresh token from being used as an access token and the other way round.
- **Verification:** `jwt.verify` with `algorithms: ["HS256"]`, then the payload is checked with a Zod schema (`src/utils/jwt.ts`).
- **Register and login:** one transaction deletes the user's old refresh tokens and stores the new one, so each user has one active session. The user row is locked (`SELECT … FOR UPDATE`), so concurrent logins cannot leave two tokens behind.
- **Refresh (rotation):** check the signature → find the record by token value → delete the old token → store the new one. This runs in one transaction under the same user-row lock. Reusing a token, or using it twice in parallel, returns `401`.
- **Logout:** `deleteMany` by `userId`, always `204`. The access token stays valid until its 15 minutes run out (JWTs are stateless).
- **Login errors:** an unknown username and a wrong password both return `Invalid credentials`. For an unknown username a bcrypt comparison still runs, so response time does not reveal whether the user exists.

## Tests

```bash
npm run typecheck
npm test
```

`npm test` applies migrations to the test database from `.env.test`, then runs E2E tests (`node:test` + `fetch` against the server on a random port). Tables are truncated before each test (`TRUNCATE … RESTART IDENTITY`). The test helpers refuse to run if the database name does not end in `_test`. Time is deterministic: `createdAt` is set explicitly, and expired tokens are signed with an `exp` in the past.

| File                                    | What it checks                                                    |
| --------------------------------------- | ----------------------------------------------------------------- |
| `tests/schema.test.ts`                  | Tables, columns, unique indexes, foreign keys, migration, `migrate status` |
| `tests/auth/register.test.ts`           | 201, bcrypt hash, no password in response, 409, token TTLs, validation |
| `tests/auth/login.test.ts`              | 200, identical 401 for both failures, old refresh token replaced  |
| `tests/auth/refresh.test.ts`            | Rotation, reuse and parallel use, signature, expiry               |
| `tests/auth/logout.test.ts`             | Protection, 204 with no body, tokens deleted, repeated logout     |
| `tests/auth/me.test.ts`                 | Protection, exact field set without the password                  |
| `tests/middleware/authenticate.test.ts` | Bearer header, invalid or expired token, `req.user`               |
| `tests/middleware/validate.test.ts`     | 400 with `details` for body, params and query; malformed JSON     |
| `tests/announcements/list.test.ts`      | Response shape, 10 per page, search, sorting                      |
| `tests/announcements/get.test.ts`       | Record with author, 404                                           |
| `tests/announcements/create.test.ts`    | Protection, validation of every field, `userId` from the token, 201 |
| `tests/announcements/update.test.ts`    | Protection, partial update, `{}` → 400, `updatedAt`               |
| `tests/announcements/delete.test.ts`    | Protection, 204 with no body, 404                                 |
| `tests/announcements/ownership.test.ts` | 403 `Access denied` on PATCH and DELETE of someone else's record  |
| `tests/openapi.test.ts`                 | 10 operations, `bearerAuth`, padlocks only on protected routes, `/api-docs` |
| `tests/services/token.service.test.ts`  | Concurrent sessions leave exactly one refresh token               |
| `tests/entrypoints.test.ts`             | `app.ts` and `server.ts` start the server, `/api-docs` → 200, exit 0 |

## Grading criteria map

| Criterion (points)                    | Code                                                                 | Tests                             |
| ------------------------------------- | -------------------------------------------------------------------- | --------------------------------- |
| 1. Prisma schema and migration (8)    | `prisma/schema.prisma`, `prisma/migrations/*_init`                   | `schema.test.ts`                  |
| 2. POST /auth/register (8)            | `src/controllers/auth.controller.ts` → `register`                    | `auth/register.test.ts`           |
| 2. POST /auth/login (6)               | `auth.controller.ts` → `login`, `src/services/token.service.ts`      | `auth/login.test.ts`              |
| 2. POST /auth/refresh (6)             | `auth.controller.ts` → `refresh`, `src/utils/jwt.ts`                 | `auth/refresh.test.ts`            |
| 2. POST /auth/logout (4)              | `auth.controller.ts` → `logout`, `src/routes/auth.routes.ts`         | `auth/logout.test.ts`             |
| 2. GET /auth/me (6)                   | `auth.controller.ts` → `me`                                          | `auth/me.test.ts`                 |
| 3. Authentication middleware (6)      | `src/middleware/authenticate.ts`, `src/types/express.d.ts`           | `middleware/authenticate.test.ts` |
| 3. Validation middleware (6)          | `src/middleware/validate.ts`, `src/validators/*`                     | `middleware/validate.test.ts`     |
| 4. GET /announcements (10)            | `announcements.controller.ts` → `listAnnouncements`                  | `announcements/list.test.ts`      |
| 4. GET /announcements/:id (4)         | `announcements.controller.ts` → `getAnnouncement`                    | `announcements/get.test.ts`       |
| 4. POST /announcements (6)            | `announcements.controller.ts` → `createAnnouncement`                 | `announcements/create.test.ts`    |
| 4. PATCH /announcements/:id (6)       | `announcements.controller.ts` → `updateAnnouncement`                 | `announcements/update.test.ts`    |
| 4. DELETE /announcements/:id (4)      | `announcements.controller.ts` → `deleteAnnouncement`                 | `announcements/delete.test.ts`    |
| 5. Ownership (8)                      | `announcements.controller.ts` → `assertOwnership`                    | `announcements/ownership.test.ts` |
| 6. OpenAPI documentation (12)         | `src/openapi.ts`, `src/docs/*`, `app.ts` (`/api-docs`)               | `openapi.test.ts`                 |

## Project structure

```
bulletin-board-api/
├── prisma/
│   ├── schema.prisma
│   ├── client.ts
│   └── migrations/
├── src/
│   ├── config/env.ts                 # Zod validation of env variables
│   ├── constants/                    # TTLs, limits, error messages, Prisma selects
│   ├── controllers/
│   │   ├── auth.controller.ts
│   │   └── announcements.controller.ts
│   ├── docs/                         # registerPath for every route, response schemas
│   ├── lib/zod.ts                    # z with extendZodWithOpenApi applied
│   ├── middleware/
│   │   ├── authenticate.ts
│   │   ├── validate.ts
│   │   └── error-handler.ts
│   ├── routes/
│   │   ├── auth.routes.ts
│   │   └── announcements.routes.ts
│   ├── services/token.service.ts     # token pair issuing, per-user session lock
│   ├── start-server.ts               # listen + graceful shutdown (shared by app.ts and server.ts)
│   ├── types/                        # AuthUser, Express Request augmentation
│   ├── utils/                        # jwt, LIKE escaping, Prisma error codes
│   ├── validators/
│   │   ├── auth.validator.ts
│   │   └── announcements.validator.ts
│   └── openapi.ts
├── tests/
├── app.ts                            # Express setup, export default app; listens when run directly
├── server.ts                         # entry point for npm run dev / npm start
├── prisma.config.ts
├── .env.example
├── .env.test.example
├── package.json
└── tsconfig.json
```

## Deviations from the boilerplate

- **`app.ts` + `server.ts`.** `app.ts` builds and exports the app. Run directly (`npx tsx app.ts`, as in the boilerplate), it also listens on the port. Importing it (tests, `server.ts`) does not start a server, so tests can bind to a random port. `npm run dev` and `npm start` run `server.ts`. The listen and graceful-shutdown logic lives in one place: `src/start-server.ts`.
- **`/auth/logout` is protected.** The boilerplate README lists logout as public, but the assignment requires a protected route, so the assignment wins.
- **Error handler** moved to `src/middleware/error-handler.ts` and typed with `unknown` instead of `any`.
- **Extra folders** (`src/config`, `constants`, `docs`, `lib`, `services`, `types`, `utils`) keep files small and typed. The folder layout required by the assignment is unchanged.
- **`postinstall: prisma generate`.** Prisma 7 does not generate the client during `migrate dev`.
- **Dependencies.** Prisma packages are bumped to 7.10.1 and `npm audit fix` was applied. `npm audit` still reports 3 high-severity issues in `effect`, a dependency of Prisma's config package; the only fix npm offers is a downgrade to Prisma 6.

## License

ISC

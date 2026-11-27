import { inspect } from "node:util";
import { LOG_EVENT } from "../src/constants/log-events.ts";
import logger from "../src/logger.ts";
import { announcementInput, registerUser } from "./helpers/factories.ts";
import { setupTestServer } from "./helpers/setup.ts";
import { announcementForm, FAKE_CLOUDINARY_URL, FAKE_PUBLIC_ID, pngBlob } from "./helpers/uploads.ts";

const cloudinary = vi.hoisted(() => ({ upload: vi.fn(), destroy: vi.fn() }));

vi.mock("cloudinary", () => ({
  v2: { config: vi.fn(), uploader: { upload: cloudinary.upload, destroy: cloudinary.destroy } },
}));

const api = setupTestServer();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type LogCall = unknown[];

function eventOf([fields]: LogCall): unknown {
  return typeof fields === "object" && fields !== null && "event" in fields ? fields.event : undefined;
}

function eventCalls(spy: { mock: { calls: LogCall[] } }): LogCall[] {
  return spy.mock.calls.filter((call) => eventOf(call) !== undefined);
}

describe("logger", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is a single pino instance configured from the environment", () => {
    expect(logger.level).toBe("silent");
    expect(typeof logger.child).toBe("function");
  });

  it("tags every HTTP request with a unique request id via pino-http", async () => {
    const first = await api()("GET", "/announcements");
    const second = await api()("GET", "/does-not-exist");
    const firstId = first.headers.get("x-request-id") ?? "";

    expect(firstId).toMatch(UUID);
    expect(second.headers.get("x-request-id")).toMatch(UUID);
    expect(second.headers.get("x-request-id")).not.toBe(firstId);
  });

  it("logs each completed request through the shared logger", async () => {
    const info = vi.spyOn(logger, "info");
    const response = await api()("GET", "/announcements?page=1");
    const requestLog = info.mock.calls.find(([, message]) => message === "request completed");

    expect(response.status).toBe(200);
    expect(requestLog?.[0]).toMatchObject({
      res: { statusCode: 200, req: { method: "GET", originalUrl: "/announcements?page=1" } },
      responseTime: expect.any(Number),
    });
  });

  it("logs CORS-rejected requests and preflights too", async () => {
    const info = vi.spyOn(logger, "info");
    const warn = vi.spyOn(logger, "warn");
    const preflight = await api()("OPTIONS", "/announcements", {
      headers: { origin: "http://allowed.example", "access-control-request-method": "POST" },
    });
    const rejected = await api()("GET", "/announcements", { headers: { origin: "http://evil.example" } });

    expect(preflight.status).toBe(204);
    expect(rejected.status).toBe(403);
    expect(info.mock.calls).toContainEqual([
      expect.objectContaining({ res: expect.objectContaining({ statusCode: 204 }) }),
      "request completed",
    ]);
    expect(warn.mock.calls).toContainEqual([
      expect.objectContaining({ res: expect.objectContaining({ statusCode: 403 }) }),
      "request completed",
    ]);
  });

  it("logs registration and login", async () => {
    const info = vi.spyOn(logger, "info");
    const warn = vi.spyOn(logger, "warn");
    const registered = await registerUser(api());

    await api()("POST", "/auth/login", {
      body: { username: registered.user.username, password: registered.password },
    });
    await api()("POST", "/auth/login", {
      body: { username: registered.user.username, password: "wrong-password" },
    });

    expect(info).toHaveBeenCalledWith(
      { event: LOG_EVENT.USER_REGISTERED, userId: registered.user.id },
      "User registered",
    );
    expect(info).toHaveBeenCalledWith(
      { event: LOG_EVENT.USER_LOGGED_IN, userId: registered.user.id },
      "User logged in",
    );
    expect(eventCalls(warn).map(eventOf)).toContain(LOG_EVENT.LOGIN_FAILED);

    const serialized = inspect([...eventCalls(info), ...eventCalls(warn)], { depth: 6 });

    expect(serialized).not.toContain(registered.password);
    expect(serialized).not.toContain(registered.accessToken);
  });

  it("logs announcement creation and photo upload", async () => {
    cloudinary.upload.mockResolvedValue({ secure_url: FAKE_CLOUDINARY_URL, public_id: FAKE_PUBLIC_ID });

    const author = await registerUser(api());
    const info = vi.spyOn(logger, "info");
    const { title, description, price, category } = announcementInput();
    const response = await api()("POST", "/announcements", {
      token: author.accessToken,
      form: announcementForm({ title, description, price: String(price), category }, { blob: pngBlob() }),
    });
    const createdId = (response.body as { id: number }).id;

    expect(response.status).toBe(201);
    expect(info).toHaveBeenCalledWith(
      expect.objectContaining({ event: LOG_EVENT.PHOTO_UPLOADED, userId: author.user.id, publicId: FAKE_PUBLIC_ID }),
      "Announcement photo uploaded",
    );
    expect(info).toHaveBeenCalledWith(
      { event: LOG_EVENT.ANNOUNCEMENT_CREATED, userId: author.user.id, announcementId: createdId, hasImage: true },
      "Announcement created",
    );
  });
});

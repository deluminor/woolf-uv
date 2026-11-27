import { AnnouncementListSchema } from "../../src/docs/schemas.ts";
import {
  numberedTitles,
  registerUser,
  seedAnnouncements,
} from "../helpers/factories.ts";
import { keysOf, parseBody } from "../helpers/http.ts";
import { setupTestServer } from "../helpers/setup.ts";

const api = setupTestServer();

async function list(query = "") {
  const response = await api()("GET", `/announcements${query}`);
  expect(response.status).toBe(200);

  return { response, body: parseBody(AnnouncementListSchema, response) };
}

describe("GET /announcements", () => {
  it("returns data and pagination with total, page, totalPages and perPage", async () => {
    const { response, body } = await list();

    expect(keysOf(response.body)).toEqual(["data", "pagination"]);
    expect(body).toEqual({
      data: [],
      pagination: { total: 0, page: 1, totalPages: 0, perPage: 10 },
    });
  });

  it("is public and includes the author without the password", async () => {
    const { user } = await registerUser(api());

    await seedAnnouncements(user.id, ["Продам ноутбук ASUS"]);
    const { response, body } = await list();
    const [item] = body.data;

    expect(item?.user).toEqual(user);
    expect(response.text).not.toMatch(/password/i);
    expect(keysOf(firstItemOf(response.body))).toEqual([
      "category",
      "createdAt",
      "description",
      "id",
      "imageUrl",
      "price",
      "title",
      "updatedAt",
      "user",
    ]);
  });

  it("returns 10 items per page", async () => {
    const { user } = await registerUser(api());

    await seedAnnouncements(user.id, numberedTitles(23));

    const pages = await Promise.all(
      [1, 2, 3, 4].map((page) => list(`?page=${page}`)),
    );
    const sizes = pages.map(({ body }) => body.data.length);
    const ids = new Set(
      pages.flatMap(({ body }) => body.data.map((item) => item.id)),
    );

    expect(sizes).toEqual([10, 10, 3, 0]);
    expect(ids.size).toBe(23);
    expect(pages[1]?.body.pagination).toEqual({
      total: 23,
      page: 2,
      totalPages: 3,
      perPage: 10,
    });
  });

  it("searches titles case-insensitively, including Cyrillic", async () => {
    const { user } = await registerUser(api());

    await seedAnnouncements(user.id, [
      "Продам НОУТБУК Asus",
      "ноутбук Lenovo",
      "Велосипед гірський",
    ]);

    const cyrillic = await list(`?search=${encodeURIComponent("Ноутбук")}`);
    const latin = await list("?search=ASUS");

    expect(cyrillic.body.data.map((item) => item.title).sort()).toEqual([
      "Продам НОУТБУК Asus",
      "ноутбук Lenovo",
    ]);
    expect(cyrillic.body.pagination.total).toBe(2);
    expect(latin.body.data.map((item) => item.title)).toEqual(["Продам НОУТБУК Asus"]);
  });

  it("treats LIKE wildcards in search as literal characters", async () => {
    const { user } = await registerUser(api());

    await seedAnnouncements(user.id, [
      "Знижка 100% на все",
      "Модель a_b нова",
      "Звичайна річ",
    ]);

    const percent = await list(`?search=${encodeURIComponent("%")}`);
    const underscore = await list(`?search=${encodeURIComponent("_")}`);
    const backslash = await list(`?search=${encodeURIComponent("\\")}`);

    expect(percent.body.data.map((item) => item.title)).toEqual(["Знижка 100% на все"]);
    expect(underscore.body.data.map((item) => item.title)).toEqual(["Модель a_b нова"]);
    expect(backslash.body.pagination.total).toBe(0);
  });

  it("returns everything when search is empty or whitespace", async () => {
    const { user } = await registerUser(api());

    await seedAnnouncements(user.id, numberedTitles(3));

    expect((await list("?search=")).body.pagination.total).toBe(3);
    expect((await list("?search=%20%20")).body.pagination.total).toBe(3);
  });

  it("counts totals with the same filter as the page query", async () => {
    const { user } = await registerUser(api());

    await seedAnnouncements(user.id, [
      ...numberedTitles(12, "Ноутбук"),
      ...numberedTitles(5, "Стіл"),
    ]);
    const { body } = await list(
      `?search=${encodeURIComponent("ноутбук")}&page=2`,
    );

    expect(body.pagination).toEqual({
      total: 12,
      page: 2,
      totalPages: 2,
      perPage: 10,
    });
    expect(body.data.length).toBe(2);
  });

  it("sorts newest first by default and oldest first on request", async () => {
    const { user } = await registerUser(api());
    const titles = numberedTitles(5);

    await seedAnnouncements(user.id, titles);

    const byDefault = (await list()).body.data.map((item) => item.title);
    const newest = (await list("?sort=newest")).body.data.map(
      (item) => item.title,
    );
    const oldest = (await list("?sort=oldest")).body.data.map(
      (item) => item.title,
    );

    expect(byDefault).toEqual([...titles].reverse());
    expect(newest).toEqual(byDefault);
    expect(oldest).toEqual(titles);
  });
});

function firstItemOf(body: unknown): unknown {
  if (
    typeof body !== "object" ||
    body === null ||
    !("data" in body) ||
    !Array.isArray(body.data)
  ) {
    throw new TypeError("Response has no data array");
  }

  return body.data[0];
}

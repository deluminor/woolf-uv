import assert from "node:assert/strict";
import { describe, it } from "node:test";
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
  assert.equal(response.status, 200);

  return { response, body: parseBody(AnnouncementListSchema, response) };
}

describe("GET /announcements", () => {
  it("returns data and pagination with total, page, totalPages and perPage", async () => {
    const { response, body } = await list();

    assert.deepEqual(keysOf(response.body), ["data", "pagination"]);
    assert.deepEqual(body, {
      data: [],
      pagination: { total: 0, page: 1, totalPages: 0, perPage: 10 },
    });
  });

  it("is public and includes the author without the password", async () => {
    const { user } = await registerUser(api());

    await seedAnnouncements(user.id, ["Продам ноутбук ASUS"]);
    const { response, body } = await list();
    const [item] = body.data;

    assert.deepEqual(item?.user, user);
    assert.doesNotMatch(response.text, /password/i);
    assert.deepEqual(keysOf(firstItemOf(response.body)), [
      "category",
      "createdAt",
      "description",
      "id",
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

    assert.deepEqual(sizes, [10, 10, 3, 0]);
    assert.equal(ids.size, 23);
    assert.deepEqual(pages[1]?.body.pagination, {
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

    assert.deepEqual(cyrillic.body.data.map((item) => item.title).sort(), [
      "Продам НОУТБУК Asus",
      "ноутбук Lenovo",
    ]);
    assert.equal(cyrillic.body.pagination.total, 2);
    assert.deepEqual(
      latin.body.data.map((item) => item.title),
      ["Продам НОУТБУК Asus"],
    );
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

    assert.deepEqual(
      percent.body.data.map((item) => item.title),
      ["Знижка 100% на все"],
    );
    assert.deepEqual(
      underscore.body.data.map((item) => item.title),
      ["Модель a_b нова"],
    );
    assert.equal(backslash.body.pagination.total, 0);
  });

  it("returns everything when search is empty or whitespace", async () => {
    const { user } = await registerUser(api());

    await seedAnnouncements(user.id, numberedTitles(3));

    assert.equal((await list("?search=")).body.pagination.total, 3);
    assert.equal((await list("?search=%20%20")).body.pagination.total, 3);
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

    assert.deepEqual(body.pagination, {
      total: 12,
      page: 2,
      totalPages: 2,
      perPage: 10,
    });
    assert.equal(body.data.length, 2);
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

    assert.deepEqual(byDefault, [...titles].reverse());
    assert.deepEqual(newest, byDefault);
    assert.deepEqual(oldest, titles);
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

import { cloudinaryPublicIdFromUrl } from "../../src/utils/cloudinary-public-id.ts";

const CLOUD = "test-cloud";
const BASE = `https://res.cloudinary.com/${CLOUD}/image/upload`;

describe("cloudinaryPublicIdFromUrl", () => {
  it("derives the public id from a secure_url with or without a version", () => {
    expect(cloudinaryPublicIdFromUrl(`${BASE}/v1712345678/announcements/abc123.jpg`, CLOUD)).toBe("announcements/abc123");
    expect(cloudinaryPublicIdFromUrl(`${BASE}/announcements/a-b_c.png`, CLOUD)).toBe("announcements/a-b_c");
  });

  const rejected: Array<[string, string]> = [
    ["another host", "https://example.com/test-cloud/image/upload/v1/announcements/abc.jpg"],
    ["another cloud", "https://res.cloudinary.com/other/image/upload/v1/announcements/abc.jpg"],
    ["plain http", `http://res.cloudinary.com/${CLOUD}/image/upload/v1/announcements/abc.jpg`],
    ["a video resource", `https://res.cloudinary.com/${CLOUD}/video/upload/v1/announcements/abc.mp4`],
    ["a transformation segment", `${BASE}/w_100,h_100/v1/announcements/abc.jpg`],
    ["a folder other than announcements", `${BASE}/v1/avatars/abc.jpg`],
    ["no folder", `${BASE}/v1/abc.jpg`],
    ["path traversal", `${BASE}/v1/announcements/../secret.jpg`],
    ["a query string", `${BASE}/v1/announcements/abc.jpg?x=1`],
    ["a malformed URL", "not a url"],
  ];

  for (const [label, url] of rejected) {
    it(`returns undefined for ${label}`, () => {
      expect(cloudinaryPublicIdFromUrl(url, CLOUD)).toBeUndefined();
    });
  }
});

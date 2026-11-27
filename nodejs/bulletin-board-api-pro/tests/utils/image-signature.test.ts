import { detectImageMime } from "../../src/utils/image-signature.ts";

const bytes = (...values: number[]): Uint8Array => Uint8Array.from(values);
const ascii = (text: string): number[] => [...text].map((char) => char.charCodeAt(0));

describe("detectImageMime", () => {
  it("detects PNG, JPEG and WEBP headers", () => {
    expect(detectImageMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0))).toBe("image/png");
    expect(detectImageMime(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(detectImageMime(bytes(...ascii("RIFF"), 1, 2, 3, 4, ...ascii("WEBP")))).toBe("image/webp");
  });

  it("rejects text, truncated headers and other formats", () => {
    expect(detectImageMime(bytes(...ascii("not an image")))).toBeUndefined();
    expect(detectImageMime(bytes(0x89, 0x50))).toBeUndefined();
    expect(detectImageMime(bytes(...ascii("GIF89a"), 0, 0, 0, 0, 0, 0))).toBeUndefined();
    expect(detectImageMime(bytes(...ascii("RIFF"), 1, 2, 3, 4, ...ascii("WAVE")))).toBeUndefined();
  });
});

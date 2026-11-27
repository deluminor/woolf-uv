const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const RIFF = "RIFF";
const WEBP = "WEBP";

function startsWith(header: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((byte, index) => header[offset + index] === byte);
}

function asciiAt(header: Uint8Array, offset: number, text: string): boolean {
  return startsWith(header, [...text].map((char) => char.charCodeAt(0)), offset);
}

export function detectImageMime(header: Uint8Array): string | undefined {
  if (startsWith(header, PNG_SIGNATURE)) {
    return "image/png";
  }

  if (startsWith(header, JPEG_SIGNATURE)) {
    return "image/jpeg";
  }

  if (asciiAt(header, 0, RIFF) && asciiAt(header, 8, WEBP)) {
    return "image/webp";
  }

  return undefined;
}

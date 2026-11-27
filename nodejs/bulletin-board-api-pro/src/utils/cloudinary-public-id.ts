import { CLOUDINARY_FOLDER, CLOUDINARY_HOST } from "../constants/uploads.ts";

const VERSION_SEGMENT = /^v\d+$/;
const FILE_EXTENSION = /\.[a-z0-9]+$/i;
const SAFE_SEGMENT = /^[\w-]+(\.[a-z0-9]+)?$/i;

export function cloudinaryPublicIdFromUrl(imageUrl: string, cloudName: string): string | undefined {
  if (!URL.canParse(imageUrl)) {
    return undefined;
  }

  const url = new URL(imageUrl);

  if (url.protocol !== "https:" || url.hostname !== CLOUDINARY_HOST || url.search || url.hash) {
    return undefined;
  }

  const [cloud, resourceType, deliveryType, ...rest] = url.pathname.split("/").filter(Boolean);

  if (cloud !== cloudName || resourceType !== "image" || deliveryType !== "upload") {
    return undefined;
  }

  const pathSegments = VERSION_SEGMENT.test(rest[0] ?? "") ? rest.slice(1) : rest;
  const isPlainPath = pathSegments.length > 1 && pathSegments.every((segment) => SAFE_SEGMENT.test(segment));

  if (!isPlainPath || pathSegments[0] !== CLOUDINARY_FOLDER) {
    return undefined;
  }

  return pathSegments.join("/").replace(FILE_EXTENSION, "");
}

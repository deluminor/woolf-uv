const LIKE_SPECIAL_CHARACTERS = /[\\%_]/g;

export function escapeLikePattern(value: string): string {
  return value.replace(LIKE_SPECIAL_CHARACTERS, "\\$&");
}

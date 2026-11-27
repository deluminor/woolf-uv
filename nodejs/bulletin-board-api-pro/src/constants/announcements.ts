export const ANNOUNCEMENTS_PER_PAGE = 10;
export const MAX_PAGE = 1_000_000;

export const SORT_ORDER = {
  NEWEST: "newest",
  OLDEST: "oldest",
} as const;

export const TITLE_MIN_LENGTH = 5;
export const TITLE_MAX_LENGTH = 50;
export const DESCRIPTION_MIN_LENGTH = 10;
export const DESCRIPTION_MAX_LENGTH = 5_000;
export const SEARCH_MAX_LENGTH = 50;

export const POSTGRES_INT_MAX = 2_147_483_647;

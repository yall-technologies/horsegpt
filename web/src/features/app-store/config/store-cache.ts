/** Where a member's Apps list is kept for a few seconds. */
export const storeCacheKey = (userId: string) => `apps:${userId}`;

/** The most member-made apps, or saved entries, one screen shows. */
export const MADE_PAGE = 200;

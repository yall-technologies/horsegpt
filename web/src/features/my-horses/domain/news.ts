export type News = { id: string; at: string; horse: string; words: string; href: string; urgent?: boolean };
/** A missing horse always comes first, then the newest. */
export const newsOrder = (rows: News[]): News[] => [...rows].sort((a, b) => Number(b.urgent ?? false) - Number(a.urgent ?? false) || b.at.localeCompare(a.at));

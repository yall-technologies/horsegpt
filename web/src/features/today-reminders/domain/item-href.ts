/** Where one date of a calendar item opens. */
export const itemHref = (id: string, at?: string | null) => `/calendar/${id}${at ? `?at=${encodeURIComponent(at)}` : ""}`;

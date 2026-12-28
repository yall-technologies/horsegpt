/** Tags typed with commas between them. The database tidies and caps them. */
export const splitTags = (typed: string): string[] => typed.split(",").map((t) => t.trim()).filter(Boolean);

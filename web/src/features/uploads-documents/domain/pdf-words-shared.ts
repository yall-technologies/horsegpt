import "server-only";

export const letters = (t: string) => t.replace(/\s+/g, "").length;

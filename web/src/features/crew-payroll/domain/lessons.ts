import type { Credit } from "../services/rows";
/** Lessons earned by working, less the ones taken. */
export const lessonsLeft = (rows: Pick<Credit, "kind" | "lessons">[]) => rows.reduce((n, r) => n + (r.kind === "earned" ? Number(r.lessons) : -Number(r.lessons)), 0);

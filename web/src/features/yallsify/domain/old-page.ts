import type { OldPage } from "./read-html";
/** What the box shows after an old page was looked at. */
export type OldPageAnswer = { ok: true; from: string; page: OldPage } | { ok: false; message: string } | null;

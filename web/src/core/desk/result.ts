/** What a form shows after it was sent. href: where to go next, when the saved thing has its own screen. */
export type DeskResult = { ok: boolean; message: string; href?: string } | null;
export type DeskAction = (prev: DeskResult, form: FormData) => Promise<DeskResult>;
export const STALE: DeskResult = { ok: false, message: "Reload the page and try again." };
export const wrong = (message: string): DeskResult => ({ ok: false, message });

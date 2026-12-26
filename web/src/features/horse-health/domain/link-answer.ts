import { messagePage } from "./link-page";

// The pages a visitor behind a shared link gets back. Never kept by a browser or listed by a search engine.
export const HEAD = { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" };
export const OFF = 503, BROKEN = 500;
const NOT_FOUND = 404, FINE = 200;
/** What the database says about a link: whether it still works, its photos and papers, and whether it takes a note. */
export type Door = { known: boolean; open?: boolean; files?: string[]; notes?: boolean };
export const page = (html: string, status = FINE) => new Response(html, { status, headers: HEAD });
export const gone = (title: string, status = NOT_FOUND) => page(messagePage(title, "Ask the person who sent it for a new link."), status);

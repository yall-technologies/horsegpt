import { signalArea } from "./signal-area.ts";

const TITLE_MAX = 160;
const PRINT_BYTES = 8;
const HEX = 16;
// What differs between two hits of the same error, or could say who had it. Order matters: whole addresses before their parts.
const DROP: [RegExp, string][] = [
  [/https?:\/\/[^\s"'<>]+/gi, "[address]"],
  [/[^\s@"'<>]+@[^\s@"'<>]+/g, "[email]"],
  [/"[^"]*"|'[^']*'|`[^`]*`|\u201c[^\u201d]*\u201d/g, "[text]"],
  [/\b[\w-]*\d[\w-]*\b/g, "[id]"],
  [/\s+/g, " "],
];

export type ErrorNote = { print: string; area: string; title: string };

const words = (error: unknown): string => {
  const e = error as { name?: unknown; message?: unknown } | null;
  const message = typeof e?.message === "string" ? e.message : typeof error === "string" ? error : "";
  return `${typeof e?.name === "string" ? e.name : "Error"}: ${message || "no message"}`;
};

/** The error without names, numbers, quotes or addresses, so the same error always reads the same. */
export const errorTitle = (error: unknown): string =>
  DROP.reduce((s, [find, put]) => s.replace(find, put), words(error)).trim().slice(0, TITLE_MAX);

/** What is saved about an error: its cleaned words, the part of the app, and a code that is the same for the same error. */
export async function errorNote(error: unknown, path: string): Promise<ErrorNote> {
  const title = errorTitle(error);
  const area = signalArea(path);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${area}|${title}`));
  const print = [...new Uint8Array(hash).slice(0, PRINT_BYTES)].map((b) => b.toString(HEX).padStart(2, "0")).join("");
  return { print, area, title };
}

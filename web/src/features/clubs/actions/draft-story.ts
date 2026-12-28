"use server";
import { aiDraft, asWords } from "@core/desk/ai-draft";
import { isId } from "@core/desk/form";
import { bookEntries, project } from "../data/books";
import { idList } from "../data/ids";
import { clubSwitches } from "../data/switches";
import { hoursText, money } from "../domain/format";

const STORY_CHARS = 2000;

/** A story draft from the book's own lines, only for the rider's family. It fills the box and saves nothing. */
export async function draftStory(book: string): Promise<{ ok: true; draft: string } | { ok: false; error: string }> {
  const gone = { ok: false as const, error: "Reload the page and try again." };
  if (!isId(book) || !(await clubSwitches()).aiBook) return gone;
  const [p, mine] = await Promise.all([project(book), idList("my_club_riders")]);
  if (!p || p.status === "signed" || !mine.includes(p.rider_id)) return gone;
  const { rows } = await bookEntries(book);
  if (rows.length === 0) return { ok: false, error: "Add a few lines to the book first." };
  const lines = rows.map((e) => [e.day, e.kind, e.what, e.minutes ? hoursText(e.minutes) : "", e.cents ? money(e.cents) : ""].filter(Boolean).join(" | "));
  return aiDraft("clubs.story", `<book>\n${lines.join("\n")}\n</book>`, asWords(STORY_CHARS));
}

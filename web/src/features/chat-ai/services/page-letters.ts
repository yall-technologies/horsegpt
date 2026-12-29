import "server-only";
import { liveNumbers } from "@core/policy/live";

/** How much of each web page the AI reads (Admin setting web_page_letters). A missing or bad setting never stops a search: the AI then reads the whole text. */
export async function pageLetters(): Promise<number> {
  try { return (await liveNumbers(["web_page_letters"])).web_page_letters; }
  catch (e) { console.error("web page letters", (e as Error).message); return Infinity; }
}

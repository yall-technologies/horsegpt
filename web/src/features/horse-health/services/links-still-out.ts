import "server-only";
import { liveLinks } from "../data/links";

const STILL_OUT = "Links to this horse's records are still working and may show it. Take them back under Share this report.";
const NOT_CHECKED = "We couldn't check for links to this horse's records. Look under Share this report.";

/** What to tell somebody who just kept a record, or a whole group, to themselves: a link is a copy made on its day, so the ones already sent don't change. Empty when none is out, and it says so when that couldn't be read. */
export async function linksStillOut(animalId: string): Promise<string> {
  const out = await liveLinks(animalId);
  if (out === null) return NOT_CHECKED;
  return out > 0 ? STILL_OUT : "";
}

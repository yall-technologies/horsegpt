import "server-only";
import { liveLinks } from "../data/links";

const STILL_OUT = "Links to this horse's records are still working and may show it. Take them back under Share this report.";

/** What to tell somebody who just kept a record, or a whole group, to themselves: a link is a copy made on its day, so the ones already sent don't change. Empty when none is out. */
export const linksStillOut = async (animalId: string) => ((await liveLinks(animalId)) > 0 ? STILL_OUT : "");

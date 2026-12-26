import "server-only";
import { liveText } from "./live";
import { SPARE_LINES, type MemberLine } from "./spare-lines";

/** One line members see, as Admin wrote it. */
export async function memberLine(key: MemberLine): Promise<string> {
  try {
    return (await liveText(key)) || SPARE_LINES[key];
  } catch (e) {
    console.error("member line", key, (e as Error).message);
    return SPARE_LINES[key];
  }
}

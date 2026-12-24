import type { LiveNow } from "./data/events-types";

const SIGNED_OUT = 401;

/**
 * Asks what changed in an event since the marks the screen was drawn with ("page.board"). Answers "page" when the whole page
 * should be read again, the new board when only that moved, or null when there is nothing new or no answer; the next check tries again.
 */
export function liveCheck(eventId: string, shown: string | null, ask: typeof fetch = fetch) {
  const pageMark = shown?.split(".")[0];
  let boardMark = shown?.split(".")[1];
  let busy = false;
  const read = async <T>(what: string): Promise<T | "signed out" | null> => {
    const r = await ask(`/api/events/${eventId}/${what}`, { cache: "no-store" });
    return r.status === SIGNED_OUT ? "signed out" : r.ok ? ((await r.json()) as T) : null;
  };
  return async (): Promise<"page" | LiveNow | null> => {
    if (busy) return null; // a slow answer is still on its way; asking again would only make it slower
    busy = true;
    try {
      const marks = await read<{ stamp: string }>("stamp");
      if (!marks) return null;
      if (marks === "signed out") return "page";
      const [page, board] = marks.stamp.split(".");
      if (page !== pageMark) return "page";
      if (board === boardMark) return null;
      const now = await read<LiveNow>("live");
      if (now === "signed out") return "page";
      if (now) boardMark = board;
      return now;
    } catch {
      return null; // no signal: keep what is on the screen
    } finally {
      busy = false;
    }
  };
}

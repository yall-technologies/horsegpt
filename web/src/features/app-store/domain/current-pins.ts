import { movedTo } from "../../../core/config/moved-screens.ts";
import { STORE } from "../../catalog.ts";

/** A pinned app whose screen moved becomes the app that holds the screen now. With no such app, the pin is dropped. */
export function currentPins(ids: readonly string[]): string[] {
  const now = ids.flatMap((id) => {
    const to = movedTo(STORE[id as keyof typeof STORE]?.universalPath ?? "");
    if (!to) return [id];
    const home = Object.entries(STORE).find(([, row]) => !row.hiddenFromStore && row.universalPath === to);
    return home ? [home[0]] : [];
  });
  return [...new Set(now)];
}

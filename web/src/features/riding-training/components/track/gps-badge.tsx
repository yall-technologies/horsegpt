import { Badge } from "@core/ui/badge";
import { GPS_WORD, gpsQuality, withinWords } from "../../domain/gps-quality";
import type { Units } from "../../domain/ride-core";

const TONE = { good: "ok", fair: "warn", poor: "danger", none: "neutral" } as const;
const HELP = {
  off: "Location is turned off for HorseGPT. Turn it on in your phone's settings (Settings, then Privacy, then Location), then come back.",
  none: "Looking for GPS signal… Your time keeps running.",
};

/** How good the GPS is right now, in a word and how close it is. */
export function GpsBadge({ accuracy, trouble, goodM, poorM, ignoreM, units }: { accuracy: number | null; trouble: "off" | "none" | null; goodM: number; poorM: number; ignoreM: number; units: Units }) {
  const q = gpsQuality(accuracy, goodM, poorM);
  const help = trouble ? HELP[trouble] : accuracy === null ? "Finding you… Stay outside for the best signal." : accuracy > ignoreM ? "Too weak to add to your route yet. It usually gets better in the open." : null;
  return (
    <div className="grid gap-1">
      <p className="flex flex-wrap items-center gap-2 text-[15px]">
        <span className="font-semibold">GPS</span><Badge tone={TONE[q]}>{GPS_WORD[q]}</Badge>
        {accuracy !== null && <span className="text-muted">within {withinWords(accuracy, units)}</span>}
      </p>
      {help && <p className="text-[15px] text-muted">{help}</p>}
    </div>
  );
}

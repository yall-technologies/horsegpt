import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { Icon, type IconName } from "@core/ui/icons";
import type { PaperLine, PaperState } from "../domain/papers";

const SAY: Record<PaperState, { word: string; tone: "ok" | "warn" | "danger" | "neutral"; icon: IconName }> = {
  ok: { word: "Good", tone: "ok", icon: "check" }, soon: { word: "Runs out soon", tone: "warn", icon: "clock" }, check: { word: "Ask first", tone: "warn", icon: "help" },
  unclear: { word: "No negative result", tone: "warn", icon: "help" }, expired: { word: "Ran out", tone: "danger", icon: "alert" }, missing: { word: "Not on file", tone: "danger", icon: "alert" }, waiting: { word: "At the lab", tone: "warn", icon: "clock" }, positive: { word: "Positive test", tone: "danger", icon: "alert" },
};
export function PaperBadge({ state }: { state: PaperState }) {
  const { word, tone, icon } = SAY[state];
  return <Badge tone={tone}><Icon name={icon} size={16} />{word}</Badge>;
}

/** A day as longDate writes it. The words around it are drawn on their own, so each piece can be swapped for its Spanish. */
const DAY = /([A-Z][a-z]{2} \d{1,2}, \d{4})/;
/** Each paper a horse needs, whether it holds, and until when. */
export function PaperLines({ lines, horseId }: { lines: PaperLine[]; horseId?: string }) {
  return (
    <ul className="grid gap-3">
      {lines.map((l) => (
        <li key={l.key} className="grid gap-1">
          <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{l.label}</span><PaperBadge state={l.state} /></p>
          <p className="long-text">{l.words.split(DAY)}</p>
          {horseId && l.key === "coggins" && l.state === "unclear" && <Link href={`/health/coggins?horse=${horseId}`} className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4">Add the Coggins result</Link>}
        </li>
      ))}
    </ul>
  );
}

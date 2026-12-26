import { Badge } from "@core/ui/badge";
import type { T } from "@core/i18n/index";
import { longDate } from "@/lib/care-dates";
import { endState, stateOf, type LibraryPaper, type PaperState } from "../../domain/library";

export type Days = { today: string; soonBy: string };
const TONE: Record<PaperState, "neutral" | "warn" | "danger" | "ok"> = { waiting: "neutral", check: "warn", retake: "warn", failed: "danger", filed: "ok", trash: "neutral" };

export function StateBadge({ paper, t }: { paper: Pick<LibraryPaper, "status" | "lines_waiting">; t: T }) {
  const state = stateOf(paper);
  return <Badge tone={TONE[state]}>{t(`papers.state.${state}`)}</Badge>;
}

/** "Good until Mar 3, 2027", or that it ran out. In words, with a mark when it needs a look. */
export function EndsOn({ endsOn, days, t }: { endsOn: string | null; days: Days; t: T }) {
  const state = endState(endsOn, days.today, days.soonBy);
  if (!state || !endsOn) return null;
  const words = t(state === "ended" ? "papers.ranOut" : "papers.goodUntil", { date: longDate(endsOn) });
  return state === "fine" ? <span>{words}</span> : <Badge tone={state === "ended" ? "danger" : "warn"}>{words}</Badge>;
}

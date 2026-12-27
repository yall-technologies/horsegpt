import { Badge } from "@core/ui/badge";
import { shortDate } from "@/lib/care-dates";
import type { FieldState } from "../domain/grass";

/** What a field can be used for today, in words. */
export function StateBadges({ state, today }: { state: FieldState | undefined; today: string }) {
  if (!state) return null;
  const clear = !state.on && !state.restUntil && !state.keepOff;
  return (
    <span className="flex flex-wrap gap-2">
      {state.keepOff && <Badge tone="danger">Keep animals off until {shortDate(state.keepOff, today)}</Badge>}
      {state.hayWait && <Badge tone="danger">Don&apos;t cut for hay until {shortDate(state.hayWait, today)}</Badge>}
      {state.on && <Badge tone="teal">Animals on it</Badge>}
      {state.restUntil && <Badge tone="warn">Resting until {shortDate(state.restUntil, today)}</Badge>}
      {clear && <Badge tone="ok">Ready to graze</Badge>}
    </span>
  );
}

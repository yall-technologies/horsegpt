import { ActionForm } from "@/components/community/action-form";
import { removeRunner } from "../actions/remove-runner";
import { scratchRunner } from "../actions/scratch-runner";
import type { Runner } from "../domain/race";

/** Scratch a horse, put it back, or take it out. */
export function RunnerTools({ runners, mayRemove }: { runners: Runner[]; mayRemove: boolean }) {
  return (
    <ul className="grid gap-2">
      {runners.map((e) => (
        <li key={e.id} className="flex flex-wrap items-start gap-2 border-b border-line pb-2">
          <span className="min-w-0 flex-1 basis-40 py-3 long-text">{e.program_no} {e.horse_name}{e.scratched && " (scratched)"}</span>
          {/* Keyed on the saved state, so the button comes back with its new words. */}
          <ActionForm key={String(e.scratched)} action={scratchRunner} variant="ghost" hidden={{ entry: e.id, card: e.card_id, on: e.scratched ? "0" : "1" }}
            submit={<>{e.scratched ? "Put back in" : "Scratch"}<span className="sr-only"> {e.horse_name}</span></>} />
          {mayRemove && <ActionForm action={removeRunner} variant="ghost" hidden={{ entry: e.id, card: e.card_id }} submit={<>Remove<span className="sr-only"> {e.horse_name}</span></>} />}
        </li>
      ))}
    </ul>
  );
}

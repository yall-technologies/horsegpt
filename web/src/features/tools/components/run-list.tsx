import { ButtonLink } from "@core/ui/button";
import { longDate } from "@/lib/care-dates";
import { deleteRunAction } from "../actions/delete-run";
import type { SavedRun } from "../data/runs";
import { formatMs, patternLabel } from "../domain/runs";
import { DeleteButton } from "./delete-button";

const HOW: Record<string, string> = { timer: "Timed here", video: "Timed from video" };

/** Every saved run, newest first, each with Edit and a two-tap Delete. A filmed run is changed on its own page. */
export function RunList({ runs, names, best, filmed }: { runs: SavedRun[]; names: Map<string, string>; best: number | null; filmed: Set<string> }) {
  return (
    <ul className="grid gap-2" data-testid="run-list">
      {runs.map((r) => {
        const spoken = `${formatMs(r.ms, 2)} s, ${longDate(r.date)}`;
        return (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
            <span className="grid min-w-0 gap-0.5 long-text">
              <span><span className="num text-[18px] font-bold">{formatMs(r.ms, 2)} s</span>{r.ms === best && <span className="ml-2 rounded-full bg-gold-soft px-2 py-0.5 text-[13px] font-semibold text-gold-ink">Best</span>}</span>
              <span className="text-[15px] text-muted">
                {longDate(r.date)}{r.horseId && names.has(r.horseId) ? ` · ${names.get(r.horseId)}` : ""} · <span>{patternLabel(r.pattern)}</span>
                {r.eventName ? ` · ${r.eventName}` : ""} · <span>{HOW[r.source] ?? "Typed in"}</span>
              </span>
              {r.splits && r.splits.length > 1 && <span className="text-[14px] text-muted"><span>Splits:</span> <span className="num">{r.splits.map((s) => formatMs(s, 2)).join(" · ")}</span></span>}
              {r.notes && <span className="text-[14px] text-muted">{r.notes}</span>}
            </span>
            <span className="flex flex-wrap items-start gap-2">
              {filmed.has(r.id) ? <ButtonLink href={`/video/${r.id}`} size="sm" aria-label={`Open the video of ${spoken}`}>Open the video</ButtonLink>
                : <ButtonLink href={`/tools/runs/${r.id}`} size="sm" aria-label={`Edit ${spoken}`}>Edit</ButtonLink>}
              <DeleteButton action={deleteRunAction} id={r.id} label="Delete" confirmLabel="Tap again to delete" name={spoken} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

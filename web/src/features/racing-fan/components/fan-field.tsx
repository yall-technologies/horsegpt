import { LoadFailed } from "@/components/social/states";
import { Badge, EmptyState, cx } from "@core/ui";
import { fantasyField, type FanEvent } from "../data/fan";
import { PickButton } from "./fan-forms";

/** Everybody entered at the show, to pick from. `full` stops new picks. */
export async function FanField({ ev, full }: { ev: FanEvent; full: boolean }) {
  const field = await fantasyField(ev.id);
  return (
    <section aria-labelledby="field-h" className="grid grid-cols-1 gap-2">
      <h2 id="field-h" className="text-[18px]">Entered at this show</h2>
      {field.state === "error" ? <LoadFailed what="the entries" href={`/fan?event=${ev.id}`} />
        : field.rows.length === 0 ? <EmptyState icon="horse" title="No entries shown yet" body="When the show office posts entries on HorseGPT, you can pick from them here." />
        : (
          <ul className="grid grid-cols-1 gap-2">
            {field.rows.map((f) => (
              <li key={f.pick_key} className={cx("flex items-center gap-3 rounded-[12px] border bg-card p-3", f.picked ? "border-teal" : "border-line")}>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{f.horse_name}</p>
                  <p className="truncate text-[14.5px] text-muted">{[f.rider_name, f.classes].filter(Boolean).join(" · ")}</p>
                </div>
                {ev.picks_open ? <PickButton event={ev.id} horse={f.horse_name} rider={f.rider_name} picked={f.picked} disabled={!f.picked && full} />
                  : f.picked ? <Badge tone="teal">Picked</Badge> : null}
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}

import { longDate } from "@/lib/care-dates";
import { cogginsGoodUntil } from "@/lib/vaccines";
import { Badge } from "@core/ui/badge";
import { ask } from "../data/call";
import { myAsks } from "../data/asks";
import { healthNumbers } from "../data/numbers";
import { healthSwitches } from "../data/switches";
import { seesHealth, viewerOf } from "../data/viewer";
import { AskForm } from "./ask-form";

type OpenRecord = { id: string; kind: string; kind_name: string; occurred_on: string; next_due_on: string | null; expires_on: string | null; result: string | null };

/** For somebody looking at another member's horse: what the owner opened, and a way to ask for the rest. Nothing for the horse's own people. */
export async function OpenHealth({ animalId, name }: { animalId: string; name: string }) {
  const [on, viewer, sees] = await Promise.all([healthSwitches(), viewerOf(animalId), seesHealth(animalId)]);
  if (!viewer.me || viewer.owns || sees === true || !(on.openGroups || on.asks)) return null;
  const [open, asks, numbers] = await Promise.all([on.openGroups ? ask<OpenRecord>("health_open_records", { p_animal: animalId }) : null, on.asks ? myAsks() : null, healthNumbers()]);
  const waiting = asks?.rows.some((a) => a.mine && a.animalId === animalId && a.status === "waiting"), rows = open?.rows ?? [];
  const until = (r: OpenRecord) => (r.kind === "coggins" ? cogginsGoodUntil(r.occurred_on, r.result, r.expires_on, numbers.daysheet_coggins_months) : r.expires_on);
  return (
    <section aria-labelledby="h-open" className="mb-5 grid gap-3">
      <h2 id="h-open">{rows.length ? "What the owner shows" : "Health records are private"}</h2>
      {rows.length > 0 && (
        <ul className="overflow-hidden rounded-[16px] border border-line bg-card">
          {rows.map((r) => ({ ...r, expires_on: until(r) })).map((r) => (
            <li key={r.id} className="border-b border-line px-4 py-3 last:border-b-0">
              <p className="font-semibold long-text">{r.kind_name}</p>
              <p className="text-[15px] text-muted long-text">{[longDate(r.occurred_on), r.result, r.expires_on && `good until ${longDate(r.expires_on)}`, r.next_due_on && `next ${longDate(r.next_due_on)}`].filter(Boolean).join(" · ")}</p>
            </li>
          ))}
        </ul>
      )}
      {on.asks && (
        <div className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
          {waiting ? <p className="flex flex-wrap items-center gap-2">You asked the owner to show {name}&apos;s records. <Badge tone="warn">Waiting for an answer</Badge></p>
            : <><p>{rows.length ? `Need more than this? Ask to see all of ${name}'s records.` : `Only ${name}'s own people see them. You can ask the owner.`}</p><AskForm animalId={animalId} /></>}
        </div>
      )}
    </section>
  );
}

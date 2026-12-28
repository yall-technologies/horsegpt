import { Badge } from "@core/ui/badge";
import type { ClipRow } from "../../data/clips";
import { clockTime } from "../../domain/draw-order";
import { clipPlay } from "./clip-link";
import { ClipWatch } from "./clip-watch";
import { ClaimClip } from "./claim-clip";

export function ClipCard({ clip: c, horses, horsesFailed }: { clip: ClipRow; horses: { id: string; name: string }[]; horsesFailed: boolean }) {
  const start = Number(c.start_s), end = Number(c.end_s);
  const title = `${c.horse_name ?? "Horse not named"}, ${c.rider_name ?? "rider not named"}`;
  const paid = c.fee_cents > 0;
  return (
    <li className="grid min-w-0 content-start gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="grid gap-1">
        <h2 className="long-text text-[17px]">{title}</h2>
        <p className="long-text text-[15px] text-muted">{c.event_name} · draw {c.draw_no} · starts at {clockTime(start)} in the event&apos;s video</p>
        <p>
          {c.mine ? <Badge tone={c.claim_state === "claimed" ? "ok" : "warn"}>{c.claim_state === "claimed" ? "Yours" : "Waiting for staff"}</Badge>
            : c.claim_state !== "open" && <Badge>Already claimed</Badge>}
        </p>
      </div>
      <ClipWatch play={clipPlay(c.stream_url, start, end)} label={`${title} at ${c.event_name}`} />
      {c.claim_state === "open" && paid && <p className="text-[15px]">This clip has a fee. It can&apos;t be claimed yet, because payments aren&apos;t open.</p>}
      <ClaimClip clip={c.id} open={c.claim_state === "open" && !paid} horses={horses} failed={horsesFailed} />
    </li>
  );
}

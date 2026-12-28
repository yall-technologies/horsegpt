import Link from "next/link";
import { DeskForm } from "@core/desk/desk-form";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { setRider } from "../actions/set-rider";
import type { Rider } from "../data/roster";
import { money } from "../domain/format";

export function RiderCard({ r, group, leads }: { r: Rider; group: string; leads: boolean }) {
  const waiting = r.status === "asked";
  return (
    <Card className="grid gap-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-[19px] long-text">{r.name}</h3>
        <Badge tone={waiting ? "warn" : "ok"}>{waiting ? "Waiting for a yes" : "In the club"}</Badge>
      </div>
      <p className="text-muted long-text">{[r.office, r.school, r.grade && `Grade ${r.grade}`].filter(Boolean).join(". ")}</p>
      {!waiting && <p>{r.owes_cents > 0 ? `Owes ${money(Number(r.owes_cents))}` : "No dues owed"}. {r.has_health ? "Health form on file" : "No health form"}.</p>}
      <Link href={`/clubs/${group}/rider/${r.id}`} className="inline-flex min-h-12 items-center underline">Open this rider</Link>
      {waiting && leads && (
        <div className="flex flex-wrap items-start gap-2">
          <DeskForm action={setRider} submit="Yes, add them" small hidden={{ rider: r.id, to: "in" }} />
          <DeskForm action={setRider} submit="No" variant="danger" small hidden={{ rider: r.id, to: "left" }} />
        </div>
      )}
    </Card>
  );
}

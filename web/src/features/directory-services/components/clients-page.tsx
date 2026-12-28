import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { LoadFailed } from "@/components/social/states";
import { bizSwitches } from "../data/switches";
import { clientsOf } from "../data/work";
import type { Client } from "../domain/types";
import { dayText } from "../domain/words";
import { ClientForm } from "./client-form";
import { Fold, Quiet, Row } from "./frame";
import { needBusiness, ProFrame } from "./pro-frame";

const list = (rows: Client[], at: string) => <ul className="grid gap-2">{rows.map((c) => <Row key={c.id}><div className="flex flex-wrap items-center gap-2"><Link href={`${at}/clients/${c.id}`} className="min-w-0 flex-1 text-[18px] font-semibold long-text">{c.name}</Link>{c.member && <Badge tone="teal">On HorseGPT</Badge>}</div><p className="text-[15px] text-muted">{[c.place, c.horses.join(", "), c.last_on && `Last visit ${dayText(c.last_on)}`, c.next_on && `Next ${dayText(c.next_on)}`].filter(Boolean).join(" · ") || "No visits yet"}</p></Row>)}</ul>;
/** Everybody this business works for, soonest due first. Only the business sees it. */
export async function ClientsPage({ params }: { params: Promise<{ id: string }> }) {
  const b = await needBusiness((await params).id), at = `/directory/pro/${b.id}`, [r, on] = await Promise.all([clientsOf(b.id), bizSwitches()]);
  const here = r.rows.filter((c) => !c.gone_at), gone = r.rows.filter((c) => c.gone_at);
  return (
    <ProFrame b={b} tab="clients">
      {!on.workbooks ? <Quiet>Clients and visits are switched off right now. Nothing was lost.</Quiet> : r.state === "error" ? <LoadFailed what="your clients" href={`${at}/clients`} /> : (
        <>
          {here.length ? list(here, at) : <Quiet>No clients yet. Anybody who says yes to your quote is added by itself, or add one below.</Quiet>}
          <Fold title="Add a client" open={here.length === 0}><ClientForm page={b.id} /></Fold>
          {gone.length > 0 && <Fold title={`Not clients any more (${gone.length})`}>{list(gone, at)}</Fold>}
        </>
      )}
    </ProFrame>
  );
}

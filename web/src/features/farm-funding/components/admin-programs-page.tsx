import type { Metadata } from "next";
import { getTz } from "@core/config/tz";
import { liveNumbers } from "@core/policy/live";
import { Badge } from "@core/ui/badge";
import { MoreBox } from "@core/ui/more-box";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { lossChoices } from "../data/choices";
import { programs } from "../data/programs";
import { isStale, KINDS } from "../domain/program";
import { Failed } from "./frame";
import { ProgramForm } from "./program-form";

export const adminProgramsMetadata: Metadata = { title: "Farm programs" };
/** Admin: the loans, grants, disaster programs and scholarships FarmFund lists. A change shows to members right away. */
export async function AdminProgramsPage() {
  const [{ state, rows }, { kinds }, tz, { farmfund_stale_days: staleDays }] = await Promise.all([programs(true), lossChoices(), getTz(), liveNumbers(["farmfund_stale_days"] as const)]);
  const today = todayIn(tz), keys = kinds.map((k) => k.key);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader title="Farm programs" sub="The loans, grants, disaster help and scholarships FarmFund lists. Read the official page before you change a fact, and set the day you read it. Every change goes in the audit log." />
      {state !== "ok" ? <Failed what="The programs didn't load." /> : (
        <ul className="grid gap-3" aria-label="Programs">{rows.map((p) => (
          <li key={p.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
            <div className="flex flex-wrap items-center gap-2"><h2 className="long-text min-w-0 text-[18px]">{p.name}</h2><Badge>{KINDS[p.kind]}</Badge>{!p.active && <Badge>Off</Badge>}{isStale(p, today, staleDays) && <Badge tone="warn">Needs a new check</Badge>}</div>
            <p className="text-muted">{p.agency}{p.checkedOn && <>. <span>Read on</span> <span className="num">{longDate(p.checkedOn)}</span></>}</p>
            <p><a href={p.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center">Where these facts come from</a></p>
            <MoreBox key={JSON.stringify(p)} title="Change this program"><ProgramForm p={p} lossKinds={keys} /></MoreBox>
          </li>))}</ul>
      )}
      <MoreBox key={rows.length} title="Add a program"><ProgramForm lossKinds={keys} /></MoreBox>
    </div>
  );
}

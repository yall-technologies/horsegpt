import { getTz } from "@core/config/tz";
import { LoadFailed } from "@/components/social/states";
import { jobsOf } from "../data/work";
import type { JobStage } from "../domain/types";
import { JobCard } from "./job-card";
import { Fold, Part, Quiet } from "./frame";
import { needBusiness, ProFrame } from "./pro-frame";

const GROUPS: readonly (readonly [string, string, readonly JobStage[]])[] = [["new", "Pick a day", ["yes"]], ["open", "Coming up and in progress", ["set", "doing"]], ["unpaid", "Done, waiting to be paid", ["done"]]];
export async function ProJobsPage({ params }: { params: Promise<{ id: string }> }) {
  const b = await needBusiness((await params).id), [list, tz] = await Promise.all([jobsOf(b.id), getTz()]);
  const over = list.rows.filter((j) => j.stage === "paid" || j.stage === "off");
  const cards = (rows: typeof list.rows) => <ul className="grid gap-3">{rows.map((j) => <JobCard key={j.id} j={j} tz={tz} business />)}</ul>;
  return (
    <ProFrame b={b} tab="jobs">
      {list.state === "error" ? <LoadFailed what="your jobs" href={`/directory/pro/${b.id}/jobs`} /> : list.rows.length === 0 ? <Quiet>No jobs yet. When somebody says yes to your quote, the job starts here.</Quiet> : (
        <>
          {GROUPS.map(([id, title, stages]) => { const rows = list.rows.filter((j) => stages.includes(j.stage)); return rows.length > 0 && <Part key={id} id={id} title={title}>{cards(rows)}</Part>; })}
          {over.length > 0 && <Fold title={`Finished (${over.length})`}>{cards(over)}</Fold>}
        </>
      )}
      <p className="text-[14.5px] text-muted">&ldquo;Paid&rdquo; is your own note. Money goes from your client to you directly.</p>
    </ProFrame>
  );
}

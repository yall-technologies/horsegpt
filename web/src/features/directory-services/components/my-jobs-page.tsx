import { Tabs } from "@core/ui/tabs";
import { LoadFailed } from "@/components/social/states";
import { jobsOf } from "../data/work";
import { getTz } from "@core/config/tz";
import { BizFrame, Quiet } from "./frame";
import { JobCard } from "./job-card";
import { ASK_TABS } from "./my-asks-page";

export async function MyJobsPage() {
  const [list, tz] = await Promise.all([jobsOf(null), getTz()]);
  return (
    <BizFrame title="My requests and jobs" back={{ href: "/directory", label: "Find a pro" }}>
      <Tabs label="Requests and jobs" current="jobs" items={ASK_TABS} />
      {list.state === "error" ? <LoadFailed what="your jobs" href="/directory/asks/jobs" /> : list.rows.length === 0 ? <Quiet>No jobs yet. When you say yes to a quote, it moves here.</Quiet>
        : <ul className="grid gap-3" aria-label="My jobs">{list.rows.map((j) => <JobCard key={j.id} j={j} tz={tz} business={false} />)}</ul>}
      <p className="text-[14.5px] text-muted">You pay each business directly. HorseGPT only keeps track.</p>
    </BizFrame>
  );
}

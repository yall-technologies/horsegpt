import Link from "next/link";
import { Badge, Icon } from "@/components/ui";
import type { JobRow } from "@/lib/data/jobs";
import { JOB_KIND_LABEL } from "./kinds";

const STATUS: Record<string, string> = { filled: "Filled", closed: "Closed", hidden: "Hidden for review", expired: "Ended" };
const day = (s: string) => new Date(`${s.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function JobCard({ job }: { job: JobRow }) {
  const place = [job.city, job.state].filter(Boolean).join(", ");
  return (
    <article aria-labelledby={`j-${job.id}`} className="grid gap-1.5 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <p className="flex flex-wrap items-center gap-2">
        <Badge tone="teal">{JOB_KIND_LABEL[job.kind] ?? "Job"}</Badge>
        {job.housing && <Badge>Housing included</Badge>}
        {STATUS[job.status] && <Badge tone={job.status === "hidden" ? "danger" : "neutral"}>{STATUS[job.status]}</Badge>}
      </p>
      <h2 id={`j-${job.id}`} className="text-[19px] long-text"><Link href={`/jobs/${job.id}`}>{job.title}</Link></h2>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-[15px] text-muted">
        {place && <span className="flex items-center gap-1"><Icon name="pin" size={16} />{place}</span>}
        {job.discipline && <span>{job.discipline}</span>}
        {job.pay_text && <span>{job.pay_text}</span>}
      </p>
      <p className="text-[14px] text-muted">
        Posted {day(job.created_at)} by {job.page_name ?? job.poster_name ?? "a member"} · open until {day(job.expires_on)}
        {job.mine && job.contacts !== null && <> · {job.contacts} {job.contacts === 1 ? "person" : "people"} wrote to you</>}
      </p>
    </article>
  );
}

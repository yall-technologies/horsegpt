import { cache } from "react";
import { pageTitle } from "@core/data/page-title";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getJob } from "@/lib/data/jobs";
import { Badge, Button, Card, EmptyState, Icon, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { JobContactForm } from "@/components/jobs/contact-form";
import { ReportJob } from "@/components/jobs/report-job";
import { JOB_KIND_LABEL } from "@/components/jobs/kinds";
import { YOUTH_RULE_TEXT } from "@/lib/social-core";
import { setJobStatus } from "../actions";

const readJob = cache(getJob);
export const generateMetadata = pageTitle<{ id: string }>("Job", async ({ id }) => (UUID.test(id) ? (await readJob(id)).job?.title : null));
const day = (s: string) => new Date(`${s.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DONE: Record<string, string> = {
  filled: "Marked as filled. It no longer takes answers.",
  closed: "Post closed. It no longer takes answers.",
  open: "Your post is open again.",
  failed: "That didn't save. Check your signal and try again.",
};

const CANT: Record<string, string> = {
  minor: "Job posts are answered by members 18 or older. You can still read the board.",
  closed: "This post isn't taking answers any more.",
  contacted: "You've written to them. Their answer shows up in your messages.",
  youth_rule: YOUTH_RULE_TEXT,
  unavailable: "You can't message this member.",
};

export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ posted?: string; done?: string }> }) {
  const { id } = await params;
  const { posted, done } = await searchParams;
  if (!UUID.test(id)) notFound();
  const { job, state } = await readJob(id);
  const back = <Link href="/jobs" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Horse jobs</Link>;
  if (state === "missing") return <div className="mx-auto grid max-w-[680px] gap-4"><div>{back}</div><EmptyState icon="search" title="The jobs board isn't switched on yet" body="Soon job posts will show here." /></div>;
  if (state === "error") return <div className="mx-auto grid max-w-[680px] gap-4"><div>{back}</div><LoadFailed what="this job" href={`/jobs/${id}`} /></div>;
  if (!job) notFound();
  const place = [job.city, job.state].filter(Boolean).join(", ");
  const poster = job.page_name ?? job.poster_name ?? "the poster";

  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <div>{back}</div>
      {done && job.mine && DONE[done] && (done === "failed"
        ? <p role="alert" className="error-box">{DONE[done]}</p>
        : <p role="status" className="rounded-[14px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 text-ok">{DONE[done]}</p>)}
      {posted && job.mine && <p role="status" className="rounded-[14px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 text-ok">Your job is posted. When someone answers, it shows up in your messages.</p>}
      <div>
        <p className="mb-2 flex flex-wrap items-center gap-2">
          <Badge tone="teal">{JOB_KIND_LABEL[job.kind] ?? "Job"}</Badge>
          {job.housing && <Badge>Housing included</Badge>}
          <Badge>18 and older</Badge>
          {job.status !== "open" && <Badge tone={job.status === "hidden" ? "danger" : "neutral"}>{job.status === "hidden" ? "Hidden for review" : job.status === "filled" ? "Filled" : job.status === "expired" ? "Ended" : "Closed"}</Badge>}
        </p>
        <PageHeader title={job.title} sub={<>
          {place && <span className="mr-3 inline-flex items-center gap-1"><Icon name="pin" size={16} />{place}</span>}
          {job.discipline && <span className="mr-3">{job.discipline}</span>}
          {job.pay_text && <span>{job.pay_text}</span>}
        </>} />
      </div>
      <Card className="grid gap-3">
        <p className="whitespace-pre-line long-text">{job.description}</p>
        <p className="text-[14.5px] text-muted">
          Posted {day(job.created_at)} by {job.page_slug ? <Link href={`/profiles/${job.page_slug}`}>{job.page_name}</Link> : poster} · open until {day(job.expires_on)}
        </p>
      </Card>

      {job.mine ? (
        <Card tone="cream" className="grid gap-3">
          <p className="font-semibold">{job.contacts ?? 0} {job.contacts === 1 ? "person has" : "people have"} written to you about this post.</p>
          <p className="text-[15px]">Their messages are in <Link href="/messages">Messages</Link>.</p>
          <div className="flex flex-wrap gap-2">
            {job.status === "open" ? (
              <>
                <form action={setJobStatus}><input type="hidden" name="job" value={job.id} /><input type="hidden" name="what" value="filled" /><Button type="submit" size="sm" variant="primary" icon="check">Mark as filled</Button></form>
                <form action={setJobStatus}><input type="hidden" name="job" value={job.id} /><input type="hidden" name="what" value="closed" /><Button type="submit" size="sm">Close the post</Button></form>
              </>
            ) : job.status === "filled" || job.status === "closed" ? (
              <form action={setJobStatus}><input type="hidden" name="job" value={job.id} /><input type="hidden" name="what" value="open" /><Button type="submit" size="sm">Open it again</Button></form>
            ) : null}
            <form action={setJobStatus}><input type="hidden" name="job" value={job.id} /><input type="hidden" name="what" value="delete" /><Button type="submit" size="sm" variant="danger" icon="trash">Delete</Button></form>
          </div>
          {job.status === "hidden" && <p className="text-[15px]">Members reported this post, so it&rsquo;s hidden until a person reviews it.</p>}
        </Card>
      ) : (
        <>
          <section aria-labelledby="ans-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
            <h2 id="ans-h" className="text-[18px]">Answer this post</h2>
            {job.can_contact === "ok" ? <JobContactForm jobId={job.id} poster={poster} />
              : <p className="text-[15.5px]">{CANT[job.can_contact] ?? "You can't answer this post."}{job.can_contact === "contacted" && <> <Link href="/messages">Open messages</Link>.</>}</p>}
          </section>
          <ReportJob jobId={job.id} reported={job.reported} />
        </>
      )}
    </div>
  );
}

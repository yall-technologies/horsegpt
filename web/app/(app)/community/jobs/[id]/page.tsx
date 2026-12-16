import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ButtonLink, Card, Icon, PageHeader } from "@/components/ui";
import { StatusButtons } from "@/components/community/bits";
import { ApplyForm, SaveJobButton } from "@/components/community/job-forms";
import { ReportMember } from "@/components/community/safety";
import { BackLink, Facts, LoadFailed, NotOnYet, Saved } from "@/components/community/view";
import { jobStatusAction } from "../../actions";
import { jobKindLabel, place } from "@/lib/community";
import { getJob, jobApplicants, myApplication, myId, savedJobIds } from "@/lib/data/community-board";

export const metadata: Metadata = { title: "Job" };
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const r = await getJob(id);
  if (r.state === "missing") return <NotOnYet what="Jobs" icon="ribbon" />;
  if (r.state === "error") return <LoadFailed what="This job" href={`/community/jobs/${id}`} />;
  const j = r.rows[0];
  if (!j) notFound();
  const me = await myId();
  const mine = j.poster_id === me;
  const [applicants, mineApp, saved] = await Promise.all([mine ? jobApplicants(id) : null, mine ? null : myApplication(id), savedJobIds()]);
  return (
    <div className="mx-auto max-w-5xl">
      <BackLink href={mine ? "/community/jobs?tab=mine" : "/community/jobs"}>Jobs board</BackLink>
      <Saved show={sp.saved === "1"}>Saved. Members can see your post on the board.</Saved>
      <PageHeader title={j.role} sub={[j.profile?.name, place(j.city, j.state)].filter(Boolean).join(" · ") || undefined}
        action={mine ? <ButtonLink href={`/community/jobs/${id}/edit`} icon="pencil">Edit</ButtonLink> : <SaveJobButton id={id} saved={saved.has(id)} />}>
        <p className="mt-2 flex flex-wrap gap-1.5">
          <Badge tone={j.kind === "working_student" ? "teal" : "neutral"}>{jobKindLabel(j.kind)}</Badge>
          {j.status === "filled" ? <Badge tone="warn">Filled</Badge> : <Badge tone="ok">Open</Badge>}
        </p>
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid content-start gap-5">
          <Card>
            <Facts items={[
              ["Discipline", j.discipline], ["Where", place(j.city, j.state)], ["Pay", j.pay_text],
              ["Housing", j.housing ? "Included" : "Not included"], ["Starts", j.start_on ? day(j.start_on) : null],
              ["Posted", day(j.created_at.slice(0, 10))],
            ]} />
          </Card>
          {j.details && <Card><h2 className="mb-2 text-[18px]">Details</h2><p className="long-text whitespace-pre-line">{j.details}</p></Card>}
          {mine && (
            <Card>
              <h2 className="mb-3 text-[18px]">Replies</h2>
              {!applicants || applicants.state === "error" ? <LoadFailed what="Replies" href={`/community/jobs/${id}`} />
                : applicants.rows.length === 0 ? <p className="text-muted">No replies yet. Members who reply show here.</p> : (
                  <ul className="grid divide-y divide-line" aria-label="Replies">
                    {applicants.rows.map((a) => (
                      <li key={a.id} className="grid gap-1.5 py-3">
                        <p className="font-semibold">{a.name}</p>
                        <p className="long-text whitespace-pre-line text-[15.5px]">{a.note}</p>
                        <p><Link href={`/messages/new?to=${a.applicant_id}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold"><Icon name="chat" size={18} />Message {a.name}</Link></p>
                      </li>
                    ))}
                  </ul>
                )}
            </Card>
          )}
        </div>
        <div className="grid content-start gap-4">
          {mine ? (
            <Card tone="cream">
              <h2 className="mb-2 text-[17px]">Your post</h2>
              <p className="mb-3 text-[15px] text-muted">{j.status === "filled" ? "It's off the board. Open it again if the spot comes back." : "Found someone? Mark it filled and it leaves the board."}</p>
              <StatusButtons action={jobStatusAction} id={id} buttons={[
                j.status === "open" ? { op: "filled", label: "Mark filled", pending: "Saving…", variant: "primary" } : { op: "open", label: "Open again", pending: "Saving…" },
                { op: "delete", label: "Delete", pending: "Deleting…", variant: "danger", confirm: "Delete this post and its replies?" },
              ]} />
            </Card>
          ) : j.status === "filled" ? (
            <Card tone="cream"><p className="font-semibold">This spot is filled.</p><p className="text-muted">Save the search and check back, or look at other jobs.</p></Card>
          ) : (
            <Card>
              <h2 className="mb-3 text-[18px]">Interested?</h2>
              <ApplyForm id={id} sent={mineApp?.note ?? null} />
              <p className="mt-3 text-[15px]"><Link href={`/messages/new?to=${j.poster_id}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold"><Icon name="chat" size={18} />Or message the poster</Link></p>
            </Card>
          )}
          {!mine && <ReportMember userId={j.poster_id} what="this post" back={`/community/jobs/${id}`} />}
        </div>
      </div>
    </div>
  );
}

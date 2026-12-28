import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { coachingComments, coachingLog } from "../data/coaching";
import { Button, ButtonLink, Card, EmptyState, Icon, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { VideoReview } from "../components/coaching/video-review";
import { ShareWithCoach } from "../components/coaching/share-more";
import { fmtTime } from "../components/coaching/time";
import { stopSharing } from "../actions/stop-sharing";
import { ISO_DATE_CHARS } from "@core/config/units";

const AI_COMMENTS = 8;
const AI_QUESTION_CHARS = 600;

export const coachingLogMetadata: Metadata = { title: "Ride video" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const day = (s: string) => new Date(`${s.slice(0, ISO_DATE_CHARS)}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export async function CoachingLogPage({ params, searchParams }: { params: Promise<{ logId: string }>; searchParams: Promise<{ shared?: string; ai?: string }> }) {
  const { logId } = await params;
  const { shared, ai } = await searchParams;
  if (!UUID.test(logId)) notFound();
  const [{ log, videoUrl, state }, comments] = await Promise.all([coachingLog(logId), coachingComments(logId)]);
  const back = <Link href="/coaching" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Coaching</Link>;
  if (state === "missing") return <div className="mx-auto grid max-w-[760px] gap-4"><div>{back}</div><EmptyState icon="video" title="Coaching isn't switched on yet" body="Soon ride videos and coach comments show here." /></div>;
  if (state === "error") return <div className="mx-auto grid max-w-[760px] gap-4"><div>{back}</div><LoadFailed what="this ride" href={`/coaching/${logId}`} /></div>;
  if (!log) notFound();
  const rider = log.role === "rider";
  const title = log.what || "Ride";
  const fromCoach = comments.rows.filter((c) => !c.from_rider);
  // AI feedback: the rider's own notes and the coach's comments go to the chat as a question (never the video).
  const question = rider ? [
    `I'd like riding feedback on a ${log.kind} from ${day(log.on_date)}${log.horse_name ? ` on ${log.horse_name}` : ""}: ${title}.`,
    log.notes ? `My notes: ${log.notes}` : "",
    fromCoach.length ? `My coach's comments: ${fromCoach.slice(0, AI_COMMENTS).map((c) => `at ${fmtTime(c.at_ms)}, ${c.body}`).join("; ")}` : "",
    "What should I work on next, and what exercises would help?",
  ].filter(Boolean).join(" ").slice(0, AI_QUESTION_CHARS) : "";

  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div>{back}
        <PageHeader title={title} sub={`${day(log.on_date)}${log.horse_name ? ` · ${log.horse_name}` : ""}${rider ? "" : ` · ${log.rider_name ?? "Rider"}'s ride`}`} />
      </div>
      {ai && rider && !shared && <p role="status" className="rounded-[14px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 text-ok">Saved. Tap Get AI feedback below when you are ready.</p>}
      {shared && rider && <p role="status" className="rounded-[14px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 text-ok">Shared. Your coach gets a notice, and their comments show up here.</p>}
      {log.share_note && (
        <p className="rounded-[14px] border border-line bg-side px-4 py-3 text-[15.5px]"><span className="font-semibold">{rider ? "Your note to the coach: " : "Note from the rider: "}</span>{log.share_note}</p>
      )}
      {comments.state === "error" && <LoadFailed what="the comments" href={`/coaching/${logId}`} />}
      <VideoReview logId={log.log_id} videoUrl={videoUrl} comments={comments.rows} canComment title={title} ownRide={rider} />

      {rider && (
        <>
          <Card tone="cream" className="grid gap-2">
            <h2 className="text-[18px]">Ask HorseGPT</h2>
            <p className="text-[15.5px]">Sends your notes{fromCoach.length ? " and your coach's comments" : ""} to the chat as a question. The video itself is not sent.</p>
            {log.notes && <p className="text-[15px] text-muted long-text">Your notes: {log.notes}</p>}
            <ButtonLink href={`/chat?q=${encodeURIComponent(question)}`} variant="primary" icon="chat" className="sm:justify-self-start">Get AI feedback</ButtonLink>
          </Card>
          <Card className="grid gap-3">
            <h2 className="text-[18px]">Who can watch</h2>
            {(log.coaches ?? []).length === 0 ? <p className="text-muted">Only you. It isn&rsquo;t shared with anyone now.</p> : (
              <ul className="grid gap-2">
                {(log.coaches ?? []).map((c) => (
                  <li key={c.share_id} className="flex flex-wrap items-center gap-3">
                    <span className="min-w-0 flex-1 font-semibold">{c.name}</span>
                    <form action={stopSharing}>
                      <input type="hidden" name="share" value={c.share_id} /><input type="hidden" name="log" value={log.log_id} />
                      <Button type="submit" size="sm" variant="ghost" aria-label={`Stop sharing with ${c.name}`}>Stop sharing</Button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <ShareWithCoach logId={log.log_id} />
          </Card>
        </>
      )}
    </div>
  );
}

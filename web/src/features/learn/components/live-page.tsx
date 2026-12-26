import Link from "next/link";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, buttonClass } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet } from "@/components/learn/parts";
import { VideoEmbed } from "@/components/learn/video-embed";
import { courseHref, isUuid } from "@/lib/learn-core";
import { cancelLive, seatLive } from "../actions/together";
import { liveLesson, type Live } from "../data/together";
import { learnSwitches } from "../data/switches";
import { seatsWords } from "../domain/together";
import { LiveCalendar } from "./live-calendar";
import { QuickForm } from "./quick-form";
import { ReportItem } from "./report-item";
import { When } from "./when";

// The one main thing to do: join, or go to the course that unlocks it, or take a seat.
function Actions({ l }: { l: Live }) {
  const open = !l.over && !l.cancelled;
  const full = l.seats !== null && l.taken >= l.seats;
  const canSeat = open && !l.mine && !l.seated && !l.locked;
  return (
    <div className="grid gap-3">
      {open && l.join_url && (
        <a href={l.join_url} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "md", "w-full sm:w-auto sm:justify-self-start")}>Join the lesson</a>
      )}
      {l.locked && l.course_slug && (
        <>
          <p className="text-muted">This live lesson comes with a course. Get the course first, then save your seat.</p>
          <ButtonLink href={courseHref(l.course_slug)} variant="primary" className="w-full sm:w-auto sm:justify-self-start">Go to the course</ButtonLink>
        </>
      )}
      {canSeat && full && <p className="font-semibold">Every seat is taken.</p>}
      {canSeat && !full && <QuickForm action={seatLive} hidden={{ id: l.id, on: "1" }} label="Save my seat" />}
      {open && !l.mine && l.seated && <QuickForm action={seatLive} hidden={{ id: l.id, on: "0" }} label="Give my seat back" variant="secondary" />}
      {open && <LiveCalendar event={{ id: l.id, title: l.title, startsAt: l.starts_at, minutes: l.minutes, about: l.about, url: l.join_url }} />}
    </div>
  );
}

export async function LivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = <BackLink href="/learn/live" label="Live lessons" />;
  const sw = await learnSwitches();
  const found = sw.live && isUuid(id) ? await liveLesson(id) : null;
  if (!sw.live || found?.state === "missing") return <div className="mx-auto max-w-[720px]">{back}<NotOnYet what="Live lessons" /></div>;
  if (found?.state === "error") return <div className="mx-auto max-w-[720px]">{back}<LoadFailed what="this live lesson" href={`/learn/live/${id}`} /></div>;
  const l = found?.row;
  if (!l) {
    return (
      <div className="mx-auto max-w-[720px]">{back}
        <EmptyState title="This live lesson isn&rsquo;t available" body="It may have been removed." action={{ label: "See live lessons", href: "/learn/live" }} />
      </div>
    );
  }
  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <div>{back}
        <PageHeader title={l.title} sub={<>With <Link href={`/learn/teachers/${l.teacher_id}`} className="inline-flex min-h-11 items-center font-semibold">{l.teacher_name}</Link></>} />
      </div>
      {l.cancelled ? <p className="rounded-[12px] border border-error-line bg-error-soft p-4 font-semibold">This live lesson was cancelled.</p>
        : l.over && <p className="rounded-[12px] border border-line bg-side p-4 font-semibold">This live lesson is over.</p>}
      <Card className="grid gap-2">
        <p className="font-semibold"><When iso={l.starts_at} /></p>
        <p className="text-muted">{l.minutes} min · {seatsWords(l.seats, l.taken)}</p>
        {l.seated && !l.mine && <p><Badge tone="ok">You have a seat</Badge></p>}
        {l.course_slug && l.course_title && (
          <p>Part of <Link href={courseHref(l.course_slug)} className="inline-flex min-h-11 items-center font-semibold long-text">{l.course_title}</Link></p>
        )}
      </Card>
      <Actions l={l} />
      {l.about && <p className="whitespace-pre-line long-text">{l.about}</p>}
      {l.over && !l.cancelled && l.replay_provider && l.replay_key && (
        <section aria-labelledby="replay" className="grid gap-3">
          <h2 id="replay">Recording</h2>
          <VideoEmbed provider={l.replay_provider} videoKey={l.replay_key} title={`Recording of ${l.title}`} />
        </section>
      )}
      {l.mine ? (
        <section aria-labelledby="yours" className="grid gap-3">
          <h2 id="yours">Your lesson</h2>
          <ButtonLink href={`/learn/live/${l.id}/edit`} className="w-full sm:w-auto sm:justify-self-start">{l.over ? "Edit or add the recording" : "Edit"}</ButtonLink>
          {!l.over && !l.cancelled && <QuickForm action={cancelLive} hidden={{ id: l.id }} label="Cancel this lesson" confirm="Tap again to cancel it" variant="danger" />}
        </section>
      ) : <ReportItem kind="live" id={l.id} what="this live lesson" />}
    </div>
  );
}

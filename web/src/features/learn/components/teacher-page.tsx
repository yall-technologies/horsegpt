import Link from "next/link";
import { ButtonLink, Card, EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet, SectionTitle } from "@/components/learn/parts";
import { courseHref, isUuid, levelLabel, topicLabel } from "@/lib/learn-core";
import { followTeacher } from "../actions/together";
import { liveLessons, teacher, type TeacherCourse } from "../data/together";
import { learnSwitches } from "../data/switches";
import { dayWords, seatsWords } from "../domain/together";
import { QuickForm } from "./quick-form";
import { When } from "./when";

const starWords = (c: TeacherCourse) => (c.stars === null || c.reviews === 0 ? "No reviews yet" : `${c.stars} of 5 stars from ${c.reviews} review${c.reviews === 1 ? "" : "s"}`);

export async function TeacherPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = <BackLink href="/learn" label="Learn" />;
  const found = isUuid(id) ? await teacher(id) : null;
  if (found?.state === "missing") return <div className="mx-auto max-w-[760px]">{back}<NotOnYet what="Teacher pages" /></div>;
  if (found?.state === "error") return <div className="mx-auto max-w-[760px]">{back}<LoadFailed what="this teacher" href={`/learn/teachers/${id}`} /></div>;
  const t = found?.row;
  if (!t) {
    return (
      <div className="mx-auto max-w-[760px]">{back}
        <EmptyState title="This teacher page isn&rsquo;t available" body="There may be nothing shared here yet." action={{ label: "See all courses", href: "/learn" }} />
      </div>
    );
  }
  const sw = await learnSwitches();
  const live = sw.live ? await liveLessons({ teacher: id }) : null;
  const ahead = live?.rows.filter((l) => !l.over && !l.cancelled) ?? [];
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div>{back}<PageHeader title={t.name} sub={`${t.followers} follower${t.followers === 1 ? "" : "s"}`} /></div>
      {t.mine ? (
        <Card className="grid gap-3">
          <p className="font-semibold">This is how others see your page.</p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/learn/new?kind=course" variant="primary">Make a course</ButtonLink>
            {sw.live && <ButtonLink href="/learn/live/new">Put up a live lesson</ButtonLink>}
            <ButtonLink href="/learn/earnings">Earnings</ButtonLink>
          </div>
        </Card>
      ) : (
        <QuickForm action={followTeacher} hidden={{ teacher_id: t.id, on: t.following ? "0" : "1" }} label={t.following ? "Stop following" : "Follow"}
          variant={t.following ? "secondary" : "primary"} />
      )}

      <section aria-labelledby="courses">
        <SectionTitle icon="book"><span id="courses">Courses</span></SectionTitle>
        {t.courses.length === 0 ? <EmptyState title="No shared courses yet" action={{ label: "See all courses", href: "/learn" }} /> : (
          <ul className="grid gap-3">
            {t.courses.map((c) => (
              <li key={c.id}>
                <Link href={courseHref(c.slug)} className="grid gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                  <span className="font-bold long-text">{c.title}</span>
                  {c.summary && <span className="text-[15px] text-muted long-text">{c.summary}</span>}
                  <span className="text-[14px] text-muted">{topicLabel(c.topic)} · {levelLabel(c.level)} · {c.lessons} lesson{c.lessons === 1 ? "" : "s"} · {starWords(c)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {live && live.state !== "missing" && (
        <section aria-labelledby="live">
          <SectionTitle><span id="live">Live lessons coming up</span></SectionTitle>
          {live.state === "error" ? <LoadFailed what="live lessons" href={`/learn/teachers/${id}`} />
            : ahead.length === 0 ? <p className="text-muted">None on the calendar right now.</p> : (
              <ul className="grid gap-3">
                {ahead.map((l) => (
                  <li key={l.id}>
                    <Link href={`/learn/live/${l.id}`} className="grid gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                      <span className="font-bold long-text">{l.title}</span>
                      <span className="text-[15px]"><When iso={l.starts_at} /></span>
                      <span className="text-[14px] text-muted">{l.minutes} min · {seatsWords(l.seats, l.taken)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
        </section>
      )}

      {t.credentials.length > 0 && (
        <section aria-labelledby="levels">
          <SectionTitle><span id="levels">Levels and certificates</span></SectionTitle>
          <p className="mb-3 text-[14.5px] text-muted">The teacher added these.</p>
          <ul className="grid gap-3">
            {t.credentials.map((c) => (
              <li key={`${c.kind}-${c.title}-${c.earned_on}`} className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
                <p className="font-semibold long-text">{c.title}</p>
                <p className="text-[14px] text-muted long-text">
                  {c.issuer && `${c.issuer} · `}Earned {dayWords(c.earned_on)}{c.expires_on && ` · Good until ${dayWords(c.expires_on)}`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

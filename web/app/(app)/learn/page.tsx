import Link from "next/link";
import type { Metadata } from "next";
import { getMe } from "@/lib/supabase/server";
import { continueLearning, listCourses, priceTags, reviewQueue } from "@/lib/data/learn";
import { GLOSSARY_QUIZ_ID, TOPICS, isTopic, lessonHref, topicLabel } from "@/lib/learn-core";
import { ButtonLink, Card, EmptyState, PageHeader, cx } from "@/components/ui";
import { LoadFailed } from "@/components/social/states";
import { CourseCard, LearnTabs, NotOnYet, ProgressBar, SectionTitle } from "@/components/learn/parts";
import { LearnIcon } from "@/components/learn/icons";

export const metadata: Metadata = { title: "Learn" };

export default async function LearnPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const sp = await searchParams;
  const topic = isTopic(sp.topic) ? sp.topic : null;
  const me = await getMe();
  const [courses, cont, queue, prices] = await Promise.all([listCourses(topic), continueLearning(3), reviewQueue(Boolean(me?.isAdmin)), priceTags()]);
  const mine = courses.rows.filter((c) => c.mine);
  const others = courses.rows.filter((c) => !c.mine);
  const topicsInUse = new Set(courses.rows.map((c) => c.topic));
  return (
    <div className="mx-auto max-w-[880px]">
      <PageHeader title="Learn" sub="Short courses, horse words, patterns and videos. Every lesson can be read aloud."
        action={<ButtonLink href="/learn/new" variant="primary" icon="plus" className="max-md:hidden">Make a course or pattern</ButtonLink>} />
      <LearnTabs current="home" />

      {queue.rows.length > 0 && (
        <section aria-labelledby="queue" className="mb-6 grid gap-2 rounded-[16px] border border-gold-line bg-gold-soft p-4">
          <h2 id="queue">Waiting for an editor ({queue.rows.length})</h2>
          <ul className="grid gap-1">
            {queue.rows.slice(0, 20).map((q) => (
              <li key={`${q.kind}-${q.id}`}><Link href={q.link} className="inline-flex min-h-11 items-center gap-2 long-text">
                <span className="font-semibold">{q.kind === "course" ? "Course" : q.kind === "pattern" ? "Pattern" : "Video"}:</span> {q.title} <span className="text-muted">by {q.author_name}</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}

      {courses.state === "missing" ? (
        <NotOnYet what="Learn" />
      ) : courses.state === "error" ? (
        <LoadFailed what="courses" href="/learn" />
      ) : (
        <>
          {cont.rows.length > 0 && !topic && (
            <section aria-labelledby="continue" className="mb-8">
              <SectionTitle icon="book"><span id="continue">Continue where you left off</span></SectionTitle>
              <ul className="grid gap-3">
                {cont.rows.map((c) => (
                  <li key={c.course_slug}>
                    <Card className="grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
                      <div className="grid gap-1">
                        <p className="text-[14px] font-semibold text-muted long-text">{c.course_title}</p>
                        <p className="text-[17px] font-bold long-text">Next: {c.lesson_title}</p>
                        <ProgressBar done={c.done_count} total={c.lesson_count} label={`Progress in ${c.course_title}`} />
                      </div>
                      <ButtonLink href={lessonHref(c.course_slug, c.lesson_slug)} variant="primary" className="w-full md:w-auto">
                        Continue<span className="sr-only"> {c.course_title}</span>
                      </ButtonLink>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <ButtonLink href="/learn/new" variant="primary" icon="plus" className="mb-5 w-full md:hidden">Make a course or pattern</ButtonLink>

          <SectionTitle icon="book">Courses{topic ? `: ${topicLabel(topic)}` : ""}</SectionTitle>
          <nav aria-label="Course topics" className="-mx-1 mb-4 overflow-x-auto pb-1">
            <ul className="flex min-w-max gap-2 px-1">
              <li><TopicLink href="/learn" on={!topic}>All</TopicLink></li>
              {TOPICS.filter(([k]) => topicsInUse.has(k) || k === topic).map(([k, l]) => (
                <li key={k}><TopicLink href={`/learn?topic=${k}`} on={topic === k}>{l}</TopicLink></li>
              ))}
            </ul>
          </nav>
          {courses.rows.length === 0 ? (
            topic ? (
              <EmptyState title={`No ${topicLabel(topic).toLowerCase()} courses yet`} body="Try another topic, or make the first one." action={{ label: "See all courses", href: "/learn" }} />
            ) : (
              <EmptyState title="No courses yet" body="Courses from HorseGPT and members show here. You can make one for your barn or team."
                action={{ label: "Make a course", href: "/learn/new?kind=course" }} />
            )
          ) : (
            <>
              {mine.length > 0 && (
                <>
                  <h3 className="mb-2 text-muted">Yours</h3>
                  <ul className="mb-6 grid gap-3 md:grid-cols-2">{mine.map((c) => <li key={c.id}><CourseCard c={c} price={prices.get(`course:${c.id}`)} /></li>)}</ul>
                </>
              )}
              {mine.length > 0 && others.length > 0 && <h3 className="mb-2 text-muted">From HorseGPT and members</h3>}
              <ul className="grid gap-3 md:grid-cols-2">{others.map((c) => <li key={c.id}><CourseCard c={c} price={prices.get(`course:${c.id}`)} /></li>)}</ul>
            </>
          )}
        </>
      )}

      <SectionTitle>More ways to learn</SectionTitle>
      <ul className="grid gap-3 md:grid-cols-2">
        {[
          { href: "/learn/glossary", icon: "book" as const, title: "Horse words", body: "Over 200 words explained simply, from barrel racing to dressage. Search or browse A to Z." },
          { href: `/learn/quiz/${GLOSSARY_QUIZ_ID}`, icon: "quiz" as const, title: "Horse words quiz", body: "Eight quick questions. Your best score is saved." },
          { href: "/learn/patterns", icon: "steps" as const, title: "Patterns and tests", body: "Learn a dressage test or a reining or barrel pattern step by step, read aloud." },
          { href: "/learn/videos", icon: "play" as const, title: "Videos", body: "Training videos from YouTube, Vimeo and members." },
          { href: "/learn/earnings", icon: "book" as const, title: "Sell your lessons / Your earnings", body: "Put a price on your own courses and videos, and see what you have earned." },
          { href: "/learn/voice", icon: "speaker" as const, title: "Voice notes from your coach", body: "Short recorded notes you can play in the arena with big buttons." },
        ].map((x) => (
          <li key={x.href}>
            <Link href={x.href} className="flex h-full gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><LearnIcon name={x.icon} size={22} /></span>
              <span className="grid gap-0.5"><span className="font-bold">{x.title}</span><span className="text-[15px] text-muted">{x.body}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TopicLink({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={on ? "page" : undefined}
      className={cx("inline-flex min-h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold no-underline",
        on ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>
      {children}
    </Link>
  );
}

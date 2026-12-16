import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { listCourses, listFeeds, listPatterns, listQuizzes, listVideos } from "@/lib/data/learn";

export const metadata: Metadata = { title: "Learn" };

// Learn: videos, courses, quizzes, news and podcasts, and patterns to practise. Counts come from the tables.
export default async function LearnHome() {
  const [videos, courses, quizzes, feeds, patterns] = await Promise.all([listVideos(), listCourses(), listQuizzes(), listFeeds(), listPatterns()]);
  const going = courses.rows.find((c) => c.progress.started && !c.progress.complete);
  const n = (s: { state: string }, count: number, one: string, many: string, none: string) =>
    s.state === "missing" ? "Not switched on yet" : s.state === "error" ? "Didn't load. Reload to try again." : count ? `${count} ${count === 1 ? one : many}` : none;
  const tiles: { href: string; icon: IconName; title: string; body: string; meta: string }[] = [
    { href: "/learn/videos", icon: "video", title: "Training videos", body: "Videos members found helpful, by discipline and level. Save the ones you want to watch.",
      meta: n(videos, videos.total, "video", "videos", "No videos yet: add the first") },
    { href: "/learn/courses", icon: "book", title: "Courses", body: "Short lessons to read or listen to, with your progress saved.",
      meta: n(courses, courses.rows.length, "course", "courses", "No courses yet") },
    { href: "/learn/quizzes", icon: "check", title: "Quizzes", body: "Test what you know. Every answer is explained.",
      meta: n(quizzes, quizzes.rows.length, "quiz", "quizzes", "No quizzes yet") },
    { href: "/learn/news", icon: "globe", title: "News and podcasts", body: "Headlines from horse news sites, magazines and podcasts. Read them at the source.",
      meta: n(feeds, feeds.rows.length, "source", "sources", "No sources yet") },
    { href: "/learn/patterns", icon: "flag", title: "Patterns and tests", body: "Learn a dressage test, a western pattern or a course: watch the path and hear each step called.",
      meta: n(patterns, patterns.rows.length, "pattern", "patterns", "No patterns yet: make one") },
  ];
  return (
    <>
      <PageHeader title="Learn" sub="Videos, courses, quizzes, news and patterns to practise, all in one place." />
      {going && going.progress.resume && (
        <section aria-labelledby="go-on" className="mb-5 flex flex-wrap items-center gap-4 rounded-[16px] border border-line bg-side p-4 md:p-5">
          <div className="min-w-0 flex-1">
            <h2 id="go-on" className="text-[17.5px]">Pick up where you left off</h2>
            <p className="text-muted">{going.title}: lesson {going.progress.resume.position} of {going.progress.total} · {going.progress.percent}% done</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-soft" aria-hidden="true"><div className="h-full rounded-full bg-teal" style={{ width: `${going.progress.percent}%` }} /></div>
          </div>
          <Link href={`/learn/courses/${going.slug}/${going.progress.resume.position}`} className={buttonClass("primary")}>Keep going</Link>
        </section>
      )}
      <ul className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        {tiles.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="flex h-full gap-3.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
              <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name={t.icon} size={24} /></span>
              <span className="grid min-w-0 gap-1">
                <span className="text-[17.5px] font-bold">{t.title}</span>
                <span className="text-[15px] text-muted">{t.body}</span>
                <span className="text-[14.5px] font-semibold">{t.meta}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet, ProgressBar } from "@/components/learn/parts";
import { courseHref } from "@/lib/learn-core";
import { family, type FamilyRow } from "../data/together";
import { dayWords } from "../domain/together";
import { When } from "./when";

function Part({ title, empty, children }: { title: string; empty: boolean; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <h3 className="text-[17px]">{title}</h3>
      {empty ? <p className="text-muted">Nothing yet.</p> : <ul className="grid gap-3 rounded-[16px] border border-line bg-card p-4">{children}</ul>}
    </div>
  );
}

function Teen({ t }: { t: FamilyRow }) {
  return (
    <section aria-labelledby={`teen-${t.user_id}`} className="grid gap-4">
      <div>
        <h2 id={`teen-${t.user_id}`} className="long-text">{t.name}</h2>
        {t.streak > 0 && <p className="text-muted">{t.streak} day{t.streak === 1 ? "" : "s"} in a row of learning</p>}
      </div>
      <Part title="Courses" empty={t.courses.length === 0}>
        {t.courses.map((c) => (
          <li key={c.slug} className="grid gap-1">
            <Link href={courseHref(c.slug)} className="inline-flex min-h-11 items-center font-semibold long-text">{c.title}</Link>
            <ProgressBar done={c.done} total={c.lessons} label={`${t.name}, progress in ${c.title}`} />
          </li>
        ))}
      </Part>
      <Part title="Assigned courses" empty={t.assigned.length === 0}>
        {t.assigned.map((a) => (
          <li key={`${a.barn}-${a.title}`} className="long-text">
            <p className="font-semibold">{a.title}</p>
            <p className="text-[14px] text-muted">From {a.barn}{a.due_on && ` · Due ${dayWords(a.due_on)}`}</p>
            {a.note && <p className="text-[15px]">{a.note}</p>}
          </li>
        ))}
      </Part>
      <Part title="Quiz scores" empty={t.quizzes.length === 0}>
        {t.quizzes.map((q) => (
          <li key={`${q.title}-${q.at}`} className="long-text">
            <p className="font-semibold">{q.title}</p>
            <p className="text-[14px] text-muted">{q.score} of {q.total} right · <When iso={q.at} time={false} /></p>
          </li>
        ))}
      </Part>
      <Part title="Questions they asked" empty={t.talk.length === 0}>
        {t.talk.map((q) => (
          <li key={`${q.link}-${q.at}`} className="grid gap-1 long-text">
            <p className="text-[14px] text-muted">{q.lesson} · <When iso={q.at} time={false} /></p>
            <p className="whitespace-pre-line font-semibold">{q.body}</p>
            {q.answers.length === 0 ? <p className="text-[15px] text-muted">No answer yet.</p> : (
              <ul className="grid gap-1 border-l-2 border-line pl-3">
                {q.answers.map((a, i) => <li key={i} className="whitespace-pre-line text-[15px]"><span className="font-semibold">{a.name}:</span> {a.body}</li>)}
              </ul>
            )}
          </li>
        ))}
      </Part>
      <Part title="Live lessons" empty={t.live.length === 0}>
        {t.live.map((l) => (
          <li key={l.id} className="long-text">
            <p className="font-semibold">{l.title}</p>
            <p className="text-[14px] text-muted">With {l.teacher} · <When iso={l.starts_at} /></p>
          </li>
        ))}
      </Part>
    </section>
  );
}

export async function FamilyPage() {
  const rows = await family();
  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
      <div>
        <BackLink href="/learn" label="Learn" />
        <PageHeader title="Family learning" sub="What your teen is learning. You can read it here, not change it." />
      </div>
      {rows.state === "missing" ? <NotOnYet what="Family learning" />
        : rows.state === "error" ? <LoadFailed what="family learning" href="/learn/family" />
        : rows.rows.length === 0 ? <EmptyState title="No linked teen yet" body="Once a teen&rsquo;s account is linked to yours, their learning shows here." action={{ label: "Link a teen", href: "/parent" }} />
        : rows.rows.map((t) => <Teen key={t.user_id} t={t} />)}
    </div>
  );
}

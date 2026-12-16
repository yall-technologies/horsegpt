import Link from "next/link";
import type { Metadata } from "next";
import { searchGlossary } from "@/lib/data/learn";
import { GLOSSARY_QUIZ_ID, LETTERS, TOPICS, cleanQuery, groupByLetter, isTopic, topicLabel } from "@/lib/learn-core";
import { Button, ButtonLink, EmptyState, PageHeader, cx, sourceDomain } from "@/components/ui";
import { LoadFailed } from "@/components/social/states";
import { LearnTabs, NotOnYet } from "@/components/learn/parts";
import { ListenButton } from "@/components/learn/listen-button";

export const metadata: Metadata = { title: "Horse words" };

export default async function GlossaryPage({ searchParams }: { searchParams: Promise<{ q?: string; letter?: string; topic?: string }> }) {
  const sp = await searchParams;
  const q = cleanQuery(sp.q);
  const letter = sp.letter && /^[A-Z#]$/.test(sp.letter) ? sp.letter : null;
  const topic = isTopic(sp.topic) ? sp.topic : null;
  const terms = await searchGlossary(q, q ? null : letter, topic);
  const groups = groupByLetter(terms.rows);
  const qs = (extra: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const all = { q: q || null, letter, topic, ...extra };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    const s = p.toString();
    return `/learn/glossary${s ? `?${s}` : ""}`;
  };
  return (
    <div className="mx-auto max-w-[880px]">
      <PageHeader title="Horse words" sub="Plain meanings for horse words, in our own words. Press Listen to hear one."
        action={<ButtonLink href={`/learn/quiz/${GLOSSARY_QUIZ_ID}`} className="max-md:hidden">Take the horse words quiz</ButtonLink>} />
      <LearnTabs current="glossary" />
      <form method="get" action="/learn/glossary" role="search" className="mb-3 grid gap-2 sm:grid-cols-[1fr_14rem_auto]">
        <label htmlFor="g-q" className="sr-only">Search horse words</label>
        <input id="g-q" name="q" type="search" defaultValue={q} placeholder="Search a word, like pocket or roan" className="input" maxLength={60} />
        <label htmlFor="g-t" className="sr-only">Topic</label>
        <select id="g-t" name="topic" defaultValue={topic ?? ""} className="input">
          <option value="">All topics</option>
          {TOPICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <Button type="submit" variant="primary" icon="search">Search</Button>
      </form>
      <nav aria-label="Words by first letter" className="mb-5">
        <ul className="flex flex-wrap gap-1">
          <li><LetterLink href={qs({ letter: null, q: null })} on={!letter && !q}>All</LetterLink></li>
          {LETTERS.map((l) => <li key={l}><LetterLink href={qs({ letter: l, q: null })} on={letter === l && !q}>{l}</LetterLink></li>)}
        </ul>
      </nav>
      <ButtonLink href={`/learn/quiz/${GLOSSARY_QUIZ_ID}`} className="mb-5 w-full md:hidden">Take the horse words quiz</ButtonLink>

      {terms.state === "missing" ? <NotOnYet what="The glossary" />
        : terms.state === "error" ? <LoadFailed what="horse words" href={qs({})} />
        : terms.rows.length === 0 ? (
          <EmptyState title={q ? `No words match "${q}"` : "No words here yet"}
            body={q ? "Check the spelling, try a shorter word, or ask HorseGPT in chat." : "Try another letter or topic."}
            action={{ label: "See all words", href: "/learn/glossary" }}>
            {q && <Link href={`/chat?q=${encodeURIComponent(`What does "${q}" mean with horses?`)}`} className="inline-flex min-h-12 items-center font-semibold">Ask HorseGPT what it means</Link>}
          </EmptyState>
        ) : (
          <>
            <p className="mb-3 text-[15px] text-muted" aria-live="polite">
              {terms.rows.length} word{terms.rows.length === 1 ? "" : "s"}{topic ? ` in ${topicLabel(topic)}` : ""}{q ? ` matching "${q}"` : letter ? ` starting with ${letter}` : ""}
            </p>
            {groups.map(([l, list]) => (
              <section key={l} aria-labelledby={`letter-${l}`} className="mb-6">
                <h2 id={`letter-${l}`} className="mb-2 border-b border-line pb-1 text-[22px]">{l}</h2>
                <dl className="grid gap-3">
                  {list.map((t) => (
                    <div key={t.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
                      <dt className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="text-[17.5px] font-bold long-text">{t.term}</span>
                        <Link href={qs({ topic: t.topic, letter: null, q: null })} className="text-[14px] text-muted">{topicLabel(t.topic)}</Link>
                      </dt>
                      <dd className="grid gap-2">
                        <p className="long-text">{t.meaning}</p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          <ListenButton text={`${t.term}. ${t.meaning}`} size="sm" what={t.term} />
                          {t.source_url && <a href={t.source_url} target="_blank" rel="noopener noreferrer" className="text-[14.5px]">Learn more at {sourceDomain(t.source_url)}</a>}
                        </div>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </>
        )}
    </div>
  );
}

function LetterLink({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={on ? "page" : undefined}
      className={cx("inline-grid h-11 min-w-11 place-items-center rounded-[10px] border px-2 text-[15px] font-semibold no-underline",
        on ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>
      {children}
    </Link>
  );
}

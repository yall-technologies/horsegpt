"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "@core/ui";

const BARE_3 = 3;
export type Article = { id: string; group: string; title: string; words: string; body: ReactNode };

// Help articles grouped by topic, with a search box that narrows the list as you type.
export function HelpCenter({ articles, groups }: { articles: Article[]; groups: string[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return articles;
    return articles.filter((a) => terms.every((t) => `${a.title} ${a.words}`.toLowerCase().includes(t)));
  }, [q, articles]);
  return (
    <div className="grid gap-6">
      <div role="search" className="field">
        <label htmlFor="help-q">Search help</label>
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input id="help-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="invite, pedigree, delete…"
            className="input min-h-14 pl-12 text-[17px]" aria-describedby="help-count" />
        </div>
        <span id="help-count" className="hint" aria-live="polite">{q ? `${shown.length} ${shown.length === 1 ? "article" : "articles"} found` : `${articles.length} articles`}</span>
      </div>
      {shown.length === 0 && (
        <p className="rounded-[16px] border border-line bg-side p-5">No article matches &ldquo;{q}&rdquo;. Try another word, or email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>
      )}
      {groups.map((g) => {
        const list = shown.filter((a) => a.group === g);
        if (!list.length) return null;
        return (
          <section key={g} aria-labelledby={`g-${g}`} className="grid gap-2">
            <h2 id={`g-${g}`}>{g}</h2>
            <ul className="grid gap-2">
              {list.map((a) => (
                <li key={a.id} id={a.id}>
                  <details className="group rounded-[14px] border border-line bg-card" open={Boolean(q) && shown.length <= BARE_3}>
                    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 text-[17px] font-semibold">
                      <span className="flex-1">{a.title}</span>
                      <Icon name="chevronDown" className="text-muted transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="grid gap-2 px-4 pb-4 text-[16px] leading-relaxed">{a.body}</div>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

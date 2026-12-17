"use client";
import { useActionState, useEffect, useRef } from "react";
import { addNewsSource, type NewsFormState } from "@/app/(app)/news/actions";
import { NEWS_TOPICS } from "@/lib/news-core";
import { Button } from "@/components/ui";

// Admins only: add a public RSS or Atom feed. It's hidden from members until the first good read.
export function AddSourceForm() {
  const [s, run, pending] = useActionState<NewsFormState, FormData>(addNewsSource, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (s.done) form.current?.reset(); }, [s]);
  return (
    <form ref={form} action={run} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h3 className="text-[17px]">Add a feed</h3>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 text-ok">{s.done}</p>}
      <div className="field">
        <label htmlFor="src-name">Name</label>
        <input id="src-name" name="name" className="input" required maxLength={120} placeholder="Magazine or podcast name" />
      </div>
      <div className="field">
        <label htmlFor="src-feed">Feed address (RSS or Atom)</label>
        <input id="src-feed" name="feed_url" type="url" className="input" required maxLength={500} placeholder="https://…/feed/" inputMode="url" />
        <p className="hint">Only public feeds the publisher offers. We keep headlines and short summaries, never full articles.</p>
      </div>
      <div className="field">
        <label htmlFor="src-site">Website <span className="font-normal text-muted">(optional)</span></label>
        <input id="src-site" name="site_url" type="url" className="input" maxLength={500} placeholder="https://…" inputMode="url" />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Kind</legend>
        <label className="flex min-h-12 items-center gap-3"><input type="radio" name="kind" value="publication" defaultChecked className="h-5 w-5 accent-teal" />Magazine or news site</label>
        <label className="flex min-h-12 items-center gap-3"><input type="radio" name="kind" value="podcast" className="h-5 w-5 accent-teal" />Podcast</label>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Topics <span className="font-normal text-muted">(up to 8)</span></legend>
        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
          {NEWS_TOPICS.map(([k, l]) => (
            <label key={k} className="flex min-h-11 items-center gap-3"><input type="checkbox" name="topics" value={k} className="h-5 w-5 accent-teal" />{l}</label>
          ))}
        </div>
      </fieldset>
      <Button type="submit" variant="primary" disabled={pending} className="sm:justify-self-start">{pending ? "Checking the feed…" : "Add and check the feed"}</Button>
    </form>
  );
}

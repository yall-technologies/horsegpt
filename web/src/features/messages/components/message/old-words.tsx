"use client";
import { useEffect, useState } from "react";
import { oldWords } from "../../actions/old-words";
import { LocalTime } from "../parts/local-time";

/** What a changed message said before, so nobody can quietly rewrite a deal. */
export function OldWords({ chat, id }: { chat: string; id: string }) {
  const [list, setList] = useState<Awaited<ReturnType<typeof oldWords>> | null>(null);
  useEffect(() => { void oldWords(chat, id).then(setList, () => setList([])); }, [chat, id]);
  if (!list) return <p role="status">Loading…</p>;
  if (!list.length) return <p>The earlier words didn&rsquo;t load. Close this and try again.</p>;
  return <ul className="grid gap-2">{list.map((o) => <li key={o.replaced_at} className="rounded-[12px] border border-line px-3 py-2"><p className="whitespace-pre-wrap long-text" data-no-translate>{o.body}</p><p className="text-[13.5px] text-muted">Until <LocalTime iso={o.replaced_at} show="due" /></p></li>)}</ul>;
}

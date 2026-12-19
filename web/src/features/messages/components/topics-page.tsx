import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { isUuid } from "../domain/is-uuid";
import { splitTopics } from "../domain/topic";
import { topicsList, type Topic } from "../services/topics-list";
import { topicAction } from "../actions/topic-action";

export const topicsMetadata: Metadata = { title: "Topics" };
type Search = Promise<{ tag?: string; view?: string; error?: string }>;

// /messages/[id]/topics (BarnLine M24): topic tabs for a big group chat, tag filter, list or gallery, Older topics,
// and New topic. The General tab is the chat itself.
export async function TopicsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const back = <Link href={`/messages/${isUuid(id) ? id : ""}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />General</Link>;
  const tag = sp.tag?.trim().toLowerCase() || null;
  const list = isUuid(id) ? await topicsList(id, tag) : null;
  if (!list) return <div className="mx-auto grid max-w-[760px] gap-3">{back}<EmptyState icon="chat" title="Topics aren't here" body="Topics are for group and team chats you're in." /></div>;
  const gallery = sp.view === "gallery";
  const parts = splitTopics(list);
  const q = (v: string) => `/messages/${id}/topics?${new URLSearchParams({ ...(tag ? { tag } : {}), ...(v === "gallery" ? { view: v } : {}) })}`;
  const row = (t: Topic) => (
    <li key={t.id}>
      <Link href={`/messages/${id}/topics/${t.id}`} className={`grid min-h-12 gap-1 rounded-[14px] border border-line bg-card p-3 ${gallery ? "h-full" : ""}`}>
        <span className="flex items-center justify-between gap-2 font-semibold">{t.title}
          {t.unread > 0 && <span className="num rounded-full bg-teal px-2 text-[13px] text-white" aria-label={`${t.unread} unread`}>{t.unread}</span>}</span>
        <span className="text-[14px] text-muted"><span className="num">{t.posts}</span> {t.posts === 1 ? "post" : "posts"}{t.closed && " · Closed"}</span>
        {t.tags.length > 0 && <span className="flex flex-wrap gap-1">{t.tags.map((g) => <span key={g} className="rounded-full border border-line px-2 text-[13px]">{g}</span>)}</span>}
      </Link>
    </li>
  );
  const group = (title: string, items: Topic[]) => items.length > 0 && (
    <section className="grid gap-2" aria-label={title}><h2 className="text-[18px]">{title}</h2>
      <ul className={gallery ? "grid gap-2 sm:grid-cols-2" : "grid gap-2"}>{items.map(row)}</ul></section>
  );
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div>{back}</div>
      <h1 className="text-[24px]">Topics</h1>
      <nav aria-label="Topic view" className="flex flex-wrap gap-2">
        <Link href={q("list")} aria-current={!gallery ? "page" : undefined} className="btn btn-secondary min-h-11">List</Link>
        <Link href={q("gallery")} aria-current={gallery ? "page" : undefined} className="btn btn-secondary min-h-11">Gallery</Link>
        {tag && <Link href={`/messages/${id}/topics`} className="btn btn-ghost min-h-11">Tag: {tag} (clear)</Link>}
      </nav>
      {sp.error && <p role="alert">That topic couldn&rsquo;t be started. Try again.</p>}
      {list.length === 0 ? <p className="text-muted">No topics. Start one like Hauling or For sale.</p> : (
        <>{group("Topics", parts.open)}{group("Closed", parts.closed)}{group("Older topics", parts.older)}</>
      )}
      <form action={topicAction} className="grid gap-2 rounded-[14px] border border-line bg-card p-3">
        <input type="hidden" name="thread" value={id} />
        <label className="grid gap-1 font-semibold">New topic<input name="title" required maxLength={80} className="input font-normal" placeholder="Hauling" /></label>
        <label className="grid gap-1 font-semibold">Tags (optional)<input name="tags" className="input font-normal" placeholder="Trailer, Saturday" /></label>
        <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Start topic</button>
      </form>
    </div>
  );
}

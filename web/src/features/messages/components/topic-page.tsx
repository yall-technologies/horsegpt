import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { isUuid } from "../domain/is-uuid";
import { listMessages } from "../services/list-messages";
import { threadLinks } from "../services/thread-links";
import { actionSwitches } from "../services/action-switches";
import { threadPageSize } from "../services/thread-page-size";
import { topicsList } from "../services/topics-list";
import { chatIsAdmin } from "../services/chat-is-admin";
import { topicAction } from "../actions/topic-action";
import { MessageList } from "./message-list";
import { MessageComposer } from "./message-composer";

export const topicMetadata: Metadata = { title: "Topic" };
type P = { params: Promise<{ id: string; topic: string }>; searchParams: Promise<{ before?: string }> };

// /messages/[id]/topics/[topic] (BarnLine M24): one topic's posts and its send box; Close or Reopen for its starter
// and chat admins. A closed topic keeps its posts and says so instead of a send box.
export async function TopicPage({ params, searchParams }: P) {
  const [{ id, topic }, sp] = await Promise.all([params, searchParams]);
  const back = <Link href={`/messages/${isUuid(id) ? id : ""}/topics`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Topics</Link>;
  const t = isUuid(id) && isUuid(topic) ? (await topicsList(id))?.find((x) => x.id === topic) : undefined;
  if (!t) return <div className="mx-auto grid max-w-[760px] gap-3">{back}<EmptyState icon="chat" title="This topic isn't here" body="It may be in a chat you're not in." /></div>;
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const [page, on, admin] = await Promise.all([threadPageSize(), actionSwitches(), chatIsAdmin(id)]);
  const msgs = await listMessages(id, before, page, null, topic);
  const links = await threadLinks(msgs.rows);
  const base = `/messages/${id}/topics/${topic}`;
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-[24px]">{t.title}{t.closed && <span className="ml-2 text-[15px] text-muted">Closed</span>}</h1>
        {(t.mine || admin) && (
          <form action={topicAction}><input type="hidden" name="thread" value={id} /><input type="hidden" name="topic" value={topic} />
            <input type="hidden" name="closed" value={t.closed ? "0" : "1"} />
            <button type="submit" className="btn btn-secondary min-h-11">{t.closed ? "Reopen topic" : "Close topic"}</button></form>
        )}
      </header>
      {t.tags.length > 0 && <p className="flex flex-wrap gap-1">{t.tags.map((g) => <Link key={g} href={`/messages/${id}/topics?tag=${encodeURIComponent(g)}`} className="rounded-full border border-line px-2 text-[13px]">{g}</Link>)}</p>}
      <section aria-label="Posts" className="grid gap-2">
        {msgs.state === "error" ? <LoadFailed what="this topic" href={base} /> : (
          <MessageList threadId={id} rows={msgs.rows} page={page} before={before} otherName={null} otherReadAt={null} links={links}
            on={{ ...on, threads: false }} empty="No posts yet. Start it off." base={base} />
        )}
      </section>
      {t.closed ? <p role="status" className="rounded-[14px] border border-line bg-soft p-3">This topic is closed. Posts stay here to read.</p>
        : <MessageComposer threadId={id} topic={topic} mentionAll={on.mentionAll} />}
    </div>
  );
}

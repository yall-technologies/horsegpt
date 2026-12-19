import "server-only";
import { call } from "./call";

// The topic tabs of a group or team chat (horsegpt.dm_topics_list): posts, my unread, closed, and Older topics.
export type Topic = { id: string; title: string; tags: string[]; closed: boolean; mine: boolean; lastAt: string; posts: number; unread: number; older: boolean };

export async function topicsList(thread: string, tag: string | null = null): Promise<Topic[] | null> {
  const r = await call<{ id: string; title: string; tags: string[]; closed: boolean; mine: boolean; last_at: string; posts: number; unread: number; older: boolean }[]>(
    "dm_topics_list", { p_thread: thread, p_tag: tag });
  return r.ok ? r.data.map((t) => ({ id: t.id, title: t.title, tags: t.tags, closed: t.closed, mine: t.mine, lastAt: t.last_at, posts: t.posts, unread: t.unread, older: t.older })) : null;
}

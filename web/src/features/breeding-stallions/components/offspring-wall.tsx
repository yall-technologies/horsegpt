import Link from "next/link";
import { PostList } from "@features/social-feed/server";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import type { Loaded } from "@core/data/safe";
import type { WallPost } from "../domain/offspring-types";
import { OffspringChoice } from "./offspring-choice";
import type { ParentWords } from "./offspring-words";

type Props = {
  parentId: string; parentName: string; wall: Loaded<WallPost>; held: Loaded<WallPost> | null; limit: number; before: string | null;
  keep: Record<string, string>; mayTag: boolean; words: ParentWords;
};
const older = "inline-flex min-h-12 items-center justify-center rounded-[12px] border-[1.5px] border-line font-semibold text-ink no-underline hover:bg-soft";

export function OffspringWall({ parentId, parentName, wall, held, limit, before, keep, mayTag, words }: Props) {
  const keeper = held !== null;
  const last = wall.rows.at(-1)?.post.created_at;
  const href = (more: Record<string, string>) => `?${new URLSearchParams({ ...keep, ...more })}#offspring`;
  const list = (rows: WallPost[], choices: ("hidden" | "shown")[]) => (
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {rows.map((w) => (
        <li key={w.post.id} className="grid grid-cols-[minmax(0,1fr)] gap-2">
          {w.foal && <p className="text-[15px] font-semibold long-text">About <Link href={`/horses/a-${w.foal.id}`} className="underline">{w.foal.name}</Link></p>}
          <PostList posts={[w.post]} now={new Date()} next={null} />
          <div className="flex flex-wrap items-start gap-2 empty:hidden">
            {choices.map((c) => <OffspringChoice key={c} parent={parentId} post={w.post.id} choice={c} label={c === "hidden" ? "Hide from this page" : "Show on this page"} />)}
          </div>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[19px]">Posts</h3>
        {mayTag && <ButtonLink href={`/feed/new?horse=${parentId}`} size="sm" icon="pencil">Post about {parentName}</ButtonLink>}
      </div>
      <p className="text-[15px] text-muted">Mention {words.them} or {words.their} foal in a post and it shows here.</p>
      {before && <Link href={href({})} className="inline-flex min-h-12 items-center font-semibold">Back to the newest posts</Link>}
      {wall.state === "error" ? <ErrorState title="The posts can't be read right now" body="Try again in a minute." />
        : !wall.rows.length ? <p className="text-muted">{before ? "No older posts." : "No posts yet."}</p>
        : list(wall.rows, keeper ? ["hidden"] : [])}
      {wall.rows.length >= limit && last && <Link href={href({ before: last })} className={older}>Older posts</Link>}
      {held && (held.state === "error" ? <ErrorState title="Waiting and hidden posts can't be read right now" body="Try again in a minute." /> : (
        <>
          {(["waiting", "hidden"] as const).map((state) => {
            const rows = held.rows.filter((w) => w.state === state);
            return rows.length > 0 && (
              <div key={state} className="grid grid-cols-[minmax(0,1fr)] gap-3">
                <h3 className="text-[17px]">{state === "waiting" ? "Waiting for you" : "Hidden"}</h3>
                {list(rows, state === "waiting" ? ["shown", "hidden"] : ["shown"])}
              </div>
            );
          })}
        </>
      ))}
    </div>
  );
}

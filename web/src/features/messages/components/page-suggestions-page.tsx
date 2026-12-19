import Link from "next/link";
import type { Metadata } from "next";
import { timeAgo } from "@features/social-feed";
import { EmptyState, Icon, buttonClass } from "@core/ui";
import { pagePlusAction } from "../actions/page-plus-action";
import { isUuid } from "../domain/is-uuid";
import { pageCounts } from "../services/page-counts";
import { pageName } from "../services/page-name";
import { pagePlusReads } from "../services/page-plus-reads";

export const pageSuggestionsMetadata: Metadata = { title: "Suggested posts" };

// BL-35: followers' suggested posts for the page team. Post sends it as an update (words can be fixed first); Decline
// keeps it out. The follower is told either way.
export async function PageSuggestionsPage({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const [p, c] = isUuid(page) ? await Promise.all([pageName(page), pageCounts(page)]) : [null, null];
  const back = <Link href={`/messages/p/${page}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Page messages</Link>;
  if (!p || !c?.rows[0]) return <div className="mx-auto max-w-[760px]">{back}<EmptyState icon="envelope" title="Only the page team sees suggestions" body="Ask the page owner to add you to the team." /></div>;
  const { suggestions } = await pagePlusReads({ suggestions: page });
  const now = new Date();
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <h1 className="text-[24px]">Suggested posts for {p.name}</h1>
      {suggestions.length === 0 ? <EmptyState icon="envelope" title="No suggestions yet" body="Followers can suggest a post from the page's updates." /> : (
        <ul className="grid gap-2" aria-label="Suggestions">
          {suggestions.map((s) => (
            <li key={s.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-3">
              <p className="text-[14px] text-muted">{s.from_name} · <time dateTime={s.created_at}>{timeAgo(s.created_at, now)}</time>
                {s.pieces.length > 0 && <> · <span className="num">{s.pieces.length}</span> files</>}</p>
              {s.status === "pending" ? (
                <form action={pagePlusAction} className="grid gap-2">
                  <input type="hidden" name="page" value={page} /><input type="hidden" name="tool" value="decide" /><input type="hidden" name="id" value={s.id} />
                  <label className="grid gap-1 font-semibold">Words to post<textarea name="text" rows={3} defaultValue={s.body ?? ""} className="input font-normal" /></label>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" name="post" value="1" className={buttonClass("primary", "md", "min-h-12")}>Post</button>
                    <button type="submit" name="post" value="0" className={buttonClass("secondary", "md", "min-h-12")}>Decline</button>
                  </div>
                </form>
              ) : (
                <><p className="whitespace-pre-line text-[16px]">{s.body}</p><p className="text-[14px] font-semibold">{s.status === "posted" ? "Posted" : "Declined"}</p></>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

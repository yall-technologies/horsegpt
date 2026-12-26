import { getMe } from "@core/supabase/server";
import { getPost } from "@/lib/data/social";
import { isUuid } from "@/lib/social-core";
import type { SetKind } from "@/lib/social-more";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { setPut } from "../actions/set-put";
import { moreSwitches } from "../data/more-switches";
import { setCards, setsHolding } from "../data/sets";
import { FeedFrame } from "./feed-frame";
import { QuickForm } from "./quick-form";
import { SET_LABEL, SetForm } from "./set-form";

/** Puts one post in a shared folder or, when it's mine, in a series or podcast. */
export async function KeepPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, me, on] = await Promise.all([params, getMe(), moreSwitches()]), post = isUuid(id) ? (await getPost(id)).rows[0] : undefined, back = { href: `/feed/${id}`, label: "The post" };
  if (!post || !me) return <FeedFrame><EmptyState icon="eyeOff" title="This post isn't here" action={{ label: "Back to the feed", href: "/feed" }} /></FeedFrame>;
  const kinds: SetKind[] = post.mine && on.sets ? ["folder", "series", "podcast"] : ["folder"];
  const [lists, holding] = await Promise.all([Promise.all(kinds.map((k) => setCards(k, me.userId))), setsHolding(id)]), sets = lists.flatMap((l) => l.rows);
  return (
    <FeedFrame title="Keep this post together with others" back={back}>
      {sets.length > 0 && (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">{sets.map((s) => { const held = holding.has(s.id); return (
          <li key={s.id} className="flex items-center gap-3 px-4 py-2"><span className="min-w-0 flex-1 long-text"><span className="font-semibold">{s.name}</span><span className="block text-[14.5px] text-muted">{SET_LABEL[s.kind]}</span></span>
            <QuickForm action={setPut} hidden={{ set: s.id, post: id, on: held ? "0" : "1" }}><button type="submit" aria-pressed={held} aria-label={held ? `Take it out of ${s.name}` : `Put it in ${s.name}`} className={buttonClass(held ? "secondary" : "primary", "sm")}>{held ? "Take out" : "Put in"}</button></QuickForm></li>); })}</ul>
      )}
      <section aria-labelledby="new-set-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4"><h2 id="new-set-h" className="text-[17px]">Make a new one with this post</h2><SetForm kinds={kinds} post={id} /></section>
    </FeedFrame>
  );
}

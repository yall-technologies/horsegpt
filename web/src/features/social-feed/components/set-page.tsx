import { getMe } from "@core/supabase/server";
import { isUuid } from "@/lib/social-core";
import type { SetKind } from "@/lib/social-more";
import { buttonClass, ButtonLink } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { EmptyState } from "@core/ui/empty-state";
import { dropSet } from "../actions/drop-set";
import { setPerson } from "../actions/set-person";
import { myPeople } from "../data/people";
import { setCard, type SetCard } from "../data/sets";
import { FeedFrame } from "./feed-frame";
import { PostResults } from "./post-results";
import { QuickForm } from "./quick-form";
import { SET_LABEL, SetForm } from "./set-form";

const ALL: Record<SetKind, string> = { series: "All series", podcast: "All podcasts", folder: "All shared folders" };

async function SharedWith({ set }: { set: SetCard }) {
  const on = set.people ?? [], rest = (await myPeople()).rows.filter((p) => !on.some((w) => w.id === p.user_id));
  return (
    <section aria-labelledby="shared-h" className="grid gap-2"><h2 id="shared-h" className="text-[17px]">Who sees it</h2>
      <ul className="grid gap-1">{on.map((p) => <li key={p.id} className="flex items-center gap-2"><span className="min-w-0 flex-1 long-text">{p.name}{p.asked && <span className="text-muted"> · Asked, no answer yet</span>}</span><QuickForm action={setPerson} hidden={{ set: set.id, person: p.id, on: "0" }}><button type="submit" className={buttonClass("ghost", "sm")}>Stop sharing<span className="sr-only"> with {p.name}</span></button></QuickForm></li>)}</ul>
      {!on.length && <p className="text-muted">Only you, so far.</p>}
      {rest.length > 0 && <QuickForm action={setPerson} hidden={{ set: set.id, on: "1" }}><label htmlFor="set-person" className="font-semibold">Share it with</label>
        <div className="flex gap-2"><select id="set-person" name="person" className="input min-h-12 min-w-0 flex-1">{rest.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}</select><button type="submit" className={buttonClass("primary", "sm")}>Share</button></div></QuickForm>}
    </section>
  );
}

/** One podcast, series or shared folder with its posts. */
export async function SetPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ before?: string }> }) {
  const [{ id }, q, me] = await Promise.all([params, searchParams, getMe()]), set = isUuid(id) ? await setCard(id) : null, back = { href: `/feed/sets${set ? `?show=${set.kind}` : ""}`, label: set ? ALL[set.kind] : "Back" };
  if (!set || !me) return <FeedFrame back={back}><EmptyState icon="eyeOff" title="That isn't here any more" body="It was deleted, or isn't shared with you." /></FeedFrame>;
  const folder = set.kind === "folder";
  if (set.asked) return (
    <FeedFrame title={set.name} sub={`${SET_LABEL[set.kind]} from ${set.owner_name}`} back={back}>
      <p>You left this folder. {set.owner_name} asks you back.</p>
      <div className="flex gap-2">{[["1", "Yes", "primary"], ["0", "No thanks", "secondary"]].map(([on, label, look]) => <QuickForm key={on} action={setPerson} hidden={{ set: set.id, person: me.userId, on: on ?? "0" }}><button type="submit" className={buttonClass(look === "primary" ? "primary" : "secondary", "sm")}>{label}</button></QuickForm>)}</div>
    </FeedFrame>
  );
  return (
    <FeedFrame title={set.name} sub={set.mine ? SET_LABEL[set.kind] : `${SET_LABEL[set.kind]} from ${set.owner_name}`} back={back}>
      {set.about && <p className="whitespace-pre-line long-text">{set.about}</p>}
      {set.mine && !folder && <ButtonLink href={`/feed/new?set=${set.id}`} size="sm" icon="plus" className="justify-self-start">Write a post for it</ButtonLink>}
      {set.mine && (
        <details className="rounded-[14px] border border-line bg-card px-4"><summary className="flex min-h-12 cursor-pointer items-center font-semibold">{folder ? "Share, change or delete it" : "Change or delete it"}</summary>
          <div className="grid gap-5 pb-4">{folder && <SharedWith set={set} />}<SetForm kinds={[set.kind]} set={set} />
            <QuickForm action={dropSet} hidden={{ set: set.id }}><ConfirmButton label="Delete it" confirmLabel="Tap again to delete it. The posts stay up." className={buttonClass("danger", "sm")} /></QuickForm></div></details>
      )}
      {folder && !set.mine && <QuickForm action={setPerson} hidden={{ set: set.id, person: me.userId, on: "0" }}><ConfirmButton label="Leave this folder" confirmLabel="Tap again to leave" className={buttonClass("secondary", "sm")} /></QuickForm>}
      <PostResults ask={{ tab: "set", ref: set.id }} base={`/feed/sets/${set.id}`} q={q} what="its posts" empty={<EmptyState icon="newsfeed" title="No posts in it yet" body={folder ? "Tap the three dots on a post, then Put in a shared folder." : "Tap the three dots on one of your posts, then put it in here."} />} />
    </FeedFrame>
  );
}

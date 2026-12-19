import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { ButtonLink, PageHeader } from "@core/ui";
import { isUuid } from "../../domain/social-core";
import { socialLimits } from "../../config/limits";
import { socialSwitch } from "../../config/switches";
import { highlightStories, highlightsOf, storiesOf } from "../story-data";
import { HighlightForm, StoryMaker } from "../story-forms";
import { StoryView } from "../story-view";
import { LoadFailed } from "../../posts/states";

export const storiesNewMetadata: Metadata = { title: "New story" };
export const storiesOwnerMetadata: Metadata = { title: "Stories" };

export async function StoriesNewScreen() {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const [on, lim] = await Promise.all([socialSwitch("social_stories"), socialLimits()]);
  return (
    <div className="mx-auto grid max-w-[560px] gap-4">
      <PageHeader title="New story" sub="Shows at the top of the feed for a day, then only in highlights you keep." />
      {on ? <StoryMaker userId={me.userId} maxMb={lim.social_post_upload_mb} /> : <p className="text-muted">Stories are switched off right now.</p>}
    </div>
  );
}

// One member's stories now, then their highlights (?h=<id> opens one).
export async function StoriesOwnerScreen({ params, searchParams }: { params: Promise<{ owner: string }>; searchParams: Promise<{ h?: string }> }) {
  const [{ owner }, { h }] = await Promise.all([params, searchParams]);
  if (!isUuid(owner)) notFound();
  const me = await getMe();
  const mine = me?.userId === owner;
  const [list, hl, opened] = await Promise.all([storiesOf(owner, me?.userId ?? null), highlightsOf(owner), h && isUuid(h) ? highlightStories(h) : Promise.resolve(null)]);
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title={mine ? "Your story" : "Stories"} sub={mine ? "Who saw each one shows under it." : undefined} />
      {list.state === "error" ? <LoadFailed what="these stories" href={`/stories/${owner}`} />
        : list.rows.length === 0 && !opened ? <p className="text-muted">No stories right now.</p>
        : list.rows.map((s, i) => (
          <section key={s.id} className="grid gap-2" aria-label={`Story ${i + 1} of ${list.rows.length}`}>
            <StoryView s={s} label={`Story ${i + 1}`} />
            {mine && <p className="text-[14.5px] text-muted">Seen by {s.views ?? 0}</p>}
            {mine && <HighlightForm storyId={s.id} />}
          </section>
        ))}
      {hl.rows.length > 0 && (
        <nav aria-label="Highlights" className="flex flex-wrap gap-2">
          {hl.rows.map((x) => <ButtonLink key={x.id} href={`/stories/${owner}?h=${x.id}`} size="sm" variant={x.id === h ? "primary" : "secondary"}>{x.title}</ButtonLink>)}
        </nav>
      )}
      {opened?.map((s, i) => <StoryView key={s.id} s={s} label={`Highlight story ${i + 1}`} />)}
      {mine && <ButtonLink href="/stories/new" variant="primary" icon="plus" className="justify-self-start">Add to your story</ButtonLink>}
    </div>
  );
}

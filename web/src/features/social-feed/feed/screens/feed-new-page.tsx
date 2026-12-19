import { myLists } from "../../friends/friend-data";
import { managedPages } from "../../pageplus/page-plus-data";
import { socialLimits } from "../../config/limits";
import { socialSwitch } from "../../config/switches";
import Link from "next/link";
import { tiersOf } from "../../creator/creator-data";
import type { Metadata } from "next";
import { getMe } from "@core/supabase/server";
import { getResultCard } from "../social-data";
import { isUuid } from "../../domain/social-core";
import { Icon, PageHeader } from "@core/ui";
import { ComposeForm } from "../../posts/compose-form";
import { myPostAudience } from "../../settings/prefs-data";
import { recentTags, tagOptions } from "../tag-data";

export const feedNewMetadata: Metadata = { title: "New post" };

// New post. Can start from a horse, page, event or result: /feed/new?horse=ID&event=ID&profile=ID&result=ID
export async function FeedNewScreen({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const L = await socialLimits();
  const sp = await searchParams;
  const me = await getMe();
  const [tags, result, defaultAudience, recent, polls, lists, pages, tiers] = await Promise.all([
    tagOptions(me?.userId ?? ""),
    isUuid(sp.result) ? getResultCard(sp.result) : Promise.resolve(null),
    myPostAudience(),
    recentTags(),
    socialSwitch("social_polls"),
    myLists(),
    managedPages(),
    tiersOf(me?.userId ?? ""),
  ]);
  const pick = (v: string | undefined, list: { id: string }[]) => (isUuid(v) && list.some((x) => x.id === v) ? v : "");
  return (
    <div className="mx-auto max-w-[680px]">
      <Link href="/feed" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Feed</Link>
      <PageHeader title="New post" sub="Share a ride, a result, a new horse or barn news." />
      <ComposeForm tags={tags} result={result} maxChars={L.social_post_max_chars} maxFiles={L.social_post_max_files} defaultAudience={defaultAudience} recent={recent} quote={isUuid(sp.quote) ? sp.quote : null} polls={polls} lists={lists.rows.filter((l) => l.kind !== "favorites").map((l) => ({ id: l.id, name: l.name }))} pages={pages} fans={tiers.rows.some((t) => t.active)}
        initial={{ horse: pick(sp.horse, tags.horses), profile: pick(sp.profile, tags.profiles), event: pick(sp.event, tags.events), body: (sp.text ?? "").slice(0, 500) }} />
    </div>
  );
}

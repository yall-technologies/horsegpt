import Link from "next/link";
import type { Metadata } from "next";
import { getMe } from "@core/supabase/server";
import { getResultCard, tagOptions } from "@/lib/data/social";
import { isUuid } from "@/lib/social-core";
import { EmptyState, Icon, PageHeader } from "@core/ui";
import { runToFilm } from "@features/results-standings/server";
import { ComposeForm } from "@/components/social/compose-form";

export const metadata: Metadata = { title: "New post" };

// New post. Can start from a horse, page, event or result: /feed/new?horse=ID&event=ID&profile=ID&result=ID, or a published run: ?run=TOKEN
export default async function NewPostPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const me = await getMe();
  const [tags, result, run] = await Promise.all([
    tagOptions(me?.userId ?? ""),
    isUuid(sp.result) ? getResultCard(sp.result) : Promise.resolve(null),
    runToFilm(sp.run),
  ]);
  const pick = (v: string | undefined, list: { id: string }[]) => (isUuid(v) && list.some((x) => x.id === v) ? v : "");
  if (sp.run && !run) return <EmptyState icon="video" title="We can't find that run" body="Its results may have been corrected since. Open the show again and pick the run." action={{ label: "Find results", href: "/results/find" }} />;
  return (
    <div className="mx-auto max-w-[680px]">
      <Link href="/feed" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Feed</Link>
      <PageHeader title={run ? "Add a video of this run" : "New post"} sub={run ? "It goes up as a post, and plays on the run's page for whoever you pick." : "Share a ride, a result, a new horse or barn news."} />
      <ComposeForm tags={tags} result={result} run={run}
        initial={{ horse: pick(sp.horse, tags.horses), profile: pick(sp.profile, tags.profiles), event: pick(sp.event, tags.events), body: (sp.text ?? run?.label ?? "").slice(0, 500) }} />
    </div>
  );
}

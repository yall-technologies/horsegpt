import Link from "next/link";
import type { Metadata } from "next";
import { getMe } from "@/lib/supabase/server";
import { getResultCard, tagOptions } from "@/lib/data/social";
import { isUuid } from "@/lib/social-core";
import { Icon, PageHeader } from "@/components/ui";
import { ComposeForm } from "@/components/social/compose-form";

export const metadata: Metadata = { title: "New post" };

// New post. Can start from a horse, page, event or result: /feed/new?horse=ID&event=ID&profile=ID&result=ID
export default async function NewPostPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const me = await getMe();
  const [tags, result] = await Promise.all([
    tagOptions(me?.userId ?? ""),
    isUuid(sp.result) ? getResultCard(sp.result) : Promise.resolve(null),
  ]);
  const pick = (v: string | undefined, list: { id: string }[]) => (isUuid(v) && list.some((x) => x.id === v) ? v : "");
  return (
    <div className="mx-auto max-w-[680px]">
      <Link href="/feed" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Feed</Link>
      <PageHeader title="New post" sub="Share a ride, a result, a new horse or barn news." />
      <ComposeForm tags={tags} result={result}
        initial={{ horse: pick(sp.horse, tags.horses), profile: pick(sp.profile, tags.profiles), event: pick(sp.event, tags.events), body: (sp.text ?? "").slice(0, 500) }} />
    </div>
  );
}

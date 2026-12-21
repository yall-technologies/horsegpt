import { Button, EmptyState, EntityShell, PageHeader } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";
import { askStallion } from "../actions/ask-stallion";

export async function SitePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sb = await supabaseServer();
  const { data } = await sb.from("yallsify_sites").select("id, title, slug, stallion_uuid").eq("slug", slug).maybeSingle();
  const site = data as { id: string; title: string; slug: string; stallion_uuid: string | null } | null;
  if (!site) return <EmptyState title="Site not found" body="This ranch site is not published." />;
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <PageHeader title={site.title} sub="Ask This Stallion. Questions stay with the ranch." />
      <EntityShell entityType="place_venue" entityUuid={site.id} title={site.title} role="Producer" claimed />
      <form action={askStallion} className="grid gap-2">
        <input type="hidden" name="site_id" value={site.id} />
        <label htmlFor="question">Ask This Stallion</label>
        <textarea id="question" name="question" required className="input min-h-12" />
        <Button type="submit" variant="primary">Send question</Button>
      </form>
    </div>
  );
}

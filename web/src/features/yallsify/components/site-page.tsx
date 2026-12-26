import Link from "next/link";
import { Button, EmptyState, EntityShell, PageHeader } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { askStallion } from "../actions/ask-stallion";

const ASK_NOTE: Record<string, string> = {
  sent: "Your question was sent to the ranch.",
  failed: "Your question didn't send. Check your signal and try again.",
};

export async function SitePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ask?: string }> }) {
  const [{ slug }, { ask }, me, sb] = await Promise.all([params, searchParams, getMe(), supabaseServer()]);
  const { data } = await sb.from("yallsify_sites").select("id, title, slug, stallion_uuid").eq("slug", slug).maybeSingle();
  const site = data as { id: string; title: string; slug: string; stallion_uuid: string | null } | null;
  if (!site) return <EmptyState title="Site not found" body="This ranch site is not published." />;
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <PageHeader title={site.title} sub="Ask This Stallion. Questions stay with the ranch." />
      <EntityShell entityType="place_venue" entityUuid={site.id} title={site.title} role="Producer" claimed />
      {ask && Object.hasOwn(ASK_NOTE, ask) && <p role="status">{ASK_NOTE[ask]}</p>}
      {!me ? <p><Link href={`/sign-in?next=/sites/${site.slug}`}>Sign in</Link> to ask the ranch a question.</p> : <form action={askStallion} className="grid gap-2">
        <input type="hidden" name="site_id" value={site.id} />
        <input type="hidden" name="slug" value={site.slug} />
        <label htmlFor="question">Ask This Stallion</label>
        <textarea id="question" name="question" required className="input min-h-12" />
        <Button type="submit" variant="primary">Send question</Button>
      </form>}
    </div>
  );
}

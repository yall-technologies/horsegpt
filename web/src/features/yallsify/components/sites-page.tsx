import Link from "next/link";
import { EmptyState, PageHeader } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";

export async function SitesPage() {
  const sb = await supabaseServer();
  const { data } = await sb.from("yallsify_sites").select("id, slug, title, published").eq("published", true);
  const rows = (data ?? []) as { id: string; slug: string; title: string }[];
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title="Yallsify ranch sites" sub="Hosted ranch sites with an Ask This Stallion embed." />
      {rows.length === 0 ? <EmptyState title="No published sites" body="Published ranch sites show here." /> : (
        <ul className="grid gap-2">
          {rows.map((s) => (
            <li key={s.id}><Link href={`/sites/${s.slug}`} className="flex min-h-12 items-center font-semibold">{s.title}</Link></li>
          ))}
        </ul>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import { HorseBoard } from "@features/my-horses";
import { loadLists } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { horseLine } from "@/components/horses/horse-card";
import { getMyHorses } from "@/lib/data/horses";
import { supabaseServer } from "@core/supabase/server";
import { EmptyState, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Group and move horses" };

export default async function ManageHorses() {
  const [mine, { lists, failed }, sb] = await Promise.all([getMyHorses(), loadLists(), supabaseServer()]);
  const rows = mine.rows.filter((h) => h.sale_status !== "sold");
  const pages = [...new Set(rows.flatMap((h) => h.lives_at_profile_id ?? []))];
  const { data } = pages.length ? await sb.from("profiles").select("id,name").in("id", pages) : { data: [] };
  const placeOf = new Map((data ?? []).map((p) => [p.id as string, p.name as string]));
  return (
    <div className="mx-auto grid w-full max-w-[820px] gap-5">
      <BackLink href="/horses">Horses</BackLink>
      <PageHeader title="Group and move horses" sub="Groups are only for you. A new place shows on each horse's page." />
      {mine.state === "error" || failed ? <p role="alert" className="error-box">Your horses didn&rsquo;t load. Reload the page to try again.</p>
        : rows.length === 0 ? <EmptyState icon="horse" title="No horses yet" body="Add a horse first, then you can group them here." action={{ label: "Add a horse", href: "/horses/new" }} />
        : <HorseBoard groups={lists.filter((l) => l.kind === "group")} horses={rows.map((h) => ({ id: h.id, name: h.barn_name || h.name, details: horseLine(h.barn_name ? h.name : null, h.breed, h.foal_year),
            place: placeOf.get(h.lives_at_profile_id ?? "") ?? h.lives_at_text ?? "" }))} />}
    </div>
  );
}

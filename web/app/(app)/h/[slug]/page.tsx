import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { canonicalPathFor, normalizeSlug } from "@core/graph/canonical-slugs";
import { resolveCanonicalSlug } from "@core/graph/resolve-canonical-slug";
import { supabaseServer } from "@core/supabase/server";
import { ButtonLink, Card, EmptyState, PageShell, parsePageShellTab } from "@core/ui";
import { getHorse, horseOffspring, horsePeople, horseSales } from "@/lib/data/entities";
import { entityHref, isSlug, roleLabel, sexLabel } from "@/lib/entity-core";
import { claimState } from "@/components/entities/claim-panel";
import { count, day, usd } from "@/components/results/format";

export const metadata: Metadata = { title: "Horse" };

export default async function CanonicalHorsePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const decision = await resolveCanonicalSlug("horse", slug);
  if (decision.action === "redirect") {
    permanentRedirect(decision.location);
  }

  const activeSlug = decision.action === "render" ? decision.canonicalSlug : normalizeSlug(slug);
  if (!activeSlug) notFound();

  const tab = parsePageShellTab(sp.tab);
  const canonicalHref = canonicalPathFor("horse", activeSlug);

  if (isSlug(activeSlug)) {
    const [h, kids, people, sales, claim] = await Promise.all([
      getHorse(activeSlug),
      horseOffspring(activeSlug),
      horsePeople(activeSlug),
      horseSales(activeSlug),
      claimState("horse", activeSlug),
    ]);
    const horse = h.rows[0];
    if (horse) {
      const entityUuid = decision.action === "render" ? decision.thingUuid : "";
      const facts = [sexLabel(horse.sex), horse.breed, horse.foal_year ? `foaled ${horse.foal_year}` : null, horse.color]
        .filter(Boolean)
        .join(" · ");
      const isClaimed = Boolean(claim && "claimed" in claim ? claim.claimed : claim);

      return (
        <PageShell
          entityType="animal"
          entityUuid={entityUuid}
          title={horse.name}
          subtitle={facts || "Equine record"}
          entityPill={horse.is_sire ? "Stallion" : "Horse"}
          role={horse.is_sire ? "Sire" : "Horse"}
          claimed={isClaimed}
          verified={isClaimed}
          canonicalHref={canonicalHref}
          activeTab={tab}
          aboutContent={
            <Card>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div><dt className="text-[14px] font-semibold text-muted">Sire</dt><dd>{horse.sire_name ?? "Not listed"}</dd></div>
                <div><dt className="text-[14px] font-semibold text-muted">Dam</dt><dd>{horse.dam_name ?? "Not listed"}</dd></div>
                <div><dt className="text-[14px] font-semibold text-muted">Breeder</dt><dd>{horse.breeder_name ?? "Not listed"}</dd></div>
                <div><dt className="text-[14px] font-semibold text-muted">Published results</dt><dd className="num">{count(horse.results ?? 0)}</dd></div>
              </dl>
              {horse.is_sire ? (
                <p className="mt-4 flex flex-wrap gap-3">
                  <ButtonLink href={`/stallions/${encodeURIComponent(horse.name)}`}>Programs and fees</ButtonLink>
                  <ButtonLink href={`/sires/${encodeURIComponent(horse.name)}`}>Offspring results</ButtonLink>
                </p>
              ) : null}
            </Card>
          }
          connectionsContent={
            people.rows.length > 0 ? (
              <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
                {people.rows.map((p) => (
                  <li key={`${p.role}-${p.slug}`} className="flex items-center justify-between gap-3 px-4 py-3">
                    <Link href={entityHref("person", p.slug)} className="font-semibold underline">{p.name}</Link>
                    <span className="text-[14px] text-muted">{roleLabel(p.role)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon="profiles" title="No linked connections yet" body="Owners, riders, breeders, and trainers appear here as records connect." />
            )
          }
          recordsContent={
            <div className="grid gap-4">
              <Card>
                <p className="text-[15px] font-semibold text-ink">Offspring ({count(kids.rows.length)}) · Sales ({count(sales.rows.length)})</p>
                {sales.rows.length > 0 ? (
                  <ul className="mt-3 divide-y divide-line">
                    {sales.rows.map((s, idx) => (
                      <li key={idx} className="flex items-center justify-between gap-3 py-2 text-[14px]">
                        <span>{s.sale_name ?? "Sale"}{s.sale_date ? ` · ${day(s.sale_date)}` : ""}</span>
                        <span className="font-semibold num">{s.price != null ? usd(s.price) : "No price"}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-[14px] text-muted">No sale records on file yet.</p>
                )}
              </Card>
            </div>
          }
        />
      );
    }
  }

  const sb = await supabaseServer();
  const { data: listing } = decision.action === "render"
    ? await sb.from("horsepages_listings").select("id,entity_uuid,title,claim_status,town").eq("entity_uuid", decision.thingUuid).maybeSingle()
    : { data: null };

  const row = listing as { entity_uuid?: string; title?: string; claim_status?: string; town?: string | null } | null;
  if (!row?.title) notFound();

  return (
    <PageShell
      entityType="animal"
      entityUuid={row.entity_uuid ?? ""}
      title={row.title}
      subtitle={row.town ?? "HorseGPT Horse Page"}
      entityPill="Horse"
      role="Horse"
      claimed={row.claim_status === "claimed"}
      canonicalHref={canonicalHref}
      activeTab={tab}
      followSlot={<ButtonLink href="/crm/follow" variant="primary">Follow or subscribe</ButtonLink>}
    />
  );
}

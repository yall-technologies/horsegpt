import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@core/ui";
import { horseCard } from "../services/public-reads";
import { track } from "../services/track";

export const publicCardMetadata: Metadata = { title: "Horse" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ROLE: Record<string, string> = { owner: "Owner", co_owner: "Co-owner", breeder: "Breeder", rider: "Rider", trainer: "Trainer", lessee: "Leased by" };
const ID_WORDS: Record<string, string> = { microchip: "Microchip", tattoo: "Tattoo", registration: "Registration", brand: "Brand", passport: "Passport", ueln: "UELN" };

// S20 /horse/m/[id]: a horse's card for anyone, showing each part its owner left open to them (public by default).
export async function PublicCardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const h = UUID.test(id) ? await horseCard(id) : null;
  void track("public_card_renders");
  if (!h) return <main className="mx-auto max-w-[640px] p-4"><EmptyState icon="horse" title="This horse isn't shown here" body="Its owner keeps it to members or their team, or the link is wrong." action={{ label: "Find a horse", href: "/horse/find" }} /></main>;
  const facts: [string, string | number | null | undefined][] = [["Breed", h.breed], ["Sex", h.sex], ["Colour", h.color], ["Foaled", h.foal_year], ["Markings", h.markings],
    ["Registration", h.registry_ref], ["Lives at", [h.place?.page, h.place?.text].filter(Boolean).join(", ") || undefined],
    ["For sale", h.sale_status === "for_sale" ? "Yes" : h.sale_status === "for_lease" ? "For lease" : undefined]];
  return (
    <main className="mx-auto grid max-w-[640px] gap-4 p-4">
      <section aria-labelledby="h-name" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
        <h1 id="h-name" className="text-[28px] leading-tight">{h.name}</h1>
        {h.barn_name && <p className="text-muted">Called {h.barn_name}</p>}
        {h.unclaimed && <p className="rounded-[10px] bg-gold-soft px-3 py-2">Nobody owns this page yet. Members with papers can claim it.</p>}
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[17px]">
          {facts.filter(([, v]) => v != null && v !== "").map(([k, v]) => <Fragment key={k}><dt className="font-semibold">{k}</dt><dd>{v}</dd></Fragment>)}
        </dl>
      </section>
      {h.pedigree && h.pedigree.length > 0 && (
        <section aria-label="Sire and dam" className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
          {h.pedigree.map((p) => <p key={p.side}><span className="font-semibold capitalize">{p.side}:</span> {p.id ? <Link href={`/horse/m/${p.id}`}>{p.name}</Link> : p.name}</p>)}
        </section>
      )}
      {h.people && h.people.length > 0 && (
        <section aria-label="People" className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
          {h.people.map((p, i) => <p key={i}><span className="font-semibold">{ROLE[p.role] ?? "Team"}:</span> {p.name ?? "Private"}</p>)}
        </section>
      )}
      {h.ids && h.ids.length > 0 && (
        <section aria-label="Numbers" className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
          {h.ids.map((x, i) => <p key={i}><span className="font-semibold">{ID_WORDS[x.kind] ?? "Number"}:</span> <span className="num">{x.value}</span></p>)}
        </section>
      )}
    </main>
  );
}

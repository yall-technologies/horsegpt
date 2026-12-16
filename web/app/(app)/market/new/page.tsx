import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { myHorsesForAd, myProfiles } from "@/lib/data/market";
import { isHorseKind, isKind, isUuid, KIND_LABEL, KIND_PICK } from "@/lib/market/core";
import { Icon, PageHeader } from "@/components/ui";
import { MarketNav } from "@/components/market/bits";
import { AdForm, type AdValues } from "@/components/market/ad-form";

export const metadata: Metadata = { title: "Post an ad" };

// Post an ad: pick what it is, then one form (photos, facts, price, place, description with "Write my ad").
export default async function NewAdPage({ searchParams }: { searchParams: Promise<{ kind?: string; horse?: string }> }) {
  const { kind, horse } = await searchParams;
  const me = await getMe();
  if (!me) redirect("/sign-in?next=/market/new");

  if (!isKind(kind)) {
    return (
      <div className="mx-auto grid max-w-[900px] gap-1">
        <PageHeader title="Post an ad" sub="Takes about two minutes. HorseGPT doesn't take payment; buyers pay you directly." />
        <MarketNav current="new" />
        <h2 className="mb-2 text-[19px]">What are you listing?</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {KIND_PICK.map((k) => (
            <li key={k.kind}>
              <Link href={`/market/new?kind=${k.kind}`} className="flex min-h-[72px] items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{KIND_LABEL[k.kind]}</span>
                  <span className="block text-[15px] text-muted">{k.hint}</span>
                </span>
                <Icon name="chevronRight" className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const [horses, profiles] = await Promise.all([isHorseKind(kind) ? myHorsesForAd() : Promise.resolve(null), myProfiles()]);
  const h = horse && isUuid(horse) ? horses?.rows.find((x) => x.id === horse) : undefined;
  const values: Partial<AdValues> | undefined = h ? {
    title: h.name, breed: h.breed ?? "", sex: (h.sex ?? "").toLowerCase(), color: h.color ?? "", foal_year: h.foal_year ? String(h.foal_year) : "",
    sire: h.sire ?? "", dam: h.dam ?? "", animal_id: h.id, registry_horse_id: h.registry_ref && h.registry_ref !== "sample" ? h.registry_ref : "",
  } : undefined;

  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <Link href="/market/new" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Pick a different kind</Link>
      <PageHeader title={`Post: ${KIND_LABEL[kind].toLowerCase()}`} sub={h ? `Filled in from ${h.name}. Check it, add photos and a price.` : "Add photos, a few facts and a price. You can save a draft any time."} />
      <AdForm key={h?.id ?? "blank"} kind={kind} userId={me.userId} listingId={null} newId={randomUUID()} values={values}
        horses={(horses?.rows ?? []).map(({ id, name }) => ({ id, name }))} profiles={profiles} fromHorse={h?.id ?? null} />
    </div>
  );
}

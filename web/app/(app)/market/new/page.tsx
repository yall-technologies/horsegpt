import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { myHorsesForAd, myProfiles } from "@/lib/data/market";
import { priceReport, registryParents } from "@/lib/data/sales";
import { isHorseKind, isKind, isUuid, KIND_LABEL, KIND_PICK } from "@/lib/market/core";
import { Icon, PageHeader } from "@core/ui";
import { MarketNav } from "@/components/market/bits";
import { AdListForm, adSettingList } from "@features/marketplace/server";
import { AdForm, type AdValues } from "@/components/market/ad-form";

export const metadata: Metadata = { title: "Post an ad" };

// Post an ad: pick what it is, then one form (photos, facts, price, place, description with "Write my ad").
export default async function NewAdPage({ searchParams }: { searchParams: Promise<{ kind?: string; horse?: string; section?: string }> }) {
  const { kind: asked, horse, section } = await searchParams;
  // A section is a kind with its category already filled in (cattle and stock, hay and feed).
  const picked = KIND_PICK.find((k) => k.section === section);
  const kindParam = picked?.kind ?? asked;
  // "Sell Dobe" links here with just ?horse=<id or name>: that means a horse for sale.
  const kind = isKind(kindParam) ? kindParam : horse ? "horse_sale" : kindParam;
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
            <li key={k.section}>
              <Link href={`/market/new?section=${k.section}`} className="flex min-h-[72px] items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{k.label}</span>
                  <span className="block text-[15px] text-muted">{k.hint}</span>
                </span>
                <Icon name="chevronRight" className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-3"><AdListForm /></div>
      </div>
    );
  }

  const [horses, profiles, breeds, disciplines] = await Promise.all([isHorseKind(kind) ? myHorsesForAd() : Promise.resolve(null), myProfiles(), adSettingList("market_breeds"), adSettingList("market_disciplines")]);
  const h = horse ? (isUuid(horse) ? horses?.rows.find((x) => x.id === horse) : horses?.rows.find((x) => x.name.trim().toLowerCase() === horse.trim().toLowerCase())) : undefined;
  const typedName = horse && !isUuid(horse) && !h ? horse.trim().slice(0, 120) : "";
  const hint = h && kind === "horse_sale" ? await priceHint(h) : null;
  const values: Partial<AdValues> | undefined = h ? {
    title: h.name, breed: h.breed ?? "", sex: (h.sex ?? "").toLowerCase(), color: h.color ?? "", foal_year: h.foal_year ? String(h.foal_year) : "",
    sire: h.sire ?? "", dam: h.dam ?? "", animal_id: h.id, registry_horse_id: h.registry_ref && h.registry_ref !== "sample" ? h.registry_ref : "",
    ...(hint ? { price: String(hint.suggest) } : {}),
  } : typedName ? { title: typedName } : picked?.category ? { details: { category: picked.category } } : undefined;

  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <Link href="/market/new" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Pick a different kind</Link>
      <PageHeader title={`Post: ${(picked?.label ?? KIND_LABEL[kind]).toLowerCase()}`} sub={h ? `Filled in from ${h.name}. Check the ad we wrote, add photos, then post.` : "Add photos, a few facts and a price. You can save a draft any time."} />
      <AdForm key={h?.id ?? (typedName || picked?.section || "blank")} breeds={breeds} disciplines={disciplines} kind={kind} userId={me.userId} listingId={null} newId={randomUUID()} values={values}
        horses={(horses?.rows ?? []).map(({ id, name }) => ({ id, name }))} profiles={profiles} fromHorse={h?.id ?? null}
        autoWrite={Boolean(h || typedName) && kind === "horse_sale"} priceNote={hint ? hint.note : h && kind === "horse_sale" ? "We couldn't find comparable sales for this horse, so the price is empty. Type what you want for her or him." : null} />
    </div>
  );
}

// A price to start from, only when the sales records are reachable and hold comparable sales in dollars. Never invented.
async function priceHint(h: { name: string; sex: string | null; foal_year: number | null; sire: string | null; dam: string | null; registry_ref: string | null }) {
  try {
    const reg = h.registry_ref && /^\d+$/.test(h.registry_ref) ? await registryParents(h.registry_ref) : null;
    const sire = h.sire ?? reg?.sire ?? null;
    if (!sire) return null;
    const rep = await Promise.race([
      priceReport({ name: h.name, sire, grandsire: reg?.grandsire ?? null, dam: h.dam ?? reg?.dam ?? null, sex: h.sex, foalYear: h.foal_year, from: "mine" }),
      new Promise<null>((ok) => setTimeout(() => ok(null), 8000)),
    ]);
    const r = rep && rep.state === "ok" ? rep.ranges.find((x) => x.currency === "USD") : null;
    if (!r || !r.median) return null;
    const suggest = Math.round(Number(r.median) / 100) * 100;
    const d = (n: number) => `$${Math.round(Number(n)).toLocaleString("en-US")}`;
    return { suggest, note: `Starting price ${d(suggest)}: the middle of ${r.count} similar horses by the same sire sold at auction (${d(r.low)} to ${d(r.high)}). It is a guess from past sales, so change it to what you want.` };
  } catch {
    return null;
  }
}

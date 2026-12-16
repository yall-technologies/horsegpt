import type { Metadata } from "next";
import Link from "next/link";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@/lib/tz";
import { horseLabel, isMareLike, isUuid, money, myHorses, myStallions, stallionDirectory } from "@/lib/data/breeding";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { NewBreedingForm, type PickedStallion } from "@/components/breeding/new-breeding-form";

export const metadata: Metadata = { title: "Track a breeding" };

// Track a breeding. "Request a breeding" on a stallion page links here with ?stallion=<animal id> (a member's
// stallion: saving sends a booking request) or ?stallion_name=<registry name> (typed in for you).
export default async function NewBreedingPage({ searchParams }: { searchParams: Promise<{ mare?: string; stallion?: string; stallion_name?: string; date?: string }> }) {
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const [horses, stallions] = await Promise.all([myHorses(), myStallions()]);
  const mares = horses.rows.filter((h) => isMareLike(h)).map((h) => ({ id: h.id, label: horseLabel(h) }));
  // ?mare= / ?stallion= may be names typed in a sentence ("bred Dobe to Frenchmans Guy on April 12"); ?date= is YYYY-MM-DD.
  const same = (a: string | null | undefined, b: string) => (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
  const mareParam = (sp.mare ?? "").trim().slice(0, 120);
  const ownMare = mareParam && !isUuid(mareParam) ? horses.rows.find((h) => isMareLike(h) && (same(h.name, mareParam) || same(h.barn_name, mareParam))) : null;
  const defaultMare = isUuid(mareParam) ? mareParam : ownMare?.id ?? null;
  const defaultMareName = mareParam && !isUuid(mareParam) && !ownMare ? mareParam : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") && sp.date! <= today ? sp.date! : null;
  let preset: PickedStallion | null = null;
  const stallionName = (sp.stallion_name ?? (sp.stallion && !isUuid(sp.stallion) ? sp.stallion : "")).trim().slice(0, 120);
  const ownByName = stallionName ? stallions.rows.find((x) => same(x.name, stallionName) || same(x.barn_name, stallionName)) : null;
  if (ownByName) preset = { ref: `a:${ownByName.id}`, name: horseLabel(ownByName), line: "Your stallion", source: "mine" };
  if (!preset && isUuid(sp.stallion)) {
    const own = stallions.rows.find((s) => s.id === sp.stallion);
    if (own) preset = { ref: `a:${own.id}`, name: horseLabel(own), line: "Your stallion", source: "mine" };
    else {
      const dir = await stallionDirectory(sp.stallion_name ?? "", 50);
      const d = dir.rows.find((x) => x.animal_id === sp.stallion);
      if (d) preset = { ref: `d:${d.animal_id}`, name: d.name, source: "directory",
        line: [d.station_name ?? "Member's stallion", d.state, d.fee_cents != null ? `fee ${money(d.fee_cents)}` : null].filter(Boolean).join(" · ") };
    }
  }
  if (!preset && stallionName) preset = { ref: "", name: stallionName, line: "", source: "typed" };
  return (
    <div className="mx-auto grid max-w-[720px] gap-4">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title="Track a breeding" sub="HorseGPT counts down to the due date, plans the 14, 30 and 60-day checks and puts them on your calendar." />
      {horses.state === "error" && <ErrorState title="Your horses can't be read right now" body="You can still type the mare's name. Try again in a minute to pick from your horses." />}
      <NewBreedingForm mares={mares} stallions={stallions.rows.map((s) => ({ id: s.id, label: horseLabel(s) }))} defaultMare={defaultMare} defaultMareName={defaultMareName} defaultDate={date}
        preset={preset} today={today} thisYear={Number(today.slice(0, 4))} />
    </div>
  );
}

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
export default async function NewBreedingPage({ searchParams }: { searchParams: Promise<{ mare?: string; stallion?: string; stallion_name?: string }> }) {
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const [horses, stallions] = await Promise.all([myHorses(), myStallions()]);
  const mares = horses.rows.filter((h) => isMareLike(h)).map((h) => ({ id: h.id, label: horseLabel(h) }));
  let preset: PickedStallion | null = null;
  if (isUuid(sp.stallion)) {
    const own = stallions.rows.find((s) => s.id === sp.stallion);
    if (own) preset = { ref: `a:${own.id}`, name: horseLabel(own), line: "Your stallion", source: "mine" };
    else {
      const dir = await stallionDirectory(sp.stallion_name ?? "", 50);
      const d = dir.rows.find((x) => x.animal_id === sp.stallion);
      if (d) preset = { ref: `d:${d.animal_id}`, name: d.name, source: "directory",
        line: [d.station_name ?? "Member's stallion", d.state, d.fee_cents != null ? `fee ${money(d.fee_cents)}` : null].filter(Boolean).join(" · ") };
    }
  }
  if (!preset && sp.stallion_name) preset = { ref: "", name: sp.stallion_name.slice(0, 120), line: "", source: "typed" };
  return (
    <div className="mx-auto grid max-w-[720px] gap-4">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title="Track a breeding" sub="HorseGPT counts down to the due date, plans the 14, 30 and 60-day checks and puts them on your calendar." />
      {horses.state === "error" && <ErrorState title="Your horses can't be read right now" body="You can still type the mare's name. Try again in a minute to pick from your horses." />}
      <NewBreedingForm mares={mares} stallions={stallions.rows.map((s) => ({ id: s.id, label: horseLabel(s) }))} defaultMare={sp.mare ?? null}
        preset={preset} today={today} thisYear={Number(today.slice(0, 4))} />
    </div>
  );
}

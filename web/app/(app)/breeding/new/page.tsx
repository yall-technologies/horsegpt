import type { Metadata } from "next";
import Link from "next/link";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { horseLabel, isMareLike, isUuid, money, myHorses } from "@/lib/data/breeding";
import { loadMyStallions } from "@/lib/data/my-stallions";
import { bookableStallion } from "@features/breeding-stallions/server";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { NewBreedingForm, type PickedStallion } from "@/components/breeding/new-breeding-form";

export const metadata: Metadata = { title: "Track a breeding" };

// Track a breeding. "Request a breeding" on a stallion page links here with ?stallion=<animal id> (a member's
// stallion: saving sends a booking request) or ?stallion_name=<registry name> (typed in for you).
export default async function NewBreedingPage({ searchParams }: { searchParams: Promise<{ mare?: string; stallion?: string; stallion_name?: string; date?: string }> }) {
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const [horses, stallions] = await Promise.all([myHorses(), loadMyStallions()]);
  const mares = horses.rows.filter((h) => isMareLike(h)).map((h) => ({ id: h.id, label: horseLabel(h) }));
  // ?mare= / ?stallion= may be names typed in a sentence ("bred Dobe to Sample Rusty Drifter on April 12"); ?date= is YYYY-MM-DD.
  const same = (a: string | null | undefined, b: string) => (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
  const mareParam = (sp.mare ?? "").trim().slice(0, 120);
  const ownMare = mareParam && !isUuid(mareParam) ? horses.rows.find((h) => isMareLike(h) && (same(h.name, mareParam) || same(h.barn_name, mareParam))) : null;
  const defaultMare = isUuid(mareParam) ? mareParam : ownMare?.id ?? null;
  const defaultMareName = mareParam && !isUuid(mareParam) && !ownMare ? mareParam : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") && sp.date! <= today ? sp.date! : null;
  let preset: PickedStallion | null = null;
  const stallionName = (sp.stallion_name ?? (sp.stallion && !isUuid(sp.stallion) ? sp.stallion : "")).trim().slice(0, 120);
  const mineAs = (own: { id: string; name: string; barn_name: string | null; is_mine: boolean }): PickedStallion =>
    ({ ref: `a:${own.id}`, name: horseLabel(own), line: own.is_mine ? "Your stallion" : "You work for him", source: "mine" });
  // The exact stallion a link names comes before any of mine that shares his name.
  if (isUuid(sp.stallion)) {
    const own = stallions.rows.find((s) => s.id === sp.stallion);
    const his = own ? null : await bookableStallion(sp.stallion);
    if (own) preset = mineAs(own);
    else if (his) preset = { ref: `d:${his.id}`, name: his.name, source: "directory", line: [his.station ?? "Member's stallion", his.feeCents != null ? `fee ${money(his.feeCents)}` : null].filter(Boolean).join(" · ") };
  }
  const ownByName = !preset && stallionName ? stallions.rows.find((x) => same(x.name, stallionName) || same(x.barn_name, stallionName)) : null;
  if (ownByName) preset = mineAs(ownByName);
  if (!preset && stallionName) preset = { ref: "", name: stallionName, line: "", source: "typed" };
  return (
    <div className="mx-auto grid max-w-[720px] gap-4">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title={preset?.source === "directory" ? "Request a breeding" : "Track a breeding"} sub="HorseGPT counts down to the due date, plans her pregnancy checks and puts them on your calendar." />
      {horses.state === "error" && <ErrorState title="Your horses can't be read right now" body="You can still type the mare's name. Try again in a minute to pick from your horses." />}
      <NewBreedingForm mares={mares} stallions={stallions.rows.map((s) => ({ id: s.id, label: horseLabel(s) }))} defaultMare={defaultMare} defaultMareName={defaultMareName} defaultDate={date}
        preset={preset} today={today} thisYear={Number(today.slice(0, 4))} />
    </div>
  );
}

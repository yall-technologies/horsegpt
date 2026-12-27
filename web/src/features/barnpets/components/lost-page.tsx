import type { Metadata } from "next";
import { StateSelect } from "@/components/community/bits";
import { Day } from "@/components/land/day-words";
import { Facts } from "@/components/land/facts";
import { isState } from "@/lib/community";
import { todayIn, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { AppSwitch } from "@core/ui/app-switch";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { PageHeader } from "@core/ui/page-header";
import { loadLost } from "../services/load-lost";
import { PetList } from "./pet-list";
import { PetTabs } from "./pet-tabs";

export const lostMetadata: Metadata = { title: "Lost pets" };
type Props = { searchParams: Promise<{ state?: string }> };

async function Body({ asked }: { asked?: string }) {
  const state = asked && isState(asked) ? asked : null;
  const [h, tz] = await Promise.all([loadLost(state), getTz()]);
  if (!h) return null;
  const today = todayIn(tz);
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <div className="min-w-0"><PageHeader title="Lost pets" sub="Pets members are looking for. Seen one? Open its page and tell the owner." /><PetTabs current="lost" /></div>
      {h.failed && <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>}
      <form className="flex flex-wrap items-end gap-3" action="/pets/lost"><StateSelect any="Every state" defaultValue={state} /><Button type="submit" variant="secondary">Show</Button></form>
      {h.pets.length === 0 ? <EmptyState icon="search" title={state ? "No lost pets in that state" : "No lost pets right now"} body="If yours goes missing, open its page and tap It's lost." /> : (
        <PetList pets={h.pets} photos={h.photos} today={today} more={(p) => <p className="text-[15px] long-text"><Facts parts={[p.lost_place, p.lost_state, p.lost_at && <Day on={ymdIn(p.lost_at, tz)} today={today} />]} /></p>} />
      )}
      <p className="text-[15px] text-muted"><span>Days a pet stays on this list:</span> <span>{h.days}.</span> <span>Its owner can put it back on.</span></p>
    </div>
  );
}
export async function LostPage({ searchParams }: Props) {
  const { state } = await searchParams;
  return <AppSwitch on="app_barnpets" name="BarnPets">{() => <Body asked={state} />}</AppSwitch>;
}

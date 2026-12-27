import Link from "next/link";
import { Badge } from "@core/ui";
import type { Trip } from "@/lib/data/travel";
import { stateName } from "@/lib/travel/states";
import type { SharedTripRow } from "../data/trip-plan";
import { PERSON_ROLES, ROAD_STATUS, wordFor } from "../domain/words";
import { daysWords } from "./trip-format";

const BOX = "grid h-full content-start gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink";

export function TripCard({ trip: t, names, today }: { trip: Trip; names: Map<string, string>; today: string }) {
  const horses = t.animalIds.map((id) => names.get(id)).filter(Boolean).join(", ");
  const states = t.toStates.map(stateName).join(", ");
  return (
    <Link href={`/travel/trips/${t.id}`} className={BOX}>
      <span className="flex flex-wrap items-center gap-2"><span className="font-bold long-text">{t.title}</span>{t.leaveOn === today && <Badge tone="gold">Leaving today</Badge>}</span>
      <span className="text-[15px] text-muted">{daysWords(t.leaveOn, t.returnOn)}{states ? ` · ${states}` : ""}</span>
      {horses && <span className="text-[15px] text-muted long-text">{horses}</span>}
      <span className="text-[15px]"><span className="num font-semibold">{t.checklist.filter((i) => i.done).length}</span> of {t.checklist.length} packed</span>
    </Link>
  );
}

export function SharedTripCard({ trip: t }: { trip: SharedTripRow }) {
  return (
    <Link href={`/travel/trips/${t.trip_id}`} className={BOX}>
      <span className="flex flex-wrap items-center gap-2"><span className="font-bold long-text">{t.title}</span>
        {t.status === "invited" ? <Badge tone="warn">Asked, answer inside</Badge> : <Badge tone="teal">{wordFor(ROAD_STATUS, t.road_status)}</Badge>}</span>
      <span className="text-[15px] text-muted long-text">{t.owner_name}&rsquo;s trip · {daysWords(t.leave_on, t.return_on)}</span>
      <span className="text-[15px]">You: {wordFor(PERSON_ROLES, t.role)}</span>
    </Link>
  );
}

import { Badge, Card } from "@core/ui";
import { longDate } from "@/lib/care-dates";
import { dropPersonAction } from "../actions/drop-person";
import { PERSON_ROLES, PERSON_STATUS, wordFor } from "../domain/words";
import { TripPersonForm } from "./trip-person-form";
import { TripRemove } from "./trip-remove";

export type PersonLine = { id: string; name: string; role: string; status?: keyof typeof PERSON_STATUS; until?: string | null };
const TONES = { listed: "neutral", invited: "warn", accepted: "ok", declined: "danger" } as const;

/** `owner` can add and remove people; `sharing` says whether members can be asked right now. */
export function TripPeople({ tripId, people, failed, owner, sharing }: { tripId: string; people: PersonLine[]; failed: boolean; owner: boolean; sharing: boolean }) {
  return (
    <section aria-labelledby="people-h" className="grid gap-3">
      <h2 id="people-h" className="text-[20px]">Who&rsquo;s going</h2>
      {failed && <p role="alert" className="error-box">The list of people didn&rsquo;t load. Reload the page to see it.</p>}
      {!failed && people.length === 0 && <p className="text-muted">Nobody listed yet.{owner && " Add who's coming below."}</p>}
      {people.length > 0 && (
        <ul className="grid gap-2">
          {people.map((p) => (
            <li key={p.id}>
              <Card className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="long-text min-w-0"><span className="font-bold">{p.name}</span> · {wordFor(PERSON_ROLES, p.role)}</p>
                {p.status && <Badge tone={TONES[p.status]}>{PERSON_STATUS[p.status]}</Badge>}
                {p.until && p.status !== "declined" && <span className="text-[14.5px] text-muted">sees this until {longDate(p.until)}</span>}
                {owner && <TripRemove action={dropPersonAction} fields={{ trip: tripId, person: p.id }} label={`Remove ${p.name}`} confirmLabel={`Tap again to remove ${p.name}`} />}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {owner && (
        <details className="rounded-[12px] border border-line bg-card px-3 py-1">
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">Add someone</summary>
          <TripPersonForm tripId={tripId} sharing={sharing} />
        </details>
      )}
    </section>
  );
}

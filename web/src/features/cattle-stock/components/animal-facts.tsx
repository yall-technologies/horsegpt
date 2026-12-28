// What is known about an animal, for someone who may look but not change it.
import { Card } from "@core/ui/card";
import { longDate } from "@/lib/care-dates";
import type { Animal } from "../domain/types";
import { kindOf, sexOf, statusOf, usedFor } from "../domain/words";

export function AnimalFacts({ animal: a }: { animal: Animal }) {
  const facts: [string, string | null][] = [
    ["Tag", a.tag], ["Name", a.name], ["Official ID", a.official_id], ["Kind", kindOf(a)], ["Sex", sexOf(a)], ["Used for", usedFor(a)], ["Breed", a.breed],
    ["Born", a.born_on ? longDate(a.born_on) : null], ["Color", a.color], ["Weight", a.weight_lb ? `${a.weight_lb} lb` : null], ["Status", statusOf(a)],
    ["Bought on", a.bought_on ? longDate(a.bought_on) : null], ["Notes", a.notes],
  ];
  return (
    <Card>
      <h2 className="mb-3 text-[17px]">Details</h2>
      <dl className="grid gap-3 md:grid-cols-2">
        {facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-[14px] text-muted">{k}</dt><dd className="long-text">{v}</dd></div>)}
      </dl>
    </Card>
  );
}

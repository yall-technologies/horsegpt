import { callName, type Horse } from "@/lib/data/care";
import { horseHref } from "@/lib/data/horses";
import type { Contact } from "../../data/contacts";
import type { StallExtras } from "../../data/stall-extras";
import type { CardSource } from "../../domain/stall-card";

/** One horse's page address and everything its stall card can show, for both stall card screens. */
export function cardSourceFor(horse: Horse, contacts: Contact[], extras: StallExtras | undefined): { path: string; source: CardSource } {
  return {
    path: horseHref({ id: horse.id, name: horse.name, registry_ref: horse.registryRef }),
    source: {
      horse: { callName: callName(horse), registeredName: horse.name, breed: horse.breed, color: horse.color, sex: horse.sex, foalYear: horse.foalYear },
      contacts: contacts.map((c) => ({ id: c.id, name: c.name, relation: c.relation, phone: c.phone })),
      vets: (extras?.vets ?? []).map((v) => ({ id: v.id, name: v.name, business: v.business, phone: v.phone, afterHours: v.afterHours })),
      feeding: extras?.feeding ?? [], medications: extras?.medications ?? [],
    },
  };
}

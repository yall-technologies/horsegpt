import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import { horseInsured } from "../data/insured";

/** "Insured" on a horse's page, when its owner chose to show it. Nothing at all otherwise. */
export async function InsuredBadge({ animalId }: { animalId: string }) {
  return (await horseInsured(animalId)) ? <Badge tone="ok"><Icon name="shield" size={14} />Insured, says the owner</Badge> : null;
}

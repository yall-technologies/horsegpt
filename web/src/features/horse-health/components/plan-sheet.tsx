import { Sheet } from "@/components/care/sheet";
import { hmIn, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { healthLists } from "../data/lists";
import { healthNumbers } from "../data/numbers";
import { firstDose } from "../domain/first-dose";
import { PlanForm } from "./plan-form";

/** The button that starts a medicine, for one horse or for any of them. */
export async function PlanSheet({ horses, horse }: { horses: { id: string; name: string }[]; horse?: { id: string; name: string } }) {
  const [tz, lists, n] = await Promise.all([getTz(), healthLists(), healthNumbers()]);
  return (
    <Sheet label="Start a medicine plan" title={`Start a medicine plan${horse ? ` for ${horse.name}` : ""}`} variant="primary">
      <PlanForm horses={horses} defaultHorseId={horse?.id} first={firstDose(todayIn(tz), hmIn(new Date(), tz))} medicines={lists.medicines} stagesMax={n.health_stages_max} />
    </Sheet>
  );
}

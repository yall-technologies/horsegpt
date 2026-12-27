import { Field as Box, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { FarmPick } from "@/components/land/farm-pick";
import { box, dollarBox } from "@core/forms/show";
import { saveHorse } from "../actions/save-horse";
import { CAME, FIELD } from "../config/limits";
import type { Choices } from "../services/load-choices";
import type { Horse } from "../services/rows";
import { PickNamed, PickWord } from "./bits";

/** Takes in a horse, or changes the one given. `owns` is false for a farm helper, who can't move the horse to another farm. */
export function HorseForm({ choices, today, h, owns = true }: { choices: Choices; today: string; h?: Horse; owns?: boolean }) {
  return (
    <ActionForm action={saveHorse} submit={h ? "Save" : "Take in this horse"} hidden={h && { id: h.id }} className="gap-4">
      <Box label="Horse's name" htmlFor="horse-name" hint="A name just for now is fine."><TextInput id="horse-name" name="horse_name" required maxLength={FIELD.name} defaultValue={box(h && (h.horse_name || h.title))} /></Box>
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="Day it came in" htmlFor="horse-in"><TextInput id="horse-in" type="date" name="intake_on" defaultValue={h ? box(h.intake_on) : today} /></Box>
        <PickWord id="horse-how" name="came_how" label="How it came to you" list={CAME} none="Not said" value={h?.came_how} />
        <Box label="Who or where it came from" htmlFor="horse-from"><TextInput id="horse-from" name="came_from" maxLength={FIELD.from} defaultValue={box(h?.came_from)} /></Box>
        <Box label="Adoption fee" htmlFor="horse-fee"><TextInput id="horse-fee" name="fee" inputMode="decimal" defaultValue={dollarBox(h?.fee_cents)} /></Box>
        <PickNamed id="horse-foster" name="foster_id" label="Foster home" none="Not at a foster home" items={choices.fosters} value={h?.foster_id} />
        <PickNamed id="horse-page" name="animal_id" label="Its page in My Horses" none="No page picked" items={choices.animals} value={h?.animal_id} />
        <PickNamed id="horse-listing" name="listing_id" label="Its public listing" hint="It's marked adopted when the adopter says yes." none="No listing picked" items={choices.listings} value={h?.listing_id} />
      </div>
      <Box label="How it looked when it came in" htmlFor="horse-condition" hint="Weight, feet, wounds, how it acts."><TextArea id="horse-condition" name="condition" maxLength={FIELD.condition} defaultValue={box(h?.condition)} /></Box>
      {owns ? <FarmPick id="horse-farm" value={h?.farm_id} /> : h?.farm_id && <input type="hidden" name="farm_id" value={h.farm_id} />}
    </ActionForm>
  );
}

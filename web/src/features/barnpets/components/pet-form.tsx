import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { FarmPick } from "@/components/land/farm-pick";
import { box } from "@core/forms/show";
import { savePet } from "../actions/save-pet";
import { FIELD, SEEN_BY, SEX } from "../config/limits";
import type { Pet } from "../services/rows";

/** Adds a pet, or changes the one given. `mine` is false for a farm helper, who can't move the pet to another farm. */
export function PetForm({ kinds, p, mine = true }: { kinds: string[]; p?: Pet; mine?: boolean }) {
  const all = p && !kinds.includes(p.pet_kind) ? [...kinds, p.pet_kind] : kinds;
  return (
    <ActionForm action={savePet} submit="Save" hidden={p && { id: p.id, was_kind: p.pet_kind, ...(p.photo_path && { old_photo: p.photo_path }) }} className="gap-4">
      <Box label="Name" htmlFor="pet-name"><TextInput id="pet-name" name="name" required maxLength={FIELD.name} defaultValue={box(p?.name)} /></Box>
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="Kind of pet" htmlFor="pet-kind"><Select id="pet-kind" name="pet_kind" defaultValue={p?.pet_kind}>{all.map((k) => <option key={k} value={k}>{k}</option>)}</Select></Box>
        <Box label="Breed" htmlFor="pet-breed"><TextInput id="pet-breed" name="breed" maxLength={FIELD.short} defaultValue={box(p?.breed)} /></Box>
        <Box label="Male or female" htmlFor="pet-sex"><Select id="pet-sex" name="sex" defaultValue={box(p?.sex)}><option value="">Not said</option>{Object.entries(SEX).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
        <Box label="Color and marks" htmlFor="pet-color"><TextInput id="pet-color" name="color" maxLength={FIELD.short} defaultValue={box(p?.color)} /></Box>
        <Box label="Day it was born" htmlFor="pet-born" hint="Your best guess is fine."><TextInput id="pet-born" type="date" name="born_on" defaultValue={box(p?.born_on)} /></Box>
        <Box label={p?.photo_path ? "Change the photo" : "Photo"} htmlFor="pet-photo" hint="JPG, PNG, WEBP or HEIC, up to 15 MB."><input id="pet-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="min-h-12 w-full min-w-0 max-w-full" /></Box>
      </div>
      <Box label="About" htmlFor="pet-about"><TextArea id="pet-about" name="about" maxLength={FIELD.about} defaultValue={box(p?.about)} /></Box>
      <Box label="Who can look at its page" htmlFor="pet-seen" hint="Its health, vet, chip and feeding notes are never on the page others see."><Select id="pet-seen" name="visibility" defaultValue={p?.visibility}>{Object.entries(SEEN_BY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
      {mine ? <FarmPick id="pet-farm" value={p?.farm_id} /> : p?.farm_id && <input type="hidden" name="farm_id" value={p.farm_id} />}
      {p && <Box label="Day it passed on" htmlFor="pet-passed" hint="Its page stays. Its reminders stop."><TextInput id="pet-passed" type="date" name="passed_on" defaultValue={box(p.passed_on)} /></Box>}
      {p && <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="archived" value="1" defaultChecked={p.status !== "active"} className="h-5 w-5" />Lives somewhere else now (keeps its page, stops its reminders)</label>}
    </ActionForm>
  );
}

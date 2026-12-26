import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField } from "@core/desk/fields";
import { saveKit } from "../actions/save-kit";
import type { Kit } from "../data/kits";
import type { Offer } from "../data/offers";
import { KIT_CHOICES } from "../domain/kits";

export const KitForm = ({ page, kit, offers }: { page: string; kit?: Kit; offers: Offer[] }) => (
  <DeskForm action={saveKit} submit={kit ? "Save changes" : "Make this kit"} hidden={{ page, kit: kit?.id }} keep={Boolean(kit)}>
    <PickField name="tier" label="Which kit" choices={KIT_CHOICES} required value={kit?.tier} />
    <TextField name="headline" label="Big words" max={60} required value={kit?.headline} placeholder="Trims every Tuesday" />
    <TextField name="line" label="Small words" max={160} value={kit?.line} placeholder="Scan to see our page" />
    {offers.length > 0 && <PickField name="offer" label="Offer to print on it" none="No offer" choices={offers.map((o) => ({ code: o.id, name: `${o.title} (${o.code})` }))} value={kit?.offer_id} />}
  </DeskForm>
);

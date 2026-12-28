import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField } from "@core/desk/fields";
import { saveKit } from "../actions/save-kit";
import type { Kit } from "../data/kits";
import type { Offer } from "../data/offers";
import { KIT_CHOICES } from "../domain/kits";

/** The offers a kit can print. The one already on it is always there, running or not, so saving other words never takes it off. */
function offerChoices(offers: Offer[], kit?: Kit) {
  const live = offers.map((o) => ({ code: o.id, name: `${o.title} (${o.code})` })), on = kit?.offer_id;
  if (!on || live.some((o) => o.code === on)) return live;
  return [...live, { code: on, name: `${kit.page_offers ? `${kit.page_offers.title} (${kit.page_offers.code})` : "The offer on this kit"}, not running now` }];
}

export function KitForm({ page, kit, offers }: { page: string; kit?: Kit; offers: Offer[] }) {
  const choices = offerChoices(offers, kit);
  return (
    <DeskForm action={saveKit} submit={kit ? "Save changes" : "Make this kit"} hidden={{ page, kit: kit?.id }} keep={Boolean(kit)}>
      <PickField name="tier" label="Which kit" choices={KIT_CHOICES} required value={kit?.tier} />
      <TextField name="headline" label="Big words" max={60} required value={kit?.headline} placeholder="Trims every Tuesday" />
      <TextField name="line" label="Small words" max={160} value={kit?.line} placeholder="Scan to see our page" />
      {choices.length > 0 && <PickField name="offer" label="Offer to print on it" none="No offer" choices={choices} value={kit?.offer_id} />}
    </DeskForm>
  );
}

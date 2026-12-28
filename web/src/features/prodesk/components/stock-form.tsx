import { DeskForm } from "@core/desk/desk-form";
import { LongField, TextField, TickField } from "@core/desk/fields";
import { saveStock } from "../actions/save-stock";
import { LABEL_MAX, LOT_MAX, NAME_MAX, UNIT_MAX } from "../domain/lengths";
import { dollarsOf } from "../domain/money";
import type { Stock } from "../domain/types";

export const StockForm = ({ page, item: s, drugLog }: { page: string; item?: Stock; drugLog: boolean }) => (
  <DeskForm action={saveStock} submit={s ? "Save changes" : "Add it"} hidden={{ page, stock: s?.id }} keep={Boolean(s)}>
    <TextField name="name" label="What it is" max={NAME_MAX} required value={s?.name} />
    <TextField name="unit" label="Counted in" hint="Like ml, tube or pair. It can't change once the log has started." max={UNIT_MAX} value={s?.unit} placeholder="each" />
    <TextField name="lot" label="Lot number" max={LOT_MAX} value={s?.lot} />
    <TextField name="expires_on" label="Expires" type="date" value={s?.expires_on} />
    <TextField name="low_at" label="Warn me when it gets down to" money value={s?.low_at} />
    <TextField name="price" label="Price in dollars" money value={dollarsOf(s?.price_cents)} />
    <LongField name="label_text" label="Words for a label" hint="Directions to print and stick on." max={LABEL_MAX} value={s?.label_text} />
    {s?.controlled ? <><input type="hidden" name="controlled" value="1" /><p className="text-muted">This is a controlled item. That can&rsquo;t be undone.</p></>
      : drugLog && <TickField name="controlled" label="This is a controlled drug" hint="Every use needs a horse, and waste or a recount needs a witness. You can't untick it later." />}
    {s && <TickField name="archived" label="Put it away" hint="It leaves your list. Its log is kept." on={s.archived} />}
  </DeskForm>
);

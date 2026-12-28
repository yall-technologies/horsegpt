import { Fold } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField } from "@core/desk/fields";
import { buttonClass } from "@core/ui/button";
import { mergePeople } from "../actions/merge-people";
import { mergeChoices, OTHERS_SHOWN, type Other } from "../data/merge-choices";
import type { Kept } from "../data/person";
import { NAME_MAX } from "../domain/limits";
import { nameShown } from "../domain/person";
import { phoneShown } from "../domain/phone";

const choice = (o: Other) => ({ code: o.id, name: [nameShown(o.name), o.phone ? phoneShown(o.phone) : o.email].filter(Boolean).join(", ") });

export async function MergePart({ kept, find }: { kept: Kept; find: string }) {
  const others = await mergeChoices(kept.page_id, kept.id, find);
  if (!find && others.state === "ok" && !others.rows.length) return null;
  return (
    <Fold title="Same person twice?" open={Boolean(find)}>
      <div className="grid gap-4">
        <p>Both become one, kept under this name. Their notes move here and empty boxes are filled from the other. A second name, phone or email goes in a note. This can&rsquo;t be undone.</p>
        {kept.member_id && <p className="text-muted">They have a HorseGPT account, so the other phone and email go in a note.</p>}
        {(find || others.rows.length === OTHERS_SHOWN) && (
          <form action={`/crm/person/${kept.id}`} className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1 basis-48"><TextField name="find" label="Find the other one by name" max={NAME_MAX} value={find} required /></div>
            <button type="submit" className={buttonClass("secondary", "sm")}>Find</button>
          </form>
        )}
        {others.state === "error" && <p role="alert" className="error-box">The other people didn&rsquo;t load. Reload the page to try again.</p>}
        {others.rows.length > 0
          ? <DeskForm action={mergePeople} submit="Make them one" variant="danger" small hidden={{ person: kept.id }}><PickField name="other" label="The other one" none="Pick a person" choices={others.rows.map(choice)} required /></DeskForm>
          : find && <p>Nobody else has that name.</p>}
      </div>
    </Fold>
  );
}

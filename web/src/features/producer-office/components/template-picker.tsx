import { Field, Select } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { templateUseAction } from "../actions/template-use";
import { activeTemplates, type Template } from "../data/template-read";
import { cardClass } from "./section";

function Options({ rows }: { rows: Template[] }) {
  return <>{rows.map((t) => <option key={t.id} value={t.id}>{t.about ? `${t.name}: ${t.about}` : t.name}</option>)}</>;
}

/** The optional class list on the new event form. */
export async function TemplateSelect() {
  const rows = await activeTemplates();
  if (!rows.length) return null;
  return (
    <Field label="Start with these classes (optional)" htmlFor="ev-template" hint="You can change or remove any class later. Fees start at zero.">
      <Select id="ev-template" name="template" defaultValue="" aria-describedby="ev-template-hint">
        <option value="">No classes yet</option>
        <Options rows={rows} />
      </Select>
    </Field>
  );
}

/** For an event that has no classes yet. */
export async function TemplatePicker({ eventId }: { eventId: string }) {
  const rows = await activeTemplates();
  if (!rows.length) return null;
  return (
    <div className={cardClass}>
      <h3>Start with a class list</h3>
      <p className="text-[15.5px]">Fees start at zero. Fill them in after.</p>
      <OfficeForm action={templateUseAction} hidden={{ event: eventId }} submit="Add these classes" reset={false} label="Start with a class list">
        <Field label="Class list" htmlFor="tp-template">
          <Select id="tp-template" name="template" required defaultValue="">
            <option value="" disabled>Pick a list</option>
            <Options rows={rows} />
          </Select>
        </Field>
      </OfficeForm>
    </div>
  );
}

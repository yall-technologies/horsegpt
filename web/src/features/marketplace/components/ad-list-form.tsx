import { Button } from "@core/ui";
import { Field, Select, TextArea } from "@/components/care/fields";
import { KIND_PICK } from "@/lib/market/core";
import { saveAdList } from "../actions/ad-list-save";
import { TEXT } from "../domain/form";
import { AdActForm } from "./ad-act-form";

/** Several ads at once: paste one on each line, saved as drafts. */
export function AdListForm() {
  return (
    <details className="rounded-[14px] border border-line bg-card px-4 py-2">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Add several ads from a list</summary>
      <AdActForm action={saveAdList} clear>
        <Field label="What they all are" htmlFor="list-section">
          <Select id="list-section" name="section" defaultValue="tack">{KIND_PICK.map((k) => <option key={k.section} value={k.section}>{k.label}</option>)}</Select>
        </Field>
        <Field label="Your list, one ad on each line" htmlFor="list-rows" hint="Title, price, place. For example: Barrel saddle, 850, Austin TX">
          <TextArea id="list-rows" name="rows" rows={6} maxLength={TEXT.page} required aria-describedby="list-rows-hint" />
        </Field>
        <p className="text-[15px] text-muted">They are saved as drafts. Add photos and publish each one from My ads.</p>
        <Button type="submit" variant="primary" className="justify-self-start">Save as drafts</Button>
      </AdActForm>
    </details>
  );
}

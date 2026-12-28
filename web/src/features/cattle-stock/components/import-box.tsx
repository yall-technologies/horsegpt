"use client";
import { useMemo, useState } from "react";
import { Card } from "@core/ui/card";
import { Field, Select } from "@/components/care/fields";
import { importStockAction } from "../actions/import-stock";
import { checkRows, PHOTO_MAX_BYTES, type SheetRecord } from "../domain/sheet";
import { headWords } from "../domain/form";
import { ImportTable, type ImportLine } from "./import-table";
import { SheetSource } from "./sheet-source";
import { StockForm } from "./stock-form";

export type ImportBarn = { id: string; name: string; mine: boolean };
export type ImportHerd = { id: string; name: string; barn: string | null; mine: boolean };

// Read a list, check it, then add the animals.
export function ImportBox({ barns, herds, max, photo }: { barns: ImportBarn[]; herds: ImportHerd[]; max: number; photo: boolean }) {
  const [lines, setLines] = useState<ImportLine[]>([]), [headings, setHeadings] = useState(true), [barn, setBarn] = useState("");
  const checked = useMemo(() => checkRows(lines.map((l) => l.record)), [lines]);
  const good = checked.filter((c) => !c.skip).map((c) => c.row);
  const body = JSON.stringify(good), tooBig = body.length > PHOTO_MAX_BYTES;
  const skipped = checked.length - good.length;
  const picked = barns.find((b) => b.id === barn);
  const herdChoices = herds.filter((h) => (!picked || picked.mine ? h.mine || (barn !== "" && h.barn === barn) : !h.mine && h.barn === barn));
  const read = (records: SheetRecord[], head: boolean) => { setLines(records.map((record, key) => ({ key, record }))); setHeadings(head); };
  return (
    <div className="grid grid-cols-1 gap-5">
      <Card><SheetSource photo={photo} primary={!lines.length} onRead={read} /></Card>
      {lines.length > 0 && (
        <section className="grid min-w-0 grid-cols-1 gap-3">
          <h2 className="text-[19px]">Check what was read</h2>
          {!headings && <p className="text-muted">No headings were found, so only the first column was read, as the tag.</p>}
          <ImportTable lines={lines} checked={checked} onEdit={(key, record) => setLines((all) => all.map((l) => (l.key === key ? { key, record } : l)))} onRemove={(key) => setLines((all) => all.filter((l) => l.key !== key))} />
          {skipped > 0 && <p className="font-semibold">{`${skipped} ${skipped === 1 ? "line" : "lines"} will be skipped.`}</p>}
          <p className="text-muted">A tag already on your list is left as it is, and not added again.</p>
          {good.length > max && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2 font-semibold">{`That's more than ${max} animals at once. Remove some, or split the file.`}</p>}
          {tooBig && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2 font-semibold">That list is too long to send at once. Split the file in two.</p>}
          {good.length > 0 && good.length <= max && !tooBig && (
            <Card>
              <StockForm action={importStockAction} submit={`Add ${headWords(good.length)}`} icon="plus" hidden={{ rows: body }} onDone={() => setBarn("")}>
                <div className="grid gap-3 md:grid-cols-2">
                  {barns.length > 0 && (
                    <Field label="Barn" htmlFor="import-barn">
                      <Select id="import-barn" name="barn" value={barn} onChange={(e) => setBarn(e.target.value)}><option value="">No barn</option>{barns.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
                    </Field>
                  )}
                  {herdChoices.length > 0 && (
                    <Field label="Herd (optional)" htmlFor="import-herd">
                      <Select id="import-herd" name="herd" defaultValue=""><option value="">No herd</option>{herdChoices.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select>
                    </Field>
                  )}
                </div>
              </StockForm>
            </Card>
          )}
        </section>
      )}
    </div>
  );
}

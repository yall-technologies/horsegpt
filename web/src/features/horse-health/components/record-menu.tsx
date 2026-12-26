"use client";
import { useState } from "react";
import { Sheet } from "@/components/care/sheet";
import type { CareKind } from "@/lib/care-kinds";
import type { CareRecord } from "@/lib/data/care";
import { cx } from "@core/ui/cx";
import type { BodySpot } from "../domain/lists";
import { PhotoAdder } from "./photo-adder";
import { FixRecordForm } from "./fix-record-form";
import { RecordHistory } from "./record-history";
import { TakeOffForm } from "./take-off-form";

type Props = { record: CareRecord; kind: CareKind | null; spots: BodySpot[]; canHide: boolean; canEdit: boolean; addsPhotos: boolean; name: string };
type Part = "fix" | "photos" | "history" | "off";
const PARTS: { key: Part; label: string; edits: boolean }[] = [
  { key: "fix", label: "Fix", edits: true }, { key: "photos", label: "Photos", edits: true },
  { key: "history", label: "History", edits: false }, { key: "off", label: "Take off", edits: true },
];

/** Everything that can be done with one record, behind one button: fix it, add photos, see what it said before, take it off. */
export function RecordMenu(props: Props) {
  const label = props.canEdit ? "Change" : "History";
  return (
    <Sheet label={<>{label}<span className="sr-only">: {props.name}</span></>} title={props.name} icon={props.canEdit ? "pencil" : "clock"} variant="ghost" buttonClassName="min-h-12 px-3 text-[15px]">
      <Parts {...props} />
    </Sheet>
  );
}

function Parts({ record, kind, spots, canHide, canEdit, addsPhotos, name }: Props) {
  const parts = PARTS.filter((p) => (canEdit || !p.edits) && (p.key !== "photos" || (record.animalId && addsPhotos)));
  const [part, setPart] = useState<Part>(canEdit ? "fix" : "history");
  return (
    <div className="grid gap-5">
      {parts.length > 1 && (
        <div role="group" aria-label="What to do" className="flex flex-wrap gap-2">
          {parts.map((p) => (
            <button key={p.key} type="button" aria-pressed={part === p.key} onClick={() => setPart(p.key)}
              className={cx("min-h-12 rounded-[12px] border-[1.5px] px-4 text-[16px] font-semibold", part === p.key ? "border-ink bg-ink text-white" : "border-line bg-card text-ink hover:bg-soft")}>{p.label}</button>
          ))}
        </div>
      )}
      {part === "fix" && <FixRecordForm record={record} kind={kind} spots={spots} canHide={canHide} />}
      {part === "photos" && record.animalId && <PhotoAdder recordId={record.id} animalId={record.animalId} title={name} />}
      {part === "history" && <RecordHistory recordId={record.id} />}
      {part === "off" && <TakeOffForm record={record} />}
    </div>
  );
}

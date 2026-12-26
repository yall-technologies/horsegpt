import { Photo } from "@core/ui";
import { osmLink } from "@/lib/events-core";
import type { Pin } from "../data/places";
import { labelOf } from "../domain/lists";
import { dots } from "../domain/say";
import type { Options } from "../domain/spec";
import { CodePeek } from "./code-peek";
import { FormButton } from "./form-button";
import { Row } from "./panel";

/** One marked spot: what it is, how to find it, its photo and its code. */
export function PinRow({ pin: p, barn, options, photos, edit, codes }: { pin: Pin; barn: string; options: Options; photos: Record<string, string>; edit: boolean; codes: boolean }) {
  const area = options.places?.find((o) => o.value === p.place_id)?.label;
  const site = options.sites?.find((o) => o.value === p.site_id)?.label;
  return (
    <Row label={p.name} title={p.name} more={<>{dots(labelOf(options.pinKinds, p.kind_key), area, site, p.note)}{p.lat !== null && p.lng !== null && <> · <a href={osmLink(Number(p.lat), Number(p.lng))} target="_blank" rel="noreferrer">Open the map</a></>}</>}
      side={edit && <FormButton form="pin" barn={barn} options={options} values={p} label="Change" variant="ghost" aria={`Change ${p.name}`} />}>
      {p.photo_paths.some((x) => photos[x]) && <div className="flex gap-2 overflow-x-auto">{p.photo_paths.map((x) => <Photo key={x} src={photos[x]} alt={`Photo of ${p.name}`} className="h-28 w-28 rounded-[12px] border border-line object-cover" />)}</div>}
      {codes && (p.has_code || edit) && (
        <div className="flex flex-wrap items-center gap-2">
          {p.has_code && <CodePeek pin={p.id} name={p.name} />}
          {edit && <FormButton form="code" barn={barn} carry={{ pin: p.id }} label={p.has_code ? "Change the code" : "Add a code"} variant="ghost" icon="lock" aria={`${p.has_code ? "Change" : "Add"} the code for ${p.name}`} />}
        </div>
      )}
    </Row>
  );
}

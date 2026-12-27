import { Field as Box, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { shortDate } from "@/lib/care-dates";
import { facts } from "@core/forms/show";
import { DrawLand } from "@core/map/draw-land";
import { cornersOf } from "@core/map/shape";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { removeAcreRow } from "../actions/remove";
import { savePhoto } from "../actions/save-photo";
import { FIELD, PHOTO_KIND, wordOf } from "../config/limits";
import type { OneParcel } from "../services/load-parcel";

const PAPER = /\.pdf$/i;
function PhotoForm({ d }: { d: OneParcel }) {
  return (
    <ActionForm action={savePhoto} submit="Save photo" hidden={{ parcel_id: d.p.id }} className="gap-4">
      <Box label="Photo or paper" htmlFor="photo-file" hint="JPG, PNG, WEBP, HEIC or PDF, up to 15 MB."><input id="photo-file" name="file" type="file" required accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" className="min-h-12 w-full min-w-0 max-w-full" /></Box>
      <Box label="Kind" htmlFor="photo-kind"><Select id="photo-kind" name="kind">{Object.entries(PHOTO_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
      <Box label="What it shows" htmlFor="photo-caption"><TextInput id="photo-caption" name="caption" maxLength={FIELD.caption} /></Box>
      <Box label="Day it was taken" htmlFor="photo-on"><TextInput id="photo-on" type="date" name="taken_on" /></Box>
      <MoreBox title="Lay it on the map" keep>
        <div className="grid gap-2"><p>For a photo taken straight down. Tap where its four corners go, in this order: top left, top right, bottom right, bottom left.</p>
          <DrawLand name="corners" near={cornersOf(d.p.map_json)} label="Map to lay the photo on" /></div>
      </MoreBox>
    </ActionForm>
  );
}
/** Photos and papers kept with this land. */
export function PhotosPart({ d }: { d: OneParcel }) {
  return (
    <section className="grid gap-3" aria-labelledby="photos-title">
      <h2 id="photos-title">Photos and papers</h2>
      {d.mayEdit && <MoreBox title="Add a photo or paper"><PhotoForm d={d} /></MoreBox>}
      {d.photos.length === 0 ? <p className="text-muted">None yet. Drone photos, a survey and the deed fit here.</p> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {d.photos.map((x) => {
            const name = x.caption ?? wordOf(PHOTO_KIND, x.kind) ?? "Photo";
            return (
              <li key={x.id} className="grid content-start gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- a private link that opens for ten minutes */}
                {x.url && !PAPER.test(x.file_path) && <img src={x.url} alt={name} loading="lazy" className="h-48 w-full rounded-[10px] object-cover" />}
                <p className="font-semibold long-text">{name}</p>
                <p className="text-[15px] text-muted">{facts(wordOf(PHOTO_KIND, x.kind) !== name && wordOf(PHOTO_KIND, x.kind), x.taken_on && shortDate(x.taken_on, d.today), x.corners !== null && "On the map")}</p>
                {x.url ? <a href={x.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center font-semibold underline">Open it</a> : <p className="text-[15px]">It can&apos;t be opened right now.</p>}
                {d.mayEdit && <SureForm action={removeAcreRow} hidden={{ id: x.id, what: "photo" }} label="Remove" sure="Tap again to remove" />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

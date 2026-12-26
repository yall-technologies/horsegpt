import { DeskForm } from "@core/desk/desk-form";
import { TextField } from "@core/desk/fields";
import { Fold, Part, Rows } from "@core/desk/bits";
import { setPickup } from "../actions/set-pickup";
import type { Pickup } from "../data/care";

export function PickupsPart({ rider, pickups, family }: { rider: string; pickups: Pickup[]; family: boolean }) {
  return (
    <Part id="pickups" title="Who may pick them up">
      {pickups.length === 0 ? <p className="text-muted">{family ? "Nobody listed yet. Add each person who may take them home." : "Nobody listed."}</p> : (
        <Rows label="Pick-up people">
          {pickups.map((p) => (
            <li key={p.id} className="grid gap-1 p-4">
              <h3 className="text-[17px] long-text">{p.name}</h3>
              {p.relation && <p className="long-text">{p.relation}</p>}
              {p.phone && <a href={`tel:${p.phone}`} className="inline-flex min-h-12 items-center justify-self-start underline">{p.phone}</a>}
              {family && <DeskForm action={setPickup} submit="Take off the list" variant="secondary" small hidden={{ rider, drop: p.id }} />}
            </li>
          ))}
        </Rows>
      )}
      {family && (
        <Fold title="Add a person">
          <DeskForm action={setPickup} submit="Add person" hidden={{ rider }}>
            <TextField name="name" label="Name" max={120} required />
            <TextField name="relation" label="Who they are to the rider" max={60} placeholder="Aunt" />
            <TextField name="phone" label="Phone" type="tel" />
          </DeskForm>
        </Fold>
      )}
    </Part>
  );
}

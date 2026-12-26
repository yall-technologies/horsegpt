import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField } from "@core/desk/fields";
import { Fold, Part, Rows } from "@core/desk/bits";
import { ask } from "@core/desk/call";
import { setOfficer } from "../actions/set-officer";
import type { Rider } from "../data/roster";

type Officer = { id: string; title: string; name: string };

export async function OfficerPart({ group, riders }: { group: string; riders: Rider[] }) {
  const { rows } = await ask<Officer>("club_officer_list", { p_group: group });
  const who = [...riders.filter((r) => r.status === "in").map((r) => ({ code: r.id, name: r.name })), { code: "me", name: "Me" }];
  return (
    <Part id="officers" title="Officers">
      {rows.length === 0 ? <p className="text-muted">No officers yet. Add one below.</p> : (
        <Rows label="Officers">
          {rows.map((o) => (
            <li key={o.id} className="grid gap-2 p-4">
              <h3 className="text-[17px] long-text">{o.title}: {o.name}</h3>
              <DeskForm action={setOfficer} submit="Remove from office" variant="secondary" small hidden={{ group, drop: o.id }} />
            </li>
          ))}
        </Rows>
      )}
      <Fold title="Add an officer">
        <DeskForm action={setOfficer} submit="Add officer" hidden={{ group }}>
          <TextField name="title" label="Office" max={60} required placeholder="President" />
          <PickField name="who" label="Who holds it" choices={who} none="Pick one" required />
        </DeskForm>
      </Fold>
    </Part>
  );
}

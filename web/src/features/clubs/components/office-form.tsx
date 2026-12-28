import { choicesOf } from "@core/desk/choices";
import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField } from "@core/desk/fields";
import { liveText } from "@core/policy/live";
import { saveOffice } from "../actions/save-office";
import type { Office } from "../data/club";

export async function OfficeForm({ group, office }: { group: string; office?: Office }) {
  const kinds = choicesOf(await liveText("club_kinds"));
  return (
    <DeskForm action={saveOffice} submit={office ? "Save changes" : "Open the office"} hidden={{ group }} keep={Boolean(office)} go={!office}>
      <PickField name="kind" label="What kind of club" choices={kinds} value={office?.kind} required />
      <TextField name="org" label="Organization" hint="The chapter or program it belongs to." max={160} value={office?.org} placeholder="Sample County Extension" />
      <TextField name="county" label="County" max={80} value={office?.county} />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField name="from" label="Season starts" type="date" value={office?.season_from} required />
        <TextField name="to" label="Season ends" type="date" value={office?.season_to} required />
      </div>
    </DeskForm>
  );
}

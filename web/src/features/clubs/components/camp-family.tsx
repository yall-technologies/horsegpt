import { DeskForm } from "@core/desk/desk-form";
import { LongField, TextField, TickField } from "@core/desk/fields";
import { Fold, Part } from "@core/desk/bits";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { joinCamp } from "../actions/join-camp";
import type { Camp, CampRider } from "../data/camps";
import type { Rider } from "../data/roster";

const NOTE_MAX = 500;
type Props = { camp: Camp; group: string; riders: Rider[]; list: CampRider[]; closed: boolean };

function Mine({ camp, group, r, place, closed }: { camp: string; group: string; r: Rider; place?: CampRider; closed: boolean }) {
  const form = `/clubs/${group}/health/${r.id}`;
  return (
    <Card className="grid gap-3">
      <h3 className="text-[19px] long-text">{r.name}</h3>
      {place ? <p>{place.status === "in" ? `Has a place${place.paid_on ? ", paid" : ""}.` : `In the waiting line, number ${place.place_in_line}.`}</p> : <p>Not signed up.</p>}
      {!r.has_health && <ButtonLink href={form} variant={r.child ? "primary" : "secondary"} className="justify-self-start">{r.child ? "Fill in the health form first" : "Health form (needed if under 18)"}</ButtonLink>}
      {!place && !closed && !(r.child && !r.has_health) && (
        <DeskForm action={joinCamp} submit="Ask for a place" hidden={{ camp, rider: r.id }}>
          <TextField name="horse" label="Horse they're bringing" max={120} />
          <LongField name="note" label="Note for the leaders" max={NOTE_MAX} />
        </DeskForm>
      )}
      {place && <Fold title="Give up the place"><DeskForm action={joinCamp} submit="Give it up" variant="danger" small hidden={{ camp, rider: r.id, step: "leave" }}><TickField name="sure" label="Yes, take them off this camp" /></DeskForm></Fold>}
    </Card>
  );
}

export function CampFamily({ camp, group, riders, list, closed }: Props) {
  if (riders.length === 0) return null;
  return (
    <Part id="mine" title="Your riders">
      {closed && <p className="notice">This camp isn&rsquo;t taking riders right now.</p>}
      {riders.map((r) => <Mine key={r.id} camp={camp.id} group={group} r={r} place={list.find((l) => l.rider_id === r.id)} closed={closed} />)}
    </Part>
  );
}

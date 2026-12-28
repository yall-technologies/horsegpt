import { DeskForm } from "@core/desk/desk-form";
import { TickField } from "@core/desk/fields";
import { Fold, Part } from "@core/desk/bits";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { dayTitle } from "@/lib/care-dates";
import { joinCamp } from "../actions/join-camp";
import { markCampDay } from "../actions/mark-camp-day";
import { markCampPaid } from "../actions/mark-camp-paid";
import type { Camp, CampRider } from "../data/camps";
import { campDays } from "../domain/days";

function Line({ camp, r }: { camp: Camp; r: CampRider }) {
  const hidden = { camp: camp.id, rider: r.rider_id };
  return (
    <Card className="grid gap-2">
      <h3 className="text-[17px] long-text">{r.name}{r.status === "waiting" ? ` (waiting, number ${r.place_in_line})` : ""}</h3>
      {(r.horse || r.note) && <p className="long-text">{[r.horse && `Horse: ${r.horse}`, r.note].filter(Boolean).join(". ")}</p>}
      {r.status === "in" && (
        <>
          <p>{r.paid_on ? "Paid" : "Not paid"}. Came {r.came_on.length === 1 ? "1 day" : `${r.came_on.length} days`}.</p>
          <DeskForm action={markCampPaid} submit={r.paid_on ? "Mark not paid" : "Mark paid"} variant="secondary" small hidden={{ ...hidden, paid: r.paid_on ? "no" : "yes" }} />
          <Fold title="Who came each day">
            <ul className="grid gap-2">
              {campDays(camp.from_on, camp.to_on).map((day) => {
                const here = r.came_on.includes(day);
                return <li key={day} className="flex flex-wrap items-center justify-between gap-2"><span>{dayTitle(day)}: {here ? "here" : "not marked"}</span><DeskForm action={markCampDay} submit={here ? "Undo" : "Mark here"} variant="secondary" small hidden={{ ...hidden, day, here: here ? "no" : "yes" }} /></li>;
              })}
            </ul>
          </Fold>
        </>
      )}
      <Fold title="Take off the camp"><DeskForm action={joinCamp} submit="Take them off" variant="danger" small hidden={{ ...hidden, step: "leave" }}><TickField name="sure" label="Yes, take them off this camp" /></DeskForm></Fold>
    </Card>
  );
}

export function CampRoll({ camp, list }: { camp: Camp; list: CampRider[] }) {
  return (
    <Part id="roll" title="Riders at this camp">
      <ButtonLink href={`/print/club/camp/${camp.id}`} icon="doc" className="justify-self-start">Print the camp sheet</ButtonLink>
      {list.length === 0 ? <p className="text-muted">Nobody yet. Families ask for a place from this screen.</p>
        : <ul className="grid gap-3">{list.map((r) => <li key={r.rider_id}><Line camp={camp} r={r} /></li>)}</ul>}
    </Part>
  );
}

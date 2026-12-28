import { DeskForm } from "@core/desk/desk-form";
import { Part } from "@core/desk/bits";
import { Card } from "@core/ui/card";
import { setGoing } from "../actions/set-going";
import type { Mark } from "../data/meetings";
import type { Rider } from "../data/roster";
import { GOING } from "../domain/kinds";

export function GoingPart({ meeting, riders, marks }: { meeting: string; riders: Rider[]; marks: Mark[] }) {
  if (riders.length === 0) return null;
  return (
    <Part id="going" title="Are your riders going?">
      {riders.map((r) => {
        const said = marks.find((m) => m.rider_id === r.id)?.going;
        return (
          <Card key={r.id} className="grid gap-2">
            <h3 className="text-[17px] long-text">{r.name}</h3>
            <p>{GOING.find((g) => g.code === said)?.name ?? "No answer yet"}</p>
            <div className="flex flex-wrap items-start gap-2">
              {GOING.map((g) => <DeskForm key={g.code} action={setGoing} submit={g.name} variant={said === g.code ? "primary" : "secondary"} small hidden={{ meeting, rider: r.id, going: g.code }} />)}
            </div>
          </Card>
        );
      })}
    </Part>
  );
}

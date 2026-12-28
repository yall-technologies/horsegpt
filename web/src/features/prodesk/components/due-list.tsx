import { Part } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { Listing } from "@core/desk/listing";
import { Card } from "@core/ui/card";
import { dayTitle } from "@/lib/care-dates";
import { saveStop } from "../actions/save-stop";
import { lastNext } from "../domain/horses";
import type { Horse } from "../domain/types";

type Props = { page: string; day: string; today: string; state: "ok" | "missing" | "error"; horses: Horse[] };

export const DueList = ({ page, day, today, state, horses }: Props) => (
  <Part id="due" title="Horses due">
    <Listing state={state} count={horses.length} what="Horses due" icon="clock" empty="No horses due soon" hint="A horse shows here when its next day is close and it isn't on this day yet. Finish a visit or set the next day on the horse.">
      <ul className="grid gap-3">
        {horses.map((h) => (
          <li key={h.id}>
            <Card className="grid gap-2">
              <h3 className="text-[18px] long-text">{h.name}</h3>
              <p className="long-text">{[h.person, h.place].filter(Boolean).join(". ")}</p>
              <p className="text-muted">{lastNext(h, today)}</p>
              <DeskForm action={saveStop} submit={`Add ${h.name} to ${dayTitle(day)}`} variant="secondary" small hidden={{ page, day, stop: crypto.randomUUID(), horse_ids: h.id, person_id: h.person_id ?? undefined, place: h.place ?? undefined }} />
            </Card>
          </li>
        ))}
      </ul>
    </Listing>
  </Part>
);

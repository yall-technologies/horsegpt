import { DoorRow, Part, Rows } from "@core/desk/bits";
import { longDate } from "@/lib/care-dates";
import { moneyText } from "../domain/money";
import type { Horse, Visit } from "../domain/types";

type Props = { page: string; state: "ok" | "missing" | "error"; visits: Visit[]; horses: Horse[] };

export function OpenVisits({ page, state, visits, horses }: Props) {
  if (state === "error") return <p role="alert" className="error-box">Your open visits didn&rsquo;t load. Reload the page to try again.</p>;
  return (
    <Part id="open" title="Visits to finish or get paid">
      {visits.length === 0 ? <p className="text-muted">Nothing waiting. Visits you save show here until they are finished and paid.</p> : (
        <Rows label="Visits to finish or get paid">
          {visits.map((v) => <DoorRow key={v.id} href={`/pro/visit?page=${page}&visit=${v.id}`} icon={v.status === "draft" ? "pencil" : "wallet"} title={horses.find((h) => h.id === v.pro_horse_id)?.name ?? "Visit"} words={`${longDate(v.visited_on)}. ${v.status === "draft" ? "Not finished" : `Not paid, ${moneyText(v.charge_cents ?? 0)}`}`} />)}
        </Rows>
      )}
    </Part>
  );
}

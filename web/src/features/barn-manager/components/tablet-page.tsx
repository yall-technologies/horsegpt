import { ButtonLink } from "@core/ui";
import { timeIn } from "@/lib/care-dates";
import { barnView, type Asked } from "../data/barn";
import { peopleNames } from "../data/people";
import { barnRows } from "../data/rows";
import { BarnFrame } from "./barn-frame";
import { Part, Quiet, Row, Rows } from "./panel";
import { PinPad } from "./pin-pad";

type Open = { id: string; user_id: string; clock_in: string };

async function Tablet({ barn, name, tz }: { barn: string; name: string; tz: string }) {
  const [open, names] = await Promise.all([barnRows<Open>("time_entries", "id,user_id,clock_in", barn, { eq: { clock_out: null }, order: "clock_in" }), peopleNames(barn, null)]);
  return (
    <div className="fixed inset-0 z-50 overflow-auto bg-bg p-4 md:p-8" data-testid="barn-tablet">
      <div className="mx-auto grid max-w-4xl gap-6">
        <div className="flex flex-wrap items-center gap-3"><h1 className="long-text min-w-0 flex-1 text-[30px]">{name}: clock in or out</h1><ButtonLink href="/barn/tablet" size="sm" variant="ghost">Leave this screen</ButtonLink></div>
        <div className="grid items-start gap-8 md:grid-cols-2">
          <PinPad barn={barn} />
          <Part title="Here now">{open.rows.length ? <Rows label="Here now">{open.rows.map((o) => <Row key={o.id} title={names.get(o.user_id) ?? "A teammate"} more={`since ${timeIn(o.clock_in, tz)}`} />)}</Rows> : <Quiet>Nobody is clocked in.</Quiet>}</Part>
        </div>
      </div>
    </div>
  );
}

export async function TabletPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return (
    <BarnFrame view={view} screen="tablet">
      {view.barn && (view.sp.open === "1" ? <Tablet barn={view.barn.barn_id} name={view.barn.name} tz={view.tz} /> : (
        <div className="grid max-w-2xl gap-4 rounded-[16px] border border-line bg-card p-5">
          <ol className="grid list-decimal gap-2 pl-6">
            <li>Each worker makes their own PIN on their phone, under Barn settings.</li>
            <li>Open this screen on the tablet by the barn door.</li>
            <li>The tablet stays signed in as you, so lock it to this one screen first. On an iPad that is Guided Access. On Android it is app pinning.</li>
          </ol>
          <div><ButtonLink href="/barn/tablet?open=1" variant="primary" icon="clock">Open the clock-in screen</ButtonLink></div>
        </div>
      ))}
    </BarnFrame>
  );
}

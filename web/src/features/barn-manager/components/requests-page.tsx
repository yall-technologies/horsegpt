import { Badge, EmptyState, ErrorState } from "@core/ui";
import { longDate } from "@/lib/care-dates";
import { barnView, type Asked, type BarnView } from "../data/barn";
import { optionsFor } from "../data/options";
import { barnPrices } from "../data/prices";
import { barnRows } from "../data/rows";
import { labelOf } from "../domain/lists";
import { dollars, dots, whenWords } from "../domain/say";
import type { Options } from "../domain/spec";
import { BarnFrame } from "./barn-frame";
import { FormButton } from "./form-button";
import { Part, Row, Rows } from "./panel";
import { TapButton } from "./tap-button";

type Request = { id: string; animal_id: string | null; client_user_id: string; kind_key: string; details: string | null; wanted_on: string | null; state: "asked" | "yes" | "no" | "done" | "dropped"; answer: string | null; created_at: string };
const COLUMNS = "id,animal_id,client_user_id,kind_key,details,wanted_on,state,answer,created_at";
const STATE = { asked: { word: "Waiting", tone: "warn" }, yes: { word: "Yes", tone: "teal" }, no: { word: "No", tone: "neutral" }, done: { word: "Done", tone: "ok" }, dropped: { word: "Taken back", tone: "neutral" } } as const;

function RequestRow({ r, cents, view, options }: { r: Request; cents?: number | null; view: BarnView; options: Options }) {
  const kind = labelOf(options.requestKinds, r.kind_key), mine = r.client_user_id === view.me;
  const horse = options.horses?.find((h) => h.value === r.animal_id)?.label;
  const barn = view.barn?.barn_id ?? "";
  return (
    <Row label={dots(kind, horse)} title={dots(kind, horse)} side={<Badge tone={STATE[r.state].tone}>{STATE[r.state].word}</Badge>}
      more={dots(mine ? "You" : options.clients?.find((c) => c.value === r.client_user_id)?.label, r.wanted_on && `for ${longDate(r.wanted_on)}`, whenWords(r.created_at, view.tz, view.today), cents != null && dollars(Number(cents)))}>
      {r.details && <p className="long-text whitespace-pre-line">{r.details}</p>}
      {r.answer && <p className="long-text"><span className="font-semibold">The barn says:</span> {r.answer}</p>}
      {r.state === "asked" && (
        <div className="flex flex-wrap gap-2">
          {view.can.edit && <><FormButton form="requestYes" barn={barn} options={options} carry={{ request: r.id, do: "yes", tz: view.tz }} label="Say yes" variant="primary" icon="check" about={dots(kind, horse)} /><FormButton form="requestNo" barn={barn} carry={{ request: r.id, do: "no" }} label="Say no" about={dots(kind, horse)} /></>}
          {mine && <TapButton act="requestDrop" args={{ request: r.id }} label="Take it back" variant="ghost" />}
        </div>
      )}
    </Row>
  );
}

async function Body({ view, barn }: { view: BarnView; barn: string }) {
  const [list, options, prices] = await Promise.all([barnRows<Request>("boarder_requests", COLUMNS, barn, { newest: true }), optionsFor(barn, ["requestKinds", "horses", "people", "clients"]), barnPrices(barn, "request")]);
  if (list.state === "error") return <ErrorState title="The requests didn't load." body="Reload the page to try again." />;
  const open = list.rows.filter((r) => r.state === "asked"), rest = list.rows.filter((r) => r.state !== "asked");
  return (
    <div className="grid gap-6">
      <div><FormButton form="request" barn={barn} options={options} carry={{ barn }} label="Ask for something" variant={view.can.team ? "secondary" : "primary"} size="md" icon="plus" className="max-md:w-full" /></div>
      {!list.rows.length && <EmptyState icon="envelope" title="No requests yet" body="Boarders ask for a blanket change, an extra ride or a hold for the farrier here. A yes puts it on the chores list, and the price waits for the next bill." />}
      {open.length > 0 && <Part title="Waiting for an answer"><Rows label="Waiting for an answer">{open.map((r) => <RequestRow key={r.id} r={r} cents={prices.get(r.id)?.cents} view={view} options={options} />)}</Rows></Part>}
      {rest.length > 0 && <Part title="Answered"><Rows label="Answered">{rest.map((r) => <RequestRow key={r.id} r={r} cents={prices.get(r.id)?.cents} view={view} options={options} />)}</Rows></Part>}
    </div>
  );
}

export async function RequestsPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="requests">{view.barn && <Body view={view} barn={view.barn.barn_id} />}</BarnFrame>;
}

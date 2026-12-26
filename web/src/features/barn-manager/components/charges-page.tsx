import { ButtonLink, EmptyState, ErrorState } from "@core/ui";
import { longDate } from "@/lib/care-dates";
import { barnView, type Asked } from "../data/barn";
import { optionsFor } from "../data/options";
import { barnRules } from "../data/rules";
import { barnRows } from "../data/rows";
import { dollars, dots } from "../domain/say";
import type { Options } from "../domain/spec";
import { BarnFrame } from "./barn-frame";
import { FormButton } from "./form-button";
import { Part, Row, Rows } from "./panel";

type Charge = { id: string; client_user_id: string; animal_id: string | null; description: string; cents: number; on_date: string; from_kind: string; invoice_id: string | null };
const COLUMNS = "id,client_user_id,animal_id,description,cents,on_date,from_kind,invoice_id";
const FROM: Record<string, string> = { chore: "from a chore", request: "from a request", feed: "from feed" };
const MONTH = "2026-01".length;
const months = (list: readonly Charge[]) => [...new Set(list.map((c) => c.on_date.slice(0, MONTH)))].sort();
const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

function ClientCharges({ client, list, barn, options }: { client: string; list: Charge[]; barn: string; options: Options }) {
  const name = options.clients?.find((c) => c.value === client)?.label ?? "A client who left";
  return (
    <Part title={name} about={`${dollars(list.reduce((n, c) => n + Number(c.cents), 0))} waiting`}
      action={months(list).map((m) => <FormButton key={m} form="billCharges" barn={barn} carry={{ barn, client, month: `${m}-01` }} label={`Bill ${monthName(m)}`} variant="primary" aria={`Bill ${name} for ${monthName(m)}`} />)}>
      <Rows label={`Extras for ${name}`}>{list.map((c) => <Row key={c.id} title={c.description} more={dots(longDate(c.on_date), options.horses?.find((h) => h.value === c.animal_id)?.label, FROM[c.from_kind])}
        side={<><span className="num font-bold">{dollars(Number(c.cents))}</span><FormButton form="charge" barn={barn} options={options} values={c} label="Change" variant="ghost" aria={`Change ${c.description}`} /></>} />)}</Rows>
    </Part>
  );
}

async function Body({ barn, today }: { barn: string; today: string }) {
  const [list, options, rules] = await Promise.all([barnRows<Charge>("barn_charges", COLUMNS, barn, { newest: true, eq: { invoice_id: null } }), optionsFor(barn, ["clients", "horses"]), barnRules(barn)]);
  if (list.state === "error") return <ErrorState title="The charges didn't load." body="Reload the page to try again." />;
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-3">
        {options.clients.length > 0 && <FormButton form="charge" barn={barn} options={options} values={{ on_date: today }} label="Add an extra charge" size="md" icon="plus" className="max-md:w-full" />}
        {rules.billing_day && <p className="text-muted">You bill on day {rules.billing_day} of the month.</p>}
      </div>
      {list.rows.length ? [...new Set(list.rows.map((c) => c.client_user_id))].map((client) => <ClientCharges key={client} client={client} list={list.rows.filter((c) => c.client_user_id === client)} barn={barn} options={options} />)
        : <EmptyState icon="wallet" title="No extras waiting" body="Extras from chores and requests land here. One tap puts them on that client's bill." action={options.clients.length ? undefined : { label: "Add a client", href: "/barn/clients" }} />}
    </div>
  );
}

export async function ChargesPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="charges" action={<ButtonLink href="/barn/billing" size="sm">Billing</ButtonLink>}>{view.barn && <Body barn={view.barn.barn_id} today={view.today} />}</BarnFrame>;
}

import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui";
import { startAreas } from "../actions/start-areas";
import { barnView, type Asked, type BarnView } from "../data/barn";
import { optionsFor } from "../data/options";
import { barnRules, hourLines, type BarnRules } from "../data/rules";
import { barnRows } from "../data/rows";
import { sites } from "../data/places";
import { labelOf } from "../domain/lists";
import { dots, whenWords } from "../domain/say";
import { send } from "../data/call";
import { BarnFrame } from "./barn-frame";
import { FormButton } from "./form-button";
import { Part, Quiet, Row, Rows } from "./panel";
import { PinnedFarms } from "./pinned-farms";
import { DropRowButton, RunButton } from "./tap-button";

type Tv = { id: string; name: string | null; paired_at: string | null; seen_at: string | null };

async function Rules({ barn, rules, edit }: { barn: string; rules: BarnRules; edit: boolean }) {
  const [options, lines, places] = await Promise.all([optionsFor(barn, ["operations"]), hourLines(barn), sites(barn)]);
  const facts: [string, string][] = [
    ["Kind of place", rules.operation_key ? labelOf(options.operations, rules.operation_key) : "Not set"],
    ["Clock-in circle", rules.fence_on ? `On, ${rules.fence_feet ?? "the usual"} feet` : "Off"],
    ["Hours warning", `After ${lines.overtime} hours a week`], ["Break reminder", `After ${lines.rest} hours`],
    ["Billing day", rules.billing_day ? `Day ${rules.billing_day} of the month` : "Not set"], ["Mares apart", rules.mares_apart ? "Warn me" : "No warning"],
  ];
  return (
    <Part title="How this barn runs" action={edit && <FormButton form="rules" barn={barn} options={options} values={rules} label="Change" icon="pencil" />}>
      <dl className="grid gap-x-8 gap-y-3 rounded-[16px] border border-line bg-card p-4 sm:grid-cols-2">{facts.map(([k, v]) => <div key={k}><dt className="text-[15px] text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
      {rules.fence_on && !places.some((s) => s.lat !== null) && <Quiet>The clock-in circle needs a spot on the map. Add your location and mark where it is.</Quiet>}
      {edit && rules.operation_key && <div><RunButton go={startAreas} label="Add the usual areas for this kind of place" icon="plus" /></div>}
    </Part>
  );
}

async function Screens({ view, barn }: { view: BarnView; barn: string }) {
  const list = (await barnRows<Tv>("barn_screens", "id,name,paired_at,seen_at", barn)).rows;
  return (
    <Part title="Barn TVs" about="Open horsegpt.com/tv on the TV's web browser. Type the letters it shows here. Nobody signs in on the TV." action={<FormButton form="screen" barn={barn} carry={{ barn }} label="Connect a TV" icon="plus" />}>
      {list.length ? <Rows label="Barn TVs">{list.map((t) => <Row key={t.id} title={t.name ?? "Barn TV"} more={dots(t.seen_at ? `Last on ${whenWords(t.seen_at, view.tz, view.today)}` : "Not seen yet")} side={<DropRowButton kind="screen" id={t.id} label="Disconnect" ask="Tap again to disconnect" variant="ghost" aria={`Disconnect ${t.name ?? "Barn TV"}`} />} />)}</Rows> : <Quiet>No TV is connected.</Quiet>}
    </Part>
  );
}

async function Body({ view, barn }: { view: BarnView; barn: string }) {
  const [rules, tablet, tv, pin] = await Promise.all([barnRules(barn), readLiveFlag("barn_kiosk"), readLiveFlag("barn_tv_pairing"), send<boolean>("barn_pin_have", (sb) => sb.rpc("barn_pin_have", { p_barn: barn }))]);
  return (
    <div className="grid gap-6">
      {view.can.team && <Rules barn={barn} rules={rules} edit={view.can.manage} />}
      <Part title="House rules">{rules.house_rules ? <p className="long-text whitespace-pre-line rounded-[16px] border border-line bg-card p-4">{rules.house_rules}</p> : <Quiet>No house rules yet.</Quiet>}</Part>
      {tablet && view.can.team && <Part title="Your PIN for the barn tablet" about="For clocking in on the shared tablet at the barn." action={view.can.manage && <ButtonLink href="/barn/tablet" size="sm">Barn tablet</ButtonLink>}><div><FormButton form="staffPin" barn={barn} carry={{ barn }} label={pin.ok && pin.data ? "Change your PIN" : "Make your PIN"} icon="lock" /></div></Part>}
      {tv && view.can.edit && <Screens view={view} barn={barn} />}
      <PinnedFarms barn={barn} />
    </div>
  );
}

export async function SettingsPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="settings">{view.barn && <Body view={view} barn={view.barn.barn_id} />}</BarnFrame>;
}

import { readLiveFlag } from "@core/policy/live-flag";
import { Badge, Icon } from "@core/ui";
import { osmLink } from "@/lib/events-core";
import { barnView, type Asked, type BarnView } from "../data/barn";
import { ask } from "../data/call";
import { optionsFor } from "../data/options";
import { areas, pins, sites, type Area, type Pin, type Site } from "../data/places";
import { labelOf } from "../domain/lists";
import { count, dots } from "../domain/say";
import { AirFold } from "./air-map";
import { BarnFrame } from "./barn-frame";
import { FarmSearch } from "./farm-search";
import { FormButton } from "./form-button";
import { Part, Quiet, Row, Rows } from "./panel";
import { SplitBox } from "./split-box";
import { DropRowButton, TapButton } from "./tap-button";

type Linked = { link_id: string; barn_id: string; name: string; side: "main" | "under"; state: "asked" | "linked" | "refused"; can_answer: boolean; areas: { name: string; kind: string }[] | null };

async function Links({ barn, owner }: { barn: string; owner: boolean }) {
  const linked = (await ask<Linked>("barn_linked", { p_barn: barn })).rows;
  return (
    <Part title="Linked ranches" about="Two ranches with different owners can link, so each team sees the other's areas. Horses, bills and health records stay private.">
      {linked.length > 0 && (
        <Rows label="Linked ranches">
          {linked.map((l) => (
            <Row key={l.link_id} label={l.name} title={l.name} more={l.state === "linked" ? dots(l.areas?.map((a) => a.name).join(", ")) || "No areas yet" : undefined} side={<Badge tone={l.state === "linked" ? "ok" : "warn"}>{l.state === "linked" ? "Linked" : l.state === "asked" ? "Waiting for a yes" : "Said no"}</Badge>}>
              <div className="flex flex-wrap gap-2">
                {l.can_answer && <><TapButton act="linkYes" args={{ link: l.link_id }} label="Say yes" variant="primary" about={l.name} /><TapButton act="linkNo" args={{ link: l.link_id }} label="Say no" about={l.name} /></>}
                {owner && !l.can_answer && <DropRowButton kind="link" id={l.link_id} label="Unlink" ask="Tap again to unlink" variant="ghost" about={l.name} />}
              </div>
            </Row>
          ))}
        </Rows>
      )}
      {owner && <FarmSearch barn={barn} use="link" />}
    </Part>
  );
}

function FromTheAir({ site, areas, pins }: { site: Site; areas: Area[]; pins: Pin[] }) {
  if (site.lat === null || site.lng === null) return null;
  const mine = areas.filter((a) => a.site_id === site.id), inside = new Set(mine.map((a) => a.id));
  const shapes = mine.flatMap((a) => (a.outline ? [{ name: a.name, points: a.outline }] : []));
  const spots = pins.flatMap((p) => (p.lat !== null && p.lng !== null && (p.site_id === site.id || (p.place_id !== null && inside.has(p.place_id))) ? [{ name: p.name, lat: Number(p.lat), lng: Number(p.lng) }] : []));
  return <AirFold center={{ lat: Number(site.lat), lng: Number(site.lng) }} shapes={shapes} spots={spots} />;
}

async function Body({ view, barn }: { view: BarnView; barn: string }) {
  const [list, spots, marks, options, linking, splitting] = await Promise.all([sites(barn), areas(barn), pins(barn), optionsFor(barn, ["siteKinds", "horses", "sites"]), readLiveFlag("barn_sub_ranches"), readLiveFlag("barn_split")]);
  const others = view.barns.filter((b) => b.barn_id !== barn && (b.my_role === "owner" || b.my_role === "manager" || b.acts_for_owner)).map((b) => ({ value: b.barn_id, label: b.name }));
  return (
    <div className="grid gap-6">
      <Part title="Your locations" action={view.can.edit && <FormButton form="site" barn={barn} options={options} label="Add a location" variant="primary" size="md" icon="plus" />}>
        {list.length ? (
          <Rows label="Locations">
            {list.map((s) => (
              <Row key={s.id} label={s.name} title={<span className="flex items-center gap-2"><Icon name="pin" size={18} />{s.name}</span>}
                more={<>{dots(labelOf(options.siteKinds, s.kind_key), s.address ?? s.town, count(spots.filter((a) => a.site_id === s.id).length, "area"), s.notes)}{s.lat !== null && s.lng !== null && <> · <a href={osmLink(Number(s.lat), Number(s.lng))} target="_blank" rel="noreferrer">Open the map</a></>}</>}
                side={view.can.edit && <FormButton form="site" barn={barn} options={options} values={s} label="Change" variant="ghost" about={s.name} />}>
                <FromTheAir site={s} areas={spots} pins={marks} />
              </Row>
            ))}
          </Rows>
        ) : <Quiet>Everything is at the barn itself. Add a location when you have horses, hay or tools somewhere else too.</Quiet>}
      </Part>
      {view.can.manage && others.length > 0 && <Part title="Move horses to another ranch" about="Your own horses can go to another ranch you run. Their history goes with them."><div><FormButton form="horsesMove" barn={barn} options={{ ...options, barns: others }} carry={{ from: barn }} label="Move horses" size="md" icon="horse" /></div></Part>}
      {linking && <Links barn={barn} owner={view.can.owner} />}
      {splitting && view.can.owner && list.length > 0 && <SplitBox barn={barn} sites={options.sites} />}
    </div>
  );
}

export async function LocationsPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="locations">{view.barn && <Body view={view} barn={view.barn.barn_id} />}</BarnFrame>;
}

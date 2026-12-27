import type { Metadata } from "next";
import Link from "next/link";
import { dueWords } from "@/lib/care-dates";
import { dollars, facts } from "@core/forms/show";
import { LandMap, type LandShape } from "@core/map/land-map";
import { acresWords, cornersOf } from "@core/map/shape";
import { AppSwitch } from "@core/ui/app-switch";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { MoreBox } from "@core/ui/more-box";
import { PageHeader } from "@core/ui/page-header";
import { LAND_USE, wordOf } from "../config/limits";
import { loadHome, type Home } from "../services/load-home";
import type { Parcel } from "../services/rows";
import { AcreTabs } from "./acre-tabs";

export const homeMetadata: Metadata = { title: "AcreBook" };

const placeOf = (p: Parcel) => (p.county ? `${p.county} County` : null);
function LandList({ parcels }: { parcels: Parcel[] }) {
  return (
    <ul className="grid gap-3">
      {parcels.map((p) => (
        <li key={p.id} className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
          <Link href={`/acres/${p.id}`} className="inline-flex min-h-12 items-center text-[17px] font-semibold underline long-text">{p.parcel_label}</Link>
          <p className="text-[15px] text-muted long-text">{facts(wordOf(LAND_USE, p.land_use), p.acres !== null && acresWords(Number(p.acres)), placeOf(p), p.state)}</p>
        </li>
      ))}
    </ul>
  );
}
function Soon({ h }: { h: Home }) {
  const names = new Map([...h.parcels, ...h.archived].map((p) => [p.id, p.parcel_label]));
  return (
    <section className="grid gap-3" aria-labelledby="soon"><h2 id="soon">Coming up</h2>
      {h.soon.length === 0 ? <p className="text-muted">{`No rent, tax or lease dates in the next ${h.rules.soonDays} days.`}</p> : (
        <ul className="grid gap-3">
          {h.soon.map((s) => (
            <li key={s.id} className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
              <p className="font-semibold long-text">{s.words}{s.cents !== null && `, ${dollars(s.cents)}`}</p>
              <p className="text-[15px] text-muted"><span className={s.on < h.today ? "font-semibold text-error" : undefined}>{dueWords(s.on, h.today)}</span>{names.has(s.parcel) && <> · <Link href={`/acres/${s.parcel}`} className="underline long-text">{names.get(s.parcel)}</Link></>}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
async function Body() {
  const h = await loadHome();
  if (!h) return null;
  const shapes = h.parcels.map((p): LandShape => ({ id: p.id, label: p.parcel_label, corners: cornersOf(p.map_json), href: `/acres/${p.id}` })).filter((s) => s.corners.length);
  const acres = h.parcels.reduce((t, p) => t + Number(p.acres ?? 0), 0);
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <div className="min-w-0"><PageHeader title="AcreBook" sub="Your land, its leases and rent, tax dates and what it's worth." action={<ButtonLink href="/acres/new" variant="primary" icon="plus">Add land</ButtonLink>} /><AcreTabs current="land" /></div>
      {h.failed && <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>}
      {h.parcels.length === 0 ? <EmptyState icon="pin" title="No land yet" body="Add a place you own, lease or look after. Draw it on the map and the acres fill in." action={{ label: "Add your first land", href: "/acres/new" }} /> : (
        <section className="grid gap-3" aria-labelledby="land"><h2 id="land">Your land</h2>
          {acres > 0 && <p>{acresWords(acres)} in all.</p>}
          {shapes.length > 0 && <LandMap label="Map of your land" shapes={shapes} />}
          <LandList parcels={h.parcels} />
        </section>
      )}
      {(h.parcels.length > 0 || h.soon.length > 0) && <Soon h={h} />}
      {h.archived.length > 0 && <MoreBox title="Land from before" count={h.archived.length}><LandList parcels={h.archived} /></MoreBox>}
    </div>
  );
}
export const HomePage = () => <AppSwitch on="app_acrebook" name="AcreBook">{Body}</AppSwitch>;

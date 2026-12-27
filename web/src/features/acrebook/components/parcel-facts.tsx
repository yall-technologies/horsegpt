import type { ReactNode } from "react";
import { shortDate } from "@/lib/care-dates";
import { facts } from "@core/forms/show";
import type { OneParcel } from "../services/load-parcel";

/** What the county and the member wrote down about this land. Rows with nothing in them stay away. */
export function ParcelFacts({ d }: { d: OneParcel }) {
  const { p, today } = d;
  const from = facts(p.owner_source, p.owner_checked_on && `checked ${shortDate(p.owner_checked_on, today)}`);
  const rows: [string, ReactNode][] = [
    ["Parcel number", p.parcel_number],
    ["Where", facts(p.address, p.county && `${p.county} County`, p.state)],
    ["Owner on record", p.owner_name],
    ["Reach the owner", p.owner_contact],
    ["Found at", p.owner_source_url ? <a href={p.owner_source_url} target="_blank" rel="noopener noreferrer" className="underline">{from || "The record"}</a> : from],
  ];
  const shown = rows.filter(([, v]) => Boolean(v));
  return (
    <>
      {shown.length > 0 && <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">{shown.map(([k, v]) => <div key={k}><dt className="text-[15px] text-muted">{k}</dt><dd className="font-semibold long-text">{v}</dd></div>)}</dl>}
      {p.notes && <p className="long-text">{p.notes}</p>}
    </>
  );
}

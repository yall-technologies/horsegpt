import type { Metadata } from "next";
import Link from "next/link";
import { Field as Box, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { shortDate } from "@/lib/care-dates";
import { facts } from "@core/forms/show";
import { AppSwitch } from "@core/ui/app-switch";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { PageHeader } from "@core/ui/page-header";
import { SureForm } from "@core/ui/sure-form";
import { hayToFeedRoom } from "../actions/hay-to-feed-room";
import { removeHayRow } from "../actions/remove";
import { hayGone } from "../actions/hay-gone";
import { BALE, GONE, LOT_STATUS } from "../config/limits";
import { hayDays, hayOnHand, lotTons } from "../domain/grass";
import type { FieldName } from "../services/field-names";
import { loadHay } from "../services/load-hay";
import type { HayLot } from "../services/rows";
import { HayForm } from "./hay-form";
import { HayTabs } from "./hay-tabs";
import { MoreBox } from "@core/ui/more-box";

export const hayMetadata: Metadata = { title: "Hay" };
const tonsWords = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })} tons`;

function Lot({ l, fields, today, wetPct }: { l: HayLot & { mayEdit: boolean; mine: boolean }; fields: FieldName[]; today: string; wetPct: number }) {
  const tons = lotTons(l), wet = l.moisture_pct !== null && Number(l.moisture_pct) > wetPct && !l.gone_on;
  const lab = facts(l.protein_pct !== null && `Protein ${l.protein_pct}%`, l.adf_pct !== null && `ADF ${l.adf_pct}%`, l.ndf_pct !== null && `NDF ${l.ndf_pct}%`, l.sugar_starch_pct !== null && `Sugar and starch ${l.sugar_starch_pct}%`, l.feed_value !== null && `Feed value ${l.feed_value}`);
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
      <p className="flex flex-wrap items-center gap-2"><span className="text-[17px] font-semibold long-text">{l.lot_label}</span>
        <Badge tone={l.gone_on ? "neutral" : l.status === "stored" ? "ok" : "warn"}>{l.gone_on ? `${GONE[l.gone_how as keyof typeof GONE] ?? "Gone"} ${shortDate(l.gone_on, today)}` : LOT_STATUS[l.status as keyof typeof LOT_STATUS] ?? l.status}</Badge></p>
      <p className="text-[15px] text-muted long-text">{facts(fields.find((f) => f.id === l.field_id)?.name, l.cutting_no && `Cutting ${l.cutting_no}`, l.bales !== null && `${l.bales.toLocaleString("en-US")} bales`, l.bale_kind && BALE[l.bale_kind as keyof typeof BALE], tons !== null && tonsWords(Number(tons)), l.stored_at)}</p>
      {wet && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2"><strong>Baled at {l.moisture_pct}% moisture.</strong> Hay over {wetPct}% can heat up and catch fire. Check the bales for heat, and keep them apart from the barn until they cool.</p>}
      {lab ? <p className="text-[15px]">{lab}{l.test_lab ? `. Tested by ${l.test_lab}` : ""}{l.test_on ? `, ${shortDate(l.test_on, today)}` : ""}</p> : null}
      {l.notes && <p className="text-[15px] long-text">{l.notes}</p>}
      {l.inventory_item_id && <p><Link href="/barn/stock" className="inline-flex min-h-12 items-center underline">Counted down in Feed and supplies</Link></p>}
      {l.mayEdit && !l.gone_on && l.status === "stored" && !l.inventory_item_id && l.bales ? <ActionForm action={hayToFeedRoom} hidden={{ id: l.id }} submit="Put it in Feed and supplies" variant="secondary" /> : null}
      {l.mayEdit && <MoreBox title="Change this hay"><HayForm l={l} fields={fields} /></MoreBox>}
      {l.mayEdit && !l.gone_on && l.status === "stored" && (
        <MoreBox title="It's all gone">
          <ActionForm action={hayGone} hidden={{ id: l.id }} submit="Take it off the total">
            <Box label="What happened to it" htmlFor={`how-${l.id}`}><Select id={`how-${l.id}`} name="gone_how">{Object.entries(GONE).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select></Box>
            <Box label="Day" htmlFor={`gone-${l.id}`}><TextInput id={`gone-${l.id}`} type="date" name="gone_on" required defaultValue={today} /></Box>
          </ActionForm>
        </MoreBox>
      )}
      {l.mine && <SureForm action={removeHayRow} hidden={{ id: l.id, what: "hay" }} label="Remove" sure="Tap again to remove" />}
    </li>
  );
}
async function Body({ head }: { head: number }) {
  const { lots, failed, fields, rules, today } = await loadHay();
  const here = hayOnHand(lots), days = hayDays(here.tons, head, rules.grass);
  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div className="min-w-0"><PageHeader title="Hay" sub="Every cutting, what it tested and what's left." /><HayTabs current="stock" /></div>
      {failed && <p role="alert" className="error-box">Your hay didn&apos;t load. Reload to try again.</p>}
      {here.lots > 0 && (
        <section className="grid gap-3 rounded-[16px] border border-line bg-side p-4" aria-label="Hay on hand">
          <p className="text-[19px] font-semibold">{tonsWords(here.tons)} on hand</p>
          {here.unknown > 0 && <p>{here.unknown === 1 ? "1 lot has" : `${here.unknown} lots have`} no weight, so the total leaves {here.unknown === 1 ? "it" : "them"} out.</p>}
          <form className="flex flex-wrap items-end gap-3"><Box label="Head to feed" htmlFor="hay-head"><TextInput id="hay-head" name="head" inputMode="numeric" defaultValue={head || ""} /></Box><button type="submit" className="btn btn-secondary">Work out the days</button></form>
          {days !== null && <p role="status">That feeds {head} for about {days} days, at {rules.grass.intakePct}% of {rules.grass.horseLb.toLocaleString("en-US")} lb each a day. Waste isn&apos;t counted.</p>}
        </section>
      )}
      <MoreBox title="Add hay"><HayForm fields={fields} /></MoreBox>
      {!failed && lots.length === 0 && <EmptyState icon="sun" title="No hay yet" body="Add a cutting or a load you bought." />}
      <ul className="grid gap-3">{lots.map((l) => <Lot key={l.id} l={l} fields={fields} today={today} wetPct={rules.wetPct} />)}</ul>
    </div>
  );
}
const MOST_HEAD = 100_000;
export async function HayPage({ searchParams }: { searchParams: Promise<{ head?: string }> }) {
  const n = Number((await searchParams).head);
  const head = Number.isInteger(n) && n > 0 && n <= MOST_HEAD ? n : 0;
  return <AppSwitch on="app_hayfield" name="HayField">{() => <Body head={head} />}</AppSwitch>;
}

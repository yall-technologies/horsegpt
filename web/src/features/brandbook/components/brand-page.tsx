import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { US_STATES } from "@core/config/states";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { addDays, longDate, todayIn } from "@/lib/care-dates";
import { animalName, byTag, isHere, StockForm } from "@features/cattle-stock";
import { rightsTo } from "@features/cattle-stock/server";
import { removeBrandAction } from "../actions/remove-brand";
import { allBrands, allInspections } from "../data/brands";
import { brandChoices } from "../data/choices";
import { renewalOf } from "../domain/renewal";
import { inspectionChoices } from "../services/form-choices";
import { formLists } from "../services/form-lists";
import { inspectionRows } from "../services/inspection-rows";
import { BrandForm } from "./brand-form";
import { BrandMark } from "./brand-mark";
import { InspectionForm } from "./inspection-form";
import { InspectionList } from "./inspection-list";

export const brandMetadata: Metadata = { title: "Brand" };
const LINK = "inline-flex min-h-11 items-center gap-1.5 underline long-text";

/** One brand: how it looks and reads, its registration, the stock that wears it and its inspections. */
export async function BrandPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, tz, brands, inspections, choices] = await Promise.all([params, getTz(), allBrands(), allInspections(), brandChoices()]);
  const today = todayIn(tz), back = <p className="mb-2"><Link href="/brands" className={LINK}>Back to brands</Link></p>;
  if (brands.failed || inspections.failed || choices.failed) return <>{back}<ErrorState title="This brand can't be read right now" body="Nothing is lost. Try again in a minute." /></>;
  const b = brands.rows.find((x) => x.id === id);
  if (!b) notFound();
  const rights = await rightsTo(b, choices.barns), renewal = renewalOf(b.renews_on, today, addDays(today, choices.notice));
  const office = b.state ? choices.offices.get(b.state) : undefined, state = US_STATES.find(([code]) => code === b.state)?.[1];
  const list = inspections.rows.filter((i) => i.brand_id === b.id), forInspection = inspectionChoices(choices, brands.rows, list, today);
  const wearing = choices.stock.filter((a) => a.brand_id === b.id && isHere(a)).sort(byTag), horse = choices.horses.find((h) => h.id === b.animal_id);
  const facts: [string, string | null | undefined][] = [["Where it sits", b.sits_on], ["Used on", b.species], ["Registered in", state], ["Registration number", b.reg_number], ["Registered to", b.registered_to], ["Last inspected", b.inspected_on && longDate(b.inspected_on)], ["Notes", b.notes]];
  return (
    <>
      {back}
      <PageHeader title={b.brand_label} sub={b.reads_as ?? undefined} />
      <div className="grid gap-6">
        {renewal && (renewal.late || renewal.soon) && <p role="status" className={`flex items-start gap-2 rounded-[12px] border px-3 py-2 font-semibold ${renewal.late ? "border-error-line bg-error-soft text-error" : "border-gold-line bg-gold-soft text-gold-ink"}`}><Icon name="alert" className="mt-0.5 shrink-0" />{renewal.words}</p>}
        <Card className="flex flex-wrap items-start gap-6">
          {b.drawing && <BrandMark drawing={b.drawing} className="h-40 w-40 shrink-0 text-ink" />}
          <dl className="grid min-w-0 flex-1 basis-64 gap-3 md:grid-cols-2">
            {facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-[14px] text-muted">{k}</dt><dd className="long-text">{v}</dd></div>)}
            {renewal && <div><dt className="text-[14px] text-muted">Renewal</dt><dd>{renewal.words}</dd></div>}
            {horse && <div><dt className="text-[14px] text-muted">On this horse</dt><dd><Link href={`/horses/${horse.id}`} className={LINK}>{horse.tag}</Link></dd></div>}
          </dl>
          {state && (office ? <p className="basis-full"><a href={office} target="_blank" rel="noreferrer" className={LINK}>Open the {state} brand office page</a></p>
            : <p className="basis-full text-muted">We don&apos;t have a page for the {state} brand office. Ask the state&apos;s department of agriculture.</p>)}
        </Card>
        {wearing.length > 0 && <section aria-labelledby="wear-h"><h2 id="wear-h" className="text-[19px]">Stock with this brand ({wearing.length})</h2><ul className="flex flex-wrap gap-x-4">{wearing.map((a) => <li key={a.id}><Link href={`/stock/${a.id}`} className={LINK}>{animalName(a)}</Link></li>)}</ul></section>}
        <section aria-labelledby="inspections-h" className="grid gap-3">
          <h2 id="inspections-h" className="text-[19px]">Inspections</h2>
          {list.length === 0 ? <p className="text-muted">No inspections written down for this brand yet.</p> : <InspectionList rows={await inspectionRows(list, choices)} choices={forInspection} today={today} />}
          {rights.edit && <Card pad={false}><details><summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Write down an inspection</summary><div className="p-4 pt-0"><InspectionForm brand={b.id} state={b.state} {...forInspection} /></div></details></Card>}
        </section>
        {rights.edit && <Card pad={false}><details><summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Change this brand</summary><div className="p-4 pt-0"><BrandForm brand={b} {...formLists(choices)} /></div></details></Card>}
        {rights.mine && <StockForm action={removeBrandAction} hidden={{ id: b.id }} variant="danger" icon="trash" submit="Delete this brand" confirm="Yes, delete it" />}
      </div>
    </>
  );
}

import type { Metadata } from "next";
import { getTz } from "@core/config/tz";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { addDays, todayIn } from "@/lib/care-dates";
import { allBrands, allInspections } from "../data/brands";
import { brandChoices } from "../data/choices";
import { renewalOf } from "../domain/renewal";
import { inspectionChoices } from "../services/form-choices";
import { formLists } from "../services/form-lists";
import { inspectionRows } from "../services/inspection-rows";
import { BrandCard } from "./brand-card";
import { BrandForm } from "./brand-form";
import { InspectionForm } from "./inspection-form";
import { InspectionList } from "./inspection-list";

export const brandsMetadata: Metadata = { title: "Brands" };

/** The /brands screen: your brands, their registrations and every inspection. */
export async function BrandsPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const [{ deleted }, tz, brands, inspections, choices] = await Promise.all([searchParams, getTz(), allBrands(), allInspections(), brandChoices()]);
  const today = todayIn(tz), notice = addDays(today, choices.notice);
  const head = <PageHeader title="Brands" sub="Your registered brands, when they renew, and each inspection with its papers." />;
  if (brands.failed || inspections.failed || choices.failed) return <>{head}<ErrorState title="Your brands can't be read right now" body="Nothing is lost. Try again in a minute." /></>;
  const forInspection = inspectionChoices(choices, brands.rows, inspections.rows, today);
  return (
    <>
      {head}
      {deleted && <p role="status" className="mb-4 rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2">Brand deleted. Its inspections are still here.</p>}
      <div className="grid gap-6">
        {brands.rows.length === 0 ? <EmptyState icon="shield" title="No brands yet" body="Add your brand with its state, number and renewal day, and it goes on your calendar before it runs out." />
          : <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{brands.rows.map((b) => <li key={b.id}><BrandCard brand={b} renewal={renewalOf(b.renews_on, today, notice)} /></li>)}</ul>}
        <Card pad={false}>
          <details open={brands.rows.length === 0}><summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Add a brand</summary><div className="p-4 pt-0"><BrandForm {...formLists(choices)} /></div></details>
        </Card>
        <section aria-labelledby="inspections-h" className="grid gap-3">
          <h2 id="inspections-h" className="text-[19px]">Inspections</h2>
          {inspections.rows.length === 0 ? <p className="text-muted">No inspections written down yet.</p> : <InspectionList rows={await inspectionRows(inspections.rows, choices)} choices={forInspection} today={today} />}
          <Card pad={false}><details><summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Write down an inspection</summary><div className="p-4 pt-0"><InspectionForm {...forInspection} /></div></details></Card>
        </section>
      </div>
    </>
  );
}

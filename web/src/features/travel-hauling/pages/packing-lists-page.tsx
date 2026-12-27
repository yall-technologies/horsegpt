import { Card, EmptyState, PageHeader } from "@core/ui";
import { dropPackingListAction } from "../actions/drop-packing-list";
import { PackingListForm } from "../components/packing-list-form";
import { PlanBackLink } from "../components/plan-back-link";
import { TripRemove } from "../components/trip-remove";
import { packingLists } from "../data/packing-lists";
import { starterPackingList } from "../data/settings";

export async function PackingListsPage() {
  const [lists, start] = await Promise.all([packingLists(), starterPackingList()]);
  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <PlanBackLink href="/travel" label="Travel" />
      <PageHeader title="Packing lists" sub="Make one for each kind of trip, then pick it when you plan." />
      {lists.failed && <p role="alert" className="error-box">Your lists didn&rsquo;t load. Reload the page.</p>}
      {!lists.failed && lists.rows.length === 0 && <EmptyState icon="check" title="No lists of your own yet" body="Every trip starts with the usual list. Change it below and save it as yours." />}
      <ul className="grid gap-3">
        {lists.rows.map((l) => (
          <li key={l.id}>
            <details className="rounded-[16px] border border-line bg-card px-4 py-1">
              <summary className="min-h-12 cursor-pointer content-center font-semibold long-text">{l.name} <span className="font-normal text-muted">({l.items.length})</span></summary>
              <div className="grid gap-4 py-2">
                <PackingListForm list={l} />
                <TripRemove action={dropPackingListAction} fields={{ list: l.id }} label="Delete list" confirmLabel="Tap again to delete this list" />
              </div>
            </details>
          </li>
        ))}
      </ul>
      <Card className="grid gap-3"><h2 className="text-[20px]">New list</h2><PackingListForm key={lists.rows.length} start={start} /></Card>
    </div>
  );
}

import Link from "next/link";
import { Button } from "@core/ui";
import { US_STATES } from "@/lib/travel/states";

const STATES = US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>);

export function HaulFilter({ from, to, date, kind, today, filtered }: { from?: string; to?: string; date: string; kind?: string; today: string; filtered: boolean }) {
  return (
    <form role="search" aria-label="Filter posts" className="grid grid-cols-2 gap-2 rounded-[16px] border border-line bg-side p-3 sm:grid-cols-4">
      <div className="field min-w-0"><label htmlFor="f-from">From</label><select id="f-from" name="from" defaultValue={from ?? ""} className="input min-h-12"><option value="">Any state</option>{STATES}</select></div>
      <div className="field min-w-0"><label htmlFor="f-to">To</label><select id="f-to" name="to" defaultValue={to ?? ""} className="input min-h-12"><option value="">Any state</option>{STATES}</select></div>
      <div className="field min-w-0"><label htmlFor="f-date">On or after</label><input id="f-date" name="date" type="date" defaultValue={date} min={today} className="input min-h-12 w-full min-w-0" /></div>
      <div className="field min-w-0"><label htmlFor="f-kind">Showing</label>
        <select id="f-kind" name="kind" defaultValue={kind ?? ""} className="input min-h-12"><option value="">Everything</option><option value="have_room">Has room</option><option value="need_ride">Needs a ride</option></select></div>
      <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-4">
        <Button type="submit" size="sm" variant="primary" icon="filter">Show posts</Button>
        {filtered && <Link href="/travel/haul" className="inline-flex min-h-12 items-center px-2 font-semibold">Clear</Link>}
      </div>
    </form>
  );
}

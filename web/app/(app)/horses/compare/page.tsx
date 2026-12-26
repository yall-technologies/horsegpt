import type { Metadata } from "next";
import Link from "next/link";
import { compareRefs, compareValue } from "@features/my-horses";
import { CompareTable, followedHorses, loadCompared, pedigreeRules } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { HorseOptions } from "@/components/horses/horse-options";
import { getMyHorses } from "@/lib/data/horses";
import { getUnits } from "@/lib/data/riding";
import { getMe } from "@core/supabase/server";
import { Button, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Compare horses" };
const FEWEST = 2;

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ h?: string | string[] }> }) {
  const [sp, rules, me, mine, units] = await Promise.all([searchParams, pedigreeRules(), getMe(), getMyHorses(), getUnits()]);
  const followed = me ? await followedHorses(me.userId) : { rows: [], state: "ok" };
  const horses = await loadCompared(compareRefs(sp.h, rules.compare));
  const picked = horses.map((h) => compareValue(h.ref, h.name));
  const option = (h: { id: string; name: string; barn_name: string | null }) => ({ id: `a-${h.id}`, name: h.barn_name || h.name });
  const all = [...mine.rows, ...followed.rows.filter((f) => !mine.rows.some((m) => m.id === f.id))].map(option);
  const extra = horses.filter((h) => !all.some((o) => o.id === h.ref)).map((h) => ({ id: compareValue(h.ref, h.name), name: h.callName || h.name }));
  const find = (words: string[]) => horses.find((h) => words.includes(h.sex?.toLowerCase() ?? ""))?.name;
  const mare = find(["mare", "filly"]);
  const stud = find(["stallion", "colt"]);
  return (
    <div className="mx-auto grid w-full max-w-[820px] gap-6">
      <BackLink href="/horses">Horses</BackLink>
      <PageHeader title="Compare horses" sub={`Up to ${rules.compare} side by side: yours, and ones you follow.`} />
      {(mine.state === "error" || followed.state === "error") && <p role="alert" className="error-box">Some horses didn&rsquo;t load, so the lists are short. Reload the page.</p>}
      <form action="/horses/compare" className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: rules.compare }, (_, i) => (
          <div key={`${i}${picked[i] ?? ""}`} className="field"><label htmlFor={`h${i}`}>Horse {i + 1}{i >= FEWEST && <span className="font-normal text-muted"> optional</span>}</label>
            <select id={`h${i}`} name="h" defaultValue={picked[i] ?? ""} className="input min-h-12"><option value="">Pick a horse</option><HorseOptions horses={[...extra, ...all]} /></select></div>
        ))}
        <div className="flex items-end"><Button type="submit" variant="primary">Compare</Button></div>
      </form>
      {horses.some((h) => h.failed) && <p role="alert" className="error-box">Part of a horse&rsquo;s record didn&rsquo;t load. Reload before you trust the blanks.</p>}
      {horses.length >= FEWEST ? <CompareTable horses={horses} unit={units.height} /> : <p>{horses.length ? `Pick another horse to put next to ${horses[0]!.callName || horses[0]!.name}.` : "Pick two horses to start."}</p>}
      {horses.length >= FEWEST && <p className="text-[15px] text-muted">Runs and prize money are counted from results saved on each horse in HorseGPT.</p>}
      {mare && stud && <p><Link href={`/breeding/plan?mn=${encodeURIComponent(mare)}&sn=${encodeURIComponent(stud)}`} className="inline-flex min-h-12 items-center underline">See what a foal of {mare} and {stud} would look like on paper</Link></p>}
    </div>
  );
}

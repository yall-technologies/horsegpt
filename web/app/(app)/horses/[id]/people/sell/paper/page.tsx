import type { Metadata } from "next";
import Link from "next/link";
import { BillOfSale } from "@features/my-horses";
import { SubPage } from "@/components/people/sub-page";
import { fmtDay, todayIn } from "@/lib/care-dates";
import { loadNumbers } from "@/lib/data/horse-numbers";
import { getHorseAccess } from "@/lib/data/horses";
import { getLines } from "@/lib/data/page-people";
import { getTz } from "@core/config/tz";
import { horseCtx } from "../../ctx";

export const metadata: Metadata = { title: "Bill of sale" };

export default async function BillPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ name?: string }> }) {
  const c = await horseCtx(params, searchParams);
  const access = await getHorseAccess(c.ref);
  const [lines, numbers] = await Promise.all([getLines(c.page), access.animalId && access.canEdit ? loadNumbers(access.animalId) : { rows: [] }]);
  const h = c.horse;
  const facts: [string, string | null | undefined][] = [["Registered name", h.name], ["Barn name", h.callName], ["Breed", h.breed], ["Sex", h.sex], ["Color", h.color], ["Foaled", h.foaled && fmtDay(h.foaled)], ["Sire", h.sire], ["Dam", h.dam], ["Markings", h.markings],
    ...numbers.rows.map((n): [string, string] => [n.kind === "registration" ? "Registration number" : n.kind === "microchip" ? "Microchip" : "Number", [n.registry, n.value].filter(Boolean).join(" ")])];
  return (
    <SubPage back={`${c.base}/sell${c.q}`} backLabel="Back to the sale" title="Bill of sale" sub="Check it, fill in the blanks, then print it and both sign. Keep a copy each.">
      <BillOfSale today={todayIn(await getTz())} facts={facts.flatMap(([k, v]) => (v ? [[k, v] as [string, string]] : []))}
        sellers={lines.rows.filter((l) => l.role === "owner" && l.status === "active").map((l) => l.name).join(" and ")} />
      <p>Some states want their own form or a brand inspection, so check yours. What you type here isn&rsquo;t saved. After you both sign, add a photo of it under the horse&rsquo;s <Link href={`/horses/${encodeURIComponent(c.ref)}?tab=files`}>Files</Link>.</p>
    </SubPage>
  );
}

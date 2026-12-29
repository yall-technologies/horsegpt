import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getMe } from "@core/supabase/server";
import { EmptyState } from "@core/ui";
import { PrintButton } from "@/components/producer/print-button";
import { QrSvg } from "@/components/tools/qr";
import { barnView, type Asked } from "../data/barn";
import { barnOn } from "../data/barn-on";
import { machines } from "../data/machines";
import { areas } from "../data/places";
import { stockMore } from "../data/stock";
import { barnHorses } from "../data/horses";
import { FilterLinks } from "./filter-links";

const KINDS = [{ key: "stock", label: "Bins and stock" }, { key: "areas", label: "Stalls and areas" }, { key: "tools", label: "Tools and machines" }, { key: "horses", label: "Horses" }] as const;
type Kind = (typeof KINDS)[number]["key"];
type Tag = { id: string; name: string; href: string };
const CODE = 128;

async function tags(barn: string, kind: Kind): Promise<Tag[]> {
  if (kind === "areas") return (await areas(barn)).map((a) => ({ id: a.id, name: a.name, href: `/barn/places/${a.id}` }));
  if (kind === "tools") return (await machines(barn)).rows.map((m) => ({ id: m.id, name: m.name, href: `/barn/machines#${m.id}` }));
  if (kind === "horses") return (await barnHorses(barn)).map((h) => ({ id: h.id, name: h.name, href: `/barn/horses/${h.id}` }));
  return (await stockMore(barn)).map((s) => ({ id: s.id, name: s.name, href: `/barn/stock#${s.id}` }));
}
async function siteAddress() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  return `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
}

/** A sheet of codes. Scanning one opens that bin, stall or machine for people on the barn's team. */
export async function LabelsPage({ searchParams }: { searchParams: Asked }) {
  if (!(await getMe())) redirect("/sign-in");
  if (!(await barnOn())) redirect("/barn");
  const view = await barnView(searchParams);
  const kind = KINDS.find((k) => k.key === view.sp.kind)?.key ?? "stock";
  const [list, site] = await Promise.all([view.barn && view.can.team ? tags(view.barn.barn_id, kind) : [], siteAddress()]);
  return (
    <main id="main" className="mx-auto grid max-w-[1000px] gap-4 bg-white p-6 text-ink print:max-w-none print:p-0">
      <div className="grid gap-3 print:hidden">
        <h1>Labels to print</h1>
        <p>Print these, cut them out and tape one to each bin, stall or machine. Anybody on your team can point a phone camera at it to open it.</p>
        <FilterLinks label="Which labels" items={KINDS} current={kind} href={(k) => `/print/barn-labels?kind=${k}`} />
        <div className="flex flex-wrap items-center gap-4"><PrintButton /><Link href="/barn/tools" className="inline-flex min-h-12 items-center underline">Back to the barn</Link></div>
      </div>
      {list.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Labels">
          {list.map((t) => <li key={t.id} className="grid break-inside-avoid justify-items-center gap-1 border-2 border-ink p-3 text-center"><QrSvg text={`${site}${t.href}`} label={`Code for ${t.name}`} size={CODE} /><p className="long-text text-[18px] font-bold">{t.name}</p><p className="text-[14px]">{view.barn?.name}</p></li>)}
        </ul>
      ) : <EmptyState icon="qr" title="Nothing to label yet" body="Add stock, areas, tools or horses first." />}
    </main>
  );
}

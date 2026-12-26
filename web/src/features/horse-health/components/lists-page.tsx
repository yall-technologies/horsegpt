import Link from "next/link";
import { Sheet } from "@/components/care/sheet";
import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { healthListRows } from "../data/lists";
import { LIST_INFO } from "../domain/list-fields";
import { LIST_KEYS, type ListKey, type ListRow } from "../domain/lists";
import { ListRowForm } from "./list-row-form";

/** Admin's health lists: every shot, medicine, range and state rule the health screens go by. */
export async function ListsPage({ list }: { list?: string }) {
  const at: ListKey = LIST_KEYS.find((k) => k === list) ?? "kind", info = LIST_INFO[at], read = await healthListRows(), rows = read.rows.filter((r) => r.list === at);
  return (
    <>
      <p className="mb-1"><Link href="/health">Back to Health</Link></p>
      <PageHeader title="Health lists" sub="What every health screen goes by. A change shows on the next page anybody opens. Turn a line off instead of losing it." />
      <Tabs label="Health lists" current={at} items={LIST_KEYS.map((k) => ({ key: k, label: LIST_INFO[k].title, href: `/health/lists?list=${k}` }))} />
      {read.state !== "ok" ? <ErrorState title="The lists didn't load." body="Check your signal and reload the page." /> : (
        <section aria-labelledby="h-list" className="grid max-w-4xl gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1 basis-72"><h2 id="h-list">{info.title}</h2><p className="text-muted">{info.about}</p></div>
            {!info.fixed && <Sheet key={at} label="Add a line" title={`Add to ${info.title.toLowerCase()}`}><ListRowForm list={at} fields={info.fields} /></Sheet>}
          </div>
          <ul className="grid gap-2">{rows.map((r) => <Line key={r.id} row={r} />)}</ul>
        </section>
      )}
    </>
  );
}

function Line({ row }: { row: ListRow }) {
  return (
    <li className="rounded-[12px] border border-line bg-card">
      <details>
        <summary className="flex min-h-14 cursor-pointer flex-wrap items-center gap-2 px-4 py-3"><span className="min-w-0 flex-1 font-semibold long-text">{row.label}</span>
          {row.checked_on && <span className="num text-[15px] text-muted">Checked {row.checked_on}</span>}{!row.active && <Badge tone="neutral">Off</Badge>}</summary>
        <div className="border-t border-line p-4"><ListRowForm list={row.list} fields={LIST_INFO[row.list].fields} row={row} /></div>
      </details>
    </li>
  );
}

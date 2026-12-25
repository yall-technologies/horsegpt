import type { Metadata } from "next";
import { getLines, getPageState } from "@/lib/data/page-people";
import { saleWaitsOnlyForMe } from "@/lib/data/sale-waits";
import { LineManage } from "@/components/people/line-manage";
import { Flash } from "@/components/people/flash";
import { SubPage } from "@/components/people/sub-page";
import { horseCtx } from "../ctx";

export const metadata: Metadata = { title: "Manage person" };

export default async function HorseLine({ params, searchParams }: {
  params: Promise<{ id: string; line: string }>; searchParams: Promise<{ name?: string; msg?: string; to?: string }>;
}) {
  const p = await params;
  const sp = await searchParams;
  const c = await horseCtx(Promise.resolve(p), Promise.resolve(sp));
  const [lines, st, endsSale] = await Promise.all([getLines(c.page), getPageState(c.page), saleWaitsOnlyForMe(c.page)]);
  const line = lines.rows.find((l) => l.id === p.line);
  const here = `${c.base}/${p.line}${c.q}`;
  return (
    <SubPage back={c.back} backLabel={`Back to ${c.short}`} title={line ? line.name : "Person"} sub={`On ${c.short}'s People list`}>
      <Flash msg={sp.msg} />
      {lines.state === "error"
        ? <p role="alert" className="error-box">This person didn&rsquo;t load. Reload the page to try again.</p>
        : <LineManage line={line} state={st.state} here={here} back={c.back} what={c.short} sharesHref={`${c.base}/shares${c.q}`} to={sp.to?.slice(0, 254)} endsSale={endsSale} />}
    </SubPage>
  );
}

import type { Metadata } from "next";
import { getLines } from "@/lib/data/page-people";
import { LineManage } from "@/components/people/line-manage";
import { Flash } from "@/components/people/flash";
import { SubPage } from "@/components/people/sub-page";
import { profileCtx } from "../ctx";

export const metadata: Metadata = { title: "Manage person" };

export default async function ProfileLine({ params, searchParams }: { params: Promise<{ slug: string; line: string }>; searchParams: Promise<{ msg?: string }> }) {
  const p = await params;
  const { msg } = await searchParams;
  const c = await profileCtx(Promise.resolve(p));
  const lines = await getLines(c.page);
  // A team line's id holds colons, and Next hands an address part over still encoded ("t%3A…").
  const lineId = decodeURIComponent(p.line);
  const line = lines.rows.find((l) => l.id === lineId);
  return (
    <SubPage back={c.team} backLabel={`Back to ${c.profile.name}`} title={line ? line.name : "Person"} sub={`On ${c.profile.name}'s team`}>
      <Flash msg={msg} />
      {lines.state === "error"
        ? <p role="alert" className="error-box">This person didn&rsquo;t load. Reload the page to try again.</p>
        : <LineManage line={line} state={c.state} here={`${c.base}/${p.line}`} back={c.team} what={c.profile.name} />}
    </SubPage>
  );
}

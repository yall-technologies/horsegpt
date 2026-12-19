import type { Metadata } from "next";
import { getHistory } from "@/lib/data/page-people";
import { HistoryList } from "@/components/people/history-list";
import { SubPage } from "@/components/people/sub-page";
import { horseCtx } from "../services/horse-ctx";

export const peopleHistoryMetadata: Metadata = { title: "People history" };

export async function PeopleHistoryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ name?: string }> }) {
  const c = await horseCtx(params, searchParams);
  const h = await getHistory(c.page);
  return (
    <SubPage back={c.back} backLabel={`Back to ${c.short}`} title={`${c.short} · History`} sub="Every change to who owns and works with this horse, kept forever.">
      <HistoryList rows={h.rows} load={h.state} what={c.short} />
      <p className="text-[14.5px] text-muted">Owners see all of it. People who leave keep their name on what they did.</p>
    </SubPage>
  );
}

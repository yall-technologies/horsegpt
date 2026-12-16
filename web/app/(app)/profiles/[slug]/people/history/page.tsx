import type { Metadata } from "next";
import { getHistory } from "@/lib/data/page-people";
import { HistoryList } from "@/components/people/history-list";
import { SubPage } from "@/components/people/sub-page";
import { profileCtx } from "../ctx";

export const metadata: Metadata = { title: "Page history" };

export default async function ProfilePeopleHistory({ params }: { params: Promise<{ slug: string }> }) {
  const c = await profileCtx(params);
  const h = await getHistory(c.page);
  return (
    <SubPage back={c.team} backLabel={`Back to ${c.profile.name}`} title={`${c.profile.name} · History`} sub="Every change to who owns and runs this page, kept forever.">
      <HistoryList rows={h.rows} load={h.state} what={c.profile.name} />
      <p className="text-[14.5px] text-muted">Owners see all of it. People who leave keep their name on what they did.</p>
    </SubPage>
  );
}

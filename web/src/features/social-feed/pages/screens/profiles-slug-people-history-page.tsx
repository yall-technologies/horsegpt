import type { Metadata } from "next";
import { getHistory } from "../page-people";
import { HistoryList } from "../history-list";
import { SubPage } from "../../people/sub-page";
import { profileCtx } from "../people-ctx";

export const profilesSlugPeopleHistoryMetadata: Metadata = { title: "Page history" };

export async function ProfilesSlugPeopleHistoryScreen({ params }: { params: Promise<{ slug: string }> }) {
  const c = await profileCtx(params);
  const h = await getHistory(c.page);
  return (
    <SubPage back={c.team} backLabel={`Back to ${c.profile.name}`} title={`${c.profile.name} · History`} sub="Every change to who owns and runs this page, kept forever.">
      <HistoryList rows={h.rows} load={h.state} what={c.profile.name} />
      <p className="text-[14.5px] text-muted">Owners see all of it. People who leave keep their name on what they did.</p>
    </SubPage>
  );
}

import type { Metadata } from "next";
import { getLines } from "../page-people";
import { LineManage } from "../line-manage";
import { Flash } from "../../people/flash";
import { SubPage } from "../../people/sub-page";
import { profileCtx } from "../people-ctx";

export const profilesSlugPeopleLineMetadata: Metadata = { title: "Manage person" };

export async function ProfilesSlugPeopleLineScreen({ params, searchParams }: { params: Promise<{ slug: string; line: string }>; searchParams: Promise<{ msg?: string }> }) {
  const p = await params;
  const { msg } = await searchParams;
  const c = await profileCtx(Promise.resolve(p));
  const lines = await getLines(c.page);
  const line = lines.rows.find((l) => l.id === p.line);
  return (
    <SubPage back={c.team} backLabel={`Back to ${c.profile.name}`} title={line ? line.name : "Person"} sub={`On ${c.profile.name}'s team`}>
      <Flash msg={msg} />
      {lines.state === "error"
        ? <p role="alert" className="error-box">This person didn&rsquo;t load. Reload the page to try again.</p>
        : <LineManage line={line} state={c.state} here={`${c.base}/${p.line}`} back={c.team} what={c.profile.name} />}
    </SubPage>
  );
}

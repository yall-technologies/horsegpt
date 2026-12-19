import type { Metadata } from "next";
import { EVENT_ROLES, PAGE_ROLES, isRole } from "../../domain/people";
import { AddSomeone } from "../../people/add-someone";
import { SubPage } from "../../people/sub-page";
import { profileCtx } from "../people-ctx";

export const profilesSlugPeopleNewMetadata: Metadata = { title: "Add someone" };

export async function ProfilesSlugPeopleNewScreen({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ who?: string; role?: string }> }) {
  const c = await profileCtx(params);
  const sp = await searchParams;
  const roles = c.profile.kind === "event" || c.profile.kind === "producer" ? EVENT_ROLES : PAGE_ROLES;
  return (
    <SubPage back={c.team} backLabel={`Back to ${c.profile.name}`} title={`Add someone to ${c.profile.name}`}
      sub="They get an invite. Nothing changes until they say yes.">
      <AddSomeone pageKind="profile" page={c.profile.id} back={c.team} what={c.profile.name} roles={roles} who={sp.who ?? ""} state={c.state}
        keep={{}} startRole={sp.role && isRole(sp.role) ? sp.role : "staff"} />
    </SubPage>
  );
}

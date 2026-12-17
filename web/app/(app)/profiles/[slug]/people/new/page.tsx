import type { Metadata } from "next";
import { EVENT_ROLES, PAGE_ROLES, isRole } from "@/lib/people";
import { AddSomeone } from "@/components/people/add-someone";
import { SubPage } from "@/components/people/sub-page";
import { profileCtx } from "../ctx";

export const metadata: Metadata = { title: "Add someone" };

export default async function AddProfilePerson({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ who?: string; role?: string }> }) {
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

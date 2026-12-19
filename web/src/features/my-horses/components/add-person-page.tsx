import type { Metadata } from "next";
import { getPageState } from "@features/social-feed/server";
import { HORSE_ROLES, isRole } from "@features/social-feed";
import { AddSomeone } from "@features/social-feed/server";
import { SubPage } from "@features/social-feed";
import { horseCtx } from "../services/horse-ctx";

export const addPersonMetadata: Metadata = { title: "Add someone" };

export async function AddPersonPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ name?: string; who?: string; role?: string }>;
}) {
  const sp = await searchParams;
  const c = await horseCtx(params, Promise.resolve(sp));
  const { state } = await getPageState(c.page);
  return (
    <SubPage back={c.back} backLabel={`Back to ${c.short}`} title={`Add someone to ${c.short}`}
      sub="They get an invite. Nothing changes until they say yes.">
      <AddSomeone pageKind="animal" page={c.ref} back={c.back} what={c.short} roles={HORSE_ROLES} who={sp.who ?? ""} state={state}
        keep={sp.name ? { name: sp.name } : {}} startRole={sp.role && isRole(sp.role) ? sp.role : undefined} />
    </SubPage>
  );
}

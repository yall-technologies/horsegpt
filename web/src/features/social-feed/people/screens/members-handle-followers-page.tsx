import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import { resolveMemberRef } from "../handles";
import { listFollows } from "../../feed/social-data";
import { FollowList } from "../../follow/follow-list";

export const membersHandleFollowersMetadata: Metadata = { title: "Followers" };

export async function MembersHandleFollowersScreen({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const sb = await supabaseServer();
  const id = await resolveMemberRef(handle, "/followers");
  if (!id) notFound();
  const [card, list] = await Promise.all([sb.rpc("member_card", { p_user: id }), listFollows(id, "followers")]);
  const name = ((card.data ?? []) as { display_name: string }[])[0]?.display_name ?? "This member";
  return <FollowList handle={handle} name={name} which="followers" list={list} />;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import { resolveMemberRef } from "../handles";
import { listFollows } from "../../feed/social-data";
import { FollowList } from "../../follow/follow-list";

export const membersHandleFollowingMetadata: Metadata = { title: "Following" };

export async function MembersHandleFollowingScreen({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const sb = await supabaseServer();
  const id = await resolveMemberRef(handle, "/following");
  if (!id) notFound();
  const [card, list] = await Promise.all([sb.rpc("member_card", { p_user: id }), listFollows(id, "following")]);
  const name = ((card.data ?? []) as { display_name: string }[])[0]?.display_name ?? "This member";
  return <FollowList handle={handle} name={name} which="following" list={list} />;
}

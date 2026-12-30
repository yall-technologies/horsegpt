import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import { resolveMemberRef } from "@/lib/data/handles";
import { getMemberProfile, listFollows } from "@/lib/data/social";
import { FollowList } from "@/components/social/follow-list";

export const metadata: Metadata = { title: "Following" };

export default async function Page({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const sb = await supabaseServer();
  const id = await resolveMemberRef(handle, "/following");
  if (!id) notFound();
  const [card, list, profile] = await Promise.all([sb.rpc("member_card", { p_user: id }), listFollows(id, "following"), getMemberProfile(id)]);
  const name = ((card.data ?? []) as { display_name: string }[])[0]?.display_name ?? "This member";
  return <FollowList handle={handle} name={name} which="following" list={list} total={profile.rows[0]?.following ?? null} />;
}

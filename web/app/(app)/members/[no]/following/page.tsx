import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { listFollows } from "@/lib/data/social";
import { FollowList } from "@/components/social/follow-list";

export const metadata: Metadata = { title: "Following" };

export default async function Page({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  if (!/^\d{1,12}$/.test(no)) notFound();
  const sb = await supabaseServer();
  const { data: id } = await sb.rpc("member_lookup", { p_member_no: Number(no) });
  if (!id) notFound();
  const [card, list] = await Promise.all([sb.rpc("member_card", { p_user: id as string }), listFollows(id as string, "following")]);
  const name = ((card.data ?? []) as { display_name: string }[])[0]?.display_name ?? "This member";
  return <FollowList no={no} name={name} which="following" list={list} />;
}

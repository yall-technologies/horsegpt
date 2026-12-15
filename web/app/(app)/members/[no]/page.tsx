import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { ReportForm } from "@/components/report-form";
import { BlockButton } from "@/components/block-button";
import { KIND_LABEL, type Kind } from "@/lib/profiles";

export const metadata: Metadata = { title: "Member" };

type Card = { user_id: string; member_no: number; display_name: string; roles: string[]; city: string | null; residence_state: string | null; photo_path: string | null };

export default async function MemberPage({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  if (!/^\d{1,12}$/.test(no)) notFound();
  const sb = await supabaseServer();
  const { data: ids } = await sb.rpc("member_lookup", { p_member_no: Number(no) });
  const userId = ids as string | null;
  if (!userId) notFound();
  const { data } = await sb.rpc("member_card", { p_user: userId });
  const card = ((data ?? []) as Card[])[0];
  if (!card) notFound();
  const photo = card.photo_path ? (await sb.storage.from("photos").createSignedUrl(card.photo_path, 3600)).data?.signedUrl : null;
  const me = await getMe();
  const self = me?.userId === card.user_id;
  const { data: blockedFlag } = self ? { data: false } : await sb.rpc("blocked_by_me", { p_owner: card.user_id });
  const blocked = Boolean(blockedFlag);
  const { data: pages } = await sb.from("profiles").select("slug,name,kind").eq("owner_id", card.user_id).order("name");
  return (
    <article className="grid gap-4 max-w-2xl">
      <header className="flex items-center gap-4">
        {photo ? <Image src={photo} alt={`Photo of ${card.display_name}`} width={88} height={88} unoptimized className="h-22 w-22 rounded-full object-cover border border-line" />
          : <div aria-hidden="true" className="h-22 w-22 rounded-full bg-sand border border-line" />}
        <div>
          <h1 className="long-text">{card.display_name}</h1>
          <p className="text-muted num">Member #{card.member_no}{(card.city || card.residence_state) ? ` · ${[card.city, card.residence_state].filter(Boolean).join(", ")}` : ""}</p>
        </div>
      </header>
      {blocked && <p className="notice">You blocked this member. Their pages and horses are hidden from you.</p>}
      {card.roles.length > 0 && <p>{card.roles.map((r) => <span key={r} className="tag mr-2">{r}</span>)}</p>}
      <section className="grid gap-2">
        <h2>Pages</h2>
        {(pages ?? []).length === 0 ? <p className="text-muted">{blocked ? "Hidden because you blocked this member." : "No pages yet."}</p> : (
          <ul className="grid gap-1">{(pages ?? []).map((p) => <li key={p.slug}><Link href={`/profiles/${p.slug}`} className="inline-flex min-h-11 items-center">{p.name}</Link> <span className="tag">{KIND_LABEL[p.kind as Kind]}</span></li>)}</ul>
        )}
      </section>
      {!self && (
        <section className="grid gap-2 sm:grid-cols-2 items-start" aria-label="Safety">
          <ReportForm kind="member" id={card.user_id} what="this member" />
          <BlockButton userId={card.user_id} back={`/members/${card.member_no}`} blocked={blocked} />
        </section>
      )}
    </article>
  );
}

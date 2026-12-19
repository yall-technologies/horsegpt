import { friendState } from "../../friends/friend-data";
import { FriendButton } from "../../friends/friend-bits";
import { socialLimits } from "../../config/limits";
import { SIGNED_URL_SECONDS } from "../../config/caps";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { FanClubPanel } from "../../creator/fan-club-panel";
import { BadgeStrip } from "../../challenges/badge-strip";
import { BellButton } from "../../keep/bell-button";
import { notFound } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { resolveMemberRef } from "../handles";
import { getMemberProfile, getNote, getRelation, listMemberPosts, type MemberProfile } from "../../feed/social-data";
import { messageBlockedReason } from "../../domain/social-core";
import { KIND_LABEL, type Kind } from "../../domain/profiles";
import { ReportForm } from "@features/trust-safety";
import { BlockButton } from "@features/trust-safety";
import { ButtonLink, EmptyState, Icon } from "@core/ui";
import { PostCard } from "../../posts/post-card";
import { NoteForm } from "../note-form";
import { FollowMemberButton, MuteButton } from "../../settings/toggle-forms";
import { CircleHideButton } from "../../settings/social-forms";
import { isCircleHidden } from "../../settings/prefs-data";
import { LoadFailed } from "../../posts/states";

export const membersHandleMetadata: Metadata = { title: "Member" };

type Card = { user_id: string; display_name: string; roles: string[]; city: string | null; residence_state: string | null; photo_path: string | null };

export async function MembersHandleScreen({ params }: { params: Promise<{ handle: string }> }) {
  const L = await socialLimits();
  const { handle } = await params;
  const sb = await supabaseServer();
  const userId = await resolveMemberRef(handle);
  if (!userId) notFound();
  const me = await getMe();
  const self = me?.userId === userId;
  const [prof, rel, note, hidden, friend] = await Promise.all([getMemberProfile(userId), self ? null : getRelation(userId), self ? null : getNote("member", userId), self ? false : isCircleHidden(userId), self || !me ? null : friendState(me.userId, userId)]);
  let p: (Card & Partial<MemberProfile>) | undefined = prof.rows[0];
  if (!p) {
    // member_profile leaves out members you blocked; the plain card still shows so you can unblock.
    const { data } = await sb.rpc("member_card", { p_user: userId });
    p = ((data ?? []) as Card[])[0];
  }
  if (!p) notFound();
  const blocked = Boolean(rel?.blocked);
  const back = `/members/${handle}`;
  const [photo, pages, posts] = await Promise.all([
    p.photo_path ? sb.storage.from("photos").createSignedUrl(p.photo_path, SIGNED_URL_SECONDS).then((r) => r.data?.signedUrl ?? null) : Promise.resolve(null),
    sb.from("profiles").select("slug,name,kind").eq("owner_id", userId).order("name").then((r) => r.data ?? []),
    blocked ? Promise.resolve(null) : listMemberPosts(userId),
  ]);
  const stop = rel ? messageBlockedReason(rel.can_message, p.display_name) : null;
  const now = new Date();
  return (
    <article className="mx-auto grid max-w-[680px] gap-5">
      <header className="grid gap-4">
        <div className="flex items-center gap-4">
          {photo ? <Image src={photo} alt={`Photo of ${p.display_name}`} width={88} height={88} unoptimized className="h-22 w-22 rounded-full border border-line object-cover" />
            : <div aria-hidden="true" className="h-22 w-22 shrink-0 rounded-full border border-line bg-sand" />}
          <div className="min-w-0">
            <h1 className="long-text">{p.display_name}</h1>
            <p className="text-muted num">{[p.city, p.residence_state].filter(Boolean).join(", ") || "HorseGPT member"}</p>
            {p.competes_as && <p className="text-[15px] text-muted">Competes as {p.competes_as}</p>}
          </div>
        </div>
        {p.followers != null && !blocked && (
          <p className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href={`/members/${handle}/followers`} className="inline-flex min-h-11 items-center gap-1 underline"><strong className="num">{p.followers}</strong> {p.followers === 1 ? "follower" : "followers"}</Link>
            <Link href={`/members/${handle}/following`} className="inline-flex min-h-11 items-center gap-1 underline"><strong className="num">{p.following}</strong> following</Link>
          </p>
        )}
        {p.roles.length > 0 && <p>{p.roles.map((r) => <span key={r} className="tag mr-2">{r}</span>)}</p>}
        {!self && rel && !blocked && (
          <div className="flex flex-wrap items-start gap-2">
            <FollowMemberButton userId={userId} following={rel.i_follow} name={p.display_name} back={back} />
            {friend && <FriendButton user={userId} state={friend.state} row={friend.id} />}
            {rel.i_follow && <BellButton target={userId} />}
            {!stop && <ButtonLink href={`/messages/new?to=${userId}`} variant="secondary" icon="envelope">Message</ButtonLink>}
            {rel.follows_me && <span className="inline-flex min-h-12 items-center text-[15px] text-muted">Follows you</span>}
          </div>
        )}
        {stop && !blocked && (
          <p role="status" className="flex gap-3 rounded-[14px] border border-gold-line bg-gold-soft px-4 py-3 text-[15.5px]">
            <Icon name="shield" className="mt-0.5 text-gold-ink" /><span>{stop}</span>
          </p>
        )}
        {self && <ButtonLink href="/account" variant="secondary" icon="pencil" className="justify-self-start">Edit your profile</ButtonLink>}
      </header>

      {blocked && <p className="notice">You blocked this member. Their posts, pages and horses are hidden from you, and you can&rsquo;t message each other.</p>}
      {rel?.muted && !blocked && <p className="notice">You muted {p.display_name}. Their posts don&rsquo;t show in your feed. They aren&rsquo;t told.</p>}

      {note && note.state !== "missing" && (
        <section aria-label="Private note" className="rounded-[16px] border border-line bg-side p-4">
          <NoteForm kind="member" id={userId} note={note.rows[0]?.note ?? ""} name={p.display_name} max={L.social_note_max_chars} />
        </section>
      )}

      {!blocked && <BadgeStrip member={userId} self={self} />}
      {!blocked && <FanClubPanel owner={userId} self={self} />}

      <section className="grid gap-2" aria-labelledby="pages-h">
        <h2 id="pages-h">Pages</h2>
        {pages.length === 0 ? <p className="text-muted">{blocked ? "Hidden because you blocked this member." : "No pages yet."}</p> : (
          <ul className="grid gap-1">{pages.map((x) => <li key={x.slug}><Link href={`/profiles/${x.slug}`} className="inline-flex min-h-11 items-center underline">{x.name}</Link> <span className="tag">{KIND_LABEL[x.kind as Kind]}</span></li>)}</ul>
        )}
      </section>

      {posts && (
        <section className="grid gap-3" aria-labelledby="posts-h">
          <h2 id="posts-h">Posts</h2>
          {posts.state === "error" ? <LoadFailed what="their posts" href={back} />
            : posts.state === "missing" ? <p className="text-muted">Posts aren&rsquo;t switched on yet.</p>
            : posts.rows.length === 0 ? <EmptyState icon="newsfeed" title="No posts you can see" body={self ? "Share a ride, a result or barn news." : "They haven't shared anything with you yet."} action={self ? { label: "Write a post", href: "/feed/new" } : undefined} />
            : <ul className="grid gap-4">{posts.rows.map((x) => <li key={x.id}><PostCard post={x} now={now} /></li>)}</ul>}
        </section>
      )}

      {!self && (
        <section className="grid items-start gap-2 border-t border-line pt-4 sm:grid-cols-2" aria-label="Safety">
          <ReportForm kind="member" id={userId} what="this member" />
          <div className="flex flex-wrap gap-2">
            {rel && !blocked && <MuteButton kind="member" id={userId} muted={rel.muted} back={back} />}
            {me && !blocked && <CircleHideButton userId={userId} hidden={hidden} name={p.display_name} />}
            <BlockButton userId={userId} back={back} blocked={blocked} />
          </div>
        </section>
      )}
    </article>
  );
}

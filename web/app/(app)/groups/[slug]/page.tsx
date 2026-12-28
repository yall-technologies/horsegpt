import Link from "next/link";
import type { Metadata } from "next";
import { getGroup, groupMembers, groupPosts, recentRides, type GroupMember, type GroupPage } from "@/lib/data/groups";
import { isHttpsUrl, isSlug, kindLabel } from "@/lib/groups-core";
import { initials } from "@/lib/social-core";
import { Avatar, Badge, Button, ButtonLink, Card, EmptyState, Icon, Tabs } from "@core/ui";
import { buttonClass } from "@core/ui/button";
import { BlockButton } from "@features/trust-safety";
import { mutePlacesOn, myMutes } from "@features/trust-safety/server";
import { MuteButton } from "@/components/social/toggle-forms";
import { ConfirmButton } from "@core/ui/confirm-button";
import { LoadFailed } from "@/components/social/states";
import { GroupPostCard, YoungBadge } from "@/components/groups/cards";
import { InviteForm, InviteOwnersForm, PostForm, RideShareForm } from "@/components/groups/forms";
import { EditGroupForm } from "@/components/groups/edit-group-form";
import { groupBadges, groupMore, groupRules, GroupAbout, GroupFiles, GroupMoreForm, GroupTopics, KeepGroupButton, MembershipBox, needsToPay, TopicPosts, GroupNumbersCard, GroupPosts, GroupRulesForm, JoinAsk, joinAnswers, WaitingPosts, type GroupRules } from "@features/social-feed/server";
import { ReportButton } from "@/components/groups/report-button";
import { answerRequestAction, deleteGroupAction, joinGroupAction, leaveGroupAction, setMemberAction } from "../actions";

export const metadata: Metadata = { title: "Group" };

const back = <Link href="/groups" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Groups</Link>;

export default async function GroupPageRoute({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ show?: string; before?: string; topic?: string; problem?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  if (!isSlug(slug)) return <div className="mx-auto max-w-[760px]">{back}<NotHere /></div>;
  const page = await getGroup(slug);
  const g = page.rows[0];
  if (page.state === "error") return <div className="mx-auto max-w-[760px]">{back}<LoadFailed what="this group" href={`/groups/${slug}`} /></div>;
  if (!g) return <div className="mx-auto max-w-[760px]">{back}<NotHere notOn={page.state === "missing"} /></div>;
  const [rules, more, isMuted, canMute] = await Promise.all([groupRules(g.id), groupMore(g.id), myMutes(), mutePlacesOn()]);
  const shut = more.members_only && g.my_role !== "owner" && g.my_role !== "admin" && (await needsToPay(g.owner_id));
  const member = g.my_status === "active" && !shut;
  const show = sp.show === "members" || sp.show === "waiting" || sp.show === "files" ? sp.show : "posts";
  const topic = more.topics.find((t) => t === sp.topic);
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <Header g={g} rules={rules} shut={shut} muted={isMuted("group", g.id)} canMute={canMute} />
      {more.members_only && <MembershipBox creator={g.owner_id} group={g.name} back={`/groups/${slug}`} problem={sp.problem} />}
      {member ? (
        <>
          <Tabs label="Group sections" current={show} items={[
            { key: "posts", label: "Posts", href: `/groups/${slug}` },
            { key: "members", label: `Members (${g.member_count})`, href: `/groups/${slug}?show=members` },
            ...(rules.approve_posts || show === "waiting" ? [{ key: "waiting", label: "Waiting posts", href: `/groups/${slug}?show=waiting` }] : []),
            { key: "files", label: "Files", href: `/groups/${slug}?show=files` },
            { key: "chat", label: "Group chat", href: `/groups/${slug}/chat` },
          ]} />
          {show === "members" ? <Members g={g} /> : show === "waiting" ? <WaitingPosts group={g.id} slug={slug} /> : show === "files" ? <GroupFiles id={g.id} slug={slug} before={sp.before} />
            : <><GroupTopics id={g.id} slug={slug} current={topic} />{topic ? <TopicPosts id={g.id} slug={slug} topic={topic} before={sp.before} /> : <Posts g={g} before={sp.before} />}</>}
        </>
      ) : (
        <EmptyState icon="lock" title="Join to see posts and the group chat"
          body={shut ? "Posts, members and the chat are for paying members." : g.join_rule === "invite" && g.my_status !== "invited" ? "This group is invite only. Ask someone in it to invite you." : "Posts, members and the chat are for group members."} />
      )}
    </div>
  );
}

function Header({ g, rules, shut, muted, canMute }: { g: GroupPage; rules: GroupRules; shut: boolean; muted: boolean; canMute: boolean }) {
  const where = [g.city, g.state].filter(Boolean).join(", ");
  return (
    <header className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[14px] border border-line bg-side text-teal"><Icon name={g.kind === "ownership" ? "horse" : "profiles"} size={28} /></span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] long-text md:text-[28px]">{g.name}</h1>
          <p className="text-[15px] text-muted">
            {[kindLabel(g.kind), where, `${g.member_count} ${g.member_count === 1 ? "member" : "members"}`].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {g.visibility === "hidden" && <Badge>Hidden from search</Badge>}
            {muted && <Badge>Muted</Badge>}
            {g.my_role === "owner" && <Badge tone="teal">You run this group</Badge>}
            {g.my_role === "admin" && <Badge tone="teal">You&rsquo;re an admin</Badge>}
            {g.animal_name && <Badge tone="gold">Owners of {g.animal_name}</Badge>}
          </div>
        </div>
      </div>
      {g.about && <p className="whitespace-pre-line long-text">{g.about}</p>}
      {g.donate_url && isHttpsUrl(g.donate_url) && (
        <div className="grid gap-1 rounded-[14px] border border-gold-line bg-gold-soft p-3">
          <a href={g.donate_url} target="_blank" rel="noopener noreferrer nofollow" className={buttonClass("gold", "md", "justify-self-start")}>
            <Icon name="heart" size={20} />Donate on their own page<span className="sr-only"> (opens their website)</span>
          </a>
          <p className="text-[14.5px]">This opens the group&rsquo;s own donation page. HorseGPT doesn&rsquo;t take or hold any money.</p>
        </div>
      )}
      <GroupAbout id={g.id} rules={rules} />
      <JoinBar g={g} questions={rules.join_questions} shut={shut} />
      {(g.my_role === "owner" || g.my_role === "admin") && (
        <>
          <EditGroupForm id={g.id} slug={g.slug} name={g.name}
            start={{ about: g.about, joinRule: g.join_rule, hidden: g.visibility === "hidden", city: g.city, state: g.state, donateUrl: g.donate_url }} />
          <GroupRulesForm id={g.id} rules={rules} />
          <GroupMoreForm id={g.id} owner={g.owner_id} />
        </>
      )}
      <div className="flex flex-wrap items-start gap-2 border-t border-line pt-3" aria-label="Safety">
        {canMute && (g.my_status === "active" || muted) && <MuteButton kind="group" id={g.id} muted={muted} back={`/groups/${g.slug}`} label={muted ? "Unmute group" : "Mute group"} />}
        {g.my_role !== "owner" && <ReportButton kind="group" id={g.id} what="this group" />}
        {g.my_role !== "owner" && <BlockButton userId={g.owner_id} back="/groups" label="Block the group's owner" />}
        {g.my_role === "owner" && (
          <form action={deleteGroupAction}>
            <input type="hidden" name="group" value={g.id} />
            <ConfirmButton label="Delete group" confirmLabel="Tap again to delete the group, its posts and chat" className={buttonClass("danger", "sm")} />
          </form>
        )}
      </div>
    </header>
  );
}

function JoinBar({ g, questions, shut }: { g: GroupPage; questions: string[]; shut: boolean }) {
  const hidden = <><input type="hidden" name="group" value={g.id} /><input type="hidden" name="slug" value={g.slug} /></>;
  if (shut) return <p className="text-muted">Only paying members can be in this group. Join the membership first.</p>;
  if (g.my_status === "active") {
    return (
      <div className="flex flex-wrap gap-2">
        <ButtonLink href={`/groups/${g.slug}/chat`} variant="primary" icon="chat">Open group chat</ButtonLink>
        <KeepGroupButton id={g.id} />
        {g.my_role !== "owner" && (
          <form action={leaveGroupAction}>{hidden}<ConfirmButton label="Leave group" confirmLabel="Tap again to leave" className={buttonClass("secondary", "md")} /></form>
        )}
      </div>
    );
  }
  if (g.my_status === "requested") return <p role="status" className="notice">You asked to join. A group admin will say yes or no.</p>;
  if (g.my_status === "invited") {
    return <form action={joinGroupAction}>{hidden}<Button type="submit" variant="primary" icon="check">Accept the invite</Button></form>;
  }
  if (g.join_rule === "open") return <form action={joinGroupAction}>{hidden}<Button type="submit" variant="primary" icon="plus">Join group</Button></form>;
  if (g.join_rule === "ask") return <JoinAsk id={g.id} questions={questions} />;
  return <p className="text-muted">Invite only.</p>;
}

async function Posts({ g, before }: { g: GroupPage; before?: string }) {
  const b = before && !Number.isNaN(Date.parse(before)) ? before : null;
  const [posts, rides, isMuted] = await Promise.all([groupPosts(g.id, b), recentRides(), myMutes()]);
  const now = new Date();
  return (
    <div className="grid gap-4">
      {!b && (
        <Card className="grid gap-3">
          <h2 className="text-[17px]">Post to the group</h2>
          <PostForm groupId={g.id} />
          <ButtonLink href={`/feed/new?group=${g.id}`} size="sm" icon="photo" className="justify-self-start">Add photos, a poll or more</ButtonLink>
          <details>
            <summary className="inline-flex min-h-12 cursor-pointer items-center gap-2 font-semibold"><Icon name="horse" size={20} />Share a ride or your month</summary>
            <div className="mt-2"><RideShareForm rides={rides.rows} groupId={g.id} slug={g.slug} /></div>
          </details>
        </Card>
      )}
      {posts.state === "error" ? <LoadFailed what="the posts" href={`/groups/${g.slug}`} />
        : <GroupPosts group={g.id} slug={g.slug} before={b} older={posts.rows.map((p) => ({ id: p.id, created_at: p.created_at, card: <GroupPostCard post={p} slug={g.slug} now={now} muted={isMuted("member", p.author)} /> }))} />}
    </div>
  );
}

async function Members({ g }: { g: GroupPage }) {
  const admin = g.my_role === "owner" || g.my_role === "admin";
  const [list, badges, answers, isMuted] = await Promise.all([groupMembers(g.id), groupBadges(g.id), admin ? joinAnswers(g.id) : null, myMutes()]);
  const requests = list.rows.filter((m) => m.status === "requested");
  const active = list.rows.filter((m) => m.status === "active");
  const invited = list.rows.filter((m) => m.status === "invited");
  return (
    <div className="grid gap-5">
      {admin && <GroupNumbersCard id={g.id} />}
      {admin && (
        <Card tone="cream" className="grid gap-3">
          <h2 className="text-[17px]">Add people</h2>
          <InviteForm groupId={g.id} slug={g.slug} />
          {g.kind === "ownership" && <InviteOwnersForm groupId={g.id} slug={g.slug} />}
        </Card>
      )}
      {list.state === "error" ? <LoadFailed what="the members" href={`/groups/${g.slug}?show=members`} /> : (
        <>
          {admin && requests.length > 0 && (
            <section aria-labelledby="req-h" className="grid gap-2">
              <h2 id="req-h" className="text-[18px]">Asked to join ({requests.length})</h2>
              <ul className="grid gap-2">{requests.map((m) => <li key={m.user_id}><MemberRow m={m} g={g} admin={admin} muted={isMuted("member", m.user_id)} answers={answers?.get(m.user_id)} /></li>)}</ul>
            </section>
          )}
          <section aria-labelledby="mem-h" className="grid gap-2">
            <h2 id="mem-h" className="text-[18px]">Members ({active.length})</h2>
            <p className="text-[14.5px] text-muted">Being in the same group doesn&rsquo;t open private messages with members under 18. Use the group chat.</p>
            <ul className="grid gap-2">{active.map((m) => <li key={m.user_id}><MemberRow m={m} g={g} admin={admin} muted={isMuted("member", m.user_id)} badge={badges.get(m.user_id)} /></li>)}</ul>
          </section>
          {admin && invited.length > 0 && (
            <section aria-labelledby="inv-h" className="grid gap-2">
              <h2 id="inv-h" className="text-[18px]">Invited ({invited.length})</h2>
              <ul className="grid gap-2">{invited.map((m) => <li key={m.user_id}><MemberRow m={m} g={g} admin={admin} muted={isMuted("member", m.user_id)} /></li>)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

const BADGE = { new: "New here", top: "Posts a lot" } as const;

function MemberRow({ m, g, admin, muted, badge, answers }: { m: GroupMember; g: GroupPage; admin: boolean; muted: boolean; badge?: keyof typeof BADGE; answers?: string[] }) {
  const hidden = <><input type="hidden" name="group" value={g.id} /><input type="hidden" name="slug" value={g.slug} /><input type="hidden" name="user" value={m.user_id} /></>;
  return (
    <div className="grid gap-2 rounded-[16px] border border-line bg-card p-3">
      <div className="flex items-center gap-3">
        <Avatar initials={initials(m.display_name)} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {m.handle ? <Link href={`/members/${m.handle}`}>{m.display_name}</Link> : m.display_name}
            {m.is_me && <span className="font-normal text-muted"> (you)</span>}
          </p>
          <p className="text-[14px] text-muted">{m.role === "owner" ? "Runs the group" : m.role === "admin" ? "Group admin" : m.status === "requested" ? "Asked to join" : m.status === "invited" ? "Invited" : "Member"}</p>
        </div>
        {badge && <Badge>{BADGE[badge]}</Badge>}
        {m.is_young && <YoungBadge />}
      </div>
      {m.request_note && <p className="rounded-[12px] bg-side px-3 py-2 text-[15px] long-text">&ldquo;{m.request_note}&rdquo;</p>}
      {answers && answers.length > 0 && <ol className="grid list-decimal gap-1 rounded-[12px] bg-side py-2 pl-8 pr-3 text-[15px]">{answers.map((a, i) => <li key={i} className="long-text">{a}</li>)}</ol>}
      {!m.is_me && (
        <div className="flex flex-wrap items-start gap-2">
          {m.status === "requested" && admin && (
            <>
              <form action={answerRequestAction}>{hidden}<input type="hidden" name="accept" value="1" /><Button type="submit" size="sm" variant="primary" icon="check">Say yes</Button></form>
              <form action={answerRequestAction}>{hidden}<input type="hidden" name="accept" value="0" /><Button type="submit" size="sm">Say no</Button></form>
            </>
          )}
          {m.can_message && <ButtonLink href={`/messages/new?to=${m.user_id}`} size="sm" icon="envelope">Message</ButtonLink>}
          {admin && m.role !== "owner" && m.status === "active" && g.my_role === "owner" && !m.is_young && (
            <form action={setMemberAction}>{hidden}<input type="hidden" name="action" value={m.role === "admin" ? "member" : "admin"} />
              <Button type="submit" size="sm" variant="ghost">{m.role === "admin" ? "Remove admin" : "Make admin"}</Button></form>
          )}
          {admin && m.role !== "owner" && (
            <form action={setMemberAction}>{hidden}<input type="hidden" name="action" value="remove" />
              <ConfirmButton label="Remove" confirmLabel="Tap again to remove" className={buttonClass("ghost", "sm")} /></form>
          )}
          <ReportButton kind="member" id={m.user_id} what={m.display_name} compact />
          <MuteButton kind="member" id={m.user_id} muted={muted} back={`/groups/${g.slug}`} />
          <BlockButton userId={m.user_id} back={`/groups/${g.slug}`} label="Block" />
        </div>
      )}
    </div>
  );
}

function NotHere({ notOn }: { notOn?: boolean }) {
  return notOn
    ? <EmptyState icon="profiles" title="Groups aren't switched on yet" body="Nothing was lost. Try again later." action={{ label: "Back to groups", href: "/groups" }} />
    : <EmptyState icon="profiles" title="This group isn't here" body="It may have been removed, or it's hidden and you're not in it." action={{ label: "Find groups", href: "/groups?show=find" }} />;
}

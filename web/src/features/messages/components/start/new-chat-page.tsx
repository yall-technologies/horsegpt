import Link from "next/link";
import { Button, EmptyState, Icon, PageHeader, buttonClass } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { LoadFailed } from "@/components/social/states";
import { findRecipient, searchMembers } from "@/lib/data/messages";
import { listFollows } from "@/lib/data/social";
import { isUuid, messageBlockedReason } from "@/lib/social-core";
import { openPageChat } from "../../actions/open-page-chat";
import { ICON, QUERY_MAX, SEARCH_MIN } from "../../config/ui";
import { PARENT_OFF_TEXT } from "../../domain/error-text";
import { pageToWriteTo } from "../../services/find-page";
import { chatRules } from "../../services/rules";
import { PersonList } from "./person-list";
import { StartForm } from "./start-form";

type Search = { q?: string; to?: string; member?: string; profile?: string; note?: string };
const KNOWN = 20;

export async function NewChatPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const slug = sp.profile?.slice(0, QUERY_MAX);
  const by = { userId: isUuid(sp.to) ? sp.to : undefined, memberNo: sp.member, profileSlug: slug };
  if (!by.userId && !by.memberNo && !slug) return <Find q={(sp.q ?? "").trim().slice(0, QUERY_MAX)} note={sp.note} />;
  const [to, page, rules] = await Promise.all([findRecipient(by), pageToWriteTo(slug), chatRules()]);
  if (!to) return <EmptyState icon="user" title="That member isn't here" body="They may have left, or their page is private." action={{ label: "Find someone else", href: "/messages/new" }} />;
  const stop = to.can_message === "parent_off" ? PARENT_OFF_TEXT : messageBlockedReason(to.can_message, to.display_name);
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="New message" />
      {page ? (
        <form action={openPageChat} className="flex flex-wrap items-center gap-3 rounded-[16px] border border-line bg-side p-4">
          <input type="hidden" name="page" value={page.id} />
          <p className="min-w-52 flex-1">Asking about {page.name} itself? Write to the page, and it keeps the chat under Pages.</p>
          <Button type="submit" size="sm">Write to the page</Button>
        </form>
      ) : null}
      <div className="flex items-center gap-3 rounded-[16px] border border-line bg-card p-4">
        <p className="min-w-0 flex-1 font-semibold">To: {to.display_name}</p>
        <Link href="/messages/new" className="inline-flex min-h-11 items-center font-semibold">Change</Link>
      </div>
      {stop ? <p role="status" className="notice">{stop}</p> : <StartForm to={to.user_id} name={to.display_name} max={rules.length} />}
    </div>
  );
}

async function Find({ q, note }: { q: string; note?: string }) {
  const me = await getMe();
  const found = q.length >= SEARCH_MIN ? await searchMembers(q) : null;
  const known = !found && me ? (await listFollows(me.userId, "following")).rows.filter((f) => f.kind === "member").slice(0, KNOWN) : [];
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="New message" sub="Find a rider, trainer, farm or business by name or @handle." />
      {note ? <p role="alert" className="error-box">{note}</p> : null}
      <form role="search" action="/messages/new" className="flex gap-2">
        <label htmlFor="q" className="sr-only">Name or @handle</label>
        <input id="q" name="q" type="search" defaultValue={q} placeholder="Name or @handle" className="input min-h-12 min-w-0 flex-1" />
        <Button type="submit" variant="primary">Search</Button>
      </form>
      <Link href="/messages/new/group" className={buttonClass("secondary", "md", "justify-self-start")}><Icon name="profiles" size={ICON.big} />New group chat</Link>
      {found?.state === "error" ? <LoadFailed what="the search" href="/messages/new" />
        : found ? (found.rows.length ? <PersonList label="Members found" people={found.rows.map((p) => ({ id: p.user_id, title: p.display_name, sub: p.context ?? undefined }))} /> : <EmptyState title="No one found" body="Check the spelling, or try their @handle." />)
        : known.length ? <section className="grid gap-2"><h2 className="text-[19px]">People you follow</h2><PersonList label="People you follow" people={known.map((p) => ({ id: p.id, title: p.name ?? "Member" }))} /></section>
        : <p className="text-muted">Type at least 2 letters.</p>}
    </div>
  );
}

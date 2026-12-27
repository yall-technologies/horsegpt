import Link from "next/link";
import { ButtonLink, EmptyState, Icon, PageHeader } from "@core/ui";
import { ReportSheet } from "@/components/social/report-sheet";
import { memberHandle } from "@/lib/data/handles";
import { isUuid } from "@/lib/social-core";
import { BlockButton } from "@features/trust-safety";
import { AVATAR, ICON } from "../../config/ui";
import { aboutLink } from "../../domain/links";
import { chatHead } from "../../services/chat-head";
import { chatMessages } from "../../services/chat-messages";
import { chatPeople } from "../../services/people";
import { chatRules } from "../../services/rules";
import { Files } from "../message/files";
import { Face } from "../parts/face";
import { ChatChoices } from "./chat-choices";
import { PeopleList } from "./people-list";

const ABOUT = { direct: "See their profile", page: "See the page", group: "See the group", barn: "See the barn" } as const;

/** What one chat holds and how it behaves: people, photos, alerts, name, archive and safety. */
export async function ChatInfoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { head } = isUuid(id) ? await chatHead(id) : { head: null };
  if (!head) return <EmptyState icon="chat" title="This conversation isn't here" body="It may have been removed, or you aren't in it." action={{ label: "All messages", href: "/messages" }} />;
  const two = head.kind === "direct" || head.kind === "page";
  const rules = await chatRules();
  const [files, people, handle] = await Promise.all([chatMessages(id, { limit: rules.shown, only: "files", cover: head.covers_contacts }), two ? [] : chatPeople(id), head.kind === "direct" ? memberHandle(head.other_id) : null]);
  const about = aboutLink(head, handle);
  const all = files.list.flatMap((m) => m.attachments).reverse();
  return (
    <div className="mx-auto grid max-w-[680px] gap-6">
      <div>
        <Link href={`/messages/${id}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={ICON.normal} />Back to the chat</Link>
        <div className="flex items-center gap-3"><Face title={head.title} kind={head.kind} photo={head.photo} size={AVATAR.row} /><PageHeader title={head.title} /></div>
        {about ? <ButtonLink href={about} size="sm">{ABOUT[head.kind]}</ButtonLink> : null}
      </div>
      <ChatChoices head={head} canMute={rules.mute} />
      {two ? null : <PeopleList people={people} />}
      <section aria-labelledby="files" className="grid gap-2">
        <h2 id="files" className="text-[19px]">Photos and files</h2>
        {all.length ? <div className="grid gap-2"><Files files={all} /></div> : <p className="text-muted">Nothing shared here yet.</p>}
      </section>
      {two && head.other_id ? (
        <section aria-labelledby="safe" className="grid justify-items-start gap-2 border-t border-line pt-4">
          <h2 id="safe" className="text-[19px]">Safety</h2>
          {head.blocked ? null : <ReportSheet kind="member" id={head.other_id} what={head.title} />}
          <BlockButton userId={head.other_id} back={`/messages/${id}/info`} blocked={head.blocked} />
        </section>
      ) : null}
    </div>
  );
}

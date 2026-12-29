import Link from "next/link";
import { ButtonLink, Icon } from "@core/ui";
import { AVATAR, ICON } from "../../config/ui";
import type { ChatHead } from "../../domain/types";
import { aboutLink } from "../../domain/links";
import { Face } from "../parts/face";

const SUB = {
  direct: () => "Private message",
  page: (h: ChatHead) => (h.my_page ? `Writing to your page ${h.page_name ?? ""}` : "Business page"),
  group: (h: ChatHead) => `Group chat, ${h.people} ${h.people === 1 ? "member" : "members"}`,
  barn: (h: ChatHead) => `Barn team chat, ${h.people} ${h.people === 1 ? "person" : "people"}`,
};

export function ChatHeader({ head, handle, home, cash = false }: { head: ChatHead; handle: string | null; home: string; cash?: boolean }) {
  const about = aboutLink(head, handle);
  return (
    <header className="sticky top-0 z-10 -mx-4 border-b border-line bg-main px-4 py-2 md:mx-0 md:rounded-t-[16px] md:border md:bg-card">
      <div className="flex items-center gap-2">
        <Link href={home} aria-label={home === "/messages" ? "All messages" : "Back to the group"} className="-ml-2 grid h-12 w-10 shrink-0 place-items-center rounded-[10px] text-ink hover:bg-soft"><Icon name="chevronLeft" size={ICON.big} /></Link>
        <Face title={head.title} kind={head.kind} photo={head.photo} size={AVATAR.head} />
        <div className="grid min-w-0 flex-1">
          <h1 className="truncate text-[18px] md:text-[20px]">{about ? <Link href={about} className="text-ink no-underline hover:underline">{head.title}</Link> : head.title}</h1>
          <p className="truncate text-[14px] text-muted">{head.active_now ? "Active now" : SUB[head.kind](head)}{head.alerts === "muted" || head.alerts === "none" ? " · Muted" : ""}</p>
        </div>
        {cash && handle && !head.blocked && <ButtonLink href={`/wallet/request?${new URLSearchParams({ to: handle })}`} variant="ghost" size="icon" icon="wallet" aria-label="Ask for money" />}
        <ButtonLink href={`/messages/${head.chat}/info`} variant="ghost" size="icon" icon="settings" aria-label="Chat details" />
      </div>
    </header>
  );
}

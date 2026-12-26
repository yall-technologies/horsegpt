import Link from "next/link";
import { EmptyState, ErrorState } from "@core/ui";
import { childChats } from "../../services/child-chats";
import { childRules } from "../../services/child-rules";
import { LocalTime } from "../parts/local-time";
import { ChildRulesForm } from "./child-rules-form";

const KIND = { direct: "Private chat", page: "Business page", group: "Group chat", barn: "Barn team chat" } as const;

/** Every chat a child is in, for their linked parent, and what the parent allows. */
export async function ChildChats({ teen, name }: { teen: string; name: string }) {
  const [chats, rules] = await Promise.all([childChats(teen), childRules(teen)]);
  return (
    <section aria-labelledby="msgs" className="mb-6 grid gap-3">
      <h2 id="msgs">Messages</h2>
      {rules ? <ChildRulesForm teen={teen} name={name} rules={rules} /> : null}
      {chats.state === "error" ? <ErrorState title="Messages didn't load" body="Reload the page to try again." /> : chats.rows.length === 0 ? <EmptyState icon="chat" title="No messages yet" /> : (
        <ul className="grid gap-2">
          {chats.rows.map((c) => (
            <li key={c.chat}>
              <Link href={`/parent/${teen}/messages/${c.chat}`} className="grid min-h-14 gap-x-3 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-soft sm:flex sm:items-center">
                <span className="grid min-w-0 flex-1"><span className="truncate font-semibold">{c.kind === "direct" ? `With ${c.title}` : c.title}</span><span className="text-[14px] text-muted">{KIND[c.kind]}{c.left_at ? <>, no longer in it since <LocalTime iso={c.left_at} show="due" /></> : null}</span></span>
                <span className="text-[14px] text-muted tabular-nums">{c.messages} {c.messages === 1 ? "message" : "messages"}{c.last_at ? <>, last <LocalTime iso={c.last_at} show="due" /></> : null}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

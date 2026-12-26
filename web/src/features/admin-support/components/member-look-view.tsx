import type { ReactNode } from "react";
import { STORE } from "@features/catalog";
import { Card } from "@core/ui";
import { AUDIENCE_WORD, EMAIL_WORD, UPLOAD_WORD, appId, plain, type MemberLookData } from "../domain/member-look-words";
import { StatusBadge, day, num, when } from "./bits";

const APP_NAMES: Partial<Record<string, { storeName: string }>> = STORE;

function Block({ title, empty, rows }: { title: string; empty: string; rows: { key: string; body: ReactNode }[] }) {
  return (
    <Card className="grid content-start gap-2 text-[15px]">
      <h3 className="text-[17px]">{title}</h3>
      {rows.length === 0 ? <p className="text-muted">{empty}</p> : (
        <ul className="grid gap-2">
          {rows.map((r) => <li key={r.key} className="border-t border-line pt-2 long-text">{r.body}</li>)}
        </ul>
      )}
    </Card>
  );
}

/** Read only: what the member's own screens hold. No messages, no papers. */
export function LookView({ look }: { look: MemberLookData }) {
  const m = look.member;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Card className="grid content-start gap-1 text-[15px]">
        <h3 className="text-[17px]">{m.name}, member #{m.no}</h3>
        <p><StatusBadge status={m.status} /></p>
        <p>Plan: {m.plan ? plain(m.plan) : "No plan"}</p>
        <p>Questions used today: {num(m.questions_today)}</p>
        <p>Lives in: {[m.city, m.state].filter(Boolean).join(", ") || "Not given"}</p>
        <p>Roles: {m.roles?.length ? m.roles.map(plain).join(", ") : "Not given"}</p>
        <p>Joined {day(m.joined)}. {m.setup_done ? "Setup is finished." : "Setup is not finished."}</p>
      </Card>
      <Block title="Horses" empty="They have no horses." rows={look.horses.map((h) => ({ key: h.id, body: (
        <>{h.name}{h.barn_name ? ` (${h.barn_name})` : ""}. {AUDIENCE_WORD[h.seen_by] ?? plain(h.seen_by)}.{h.hidden && " Hidden by staff."}</>
      ) }))} />
      <Block title="Pages" empty="They have no pages." rows={look.pages.map((p) => ({ key: p.slug, body: <>{p.name}{p.hidden && ". Hidden by staff."}</> }))} />
      <Block title="Latest uploads" empty="They have not uploaded anything." rows={look.uploads.map((u, i) => ({ key: `${u.at}-${i}`, body: (
        <>{u.kind ? plain(u.kind) : "Kind not known"}: {UPLOAD_WORD[u.status] ?? plain(u.status)}. {when(u.at)}</>
      ) }))} />
      <Block title="Latest notices (kind and time only)" empty="They have no notices." rows={look.notices.map((n, i) => ({ key: `${n.at}-${i}`, body: (
        <>{plain(n.category)}, {when(n.at)}. {n.read ? "Read" : "Not read"}. {EMAIL_WORD[n.email] ?? "No email"}.</>
      ) }))} />
      <Block title="Support tickets" empty="They have not written to support." rows={look.tickets.map((t) => ({ key: t.id, body: (
        <span className="flex flex-wrap items-center gap-2"><StatusBadge status={t.status} /><span className="long-text">{t.subject || "No subject"}</span><span className="text-muted">{day(t.at)}</span></span>
      ) }))} />
      <Block title="Apps switched off" empty="No apps are switched off." rows={look.switched_off.map((k) => ({
        key: k, body: APP_NAMES[appId(k)]?.storeName ?? plain(appId(k)),
      }))} />
    </div>
  );
}

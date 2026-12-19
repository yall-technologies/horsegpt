import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { comeBackReads } from "../services/come-back-reads";
import { comeBackAction } from "../actions/come-back-action";

export const yearRecapMetadata: Metadata = { title: "Your year in Messages" };

// /messages/recap: my year in counts only (messages, voice and call minutes, chats, top chats, reactions and horses
// shared most). Never any message text. Built when I tap, only for me.
export async function YearRecapPage() {
  const year = new Date().getFullYear();
  const { recap } = await comeBackReads({ recap: year });
  const stat = (label: string, n: number) => <div className="grid rounded-[14px] border border-line bg-card p-3"><span className="num text-[26px] font-bold">{n}</span><span className="text-muted">{label}</span></div>;
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <Link href="/messages/settings" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Message settings</Link>
      <h1 className="text-[24px]">Your {year} in Messages</h1>
      <form action={comeBackAction}><input type="hidden" name="tool" value="recap_build" /><input type="hidden" name="year" value={year} />
        <button type="submit" className="btn btn-primary min-h-12">{recap ? "Update my recap" : "Make my recap"}</button></form>
      {!recap ? <EmptyState icon="calendar" title="No recap yet" body="Make it now. It counts your messages, calls and chats, never what anyone wrote." /> : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {stat("messages sent", recap.messages_sent)}{stat("chats", recap.chats)}{stat("voice minutes", recap.voice_minutes)}{stat("call minutes", recap.call_minutes)}
          </div>
          {recap.top_chats.length > 0 && <section aria-label="Top chats" className="grid gap-1"><h2 className="text-[18px]">Top chats</h2>
            <ol className="grid gap-1">{recap.top_chats.map((c) => <li key={c.thread_id}><Link href={`/messages/${c.thread_id}`} className="inline-flex min-h-11 items-center gap-2">{c.name ?? "A chat"} <span className="num text-muted">{c.count}</span></Link></li>)}</ol></section>}
          {recap.top_reactions.length > 0 && <section aria-label="Top reactions" className="grid gap-1"><h2 className="text-[18px]">Reactions you used most</h2>
            <p className="flex flex-wrap gap-3">{recap.top_reactions.map((r) => <span key={r.emoji}>{r.emoji} <span className="num text-muted">{r.count}</span></span>)}</p></section>}
          {recap.top_horses.length > 0 && <section aria-label="Horses shared most" className="grid gap-1"><h2 className="text-[18px]">Horses you shared most</h2>
            <ol className="grid gap-1">{recap.top_horses.map((h) => <li key={h.animal_id}><Link href={`/horses/${h.animal_id}`} className="inline-flex min-h-11 items-center gap-2">{h.name ?? "A horse"} <span className="num text-muted">{h.count}</span></Link></li>)}</ol></section>}
        </>
      )}
    </div>
  );
}

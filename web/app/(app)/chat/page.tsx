import type { Metadata } from "next";
import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { ChatBox } from "@/components/chat-box";

export const metadata: Metadata = { title: "Chat" };

export default async function ChatHome() {
  const sb = await supabaseServer();
  const { data: chats, error } = await sb.rpc("chat_list");
  const list = (chats ?? []) as { id: string; title: string; updated_at: string }[];
  return (
    <div className="grid gap-6 md:grid-cols-[1fr_16rem]">
      <section className="grid gap-3 content-start">
        <h1>Ask HorseGPT</h1>
        <ChatBox conversationId={null} initial={[]} />
      </section>
      <aside aria-labelledby="your-chats" className="grid gap-2 content-start">
        <h2 id="your-chats" className="text-lg">Your chats</h2>
        {error ? (
          <p className="error-box">Your chats didn’t load. Reload the page to try again.</p>
        ) : list.length === 0 ? (
          <p className="text-muted">No chats yet. Your questions are saved here, and only you can see them.</p>
        ) : (
          <ul className="grid gap-1">
            {list.map((c) => (
              <li key={c.id}>
                <Link href={`/chat/${c.id}`} className="flex min-h-11 items-center long-text">{c.title}</Link>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

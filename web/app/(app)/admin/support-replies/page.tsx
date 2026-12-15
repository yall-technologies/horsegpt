import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { AdminNav } from "@/components/admin-nav";
import { CopyButton } from "@/components/copy-button";
import { EmptyState, ErrorBox } from "@/components/states";

export const metadata: Metadata = { title: "Support replies" };

type Reply = { id: string; topic: string; title: string; body: string };

export default async function SupportReplies() {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const sb = await supabaseServer();
  const { data, error } = await sb.from("support_replies").select("id,topic,title,body").order("sort").order("title");
  const rows = (data ?? []) as Reply[];
  return (
    <div className="grid gap-6">
      <h1>Support replies (admin)</h1>
      <AdminNav current="/admin/support-replies" />
      <p className="text-muted">Ready-made answers for emails to support@horsegpt.com. Copy one, paste it into your reply, and change anything that doesn&rsquo;t fit.</p>
      {error ? <ErrorBox title="Replies didn't load" body="Reload the page to try again." /> :
        rows.length === 0 ? <EmptyState title="No replies yet" body="Ready-made replies show up here." /> : (
        <ul className="grid gap-3">
          {rows.map((r) => (
            <li key={r.id} className="panel p-4 grid gap-2">
              <h2 className="text-lg">{r.title}</h2>
              <p className="whitespace-pre-wrap long-text">{r.body}</p>
              <CopyButton text={r.body} label={`Copy the "${r.title}" reply`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

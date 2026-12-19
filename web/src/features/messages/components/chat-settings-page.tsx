import Link from "next/link";
import type { Metadata } from "next";
import { Icon } from "@core/ui";
import { chatPrefs } from "../services/chat-prefs";
import { chatPrefsAction } from "../actions/chat-prefs-action";

export const chatSettingsMetadata: Metadata = { title: "Message settings" };

// /messages/settings: what the people I chat with see about me.
export async function ChatSettingsPage() {
  const p = await chatPrefs();
  const box = "flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border border-line bg-card px-4";
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All messages</Link>
      <h1 className="text-[24px]">Message settings</h1>
      <form action={chatPrefsAction} className="grid gap-2">
        <label className={box}><input type="checkbox" name="typing" defaultChecked={p.showTyping} className="h-5 w-5" />Show when I&rsquo;m typing</label>
        <label className={box}><input type="checkbox" name="online" defaultChecked={p.showOnline} className="h-5 w-5" />Show when I&rsquo;m online in a conversation</label>
        <p className="text-[14.5px] text-muted">When you hide these, you still see other people&rsquo;s.</p>
        <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Save</button>
      </form>
    </div>
  );
}

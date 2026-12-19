"use client";
import { useState } from "react";
import { CAP_NAME, CAP_REF, CAP_WORD } from "../config/caps";

const EXTRA = ["poll_question", "poll_options", "poll_multi", "quote_of", "draft", "alt_text", "share_with", "actor_page_id", "sponsor", "listing_ref", "listing_label"] as const;
// The composer copies these named fields into the post it sends (see compose-form submit).
export const copyExtras = (from: HTMLFormElement, to: FormData) => {
  const f = new FormData(from);
  for (const k of EXTRA) { const v = f.get(k); if (typeof v === "string" && v) to.set(k, v); }
};

// Under the post box: a poll, a description for people who can't see the photos, save as a draft, and the quoted post.
export type ShareList = { id: string; name: string };
export function ComposeExtras({ quote, polls, lists, pages = [], fans = false }: { quote: string | null; polls: boolean; lists: ShareList[]; pages?: ShareList[]; fans?: boolean }) {
  const [poll, setPoll] = useState(false);
  const [earn, setEarn] = useState(false);
  return (
    <div className="grid gap-3">
      {quote && <><input type="hidden" name="quote_of" value={quote} /><p className="text-[14.5px] text-muted">Reposting with your note. The original shows under it.</p></>}
      {polls && (poll ? (
        <fieldset className="grid gap-2 rounded-[14px] border border-line p-3">
          <legend className="px-1 font-semibold">Poll</legend>
          <label className="grid gap-1 text-[14.5px]"><span>Question</span><input name="poll_question" maxLength={200} className="input" /></label>
          <label className="grid gap-1 text-[14.5px]"><span>Choices, one per line (2 to 10)</span><textarea name="poll_options" rows={4} className="input" /></label>
          <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="poll_multi" value="1" className="size-5 accent-teal" />People can pick more than one</label>
        </fieldset>
      ) : <button type="button" onClick={() => setPoll(true)} className="justify-self-start font-semibold underline">Add a poll</button>)}
      {pages.length > 0 && (
        <label className="grid gap-1 text-[14.5px]"><span className="font-semibold">Post as</span>
          <select name="actor_page_id" defaultValue="" className="input min-h-12">
            <option value="">Me</option>
            {pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
      )}
      <label className="grid gap-1 text-[14.5px]"><span className="font-semibold">Narrow it to</span>
        <select name="share_with" defaultValue="" className="input min-h-12">
          <option value="">No one extra: who you picked above</option>
          <option value="friends">Friends only</option>
          {fans && <option value="fans">My Fan Club only</option>}
          {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select></label>
      {earn ? (
        <fieldset className="grid gap-2 rounded-[14px] border border-line p-3">
          <legend className="px-1 font-semibold">Partnership and links</legend>
          <label className="grid gap-1 text-[14.5px]"><span>Paid partnership with (sponsor name)</span><input name="sponsor" maxLength={CAP_NAME} className="input min-h-12" /></label>
          <label className="grid gap-1 text-[14.5px]"><span>Marketplace listing</span><input name="listing_ref" maxLength={CAP_REF} className="input min-h-12" /></label>
          <label className="grid gap-1 text-[14.5px]"><span>Link label</span><input name="listing_label" maxLength={CAP_WORD} className="input min-h-12" /></label>
        </fieldset>
      ) : <button type="button" onClick={() => setEarn(true)} className="justify-self-start font-semibold underline">Add a paid partnership label or Marketplace link</button>}
      <label className="grid gap-1 text-[14.5px]"><span className="font-semibold">Describe the photos (optional)</span>
        <input name="alt_text" maxLength={1000} className="input" placeholder="For people using a screen reader" /></label>
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="draft" value="1" className="size-5 accent-teal" />Save as a draft (only you see it)</label>
    </div>
  );
}

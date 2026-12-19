import Link from "next/link";
import { Icon } from "@core/ui";
import type { KeepBits } from "./keep-data";
import { KeepTap } from "./keep-forms";

// Under a post: Made with AI label, readers' context notes that passed rating, and Save (W43).
export function KeepBar({ postId, bits }: { postId: string; bits: KeepBits }) {
  return (
    <div className="grid gap-2">
      {bits.ai_label && <p className="text-[14px] font-semibold text-muted">{bits.ai_label === "ai_edited" ? "Edited with AI" : "Made with AI"}</p>}
      {bits.notes.map((n) => (
        <aside key={n.note_id} aria-label="Readers added context" className="grid gap-1 rounded-[14px] border border-line bg-side p-3">
          <p className="flex items-center gap-2 text-[14.5px] font-semibold"><Icon name="help" size={18} />Readers added context</p>
          <p className="long-text">{n.body}</p>
          {n.source_url && <Link href={n.source_url} target="_blank" rel="noopener noreferrer" className="text-[14.5px] font-semibold">Source</Link>}
        </aside>
      ))}
      <div><KeepTap what={bits.saved ? "unsave" : "save"} hidden={{ post: postId }} label={bits.saved ? "Saved" : "Save"} pressed={bits.saved} /></div>
    </div>
  );
}

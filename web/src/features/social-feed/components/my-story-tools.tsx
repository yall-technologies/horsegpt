import Link from "next/link";
import type { FeedPost } from "@/lib/social-card";
import { buttonClass } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { postDo } from "../actions/post-do";
import { setHighlight } from "../actions/set-highlight";
import { storyViewers } from "../data/stories";
import { QuickForm } from "./quick-form";

/** Under my own story: who looked, keeping it past its day, and taking it down. */
export async function MyStoryTools({ story }: { story: FeedPost }) {
  const viewers = await storyViewers(story.id);
  return (
    <div className="grid gap-3">
      <details open={viewers.length > 0}>
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Seen by {viewers.length}</summary>
        {viewers.length === 0 ? <p className="text-muted">Nobody has opened it yet.</p> : (
          <ul className="grid max-h-60 gap-1 overflow-y-auto">{viewers.map((v) => <li key={v.user_id} className="flex min-h-11 items-center">{v.handle ? <Link href={`/members/${v.handle}`} className="font-semibold">{v.name}</Link> : v.name}</li>)}</ul>
        )}
      </details>
      <QuickForm action={setHighlight} hidden={{ post: story.id }}>
        <label htmlFor="highlight" className="font-semibold">Keep it on my page, in a highlight</label>
        <div className="flex gap-2">
          <input id="highlight" name="name" maxLength={40} defaultValue={story.highlight ?? ""} placeholder="Summer runs" className="input min-h-12 min-w-0 flex-1" />
          <button type="submit" className={buttonClass("secondary", "sm")}>Save</button>
        </div>
        <p className="text-[14.5px] text-muted">Empty the box to take it out.</p>
      </QuickForm>
      <QuickForm action={postDo} hidden={{ post: story.id, what: "delete", leave: "1" }}><ConfirmButton label="Delete this story" confirmLabel="Tap again to delete the story" className={buttonClass("danger", "sm")} /></QuickForm>
    </div>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import type { FeedPost } from "@/lib/social-card";
import { ConfirmButton } from "@core/ui/confirm-button";
import { cx } from "@core/ui/cx";
import { Icon, type IconName } from "@core/ui/icons";
import { setChoice } from "../actions/set-choice";
import { keepPost } from "../actions/keep-post";
import { postDo } from "../actions/post-do";
import { MenuBox } from "./menu-box";
import { QuickForm } from "./quick-form";

const ROW = "flex min-h-12 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[15.5px] font-semibold text-ink no-underline hover:bg-soft hover:text-ink";
const Row = ({ icon, children }: { icon: IconName; children: ReactNode }) => <><Icon name={icon} size={18} className="shrink-0 text-muted" />{children}</>;

function Do({ post, what, icon, children, leave }: { post: string; what: string; icon: IconName; children: ReactNode; leave?: boolean }) {
  return <QuickForm action={postDo} hidden={{ post, what, leave: leave ? "1" : undefined }}><button type="submit" className={ROW}><Row icon={icon}>{children}</Row></button></QuickForm>;
}
function Choose({ choice, kind, target, said, icon, children }: { choice: string; kind: string; target: string; said: string; icon: IconName; children: ReactNode }) {
  return <QuickForm action={setChoice} hidden={{ choice, kind, target, said }}><button type="submit" className={ROW}><Row icon={icon}>{children}</Row></button></QuickForm>;
}

/** What can be made from a post, and where it can be put. */
function UseIt({ post }: { post: FeedPost }) {
  const video = post.media.some((m) => m.kind === "video") || post.more.file?.kind === "video", open = !post.more.no_remix && (post.mine || (post.audience === "everyone" && !post.more.members_only));
  return (
    <>
      <Link href={`/feed/${post.id}/keep`} className={ROW}><Row icon="book">Put in a shared folder{post.mine ? ", series or podcast" : ""}</Row></Link>
      {open && video && <Link href={`/feed/new?beside=${post.id}`} className={ROW}><Row icon="video">Put my video beside it</Row></Link>}
      {open && video && <Link href={`/feed/${post.id}/beside`} className={ROW}><Row icon="play">Videos put beside it</Row></Link>}
      {open && post.more.sound_path && <Link href={`/feed/new?sound=${post.more.sound_of?.id ?? post.id}`} className={ROW}><Row icon="speaker">Use this sound</Row></Link>}
    </>
  );
}

function MyChoices({ post, full }: { post: FeedPost; full?: boolean }) {
  return (
    <>
      <Link href={`/feed/new?edit=${post.id}`} className={ROW}><Row icon="pencil">Edit</Row></Link>
      {post.state === "live" && !(post.group && !post.group.admin) && <Do post={post.id} what={post.pinned ? "unpin" : "pin"} icon="pin">{post.pinned ? "Unpin" : `Pin to the top of ${post.group ? "the group" : post.page ? "the page" : "my page"}`}</Do>}
      {post.state === "live" && <Do post={post.id} what="archive" icon="eyeOff" leave={full}>Archive, so only I see it</Do>}
      <QuickForm action={postDo} hidden={{ post: post.id, what: "delete", leave: full ? "1" : undefined }}>
        <ConfirmButton label="Delete this post" confirmLabel="Tap again to delete the post" className={cx(ROW, "text-error hover:text-error")} />
      </QuickForm>
    </>
  );
}

function TheirChoices({ post }: { post: FeedPost }) {
  const name = post.author_name, page = post.page?.id, who = page ?? post.author_id, kind = page ? "profile" : "member";
  return (
    <>
      <Choose choice="not_for_me" kind="post" target={post.id} said="Hidden. We'll show fewer like it." icon="thumbDown">Not for me</Choose>
      {!post.nameless && <Choose choice="snooze" kind={kind} target={who} said={`You won't see ${name} for a while.`} icon="clock">Take a break from {name}</Choose>}
      {!page && !post.nameless && <Choose choice="hide" kind="member" target={who} said={`${name} won't show up any more.`} icon="eyeOff">Stop showing me {name}</Choose>}
      {!page && !post.nameless && <Choose choice="restrict" kind="member" target={who} said={`Only ${name} and you see what they comment on your posts.`} icon="shield">Limit {name}&rsquo;s comments on my posts</Choose>}
      {post.topics.map((t) => <Choose key={t} choice="less_topic" kind="topic" target={t} said={`You'll see less of #${t}.`} icon="filter">See less of #{t}</Choose>)}
    </>
  );
}

function GroupChoices({ post }: { post: FeedPost }) {
  return post.state === "waiting" ? (
    <><Do post={post.id} what="approve" icon="check">Put it up</Do><Do post={post.id} what="refuse" icon="close">Send it back</Do></>
  ) : (
    <><Do post={post.id} what={post.pinned ? "unpin" : "pin"} icon="pin">{post.pinned ? "Unpin" : "Pin to the top of the group"}</Do><Do post={post.id} what="remove" icon="trash">Take it out of the group</Do></>
  );
}

/** Everything else that can be done with a post, by who is looking at it. */
export function PostMenu({ post, full }: { post: FeedPost; full?: boolean }) {
  return (
    <MenuBox label={`More about ${post.mine ? "my" : `${post.author_name}'s`} post`}>
      {post.mine ? <MyChoices post={post} full={full} /> : <TheirChoices post={post} />}
      {!post.mine && post.group?.admin && <GroupChoices post={post} />}
      {post.state === "live" && post.kind === "post" && <UseIt post={post} />}
      {post.state === "live" && (
        <QuickForm action={keepPost} hidden={{ post: post.id }} className="border-t border-line p-2">
          <label htmlFor={`folder-${post.id}`} className="text-[14.5px] font-semibold">Save to a folder</label>
          <div className="flex gap-2">
            <input id={`folder-${post.id}`} name="folder" maxLength={40} defaultValue={post.saved ?? ""} placeholder="Barn ideas" className="input min-h-12 min-w-0 flex-1" />
            <button type="submit" className="min-h-12 rounded-[12px] border-[1.5px] border-line px-4 font-semibold">Save</button>
          </div>
        </QuickForm>
      )}
      <Link href="/feed/settings" className={ROW}><Row icon="settings">Feed settings</Row></Link>
    </MenuBox>
  );
}

import { videoLink } from "@/lib/event-media";
import type { FeedPost } from "@/lib/social-card";
import type { Live } from "@/lib/social-more";
import { Badge } from "@core/ui/badge";
import { buttonClass, ButtonLink } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Icon } from "@core/ui/icons";
import { liveDo } from "../actions/live-do";
import { postPart } from "../actions/post-part";
import { canTalk, isHost, LIVE_KIND } from "../domain/live";
import { moreSwitches } from "../data/more-switches";
import { LiveGuests } from "./live-guests";
import { LiveRefresh } from "./live-refresh";
import { LocalTime } from "./local-time";
import { PhoneLive } from "./phone-live";
import { QuickForm } from "./quick-form";
import { WatchLive } from "./watch-live";

function Player({ live, title }: { live: Live; title: string }) {
  const v = live.link ? videoLink(live.link) : null;
  if (!v) return null;
  return (
    <>
      {v.embedUrl && live.state !== "soon" && <div className="aspect-video overflow-hidden rounded-[14px] bg-ink"><iframe src={v.embedUrl} title={title} loading="lazy" allowFullScreen allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" className="h-full w-full" /></div>}
      {live.state !== "soon" && <a href={v.watchUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center font-semibold">{live.state === "ended" ? "Watch it on" : v.embedUrl ? "Open on" : "Watch on"} {v.label}</a>}
    </>
  );
}

/** A live on its post: when it is, how to watch, and for its host the way to run it. */
export async function LiveBox({ post, live, full }: { post: FeedPost; live: Live; full?: boolean }) {
  const { phone } = await moreSwitches(), host = isHost(live), title = `${LIVE_KIND[live.kind]} from ${post.author_name}`;
  const part = (what: string, label: string, primary = false) => <QuickForm action={postPart} hidden={{ post: post.id, what }}><button type="submit" className={buttonClass(primary ? "primary" : "secondary", "sm")}>{label}</button></QuickForm>;
  const streams = live.talking.filter((t) => t.watch && !t.me);
  return (
    <section aria-label={title} className="grid gap-3 rounded-[14px] border border-line bg-side p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        {live.state === "live" ? <Badge tone="danger"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-error" />Live now</Badge> : <Badge>{live.state === "soon" ? "Coming up" : "Ended"}</Badge>}
        <span className="font-semibold">{LIVE_KIND[live.kind]}</span>
        {live.state === "soon" && <span className="text-muted">Starts <LocalTime at={live.starts_at} /></span>}
        {live.state === "live" && live.watching > 0 && <span className="num text-muted">{live.watching} here now</span>}
      </div>
      <Player live={live} title={title} />
      {full && live.state === "live" && streams.map((t, i) => <WatchLive key={i} url={t.watch ?? ""} name={t.name} soundOnly={live.kind === "sound"} />)}
      {live.talking.length > 1 && <p>With {live.talking.map((t) => t.name).join(", ")}</p>}
      {live.my_said === "asked" && <div className="grid gap-2"><p className="font-semibold">{post.author_name} asked you to {live.my_part === "moderator" ? "help with the chat" : "talk on this live"}.</p><div className="flex gap-2">{part("yes", "Yes", true)}{part("no", "No thanks")}</div></div>}
      {live.state === "soon" && !host && part(live.reminded ? "unremind" : "remind", live.reminded ? "Reminder is on" : "Remind me")}
      {live.state === "live" && !full && <ButtonLink href={`/feed/${post.id}`} variant="primary" size="sm" icon="play" className="justify-self-start">Join</ButtonLink>}
      {full && phone && live.state !== "ended" && !live.link && canTalk(live) && <PhoneLive post={post.id} page={post.page?.id} soundOnly={live.kind === "sound"} host={host} started={live.state === "live"} />}
      {full && phone && !live.link && live.state === "ended" && !post.more.file && host && <p className="text-[15px] text-muted">Keep this page open until the replay is sent.</p>}
      {full && host && live.state === "soon" && (live.link || !phone) && <QuickForm action={liveDo} hidden={{ post: post.id, what: "start" }}><button type="submit" className={buttonClass("primary", "md")}><Icon name="video" size={20} />Start the live</button></QuickForm>}
      {full && host && live.state === "live" && (live.link || !phone) && <QuickForm action={liveDo} hidden={{ post: post.id, what: "end" }}><ConfirmButton label="End the live" confirmLabel="Tap again to end it for everyone" className={buttonClass("danger", "sm")} /></QuickForm>}
      {full && host && live.state !== "ended" && <LiveGuests post={post.id} />}
      {full && live.state === "live" && <LiveRefresh post={post.id} />}
    </section>
  );
}

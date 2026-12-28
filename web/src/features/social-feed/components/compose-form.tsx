"use client";
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { LinkRef } from "@features/uploads-documents";
import { Button, buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { audienceAllowed, forTimeBox, type ComposeChoices, type ComposeRun, type ComposeStart, type ResultCard } from "../domain/compose";
import { toSend, type Extras } from "../domain/extras";
import { postHome } from "../domain/post-home";
import { AttachField } from "./attach-field";
import { AudienceField } from "./audience-field";
import { ClipField } from "./clip-field";
import { ExtrasField } from "./extras-field";
import { FilesField } from "./files-field";
import { HelpField } from "./help-field";
import { LiveField } from "./live-field";
import { PollField, type PollDraft } from "./poll-field";
import { PostOptions, type Options } from "./post-options";
import { SharedResult } from "./shared-card";
import { StickerField } from "./sticker-field";
import { TagsField } from "./tags-field";
import { useAttachment } from "./use-attachment";
import { usePostFiles } from "./use-post-files";

const NEARLY = 300;
const POST_LINES = 5;
const STORY_LINES = 2;
const FAILED = "The post didn't send. Check your signal and try again.";
type PostAs = "live" | "draft" | "scheduled";
const BOX = "flex gap-3 rounded-[14px] border border-line bg-side p-3.5";

/** Writes a new post or story, or changes one. What was typed stays until the post is up. */
export function ComposeForm({ start, choices, result, run }: { start: ComposeStart; choices: ComposeChoices; result: ResultCard | null; run: ComposeRun | null }) {
  const router = useRouter();
  const id = useRef(start.id ?? "");
  const photos = usePostFiles(start.files, choices.limits.files);
  const [body, setBody] = useState(start.body);
  const [audience, setAudience] = useState(start.audience);
  const [page, setPage] = useState(start.page);
  const [tags, setTags] = useState<{ links: LinkRef[]; event: string }>({ links: [], event: start.event });
  const [poll, setPoll] = useState<PollDraft | null>(start.poll.length ? { answers: start.poll, days: start.pollDays } : null);
  const [more, setMore] = useState<Options>({ place: start.place, whoComments: start.whoComments, hideCounts: start.hideCounts, later: start.publishAt ? forTimeBox(new Date(start.publishAt)) : "" });
  const [x, setX] = useState<Extras>(start.extras);
  const change = (part: Partial<Extras>) => setX((was) => ({ ...was, ...part }));
  const file = useAttachment(start.file && { ...start.file, name: start.file.name ?? "File" }, choices.limits.fileMb);
  const voice = useAttachment(start.sound ? { path: start.sound, kind: "sound", name: "My voice", seconds: null } : null, choices.limits.fileMb);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const story = start.kind === "story";
  const clipUrl = choices.more.video && !x.live ? photos.files.find((f) => f.video)?.url ?? (file.held?.kind === "video" ? file.held.url : null) : null;
  // A post that went up without a name stays that way.
  const nameless = x.nameless || (start.live && start.extras.nameless);
  const empty = !body.trim() && !photos.files.length && !result && !file.held;
  const noVideo = run !== null && !photos.files.some((f) => f.video);
  const left = choices.limits.length - body.length;
  const away = run ? `/results/run/${run.token}` : start.group ? null : "/feed";

  async function send(state: PostAs) {
    if (empty || sending) return;
    setSending(true);
    setError(null);
    id.current ||= crypto.randomUUID();
    try {
      const home = await postHome({ page, group: nameless ? start.group?.id : undefined });
      const [media, long, over] = [await photos.sendAll(id.current, home), await file.sendUp(id.current, home), await voice.sendUp(id.current, home)];
      const firstOf = (...kinds: string[]) => tags.links.find((l) => kinds.includes(l.kind))?.id;
      const res = await fetch("/api/posts", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: id.current, kind: start.kind, state, body: body.trim(), audience: start.group ? `group:${start.group.id}` : audience, media: media.map(({ path, alt }) => ({ path, alt })), page: page || null, quote: start.quote?.id ?? null,
          poll: poll?.answers ?? [], pollDays: poll?.days ?? 1, publishAt: state === "scheduled" ? new Date(more.later).toISOString() : null, place: more.place, whoComments: more.whoComments, hideCounts: more.hideCounts,
          horse: firstOf("horse") ?? (start.horse || null), profile: firstOf("farm", "business") ?? (start.profile || null), event: tags.event || null, result: result?.id ?? null, run: run?.token ?? null,
          links: tags.links.map((l) => ({ kind: l.kind, id: l.id })), changing: start.id !== null, set: start.set?.id ?? null, extras: toSend(x, { file: long, sound: over?.path ?? null, captions: media.map((m) => m.caption) }),
        }),
      });
      const said = (await res.json().catch(() => ({}))) as { error?: string; next?: string };
      if (!res.ok || !said.next) throw new Error(said.error ?? FAILED);
      router.push(said.next);
      router.refresh();
    } catch (e) {
      setError(e instanceof TypeError ? FAILED : e instanceof Error ? e.message : FAILED);
      setSending(false);
    }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void send(more.later && !start.live ? "scheduled" : "live"); };
  const go = start.live ? "Save the change" : x.live ? (x.live.startsAt ? "Plan the live" : "Make the live") : more.later ? "Schedule it" : story ? "Share story" : "Post";

  return (
    <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-5" aria-busy={sending}>
      {choices.pages.length > 0 && !start.group && !start.live && !run && (
        <div className="field">
          <label htmlFor="post-as">Post as</label>
          <select id="post-as" value={page} onChange={(e) => { setPage(e.target.value); if (!audienceAllowed(audience, e.target.value !== "")) setAudience("everyone"); }} className="input min-h-12">
            <option value="">Me</option>{choices.pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      )}
      <div className="field">
        <label htmlFor="post-body">{story ? "Words on your story (optional)" : "Your post"}</label>
        <textarea id="post-body" rows={story ? STORY_LINES : POST_LINES} maxLength={choices.limits.length} value={body} onChange={(e) => setBody(e.target.value)} aria-describedby="post-count"
          placeholder={x.live ? "What is it about?" : story ? "Morning at the barn" : "How did the run go? Use @ to name a horse, farm or rider."} className="input resize-y py-3 text-[16.5px] leading-7" />
        <p id="post-count" className="hint" aria-live="polite">{left < NEARLY ? `${left} characters left` : story ? "It shows for a short time, then only you can find it." : "Tip: @ and a name tags someone. # and a word adds it to that topic."}</p>
      </div>
      {start.quote && <div className="grid gap-1 rounded-[14px] border border-line p-3.5"><p className="text-[15px] font-semibold">Reposting {start.quote.author}</p><p className="long-text text-muted">{start.quote.body}</p></div>}
      {result && <SharedResult r={result} />}
      {run && <div className={BOX}><Icon name="video" size={24} className="mt-0.5 text-gold-ink" /><div className="min-w-0"><p className="font-semibold">Your video goes on this run</p><p className="text-[15px] text-muted long-text">{run.label}</p></div></div>}
      {start.set && <p className={BOX}><Icon name="book" size={20} className="mt-0.5" /><span className="long-text"><span>Goes into</span> {start.set.name}</span></p>}
      {choices.more.help && <HelpField body={body} photos={photos} onBody={setBody} />}
      {x.beside && <div className="grid gap-2 rounded-[14px] border border-line p-3.5"><p className="font-semibold">With {x.beside.name}&rsquo;s video</p>
        <select aria-label="How they play" value={x.how} onChange={(e) => change({ how: e.target.value as Extras["how"] })} className="input min-h-12"><option value="side">Side by side with mine</option><option value="after">Theirs first, then mine</option></select></div>}
      {x.live && <LiveField value={x.live} onChange={(live) => change({ live })} phone={choices.more.phone} />}
      <FilesField on={photos} most={choices.limits.files} busy={sending} />
      {!x.live && !run && <AttachField on={file} busy={sending} maxMb={choices.limits.fileMb} />}
      {clipUrl && <ClipField url={clipUrl} clip={x.clip} onChange={(clip) => change({ clip })} sound={voice} soundOf={x.soundOf?.name ?? null} most={choices.limits.marks} />}
      {story && <StickerField value={x.sticker} onChange={(sticker) => change({ sticker })} />}
      {!story && !start.id && <TagsField start={start} choices={choices} value={tags} onChange={setTags} noEvent={result !== null} />}
      {!story && !start.live && !run && !x.live && <PollField poll={poll} onChange={setPoll} most={choices.limits.pollChoices} days={choices.limits.pollDays} />}
      {start.group ? <p className={BOX}><Icon name="profiles" size={20} className="mt-0.5" />Only members of {start.group.name} see this.</p> : <AudienceField value={audience} onChange={setAudience} choices={choices} asPage={page !== ""} />}
      {!story && <PostOptions value={more} onChange={setMore} schedule={choices.schedule && !start.live && !run && !x.live} />}
      <ExtrasField x={x} set={change} choices={choices} kind={{ story, group: start.group !== null, audience, editing: start.id !== null, place: more.place }} />
      {error && <p role="alert" className="error-box">{error}</p>}
      {noVideo && <p className="text-[15px] text-muted">Add a video of the run to post it here.</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" icon="send" disabled={empty || noVideo || sending} className="w-full sm:w-auto">{sending ? "Sending…" : go}</Button>
        {!story && !start.live && !run && !x.live && <Button disabled={empty || sending} onClick={() => void send("draft")} className="w-full sm:w-auto">Save as draft</Button>}
        <Link href={away ?? "/groups"} className={buttonClass("ghost", "md", "w-full sm:w-auto")}>Cancel</Link>
      </div>
    </form>
  );
}

"use client";
import { CAP_FILE_NAME, COUNT_WARN_AT, DIRECT_UPLOAD_MB, MB } from "../config/caps";
import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RecentTags, type RecentTag } from "./recent-tags";
import { LinkPicker } from "@features/uploads-documents";
import { cropPhoto, rotatePhoto, CROP_LABEL, type CropShape } from "@features/uploads-documents";
import type { LinkRef } from "@features/uploads-documents";
import { supabaseBrowser } from "@core/supabase/client";
import type { ResultCard, TagOption } from "../feed/social-data";
import { AUDIENCES, isPostMediaType, ordinal, type Audience } from "../domain/social-core";
import { Button, Icon, buttonClass, cx } from "@core/ui";

const DIRECT_OVER = DIRECT_UPLOAD_MB * MB; // bigger files go straight to the member's folder from the phone, like uploads
type Picked = { key: string; file: File; original: File; url: string; caption: string; shape: CropShape; state: "ready" | "sending" | "failed" };

export function ComposeForm({ tags, result, initial, maxChars, maxFiles, defaultAudience, recent }: {
  maxChars: number; maxFiles: number; defaultAudience: Audience; recent: RecentTag[];
  tags: { horses: TagOption[]; profiles: TagOption[]; events: TagOption[]; teams: TagOption[] };
  result: ResultCard | null;
  initial: { horse: string; profile: string; event: string; body: string };
}) {
  const router = useRouter();
  const id = useId();
  const postId = useRef("");
  const fileInput = useRef<HTMLInputElement>(null);
  const [body, setBody] = useState(initial.body);
  const [files, setFiles] = useState<Picked[]>([]);
  const [audience, setAudience] = useState<Audience>(defaultAudience);
  const [pickOpen, setPickOpen] = useState(false);
  const [pickerKey, setPickerKey] = useState(0);
  const [team, setTeam] = useState(tags.teams[0]?.id ?? "");
  const [links, setLinks] = useState<LinkRef[]>([]);
  const [event, setEvent] = useState(initial.event);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tagsOpen, setTagsOpen] = useState(Boolean(initial.horse || initial.profile || initial.event));
  const [editMsg, setEditMsg] = useState<string | null>(null);
  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.url)), [files]);
  const empty = !body.trim() && files.length === 0 && !result;
  const left = maxChars - body.length;
  const tagCount = links.length + (event ? 1 : 0);

  function add(list: FileList | null) {
    if (!list) return;
    const ok = [...list].filter((f) => isPostMediaType(f.type));
    if (ok.length < list.length) setError("Only JPG, PNG or WebP photos and MP4 or MOV videos can go on a post. Other files were left out. On an iPhone, pick \"Most Compatible\" in Camera settings.");
    else setError(null);
    setFiles((cur) => [...cur, ...ok.map((file) => ({ key: crypto.randomUUID(), file, original: file, url: URL.createObjectURL(file), caption: "", shape: "original" as CropShape, state: "ready" as const }))].slice(0, maxFiles));
    if (fileInput.current) fileInput.current.value = "";
  }

  // Rotate or crop on the phone. Crop always starts again from the original so a shape can be changed back.
  async function edit(key: string, what: "rotate" | CropShape) {
    const cur = files.find((f) => f.key === key);
    if (!cur || !cur.file.type.startsWith("image/")) return;
    setEditMsg(null);
    try {
      const next = what === "rotate" ? await rotatePhoto(cur.file) : await cropPhoto(cur.original, what);
      const url = URL.createObjectURL(next);
      setFiles((all) => all.map((f) => (f.key === key ? { ...f, file: next, original: what === "rotate" ? next : f.original, shape: what === "rotate" ? "original" : what, url } : f)));
      URL.revokeObjectURL(cur.url);
    } catch (e) { setEditMsg(e instanceof Error ? e.message : "That photo can't be edited here."); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (empty || sending) return;
    if (audience === "team" && !team) { setError("Pick which farm team can see this post."); return; }
    setSending(true);
    setError(null);
    postId.current ||= crypto.randomUUID();
    setFiles((cur) => cur.map((f) => ({ ...f, state: "sending" })));
    const form = new FormData();
    form.set("postId", postId.current);
    const caps = files.map((f, i) => (f.caption.trim() ? `Photo ${i + 1}: ${f.caption.trim()}` : "")).filter(Boolean);
    form.set("body", [body.trim(), ...caps].filter(Boolean).join("\n\n").slice(0, maxChars));
    form.set("audience", audience === "team" ? `team:${team}` : audience);
    const firstHorse = links.find((l) => l.kind === "horse")?.id ?? initial.horse;
    const firstPage = links.find((l) => l.kind === "farm" || l.kind === "business")?.id ?? initial.profile;
    for (const [k, v] of Object.entries({ horse: firstHorse, profile: firstPage, event, result: result?.id ?? "" })) if (v) form.set(k, v);
    form.set("links", JSON.stringify(links.map((l) => ({ kind: l.kind, id: l.id }))));
    const stored: { path: string; name: string; type: string }[] = [];
    try {
      const big = files.filter((f) => f.file.size > DIRECT_OVER);
      if (big.length) {
        const sb = supabaseBrowser();
        const { data } = await sb.auth.getUser();
        if (!data.user) throw new Error("Sign in again to post.");
        for (const [i, f] of big.entries()) {
          const path = `${data.user.id}/${postId.current}/big-${i}-${f.file.name.replace(/[^\w.-]+/g, "_").slice(-CAP_FILE_NAME)}`;
          const { error: up } = await sb.storage.from("post-media").upload(path, f.file, { contentType: f.file.type, upsert: true });
          if (up) {
            setFiles((cur) => cur.map((x) => (x.key === f.key ? { ...x, state: "failed" } : x)));
            throw new Error(/not found/i.test(up.message) ? "Photo and video storage isn't switched on yet, so nothing was posted." : `${f.file.name} didn't upload. Check your signal and try again.`);
          }
          stored.push({ path, name: f.file.name, type: f.file.type });
        }
      }
      for (const f of files) if (f.file.size <= DIRECT_OVER) form.append("file", f.file);
      form.set("stored", JSON.stringify(stored));
      const res = await fetch("/api/posts", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.file) setFiles((cur) => cur.map((x) => (x.file.name === data.file ? { ...x, state: "failed" } : { ...x, state: "ready" })));
        throw new Error(data.error ?? "The post didn't send. Check your signal and try again.");
      }
      router.push(`/feed/${data.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The post didn't send. Try again.");
      setFiles((cur) => cur.map((f) => (f.state === "sending" ? { ...f, state: "ready" } : f)));
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5" aria-busy={sending}>
      <div className="field">
        <label htmlFor={`${id}-body`}>Your post</label>
        <textarea id={`${id}-body`} rows={5} maxLength={maxChars} value={body} onChange={(e) => setBody(e.target.value)}
          placeholder="How did the run go? Use @ to name a horse, farm or rider."
          className="input resize-y py-3 text-[16.5px] leading-7" aria-describedby={`${id}-count`} />
        <p id={`${id}-count`} className="hint" aria-live="polite">{left < COUNT_WARN_AT ? `${left} characters left` : "Tip: write @ and a name to tag someone."}</p>
      </div>

      {result && (
        <div className="flex gap-3 rounded-[14px] border border-line bg-side p-3.5">
          <Icon name="ribbon" size={24} className="mt-0.5 text-gold-ink" />
          <div>
            <p className="font-semibold">Sharing a result: {result.place ? `${ordinal(result.place)} place` : "result"}{result.time_text ? ` · ${result.time_text}` : ""}</p>
            <p className="text-[15px] text-muted">{[result.horse_name, result.class_name, result.event_name].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
      )}

      <section aria-labelledby={`${id}-media`} className="grid gap-2">
        <h2 id={`${id}-media`} className="text-[16.5px]">Photos and video</h2>
        {files.length > 0 && (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {files.map((f) => (
              <li key={f.key} className="relative overflow-hidden rounded-[12px] border border-line bg-soft">
                <div className="relative aspect-[4/3]">
                  {f.file.type.startsWith("video/")
                    ? <video src={f.url} muted className="h-full w-full object-cover" aria-label={f.file.name} />
                    : <Image src={f.url} alt={f.file.name} fill sizes="200px" className="object-cover" />}
                </div>
                <p className={cx("px-2 py-1 text-[13px] font-semibold", f.state === "failed" ? "bg-error-soft text-error" : "bg-card")}>
                  {f.state === "sending" ? "Sending…" : f.state === "failed" ? "Didn't upload" : f.file.type.startsWith("video/") ? "Video" : "Photo"}
                </p>
                {!sending && (
                  <div className="grid gap-1 bg-card px-2 pb-2">
                    <input value={f.caption} onChange={(e) => setFiles((cur) => cur.map((x) => (x.key === f.key ? { ...x, caption: e.target.value } : x)))} maxLength={200}
                      aria-label={`Caption for ${f.file.name}`} placeholder="Caption (optional)" className="input min-h-11 text-[15px]" />
                    {f.file.type.startsWith("image/") && (
                      <div className="flex flex-wrap gap-1">
                        <button type="button" onClick={() => edit(f.key, "rotate")} className="min-h-11 rounded-[10px] border border-line px-3 text-[14.5px] font-semibold">Rotate</button>
                        <select aria-label={`Crop ${f.file.name}`} value={f.shape} onChange={(e) => edit(f.key, e.target.value as CropShape)} className="input min-h-11 w-auto text-[14.5px]">
                          {(Object.keys(CROP_LABEL) as CropShape[]).map((k) => <option key={k} value={k}>{k === "original" ? "Crop: none" : `Crop: ${CROP_LABEL[k]}`}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                )}
                {!sending && (
                  <button type="button" onClick={() => setFiles((cur) => cur.filter((x) => x.key !== f.key))} aria-label={`Remove ${f.file.name}`}
                    className="absolute right-1 top-1 grid h-12 w-12 place-items-center rounded-full bg-card/95 text-ink">
                    <Icon name="close" size={20} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {files.length < maxFiles && (
          <label className={buttonClass("secondary", "md", "cursor-pointer justify-self-start")}>
            <Icon name="photo" size={20} />Add photos or video
            <input ref={fileInput} type="file" accept="image/*,video/*" multiple className="sr-only" onChange={(e) => add(e.target.files)} disabled={sending} />
          </label>
        )}
        {editMsg && <p role="alert" className="error-box">{editMsg}</p>}
        <p className="hint text-[14.5px] text-muted">Up to {maxFiles}. Rotate or crop a photo, and add a caption to each; captions are added under your post. Big videos take longer on a weak signal.</p>
      </section>

      <section aria-labelledby={`${id}-tags`} className="grid gap-2">
        <h2 id={`${id}-tags`} className="text-[16.5px]">Tags{tagCount ? ` (${tagCount})` : ""}</h2>
        {!tagsOpen ? (
          <Button size="sm" icon="plus" className="justify-self-start" onClick={() => setTagsOpen(true)}>Tag horses, farms, businesses or events</Button>
        ) : (
          <div className="grid gap-4">
            <RecentTags tags={recent} picked={new Set([...links.map((l) => `${l.kind === "horse" ? "animal" : "profile"}-${l.id}`), `event-${event}`])}
              onPick={(t) => {
                if (t.kind === "event") { setEvent(t.id); return; }
                setLinks((cur) => [...cur, { kind: t.kind === "animal" ? "horse" : "farm", id: t.id, label: t.name }]);
                setPickerKey((k) => k + 1);
              }} />
            <LinkPicker key={pickerKey} name="tags-draft" label="Tag horses, farms, businesses or other animals" hint="Type a name and tap it. You can tag several." onChange={setLinks}
              initial={pickerKey ? links : [...tags.horses.filter((h) => h.id === initial.horse).map((h) => ({ kind: "horse" as const, id: h.id, label: h.name })), ...tags.profiles.filter((p) => p.id === initial.profile).map((p) => ({ kind: "farm" as const, id: p.id, label: p.name }))]} />
            {!result && (
              <div className="field">
                <label htmlFor={`${id}-event`}>Event</label>
                <select id={`${id}-event`} value={event} onChange={(e) => setEvent(e.target.value)} className="input" disabled={!tags.events.length && !event}>
                  <option value="">{tags.events.length ? "No event" : "No events yet."}</option>
                  {tags.events.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  {event && !tags.events.some((o) => o.id === event) && <option value={event}>{recent.find((r) => r.id === event)?.name ?? "Event"}</option>}
                </select>
              </div>
            )}
          </div>
        )}
      </section>

      {!pickOpen ? (
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-muted">Who can see this:</span>
          <button type="button" onClick={() => setPickOpen(true)} aria-expanded={false} className="min-h-11 rounded-full border-[1.5px] border-line bg-card px-4 font-semibold">
            {AUDIENCES.find((a) => a.value === audience)?.label ?? "Everyone on HorseGPT"} · Change
          </button>
        </p>
      ) : (
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-[16.5px] font-bold">Who can see this?</legend>
        {AUDIENCES.map((a) => {
          const off = a.value === "team" && tags.teams.length === 0;
          return (
            <label key={a.value} className={cx("flex min-h-14 items-start gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 py-3 has-[:checked]:border-ink has-[:checked]:bg-soft", off ? "opacity-70" : "cursor-pointer")}>
              <input type="radio" name="audience" value={a.value} checked={audience === a.value} disabled={off} onChange={() => setAudience(a.value)} className="mt-1 h-5 w-5 accent-[var(--color-teal)]" />
              <span><span className="block font-semibold">{a.label}</span><span className="block text-[15px] text-muted">{off ? "You're not on a farm or barn team yet." : a.hint}</span></span>
            </label>
          );
        })}
        {audience === "team" && tags.teams.length > 0 && (
          <div className="field">
            <label htmlFor={`${id}-team`}>Which farm team</label>
            <select id={`${id}-team`} value={team} onChange={(e) => setTeam(e.target.value)} className="input">
              {tags.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
        )}
      </fieldset>
      )}

      {error && <p role="alert" className="error-box">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" icon="send" disabled={empty || sending} className="w-full sm:w-auto">{sending ? "Posting…" : "Post"}</Button>
        <Link href="/feed" className={buttonClass("ghost", "md", "w-full sm:w-auto")}>Cancel</Link>
      </div>
    </form>
  );
}

"use client";
import { useEffect, useRef, useState } from "react";
import { cropPhoto, rotatePhoto, type CropShape } from "@features/uploads-documents";
import { withoutLocation } from "@core/photos/strip-location";
import { supabaseBrowser } from "@core/supabase/client";
import { isPostMediaType, postFileTooBig, POST_FILE_TOO_BIG } from "@/lib/social-core";
import type { ComposeStart } from "../domain/compose";

export type PostFile = { key: string; name: string; video: boolean; url: string | null; alt: string; shape: CropShape; state: "ready" | "sending" | "failed"; path?: string; file?: File; original?: File };
const BUCKET = "post-media";
const KEY_LENGTH = 8;
const NAME_LENGTH = 80;
const SENT_BEFORE = /exists|duplicate/i;
const WRONG_KIND = "Only JPG, PNG or WebP photos and MP4 or MOV videos can go on a post. Other files were left out. On an iPhone, pick \"Most Compatible\" in Camera settings.";

/** The photos and videos on a post being written. Each goes up once: a second try only sends the ones that failed. */
export function usePostFiles(start: ComposeStart["files"], most: number) {
  const [files, setFiles] = useState<PostFile[]>(() => start.map((f) => ({ key: f.path, name: f.path.split("/").pop() ?? "File", video: f.video, url: f.url, alt: f.alt, shape: "original", state: "ready", path: f.path })));
  const [problem, setProblem] = useState<string | null>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => { const made = urls.current; return () => made.forEach((u) => URL.revokeObjectURL(u)); }, []);
  const show = (file: File) => { const u = URL.createObjectURL(file); urls.current.push(u); return u; };
  const patch = (key: string, part: Partial<PostFile>) => setFiles((all) => all.map((f) => (f.key === key ? { ...f, ...part } : f)));

  function add(list: FileList | null) {
    const all = [...(list ?? [])], kind = all.filter((f) => isPostMediaType(f.type)), ok = kind.filter((f) => !postFileTooBig(f.size));
    setProblem(ok.length < kind.length ? POST_FILE_TOO_BIG : kind.length < all.length ? WRONG_KIND : null);
    setFiles((cur) => [...cur, ...ok.map((file): PostFile => ({ key: crypto.randomUUID(), name: file.name, video: file.type.startsWith("video/"), url: show(file), alt: "", shape: "original", state: "ready", file, original: file }))].slice(0, most));
  }

  // Crop starts again from the first picture, so a shape can be changed back.
  async function edit(key: string, what: "rotate" | CropShape) {
    const cur = files.find((f) => f.key === key);
    if (!cur?.file || !cur.original) return;
    try {
      const turn = what === "rotate";
      const file = turn ? await rotatePhoto(cur.file) : await cropPhoto(cur.original, what);
      patch(key, { file, original: turn ? file : cur.original, shape: turn ? "original" : what, url: show(file), path: undefined });
      setProblem(null);
    } catch (e) { setProblem(e instanceof Error ? e.message : "That photo can't be edited here."); }
  }

  // A draft changed between me and a page takes its files along: a page's sit under the page.
  async function moveOne(f: PostFile, from: string, path: string): Promise<string> {
    const { error } = await supabaseBrowser().storage.from(BUCKET).copy(from, path);
    const failed = error && !SENT_BEFORE.test(error.message);
    patch(f.key, failed ? { state: "failed" } : { state: "ready", path });
    if (failed) throw new Error(`${f.name} couldn't be moved to the page. Check your signal and tap again.`);
    return path;
  }

  async function sendOne(folder: string, post: string, f: PostFile): Promise<string> {
    if (f.path?.startsWith(`${folder}/`) || (!f.path && !f.file)) return f.path ?? "";
    patch(f.key, { state: "sending" });
    if (f.path) return moveOne(f, f.path, `${folder}/${post}/${f.path.split("/").pop()}`);
    if (!f.file) return "";
    const path = `${folder}/${post}/${f.key.slice(0, KEY_LENGTH)}-${f.name.replace(/[^\w.-]+/g, "_").slice(-NAME_LENGTH)}`;
    const { error } = await supabaseBrowser().storage.from(BUCKET).upload(path, await withoutLocation(f.file), { contentType: f.file.type, upsert: false });
    if (error && !SENT_BEFORE.test(error.message)) {
      patch(f.key, { state: "failed" });
      if (/exceeded the maximum/i.test(error.message)) throw new Error(POST_FILE_TOO_BIG);
      throw new Error(/not found/i.test(error.message) ? "Photo and video storage isn't switched on yet, so nothing was posted." : `${f.name} didn't upload. Check your signal and tap again: what already went up isn't sent twice.`);
    }
    patch(f.key, { state: "ready", path });
    return path;
  }

  /** Sends what hasn't gone up yet, all at once, and answers with every file's place in order. */
  async function sendAll(post: string, page: string): Promise<{ path: string; alt: string }[]> {
    if (!files.length) return [];
    const { data } = await supabaseBrowser().auth.getUser();
    const user = data.user?.id;
    if (!user) throw new Error("Sign in again to post.");
    const sent = await Promise.allSettled(files.map((f) => sendOne(page ? `page/${page}` : user, post, f)));
    const failed = sent.find((s) => s.status === "rejected");
    if (failed) throw failed.reason;
    return files.map((f, i) => ({ path: (sent[i] as PromiseFulfilledResult<string>).value, alt: f.alt.trim() }));
  }

  return { files, problem, add, edit, sendAll, setAlt: (key: string, alt: string) => patch(key, { alt }), remove: (key: string) => setFiles((all) => all.filter((f) => f.key !== key)) };
}

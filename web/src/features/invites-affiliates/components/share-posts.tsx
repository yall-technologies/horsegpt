"use client";
import { useState } from "react";
import { track } from "@features/admin-support";
import { Button } from "@core/ui";
import { postWithLink } from "../domain/invite-program";

/** Ready-made words to post with your own link. Every one carries the line saying you may earn. */
export function SharePosts({ posts, url, disclosure }: { posts: string[]; url: string; disclosure: string | null }) {
  const [copied, setCopied] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  if (posts.length === 0) return null;
  async function send(post: string, n: number) {
    const text = postWithLink(post, url, disclosure);
    setFailed(false);
    try {
      if (typeof navigator.share === "function") await navigator.share({ title: "Join HorseGPT", text });
      else { await navigator.clipboard.writeText(text); setCopied(n); }
      track("invite_sent", { action: "ready_post" });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setFailed(true);
    }
  }
  return (
    <section aria-labelledby="posts-h" className="grid gap-3">
      <h2 id="posts-h">Words you can post</h2>
      <p className="text-muted">Your link goes in for you, with a line saying you may earn. Keep that line in: it&rsquo;s the honest thing, and the law asks for it.</p>
      <ul className="grid gap-3 md:grid-cols-3">
        {posts.map((p, n) => (
          <li key={p} className="grid content-between gap-3 rounded-[16px] border border-line bg-card p-4">
            <p className="long-text">{p}</p>
            <Button size="sm" icon={copied === n ? "check" : "share"} onClick={() => void send(p, n)} className="justify-self-start">{copied === n ? "Copied" : "Share this"}</Button>
          </li>
        ))}
      </ul>
      {failed && <p role="alert" className="error-box">That didn&rsquo;t share. Press and hold the words to copy them.</p>}
    </section>
  );
}

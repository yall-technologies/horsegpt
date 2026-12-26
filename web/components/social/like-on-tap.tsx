"use client";
import { startTransition, type ReactNode } from "react";
import { reactAction } from "@/lib/data/social-actions";

/** Two quick taps on a photo like the post, as the Like button under it does. Without a post it changes nothing. */
export function LikeOnTap({ post, children }: { post?: string; children: ReactNode }) {
  if (!post) return children;
  const like = () => { const f = new FormData(); f.set("post", post); f.set("reaction", "like"); startTransition(() => { void reactAction(f); }); };
  return <div onDoubleClick={like} className="absolute inset-0 touch-manipulation">{children}</div>;
}

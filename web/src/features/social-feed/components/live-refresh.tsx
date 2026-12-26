"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { sendSeen } from "../domain/send-seen";

const EVERY_MS = 10_000, SECONDS = 10;

/** Reads a live again while it is on the screen: its chat, its guests and how many are here. */
export function LiveRefresh({ post }: { post: string }) {
  const router = useRouter();
  useEffect(() => {
    const look = () => { if (document.visibilityState === "visible") { sendSeen({ posts: [post], seconds: SECONDS, watched: true }); router.refresh(); } };
    sendSeen({ posts: [post], watched: true });
    const every = setInterval(look, EVERY_MS);
    return () => clearInterval(every);
  }, [post, router]);
  return <p className="text-[14.5px] text-muted">The chat under this updates by itself.</p>;
}

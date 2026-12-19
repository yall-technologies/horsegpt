"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { discardPost, retryPost, useQueuedPosts, whenPostLands } from "./post-queue";
import { Button } from "@core/ui";

// Top of the feed: posts on their way up show at once as "Posting…"; the feed refreshes when each one lands.
export function PendingPosts() {
  const router = useRouter();
  const queued = useQueuedPosts();
  useEffect(() => {
    whenPostLands(() => router.refresh());
    return () => whenPostLands(null);
  }, [router]);
  if (!queued.length) return null;
  return (
    <ul className="grid gap-3" aria-label="Posts on their way" aria-live="polite">
      {queued.map((p) => (
        <li key={p.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
          <p className="font-semibold">{p.state === "posting" ? "Posting…" : "Not posted yet"}</p>
          {p.preview && <p className="line-clamp-2 text-muted">{p.preview}</p>}
          {p.state === "posting" && <div className="h-1.5 overflow-hidden rounded-full bg-soft"><div className="h-full w-1/3 animate-pulse rounded-full bg-teal" /></div>}
          {p.state === "failed" && (
            <>
              <p role="alert" className="text-[14.5px] text-error">{p.error}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" onClick={() => retryPost(p.id)}>Try again</Button>
                <Button size="sm" onClick={() => discardPost(p.id)}>Discard</Button>
              </div>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

"use client";
import { Button } from "@core/ui/button";

export default function RouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto grid max-w-[640px] gap-3 rounded-[16px] border border-line bg-card p-6">
      <h2 className="text-[19px]">This screen didn&rsquo;t load</h2><p className="text-muted">It may be a weak signal or a problem on our side. What you saved is safe.</p>
      <Button variant="primary" onClick={reset} className="justify-self-start">Try again</Button>
    </div>
  );
}

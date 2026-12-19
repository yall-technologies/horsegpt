"use client";
import type { ReactNode } from "react";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";

// Something went wrong: plain words, what to do, and a retry when there is one.
export function ErrorState({ title, body, onRetry, retryLabel = "Try again" }: {
  title: string; body?: ReactNode; onRetry?: () => void; retryLabel?: string;
}) {
  return (
    <div role="alert" className="grid gap-2 rounded-[16px] border border-error-line bg-error-soft p-4 md:p-5">
      <p className="flex items-center gap-2 font-semibold text-ink"><Icon name="alert" className="text-error" />{title}</p>
      {body && <div className="text-ink">{body}</div>}
      {onRetry && <Button variant="secondary" size="sm" className="justify-self-start" onClick={onRetry} icon="retry">{retryLabel}</Button>}
    </div>
  );
}

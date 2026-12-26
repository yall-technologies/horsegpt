"use client";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Button, type ButtonVariant } from "@core/ui/button";
import { useSubmit } from "@/components/health/use-submit";
import { Note } from "@/components/riding/dialog";
import type { Result } from "../domain/form";

/** A Money form: sends what was typed, says what happened, keeps the boxes when it fails. next opens another page once it saved. */
export function SaveForm({ action, label, busy = "Saving...", variant = "primary", name, next, children }: {
  action: (f: FormData) => Promise<Result>; label: string; busy?: string; variant?: ButtonVariant; name: string; next?: string; children: ReactNode;
}) {
  const router = useRouter();
  const { result, pending, onSubmit } = useSubmit(action, () => { if (next) router.push(next); else router.refresh(); });
  return (
    <form onSubmit={onSubmit} aria-label={name} className="grid gap-4">
      {children}
      <div><Button type="submit" variant={variant} disabled={pending}>{pending ? busy : label}</Button></div>
      <Note r={result} />
    </form>
  );
}

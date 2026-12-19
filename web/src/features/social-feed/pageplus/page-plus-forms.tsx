"use client";
import { useActionState, type ReactNode } from "react";
import { buttonClass } from "@core/ui";
import { CAP_LONG } from "../config/caps";
import { pagePlusAction, type PageState } from "./page-plus-actions";

// One form shell for every W38 page action, plus the recommendation form.
function Said({ s }: { s: PageState }) {
  return s.error ? <p role="alert" className="error-box">{s.error}</p> : s.done ? <p role="status" className="font-semibold">{s.done}</p> : null;
}
export function PageForm({ page, slug, what, label, children, quiet }: { page: string; slug: string; what: string; label: string; children?: ReactNode; quiet?: boolean }) {
  const [s, run, pending] = useActionState<PageState, FormData>(pagePlusAction, {});
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="page" value={page} /><input type="hidden" name="slug" value={slug} /><input type="hidden" name="do" value={what} />
      {children}<Said s={s} />
      <button type="submit" disabled={pending} className={quiet ? "min-h-12 justify-self-start px-2 font-semibold text-muted underline" : buttonClass("secondary", "md", "justify-self-start")}>{label}</button>
    </form>
  );
}
export function RecommendForm({ page, slug, mine }: { page: string; slug: string; mine?: { recommends: boolean; body: string | null } }) {
  return (
    <PageForm page={page} slug={slug} what="recommend" label={mine ? "Update my recommendation" : "Save my recommendation"}>
      <fieldset className="flex flex-wrap gap-4"><legend className="font-semibold">Do you recommend them?</legend>
        <label className="flex min-h-12 items-center gap-2"><input type="radio" name="yes" value="1" defaultChecked={mine?.recommends ?? true} className="size-5 accent-teal" />Yes</label>
        <label className="flex min-h-12 items-center gap-2"><input type="radio" name="yes" value="0" defaultChecked={mine ? !mine.recommends : false} className="size-5 accent-teal" />No</label>
      </fieldset>
      <label className="grid gap-1 font-semibold">A few words (optional)<textarea name="body" rows={2} maxLength={CAP_LONG} defaultValue={mine?.body ?? ""} className="input font-normal" /></label>
    </PageForm>
  );
}

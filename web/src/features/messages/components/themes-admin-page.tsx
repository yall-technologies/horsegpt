import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon, buttonClass } from "@core/ui";
import { amAdmin } from "../services/am-admin";
import { everywhereReads } from "../services/everywhere-reads";
import { themeAdminAction } from "../actions/theme-admin-action";

export const themesAdminMetadata: Metadata = { title: "Chat backgrounds" };

// /messages/themes: Admin keeps the Quiet Barn list of chat backgrounds (plain colours, no gradients); each change is
// logged. Members see the list in Chat info.
export async function ThemesAdminPage() {
  const back = <Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All messages</Link>;
  if (!(await amAdmin())) return <div className="mx-auto max-w-[760px]">{back}<EmptyState icon="lock" title="Admins only" body="Chat backgrounds are picked in each chat's info." /></div>;
  const { themes } = await everywhereReads({ themes: true });
  const row = (t?: (typeof themes)[number]) => (
    <form action={themeAdminAction} className="grid gap-2 rounded-[14px] border border-line bg-card p-3 sm:grid-cols-[1fr_1fr_auto_auto_auto] sm:items-end">
      <label className="grid gap-1 text-[14px] font-semibold">Key<input name="key" required defaultValue={t?.key} readOnly={Boolean(t)} pattern="[a-z][a-z0-9_]{1,39}" className="input min-h-11 font-normal" /></label>
      <label className="grid gap-1 text-[14px] font-semibold">Name<input name="label" required maxLength={60} defaultValue={t?.label} className="input min-h-11 font-normal" /></label>
      <label className="grid gap-1 text-[14px] font-semibold">Colour<input type="color" name="color" defaultValue={t?.color ?? "#F8F4EA"} className="h-11 w-16" /></label>
      <label className="grid gap-1 text-[14px] font-semibold">Text<input type="color" name="ink" defaultValue={t?.ink ?? "#14201F"} className="h-11 w-16" /></label>
      <span className="flex items-center gap-2">
        <label className="flex min-h-11 items-center gap-2 text-[14px]"><input type="checkbox" name="active" defaultChecked={t?.active ?? true} className="h-6 w-6" />On</label>
        <button type="submit" className={buttonClass("secondary", "md", "min-h-11")}>{t ? "Save" : "Add"}</button>
      </span>
    </form>
  );
  return (
    <div className="mx-auto grid max-w-[900px] gap-3">
      <div>{back}</div>
      <h1 className="text-[24px]">Chat backgrounds</h1>
      <ul className="grid gap-2" aria-label="Backgrounds">{themes.map((t) => <li key={t.key}>{row(t)}</li>)}</ul>
      <h2 className="text-[18px]">Add a background</h2>
      {row()}
    </div>
  );
}

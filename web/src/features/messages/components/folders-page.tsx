import Link from "next/link";
import type { Metadata } from "next";
import { Icon } from "@core/ui";
import { foldersList } from "../services/folders-list";
import { inboxAction } from "../actions/inbox-action";

export const foldersMetadata: Metadata = { title: "Folders" };

// /messages/folders (BarnLine M28): my folders (Buyers, Vet, Family). A folder holds the chats I put in it, plus any
// chat whose name or last message has its word. Free for everyone; only I see my folders.
export async function FoldersPage() {
  const folders = await foldersList();
  const card = "grid gap-2 rounded-[14px] border border-line bg-card p-3";
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div><Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Messages</Link></div>
      <h1 className="text-[24px]">Folders</h1>
      {folders.length === 0 ? <p className="text-muted">Make a folder like Buyers or Vet.</p> : (
        <ul className="grid gap-2">{folders.map((f) => (
          <li key={f.id} className={card}>
            <Link href={`/messages?folder=${f.id}`} className="flex min-h-11 items-center justify-between font-semibold">{f.name}<span className="num text-muted">{f.chats}</span></Link>
            <form action={inboxAction} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <input type="hidden" name="tool" value="folder_save" /><input type="hidden" name="folder" value={f.id} />
              <label className="grid gap-1 text-[14px] font-semibold">Name<input name="name" defaultValue={f.name} required maxLength={40} className="input min-h-11 font-normal" /></label>
              <label className="grid gap-1 text-[14px] font-semibold">Word that pulls chats in<input name="keyword" defaultValue={f.keyword ?? ""} maxLength={40} className="input min-h-11 font-normal" /></label>
              <button type="submit" className="btn btn-secondary min-h-11">Save</button>
            </form>
            <form action={inboxAction}><input type="hidden" name="tool" value="folder_remove" /><input type="hidden" name="folder" value={f.id} />
              <button type="submit" className="btn btn-ghost min-h-11">Remove folder</button></form>
          </li>
        ))}</ul>
      )}
      <form action={inboxAction} className={card}>
        <h2 className="text-[18px]">New folder</h2>
        <input type="hidden" name="tool" value="folder_save" />
        <label className="grid gap-1 font-semibold">Name<input name="name" required maxLength={40} className="input font-normal" placeholder="Buyers" /></label>
        <label className="grid gap-1 font-semibold">Word that pulls chats in (optional)<input name="keyword" maxLength={40} className="input font-normal" placeholder="gelding" /></label>
        <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Make folder</button>
      </form>
    </div>
  );
}

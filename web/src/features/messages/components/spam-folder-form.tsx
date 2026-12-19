import { inboxAction } from "../actions/inbox-action";
import type { Folder } from "../services/folders-list";

// In Chat info: Mark as spam / Not spam (my view only; alerts stop) and Add to one of my folders.
export function SpamFolderForm({ threadId, spam, folders }: { threadId: string; spam: boolean | null; folders: Folder[] }) {
  return (
    <div className="grid gap-2 text-[14.5px]">
      {spam !== null && (
        <form action={inboxAction}>
          <input type="hidden" name="tool" value="spam" /><input type="hidden" name="thread" value={threadId} /><input type="hidden" name="on" value={spam ? "0" : "1"} />
          <button type="submit" className="btn btn-secondary min-h-11">{spam ? "Not spam" : "Mark as spam"}</button>
        </form>
      )}
      {folders.length > 0 && (
        <form action={inboxAction} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="tool" value="folder_put" /><input type="hidden" name="thread" value={threadId} /><input type="hidden" name="on" value="1" />
          <label htmlFor={`fd-${threadId}`} className="font-semibold">Add to folder</label>
          <select id={`fd-${threadId}`} name="folder" className="input min-h-11 w-auto">{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <button type="submit" className="btn btn-secondary min-h-11">Add</button>
        </form>
      )}
    </div>
  );
}

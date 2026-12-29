import Image from "next/image";
import { Button, Icon } from "@core/ui";
import { ICON, PHOTO } from "../../config/ui";
import { fileKindOf } from "../../domain/chat-file";
import type { useChatFiles } from "../../hooks/use-chat-files";

const STATE = { sending: "Uploading…", ready: "Ready", failed: "Didn't upload" } as const;

/** Files picked for this message, with a line for people who can't see the photo. */
export function FileTray({ files }: { files: ReturnType<typeof useChatFiles> }) {
  if (!files.picked.length) return null;
  return (
    <ul className="grid max-h-56 gap-2 overflow-y-auto">
      {files.picked.map((p) => (
        <li key={p.id} className="flex items-center gap-3 rounded-[12px] border border-line bg-card p-2">
          {fileKindOf(p.file.type) === "photo" ? <Image src={p.view} alt="" width={PHOTO.tray} height={PHOTO.tray} unoptimized className="h-16 w-16 rounded-[10px] object-cover" /> : <Icon name={fileKindOf(p.file.type) === "video" ? "video" : "file"} size={ICON.big} />}
          <div className="grid min-w-0 flex-1 gap-1">
            <span className="truncate text-[14px]">{p.file.name} <span role="status" className="text-muted">{STATE[p.state]}</span></span>
            {fileKindOf(p.file.type) === "photo" ? <input value={p.alt} onChange={(e) => files.describe(p.id, e.target.value)} aria-label="Describe the photo (optional)" placeholder="Describe it (optional)" maxLength={PHOTO.small} className="input min-h-11 py-1 text-[15px]" /> : null}
          </div>
          {p.state === "failed" ? <Button size="sm" onClick={() => void files.retry(p)}>Try again</Button> : null}
          <Button variant="ghost" size="icon" icon="close" aria-label={`Remove ${p.file.name}`} onClick={() => files.drop(p.id)} />
        </li>
      ))}
    </ul>
  );
}

import { Button } from "@core/ui";
import type { ChatMessage } from "../../domain/types";

export function ReplyingTo({ m, onClose }: { m: ChatMessage; onClose: () => void }) {
  return (
    <div className="flex items-center gap-2 border-l-[3px] border-teal pl-3">
      <p className="min-w-0 flex-1 truncate text-[14.5px] text-muted">Answering {m.mine ? "yourself" : m.sender_name}{m.card ? `: ${m.card.title}` : ""}</p>
      <Button variant="ghost" size="icon" icon="close" aria-label="Don't answer this message" onClick={onClose} />
    </div>
  );
}

import type { ReactNode } from "react";
import { everywhereReads } from "../services/everywhere-reads";
import { pieceLinks } from "../services/piece-links";

// The chat's background, the same for everyone in it: a colour from the Quiet Barn list (no gradients), or a photo
// someone in the chat chose. Plain when none is set or Admin turns backgrounds off.
export async function ChatBackground({ threadId, children }: { threadId: string; children: ReactNode }) {
  const { theme } = await everywhereReads({ theme: threadId });
  if (!theme) return <>{children}</>;
  const path = theme.photo ?? theme.image_path;
  const links = path ? await pieceLinks([{ kind: "photo", path }]) : null;
  const url = path ? links?.get(path) : undefined;
  return (
    <div data-chat-theme={theme.key ?? "photo"} className="rounded-[18px] bg-cover bg-center p-2 md:p-3"
      style={{ backgroundColor: theme.color ?? undefined, color: theme.ink ?? undefined, backgroundImage: url ? `url("${url}")` : undefined }}>
      {children}
    </div>
  );
}

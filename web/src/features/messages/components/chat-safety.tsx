import { BlockButton, ReportForm } from "@features/trust-safety";
import { myMutes } from "@features/trust-safety/server";
import { MuteButton } from "@/components/social/toggle-forms";

// Mute this chat, report the person, or block them, right on the chat.
export async function ChatSafety({ chatId, otherId, blocked }: { chatId: string; otherId: string | null; blocked?: boolean }) {
  const muted = (await myMutes())("chat", chatId);
  return (
    <section aria-label="Safety" className="flex flex-wrap items-start gap-2">
      <MuteButton kind="chat" id={chatId} muted={muted} back={`/messages/${chatId}`} label={muted ? "Unmute chat" : "Mute chat"} />
      {otherId && <ReportForm kind="member" id={otherId} what="this member" />}
      {otherId && <BlockButton userId={otherId} back="/messages" blocked={blocked} />}
    </section>
  );
}

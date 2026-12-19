import { aiChatAction } from "../actions/ai-chat-action";

// "No AI in this chat": stops Catch me up, translation, Help me write and @HorseGPT here, for everyone. Either person
// sets it in a 1:1 chat; a chat admin does in a group (the database says if I may).
export function NoAiForm({ threadId, noAi }: { threadId: string; noAi: boolean }) {
  return (
    <form action={aiChatAction} className="flex flex-wrap items-center gap-2 text-[14.5px]">
      <input type="hidden" name="thread" value={threadId} /><input type="hidden" name="tool" value="no_ai" /><input type="hidden" name="on" value={noAi ? "0" : "1"} />
      <span className="font-semibold">{noAi ? "No AI in this chat is on." : "AI features are on in this chat."}</span>
      <button type="submit" className="btn btn-secondary min-h-11">{noAi ? "Allow AI here" : "No AI in this chat"}</button>
    </form>
  );
}

import { chatWelcome } from "../services/chat-welcome";

// The chat admins' welcome note at the top of a group or team chat.
export async function WelcomeBanner({ threadId }: { threadId: string }) {
  const text = await chatWelcome(threadId);
  if (!text) return null;
  return (
    <details className="rounded-[14px] border border-line bg-soft px-4" open>
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Welcome</summary>
      <p className="whitespace-pre-line pb-3 long-text">{text}</p>
    </details>
  );
}

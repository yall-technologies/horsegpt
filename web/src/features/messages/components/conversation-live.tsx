import { chatPrefs } from "../services/chat-prefs";
import { myIdentity } from "../services/my-identity";
import { LivePresence } from "./live-presence";

// Loads my typing/online choices and identity, then joins the conversation's live channel.
export async function ConversationLive({ threadId }: { threadId: string }) {
  const [me, prefs] = await Promise.all([myIdentity(), chatPrefs()]);
  if (!me) return null;
  return <LivePresence threadId={threadId} me={me.id} name={me.name} shareTyping={prefs.showTyping} shareOnline={prefs.showOnline} />;
}

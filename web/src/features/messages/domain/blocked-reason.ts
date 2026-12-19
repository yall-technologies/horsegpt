// What dm_can_message answers, in plain words; null means you can write. The rule lives in the database
// (change file M2): no adult-to-minor private messages, only a minor's own linked parent; a parent can turn a
// minor's messages off; blocks either way.
export function messageBlockedReason(code: string | null | undefined, name: string): string | null {
  switch (code) {
    case "ok": case null: case undefined: return null;
    case "youth_rule": return `Private messages between adults and members under 18 are off. Only a linked parent can message ${name}.`;
    case "messages_off": return `Messages are off for ${name}. A parent turned them off.`;
    case "protected": return `${name} only takes new chats from people they follow.`;
    case "self": return "That's you.";
    case "signed_out": return "Sign in again to send messages.";
    default: return `You can't message ${name} right now.`;
  }
}

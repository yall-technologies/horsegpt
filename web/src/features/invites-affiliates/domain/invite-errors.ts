import { limitIn } from "@core/policy";

// Database error codes from create_invite / create_phone_invite, in plain words. Pure.
const BY_KIND: Record<"email" | "phone", [string, string][]> = {
  email: [["HG_ALREADY_MEMBER", "That email already has an account."]],
  phone: [
    ["HG_BAD_PHONE", "That doesn't look like a cell number. Check it and try again."],
    ["HG_ALREADY_MEMBER", "That number already has an account."],
  ],
};

export function inviteErrorText(message: string, kind: "email" | "phone"): string {
  if (message.includes("HG_INVITE_LIMIT")) return `You've made ${limitIn(message) ?? "all your"} invites today. You can make more tomorrow.`;
  if (message.includes("HG_INVITE_REPLACED")) return "You already made a newer link for this person. It's in this list.";
  const hit = BY_KIND[kind].find(([code]) => message.includes(code));
  return hit ? hit[1] : "The invite link wasn't made. Try again.";
}

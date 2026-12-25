// Database error codes from create_invite / create_phone_invite, in plain words. Pure.
const COMMON: [string, string][] = [["HG_INVITE_LIMIT", "You've made all the invites you can today. You can make more tomorrow."]];
const BY_KIND: Record<"email" | "phone", [string, string][]> = {
  email: [["HG_ALREADY_MEMBER", "That email already has an account."]],
  phone: [
    ["HG_BAD_PHONE", "That doesn't look like a cell number. Check it and try again."],
    ["HG_ALREADY_MEMBER", "That number already has an account."],
  ],
};

export function inviteErrorText(message: string, kind: "email" | "phone"): string {
  const hit = [...BY_KIND[kind], ...COMMON].find(([code]) => message.includes(code));
  return hit ? hit[1] : "The invite link wasn't made. Try again.";
}

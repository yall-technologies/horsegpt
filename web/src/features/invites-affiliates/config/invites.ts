// Invites and Affiliates settings. One place for the switches and fixed lists this app reads.
export const INVITE_CHANNELS = ["copy", "text", "email", "qr", "other"] as const;
export type InviteChannel = (typeof INVITE_CHANNELS)[number];

export const INVITE_LABEL_MAX = 60;

/** Cell-number invites are on only with PHONE_SIGNIN=1. */
export const phoneInvitesOn = (): boolean => process.env.PHONE_SIGNIN === "1";

export const toChannel = (v: unknown, fallback: InviteChannel = "copy"): InviteChannel =>
  (INVITE_CHANNELS as readonly string[]).includes(String(v)) ? (String(v) as InviteChannel) : fallback;

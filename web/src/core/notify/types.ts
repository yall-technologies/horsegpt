import type { Email, SendResult } from "../email/core.ts";

// How the app reaches people: email, texted codes and phone alerts. Who gets what, unsubscribes and the teen rules are decided before
// this, in the database and in each app. A provider only carries one message that was already allowed.

/** One kind of message, carried by one service. `key` is the message's own number: the same key twice sends once, where the service can do that. */
export type NotificationProvider<Message, Result> = {
  name: string;
  /** True when its settings are in place. Doesn't ask the service. */
  ready(): boolean;
  /** The service saying no is an answer, not a throw. */
  send(message: Message, key?: string): Promise<Result>;
};

export type EmailProvider = NotificationProvider<Email, SendResult> & {
  /** Asks the service whether the key works, without sending. */
  check(): Promise<{ status: number; name?: string }>;
};

export type AlertKeys = { public_key: string; private_key: string };
export type PhoneAlert = { to: { endpoint: string; p256dh: string; auth: string }; words: string; keys: AlertKeys };
/** The web status the phone maker answered with, or nothing when it couldn't be reached. */
export type AlertResult = { status: number | undefined };
export type AlertProvider = NotificationProvider<PhoneAlert, AlertResult> & { makeKeys(): AlertKeys };

export type TextProblem = { message: string; code?: string; status?: number };
type TextSaid = Promise<{ error: TextProblem | null }>;
/** The sign-in service of the person the code is for. */
export type SignInDoor = { auth: {
  signInWithOtp(o: { phone: string; options: { shouldCreateUser: boolean; data?: object } }): TextSaid;
  resend(o: { type: "sms"; phone: string }): TextSaid;
  updateUser(o: { phone: string }): TextSaid;
} };
export type TextCode = { phone: string; by: SignInDoor } & (
  | { why: "sign_in" | "join_again" | "new_number" }
  | { why: "join"; about: Record<string, unknown> }
);
export type TextProvider = NotificationProvider<TextCode, { error: TextProblem | null }>;

export type Notifier = { email: EmailProvider; text: TextProvider; alert: AlertProvider };

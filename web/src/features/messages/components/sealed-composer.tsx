"use client";
import { useRouter } from "next/navigation";
import type { FormState } from "../domain/form-state";
import { seal, type PublicJwk } from "../domain/sealed-crypto";
import { sealedAction } from "../actions/sealed-action";
import { ensureDeviceKey } from "./sealed-key-store";
import { SendBox } from "./send-box";

// The send box of a sealed chat: the words are locked on this device for every device key of the two people, then
// sent as a box HorseGPT can't open. No files, AI or translate here.
export function SealedComposer({ threadId, me, keys }: { threadId: string; me: string; keys: { id: string; mine: boolean; jwk: PublicJwk }[] }) {
  const router = useRouter();
  async function send(_: FormState, f: FormData): Promise<FormState> {
    const text = String(f.get("body") ?? "").trim();
    if (!text) return { error: "Write a message first." };
    const key = await ensureDeviceKey(me, keys.filter((k) => k.mine).map((k) => k.id)).catch(() => null);
    if (!key) return { error: "This browser can't lock messages. Use the HorseGPT app or another browser.", text };
    const readers = [...keys.filter((k) => k.id !== key.id), { id: key.id, jwk: key.publicJwk }];
    if (!keys.some((k) => !k.mine)) return { error: "The other person has no device key yet. Ask them to open Messages once.", text };
    const box = await seal(text, key, readers);
    const r = await sealedAction({ tool: "send", thread: threadId, box, clientId: String(f.get("client_id") ?? "") });
    if (r.error) return { error: r.error, text };
    router.refresh();
    return { done: true };
  }
  return <SendBox action={send} hidden={{ thread: threadId }} label="Write a sealed message" placeholder="Write a sealed message" sticky
    extra={<p className="text-[14px] text-muted">Sealed: locked on your devices. HorseGPT can&rsquo;t read it, and AI is off.</p>} />;
}

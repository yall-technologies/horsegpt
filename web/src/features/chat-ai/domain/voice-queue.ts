import { VOICE_QUEUE_MAX } from "./lane5-limits";

export type VoiceClip = { id: string; bytes: number; createdAt: number; audio?: string };

export type VoiceMode = "push_to_talk" | "hands_free";

export function enqueueClip(queue: readonly VoiceClip[], clip: VoiceClip, cap = VOICE_QUEUE_MAX): VoiceClip[] {
  const next = [...queue, clip];
  return next.length > cap ? next.slice(next.length - cap) : next;
}

export function bargeIn(speaking: boolean, userTalking: boolean): boolean {
  return speaking && userTalking;
}

const DB_NAME = "horsegpt-voice";
const STORE = "clips";

export async function saveOfflineClip(clip: VoiceClip): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await new Promise<void>((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE, { keyPath: "id" }); };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(clip);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    };
  });
}

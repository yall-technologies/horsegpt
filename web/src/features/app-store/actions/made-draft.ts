"use server";
import type { Block, MadeHead } from "../domain/blocks";
import type { AppCallResult } from "../services/app-call";

/** Stub: turns a description into a first draft of an app. */
export async function draftMadeApp(description: string): Promise<AppCallResult<{ head: MadeHead; blocks: Block[] }>> {
  void description;
  return { ok: false, error: "Not ready yet." };
}

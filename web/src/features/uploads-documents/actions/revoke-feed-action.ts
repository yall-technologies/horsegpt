"use server";
import { revalidatePath } from "next/cache";
import { revokeFeed } from "../services/revoke-feed";
import { str } from "../domain/connect-actions-shared";

export async function revokeFeedAction(f: FormData): Promise<void> {
  await revokeFeed(str(f, "id", 40));
  revalidatePath("/connect");
}

"use server";
import { revalidatePath } from "next/cache";
import { revokeFeed } from "../services/revoke-feed";
import { str } from "../domain/connect-actions-shared";
import { FIELD } from "../config/limits";

export async function revokeFeedAction(f: FormData): Promise<void> {
  await revokeFeed(str(f, "id", FIELD.id));
  revalidatePath("/connect");
}

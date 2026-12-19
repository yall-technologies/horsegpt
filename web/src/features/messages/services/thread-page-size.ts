import "server-only";
import { liveNumbers } from "@core/policy/live";

// Messages shown at a time in a conversation (system_settings.messages_thread_page, edited in Admin Studio).
export async function threadPageSize(): Promise<number> {
  return (await liveNumbers(["messages_thread_page"] as const)).messages_thread_page;
}

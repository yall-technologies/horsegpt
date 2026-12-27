"use server";
import { readLiveFlag } from "@core/policy/live-flag";

/** Whether Admin has switched receipt reading on. */
export async function receiptOnAction(): Promise<boolean> {
  return readLiveFlag("money_receipt_read");
}

import "server-only";
import type { ReactNode } from "react";
import { db } from "@core/data/db";
import { OutboxBar } from "./outbox-bar";
import { PhoneMember } from "./phone-member";

/** Around every stock screen: whose phone list this is, and that member's logs still waiting for a signal. */
export async function StockFrame({ children }: { children: ReactNode }) {
  const { userId } = await db();
  return <PhoneMember key={userId} who={userId}>{userId && <OutboxBar who={userId} />}{children}</PhoneMember>;
}

import { redirect } from "next/navigation";

// Repeating bills are part of Bills now. proxy.ts already sends this address there (moved-screens).
export default function RecurringPage() {
  redirect("/money/bills");
}

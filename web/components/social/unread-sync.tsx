"use client";
import { useEffect } from "react";

// The Notifications page knows the exact unread count (it just read the list). The menu badge comes from a
// copy kept up to 15 seconds per server, so after reading notifications it could still say "1" on screen
// while the page had nothing unread. This tells the menu the fresh number.
export const UNREAD_EVENT = "hg:unread";
let latest: number | null = null;
export function latestUnread() { return latest; }

export function UnreadSync({ count }: { count: number }) {
  useEffect(() => {
    latest = count;
    window.dispatchEvent(new CustomEvent(UNREAD_EVENT, { detail: count }));
  }, [count]);
  return null;
}

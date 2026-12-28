"use client";
import { useEffect } from "react";
import { readNotices } from "../actions/read-notices";

/** Marks the announcements on this screen as read once the person really has the screen open. */
export function ReadMark({ ids }: { ids: readonly string[] }) {
  const key = ids.join(",");
  useEffect(() => { if (key) readNotices(key.split(",")).catch(() => undefined); }, [key]);
  return null;
}

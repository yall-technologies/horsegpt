"use client";
import { useState } from "react";
import { Button } from "@core/ui";

export function FollowPushPrompt() {
  const [note, setNote] = useState<string | null>(null);
  async function ask() {
    if (!("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    if (perm === "granted" && "setAppBadge" in navigator) {
      await navigator.setAppBadge(1);
    }
    setNote(perm === "granted" ? "Follow alerts are on." : "You can turn alerts on later.");
  }
  return (
    <div className="grid gap-2">
      <Button type="button" variant="secondary" onClick={() => void ask()}>Turn on follow alerts</Button>
      {note ? <p className="text-[14px] text-muted">{note}</p> : null}
    </div>
  );
}

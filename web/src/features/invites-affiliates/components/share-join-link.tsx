"use client";
import { track } from "@features/admin-support";
import { Button } from "@core/ui";

export function ShareJoinLink({ path }: { path: string }) {
  async function share() {
    const url = `${window.location.origin}${path}`;
    if (navigator.share) {
      await navigator.share({ title: "Join HorseGPT", url, text: url });
      track("invite_sent", { action: "join_link" });
      return;
    }
    track("invite_sent", { action: "join_link" });
    window.location.href = `sms:?&body=${encodeURIComponent(url)}`;
  }
  return <Button type="button" variant="primary" onClick={() => void share()}>Share invite link</Button>;
}

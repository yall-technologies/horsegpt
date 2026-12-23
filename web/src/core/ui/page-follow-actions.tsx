"use client";

import { useState } from "react";
import { Button } from "@core/ui/button";

export type FollowMode = "none" | "follow_only" | "follow_subscribe";

export function PageFollowActions({
  entityUuid,
  entityTitle,
  initialMode = "none",
  initialFollowers = 0,
}: {
  entityUuid: string;
  entityTitle: string;
  initialMode?: FollowMode;
  initialFollowers?: number;
}) {
  const [mode, setMode] = useState<FollowMode>(initialMode);
  const [followers, setFollowers] = useState<number>(initialFollowers);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  function toggleFollow() {
    if (mode === "none") {
      setMode("follow_only");
      setFollowers((n) => n + 1);
      setStatusNote(`Following ${entityTitle}.`);
      return;
    }
    setMode("none");
    setFollowers((n) => Math.max(0, n - 1));
    setStatusNote(`Unfollowed ${entityTitle}.`);
  }

  function toggleSubscribe() {
    if (mode === "follow_subscribe") {
      setMode("follow_only");
      setStatusNote(`Subscribed updates paused for ${entityTitle}.`);
      return;
    }
    if (mode === "none") {
      setFollowers((n) => n + 1);
    }
    setMode("follow_subscribe");
    setStatusNote(`Following and subscribed to ${entityTitle} updates.`);
  }

  return (
    <div className="flex flex-wrap items-center gap-2" data-entity-uuid={entityUuid}>
      <Button
        type="button"
        variant={mode !== "none" ? "secondary" : "primary"}
        onClick={toggleFollow}
        className="min-h-12"
      >
        {mode !== "none" ? "Following" : "Follow"}
      </Button>
      <Button
        type="button"
        variant={mode === "follow_subscribe" ? "primary" : "secondary"}
        onClick={toggleSubscribe}
        className="min-h-12"
      >
        {mode === "follow_subscribe" ? "Subscribed" : "Subscribe"}
      </Button>
      <span className="text-[14px] text-muted num">
        {followers.toLocaleString()} {followers === 1 ? "follower" : "followers"}
      </span>
      {statusNote ? <span className="sr-only" role="status">{statusNote}</span> : null}
    </div>
  );
}

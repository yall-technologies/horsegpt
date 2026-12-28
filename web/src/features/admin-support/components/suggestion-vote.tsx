"use client";
import { useState, useTransition } from "react";
import { Button } from "@core/ui/button";
import { suggestionVoteAction } from "../services/suggestion-vote-action";

export function SuggestionVote({ id, voted }: { id: string; voted: boolean }) {
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const vote = () => start(async () => setFailed(!(await suggestionVoteAction(id, !voted).catch(() => false))));
  return (
    <div className="grid justify-items-start gap-2">
      <Button size="sm" variant={voted ? "primary" : "secondary"} aria-pressed={voted} disabled={busy} onClick={vote}>
        {voted ? "You voted up" : "Vote up"}
      </Button>
      {failed && <p role="alert" className="error-box">Your vote didn&apos;t save. Try again.</p>}
    </div>
  );
}

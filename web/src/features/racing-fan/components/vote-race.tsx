import { ActionForm } from "@/components/community/action-form";
import { voteRace } from "../actions/vote-race";

/** One vote a day for the best race. Voting again that day moves it. */
export function VoteRace({ cardId }: { cardId: string }) {
  return <ActionForm action={voteRace} submit="Vote race of the day" variant="secondary" hidden={{ card: cardId }} />;
}

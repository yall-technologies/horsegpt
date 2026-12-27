import { WrongButton } from "@/components/community/wrong-sheet";
import type { ClaimField } from "@/lib/community-core";
import { Icon } from "@core/ui";
import { lockClaims } from "../domain/lock-words";

/** Says which facts are locked on this horse, with the way to put one right. */
export const LockNotice = ({ target, name, locked, now }: { target: string; name: string; locked: string[]; now: Partial<Record<ClaimField, string | null>> }) => {
  const claims = lockClaims(locked);
  if (!claims.length) return null;
  return (
    <div className="notice grid gap-1" data-testid="horse-locks">
      <p className="flex items-start gap-2"><Icon name="lock" size={20} /><span>Some facts are locked because {name} is tied to its registry record. If one is wrong, send proof and a person checks it.</span></p>
      <WrongButton target={{ kind: "horse", id: target, label: name, fields: claims, current: now, needsProof: true }} label="Ask for a fix" />
    </div>
  );
};

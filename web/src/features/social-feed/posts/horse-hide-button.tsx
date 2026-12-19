"use client";
import { useActionState } from "react";
import { horseHideAction, type HorseHideState } from "./horse-hide-action";
import { Icon, buttonClass } from "@core/ui";

export function HorseHideButton({ postId, animalId }: { postId: string; animalId: string }) {
  const [s, action, pending] = useActionState<HorseHideState, FormData>(horseHideAction, {});
  if (s.done) return <p role="status" className="text-[14.5px] font-semibold text-ok">Hidden from this horse&rsquo;s page.</p>;
  return (
    <form action={action} className="grid gap-1">
      <input type="hidden" name="post" value={postId} />
      <input type="hidden" name="animal" value={animalId} />
      <button type="submit" disabled={pending} className={buttonClass("secondary", "sm", "justify-self-start")}>
        <Icon name="eyeOff" size={18} />{pending ? "Hiding…" : "Hide from this horse's page"}
      </button>
      {s.error && <p role="alert" className="text-[14.5px] text-error">{s.error}</p>}
    </form>
  );
}

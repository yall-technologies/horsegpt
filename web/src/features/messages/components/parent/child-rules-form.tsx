"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { saveChildRules } from "../../actions/save-child-rules";
import type { ChildRules } from "../../domain/types";
import { Said } from "../parts/said";
import { SwitchLine } from "../parts/switch-line";

export function ChildRulesForm({ teen, name, rules }: { teen: string; name: string; rules: ChildRules }) {
  const [r, run, busy] = useActionState(saveChildRules, {});
  return (
    <details className="rounded-[14px] border border-line bg-side px-4 py-1">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">What {name} can use</summary>
      <form onSubmit={keepTyped(run)} className="grid gap-2 pb-3">
        <input type="hidden" name="teen" value={teen} />
        <SwitchLine name="private_on" label="Private messages" why="Off means no private chats, except with a linked parent. Adults they don't know are always blocked." on={!rules.private_off} />
        <SwitchLine name="groups_on" label="Group and barn chats" why="Off means they can read these chats but can't write in them." on={!rules.groups_off} />
        <Said r={r} /><Button type="submit" variant="primary" size="sm" disabled={busy} className="justify-self-start">Save</Button>
      </form>
    </details>
  );
}

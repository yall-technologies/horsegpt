"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Dialog } from "@/components/riding/dialog";
import { Button, ButtonLink } from "@core/ui/button";
import { removeItemAction } from "../../actions/remove-item";
import { restoreItemAction } from "../../actions/restore-item";
import { undoDoneAction } from "../../actions/undo-done";
import { LOST } from "../../domain/action-result";
import type { FormChoices, ItemDetail, Named } from "../../data/item-types";
import { itemHref } from "../../domain/item-href";
import { SkipButton } from "../item-buttons";
import { ItemForm } from "../item-form/item-form";
import type { StartValues } from "../item-form/start-values";
import { say } from "../undo-bar";
import { DoneForm } from "./done-form";
import { MoveForm } from "./move-form";

export type BarProps = {
  id: string; at: string; title: string; status: "open" | "done" | "skipped" | "removed"; replaced: ItemDetail["replaced"]; canDo: boolean; canChange: boolean; repeats: boolean; today: string; day: string; time: string;
  horses: Named[]; logs: boolean; nextOn: string | null; start: StartValues; choices: FormChoices; alertsMax: number;
};
type Open = "done" | "move" | "change" | "remove" | null;

/** Everything a member can do with one date. What they may not do isn't shown. */
export function ItemBar(p: BarProps) {
  const [open, setOpen] = useState<Open>(null);
  const [pending, go] = useTransition();
  const router = useRouter();
  const shut = () => setOpen(null);
  const run = (work: () => Promise<{ ok: boolean; message: string }>) => go(async () => { const r = await work().catch(() => LOST); say(r); if (r.ok) shut(); });
  if (p.status === "removed") return p.canChange ? <Button variant="primary" icon="retry" disabled={pending} onClick={() => run(() => restoreItemAction(p.id))}>Put it back</Button> : null;
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      {p.canDo && p.status === "open" && <Button variant="primary" icon="check" className="max-sm:w-full" onClick={() => setOpen("done")}>Mark done</Button>}
      {p.replaced?.id && <ButtonLink variant="primary" icon="calendar" className="max-sm:w-full" href={itemHref(p.replaced.id)}>Open the one in its place</ButtonLink>}
      {p.canDo && p.status !== "open" && !p.replaced && <Button icon="retry" disabled={pending} onClick={() => run(() => undoDoneAction({ id: p.id, at: p.at }))}>Not done after all</Button>}
      {p.canDo && p.status === "open" && <Button icon="calendar" onClick={() => setOpen("move")}>Move</Button>}
      {p.canDo && p.status === "open" && p.repeats && <SkipButton id={p.id} at={p.at} title={p.title} size="md" />}
      {p.canChange && <Button icon="pencil" onClick={() => setOpen("change")}>Change</Button>}
      {p.canChange && <Button variant="ghost" icon="trash" onClick={() => setOpen("remove")}>Remove</Button>}
      <Dialog open={open === "done"} onClose={shut} title="Mark done"><DoneForm id={p.id} at={p.at} today={p.today} horses={p.horses} logs={p.logs} nextOn={p.nextOn} onDone={shut} /></Dialog>
      <Dialog open={open === "move"} onClose={shut} title="Move this date"><MoveForm id={p.id} at={p.at} day={p.day} time={p.time} repeats={p.repeats} onDone={shut} /></Dialog>
      <Dialog open={open === "change"} onClose={shut} title="Change this date">
        <ItemForm start={p.start} choices={p.choices} alertsMax={p.alertsMax} edit={{ id: p.id, at: p.at, repeats: p.repeats }}
          onSaved={(r) => { shut(); say(r); if (r.id) router.replace(itemHref(r.id, r.at)); router.refresh(); }} />
      </Dialog>
      <Dialog open={open === "remove"} onClose={shut} title="Remove this date">
        <div className="grid gap-4">
          <p>{p.repeats ? "This takes every date of it off the calendar. To drop just one day, use Skip." : "This takes it off the calendar."} What was already logged stays on the horse&apos;s record. You can put it back.</p>
          <div className="flex flex-wrap gap-2"><Button variant="danger" icon="trash" disabled={pending} onClick={() => run(() => removeItemAction(p.id))}>{pending ? "Removing..." : "Remove it"}</Button><Button onClick={shut}>Keep it</Button></div>
        </div>
      </Dialog>
    </div>
  );
}

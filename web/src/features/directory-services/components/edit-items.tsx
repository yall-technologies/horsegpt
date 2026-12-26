import type { ReactNode } from "react";
import { takeOff } from "../actions/page-actions";
import { BizForm } from "./biz-form";
import { Fold, Row } from "./frame";

export type EditItem = { id: string; title: string; under?: string; form?: ReactNode };
/** A list on the page editor: what's there, a way to change or remove each one, and a form to add another. */
export function EditItems({ page, kind, items, add, addLabel }: { page: string; kind: string; items: EditItem[]; add: ReactNode; addLabel: string }) {
  return (
    <>
      {items.length > 0 && (
        <ul className="grid gap-2">
          {items.map((i) => (
            <Row key={i.id}>
              <p><strong className="long-text">{i.title}</strong>{i.under && <span className="block text-[15px] text-muted long-text">{i.under}</span>}</p>
              {i.form && <Fold title={`Change ${i.title}`}>{i.form}</Fold>}
              <BizForm action={takeOff} submit="Take off my page" sure="Tap again to take it off" hidden={{ page, kind, id: i.id }} variant="ghost" size="sm" after="done" />
            </Row>
          ))}
        </ul>
      )}
      <Fold title={addLabel} open={items.length === 0}>{add}</Fold>
    </>
  );
}

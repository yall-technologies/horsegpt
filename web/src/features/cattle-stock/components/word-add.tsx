"use client";
import { useId } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { STOCK_STATUSES } from "@/lib/stock-use";
import { addWordAction } from "../actions/add-word";
import { TEXT } from "../config/limits";
import type { ListKey } from "../domain/types";
import { StockForm } from "./stock-form";

/** Adds a word to one list. A status also says which built-in status it acts like. */
export function WordAdd({ list, title }: { list: ListKey; title: string }) {
  const id = useId();
  return (
    <StockForm action={addWordAction} hidden={{ list }} variant="secondary" icon="plus" submit={<>Add<span className="sr-only"> to {title.toLowerCase()}</span></>}>
      <Field label="Your own word" htmlFor={`${id}-w`}><TextInput id={`${id}-w`} name="word" required maxLength={TEXT.word} autoComplete="off" /></Field>
      {list === "status" && (
        <Field label="Acts like" htmlFor={`${id}-a`}>
          <Select id={`${id}-a`} name="acts_as" required defaultValue="">
            <option value="">Pick one</option>
            {STOCK_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </Field>
      )}
    </StockForm>
  );
}

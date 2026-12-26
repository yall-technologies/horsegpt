"use client";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { sellAction } from "../actions/sell";
import { TEXT } from "../config/limits";
import { AD_TITLE_MAX } from "../domain/sell-facts";
import type { Held } from "../domain/hold";
import { HeldNotice } from "./held-notice";
import { StockForm } from "./stock-form";

const STATE_LETTERS = 2;
const ABOUT_ROWS = 6;

// The few things an ad needs, filled in from the records.
export function SellForm({ ids, title, about, held }: { ids: string[]; title: string; about: string; held: Held[] }) {
  return (
    <StockForm action={sellAction} submit="Make the ad" icon="check" hidden={{ ids: ids.join(",") }}>
      <Field label="Title" htmlFor="sell-title"><TextInput id="sell-title" name="title" required maxLength={AD_TITLE_MAX} defaultValue={title} autoComplete="off" /></Field>
      <Field label="About them" htmlFor="sell-about"><TextArea id="sell-about" name="about" rows={ABOUT_ROWS} maxLength={TEXT.notes} defaultValue={about} /></Field>
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_8rem]">
        <Field label="Price for all (optional)" htmlFor="sell-price" hint="Leave it empty for Call for price."><TextInput id="sell-price" name="price" inputMode="decimal" maxLength={TEXT.tag} aria-describedby="sell-price-hint" autoComplete="off" /></Field>
        <Field label="City" htmlFor="sell-city"><TextInput id="sell-city" name="city" maxLength={TEXT.name} /></Field>
        <Field label="State" htmlFor="sell-state"><TextInput id="sell-state" name="state" maxLength={STATE_LETTERS} autoCapitalize="characters" /></Field>
      </div>
      <HeldNotice held={held} />
      <p className="text-muted">This makes a draft. Add photos on the next screen, then publish.</p>
    </StockForm>
  );
}

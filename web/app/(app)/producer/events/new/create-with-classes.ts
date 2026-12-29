"use server";
import { templateUseAction } from "@features/producer-office/server";
import type { OfficeResult } from "@/components/producer/office-form";
import { createEventAction } from "../../office-actions";

const MADE = /\/producer\/events\/([0-9a-f-]{36})/;

/** Create the event, then add the chosen class list before the new page opens. */
export async function createWithClassesAction(prev: OfficeResult, f: FormData): Promise<OfficeResult> {
  try {
    return await createEventAction(prev, f);
  } catch (e) {
    // A made event ends in a redirect, which arrives here as a thrown value naming the new page.
    const made = MADE.exec(String((e as { digest?: unknown }).digest ?? ""))?.[1];
    if (made && f.get("template")) {
      f.set("event", made);
      await templateUseAction(null, f);
    }
    throw e;
  }
}

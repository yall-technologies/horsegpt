import { DeskForm } from "@core/desk/desk-form";
import { LongField } from "@core/desk/fields";
import { Part } from "@core/desk/bits";
import { stepProject } from "../actions/step-project";
import type { Project } from "../data/books";

const NOTE_MAX = 1000;

/** The family hands a book in; a leader who isn't family signs it or sends it back. */
export function BookSteps({ book, family, leads }: { book: Project; family: boolean; leads: boolean }) {
  if (book.status === "open" && family) return (
    <Part id="hand" title="Ready?">
      <p className="text-muted">A leader reads it and signs it, or sends it back. Save your changes first.</p>
      <DeskForm action={stepProject} submit="Hand it in" hidden={{ project: book.id, step: "hand_in" }} />
    </Part>
  );
  if (book.status === "handed_in" && leads && !family) return (
    <Part id="sign" title="Sign this book">
      <p className="text-muted">Once signed, nobody can change it.</p>
      <DeskForm action={stepProject} submit="Sign it" hidden={{ project: book.id, step: "sign" }}><LongField name="note" label="A note to the rider" max={NOTE_MAX} /></DeskForm>
      <DeskForm action={stepProject} submit="Send it back" variant="secondary" hidden={{ project: book.id, step: "back" }}><LongField name="note" label="What needs fixing" max={NOTE_MAX} required /></DeskForm>
    </Part>
  );
  return null;
}

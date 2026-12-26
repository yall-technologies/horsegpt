import { startTransition, type FormEvent } from "react";

/** Sends a form by hand, so what was typed stays in the boxes when saving fails (a form action empties them).
 *  The pressed button's own name and value go along, as they would with a plain form. */
export const keepTyped = (run: (f: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const typed = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
  startTransition(() => run(typed));
};

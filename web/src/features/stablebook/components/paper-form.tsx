"use client";
import { useActionState } from "react";
import { Said as Answer } from "@features/my-horses";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { makePapers } from "../actions/make-papers";
import { BREED_PAPERS, type BreedPapers, type Said } from "../domain/papers";

/** Make papers from the horse's page as it is now. */
export function PaperForm({ animalId, first, again }: { animalId: string; first: BreedPapers; again: boolean }) {
  const [s, make, making] = useActionState<Said, FormData>(makePapers, null);
  return (
    <form action={make} onSubmit={keepTyped(make)} className="grid gap-4">
      <input type="hidden" name="animal" value={animalId} />
      <p>Anyone with the code can check the paper and see the horse&rsquo;s facts, but no person&rsquo;s name.</p>
      <fieldset className="grid gap-2"><legend className="mb-1 font-semibold">What is true about the breed papers?</legend>
        {BREED_PAPERS.map(([k, words]) => <label key={k} className="flex min-h-12 items-center gap-3 rounded-[12px] border border-line bg-card px-3"><input type="radio" name="breed_papers" value={k} defaultChecked={k === first} className="h-5 w-5 shrink-0 accent-teal" />{words}</label>)}</fieldset>
      <Button type="submit" variant="primary" disabled={making}>{making ? "Making…" : again ? "Make new papers" : "Make papers"}</Button>
      <Answer s={s} />
    </form>
  );
}

import { Button } from "@core/ui/button";

const WORDS_MAX = 60;

/** Searches the shared apps. A plain form, so the words stay in the address. */
export function MadeSearch({ words }: { words: string }) {
  return (
    <form action="/apps/made" role="search" className="flex flex-wrap gap-2">
      <input type="search" name="q" defaultValue={words} maxLength={WORDS_MAX} placeholder="Find an app a member made" aria-label="Find an app a member made" className="input min-w-0 flex-1 basis-52" />
      <Button type="submit" size="sm">Search</Button>
    </form>
  );
}

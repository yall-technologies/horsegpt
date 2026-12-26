import { Button, type ButtonVariant } from "@core/ui";

const SEARCH_MAX = 200;

/** A plain search box for all of Learn. It works with no script. */
export function LearnSearchBox({ q = "", variant = "secondary" }: { q?: string; variant?: ButtonVariant }) {
  return (
    <form action="/learn/search" method="get" role="search" aria-label="Search Learn" className="grid gap-2">
      <div className="field">
        <label htmlFor="learn-q">Search Learn</label>
        <input id="learn-q" name="q" type="search" enterKeyHint="search" className="input" defaultValue={q} minLength={2} maxLength={SEARCH_MAX} required aria-describedby="learn-q-hint" />
        <p id="learn-q-hint" className="hint">You can type a problem, such as &ldquo;won&rsquo;t load&rdquo; or &ldquo;hard to catch&rdquo;.</p>
      </div>
      <Button type="submit" variant={variant} className="w-full sm:w-auto sm:justify-self-start">Search</Button>
    </form>
  );
}

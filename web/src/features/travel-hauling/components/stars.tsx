import { STARS_MAX } from "./haul-limits";

// Ratings: said in words, and picked with plain radio buttons.
const CHOICES = Array.from({ length: STARS_MAX }, (_, i) => i + 1);

export function StarsShow({ stars }: { stars: number }) {
  return (
    <p className="font-semibold">
      <span aria-hidden="true" className="text-teal">{CHOICES.map((n) => (n <= Math.round(stars) ? "★" : "☆")).join("")} </span>
      {stars} out of {CHOICES.length} stars
    </p>
  );
}

export function StarsInput({ value }: { value?: number }) {
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-1 font-semibold">Stars, {CHOICES.length} is best</legend>
      <div className="flex flex-wrap gap-2">
        {CHOICES.map((n) => (
          <label key={n} className="flex min-h-12 min-w-12 cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-line bg-card px-3 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
            <input type="radio" name="stars" value={n} required defaultChecked={value === n} className="h-5 w-5 accent-[var(--color-teal)]" />
            {n}<span className="sr-only">{n === 1 ? " star" : " stars"}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

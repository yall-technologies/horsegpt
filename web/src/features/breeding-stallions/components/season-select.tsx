"use client";
import { useEffect, useState } from "react";
import { Field, Select } from "@/components/care/fields";
import { seasonChoices } from "../actions/season-choices";
import { firstSeason, type SeasonChoice } from "../domain/season-choice";

/** Which season. For a member's stallion each year says its fee and places, and a closed year can't be picked. */
export function SeasonSelect({ id, stallion, year }: { id: string; stallion: string | null; year: number }) {
  const [choices, setChoices] = useState<SeasonChoice[]>([]);
  const [picked, setPicked] = useState(year);
  useEffect(() => {
    let current = true;
    const show = (found: SeasonChoice[]) => { if (current) { setChoices(found); setPicked((p) => firstSeason(found, p)); } };
    if (stallion) seasonChoices(stallion).then(show, () => show([])); else queueMicrotask(() => show([]));
    return () => { current = false; };
  }, [stallion]);
  const words = (y: number) => choices.find((c) => c.year === y);
  return (
    <Field label="Season" htmlFor={id}>
      <Select id={id} name="season" value={String(picked)} onChange={(e) => setPicked(Number(e.target.value))}>
        {(stallion ? [year, year + 1] : [year + 1, year, year - 1]).map((y) => (
          <option key={y} value={y} disabled={words(y)?.open === false}>{words(y) ? `${y}: ${words(y)?.words}` : y}</option>
        ))}
      </Select>
    </Field>
  );
}

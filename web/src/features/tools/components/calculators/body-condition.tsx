"use client";
import { useState } from "react";
import { cx } from "@core/ui/cx";
import { Answer, Source } from "../calc-parts";
import { SaveToHorse } from "../horse-link";
import { HENNEKE, conditionTone } from "../../domain/body-condition";

export function BodyConditionCalc() {
  const [score, setScore] = useState<number | null>(null);
  const h = HENNEKE.find((x) => x.score === score);
  return (
    <div className="grid gap-4">
      <fieldset>
        <legend className="mb-2 font-semibold">Pick the score that looks most like your horse</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-9">
          {HENNEKE.map((x) => (
            <button key={x.score} type="button" aria-pressed={score === x.score} onClick={() => setScore(x.score)}
              className={cx("min-h-14 rounded-[12px] border-[1.5px] text-[20px] font-bold", score === x.score ? "border-teal bg-teal text-white" : "border-line bg-card hover:bg-soft")}>
              <span className="sr-only">Score </span>{x.score}
            </button>
          ))}
        </div>
      </fieldset>
      <Answer empty="Tap a number to read what it looks like and what to do." tone={h ? conditionTone(h.name) : "ok"}>
        {h && <>
          <p className="text-[20px] font-bold"><span>{h.score}</span>: <span>{h.name}</span></p>
          <p className="mt-1"><span className="font-semibold">Looks and feels like:</span> <span>{h.looks}</span></p>
          <p className="mt-1"><span className="font-semibold">What to do:</span> <span>{h.advice}</span></p>
        </>}
      </Answer>
      {h && <SaveToHorse kind="body_condition" result={`${h.score} of 9 (${h.name})`} details="Scored by eye and hand with the Henneke scale." />}
      <details className="rounded-[14px] border border-line bg-card p-4">
        <summary className="min-h-11 cursor-pointer font-semibold">See all nine scores</summary>
        <ol className="mt-2 grid gap-2">
          {HENNEKE.map((x) => <li key={x.score}><span className="font-semibold">{x.score}.</span> <span className="font-semibold">{x.name}</span>. <span>{x.looks}</span></li>)}
        </ol>
      </details>
      <Source>Henneke and others, Equine Veterinary Journal, 1983. Feel with your hand as well as looking: a winter coat hides a lot.</Source>
    </div>
  );
}

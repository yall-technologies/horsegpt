"use client";
import { useId, useState } from "react";
import { Answer, Big, Grid, Line, Num, Source, n } from "../calc-parts";
import { courseTime } from "../../domain/course";
import { ftToM, lengthUnit, type Units } from "@/lib/units-system";

export function CourseTime({ units }: { units: Units }) {
  const id = useId();
  const [length, setLength] = useState("");
  const [speed, setSpeed] = useState("");
  const metres = (s: string) => (units === "metric" ? n(s) : ftToM(n(s)));
  const r = courseTime(metres(length), metres(speed));
  return (
    <div className="grid gap-4">
      <h2 className="text-[19px]">Jump course time</h2>
      <Grid>
        <Num id={`${id}-l`} label="Course length" unit={lengthUnit(units)} value={length} set={setLength} />
        <Num id={`${id}-s`} label="Speed" unit={units === "metric" ? "metres a minute" : "feet a minute"} value={speed} set={setSpeed} hint="The speed set for your class." />
      </Grid>
      <Answer testId="course-answer" empty="Type the course length and the speed to see the time allowed.">
        {r && <>
          <Big><span>{r.allowed}</span> <span>seconds allowed</span></Big>
          <Line label="Time limit in seconds:">{r.limit}</Line>
        </>}
      </Answer>
      <Source>FEI jumping rules: time allowed is length divided by speed, rounded up to the next second. The limit is twice the time allowed.</Source>
    </div>
  );
}

"use client";
import { useId } from "react";
import { Button, Icon } from "@core/ui";
import { cx } from "@core/ui/cx";
import { elName, inCourse, type Layout } from "../../domain/arena";

type Props = { layout: Layout; selected: string | null; onSelect: (id: string) => void; onMove: (id: string, dir: -1 | 1) => void; onRemove: (id: string) => void };

/** The course in order. Letters only mark the arena, so they are not listed: pick them on the drawing. */
export function CourseOrder({ layout: l, selected, onSelect, onMove, onRemove }: Props) {
  const id = useId();
  const course = l.elements.filter(inCourse);
  return (
    <section aria-labelledby={id} className="rounded-[16px] border border-line bg-card p-4">
      <h2 id={id} className="mb-2 text-[17px]">Course order</h2>
      {course.length === 0 ? <p className="text-muted">Nothing in the course yet. Use the buttons above the arena to add barrels, jumps, poles and cones.</p> : (
        <ol className="divide-y divide-line">
          {course.map((e, i) => {
            const name = elName(l.elements, e.id);
            return (
              <li key={e.id} className={cx("flex min-h-12 items-center gap-1", selected === e.id && "bg-teal-soft")}>
                <button type="button" aria-current={selected === e.id ? "true" : undefined} className="min-h-12 min-w-0 flex-1 truncate px-2 text-left font-semibold" onClick={() => onSelect(e.id)}>{name}</button>
                <Button size="icon" variant="ghost" aria-label={`Move ${name} earlier`} disabled={i === 0} onClick={() => onMove(e.id, -1)}><Icon name="chevronDown" className="rotate-180" /></Button>
                <Button size="icon" variant="ghost" aria-label={`Move ${name} later`} disabled={i === course.length - 1} onClick={() => onMove(e.id, 1)}><Icon name="chevronDown" /></Button>
                <Button size="icon" variant="ghost" aria-label={`Remove ${name}`} onClick={() => onRemove(e.id)}><Icon name="trash" /></Button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

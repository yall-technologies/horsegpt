import type { Metadata } from "next";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { AddExercise } from "../components/exercises/add-exercise";
import { ExerciseList, type ExerciseCard } from "../components/exercises/exercise-list";
import { loadPlanLists } from "../data/plan-lists";

export const exercisesMetadata: Metadata = { title: "Exercises" };

export async function ExercisesPage() {
  const lists = await loadPlanLists(true);
  const view = (e: (typeof lists.exercises)[number]): ExerciseCard => ({ id: e.id, key: e.key, label: e.label, detail: e.detail, mine: e.mine });
  const own = lists.exercises.filter((e) => e.mine || e.builtIn).map(view);
  const shared = lists.exercises.filter((e) => !e.mine && !e.builtIn).map(view);
  return (
    <>
      <PageHeader title="Exercises" sub="Shorten them for young, unfit or older horses, and ask your trainer or vet when bringing a horse back from time off." />
      {lists.failed ? <ErrorState title="The exercises didn't load." body="Reload the page to try again." /> : (
        <div className="grid gap-4">
          {own.length || shared.length
            ? <ExerciseList own={own} shared={shared} groups={lists.groups} />
            : <EmptyState icon="calendar" title="No exercises yet" body="Add your first one below, then put it in a training plan." />}
          <Card className="max-w-4xl">
            <details>
              <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Add your own</summary>
              <div className="mt-3"><AddExercise groups={lists.groups} /></div>
            </details>
          </Card>
        </div>
      )}
    </>
  );
}

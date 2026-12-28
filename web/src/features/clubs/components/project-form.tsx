import { choicesOf } from "@core/desk/choices";
import { DeskForm } from "@core/desk/desk-form";
import { LongField, PickField, TextField } from "@core/desk/fields";
import { ask } from "@core/desk/call";
import { liveText } from "@core/policy/live";
import { saveProject } from "../actions/save-project";
import type { Project } from "../data/books";
import { StoryBox } from "./story-box";

const GOALS_MAX = 3000;
type Horse = { id: string; name: string | null; barn_name: string | null };
type Props = { group: string; rider: string; project?: Project; canDraft?: boolean };

export async function ProjectForm({ group, rider, project, canDraft }: Props) {
  const [kinds, horses] = await Promise.all([liveText("club_project_kinds").then(choicesOf), ask<Horse>("my_horses")]);
  const choices = horses.rows.map((h) => ({ code: h.id, name: h.barn_name || h.name || "Unnamed horse" }));
  if (project?.animal_id && !choices.some((c) => c.code === project.animal_id)) choices.push({ code: project.animal_id, name: "The horse on this book" });
  return (
    <DeskForm action={saveProject} submit={project ? "Save the book" : "Start this book"} hidden={{ group, rider, project: project?.id }} keep={Boolean(project)} go={!project}>
      <TextField name="title" label="Name of the book" max={120} required value={project?.title} placeholder="My horse year" />
      <PickField name="kind" label="What it's about" choices={kinds} value={project?.kind} required />
      <PickField name="animal_id" label="Horse" none="No horse" choices={choices} value={project?.animal_id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField name="from_on" label="First day" type="date" hint="Empty uses the season." value={project?.from_on} />
        <TextField name="to_on" label="Last day" type="date" hint="Empty uses the season." value={project?.to_on} />
      </div>
      <LongField name="goals" label="Goals" max={GOALS_MAX} value={project?.goals} />
      {project && <StoryBox project={project.id} value={project.story} canDraft={Boolean(canDraft)} />}
    </DeskForm>
  );
}

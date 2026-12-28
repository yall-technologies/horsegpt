import "server-only";
import { exerciseGroups } from "../domain/exercises";
import { rideList } from "./lists";
import { loadRideRules } from "./load-rules";

/** The exercises, timed sessions and group names plans are made of. others: also the ones members share (for names on a plan). */
export async function loadPlanLists(others = false) {
  const rules = await loadRideRules();
  const [ex, se, groups] = await Promise.all([rideList("exercise", others), rideList("session", others), rideList("workout_group")]);
  return {
    exercises: ex.rows, sessions: rules.on.sessions ? se.rows : [], groups: exerciseGroups(groups.rows, ex.rows),
    failed: ex.failed || se.failed || groups.failed,
  };
}

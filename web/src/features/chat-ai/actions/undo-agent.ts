"use server";
import type { Outcome } from "../domain/agent-engine-shared";
import { undoAction } from "../services/undo-action";
import { done } from "../domain/agent-actions-shared";

export async function undoAgent(id: string): Promise<Outcome> { return done(await undoAction(id)); }

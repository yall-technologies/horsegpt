"use server";
import type { Outcome } from "../domain/agent-engine-shared";
import { confirmAction } from "../services/confirm-action";
import { done } from "../domain/agent-actions-shared";

export async function confirmAgent(id: string): Promise<Outcome> { return done(await confirmAction(id)); }

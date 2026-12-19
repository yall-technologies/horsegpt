"use server";
import type { Outcome } from "../domain/agent-engine-shared";
import { cancelAction } from "../services/cancel-action";
import { done } from "../domain/agent-actions-shared";

export async function cancelAgent(id: string): Promise<Outcome> { return done(await cancelAction(id)); }

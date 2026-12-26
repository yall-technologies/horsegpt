import "server-only";
import { ask } from "@core/desk/call";
import type { Consent } from "../domain/types";

export const myConsents = () => ask<Consent>("pro_consents_mine");

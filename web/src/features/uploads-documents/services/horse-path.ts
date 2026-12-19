import "server-only";
import { AppHorse } from "../domain/app-records-shared";

export const horsePath = (a: Pick<AppHorse, "id" | "name" | "registry_ref">) =>
  a.registry_ref ? `/horses/${encodeURIComponent(a.registry_ref)}?name=${encodeURIComponent(a.name)}` : `/horses/a-${a.id}`;

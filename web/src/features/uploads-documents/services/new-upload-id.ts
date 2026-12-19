import "server-only";
import { randomUUID } from "node:crypto";

export function newUploadId() {
  return randomUUID();
}

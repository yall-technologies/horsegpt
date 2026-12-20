import type { Metadata } from "next";
import { AuditLog } from "@features/admin-support/server";
export const metadata: Metadata = { title: "Audit log (admin)" };
export default AuditLog;

import type { Metadata } from "next";
import { Corrections } from "@features/trust-safety/server";

export const metadata: Metadata = { title: "Correct a record" };
export const dynamic = "force-dynamic";
export default Corrections;

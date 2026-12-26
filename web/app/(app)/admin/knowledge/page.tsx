import type { Metadata } from "next";
import { Knowledge } from "@features/admin-support/server";
export const metadata: Metadata = { title: "Knowledge sources (admin)" };
export const maxDuration = 120; // a long rulebook is fetched, read and split in one go
export default Knowledge;

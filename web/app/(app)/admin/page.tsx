import type { Metadata } from "next";
import { AdminHome } from "@features/admin-support/server";
import { StudioHome, isStudioRequest, studioHomeMetadata } from "@features/admin-studio/server";

export async function generateMetadata(): Promise<Metadata> {
  return (await isStudioRequest()) ? studioHomeMetadata : { title: "Admin" };
}

export default async function AdminPage() {
  return (await isStudioRequest()) ? <StudioHome /> : <AdminHome />;
}

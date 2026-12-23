"use client";
import { STUDIO_SECTIONS, StudioTabs } from "@features/admin-studio";

// Unified Founder OS navigation shared across all product-admin screens so admin.horsegpt.com
// presents one seamless 6-pillar rail and Cmd+K palette with zero host ping-pong.
export const ADMIN_SECTIONS = STUDIO_SECTIONS;

export function AdminTabs() {
  return <StudioTabs />;
}

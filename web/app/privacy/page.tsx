import { permanentRedirect } from "next/navigation";

// The full Privacy Policy now lives at /legal/privacy. This route stays so old links (Play listing) keep working.
export default function PrivacyRedirect() {
  permanentRedirect("/legal/privacy");
}

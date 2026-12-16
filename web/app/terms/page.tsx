import { permanentRedirect } from "next/navigation";

// The Terms of Service live at /legal/terms. This route stays so a plain /terms link works, like /privacy.
export default function TermsRedirect() {
  permanentRedirect("/legal/terms");
}

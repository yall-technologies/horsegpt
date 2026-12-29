import type { TextProvider } from "./types.ts";

// The only texts the app sends itself are sign-in codes. Supabase makes and checks the code; the company that carries the text is
// picked in Supabase's own settings.
export const supabaseText: TextProvider = {
  name: "supabase",
  ready: () => true, // the Admin switch phone_signin is asked before this
  async send(code) {
    const { by: { auth }, phone } = code;
    switch (code.why) {
      case "sign_in": return { error: (await auth.signInWithOtp({ phone, options: { shouldCreateUser: false } })).error };
      case "join": return { error: (await auth.signInWithOtp({ phone, options: { shouldCreateUser: true, data: code.about } })).error };
      case "join_again": return { error: (await auth.resend({ type: "sms", phone })).error };
      case "new_number": return { error: (await auth.updateUser({ phone })).error };
    }
  },
};

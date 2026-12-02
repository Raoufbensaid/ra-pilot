import { findApp } from "@ra/apps";
import { SignInScreen } from "@ra/auth";
import { language } from "@/i18n";
import { supabaseConfigured } from "@/lib/supabase";

export default function SignIn() {
  const app = findApp("support");
  return (
    <SignInScreen
      appName={app?.name ?? "Ra Support"}
      tagline={app?.tagline[language] ?? ""}
      configured={supabaseConfigured}
    />
  );
}

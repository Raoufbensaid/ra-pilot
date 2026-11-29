import { findApp } from "@ra/apps";
import { SignInScreen } from "@ra/auth";
import { useTranslation } from "react-i18next";
import { supabaseConfigured } from "@/lib/supabase";

export default function SignIn() {
  const { t } = useTranslation();
  return (
    <SignInScreen
      appName={findApp("pilot")?.name ?? "Ra Pilot"}
      tagline={t("auth.tagline")}
      configured={supabaseConfigured}
    />
  );
}

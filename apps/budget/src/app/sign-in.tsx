import { findApp } from "@ra/apps";
import { SignInScreen } from "@ra/auth";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { chooseGuest } from "@/lib/guest";
import { supabaseConfigured } from "@/lib/supabase";

export default function SignIn() {
  const { t } = useTranslation();
  return (
    <SignInScreen
      appName={findApp("budget")?.name ?? "Ra Budget"}
      tagline={t("auth.tagline")}
      configured={supabaseConfigured}
      guest={{
        label: t("guest.continue"),
        hint: t("guest.continueHint"),
        onPress: () => {
          chooseGuest();
          router.replace("/");
        },
      }}
    />
  );
}

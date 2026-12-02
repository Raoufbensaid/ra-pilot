/** Page publique d'un lien de partage : sans compte, adresse du fichier valable 60 s. */
import { BrandMark, Button, Card, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Platform, ScrollView, View } from "react-native";
import { openShare } from "@/features/api";
import { language } from "@/i18n";

export default function SharedDocument() {
  const { t } = useTranslation();
  const c = useTheme();
  const { token } = useLocalSearchParams<{ token: string }>();
  const [info, setInfo] = useState<Awaited<ReturnType<typeof openShare>> | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    openShare(String(token))
      .then(setInfo)
      .catch(() => setError(true));
  }, [token]);

  const download = () => {
    if (!info) return;
    if (Platform.OS === "web") window.location.assign(info.url);
    else void Linking.openURL(info.url);
  };

  return (
    <ScrollView
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        padding: space.lg,
        backgroundColor: c.background,
      }}
    >
      <View style={{ width: "100%", maxWidth: 520, alignSelf: "center" }}>
        <Card>
          <BrandMark name="Ra Docs" />
          <Text style={[textStyles.title, { color: c.text }]}>
            {info?.title ?? t("share.title")}
          </Text>
          {error ? <Notice tone="error" text={t("share.invalid")} /> : null}
          {info ? (
            <>
              <Text style={[textStyles.body, { color: c.textSecondary }]}>
                {info.file_name} · {Math.max(1, Math.round(info.size_bytes / 1024))} Ko
              </Text>
              <Text style={[textStyles.meta, { color: c.textFaint }]}>
                {t("share.expires", {
                  date: new Date(info.expires_at).toLocaleDateString(language),
                })}
              </Text>
              <Button label={t("share.download")} onPress={download} />
            </>
          ) : null}
        </Card>
      </View>
    </ScrollView>
  );
}

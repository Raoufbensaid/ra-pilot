import { useTheme } from "@ra/ui";
import { Tabs } from "expo-router";
import { Building2, FileText, Users } from "lucide-react-native";
import { useTranslation } from "react-i18next";

export default function AppTabsLayout() {
  const { t } = useTranslation();
  const c = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.textMuted,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
        sceneStyle: { backgroundColor: c.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("tabs.quotes"),
          tabBarIcon: ({ color, size }) => (
            <FileText color={color} size={size} strokeWidth={1.75} />
          ),
        }}
      />
      <Tabs.Screen
        name="clients"
        options={{
          title: t("tabs.clients"),
          tabBarIcon: ({ color, size }) => <Users color={color} size={size} strokeWidth={1.75} />,
        }}
      />
      <Tabs.Screen
        name="company"
        options={{
          title: t("tabs.company"),
          tabBarIcon: ({ color, size }) => (
            <Building2 color={color} size={size} strokeWidth={1.75} />
          ),
        }}
      />
    </Tabs>
  );
}

import Ionicons from "@expo/vector-icons/Ionicons";
import { Redirect, Tabs } from "expo-router";
import { useSession } from "@/lib/session";
import { color, font } from "@/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
const icon = (name: IconName) => ({ color: c, size }: { color: unknown; size: number }) => (
  <Ionicons name={name} color={typeof c === "string" ? c : undefined} size={size} />
);

export default function TabsLayout() {
  const { ready, signedIn } = useSession();
  if (!ready) return null;
  if (!signedIn) return <Redirect href="/login" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.denim,
        tabBarInactiveTintColor: color.muted,
        tabBarLabelStyle: { fontFamily: font.medium, fontSize: 12 },
        tabBarStyle: { backgroundColor: color.surface, borderTopColor: color.line },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Deals", tabBarIcon: icon("pricetags-outline") }} />
      <Tabs.Screen name="trends" options={{ title: "Trends", tabBarIcon: icon("trending-up-outline") }} />
      <Tabs.Screen name="purchased" options={{ title: "Gekauft", tabBarIcon: icon("bag-check-outline") }} />
      <Tabs.Screen name="settings" options={{ title: "Einstellungen", tabBarIcon: icon("options-outline") }} />
    </Tabs>
  );
}

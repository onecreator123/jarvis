import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { DealCard } from "@/components/DealCard";
import { Button, Chip, Notice, Screen, styles } from "@/components/ui";
import { data } from "@/lib/data";
import { type Deal, type Platform, PLATFORM_LABEL } from "@/lib/types";

const MARGINS = [0, 10, 20, 30];
const PLATFORMS: (Platform | null)[] = [null, "ebay", "vinted", "kleinanzeigen"];

export default function Deals() {
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [minMargin, setMinMargin] = useState(0);
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setDeals(await data.listDeals({ minMargin, platform }));
      setError(null);
    } catch (e) {
      setError(`Deals konnten nicht geladen werden: ${e instanceof Error ? e.message : e}`);
    }
  }, [minMargin, platform]);

  useFocusEffect(useCallback(() => {
    load();
  }, [load]));

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <Screen title="Deals" refreshing={refreshing} onRefresh={refresh}>
      <Button label="Vinted-Deal prüfen" kind="secondary" onPress={() => router.push("/check")} />
      {data.demo && <Notice>Demo: Das sind Beispieldaten. Echte Deals erscheinen, sobald Jarvis online ist.</Notice>}
      <View style={{ gap: 8 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {MARGINS.map((m) => (
            <Chip key={m} label={m ? `ab ${m} € Marge` : "Jede Marge"} active={minMargin === m} onPress={() => setMinMargin(m)} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {PLATFORMS.map((p) => (
            <Chip key={p ?? "all"} label={p ? PLATFORM_LABEL[p] : "Alle Plattformen"} active={platform === p} onPress={() => setPlatform(p)} />
          ))}
        </ScrollView>
      </View>
      {error && <Notice tone="error">{error}</Notice>}
      {deals?.length === 0 && (
        <Notice>
          {minMargin || platform
            ? "Keine Deals für diesen Filter. Stell den Filter weiter."
            : "Noch keine Deals. Jarvis sucht alle 10 Minuten."}
        </Notice>
      )}
      <View style={{ gap: 14, paddingTop: 6 }}>
        {deals?.map((d) => <DealCard key={d.id} deal={d} onPress={() => router.push(`/deal/${d.id}`)} />)}
      </View>
      {deals && deals.length > 0 && <Text style={styles.muted}>Beste Deals oben, sortiert nach Score.</Text>}
    </Screen>
  );
}

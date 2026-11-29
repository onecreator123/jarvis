import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { PurchaseCard } from "@/components/PurchaseCard";
import { Notice, Screen, styles } from "@/components/ui";
import { data } from "@/lib/data";
import { formatEuro } from "@/lib/format";
import { purchaseTotals } from "@/lib/purchase";
import type { Purchase } from "@/lib/types";
import { color, font } from "@/theme";

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[s.stat, tone ? { color: tone } : null]}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

export default function Purchased() {
  const [items, setItems] = useState<Purchase[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await data.listPurchases());
    } catch (e) {
      setError(`Gekaufte Artikel konnten nicht geladen werden: ${e instanceof Error ? e.message : e}`);
    }
  }, []);
  useFocusEffect(useCallback(() => {
    load();
  }, [load]));

  const t = purchaseTotals(items ?? []);

  return (
    <Screen title="Gekauft">
      {items && items.length > 0 && (
        <View style={[styles.card, s.stats]}>
          <Stat label="investiert" value={formatEuro(t.invested)} />
          <Stat label="verkauft" value={formatEuro(t.revenue)} />
          <Stat label="Gewinn" value={formatEuro(t.profit)} tone={t.profit >= 0 ? color.profit : color.warn} />
        </View>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {items?.length === 0 && (
        <Notice>Noch nichts gekauft. Öffne einen Deal und tippe auf „Gekauft“, dann bekommst du hier deinen Inseratstext.</Notice>
      )}
      {items?.map((p) => (
        <PurchaseCard
          key={p.id}
          p={p}
          onChange={async (patch) => {
            try {
              await data.updatePurchase(p.id, patch);
              await load();
            } catch (e) {
              setError(`Speichern hat nicht geklappt: ${e instanceof Error ? e.message : e}`);
            }
          }}
        />
      ))}
    </Screen>
  );
}

const s = StyleSheet.create({
  stats: { flexDirection: "row", gap: 12 },
  stat: { fontFamily: font.black, fontSize: 20, color: color.ink },
});

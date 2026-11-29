import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { Button, Chip, Field, Notice, Screen, styles } from "@/components/ui";
import { data } from "@/lib/data";
import { formatEuro } from "@/lib/format";
import { useSession } from "@/lib/session";
import type { AppSettings, Search, ThresholdKey } from "@/lib/types";
import { color, font } from "@/theme";

const SUGGESTIONS = ["Polo Ralph Lauren Hoodie", "Carhartt Jacke", "Stone Island", "The North Face Jacke", "Nike Vintage"];

const THRESHOLDS: { key: ThresholdKey; label: string; hint: string; options: number[]; field: keyof AppSettings }[] = [
  { key: "min_margin_eur", label: "Mindestmarge", hint: "Deals darunter zeigt Jarvis nicht.", options: [5, 10, 15, 20], field: "minMarginEur" },
  { key: "min_score", label: "Mindest-Score", hint: "Deals mit weniger Score zeigt Jarvis nicht.", options: [40, 50, 60, 70], field: "minScore" },
  { key: "notify_score", label: "Telegram ab Score", hint: "Ab hier bekommst du eine Nachricht.", options: [60, 70, 75, 85], field: "notifyScore" },
];

export default function Settings() {
  const { setSignedIn } = useSession();
  const [searches, setSearches] = useState<Search[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [query, setQuery] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, st] = await Promise.all([data.listSearches(), data.getSettings()]);
      setSearches(s);
      setSettings(st);
    } catch (e) {
      setError(`Einstellungen konnten nicht geladen werden: ${e instanceof Error ? e.message : e}`);
    }
  }, []);
  useFocusEffect(useCallback(() => {
    load();
  }, [load]));

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(`Speichern hat nicht geklappt: ${e instanceof Error ? e.message : e}`);
    }
  };

  const add = (q: string, max: number | null) =>
    run(async () => {
      await data.addSearch(q.trim(), max);
      setQuery("");
      setMaxPrice("");
    });

  const unused = SUGGESTIONS.filter((x) => !searches.some((s) => s.query.toLowerCase() === x.toLowerCase()));

  return (
    <Screen title="Einstellungen">
      {error && <Notice tone="error">{error}</Notice>}

      <Text style={styles.h2}>Wonach Jarvis sucht</Text>
      {searches.length === 0 && <Text style={styles.muted}>Noch keine Suche. Leg unten eine an oder tippe auf einen Vorschlag.</Text>}
      {searches.map((s) => (
        <View key={s.id} style={[styles.card, st.search]}>
          <View style={{ flex: 1 }}>
            <Text style={[st.query, !s.active && { color: color.muted }]}>{s.query}</Text>
            <Text style={styles.muted}>{s.maxPrice !== null ? `bis ${formatEuro(s.maxPrice)}` : "ohne Preisgrenze"}</Text>
          </View>
          <Switch
            value={s.active}
            onValueChange={(v) => run(() => data.setSearchActive(s.id, v))}
            accessibilityLabel={`${s.query} aktiv`}
            trackColor={{ true: color.denim, false: color.line }}
            thumbColor="#FFFFFF"
            {...({ activeThumbColor: "#FFFFFF" } as object)}
          />
          <Pressable onPress={() => run(() => data.deleteSearch(s.id))} accessibilityRole="button" hitSlop={8}>
            <Text style={st.delete}>Löschen</Text>
          </Pressable>
        </View>
      ))}

      <View style={[styles.card, { gap: 12 }]}>
        <Field label="Neue Suche" placeholder="z. B. Ralph Lauren Pullover" value={query} onChangeText={setQuery} />
        <Field label="Höchstpreis in € (optional)" placeholder="z. B. 40" value={maxPrice} onChangeText={setMaxPrice} inputMode="decimal" />
        <Button
          label="Suche hinzufügen"
          disabled={!query.trim()}
          onPress={() => add(query, maxPrice ? Number(maxPrice.replace(",", ".")) : null)}
        />
      </View>
      {unused.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={styles.muted}>Vorschläge, ein Tipp legt sie an:</Text>
          <View style={st.wrap}>
            {unused.map((x) => <Chip key={x} label={x} active={false} onPress={() => add(x, null)} />)}
          </View>
        </View>
      )}

      <Text style={[styles.h2, { marginTop: 8 }]}>Schwellen</Text>
      {settings && THRESHOLDS.map((t) => (
        <View key={t.key} style={{ gap: 8 }}>
          <Text style={st.query}>{t.label}</Text>
          <Text style={styles.muted}>{t.hint}</Text>
          <View style={st.wrap}>
            {t.options.map((o) => (
              <Chip
                key={o}
                label={t.key === "min_margin_eur" ? `${o} €` : String(o)}
                active={settings[t.field] === o}
                onPress={() => run(() => data.setThreshold(t.key, o))}
              />
            ))}
          </View>
        </View>
      ))}

      {settings && (
        <Text style={styles.muted}>
          Gebühren: Vinted-Käufer zahlen {formatEuro(settings.fees.vinted.buyerFee)} plus{" "}
          {Math.round(settings.fees.vinted.buyerFeePct * 100)} % Käuferschutz. Versand beim Weiterverkauf wird mit{" "}
          {formatEuro(settings.fees.ebay.shippingSell)} gerechnet.
        </Text>
      )}

      <View style={{ marginTop: 16 }}>
        <Button
          label="Abmelden"
          kind="secondary"
          onPress={async () => {
            await data.signOut();
            setSignedIn(false);
          }}
        />
      </View>
      {data.demo && <Text style={styles.muted}>Demo: Änderungen gelten nur bis zum Neuladen.</Text>}
    </Screen>
  );
}

const st = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 12 },
  query: { fontFamily: font.semibold, fontSize: 16, color: color.ink },
  delete: { fontFamily: font.medium, fontSize: 14, color: color.warn },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});

import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { ScoreTag } from "@/components/ScoreTag";
import { Button, Chip, Field, Notice, Screen, styles } from "@/components/ui";
import { data } from "@/lib/data";
import { formatEuro, formatPct, formatSellRate } from "@/lib/format";
import { useSession } from "@/lib/session";
import type { CheckInput, CheckResult, Search } from "@/lib/types";
import { color, font } from "@/theme";

const EMPTY: CheckInput = { url: "", title: "", price: "", shipping: "", size: "", searchId: "" };

/** "Vinted-Deal prüfen": Toni finds a listing on Vinted, Jarvis rates it with the eBay comps of one search. */
export default function CheckDeal() {
  const { url: sharedUrl } = useLocalSearchParams<{ url?: string }>();
  const { ready, signedIn } = useSession();
  const [input, setInput] = useState<CheckInput>({ ...EMPTY, url: sharedUrl ?? "" });
  const [searches, setSearches] = useState<Search[] | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [busy, setBusy] = useState<"check" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    data.listSearches()
      .then((all) => {
        const active = all.filter((x) => x.active);
        setSearches(active);
        if (active.length === 1) setInput((i) => ({ ...i, searchId: active[0].id }));
      })
      .catch((e) => setError(String(e)));
  }, [signedIn]);

  if (ready && !signedIn) return <Redirect href={{ pathname: "/login", params: { next: "/check" } }} />;
  if (!ready) return null;

  const set = (k: keyof CheckInput) => (v: string) => {
    setInput((i) => ({ ...i, [k]: v }));
    setResult(null);
  };

  const run = async (kind: "check" | "save") => {
    setBusy(kind);
    setError(null);
    try {
      if (kind === "check") setResult(await data.checkDeal(input));
      else router.replace(`/deal/${await data.saveCheckedDeal(input)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));

  return (
    <Screen>
      <View style={{ alignSelf: "flex-start" }}>
        <Button label="Zurück" onPress={back} kind="quiet" />
      </View>
      <Text style={styles.title} accessibilityRole="header">Vinted-Deal prüfen</Text>
      <Text style={styles.muted}>
        Du hast auf Vinted etwas gefunden? Link und Preis eintragen, Jarvis rechnet mit den eBay-Vergleichspreisen
        aus, ob sich der Kauf lohnt.
      </Text>

      <Field
        label="Vinted-Link"
        value={input.url}
        onChangeText={set("url")}
        placeholder="https://www.vinted.de/items/…"
        autoCapitalize="none"
        autoCorrect={false}
        inputMode="url"
      />
      <Field
        label="Titel"
        value={input.title}
        onChangeText={set("title")}
        placeholder="z. B. Polo Ralph Lauren Hoodie"
      />
      <View style={s.pair}>
        <View style={{ flex: 1 }}>
          <Field label="Preis (€)" value={input.price} onChangeText={set("price")} placeholder="25" inputMode="decimal" />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Versand (€, optional)"
            value={input.shipping}
            onChangeText={set("shipping")}
            placeholder="4,99"
            inputMode="decimal"
          />
        </View>
      </View>
      <Field label="Größe (optional)" value={input.size} onChangeText={set("size")} placeholder="L" />

      <View style={{ gap: 6 }}>
        <Text style={styles.fieldLabel}>Vergleichen mit deiner Suche</Text>
        {searches?.length === 0
          ? <Notice>Leg zuerst unter Einstellungen eine Suche an, z. B. „Polo Ralph Lauren Hoodie“.</Notice>
          : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {searches?.map((x) => (
                <Chip key={x.id} label={x.query} active={input.searchId === x.id} onPress={() => set("searchId")(x.id)} />
              ))}
            </ScrollView>
          )}
      </View>

      {error && <Notice tone="error">{error}</Notice>}
      <Button label="Prüfen" onPress={() => run("check")} busy={busy === "check"} disabled={!!busy} />

      {result && <ResultCard result={result} />}
      {result && result.marketValue !== null && (
        <Button
          label="Als Deal speichern"
          kind="secondary"
          onPress={() => run("save")}
          busy={busy === "save"}
          disabled={!!busy}
        />
      )}
    </Screen>
  );
}

function ResultCard({ result: r }: { result: CheckResult }) {
  if (r.marketValue === null || r.marginEur === null || r.marginPct === null || r.score === null) {
    return (
      <Notice>
        Für diese Suche hat Jarvis noch keine Vergleichspreise. Sie kommen automatisch, sobald die eBay-Suche ein
        paar Mal gelaufen ist.
      </Notice>
    );
  }
  const positive = r.marginEur >= 0;
  return (
    <View style={[styles.card, s.result]}>
      <View style={s.head}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[s.verdict, { color: r.worthIt ? color.profit : color.warn }]}>
            {r.worthIt ? "Lohnt sich" : "Lohnt sich eher nicht"}
          </Text>
          <Text style={[s.margin, { color: positive ? color.profit : color.warn }]}>
            {positive ? "+" : ""}
            {formatEuro(r.marginEur)} Marge
          </Text>
          <Text style={styles.muted}>
            {formatPct(r.marginPct)} auf deinen Einsatz. Üblicher Verkaufspreis ca. {formatEuro(r.marketValue)},
            aus {r.compsCount} Vergleichspreisen.
          </Text>
          <Text style={styles.muted}>{formatSellRate(r.sellRate)}</Text>
        </View>
        <ScoreTag score={r.score} size="lg" />
      </View>
      {r.warnings.length > 0 && <Text style={s.warn}>Achtung: {r.warnings.join(", ")}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  pair: { flexDirection: "row", gap: 12 },
  result: { gap: 10 },
  head: { flexDirection: "row", gap: 16, alignItems: "flex-start" },
  verdict: { fontFamily: font.bold, fontSize: 16 },
  margin: { fontFamily: font.black, fontSize: 30, letterSpacing: -0.5 },
  warn: { fontFamily: font.medium, fontSize: 14, color: color.warn },
});

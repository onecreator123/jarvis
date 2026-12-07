import { Image } from "expo-image";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { ScoreTag } from "@/components/ScoreTag";
import { Button, Notice, Screen, styles } from "@/components/ui";
import { data } from "@/lib/data";
import { formatEuro, formatPct, formatSellRate, htmlToText } from "@/lib/format";
import { useSession } from "@/lib/session";
import { type AppSettings, type Deal, PLATFORM_LABEL } from "@/lib/types";
import { color, font } from "@/theme";

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={s.row}>
      <Text style={[styles.body, strong && s.strong]}>{label}</Text>
      <Text style={[styles.body, s.num, strong && s.strong]}>{value}</Text>
    </View>
  );
}

export default function DealDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ready, signedIn } = useSession();
  const [deal, setDeal] = useState<Deal | null | undefined>(undefined);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    Promise.all([data.getDeal(id), data.getSettings()])
      .then(([d, st]) => {
        setDeal(d);
        setSettings(st);
      })
      .catch((e) => setError(String(e)));
  }, [id, signedIn]);

  // Telegram opens links in its own browser, where Toni may not be logged in yet.
  if (ready && !signedIn) return <Redirect href={{ pathname: "/login", params: { next: `/deal/${id}` } }} />;
  if (!ready) return null;

  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));

  if (deal === null) {
    return (
      <Screen title="Deal">
        <Notice>Diesen Deal gibt es nicht mehr.</Notice>
        <Button label="Zur Deal-Liste" onPress={back} kind="secondary" />
      </Screen>
    );
  }
  if (!deal) return <Screen>{error ? <Notice tone="error">{error}</Notice> : null}</Screen>;

  const l = deal.listing;
  const fees = settings?.fees[l.platform];
  const shipBuy = l.shipping ?? settings?.defaultShippingBuy ?? 0;
  const buyerFee = fees ? fees.buyerFee + l.price * fees.buyerFeePct : 0;
  const sellFee = fees ? deal.marketValue * fees.sellFeePct : 0;

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(`Das hat nicht geklappt: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ alignSelf: "flex-start" }}>
        <Button label="Zurück" onPress={back} kind="quiet" />
      </View>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {l.imageUrls.map((u) => <Image key={u} source={u} style={s.photo} contentFit="cover" />)}
      </ScrollView>
      <View style={s.head}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.title}>{l.title}</Text>
          <Text style={styles.muted}>
            {[l.size ? `Gr. ${l.size}` : null, l.condition, PLATFORM_LABEL[l.platform]].filter(Boolean).join(", ")}
          </Text>
        </View>
        <ScoreTag score={deal.score} size="lg" />
      </View>

      <View style={styles.card}>
        <Text style={s.margin}>+{formatEuro(deal.marginEur)} Marge</Text>
        <Text style={styles.muted}>
          {formatPct(deal.marginPct)} auf deinen Einsatz, basierend auf {deal.compsCount} Vergleichspreisen
        </Text>
        <Text style={styles.muted}>{formatSellRate(deal.sellRate)}</Text>
        <View style={s.table}>
          <Row label="Kaufpreis" value={formatEuro(l.price)} />
          {buyerFee > 0 && <Row label="Käufergebühr" value={formatEuro(buyerFee)} />}
          <Row label="Versand zu dir" value={formatEuro(shipBuy)} />
          <View style={s.rule} />
          <Row label="Erwarteter Verkaufspreis" value={formatEuro(deal.marketValue)} />
          {sellFee > 0 && <Row label="Verkaufsgebühr" value={`−${formatEuro(sellFee)}`} />}
          <Row label="Versand zum Käufer" value={`−${formatEuro(fees?.shippingSell ?? 0)}`} />
          <View style={s.rule} />
          <Row label="Marge" value={formatEuro(deal.marginEur)} strong />
        </View>
      </View>

      {deal.warnings.length > 0 && <Notice tone="error">Achtung: {deal.warnings.join(", ")}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <View style={{ gap: 10 }}>
        <Button label={`Auf ${PLATFORM_LABEL[l.platform]} ansehen und kaufen`} onPress={() => Linking.openURL(l.url)} />
        <Button
          label="Gekauft"
          kind="secondary"
          busy={busy}
          onPress={() =>
            act(async () => {
              await data.markPurchased(deal);
              router.replace("/purchased");
            })}
        />
        <Button
          label="Deal ausblenden"
          kind="quiet"
          onPress={() =>
            act(async () => {
              await data.dismissDeal(deal.id);
              back();
            })}
        />
      </View>

      {l.description ? (
        <View style={{ gap: 6 }}>
          <Text style={styles.h2}>Beschreibung</Text>
          <Text style={styles.body}>{htmlToText(l.description)}</Text>
        </View>
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  photo: { width: 280, height: 320, borderRadius: 14, backgroundColor: color.line },
  head: { flexDirection: "row", gap: 16, alignItems: "flex-start" },
  title: { fontFamily: font.bold, fontSize: 22, lineHeight: 28, color: color.ink },
  margin: { fontFamily: font.black, fontSize: 30, color: color.profit, letterSpacing: -0.5 },
  table: { marginTop: 12, gap: 6 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  num: { fontVariant: ["tabular-nums"] },
  strong: { fontFamily: font.bold },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: color.line, marginVertical: 4 },
});

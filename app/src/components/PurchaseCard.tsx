import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { formatEuro } from "@/lib/format";
import { buildListingText } from "@/lib/listingText";
import type { Purchase } from "@/lib/types";
import { color, font } from "@/theme";
import { Button, Field, styles } from "./ui";

export function PurchaseCard(
  { p, onChange }: { p: Purchase; onChange: (patch: Partial<Pick<Purchase, "measurements" | "soldPrice" | "soldAt">>) => void },
) {
  const [copied, setCopied] = useState<"title" | "body" | null>(null);
  const [measurements, setMeasurements] = useState(p.measurements ?? "");
  const [sold, setSold] = useState("");
  const text = buildListingText({ ...p, measurements });

  const copy = async (what: "title" | "body") => {
    await Clipboard.setStringAsync(what === "title" ? text.title : text.body);
    setCopied(what);
    setTimeout(() => setCopied(null), 2000);
  };

  const soldValue = Number(sold.replace(",", "."));

  return (
    <View style={[styles.card, { gap: 12 }]}>
      <View style={s.top}>
        {p.imageUrl ? <Image source={p.imageUrl} style={s.img} contentFit="cover" /> : null}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.title} numberOfLines={2}>{p.title}</Text>
          <Text style={styles.muted}>
            Gekauft für {formatEuro(p.buyPrice)}
            {p.targetPrice !== null ? `, Ziel ${formatEuro(p.targetPrice)}` : ""}
          </Text>
          {p.soldPrice !== null
            ? <Text style={s.done}>Verkauft für {formatEuro(p.soldPrice)}, Gewinn {formatEuro(p.soldPrice - p.buyPrice)}</Text>
            : null}
        </View>
      </View>

      {p.soldPrice === null && (
        <>
          <View style={s.preview}>
            <Text style={s.previewTitle}>{text.title}</Text>
            <Text style={styles.muted}>{text.body}</Text>
          </View>
          <View style={s.buttons}>
            <View style={{ flex: 1 }}>
              <Button label={copied === "title" ? "Kopiert" : "Titel kopieren"} kind="secondary" onPress={() => copy("title")} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={copied === "body" ? "Kopiert" : "Text kopieren"} kind="secondary" onPress={() => copy("body")} />
            </View>
          </View>
          <Field
            label="Maße (kommen in den Text)"
            placeholder="z. B. Achsel 58 cm, Länge 70 cm"
            value={measurements}
            onChangeText={setMeasurements}
            onBlur={() => onChange({ measurements: measurements || null })}
          />
          <View style={s.buttons}>
            <View style={{ flex: 1 }}>
              <Field label="Verkauft für (€)" placeholder="z. B. 55" value={sold} onChangeText={setSold} inputMode="decimal" />
            </View>
            <View style={{ flex: 1, justifyContent: "flex-end" }}>
              <Button
                label="Als verkauft speichern"
                disabled={!(soldValue > 0)}
                onPress={() => onChange({ soldPrice: soldValue, soldAt: new Date().toISOString() })}
              />
            </View>
          </View>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: "row", gap: 12 },
  img: { width: 64, height: 80, borderRadius: 8, backgroundColor: color.line },
  title: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: color.ink },
  done: { fontFamily: font.bold, fontSize: 15, color: color.ink },
  preview: { backgroundColor: color.bg, borderRadius: 10, padding: 12, gap: 6 },
  previewTitle: { fontFamily: font.semibold, fontSize: 14, color: color.ink },
  buttons: { flexDirection: "row", gap: 10 },
});

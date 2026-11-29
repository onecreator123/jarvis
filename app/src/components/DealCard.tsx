import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatAge, formatEuro, formatPct } from "@/lib/format";
import { type Deal, PLATFORM_LABEL } from "@/lib/types";
import { color, font, space } from "@/theme";
import { ScoreTag } from "./ScoreTag";

export function DealCard({ deal, onPress }: { deal: Deal; onPress: () => void }) {
  const l = deal.listing;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${l.title}, Marge ${formatEuro(deal.marginEur)}`}
      style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }]}
    >
      <Image source={l.imageUrls[0]} style={s.img} contentFit="cover" transition={150} />
      <View style={s.main}>
        <Text style={s.title} numberOfLines={2}>{l.title}</Text>
        <Text style={s.meta}>
          {[l.size ? `Gr. ${l.size}` : null, PLATFORM_LABEL[l.platform], formatAge(l.listedAt ?? deal.createdAt)]
            .filter(Boolean).join(", ")}
        </Text>
        <Text style={s.margin}>+{formatEuro(deal.marginEur)}</Text>
        <Text style={s.prices}>
          {formatEuro(l.price)} → ca. {formatEuro(deal.marketValue)}
          <Text style={s.pct}>{"  "}{formatPct(deal.marginPct)} Marge</Text>
        </Text>
        {deal.warnings.length > 0 && <Text style={s.warn}>{deal.warnings.join(", ")}</Text>}
      </View>
      <View style={s.tag}>
        <ScoreTag score={deal.score} />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    flexDirection: "row",
    gap: space(1.5),
    backgroundColor: color.surface,
    borderRadius: 14,
    padding: space(1.5),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
  img: { width: 96, height: 120, borderRadius: 10, backgroundColor: color.line },
  main: { flex: 1, gap: 2 },
  title: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: color.ink, paddingRight: 44 },
  meta: { fontFamily: font.regular, fontSize: 13, color: color.muted },
  margin: { fontFamily: font.black, fontSize: 26, color: color.profit, marginTop: 6, letterSpacing: -0.5 },
  prices: { fontFamily: font.medium, fontSize: 14, color: color.ink },
  pct: { fontFamily: font.regular, color: color.muted },
  warn: { fontFamily: font.medium, fontSize: 13, color: color.warn, marginTop: 4 },
  tag: { position: "absolute", top: -6, right: 12 },
});

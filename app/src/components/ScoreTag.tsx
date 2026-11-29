import { StyleSheet, Text, View } from "react-native";
import { color, font } from "@/theme";

/** The deal score as a kraft-paper hang tag, the one loud element of the app. */
export function ScoreTag({ score, size = "md" }: { score: number; size?: "md" | "lg" }) {
  const lg = size === "lg";
  return (
    <View style={[styles.tag, lg && styles.tagLg]} accessibilityLabel={`Score ${score} von 100`}>
      <View style={[styles.hole, lg && styles.holeLg]} />
      <Text style={[styles.score, lg && styles.scoreLg]}>{score}</Text>
      <Text style={styles.label}>Score</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    width: 52,
    paddingTop: 16,
    paddingBottom: 6,
    alignItems: "center",
    backgroundColor: color.kraft,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    transform: [{ rotate: "4deg" }],
  },
  tagLg: { width: 76, paddingTop: 22, paddingBottom: 10 },
  hole: {
    position: "absolute",
    top: 5,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: color.bg,
  },
  holeLg: { top: 7, width: 10, height: 10, borderRadius: 5 },
  score: { fontFamily: font.black, fontSize: 20, color: color.kraftInk, lineHeight: 22 },
  scoreLg: { fontSize: 30, lineHeight: 32 },
  label: { fontFamily: font.medium, fontSize: 10, color: color.kraftInk },
});

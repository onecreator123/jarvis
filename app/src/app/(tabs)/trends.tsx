import { Text } from "react-native";
import { Notice, Screen, styles } from "@/components/ui";

export default function Trends() {
  return (
    <Screen title="Trends">
      <Notice>Kommt bald: Hier siehst du, welche Marken gerade schnell verkauft werden.</Notice>
      <Text style={styles.muted}>
        Jarvis sammelt dafür ab jetzt Preise und merkt sich, wie schnell Angebote verschwinden. Nach ein paar Wochen
        reichen die Daten für eine verlässliche Liste.
      </Text>
    </Screen>
  );
}

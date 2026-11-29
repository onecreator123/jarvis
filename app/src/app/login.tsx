import { Redirect } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { Button, Field, Notice, Screen, styles } from "@/components/ui";
import { data } from "@/lib/data";
import { useSession } from "@/lib/session";

export default function Login() {
  const { signedIn, setSignedIn } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (signedIn) return <Redirect href="/" />;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await data.signIn(email.trim(), password);
      setSignedIn(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Anmelden hat nicht geklappt");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Jarvis">
      <Text style={styles.body}>Melde dich an, um deine Deals zu sehen.</Text>
      <View style={{ gap: 12 }}>
        <Field
          label="E-Mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email"
          keyboardType="email-address" inputMode="email"
        />
        <Field
          label="Passwort" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password"
          onSubmitEditing={submit}
        />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button label="Anmelden" onPress={submit} busy={busy} disabled={!email || !password} />
      </View>
    </Screen>
  );
}

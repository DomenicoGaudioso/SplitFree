import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { useEffect, useState } from "react";
import { Linking, Platform, StyleSheet, Text, View } from "react-native";
import { useStore } from "@/store/store";
import { checkForUpdate, type UpdateInfo } from "@/update/updateCheck";
import { font, radius, spacing, useTheme } from "../theme";
import { Button } from "./Button";

export const APP_VERSION = Constants.expoConfig?.version ?? "0.0.0";

/** Link da aprire per installare l'aggiornamento sulla piattaforma corrente. */
export function updateDownloadUrl(info: UpdateInfo): string {
  if (Platform.OS === "android" && info.apkUrl) return info.apkUrl;
  if (Platform.OS === "web" && info.desktopUrl) return info.desktopUrl;
  return info.pageUrl;
}

/** Apre il download: su Android il browser scarica l'APK e lo propone per l'installazione. */
export function openUpdate(info: UpdateInfo) {
  void Linking.openURL(updateDownloadUrl(info));
}

// Un solo controllo per avvio dell'app, condiviso fra i componenti.
let sessionCheck: Promise<UpdateInfo | null> | null = null;

/** Controlla gli aggiornamenti una volta per sessione (silenzioso se offline). */
export function useUpdateCheck(): UpdateInfo | null {
  const manifestUrl = useStore((s) => s.data.settings.updateManifestUrl);
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  useEffect(() => {
    let alive = true;
    sessionCheck ??= checkForUpdate(APP_VERSION, manifestUrl).catch(() => null);
    void sessionCheck.then((r) => alive && setInfo(r));
    return () => {
      alive = false;
    };
  }, [manifestUrl]);
  return info;
}

/** Forza un nuovo controllo (pulsante nelle Impostazioni). */
export async function checkForUpdateNow(manifestUrl?: string | null): Promise<UpdateInfo | null> {
  sessionCheck = checkForUpdate(APP_VERSION, manifestUrl).catch(() => null);
  return sessionCheck;
}

/** Banner "Nuova versione disponibile" mostrato in Home. */
export function UpdateBanner() {
  const t = useTheme();
  const info = useUpdateCheck();
  const [dismissed, setDismissed] = useState(false);
  if (!info || dismissed) return null;
  return (
    <View style={[styles.box, { backgroundColor: t.primarySoft, borderColor: t.primary }]}>
      <View style={styles.row}>
        <Ionicons name="cloud-download-outline" size={22} color={t.primary} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontWeight: "800", fontSize: font.body }}>
            Nuova versione {info.version} disponibile
          </Text>
          <Text style={{ color: t.textMuted, fontSize: font.small, marginTop: 2 }}>
            Hai la {APP_VERSION}. {Platform.OS === "android" ? "Tocca Aggiorna: si scarica l'APK, poi aprilo per installarlo. I tuoi dati restano." : "Scarica la nuova versione."}
          </Text>
        </View>
      </View>
      <View style={[styles.row, { marginTop: spacing.sm }]}>
        <Button title="Aggiorna" icon="download-outline" size="sm" onPress={() => openUpdate(info)} />
        <Button title="Più tardi" variant="ghost" size="sm" onPress={() => setDismissed(true)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, marginTop: spacing.lg },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});

/**
 * Config plugin Expo: certificati accettati dall'app Android.
 *
 * Il NAS di casa usato come server WebDAV ha di solito un certificato proprio
 * (autofirmato), che Android rifiuta. Con questo plugin l'app accetta, oltre ai
 * certificati di sistema, quelli installati dall'utente sul telefono
 * (Impostazioni > Sicurezza > Installa certificato): basta installare una volta
 * il certificato del NAS. Le connessioni in chiaro restano bloccate.
 *
 * Applicato da `expo prebuild`: scrive res/xml/network_security_config.xml e lo
 * collega nel manifest (android:networkSecurityConfig).
 */
const fs = require("fs");
const path = require("path");
const { withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

const NOME_FILE = "network_security_config";

const XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
            <certificates src="user" />
        </trust-anchors>
    </base-config>
</network-security-config>
`;

/** Collega il file di configurazione all'elemento <application> del manifest. */
function applicaAlManifest(manifest) {
  const app = manifest && manifest.manifest && manifest.manifest.application && manifest.manifest.application[0];
  if (!app) throw new Error("AndroidManifest senza <application>");
  app.$ = app.$ || {};
  app.$["android:networkSecurityConfig"] = `@xml/${NOME_FILE}`;
  return manifest;
}

function withNasCertificates(config) {
  config = withAndroidManifest(config, (cfg) => {
    cfg.modResults = applicaAlManifest(cfg.modResults);
    return cfg;
  });
  config = withDangerousMod(config, [
    "android",
    async (cfg) => {
      const dir = path.join(cfg.modRequest.platformProjectRoot, "app", "src", "main", "res", "xml");
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${NOME_FILE}.xml`), XML);
      return cfg;
    },
  ]);
  return config;
}

module.exports = withNasCertificates;
module.exports.XML = XML;
module.exports.applicaAlManifest = applicaAlManifest;

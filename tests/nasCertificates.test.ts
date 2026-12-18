import { describe, expect, it } from "vitest";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require("../plugins/withNasCertificates.js");

describe("plugin certificati del NAS", () => {
  it("accetta i certificati di sistema e quelli installati dall'utente", () => {
    expect(plugin.XML).toContain('<certificates src="system" />');
    expect(plugin.XML).toContain('<certificates src="user" />');
  });

  it("tiene bloccate le connessioni in chiaro", () => {
    expect(plugin.XML).toContain('cleartextTrafficPermitted="false"');
  });

  it("collega il file nel manifest senza togliere gli altri attributi", () => {
    const manifest = { manifest: { application: [{ $: { "android:label": "@string/app_name" } }] } };
    const out = plugin.applicaAlManifest(manifest);
    expect(out.manifest.application[0].$["android:networkSecurityConfig"]).toBe("@xml/network_security_config");
    expect(out.manifest.application[0].$["android:label"]).toBe("@string/app_name");
  });

  it("segnala un manifest senza <application>", () => {
    expect(() => plugin.applicaAlManifest({ manifest: {} })).toThrow();
  });
});

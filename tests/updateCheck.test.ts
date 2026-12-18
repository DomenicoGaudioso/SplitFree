import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GITHUB_LATEST_RELEASE_API,
  checkForUpdate,
  compareVersions,
  isNewer,
  parseGithubRelease,
  parseManifest,
} from "@/update/updateCheck";

afterEach(() => vi.unstubAllGlobals());

const release = {
  tag_name: "v0.7.0",
  html_url: "https://github.com/DomenicoGaudioso/SplitFree/releases/tag/v0.7.0",
  body: "Novità",
  assets: [
    { name: "SplitFree-v0.7.0-macos.dmg", browser_download_url: "https://x/SplitFree.dmg" },
    { name: "SplitFree-v0.7.0-android.apk", browser_download_url: "https://x/SplitFree.apk" },
  ],
};

function mockFetch(routes: Record<string, unknown | number>) {
  const fn = vi.fn(async (url: string) => {
    const r = routes[url];
    if (r === undefined) throw new Error("offline");
    if (typeof r === "number") return { ok: false, status: r, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => r };
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("confronto versioni", () => {
  it("riconosce la versione più nuova", () => {
    expect(isNewer("0.7.0", "0.6.3")).toBe(true);
    expect(isNewer("v0.6.10", "0.6.9")).toBe(true);
    expect(isNewer("0.6.3", "0.6.3")).toBe(false);
    expect(isNewer("0.6.2", "0.6.3")).toBe(false);
    expect(compareVersions("1.0", "1.0.0")).toBe(0);
  });
});

describe("parsing", () => {
  it("legge la release GitHub e trova APK e dmg", () => {
    const info = parseGithubRelease(release)!;
    expect(info.version).toBe("0.7.0");
    expect(info.apkUrl).toBe("https://x/SplitFree.apk");
    expect(info.desktopUrl).toBe("https://x/SplitFree.dmg");
    expect(info.source).toBe("github");
  });

  it("ignora bozze e pre-release", () => {
    expect(parseGithubRelease({ ...release, draft: true })).toBeNull();
    expect(parseGithubRelease({ ...release, prerelease: true })).toBeNull();
  });

  it("risolve i link relativi del manifesto sul NAS", () => {
    const info = parseManifest({ version: "0.8.0", apk_url: "SplitFree.apk" }, "https://nas.example:5006/apps/splitfree/latest.json")!;
    expect(info.apkUrl).toBe("https://nas.example:5006/apps/splitfree/SplitFree.apk");
    expect(info.source).toBe("manifest");
  });

  it("scarta un manifesto senza versione", () => {
    expect(parseManifest({ apk_url: "x.apk" }, "https://nas/latest.json")).toBeNull();
  });
});

describe("checkForUpdate", () => {
  const nas = "https://nas.example/latest.json";

  it("preferisce il manifesto del NAS", async () => {
    mockFetch({ [nas]: { version: "0.9.0", apk_url: "https://nas.example/a.apk" }, [GITHUB_LATEST_RELEASE_API]: release });
    const info = await checkForUpdate("0.6.3", nas);
    expect(info?.version).toBe("0.9.0");
  });

  it("se il NAS è spento ripiega su GitHub", async () => {
    mockFetch({ [GITHUB_LATEST_RELEASE_API]: release });
    const info = await checkForUpdate("0.6.3", nas);
    expect(info?.version).toBe("0.7.0");
  });

  it("non propone nulla se sei già aggiornato", async () => {
    mockFetch({ [GITHUB_LATEST_RELEASE_API]: release });
    expect(await checkForUpdate("0.7.0")).toBeNull();
  });

  it("offline resta in silenzio", async () => {
    mockFetch({});
    expect(await checkForUpdate("0.6.3", nas)).toBeNull();
  });

  it("un errore HTTP non blocca", async () => {
    mockFetch({ [GITHUB_LATEST_RELEASE_API]: 403 });
    expect(await checkForUpdate("0.6.3")).toBeNull();
  });
});

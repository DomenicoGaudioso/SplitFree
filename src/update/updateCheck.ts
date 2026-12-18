/**
 * Controllo aggiornamenti dell'app, Node-safe (solo fetch, nessun modulo Expo):
 * testabile con vitest mockando `fetch`.
 *
 * L'APK non passa dal Play Store, quindi l'app chiede da sola se esiste una
 * versione più nuova. Le fonti, in ordine:
 *  1. un manifesto JSON personale (es. sul NAS di casa), se configurato;
 *  2. l'ultima release del repository GitHub pubblico.
 * La prima fonte che risponde vince; se nessuna risponde si resta in silenzio.
 *
 * Formato del manifesto (lo stesso usato da tutte le app):
 * { "version": "0.7.0", "apk_url": "https://…/SplitFree-v0.7.0-android.apk",
 *   "page_url": "https://…", "notes": "Novità…" }
 */

export const GITHUB_REPO = "DomenicoGaudioso/SplitFree";
export const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_PAGE = `https://github.com/${GITHUB_REPO}/releases/latest`;

/** Manifesto di default incluso in fase di build (es. URL del NAS), facoltativo. */
export const DEFAULT_UPDATE_MANIFEST_URL = (process.env.EXPO_PUBLIC_UPDATE_MANIFEST_URL ?? "").trim();

export const UPDATE_TIMEOUT_MS = 8_000;

export type UpdateInfo = {
  /** Versione disponibile, senza "v" iniziale. */
  version: string;
  /** Link diretto all'APK Android (se c'è). */
  apkUrl: string | null;
  /** Link diretto all'app desktop (dmg), se c'è. */
  desktopUrl: string | null;
  /** Pagina della release da aprire se non c'è un file adatto. */
  pageUrl: string;
  notes: string;
  /** Da dove arriva l'informazione. */
  source: "manifest" | "github";
};

/** "v0.6.3" → [0, 6, 3]. Le parti non numeriche (es. "-beta") vengono ignorate. */
export function parseVersion(v: string): number[] {
  return v
    .trim()
    .replace(/^v/i, "")
    .split(/[.\-+]/)
    .map((p) => parseInt(p, 10))
    .filter((n) => Number.isFinite(n));
}

/** > 0 se a è più nuova di b, < 0 se più vecchia, 0 se uguali. */
export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export function isNewer(available: string, current: string): boolean {
  return compareVersions(available, current) > 0;
}

type GithubAsset = { name?: string; browser_download_url?: string };
type GithubRelease = { tag_name?: string; html_url?: string; body?: string; assets?: GithubAsset[]; draft?: boolean; prerelease?: boolean };

/** Converte la risposta di `GET /releases/latest` in UpdateInfo. */
export function parseGithubRelease(json: unknown): UpdateInfo | null {
  const r = json as GithubRelease | null;
  if (!r || typeof r.tag_name !== "string" || r.draft || r.prerelease) return null;
  const assets = Array.isArray(r.assets) ? r.assets : [];
  const find = (re: RegExp) => assets.find((a) => typeof a.name === "string" && re.test(a.name))?.browser_download_url ?? null;
  return {
    version: r.tag_name.replace(/^v/i, ""),
    apkUrl: find(/\.apk$/i),
    desktopUrl: find(/\.dmg$/i),
    pageUrl: typeof r.html_url === "string" ? r.html_url : GITHUB_RELEASES_PAGE,
    notes: typeof r.body === "string" ? r.body.slice(0, 600) : "",
    source: "github",
  };
}

/** Converte il manifesto JSON personale in UpdateInfo. */
export function parseManifest(json: unknown, manifestUrl: string): UpdateInfo | null {
  const m = json as Record<string, unknown> | null;
  if (!m || typeof m.version !== "string" || !m.version.trim()) return null;
  const str = (k: string) => (typeof m[k] === "string" && (m[k] as string).trim() ? (m[k] as string).trim() : null);
  // Link relativi (es. "SplitFree.apk") si risolvono rispetto al manifesto.
  const abs = (u: string | null) => {
    if (!u) return null;
    try {
      return new URL(u, manifestUrl).toString();
    } catch {
      return u;
    }
  };
  return {
    version: m.version.trim().replace(/^v/i, ""),
    apkUrl: abs(str("apk_url")),
    desktopUrl: abs(str("desktop_url")),
    pageUrl: abs(str("page_url")) ?? GITHUB_RELEASES_PAGE,
    notes: str("notes") ?? "",
    source: "manifest",
  };
}

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPDATE_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    } as RequestInit);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Cerca l'ultima versione disponibile. Restituisce null se nessuna fonte
 * risponde (offline, NAS spento…): il chiamante non deve mostrare errori.
 */
export async function fetchLatestVersion(manifestUrl?: string | null): Promise<UpdateInfo | null> {
  const manifests = [manifestUrl?.trim(), DEFAULT_UPDATE_MANIFEST_URL].filter((u): u is string => !!u);
  for (const url of [...new Set(manifests)]) {
    try {
      const info = parseManifest(await fetchJson(url), url);
      if (info) return info;
    } catch {
      // si passa alla fonte successiva
    }
  }
  try {
    return parseGithubRelease(await fetchJson(GITHUB_LATEST_RELEASE_API));
  } catch {
    return null;
  }
}

/** Restituisce l'aggiornamento solo se è davvero più nuovo della versione installata. */
export async function checkForUpdate(currentVersion: string, manifestUrl?: string | null): Promise<UpdateInfo | null> {
  const latest = await fetchLatestVersion(manifestUrl);
  return latest && isNewer(latest.version, currentVersion) ? latest : null;
}

export type SyncScope = "meta" | "students" | "usthads" | "tarbiyah";

export type MetaFieldKey =
  | "madrasaName"
  | "madrasaRegNo"
  | "madrasaPlace"
  | "madrasaWhatsapp"
  | "academicYear"
  | "studentPinSource"
  | "siblingSecurityMode"
  | "requireParentCaptcha"
  | "autoCalculateMeeladCategory"
  | "classDivisionsMap"
  | "meeladRuleConfig"
  | "madrasaTeams"
  | "teamSpiritConfig";

export const META_FIELD_LABELS_ML: Record<MetaFieldKey, string> = {
  madrasaName: "മദ്റസയുടെ പേര്",
  madrasaRegNo: "രജിസ്റ്റർ നമ്പർ",
  madrasaPlace: "സ്ഥലം",
  madrasaWhatsapp: "വാട്സ്ആപ്പ് നമ്പർ",
  academicYear: "അധ്യയന വർഷം",
  studentPinSource: "വിദ്യാർത്ഥി PIN രീതി",
  siblingSecurityMode: "സഹോദര സുരക്ഷാ മോഡ്",
  requireParentCaptcha: "പാരന്റ് ക്യാപ്ച സുരക്ഷ",
  autoCalculateMeeladCategory: "മീലാദ് കാറ്റഗറി ഓട്ടോ കണക്കുകൂട്ടൽ",
  classDivisionsMap: "ക്ലാസ് & ഡിവിഷൻ ക്രമീകരണം",
  meeladRuleConfig: "മീലാദ് നിയമങ്ങൾ",
  madrasaTeams: "മദ്റസ ടീമുകൾ",
  teamSpiritConfig: "ടീം സ്പിരിറ്റ് ക്രമീകരണം",
};

export const SCOPE_LABELS_ML: Record<SyncScope, string> = {
  meta: "മദ്റസ സെറ്റിംഗ്സ് & ടീമുകൾ",
  students: "വിദ്യാർത്ഥി പട്ടിക",
  usthads: "ഉസ്താദ് പട്ടിക",
  tarbiyah: "തർബിയ്യത്ത് ടേമുകളും മാർക്കുകളും",
};

const DIRTY_SCOPES_KEY = "madrasa_dirty_sync_scopes_v1";
const META_FIELD_TS_KEY = "madrasa_meta_field_ts_v1";
const ALL_SCOPES: SyncScope[] = ["meta", "students", "usthads", "tarbiyah"];

export type MetaFieldTimestamps = Partial<Record<MetaFieldKey, string>>;

export function loadDirtyScopes(): SyncScope[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DIRTY_SCOPES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s): s is SyncScope => ALL_SCOPES.includes(s as SyncScope));
  } catch {
    return [];
  }
}

export function saveDirtyScopes(scopes: SyncScope[]): SyncScope[] {
  const unique = Array.from(new Set(scopes.filter((s): s is SyncScope => ALL_SCOPES.includes(s))));
  if (typeof window !== "undefined") {
    try {
      if (unique.length === 0) localStorage.removeItem(DIRTY_SCOPES_KEY);
      else localStorage.setItem(DIRTY_SCOPES_KEY, JSON.stringify(unique));
    } catch {}
  }
  return unique;
}

export function addDirtyScopes(scopesToAdd: SyncScope[]): SyncScope[] {
  return saveDirtyScopes([...loadDirtyScopes(), ...scopesToAdd]);
}

export function removeDirtyScopes(scopesToRemove: SyncScope[]): SyncScope[] {
  const removeSet = new Set(scopesToRemove);
  return saveDirtyScopes(loadDirtyScopes().filter((s) => !removeSet.has(s)));
}

export function clearDirtyScopes(): void {
  saveDirtyScopes([]);
}

export function loadMetaFieldTimestamps(): MetaFieldTimestamps {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(META_FIELD_TS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as MetaFieldTimestamps) : {};
  } catch {
    return {};
  }
}

export function saveMetaFieldTimestamps(map: MetaFieldTimestamps): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(META_FIELD_TS_KEY, JSON.stringify(map));
  } catch {}
}

export function stampMetaFields(
  current: MetaFieldTimestamps,
  fields: MetaFieldKey[],
  isoTs?: string
): { next: MetaFieldTimestamps; ts: string } {
  const ts = isoTs || new Date().toISOString();
  const next: MetaFieldTimestamps = { ...current };
  fields.forEach((f) => {
    next[f] = ts;
  });
  saveMetaFieldTimestamps(next);
  return { next, ts };
}

export interface ClockSkewReport {
  hasSkew: boolean;
  maxAheadMinutes: number;
  sampleRemoteIso?: string;
}

/**
 * Detects when cloud timestamps appear significantly ahead of this device's local clock
 * (indicative of incorrect phone date/time that can skew conflict resolution).
 */
export function detectClockSkew(
  remoteTimestamps: Array<string | undefined | null>,
  thresholdMs: number = 5 * 60 * 1000
): ClockSkewReport {
  const localNow = Date.now();
  let maxAheadMs = 0;
  let sampleRemoteIso: string | undefined;

  for (const raw of remoteTimestamps) {
    if (!raw || typeof raw !== "string") continue;
    const parsed = Date.parse(raw);
    if (!Number.isFinite(parsed)) continue;
    const diff = parsed - localNow;
    if (diff > maxAheadMs) {
      maxAheadMs = diff;
      sampleRemoteIso = raw;
    }
  }

  if (maxAheadMs > thresholdMs) {
    return {
      hasSkew: true,
      maxAheadMinutes: Math.max(1, Math.round(maxAheadMs / 60000)),
      sampleRemoteIso,
    };
  }
  return { hasSkew: false, maxAheadMinutes: 0 };
}

export function isTransientLockOrNetworkError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || "").toLowerCase();
  if (!msg) return true;
  return (
    msg.includes("lock") ||
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("busy") ||
    msg.includes("too many") ||
    msg.includes("rate") ||
    msg.includes("failed to fetch") ||
    msg.includes("network") ||
    msg.includes("502") ||
    msg.includes("503") ||
    msg.includes("504") ||
    msg.includes("429") ||
    msg.includes("script error") ||
    msg.includes("server")
  );
}

/**
 * Retries transient server busy / LockService timeout errors with exponential backoff + jitter.
 */
export async function withSyncRetry<T>(
  fn: (attempt: number) => Promise<T>,
  options?: { maxRetries?: number; baseDelayMs?: number }
): Promise<{ result: T; retriesUsed: number }> {
  const maxRetries = options?.maxRetries ?? 2;
  const baseDelayMs = options?.baseDelayMs ?? 900;
  let attempt = 0;

  while (true) {
    try {
      const result = await fn(attempt);
      return { result, retriesUsed: attempt };
    } catch (err) {
      if (attempt >= maxRetries || !isTransientLockOrNetworkError(err)) {
        const enriched = err instanceof Error ? err : new Error(String(err || "Sync error"));
        (enriched as any).retriesUsed = attempt;
        throw enriched;
      }
      const jitter = Math.floor(Math.random() * 450);
      const waitMs = baseDelayMs * Math.pow(2, attempt) + jitter;
      await new Promise((res) => setTimeout(res, waitMs));
      attempt += 1;
    }
  }
}

export type SyncConflictKind =
  | "paused_prepull"
  | "field_conflict"
  | "clock_skew"
  | "server_busy"
  | "tarbiyah_paused";

export interface SyncConflictReport {
  id: string;
  kind: SyncConflictKind;
  title: string;
  summary: string;
  details: string[];
  affectedScopes: string[];
  clockSkewMinutes?: number;
  retriesUsed?: number;
  timestamp: string;
  canRetryPush?: boolean;
  canPull?: boolean;
}

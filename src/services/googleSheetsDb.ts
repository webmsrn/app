import type {
  Student,
  CentralUsthad,
  TarbiyahCycle,
  TarbiyahQuestion,
  StudentTarbiyahRecord,
  TombstoneEntry,
  UsthadTombstoneEntry,
  StudentPinSourceType,
  SiblingSecurityMode,
} from "../types";
import type { ClassDivisionEntry } from "../utils/centralHubSync";
import { getSheetsAccessToken } from "./googleAuth";
import {
  SAAS_MASTER_CONFIG,
  SaasSadarSession,
  isSaasMasterConfigured,
  loadSadarSession,
} from "./saasMasterConfig";

export const SHEETS_CONFIG_STORAGE_KEY = "seamanager_sheets_config_v1";

export const SHEET_TABS = {
  MADRASAS: "Madrasas",
  META: "Meta_Profile",
  STUDENTS: "Students",
  USTHADS: "Usthads",
  CYCLES: "Tarbiyah_Cycles",
  QUESTIONS: "Tarbiyah_Questions",
  RECORDS: "Tarbiyah_Records",
  PATCHES: "Patches_And_Requests",
} as const;

export const DATA_TABS = [
  SHEET_TABS.META,
  SHEET_TABS.STUDENTS,
  SHEET_TABS.USTHADS,
  SHEET_TABS.CYCLES,
  SHEET_TABS.QUESTIONS,
  SHEET_TABS.RECORDS,
  SHEET_TABS.PATCHES,
] as const;

export const SHEET_HEADERS: Record<string, string[]> = {
  [SHEET_TABS.MADRASAS]: [
    "madrasaId",
    "madrasaName",
    "sadarUsername",
    "sadarPassword",
    "place",
    "regNo",
    "whatsapp",
    "academicYear",
    "isActive",
    "updatedAt",
  ],
  [SHEET_TABS.META]: ["madrasaId", "key", "value", "updatedAt"],
  [SHEET_TABS.STUDENTS]: [
    "madrasaId",
    "id",
    "name",
    "gender",
    "classLevel",
    "division",
    "admissionNo",
    "dob",
    "parentName",
    "parentPhone",
    "customPin",
    "houseTeam",
    "isActive",
    "updatedAt",
    "extraJson",
  ],
  [SHEET_TABS.USTHADS]: [
    "madrasaId",
    "id",
    "name",
    "phone",
    "pin",
    "role",
    "isActive",
    "assignmentsJson",
    "permissionsJson",
    "updatedAt",
  ],
  [SHEET_TABS.CYCLES]: [
    "madrasaId",
    "id",
    "title",
    "description",
    "academicYear",
    "status",
    "cadence",
    "startDate",
    "endDate",
    "applicableClassesJson",
    "metaJson",
    "updatedAt",
  ],
  [SHEET_TABS.QUESTIONS]: [
    "madrasaId",
    "rowKey",
    "cycleId",
    "id",
    "orderIndex",
    "title",
    "targetRole",
    "cadence",
    "inputType",
    "maxPoints",
    "rawJson",
  ],
  [SHEET_TABS.RECORDS]: [
    "madrasaId",
    "rowKey",
    "cycleId",
    "className",
    "studentId",
    "studentName",
    "admissionNo",
    "totalParentPoints",
    "maxParentPoints",
    "totalTeacherPoints",
    "maxTeacherPoints",
    "bonusPointsTotal",
    "totalScore",
    "maxTotalScore",
    "percentage",
    "parentVerified",
    "parentEvaluatedAt",
    "teacherEvaluatedAt",
    "parentEvaluatorName",
    "teacherEvaluatorName",
    "remarks",
    "recordJson",
    "updatedAt",
  ],
  [SHEET_TABS.PATCHES]: [
    "madrasaId",
    "id",
    "type",
    "targetId",
    "payloadJson",
    "status",
    "createdAt",
    "resolvedAt",
  ],
};

export interface GoogleSheetsConnectionConfig {
  spreadsheetId: string;
  spreadsheetTitle?: string;
  bridgeUrl?: string;
  lastSyncedAt?: string;
  connectedEmail?: string;
}

export interface SheetWorkspaceMeta {
  madrasaName: string;
  madrasaRegNo: string;
  madrasaPlace: string;
  madrasaWhatsapp: string;
  academicYear: string;
  studentPinSource: StudentPinSourceType;
  siblingSecurityMode: SiblingSecurityMode;
  requireParentCaptcha?: boolean;
  autoCalculateMeeladCategory: boolean;
  meeladRuleConfig?: any;
  madrasaTeams?: any[];
  teamSpiritConfig?: any;
  classDivisionsMap: Record<string, ClassDivisionEntry[]>;
  deletedStudentIds: TombstoneEntry[];
  deletedUsthadIds?: UsthadTombstoneEntry[];
  deletedCycleIds: string[];
  activeCycleId: string | null;
  appsScriptBridgeUrl?: string;
  metaFieldTimestamps?: Record<string, string>;
  updatedAt: string;
}

export interface SheetPatchEntry {
  id: string;
  type: "usthad_patch" | "pin_reset_request";
  targetId: string;
  payload: any;
  status: "pending" | "resolved" | "acked";
  createdAt: string;
  resolvedAt?: string;
}

export interface FullSheetWorkspaceSnapshot {
  meta: Partial<SheetWorkspaceMeta>;
  students: Student[];
  usthads: CentralUsthad[];
  cycles: TarbiyahCycle[];
  patches: SheetPatchEntry[];
  spreadsheetTitle?: string;
}

export interface SheetWriteOptions {
  accessToken?: string | null;
  bridgeUrl?: string | null;
  madrasaId?: string;
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = String(input || "").trim();
  if (!trimmed) return "";
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) return urlMatch[1];
  const cleanId = trimmed.replace(/[^a-zA-Z0-9-_]/g, "");
  return cleanId.length >= 20 ? cleanId : trimmed;
}

export function loadSheetsConfig(): GoogleSheetsConnectionConfig | null {
  try {
    let storedLastSyncedAt: string | undefined;
    if (typeof window !== "undefined") {
      const raw = localStorage.getItem(SHEETS_CONFIG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.lastSyncedAt) storedLastSyncedAt = String(parsed.lastSyncedAt);
      }
    }

    if (isSaasMasterConfigured()) {
      return {
        spreadsheetId: SAAS_MASTER_CONFIG.spreadsheetId,
        bridgeUrl: SAAS_MASTER_CONFIG.bridgeUrl,
        spreadsheetTitle: "SeaManager Cloud Database",
        ...(storedLastSyncedAt ? { lastSyncedAt: storedLastSyncedAt } : {}),
      };
    }

    if (typeof window === "undefined") return null;
    const raw = localStorage.getItem(SHEETS_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.spreadsheetId) return null;
    return parsed as GoogleSheetsConnectionConfig;
  } catch {
    if (isSaasMasterConfigured()) {
      return {
        spreadsheetId: SAAS_MASTER_CONFIG.spreadsheetId,
        bridgeUrl: SAAS_MASTER_CONFIG.bridgeUrl,
        spreadsheetTitle: "SeaManager Cloud Database",
      };
    }
    return null;
  }
}

export function saveSheetsConfig(cfg: GoogleSheetsConnectionConfig | null): void {
  try {
    if (!cfg || !cfg.spreadsheetId) {
      localStorage.removeItem(SHEETS_CONFIG_STORAGE_KEY);
    } else {
      localStorage.setItem(SHEETS_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("seamanager_sheets_config_updated", { detail: cfg }));
    }
  } catch {}
}

function resolveEffectiveMadrasaId(explicitMadrasaId?: string): string {
  const cleanExplicit = String(explicitMadrasaId || "").trim();
  if (cleanExplicit && cleanExplicit !== "demo_madrasa") return cleanExplicit;
  const sessionId = loadSadarSession()?.madrasaId;
  if (sessionId) return sessionId;
  return cleanExplicit || "default";
}

function safeJsonParse<T>(str: string | undefined, fallback: T): T {
  if (!str || typeof str !== "string") return fallback;
  try {
    return JSON.parse(str) as T;
  } catch {
    return fallback;
  }
}

function rowsToObjects(rows: any[][]): Record<string, string>[] {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const headers = (rows[0] || []).map((h) => String(h || "").trim());
  const out: Record<string, string>[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!Array.isArray(r) || r.every((c) => c === undefined || c === null || String(c).trim() === "")) {
      continue;
    }
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = r[idx] !== undefined && r[idx] !== null ? String(r[idx]) : "";
    });
    out.push(obj);
  }
  return out;
}

function filterTenantRows(rows: Record<string, string>[], madrasaId?: string): Record<string, string>[] {
  const targetId = String(madrasaId || "").trim();
  if (!targetId) return rows;
  return rows.filter((r) => {
    if (r.madrasaId === undefined) return true;
    return String(r.madrasaId).trim() === targetId;
  });
}

async function bridgePost(bridgeUrl: string, payload: Record<string, any>): Promise<any> {
  const res = await fetch(bridgeUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(json?.error || `സെർവർ കണക്ഷൻ പിശക് (${res.status})`);
  }
  if (json?.success === false) {
    throw new Error(json?.error || "സെർവർ ഡാറ്റ സേവ് ചെയ്യാൻ സാധിച്ചില്ല.");
  }
  return json;
}

export async function loginSadarViaBridge(
  username: string,
  password: string
): Promise<SaasSadarSession> {
  const cfg = loadSheetsConfig();
  if (!cfg?.spreadsheetId || !cfg?.bridgeUrl) {
    throw new Error("സെർവർ കണക്ഷൻ ക്രമീകരിച്ചിട്ടില്ല. അഡ്മിനുമായി ബന്ധപ്പെടുക.");
  }
  const cleanUser = username.trim();
  const cleanPass = password.trim();
  if (!cleanUser || !cleanPass) {
    throw new Error("യൂസർ നെയിമും പാസ്‌വേഡും നൽകുക.");
  }

  let json: any;
  try {
    json = await bridgePost(cfg.bridgeUrl, {
      action: "sadarLogin",
      sheetId: cfg.spreadsheetId,
      username: cleanUser,
      password: cleanPass,
    });
  } catch (err: any) {
    const msg = String(err?.message || "");
    if (msg.toLowerCase().includes("unknown action")) {
      throw new Error(
        "ബാക്കെൻഡ് Apps Script അപ്ഡേറ്റ് ചെയ്തിട്ടില്ല. പുതിയ Multi-Tenant Code.gs വിന്യസിക്കുക."
      );
    }
    throw err;
  }

  const m = json?.madrasa;
  if (!m?.madrasaId) {
    throw new Error("യൂസർ നെയിമോ പാസ്‌വേഡോ തെറ്റാണ്.");
  }

  return {
    madrasaId: String(m.madrasaId).trim(),
    madrasaName: String(m.madrasaName || "സമസ്ത മദ്റസ").trim(),
    username: String(m.username || cleanUser).trim(),
    regNo: String(m.regNo || "").trim(),
    place: String(m.place || "").trim(),
    whatsapp: String(m.whatsapp || "").trim(),
    academicYear: String(m.academicYear || "").trim(),
    loggedInAt: new Date().toISOString(),
  };
}

async function sheetsFetch(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<any> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const errMsg =
      json?.error?.message ||
      json?.message ||
      `Google Sheets API error (${res.status})`;
    const err = new Error(errMsg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return json;
}

export async function createSeaManagerGoogleSheet(
  madrasaName: string,
  accessToken: string
): Promise<{ spreadsheetId: string; title: string; url: string }> {
  const title = `SeaManager DB - ${madrasaName || "Madrasa"}`;
  const tabList = Object.values(SHEET_TABS);

  const created = await sheetsFetch(
    "https://sheets.googleapis.com/v4/spreadsheets",
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({
        properties: { title },
        sheets: tabList.map((tabName) => ({
          properties: {
            title: tabName,
            gridProperties: { frozenRowCount: 1 },
          },
        })),
      }),
    }
  );

  const spreadsheetId = created.spreadsheetId as string;

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "RAW",
        data: tabList.map((tabName) => ({
          range: `${tabName}!A1`,
          values: [SHEET_HEADERS[tabName]],
        })),
      }),
    }
  );

  return {
    spreadsheetId,
    title: created?.properties?.title || title,
    url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

export async function verifyAndEnsureSheetTabs(
  spreadsheetId: string,
  accessToken: string
): Promise<{ title: string; createdTabs: string[] }> {
  const meta = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=properties.title,sheets.properties.title`,
    accessToken
  );

  const existingTitles = new Set<string>(
    (meta?.sheets || []).map((s: any) => String(s?.properties?.title || ""))
  );
  const missingTabs = Object.values(SHEET_TABS).filter((t) => !existingTitles.has(t));

  if (missingTabs.length > 0) {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}:batchUpdate`,
      accessToken,
      {
        method: "POST",
        body: JSON.stringify({
          requests: missingTabs.map((t) => ({
            addSheet: {
              properties: {
                title: t,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          })),
        }),
      }
    );
  }

  const ranges = Object.values(SHEET_TABS).map((t) => `${t}!A1:Z1`);
  const qs = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join("&");
  const headerBatch = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchGet?${qs}`,
    accessToken
  );

  const headerWrites: { range: string; values: string[][] }[] = [];
  (headerBatch?.valueRanges || []).forEach((vr: any, idx: number) => {
    const tabName = Object.values(SHEET_TABS)[idx];
    const row1 = vr?.values?.[0];
    if (!Array.isArray(row1) || row1.length === 0) {
      headerWrites.push({
        range: `${tabName}!A1`,
        values: [SHEET_HEADERS[tabName]],
      });
    }
  });

  if (headerWrites.length > 0) {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values:batchUpdate`,
      accessToken,
      {
        method: "POST",
        body: JSON.stringify({
          valueInputOption: "RAW",
          data: headerWrites,
        }),
      }
    );
  }

  return {
    title: String(meta?.properties?.title || "Connected Database"),
    createdTabs: missingTabs,
  };
}

async function readViaPublicGviz(
  spreadsheetId: string,
  tabName: string
): Promise<any[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
    spreadsheetId
  )}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(tabName)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Public sheet read failed (${res.status})`);
  const txt = await res.text();
  const start = txt.indexOf("{");
  const end = txt.lastIndexOf("}");
  if (start === -1 || end === -1) return [];
  const parsed = JSON.parse(txt.slice(start, end + 1));
  const cols = (parsed?.table?.cols || []).map((c: any) => String(c?.label || c?.id || ""));
  const rows = (parsed?.table?.rows || []).map((r: any) =>
    (r?.c || []).map((cell: any) => (cell?.v !== undefined && cell?.v !== null ? String(cell.v) : ""))
  );
  if (cols.some(Boolean)) {
    return [cols, ...rows];
  }
  return rows;
}

export async function pullFullWorkspaceFromSheet(
  spreadsheetId: string,
  options?: SheetWriteOptions
): Promise<FullSheetWorkspaceSnapshot> {
  const cfg = loadSheetsConfig();
  const bridgeUrl = options?.bridgeUrl ?? cfg?.bridgeUrl ?? "";
  const token = options?.accessToken ?? getSheetsAccessToken();
  const madrasaId = resolveEffectiveMadrasaId(options?.madrasaId);

  let tabValues: Record<string, any[][]> = {};
  let spreadsheetTitle = cfg?.spreadsheetTitle;
  let fallbackMadrasaMeta: Record<string, any> | null = null;

  if (bridgeUrl) {
    const sep = bridgeUrl.includes("?") ? "&" : "?";
    const res = await fetch(
      `${bridgeUrl}${sep}action=readAll&sheetId=${encodeURIComponent(
        spreadsheetId
      )}&madrasaId=${encodeURIComponent(madrasaId)}`
    );
    if (!res.ok) {
      throw new Error(`സെർവറുമായി ബന്ധപ്പെടാൻ സാധിച്ചില്ല (${res.status})`);
    }
    const json = await res.json();
    if (!json?.success || !json?.tabs) {
      throw new Error(json?.error || "സെർവർ വായിക്കുന്നതിൽ തടസ്സം.");
    }
    tabValues = json.tabs;
    if (json.title) spreadsheetTitle = String(json.title);
    if (json.madrasaProfile && typeof json.madrasaProfile === "object") {
      fallbackMadrasaMeta = json.madrasaProfile;
    }
  } else if (token) {
    const tabList = [...DATA_TABS];
    const qs = tabList
      .map((t) => `ranges=${encodeURIComponent(`${t}!A1:Z5000`)}`)
      .join("&");
    const [metaRes, valuesRes] = await Promise.all([
      sheetsFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          spreadsheetId
        )}?fields=properties.title`,
        token
      ).catch(() => null),
      sheetsFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          spreadsheetId
        )}/values:batchGet?${qs}`,
        token
      ),
    ]);
    if (metaRes?.properties?.title) {
      spreadsheetTitle = String(metaRes.properties.title);
    }
    (valuesRes?.valueRanges || []).forEach((vr: any, idx: number) => {
      const tabName = tabList[idx];
      tabValues[tabName] = vr?.values || [];
    });
  } else {
    const tabList = [...DATA_TABS];
    const results = await Promise.all(
      tabList.map(async (t) => {
        try {
          return [t, await readViaPublicGviz(spreadsheetId, t)] as const;
        } catch {
          return [t, [] as any[][]] as const;
        }
      })
    );
    results.forEach(([t, rows]) => {
      tabValues[t] = rows;
    });
    if (Object.values(tabValues).every((r) => !r || r.length === 0)) {
      throw new Error("സെൻട്രൽ ഡാറ്റ ലോഡ് ചെയ്യാൻ സാധിച്ചില്ല. ഇന്റർനെറ്റ് പരിശോധിക്കുക.");
    }
  }

  return parseTabValuesToSnapshot(tabValues, spreadsheetTitle, madrasaId, fallbackMadrasaMeta);
}

function parseTabValuesToSnapshot(
  tabValues: Record<string, any[][]>,
  spreadsheetTitle?: string,
  madrasaId?: string,
  fallbackMadrasaMeta?: Record<string, any> | null
): FullSheetWorkspaceSnapshot {
  // 1. Meta_Profile
  const metaRows = filterTenantRows(rowsToObjects(tabValues[SHEET_TABS.META] || []), madrasaId);
  const metaMap: Record<string, string> = {};
  metaRows.forEach((r) => {
    if (r.key) metaMap[r.key] = r.value ?? "";
  });

  const resolvedMadrasaName =
    metaMap.madrasaName !== undefined
      ? metaMap.madrasaName
      : fallbackMadrasaMeta?.madrasaName !== undefined
      ? String(fallbackMadrasaMeta.madrasaName)
      : undefined;

  const meta: Partial<SheetWorkspaceMeta> = {
    ...(resolvedMadrasaName !== undefined ? { madrasaName: resolvedMadrasaName } : {}),
    ...(metaMap.madrasaRegNo !== undefined
      ? { madrasaRegNo: metaMap.madrasaRegNo }
      : fallbackMadrasaMeta?.regNo !== undefined
      ? { madrasaRegNo: String(fallbackMadrasaMeta.regNo) }
      : {}),
    ...(metaMap.madrasaPlace !== undefined
      ? { madrasaPlace: metaMap.madrasaPlace }
      : fallbackMadrasaMeta?.place !== undefined
      ? { madrasaPlace: String(fallbackMadrasaMeta.place) }
      : {}),
    ...(metaMap.madrasaWhatsapp !== undefined
      ? { madrasaWhatsapp: metaMap.madrasaWhatsapp }
      : fallbackMadrasaMeta?.whatsapp !== undefined
      ? { madrasaWhatsapp: String(fallbackMadrasaMeta.whatsapp) }
      : {}),
    ...(metaMap.academicYear !== undefined
      ? { academicYear: metaMap.academicYear }
      : fallbackMadrasaMeta?.academicYear !== undefined
      ? { academicYear: String(fallbackMadrasaMeta.academicYear) }
      : {}),
    ...(metaMap.studentPinSource
      ? { studentPinSource: metaMap.studentPinSource as StudentPinSourceType }
      : {}),
    ...(metaMap.siblingSecurityMode
      ? { siblingSecurityMode: metaMap.siblingSecurityMode as SiblingSecurityMode }
      : {}),
    ...(metaMap.requireParentCaptcha !== undefined
      ? { requireParentCaptcha: metaMap.requireParentCaptcha === "true" }
      : {}),
    ...(metaMap.autoCalculateMeeladCategory !== undefined
      ? { autoCalculateMeeladCategory: metaMap.autoCalculateMeeladCategory !== "false" }
      : {}),
    ...(metaMap.meeladRuleConfig
      ? { meeladRuleConfig: safeJsonParse(metaMap.meeladRuleConfig, null) }
      : {}),
    ...(metaMap.madrasaTeams
      ? { madrasaTeams: safeJsonParse(metaMap.madrasaTeams, []) }
      : {}),
    ...(metaMap.teamSpiritConfig
      ? { teamSpiritConfig: safeJsonParse(metaMap.teamSpiritConfig, null) }
      : {}),
    ...(metaMap.classDivisionsMap
      ? { classDivisionsMap: safeJsonParse(metaMap.classDivisionsMap, {}) }
      : {}),
    ...(metaMap.deletedStudentIds
      ? { deletedStudentIds: safeJsonParse(metaMap.deletedStudentIds, []) }
      : {}),
    ...(metaMap.deletedUsthadIds
      ? { deletedUsthadIds: safeJsonParse(metaMap.deletedUsthadIds, []) }
      : {}),
    ...(metaMap.deletedCycleIds
      ? { deletedCycleIds: safeJsonParse(metaMap.deletedCycleIds, []) }
      : {}),
    ...(metaMap.activeCycleId !== undefined
      ? { activeCycleId: metaMap.activeCycleId || null }
      : {}),
    ...(metaMap.appsScriptBridgeUrl
      ? { appsScriptBridgeUrl: metaMap.appsScriptBridgeUrl }
      : {}),
    ...(metaMap.metaFieldTimestamps
      ? { metaFieldTimestamps: safeJsonParse<Record<string, string>>(metaMap.metaFieldTimestamps, {}) }
      : {}),
    ...(metaMap.updatedAt ? { updatedAt: metaMap.updatedAt } : {}),
  };

  // Helper for case-insensitive and flexible sheet column lookup
  const getRowVal = (row: Record<string, string>, possibleKeys: string[]): string => {
    for (const k of possibleKeys) {
      if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== "") {
        return String(row[k]).trim();
      }
    }
    const cleanKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const targetKeys = possibleKeys.map(cleanKey);
    for (const [rk, rv] of Object.entries(row)) {
      if (targetKeys.includes(cleanKey(rk)) && rv !== undefined && rv !== null && String(rv).trim() !== "") {
        return String(rv).trim();
      }
    }
    return "";
  };

  // 2. Students
  const studentRows = filterTenantRows(rowsToObjects(tabValues[SHEET_TABS.STUDENTS] || []), madrasaId);
  const students: Student[] = studentRows
    .map((r) => {
      const extra = safeJsonParse<Record<string, any>>(r.extraJson, {});
      const sId =
        getRowVal(r, ["id", "studentId", "ID", "Id", "student_id", "admissionNo", "admissionNumber", "admNo"]) ||
        extra.id ||
        "";
      const sName =
        getRowVal(r, ["name", "studentName", "Name", "student_name", "fullName", "Full Name", "Student Name"]) ||
        extra.name ||
        "";
      if (!sId && !sName) return null;

      const rawGender = getRowVal(r, ["gender", "Gender", "sex", "Sex"]) || extra.gender || "";
      const gender = (rawGender === "Girl" || rawGender === "Female" ? "Female" : "Male") as "Male" | "Female";
      const classLevel =
        getRowVal(r, ["classLevel", "class", "Class", "standard", "Standard", "class_level", "ClassLevel"]) ||
        extra.classLevel ||
        "Class 1";
      const division =
        getRowVal(r, ["division", "Division", "div", "Div", "section", "Section"]) ||
        extra.division ||
        "";
      const admissionNumber =
        getRowVal(r, [
          "admissionNo",
          "admissionNumber",
          "admNo",
          "admission_no",
          "Admission No",
          "Admission Number",
          "adNo",
          "rollNo",
          "Roll No",
        ]) ||
        extra.admissionNumber ||
        extra.admissionNo ||
        "";
      const rawDob = getRowVal(r, [
        "dob",
        "DOB",
        "Dob",
        "dateOfBirth",
        "Date of Birth",
        "DateOfBirth",
        "birthDate",
        "date_of_birth",
        "DOB (DD/MM/YYYY)",
        "DOB(DD/MM/YYYY)",
        "birth_date",
      ]);
      const finalDob = rawDob || extra.dob || extra.DOB || extra.dateOfBirth || extra.birthDate || "";
      const fatherName =
        getRowVal(r, [
          "parentName",
          "fatherName",
          "father",
          "guardian",
          "Parent Name",
          "Father Name",
          "guardianName",
        ]) ||
        extra.fatherName ||
        extra.parentName ||
        "";
      const phone =
        getRowVal(r, [
          "parentPhone",
          "phone",
          "mobile",
          "whatsapp",
          "contact",
          "Phone",
          "Mobile",
          "parentMobile",
          "Parent Phone",
        ]) ||
        extra.phone ||
        extra.parentPhone ||
        "";
      const customPin =
        getRowVal(r, ["customPin", "pin", "PIN", "password", "custom_pin", "Custom PIN", "accessPin"]) ||
        extra.customPin ||
        extra.pin ||
        "";
      const aadhaar =
        getRowVal(r, [
          "aadhaar",
          "adhaar",
          "adhar",
          "uid",
          "UID",
          "aadhaarNo",
          "aadhaarNumber",
          "Aadhaar",
        ]) ||
        extra.aadhaar ||
        extra.uid ||
        "";
      const houseTeam =
        getRowVal(r, ["houseTeam", "house", "team", "House", "Team"]) || extra.houseTeam || "";
      const isActive =
        getRowVal(r, ["isActive", "status", "active"]) !== "false" && extra.isActive !== false;

      return {
        ...extra,
        id: sId,
        name: sName,
        gender,
        classLevel,
        division,
        admissionNumber,
        dob: finalDob,
        fatherName,
        phone,
        customPin,
        aadhaar,
        houseTeam,
        shift: extra.shift || "Morning",
        isActive,
        updatedAt: extra.updatedAt || r.updatedAt || "",
      } as unknown as Student;
    })
    .filter((s): s is Student => s !== null);

  // 3. Usthads
  const usthadRows = filterTenantRows(rowsToObjects(tabValues[SHEET_TABS.USTHADS] || []), madrasaId);
  const usthads: CentralUsthad[] = usthadRows
    .filter((r) => r.id && r.name)
    .map((r) => {
      const assignMeta = safeJsonParse<any>(r.assignmentsJson, {});
      const roleVal: CentralUsthad["role"] =
        r.role === "sadar" || r.role === "staff" ? r.role : "class_usthad";
      return {
        id: r.id,
        name: r.name,
        phone: r.phone || "",
        pin: r.pin || "",
        role: roleVal,
        isActive: r.isActive === "false" ? false : true,
        classLevel:
          assignMeta?.classLevel ||
          (Array.isArray(assignMeta) ? assignMeta[0]?.classLevel : "") ||
          "All",
        assignedClasses: Array.isArray(assignMeta?.assignedClasses)
          ? assignMeta.assignedClasses
          : [],
        division: assignMeta?.division || "All",
        assignedCohorts: Array.isArray(assignMeta?.assignedCohorts)
          ? assignMeta.assignedCohorts
          : [],
        permissions: safeJsonParse(r.permissionsJson, undefined),
        isPinLocked: Boolean(assignMeta?.isPinLocked),
        pinLockedAt: assignMeta?.pinLockedAt || null,
        failedPinAttempts: Number(assignMeta?.failedPinAttempts) || 0,
        pinLockUntil: assignMeta?.pinLockUntil || null,
        lastPinResetAt: assignMeta?.lastPinResetAt || null,
        updatedAt: assignMeta?.updatedAt || r.updatedAt || "",
      } as CentralUsthad;
    });

  // 4. Tarbiyah Questions grouped by cycleId
  const questionRows = filterTenantRows(rowsToObjects(tabValues[SHEET_TABS.QUESTIONS] || []), madrasaId);
  const questionsByCycle: Record<string, { order: number; q: TarbiyahQuestion }[]> = {};
  questionRows.forEach((r) => {
    const q = safeJsonParse<TarbiyahQuestion | null>(r.rawJson, null);
    if (!q || !r.cycleId) return;
    if (!questionsByCycle[r.cycleId]) questionsByCycle[r.cycleId] = [];
    questionsByCycle[r.cycleId].push({
      order: Number(r.orderIndex) || 0,
      q,
    });
  });

  // 5. Tarbiyah Records grouped by cycleId -> className -> studentId
  const recordRows = filterTenantRows(rowsToObjects(tabValues[SHEET_TABS.RECORDS] || []), madrasaId);
  const recordsByCycle: Record<string, Record<string, Record<string, StudentTarbiyahRecord>>> = {};
  recordRows.forEach((r) => {
    if (!r.cycleId || !r.studentId) return;
    const cls = r.className || "Class 1";
    const parsed = safeJsonParse<StudentTarbiyahRecord | null>(r.recordJson, null);
    if (!parsed) return;
    if (!recordsByCycle[r.cycleId]) recordsByCycle[r.cycleId] = {};
    if (!recordsByCycle[r.cycleId][cls]) recordsByCycle[r.cycleId][cls] = {};
    recordsByCycle[r.cycleId][cls][r.studentId] = parsed;
  });

  // 6. Tarbiyah Cycles
  const cycleRows = filterTenantRows(rowsToObjects(tabValues[SHEET_TABS.CYCLES] || []), madrasaId);
  const cycles: TarbiyahCycle[] = cycleRows
    .filter((r) => r.id && r.title)
    .map((r) => {
      const metaObj = safeJsonParse<Record<string, any>>(r.metaJson, {});
      const qItems = (questionsByCycle[r.id] || [])
        .sort((a, b) => a.order - b.order)
        .map((item) => item.q);
      const rawApp = String(r.applicableClassesJson || "").trim();
      const parsedApplicable =
        rawApp.toUpperCase() === "ALL"
          ? "ALL"
          : safeJsonParse<string[] | "ALL">(rawApp, metaObj.applicableClasses ?? []);
      const resolvedStartDate = metaObj.startDate || r.startDate || "";
      const resolvedEndDate = metaObj.endDate || r.endDate || "";
      return {
        ...metaObj,
        id: r.id,
        madrasaId: r.madrasaId || metaObj.madrasaId || madrasaId || "default",
        madrasaName: resolvedMadrasaName || metaObj.madrasaName || spreadsheetTitle || "മദ്റസ",
        title: r.title,
        academicYear: r.academicYear || "",
        status: (r.status || "active") as TarbiyahCycle["status"],
        frequency: (r.cadence || metaObj.frequency || "daily") as TarbiyahCycle["frequency"],
        startDate: resolvedStartDate,
        endDate: resolvedEndDate,
        teacherDeadline: metaObj.teacherDeadline || resolvedEndDate,
        parentDeadline: metaObj.parentDeadline || resolvedEndDate,
        isParentWindowOpen: metaObj.isParentWindowOpen !== false,
        isTeacherWindowOpen: metaObj.isTeacherWindowOpen !== false,
        isPublishedBySadar: Boolean(metaObj.isPublishedBySadar),
        applicableClasses: parsedApplicable,
        questions: qItems.length > 0 ? qItems : metaObj.questions || [],
        records: recordsByCycle[r.id] || {},
        updatedAt: r.updatedAt || metaObj.updatedAt || new Date().toISOString(),
      } as unknown as TarbiyahCycle;
    });

  // 7. Patches & Pin Reset Requests
  const patchRows = filterTenantRows(rowsToObjects(tabValues[SHEET_TABS.PATCHES] || []), madrasaId);
  const patches: SheetPatchEntry[] = patchRows
    .filter((r) => r.id)
    .map((r) => ({
      id: r.id,
      type: (r.type === "pin_reset_request" ? "pin_reset_request" : "usthad_patch") as
        | "usthad_patch"
        | "pin_reset_request",
      targetId: r.targetId || "",
      payload: safeJsonParse(r.payloadJson, {}),
      status: (r.status || "pending") as "pending" | "resolved" | "acked",
      createdAt: r.createdAt || new Date().toISOString(),
      resolvedAt: r.resolvedAt || undefined,
    }));

  return {
    meta,
    students,
    usthads,
    cycles,
    patches,
    spreadsheetTitle: resolvedMadrasaName || spreadsheetTitle,
  };
}

function buildMetaRows(meta: Partial<SheetWorkspaceMeta>, madrasaId: string): (string | number | boolean)[][] {
  const now = new Date().toISOString();
  const entries: [string, string][] = [
    ["madrasaName", String(meta.madrasaName || "")],
    ["madrasaRegNo", String(meta.madrasaRegNo || "")],
    ["madrasaPlace", String(meta.madrasaPlace || "")],
    ["madrasaWhatsapp", String(meta.madrasaWhatsapp || "")],
    ["academicYear", String(meta.academicYear || "")],
    ["studentPinSource", String(meta.studentPinSource || "dob")],
    ["siblingSecurityMode", String(meta.siblingSecurityMode || "strict_family_phone")],
    ["requireParentCaptcha", String(Boolean(meta.requireParentCaptcha))],
    ["autoCalculateMeeladCategory", String(meta.autoCalculateMeeladCategory !== false)],
    ...(meta.meeladRuleConfig ? ([["meeladRuleConfig", JSON.stringify(meta.meeladRuleConfig)]] as [string, string][]) : []),
    ...(Array.isArray(meta.madrasaTeams) && meta.madrasaTeams.length > 0
      ? ([["madrasaTeams", JSON.stringify(meta.madrasaTeams)]] as [string, string][])
      : []),
    ...(meta.teamSpiritConfig ? ([["teamSpiritConfig", JSON.stringify(meta.teamSpiritConfig)]] as [string, string][]) : []),
    ["classDivisionsMap", JSON.stringify(meta.classDivisionsMap || {})],
    ["deletedStudentIds", JSON.stringify(meta.deletedStudentIds || [])],
    ["deletedUsthadIds", JSON.stringify(meta.deletedUsthadIds || [])],
    ["deletedCycleIds", JSON.stringify(meta.deletedCycleIds || [])],
    ["activeCycleId", String(meta.activeCycleId || "")],
    ...(meta.metaFieldTimestamps && Object.keys(meta.metaFieldTimestamps).length > 0
      ? ([["metaFieldTimestamps", JSON.stringify(meta.metaFieldTimestamps)]] as [string, string][])
      : []),
    ["updatedAt", meta.updatedAt || now],
  ];
  return entries.map(([k, v]) => [madrasaId, k, v, now]);
}

function buildStudentRows(students: Student[], madrasaId: string): (string | number | boolean)[][] {
  const now = new Date().toISOString();
  return students.map((s) => {
    const {
      id,
      name,
      gender,
      classLevel,
      division,
      admissionNumber,
      dob,
      fatherName,
      phone,
      customPin,
      houseTeam,
      isActive,
      updatedAt,
      ...rest
    } = s as any;
    const effectiveDob = dob || rest.DOB || rest.dateOfBirth || rest.birthDate || "";
    const studentUpdatedAt = (updatedAt && String(updatedAt)) || now;
    return [
      madrasaId,
      id || "",
      name || "",
      gender === "Female" || gender === "Girl" ? "Female" : "Male",
      classLevel || "Class 1",
      division || "",
      admissionNumber || rest.admissionNo || "",
      effectiveDob || "",
      fatherName || rest.parentName || "",
      phone || rest.parentPhone || "",
      customPin || "",
      houseTeam || "",
      isActive === false ? "false" : "true",
      studentUpdatedAt,
      JSON.stringify({ ...rest, updatedAt: studentUpdatedAt }),
    ];
  });
}

function buildUsthadRows(usthads: CentralUsthad[], madrasaId: string): (string | number | boolean)[][] {
  const now = new Date().toISOString();
  return usthads.map((u) => [
    madrasaId,
    u.id || "",
    u.name || "",
    u.phone || "",
    u.pin || "",
    u.role || "class_usthad",
    u.isActive === false ? "false" : "true",
    JSON.stringify({
      classLevel: u.classLevel || "All",
      assignedClasses: u.assignedClasses || [],
      division: u.division || "All",
      assignedCohorts: u.assignedCohorts || [],
      isPinLocked: Boolean(u.isPinLocked),
      pinLockedAt: u.pinLockedAt || null,
      failedPinAttempts: Number(u.failedPinAttempts) || 0,
      pinLockUntil: u.pinLockUntil || null,
      lastPinResetAt: u.lastPinResetAt || null,
      updatedAt: u.updatedAt || now,
    }),
    JSON.stringify(u.permissions || {}),
    now,
  ]);
}

function buildTarbiyahRows(
  cycles: TarbiyahCycle[],
  students: Student[],
  madrasaId: string
): {
  cycleRows: (string | number | boolean)[][];
  questionRows: (string | number | boolean)[][];
  recordRows: (string | number | boolean)[][];
} {
  const now = new Date().toISOString();
  const studentLookup = new Map(students.map((s) => [s.id, s]));
  const cycleRows: (string | number | boolean)[][] = [];
  const questionRows: (string | number | boolean)[][] = [];
  const recordRows: (string | number | boolean)[][] = [];

  cycles.forEach((cycle) => {
    const {
      id,
      title,
      academicYear,
      status,
      frequency,
      startDate,
      endDate,
      applicableClasses,
      questions,
      records,
      ...restMeta
    } = cycle as any;

    cycleRows.push([
      madrasaId,
      id || "",
      title || "",
      restMeta.description || "",
      academicYear || "",
      status || "active",
      frequency || restMeta.cadence || "daily",
      startDate || "",
      endDate || "",
      JSON.stringify(applicableClasses || []),
      JSON.stringify({
        ...restMeta,
        madrasaId,
        startDate: startDate || "",
        endDate: endDate || "",
        applicableClasses: applicableClasses ?? "ALL",
      }),
      cycle.updatedAt || now,
    ]);

    (questions || []).forEach((q: TarbiyahQuestion, idx: number) => {
      questionRows.push([
        madrasaId,
        `${id}__${q.id}`,
        id,
        q.id,
        idx,
        q.title || "",
        q.target || "parent",
        q.cadence || frequency || "daily",
        q.answerType || "yesno",
        Number(q.maxPoints) || 0,
        JSON.stringify(q),
      ]);
    });

    Object.entries(records || {}).forEach(([cls, stuMap]) => {
      Object.entries(stuMap || {}).forEach(([sid, rec]) => {
        if (!rec) return;
        const stu = studentLookup.get(sid);
        recordRows.push([
          madrasaId,
          `${id}__${sid}`,
          id,
          cls,
          sid,
          stu?.name || rec.studentName || "",
          stu?.admissionNumber || "",
          Number(rec.totalParentPoints) || 0,
          Number(rec.maxParentPoints) || 0,
          Number(rec.totalTeacherPoints) || 0,
          Number(rec.maxTeacherPoints) || 0,
          Number(rec.bonusPointsTotal) || 0,
          Number(rec.totalScore) || 0,
          Number(rec.maxTotalScore) || 0,
          Number(rec.percentage) || 0,
          rec.parentVerified ? "true" : "false",
          rec.parentEvaluatedAt || "",
          rec.teacherEvaluatedAt || "",
          rec.parentEvaluatorName || "",
          rec.teacherEvaluatorName || "",
          rec.remarks || "",
          JSON.stringify(rec),
          rec.parentEvaluatedAt || rec.teacherEvaluatedAt || now,
        ]);
      });
    });
  });

  return { cycleRows, questionRows, recordRows };
}

async function replaceSheetTabData(
  spreadsheetId: string,
  tabName: string,
  rows: (string | number | boolean)[][],
  accessToken: string
): Promise<void> {
  const header = SHEET_HEADERS[tabName];
  const allRows = [
    header,
    ...rows.map((r) => r.map((cell) => (cell === undefined || cell === null ? "" : cell))),
  ];

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`${tabName}!A1:Z5000`)}:clear`,
    accessToken,
    { method: "POST", body: JSON.stringify({}) }
  );

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`${tabName}!A1`)}?valueInputOption=RAW`,
    accessToken,
    {
      method: "PUT",
      body: JSON.stringify({
        range: `${tabName}!A1`,
        majorDimension: "ROWS",
        values: allRows,
      }),
    }
  );
}

async function pushTabsGeneric(
  spreadsheetId: string,
  madrasaId: string,
  tabsPayload: Record<string, (string | number | boolean)[][]>,
  options?: SheetWriteOptions
): Promise<void> {
  const cfg = loadSheetsConfig();
  const bridgeUrl = options?.bridgeUrl ?? cfg?.bridgeUrl ?? "";
  const token = options?.accessToken ?? getSheetsAccessToken();

  if (bridgeUrl) {
    const formattedTabs: Record<string, { headers: string[]; rows: (string | number | boolean)[][] }> = {};
    Object.entries(tabsPayload).forEach(([tabName, rows]) => {
      formattedTabs[tabName] = {
        headers: SHEET_HEADERS[tabName] || [],
        rows: rows.map((r) => r.map((c) => (c === undefined || c === null ? "" : c))),
      };
    });
    await bridgePost(bridgeUrl, {
      action: "pushMadrasaTabs",
      sheetId: spreadsheetId,
      madrasaId,
      tabs: formattedTabs,
    });
    return;
  }

  if (token) {
    await Promise.all(
      Object.entries(tabsPayload).map(([tabName, rows]) =>
        replaceSheetTabData(spreadsheetId, tabName, rows, token)
      )
    );
    return;
  }

  throw new Error("ക്ലൗഡ് സിങ്ക് കണക്ഷൻ ലഭ്യമല്ല.");
}

export async function pushMetaProfileToSheet(
  spreadsheetId: string,
  meta: Partial<SheetWorkspaceMeta>,
  accessToken?: string | null,
  options?: SheetWriteOptions
): Promise<void> {
  const madrasaId = resolveEffectiveMadrasaId(options?.madrasaId);
  await pushTabsGeneric(
    spreadsheetId,
    madrasaId,
    { [SHEET_TABS.META]: buildMetaRows(meta, madrasaId) },
    { ...options, accessToken }
  );
}

export async function pushStudentsToSheet(
  spreadsheetId: string,
  students: Student[],
  accessToken?: string | null,
  options?: SheetWriteOptions
): Promise<void> {
  const madrasaId = resolveEffectiveMadrasaId(options?.madrasaId);
  await pushTabsGeneric(
    spreadsheetId,
    madrasaId,
    { [SHEET_TABS.STUDENTS]: buildStudentRows(students, madrasaId) },
    { ...options, accessToken }
  );
}

export async function pushUsthadsToSheet(
  spreadsheetId: string,
  usthads: CentralUsthad[],
  accessToken?: string | null,
  options?: SheetWriteOptions
): Promise<void> {
  const madrasaId = resolveEffectiveMadrasaId(options?.madrasaId);
  await pushTabsGeneric(
    spreadsheetId,
    madrasaId,
    { [SHEET_TABS.USTHADS]: buildUsthadRows(usthads, madrasaId) },
    { ...options, accessToken }
  );
}

export async function pushTarbiyahAllToSheet(
  spreadsheetId: string,
  cycles: TarbiyahCycle[],
  students: Student[],
  accessToken?: string | null,
  options?: SheetWriteOptions
): Promise<void> {
  const madrasaId = resolveEffectiveMadrasaId(options?.madrasaId);
  const { cycleRows, questionRows, recordRows } = buildTarbiyahRows(cycles, students, madrasaId);
  await pushTabsGeneric(
    spreadsheetId,
    madrasaId,
    {
      [SHEET_TABS.CYCLES]: cycleRows,
      [SHEET_TABS.QUESTIONS]: questionRows,
      [SHEET_TABS.RECORDS]: recordRows,
    },
    { ...options, accessToken }
  );
}

/**
 * Recovers orphaned Tarbiyah cycles saved under legacy regNo/name/default madrasaId
 * (before Sadar session madrasaId unification) into the canonical Sadar madrasaId.
 */
export async function migrateLegacyTarbiyahCyclesFromSheet(
  spreadsheetId: string,
  params: {
    canonicalMadrasaId: string;
    regNo?: string;
    madrasaName?: string;
    bridgeUrl?: string | null;
  }
): Promise<TarbiyahCycle[]> {
  const canonicalId = String(params.canonicalMadrasaId || "").trim();
  const bridgeUrl = params.bridgeUrl || loadSheetsConfig()?.bridgeUrl || "";
  if (!spreadsheetId || !bridgeUrl || !canonicalId || canonicalId === "demo-4092" || canonicalId === "demo_madrasa") {
    return [];
  }

  const candidates = new Set<string>();
  const regClean = String(params.regNo || "").trim();
  if (regClean) {
    candidates.add(regClean);
    candidates.add(regClean.replace(/\s+/g, "_").toLowerCase());
  }
  const nameNorm = String(params.madrasaName || "")
    .trim()
    .replace(/\s+/g, "_")
    .toLowerCase();
  if (nameNorm && nameNorm !== "സമസ്ത_മദ്റസ") candidates.add(nameNorm);
  candidates.delete(canonicalId);
  candidates.delete("");

  if (candidates.size === 0) return [];

  const normName = (v?: string) => String(v || "").trim().toLowerCase();
  const targetNameNorm = normName(params.madrasaName);
  const adopted: TarbiyahCycle[] = [];

  for (const legacyId of Array.from(candidates)) {
    try {
      const legacySnap = await pullFullWorkspaceFromSheet(spreadsheetId, {
        bridgeUrl,
        madrasaId: legacyId,
      });
      if (!legacySnap || !Array.isArray(legacySnap.cycles) || legacySnap.cycles.length === 0) {
        continue;
      }
      // Safety guard: never touch if legacyId actually belongs to another real tenant with students/usthads
      if ((legacySnap.students?.length || 0) > 0 || (legacySnap.usthads?.length || 0) > 0) {
        continue;
      }
      const matchingCycles = legacySnap.cycles.filter((c) => {
        if (!c?.id) return false;
        const cName = normName(c.madrasaName);
        return !cName || !targetNameNorm || cName === targetNameNorm;
      });
      if (matchingCycles.length === 0) continue;

      matchingCycles.forEach((c) => {
        adopted.push({
          ...c,
          madrasaId: canonicalId,
          updatedAt: new Date().toISOString(),
        });
      });

      // Only clear legacy rows if ALL cycles under that orphaned ID belonged to us
      if (matchingCycles.length === legacySnap.cycles.length) {
        await pushTarbiyahAllToSheet(spreadsheetId, [], [], null, {
          bridgeUrl,
          madrasaId: legacyId,
        }).catch(() => {});
      }
    } catch {
      // Best-effort migration
    }
  }

  return adopted;
}

export async function pushFullWorkspaceToSheet(
  spreadsheetId: string,
  payload: {
    meta: Partial<SheetWorkspaceMeta>;
    students: Student[];
    usthads: CentralUsthad[];
    cycles: TarbiyahCycle[];
  },
  accessToken?: string | null,
  options?: SheetWriteOptions
): Promise<void> {
  const madrasaId = resolveEffectiveMadrasaId(options?.madrasaId);
  const { cycleRows, questionRows, recordRows } = buildTarbiyahRows(
    payload.cycles || [],
    payload.students || [],
    madrasaId
  );

  await pushTabsGeneric(
    spreadsheetId,
    madrasaId,
    {
      [SHEET_TABS.META]: buildMetaRows(payload.meta, madrasaId),
      [SHEET_TABS.STUDENTS]: buildStudentRows(payload.students || [], madrasaId),
      [SHEET_TABS.USTHADS]: buildUsthadRows(payload.usthads || [], madrasaId),
      [SHEET_TABS.CYCLES]: cycleRows,
      [SHEET_TABS.QUESTIONS]: questionRows,
      [SHEET_TABS.RECORDS]: recordRows,
    },
    { ...options, accessToken }
  );

  const cfg = loadSheetsConfig();
  if (cfg && cfg.spreadsheetId === spreadsheetId) {
    saveSheetsConfig({
      ...cfg,
      lastSyncedAt: new Date().toISOString(),
    });
  }
}

export async function pushSelectiveWorkspaceToSheet(
  spreadsheetId: string,
  scopes: Array<"meta" | "students" | "usthads" | "tarbiyah">,
  payload: {
    meta?: Partial<SheetWorkspaceMeta>;
    students?: Student[];
    usthads?: CentralUsthad[];
    cycles?: TarbiyahCycle[];
  },
  accessToken?: string | null,
  options?: SheetWriteOptions
): Promise<void> {
  const scopeSet = new Set(scopes);
  if (scopeSet.size === 0) return;

  const madrasaId = resolveEffectiveMadrasaId(options?.madrasaId);
  const tabsPayload: Record<string, (string | number | boolean)[][]> = {};

  if (scopeSet.has("meta") && payload.meta) {
    tabsPayload[SHEET_TABS.META] = buildMetaRows(payload.meta, madrasaId);
  }
  if (scopeSet.has("students") && payload.students) {
    tabsPayload[SHEET_TABS.STUDENTS] = buildStudentRows(payload.students, madrasaId);
  }
  if (scopeSet.has("usthads") && payload.usthads) {
    tabsPayload[SHEET_TABS.USTHADS] = buildUsthadRows(payload.usthads, madrasaId);
  }
  if (scopeSet.has("tarbiyah") && payload.cycles) {
    const { cycleRows, questionRows, recordRows } = buildTarbiyahRows(
      payload.cycles,
      payload.students || [],
      madrasaId
    );
    tabsPayload[SHEET_TABS.CYCLES] = cycleRows;
    tabsPayload[SHEET_TABS.QUESTIONS] = questionRows;
    tabsPayload[SHEET_TABS.RECORDS] = recordRows;
  }

  if (Object.keys(tabsPayload).length === 0) return;

  await pushTabsGeneric(spreadsheetId, madrasaId, tabsPayload, { ...options, accessToken });

  const cfg = loadSheetsConfig();
  if (cfg && cfg.spreadsheetId === spreadsheetId) {
    saveSheetsConfig({
      ...cfg,
      lastSyncedAt: new Date().toISOString(),
    });
  }
}

export async function upsertSingleTarbiyahRecordToSheet(
  spreadsheetId: string,
  params: {
    cycleId: string;
    className: string;
    studentId: string;
    studentName?: string;
    admissionNo?: string;
    record: StudentTarbiyahRecord;
  },
  options?: SheetWriteOptions
): Promise<{ ok: boolean; via: "oauth" | "bridge" | "local_only" }> {
  const cfg = loadSheetsConfig();
  const bridgeUrl = options?.bridgeUrl ?? cfg?.bridgeUrl ?? "";
  const token = options?.accessToken ?? getSheetsAccessToken();
  const madrasaId = resolveEffectiveMadrasaId(options?.madrasaId);
  const now = new Date().toISOString();
  const rowKey = `${params.cycleId}__${params.studentId}`;
  const rec = params.record;

  const rowValues = [
    madrasaId,
    rowKey,
    params.cycleId,
    params.className,
    params.studentId,
    params.studentName || rec.studentName || "",
    params.admissionNo || "",
    Number(rec.totalParentPoints) || 0,
    Number(rec.maxParentPoints) || 0,
    Number(rec.totalTeacherPoints) || 0,
    Number(rec.maxTeacherPoints) || 0,
    Number(rec.bonusPointsTotal) || 0,
    Number(rec.totalScore) || 0,
    Number(rec.maxTotalScore) || 0,
    Number(rec.percentage) || 0,
    rec.parentVerified ? "true" : "false",
    rec.parentEvaluatedAt || "",
    rec.teacherEvaluatedAt || "",
    rec.parentEvaluatorName || "",
    rec.teacherEvaluatorName || "",
    rec.remarks || "",
    JSON.stringify(rec),
    now,
  ];

  if (bridgeUrl) {
    await bridgePost(bridgeUrl, {
      action: "upsertRecord",
      sheetId: spreadsheetId,
      madrasaId,
      rowKey,
      rowValues,
    });
    return { ok: true, via: "bridge" };
  }

  if (token) {
    const colAB = await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`${SHEET_TABS.RECORDS}!A1:B5000`)}`,
      token
    );
    const values: any[][] = colAB?.values || [];
    let matchRowIdx = -1;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i]?.[0] || "") === madrasaId && String(values[i]?.[1] || "") === rowKey) {
        matchRowIdx = i + 1;
        break;
      }
    }

    if (matchRowIdx > 0) {
      await sheetsFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          spreadsheetId
        )}/values/${encodeURIComponent(`${SHEET_TABS.RECORDS}!A${matchRowIdx}`)}?valueInputOption=RAW`,
        token,
        {
          method: "PUT",
          body: JSON.stringify({
            range: `${SHEET_TABS.RECORDS}!A${matchRowIdx}`,
            majorDimension: "ROWS",
            values: [rowValues],
          }),
        }
      );
    } else {
      await sheetsFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          spreadsheetId
        )}/values/${encodeURIComponent(`${SHEET_TABS.RECORDS}!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
        token,
        {
          method: "POST",
          body: JSON.stringify({
            majorDimension: "ROWS",
            values: [rowValues],
          }),
        }
      );
    }
    return { ok: true, via: "oauth" };
  }

  return { ok: false, via: "local_only" };
}

export async function appendPatchEntryToSheet(
  spreadsheetId: string,
  entry: SheetPatchEntry,
  options?: SheetWriteOptions
): Promise<{ ok: boolean; via: "oauth" | "bridge" | "local_only" }> {
  const cfg = loadSheetsConfig();
  const bridgeUrl = options?.bridgeUrl ?? cfg?.bridgeUrl ?? "";
  const token = options?.accessToken ?? getSheetsAccessToken();
  const madrasaId = resolveEffectiveMadrasaId(options?.madrasaId);

  const rowValues = [
    madrasaId,
    entry.id,
    entry.type,
    entry.targetId,
    JSON.stringify(entry.payload || {}),
    entry.status,
    entry.createdAt,
    entry.resolvedAt || "",
  ];

  if (bridgeUrl) {
    await bridgePost(bridgeUrl, {
      action: "appendPatch",
      sheetId: spreadsheetId,
      madrasaId,
      rowValues,
    });
    return { ok: true, via: "bridge" };
  }

  if (token) {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`${SHEET_TABS.PATCHES}!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      token,
      {
        method: "POST",
        body: JSON.stringify({
          majorDimension: "ROWS",
          values: [rowValues],
        }),
      }
    );
    return { ok: true, via: "oauth" };
  }

  return { ok: false, via: "local_only" };
}

export async function ackPatchesViaBridge(
  spreadsheetId: string,
  patchIds: string[],
  madrasaId: string,
  options?: SheetWriteOptions
): Promise<void> {
  if (!patchIds || patchIds.length === 0) return;
  const cfg = loadSheetsConfig();
  const bridgeUrl = options?.bridgeUrl ?? cfg?.bridgeUrl ?? "";
  if (!bridgeUrl) return;
  await bridgePost(bridgeUrl, {
    action: "ackPatches",
    sheetId: spreadsheetId,
    madrasaId: resolveEffectiveMadrasaId(madrasaId),
    patchIds,
  });
}

function mergePatchStudentList(
  existing: Student[],
  incoming: Student[],
  deletedIdsSet: Set<string>
): Student[] {
  const map = new Map<string, Student>();
  existing.forEach((s) => {
    if (s?.id && !deletedIdsSet.has(s.id)) map.set(s.id, s);
  });
  incoming.forEach((inc) => {
    if (!inc?.id || deletedIdsSet.has(inc.id)) return;
    const prev = map.get(inc.id);
    if (!prev) {
      map.set(inc.id, inc);
      return;
    }
    const incNewer = (inc.updatedAt || "") >= (prev.updatedAt || "");
    const primary = incNewer ? inc : prev;
    const secondary = incNewer ? prev : inc;
    const merged: any = { ...secondary };
    Object.entries(primary).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") {
        merged[k] = v;
      }
    });
    map.set(inc.id, merged as Student);
  });
  return Array.from(map.values());
}

export function applySheetPatchesToWorkspace(params: {
  students: Student[];
  usthads: CentralUsthad[];
  cycles: TarbiyahCycle[];
  patches?: SheetPatchEntry[];
  deletedStudentIds?: TombstoneEntry[];
}): {
  students: Student[];
  usthads: CentralUsthad[];
  cycles: TarbiyahCycle[];
  appliedPatchIds: string[];
  changedStudents: boolean;
  changedUsthads: boolean;
  changedCycles: boolean;
} {
  let nextStudents = [...(params.students || [])];
  let nextUsthads = [...(params.usthads || [])];
  let nextCycles = [...(params.cycles || [])];
  const deletedIdsSet = new Set(
    (params.deletedStudentIds || []).map((t) => String(t?.studentId || "").trim()).filter(Boolean)
  );

  const pending = (params.patches || [])
    .filter((p) => p && p.id && p.status === "pending")
    .slice()
    .sort((a, b) => (Date.parse(a.createdAt || "") || 0) - (Date.parse(b.createdAt || "") || 0));

  const appliedPatchIds: string[] = [];
  let changedStudents = false;
  let changedUsthads = false;
  let changedCycles = false;

  pending.forEach((p) => {
    const patchTs = p.createdAt || new Date().toISOString();

    if (p.type === "pin_reset_request" && p.targetId) {
      const idx = nextStudents.findIndex((s) => s.id === p.targetId);
      if (idx !== -1) {
        const cur = nextStudents[idx];
        const reqTs = p.payload?.requestedAt || patchTs;
        const curReviewTs =
          cur.pinResetRequest?.reviewedAt || (cur.pinResetRequest as any)?.resolvedAt || "";
        const alreadyReviewedLater =
          cur.pinResetRequest &&
          (cur.pinResetRequest.status === "approved" || cur.pinResetRequest.status === "rejected") &&
          curReviewTs > reqTs;

        if (!alreadyReviewedLater) {
          nextStudents[idx] = {
            ...cur,
            pinResetRequest: {
              newPin: String(p.payload?.newPin || ""),
              requestedAt: reqTs,
              status: "pending",
            },
          };
          changedStudents = true;
          appliedPatchIds.push(p.id);
        } else {
          appliedPatchIds.push(p.id);
        }
      } else {
        appliedPatchIds.push(p.id);
      }
      return;
    }

    if (p.type === "usthad_patch") {
      const kind = p.payload?.kind;

      if (kind === "parent_pin_reset" && p.payload?.studentId) {
        const sid = String(p.payload.studentId);
        const approve = Boolean(p.payload.approve);
        const newPin = String(p.payload.newPin || "").trim();
        const usthadName = String(p.payload.usthadName || "ഉസ്താദ്");
        const idx = nextStudents.findIndex((s) => s.id === sid);
        if (idx !== -1) {
          const cur = nextStudents[idx];
          const curReviewTs =
            cur.pinResetRequest?.reviewedAt || (cur.pinResetRequest as any)?.resolvedAt || "";
          if (!curReviewTs || patchTs >= curReviewTs) {
            nextStudents[idx] = {
              ...cur,
              ...(approve && newPin ? { customPin: newPin, accessPin: newPin } : {}),
              pinResetRequest: {
                newPin: newPin || cur.pinResetRequest?.newPin || "",
                requestedAt: cur.pinResetRequest?.requestedAt || patchTs,
                status: approve ? "approved" : "rejected",
                reviewedAt: patchTs,
                reviewedBy: usthadName,
              },
              updatedAt: patchTs,
            };
            changedStudents = true;
          }
        }
        appliedPatchIds.push(p.id);
        return;
      }

      if (kind === "students_upsert" && Array.isArray(p.payload?.students)) {
        nextStudents = mergePatchStudentList(nextStudents, p.payload.students, deletedIdsSet);
        changedStudents = true;
        appliedPatchIds.push(p.id);
        return;
      }

      if (kind === "parent_window_override" && p.payload?.cycleId) {
        const cid = String(p.payload.cycleId);
        const scope = p.payload.scope;
        const classKey = String(p.payload.classKey || "");
        const stuId = p.payload.studentId ? String(p.payload.studentId) : "";
        const isOpen = Boolean(p.payload.isOpen);
        const extendedUntil = p.payload.extendedUntil || undefined;
        const targetPeriodKey = p.payload.targetPeriodKey || undefined;
        const usthadName = String(p.payload.usthadName || "ഉസ്താദ്");
        const usthadId = String(p.targetId || p.payload.usthadId || "");

        const cIdx = nextCycles.findIndex((c) => c.id === cid);
        if (cIdx !== -1) {
          const curC = nextCycles[cIdx];
          if (scope === "class" && classKey) {
            const existingOv = curC.classParentOverrides?.[classKey];
            const exTs = existingOv?.unlockedAt || "";
            if (!exTs || patchTs >= exTs) {
              nextCycles[cIdx] = {
                ...curC,
                classParentOverrides: {
                  ...(curC.classParentOverrides || {}),
                  [classKey]: {
                    isOpen,
                    extendedUntil,
                    unlockedAt: patchTs,
                    unlockedById: usthadId || undefined,
                    unlockedByName: usthadName,
                  },
                },
                updatedAt: patchTs > (curC.updatedAt || "") ? patchTs : curC.updatedAt,
              };
              changedCycles = true;
            }
          } else if (scope === "student" && stuId) {
            const nextMap = { ...(curC.unlockedParentStudentIds || {}) };
            const curOv = nextMap[stuId];
            if (!curOv?.unlockedAt || patchTs >= curOv.unlockedAt) {
              if (isOpen) {
                nextMap[stuId] = {
                  unlockedAt: patchTs,
                  unlockedUntil: extendedUntil,
                  targetPeriodKey,
                  unlockedById: usthadId || undefined,
                  unlockedByName: usthadName,
                };
              } else {
                delete nextMap[stuId];
              }
              nextCycles[cIdx] = {
                ...curC,
                unlockedParentStudentIds: nextMap,
                updatedAt: patchTs > (curC.updatedAt || "") ? patchTs : curC.updatedAt,
              };
              changedCycles = true;
            }
          }
        }
        appliedPatchIds.push(p.id);
        return;
      }

      if (kind === "pin_lock_alert") {
        const uid = String(p.payload?.usthadId || p.targetId || "");
        const lockedAt = String(p.payload?.lockedAt || patchTs);
        const uIdx = nextUsthads.findIndex((u) => u.id === uid);
        if (uIdx !== -1) {
          const curU = nextUsthads[uIdx];
          const lastResetAt = curU.lastPinResetAt || "";
          if (lockedAt > lastResetAt) {
            nextUsthads[uIdx] = {
              ...curU,
              isPinLocked: true,
              pinLockedAt: lockedAt,
              failedPinAttempts: Number(p.payload?.failedAttempts) || 5,
              updatedAt: lockedAt,
            };
            changedUsthads = true;
          }
        }
        appliedPatchIds.push(p.id);
      }
    }
  });

  return {
    students: nextStudents,
    usthads: nextUsthads,
    cycles: nextCycles,
    appliedPatchIds,
    changedStudents,
    changedUsthads,
    changedCycles,
  };
}

export function generateAppsScriptBridgeCode(spreadsheetId?: string): string {
  const idLiteral = spreadsheetId
    ? `"${spreadsheetId}"`
    : `"${SAAS_MASTER_CONFIG.spreadsheetId}"`;
  return `// SeaManager Multi-Tenant SaaS Backend (Google Apps Script Code.gs)
const SHEET_ID = ${idLiteral};

const TAB_HEADERS = {
  "Madrasas": ["madrasaId", "madrasaName", "sadarUsername", "sadarPassword", "place", "regNo", "whatsapp", "academicYear", "isActive", "updatedAt"],
  "Meta_Profile": ["madrasaId", "key", "value", "updatedAt"],
  "Students": ["madrasaId", "id", "name", "gender", "classLevel", "division", "admissionNo", "dob", "parentName", "parentPhone", "customPin", "houseTeam", "isActive", "updatedAt", "extraJson"],
  "Usthads": ["madrasaId", "id", "name", "phone", "pin", "role", "isActive", "assignmentsJson", "permissionsJson", "updatedAt"],
  "Tarbiyah_Cycles": ["madrasaId", "id", "title", "description", "academicYear", "status", "cadence", "startDate", "endDate", "applicableClassesJson", "metaJson", "updatedAt"],
  "Tarbiyah_Questions": ["madrasaId", "rowKey", "cycleId", "id", "orderIndex", "title", "targetRole", "cadence", "inputType", "maxPoints", "rawJson"],
  "Tarbiyah_Records": ["madrasaId", "rowKey", "cycleId", "className", "studentId", "studentName", "admissionNo", "totalParentPoints", "maxParentPoints", "totalTeacherPoints", "maxTeacherPoints", "bonusPointsTotal", "totalScore", "maxTotalScore", "percentage", "parentVerified", "parentEvaluatedAt", "teacherEvaluatedAt", "parentEvaluatorName", "teacherEvaluatorName", "remarks", "recordJson", "updatedAt"],
  "Patches_And_Requests": ["madrasaId", "id", "type", "targetId", "payloadJson", "status", "createdAt", "resolvedAt"]
};

const DATA_TABS = [
  "Meta_Profile",
  "Students",
  "Usthads",
  "Tarbiyah_Cycles",
  "Tarbiyah_Questions",
  "Tarbiyah_Records",
  "Patches_And_Requests"
];

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function ensureSheetTab(ss, tabName) {
  var sh = ss.getSheetByName(tabName);
  var headers = TAB_HEADERS[tabName] || [];
  if (!sh) {
    sh = ss.insertSheet(tabName);
    sh.setFrozenRows(1);
    if (headers.length > 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
  } else if (sh.getLastRow() === 0 && headers.length > 0) {
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  return sh;
}

function ensureAllTabs(ss) {
  Object.keys(TAB_HEADERS).forEach(function(tabName) {
    ensureSheetTab(ss, tabName);
  });
}

function findMadrasaRow(ss, username, madrasaId) {
  var sh = ensureSheetTab(ss, "Madrasas");
  var data = sh.getDataRange().getValues();
  if (data.length < 2) return null;
  var headers = data[0].map(function(h) { return String(h || "").trim(); });
  var idxId = headers.indexOf("madrasaId");
  var idxName = headers.indexOf("madrasaName");
  var idxUser = headers.indexOf("sadarUsername");
  var idxPass = headers.indexOf("sadarPassword");
  var idxPlace = headers.indexOf("place");
  var idxReg = headers.indexOf("regNo");
  var idxWa = headers.indexOf("whatsapp");
  var idxYr = headers.indexOf("academicYear");
  var idxActive = headers.indexOf("isActive");

  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    var rId = idxId >= 0 ? String(row[idxId] || "").trim() : "";
    var rUser = idxUser >= 0 ? String(row[idxUser] || "").trim() : "";
    if (!rId && !rUser) continue;
    var matchByUser = username && rUser.toLowerCase() === String(username).trim().toLowerCase();
    var matchById = madrasaId && rId === String(madrasaId).trim();
    if (matchByUser || matchById) {
      return {
        madrasaId: rId,
        madrasaName: idxName >= 0 ? String(row[idxName] || "").trim() : "",
        username: rUser,
        password: idxPass >= 0 ? String(row[idxPass] || "").trim() : "",
        place: idxPlace >= 0 ? String(row[idxPlace] || "").trim() : "",
        regNo: idxReg >= 0 ? String(row[idxReg] || "").trim() : "",
        whatsapp: idxWa >= 0 ? String(row[idxWa] || "").trim() : "",
        academicYear: idxYr >= 0 ? String(row[idxYr] || "").trim() : "",
        isActive: idxActive >= 0 ? String(row[idxActive] || "").trim().toLowerCase() !== "false" : true
      };
    }
  }
  return null;
}

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var targetSheetId = params.sheetId ? String(params.sheetId).trim() : SHEET_ID;
    var madrasaId = params.madrasaId ? String(params.madrasaId).trim() : "";
    var ss = SpreadsheetApp.openById(targetSheetId);
    ensureAllTabs(ss);

    var tz = ss.getSpreadsheetTimeZone() || "Asia/Kolkata";
    var tabs = {};
    DATA_TABS.forEach(function(name) {
      var sh = ss.getSheetByName(name);
      var values = sh ? sh.getDataRange().getValues() : [];
      if (!values || values.length === 0) {
        tabs[name] = [TAB_HEADERS[name] || []];
        return;
      }
      var cleanValues = values.map(function(row) {
        return row.map(function(cell) {
          if (cell instanceof Date) {
            return Utilities.formatDate(cell, tz, "yyyy-MM-dd");
          }
          return cell;
        });
      });
      if (!madrasaId) {
        tabs[name] = cleanValues;
        return;
      }
      var headerRow = cleanValues[0];
      var filtered = [headerRow];
      for (var i = 1; i < cleanValues.length; i++) {
        if (String(cleanValues[i][0] || "").trim() === madrasaId) {
          filtered.push(cleanValues[i]);
        }
      }
      tabs[name] = filtered;
    });

    var mInfo = madrasaId ? findMadrasaRow(ss, null, madrasaId) : null;
    var safeMadrasaProfile = mInfo ? {
      madrasaId: mInfo.madrasaId,
      madrasaName: mInfo.madrasaName,
      place: mInfo.place,
      regNo: mInfo.regNo,
      whatsapp: mInfo.whatsapp,
      academicYear: mInfo.academicYear
    } : null;

    return jsonResponse({
      success: true,
      title: safeMadrasaProfile && safeMadrasaProfile.madrasaName ? safeMadrasaProfile.madrasaName : ss.getName(),
      madrasaProfile: safeMadrasaProfile,
      tabs: tabs
    });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : "{}");
    var targetSheetId = body.sheetId ? String(body.sheetId).trim() : SHEET_ID;
    var ss = SpreadsheetApp.openById(targetSheetId);
    ensureAllTabs(ss);

    if (body.action === "sadarLogin") {
      var uname = String(body.username || "").trim();
      var pwd = String(body.password || "").trim();
      if (!uname || !pwd) {
        return jsonResponse({ success: false, error: "യൂസർ നെയിമും പാസ്‌വേഡും നൽകുക." });
      }
      var found = findMadrasaRow(ss, uname, null);
      if (!found || found.password !== pwd) {
        return jsonResponse({ success: false, error: "യൂസർ നെയിമോ പാസ്‌വേഡോ തെറ്റാണ്." });
      }
      if (!found.isActive) {
        return jsonResponse({ success: false, error: "ഈ മദ്റസ അക്കൗണ്ട് താൽക്കാലികമായി നിർത്തിവച്ചിരിക്കുകയാണ്." });
      }
      return jsonResponse({
        success: true,
        madrasa: {
          madrasaId: found.madrasaId,
          madrasaName: found.madrasaName,
          username: found.username,
          place: found.place,
          regNo: found.regNo,
          whatsapp: found.whatsapp,
          academicYear: found.academicYear
        }
      });
    }

    if (body.action === "pushMadrasaTabs") {
      var madrasaId = String(body.madrasaId || "").trim();
      if (!madrasaId) {
        return jsonResponse({ success: false, error: "madrasaId missing" });
      }
      var tabsMap = body.tabs || {};
      Object.keys(tabsMap).forEach(function(tabName) {
        if (DATA_TABS.indexOf(tabName) === -1) return;
        var sh = ensureSheetTab(ss, tabName);
        var tabPayload = tabsMap[tabName] || {};
        var headers = (tabPayload.headers && tabPayload.headers.length > 0) ? tabPayload.headers : (TAB_HEADERS[tabName] || []);
        var incomingRows = Array.isArray(tabPayload.rows) ? tabPayload.rows : [];

        var existing = sh.getDataRange().getValues();
        var keptRows = [];
        for (var i = 1; i < existing.length; i++) {
          var row = existing[i];
          if (String(row[0] || "").trim() !== madrasaId && row.some(function(c) { return String(c || "").trim() !== ""; })) {
            keptRows.push(row);
          }
        }

        var finalRows = [headers].concat(keptRows).concat(incomingRows);
        var colCount = headers.length;
        if (colCount === 0 && finalRows.length > 0) colCount = finalRows[0].length;
        var normalizedRows = finalRows.map(function(r) {
          var copy = r.slice(0, colCount);
          while (copy.length < colCount) copy.push("");
          return copy;
        });

        sh.clearContents();
        if (normalizedRows.length > 0 && colCount > 0) {
          sh.getRange(1, 1, normalizedRows.length, colCount).setValues(normalizedRows);
        }
      });
      return jsonResponse({ success: true, madrasaId: madrasaId });
    }

    if (body.action === "upsertRecord") {
      var shRec = ensureSheetTab(ss, "Tarbiyah_Records");
      var dataRec = shRec.getDataRange().getValues();
      var mId = String(body.madrasaId || (body.rowValues && body.rowValues[0]) || "").trim();
      var rowKey = String(body.rowKey || (body.rowValues && body.rowValues[1]) || "").trim();
      var foundRow = -1;
      for (var i = 1; i < dataRec.length; i++) {
        if (String(dataRec[i][0] || "").trim() === mId && String(dataRec[i][1] || "").trim() === rowKey) {
          foundRow = i + 1;
          break;
        }
      }
      if (foundRow > 0) {
        shRec.getRange(foundRow, 1, 1, body.rowValues.length).setValues([body.rowValues]);
      } else {
        shRec.appendRow(body.rowValues);
      }
      return jsonResponse({ success: true });
    }

    if (body.action === "appendPatch") {
      var shPatch = ensureSheetTab(ss, "Patches_And_Requests");
      shPatch.appendRow(body.rowValues);
      return jsonResponse({ success: true });
    }

    if (body.action === "ackPatches") {
      var shAck = ensureSheetTab(ss, "Patches_And_Requests");
      var dataAck = shAck.getDataRange().getValues();
      var targetMadrasa = String(body.madrasaId || "").trim();
      var idSet = {};
      (body.patchIds || []).forEach(function(id) { idSet[String(id)] = true; });
      var nowIso = new Date().toISOString();
      for (var r = 1; r < dataAck.length; r++) {
        if (String(dataAck[r][0] || "").trim() === targetMadrasa && idSet[String(dataAck[r][1] || "").trim()]) {
          shAck.getRange(r + 1, 6).setValue("resolved");
          shAck.getRange(r + 1, 8).setValue(nowIso);
        }
      }
      return jsonResponse({ success: true });
    }

    return jsonResponse({ success: false, error: "Unknown action" });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}`;
}

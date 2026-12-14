import type {
  Student,
  CentralUsthad,
  TarbiyahCycle,
  TarbiyahQuestion,
  StudentTarbiyahRecord,
  TombstoneEntry,
  StudentPinSourceType,
  SiblingSecurityMode,
} from "../types";
import type { ClassDivisionEntry } from "../utils/centralHubSync";
import { getSheetsAccessToken } from "./googleAuth";
import { SAAS_MASTER_CONFIG, isSaasMasterConfigured } from "./saasMasterConfig";

export const SHEETS_CONFIG_STORAGE_KEY = "seamanager_sheets_config_v1";

export const SHEET_TABS = {
  META: "Meta_Profile",
  STUDENTS: "Students",
  USTHADS: "Usthads",
  CYCLES: "Tarbiyah_Cycles",
  QUESTIONS: "Tarbiyah_Questions",
  RECORDS: "Tarbiyah_Records",
  PATCHES: "Patches_And_Requests",
} as const;

export const SHEET_HEADERS: Record<string, string[]> = {
  [SHEET_TABS.META]: ["key", "value", "updatedAt"],
  [SHEET_TABS.STUDENTS]: [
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
  autoCalculateMeeladCategory: boolean;
  classDivisionsMap: Record<string, ClassDivisionEntry[]>;
  deletedStudentIds: TombstoneEntry[];
  deletedCycleIds: string[];
  activeCycleId: string | null;
  appsScriptBridgeUrl?: string;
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
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlSheet = extractSpreadsheetId(params.get("sheet") || "");
      const urlBridge = (params.get("bridge") || "").trim();
      if (urlSheet) {
        const existingRaw = localStorage.getItem(SHEETS_CONFIG_STORAGE_KEY);
        const existing = existingRaw ? JSON.parse(existingRaw) : {};
        const merged: GoogleSheetsConnectionConfig = {
          ...existing,
          spreadsheetId: urlSheet,
          ...(urlBridge ? { bridgeUrl: urlBridge } : {}),
        };
        localStorage.setItem(SHEETS_CONFIG_STORAGE_KEY, JSON.stringify(merged));
        return merged;
      }
    }
    const raw = localStorage.getItem(SHEETS_CONFIG_STORAGE_KEY);
    if (!raw) {
      if (isSaasMasterConfigured()) {
        return {
          spreadsheetId: SAAS_MASTER_CONFIG.spreadsheetId,
          bridgeUrl: SAAS_MASTER_CONFIG.bridgeUrl,
          spreadsheetTitle: "SaaS Master Madrasa Database",
        };
      }
      return null;
    }
    const parsed = JSON.parse(raw);
    if (!parsed?.spreadsheetId) {
      if (isSaasMasterConfigured()) {
        return {
          spreadsheetId: SAAS_MASTER_CONFIG.spreadsheetId,
          bridgeUrl: SAAS_MASTER_CONFIG.bridgeUrl,
          spreadsheetTitle: "SaaS Master Madrasa Database",
        };
      }
      return null;
    }
    return parsed as GoogleSheetsConnectionConfig;
  } catch {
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

  // Populate headers for every tab in a single batchUpdate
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
  const missingTabs = Object.values(SHEET_TABS).filter(
    (t) => !existingTitles.has(t)
  );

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

  // Check first row of each tab; write headers only where row 1 is empty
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
    title: String(meta?.properties?.title || "Connected Google Sheet"),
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
  options?: { accessToken?: string | null; bridgeUrl?: string | null }
): Promise<FullSheetWorkspaceSnapshot> {
  const token = options?.accessToken ?? getSheetsAccessToken();
  const cfg = loadSheetsConfig();
  const bridgeUrl = options?.bridgeUrl || cfg?.bridgeUrl || "";

  let tabValues: Record<string, any[][]> = {};
  let spreadsheetTitle = cfg?.spreadsheetTitle;

  if (token) {
    const tabList = Object.values(SHEET_TABS);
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
  } else if (bridgeUrl) {
    const res = await fetch(
      `${bridgeUrl}${bridgeUrl.includes("?") ? "&" : "?"}action=readAll&sheetId=${encodeURIComponent(
        spreadsheetId
      )}`
    );
    if (!res.ok) {
      throw new Error(`Apps Script Bridge error (${res.status})`);
    }
    const json = await res.json();
    if (!json?.success || !json?.tabs) {
      throw new Error(json?.error || "Bridge read failed");
    }
    tabValues = json.tabs;
    if (json.title) spreadsheetTitle = String(json.title);
  } else {
    // Public sheet GViz fallback (works if sheet is shared "Anyone with link can view")
    const tabList = Object.values(SHEET_TABS);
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
      throw new Error(
        "Google Sheet വായിക്കാൻ സാധിച്ചില്ല. സദർ Google Sign-In ചെയ്യുകയോ Apps Script Bridge URL ചേർക്കുകയോ ചെയ്യുക."
      );
    }
  }

  return parseTabValuesToSnapshot(tabValues, spreadsheetTitle);
}

function parseTabValuesToSnapshot(
  tabValues: Record<string, any[][]>,
  spreadsheetTitle?: string
): FullSheetWorkspaceSnapshot {
  // 1. Meta_Profile
  const metaRows = rowsToObjects(tabValues[SHEET_TABS.META] || []);
  const metaMap: Record<string, string> = {};
  metaRows.forEach((r) => {
    if (r.key) metaMap[r.key] = r.value ?? "";
  });

  const meta: Partial<SheetWorkspaceMeta> = {
    ...(metaMap.madrasaName !== undefined ? { madrasaName: metaMap.madrasaName } : {}),
    ...(metaMap.madrasaRegNo !== undefined ? { madrasaRegNo: metaMap.madrasaRegNo } : {}),
    ...(metaMap.madrasaPlace !== undefined ? { madrasaPlace: metaMap.madrasaPlace } : {}),
    ...(metaMap.madrasaWhatsapp !== undefined ? { madrasaWhatsapp: metaMap.madrasaWhatsapp } : {}),
    ...(metaMap.academicYear !== undefined ? { academicYear: metaMap.academicYear } : {}),
    ...(metaMap.studentPinSource
      ? { studentPinSource: metaMap.studentPinSource as StudentPinSourceType }
      : {}),
    ...(metaMap.siblingSecurityMode
      ? { siblingSecurityMode: metaMap.siblingSecurityMode as SiblingSecurityMode }
      : {}),
    ...(metaMap.autoCalculateMeeladCategory !== undefined
      ? { autoCalculateMeeladCategory: metaMap.autoCalculateMeeladCategory !== "false" }
      : {}),
    ...(metaMap.classDivisionsMap
      ? { classDivisionsMap: safeJsonParse(metaMap.classDivisionsMap, {}) }
      : {}),
    ...(metaMap.deletedStudentIds
      ? { deletedStudentIds: safeJsonParse(metaMap.deletedStudentIds, []) }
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
    ...(metaMap.updatedAt ? { updatedAt: metaMap.updatedAt } : {}),
  };

  // 2. Students
  const studentRows = rowsToObjects(tabValues[SHEET_TABS.STUDENTS] || []);
  const students: Student[] = studentRows
    .filter((r) => r.id && r.name)
    .map((r) => {
      const extra = safeJsonParse<Record<string, any>>(r.extraJson, {});
      return {
        ...extra,
        id: r.id,
        name: r.name,
        gender: (r.gender === "Girl" || r.gender === "Female" ? "Female" : "Male") as
          | "Male"
          | "Female",
        classLevel: r.classLevel || "Class 1",
        division: r.division || "",
        admissionNumber: r.admissionNo || extra.admissionNumber || "",
        dob: r.dob || "",
        fatherName: r.parentName || extra.fatherName || "",
        phone: r.parentPhone || extra.phone || "",
        customPin: r.customPin || "",
        houseTeam: r.houseTeam || "",
        shift: extra.shift || "Morning",
        isActive: r.isActive === "false" ? false : true,
      } as unknown as Student;
    });

  // 3. Usthads
  const usthadRows = rowsToObjects(tabValues[SHEET_TABS.USTHADS] || []);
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
        createdAt: r.updatedAt || new Date().toISOString(),
      } as CentralUsthad;
    });

  // 4. Tarbiyah Questions grouped by cycleId
  const questionRows = rowsToObjects(tabValues[SHEET_TABS.QUESTIONS] || []);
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
  const recordRows = rowsToObjects(tabValues[SHEET_TABS.RECORDS] || []);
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
  const cycleRows = rowsToObjects(tabValues[SHEET_TABS.CYCLES] || []);
  const cycles: TarbiyahCycle[] = cycleRows
    .filter((r) => r.id && r.title)
    .map((r) => {
      const metaObj = safeJsonParse<Record<string, any>>(r.metaJson, {});
      const qItems = (questionsByCycle[r.id] || [])
        .sort((a, b) => a.order - b.order)
        .map((item) => item.q);
      return {
        ...metaObj,
        id: r.id,
        madrasaId: metaObj.madrasaId || "default",
        madrasaName: metaObj.madrasaName || spreadsheetTitle || "മദ്റസ",
        title: r.title,
        academicYear: r.academicYear || "",
        status: (r.status || "active") as TarbiyahCycle["status"],
        frequency: (r.cadence || metaObj.frequency || "daily") as TarbiyahCycle["frequency"],
        startDate: r.startDate || "",
        endDate: r.endDate || "",
        teacherDeadline: metaObj.teacherDeadline || r.endDate || "",
        parentDeadline: metaObj.parentDeadline || r.endDate || "",
        isParentWindowOpen: metaObj.isParentWindowOpen !== false,
        isTeacherWindowOpen: metaObj.isTeacherWindowOpen !== false,
        isPublishedBySadar: Boolean(metaObj.isPublishedBySadar),
        applicableClasses: safeJsonParse(r.applicableClassesJson, []),
        questions: qItems.length > 0 ? qItems : metaObj.questions || [],
        records: recordsByCycle[r.id] || {},
        updatedAt: r.updatedAt || metaObj.updatedAt || new Date().toISOString(),
      } as unknown as TarbiyahCycle;
    });

  // 7. Patches & Pin Reset Requests
  const patchRows = rowsToObjects(tabValues[SHEET_TABS.PATCHES] || []);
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
    spreadsheetTitle,
  };
}

async function replaceSheetTabData(
  spreadsheetId: string,
  tabName: string,
  rows: (string | number | boolean)[][],
  accessToken: string
): Promise<void> {
  const header = SHEET_HEADERS[tabName];
  const allRows = [header, ...rows.map((r) => r.map((cell) => (cell === undefined || cell === null ? "" : cell)))];

  // Clear first so stale rows below the new dataset are removed cleanly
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

export async function pushMetaProfileToSheet(
  spreadsheetId: string,
  meta: Partial<SheetWorkspaceMeta>,
  accessToken?: string | null
): Promise<void> {
  const token = accessToken ?? getSheetsAccessToken();
  if (!token) throw new Error("Google Sheets OAuth ടോക്കൺ ലഭ്യമല്ല. ദയവായി Sign in with Google ചെയ്യുക.");

  const now = new Date().toISOString();
  const entries: [string, string][] = [
    ["madrasaName", String(meta.madrasaName || "")],
    ["madrasaRegNo", String(meta.madrasaRegNo || "")],
    ["madrasaPlace", String(meta.madrasaPlace || "")],
    ["madrasaWhatsapp", String(meta.madrasaWhatsapp || "")],
    ["academicYear", String(meta.academicYear || "")],
    ["studentPinSource", String(meta.studentPinSource || "dob")],
    ["siblingSecurityMode", String(meta.siblingSecurityMode || "strict_family_phone")],
    ["autoCalculateMeeladCategory", String(meta.autoCalculateMeeladCategory !== false)],
    ["classDivisionsMap", JSON.stringify(meta.classDivisionsMap || {})],
    ["deletedStudentIds", JSON.stringify(meta.deletedStudentIds || [])],
    ["deletedCycleIds", JSON.stringify(meta.deletedCycleIds || [])],
    ["activeCycleId", String(meta.activeCycleId || "")],
    ["appsScriptBridgeUrl", String(meta.appsScriptBridgeUrl || "")],
    ["updatedAt", now],
  ];

  await replaceSheetTabData(
    spreadsheetId,
    SHEET_TABS.META,
    entries.map(([k, v]) => [k, v, now]),
    token
  );
}

export async function pushStudentsToSheet(
  spreadsheetId: string,
  students: Student[],
  accessToken?: string | null
): Promise<void> {
  const token = accessToken ?? getSheetsAccessToken();
  if (!token) throw new Error("Google Sheets OAuth ടോക്കൺ ലഭ്യമല്ല.");

  const now = new Date().toISOString();
  const rows = students.map((s) => {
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
      ...rest
    } = s as any;
    return [
      id || "",
      name || "",
      gender === "Female" || gender === "Girl" ? "Female" : "Male",
      classLevel || "Class 1",
      division || "",
      admissionNumber || rest.admissionNo || "",
      dob || "",
      fatherName || rest.parentName || "",
      phone || rest.parentPhone || "",
      customPin || "",
      houseTeam || "",
      isActive === false ? "false" : "true",
      now,
      JSON.stringify(rest || {}),
    ];
  });

  await replaceSheetTabData(spreadsheetId, SHEET_TABS.STUDENTS, rows, token);
}

export async function pushUsthadsToSheet(
  spreadsheetId: string,
  usthads: CentralUsthad[],
  accessToken?: string | null
): Promise<void> {
  const token = accessToken ?? getSheetsAccessToken();
  if (!token) throw new Error("Google Sheets OAuth ടോക്കൺ ലഭ്യമല്ല.");

  const now = new Date().toISOString();
  const rows = usthads.map((u) => [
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
    }),
    JSON.stringify(u.permissions || {}),
    now,
  ]);

  await replaceSheetTabData(spreadsheetId, SHEET_TABS.USTHADS, rows, token);
}

export async function pushTarbiyahAllToSheet(
  spreadsheetId: string,
  cycles: TarbiyahCycle[],
  students: Student[],
  accessToken?: string | null
): Promise<void> {
  const token = accessToken ?? getSheetsAccessToken();
  if (!token) throw new Error("Google Sheets OAuth ടോക്കൺ ലഭ്യമല്ല.");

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
      id || "",
      title || "",
      restMeta.description || "",
      academicYear || "",
      status || "active",
      frequency || restMeta.cadence || "daily",
      startDate || "",
      endDate || "",
      JSON.stringify(applicableClasses || []),
      JSON.stringify(restMeta || {}),
      cycle.updatedAt || now,
    ]);

    (questions || []).forEach((q: TarbiyahQuestion, idx: number) => {
      questionRows.push([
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

  await Promise.all([
    replaceSheetTabData(spreadsheetId, SHEET_TABS.CYCLES, cycleRows, token),
    replaceSheetTabData(spreadsheetId, SHEET_TABS.QUESTIONS, questionRows, token),
    replaceSheetTabData(spreadsheetId, SHEET_TABS.RECORDS, recordRows, token),
  ]);
}

export async function pushFullWorkspaceToSheet(
  spreadsheetId: string,
  payload: {
    meta: Partial<SheetWorkspaceMeta>;
    students: Student[];
    usthads: CentralUsthad[];
    cycles: TarbiyahCycle[];
  },
  accessToken?: string | null
): Promise<void> {
  const token = accessToken ?? getSheetsAccessToken();
  if (!token) throw new Error("Google Sheets OAuth ടോക്കൺ ലഭ്യമല്ല.");

  await Promise.all([
    pushMetaProfileToSheet(spreadsheetId, payload.meta, token),
    pushStudentsToSheet(spreadsheetId, payload.students, token),
    pushUsthadsToSheet(spreadsheetId, payload.usthads, token),
    pushTarbiyahAllToSheet(spreadsheetId, payload.cycles, payload.students, token),
  ]);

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
  options?: { accessToken?: string | null; bridgeUrl?: string | null }
): Promise<{ ok: boolean; via: "oauth" | "bridge" | "local_only" }> {
  const token = options?.accessToken ?? getSheetsAccessToken();
  const cfg = loadSheetsConfig();
  const bridgeUrl = options?.bridgeUrl || cfg?.bridgeUrl || "";
  const now = new Date().toISOString();
  const rowKey = `${params.cycleId}__${params.studentId}`;
  const rec = params.record;

  const rowValues = [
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

  if (token) {
    const colA = await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`${SHEET_TABS.RECORDS}!A1:A5000`)}`,
      token
    );
    const values: any[][] = colA?.values || [];
    let matchRowIdx = -1;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i]?.[0] || "") === rowKey) {
        matchRowIdx = i + 1; // 1-indexed sheet row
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

  if (bridgeUrl) {
    const res = await fetch(bridgeUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "upsertRecord",
        sheetId: spreadsheetId,
        rowKey,
        rowValues,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.success === false) {
      throw new Error(json?.error || "Bridge write failed");
    }
    return { ok: true, via: "bridge" };
  }

  return { ok: false, via: "local_only" };
}

export async function appendPatchEntryToSheet(
  spreadsheetId: string,
  entry: SheetPatchEntry,
  options?: { accessToken?: string | null; bridgeUrl?: string | null }
): Promise<{ ok: boolean; via: "oauth" | "bridge" | "local_only" }> {
  const token = options?.accessToken ?? getSheetsAccessToken();
  const cfg = loadSheetsConfig();
  const bridgeUrl = options?.bridgeUrl || cfg?.bridgeUrl || "";

  const rowValues = [
    entry.id,
    entry.type,
    entry.targetId,
    JSON.stringify(entry.payload || {}),
    entry.status,
    entry.createdAt,
    entry.resolvedAt || "",
  ];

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

  if (bridgeUrl) {
    const res = await fetch(bridgeUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "appendPatch",
        sheetId: spreadsheetId,
        rowValues,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.success === false) {
      throw new Error(json?.error || "Bridge patch write failed");
    }
    return { ok: true, via: "bridge" };
  }

  return { ok: false, via: "local_only" };
}

export function generateAppsScriptBridgeCode(spreadsheetId?: string): string {
  const idLiteral = spreadsheetId ? `"${spreadsheetId}"` : `SpreadsheetApp.getActiveSpreadsheet().getId()`;
  return `// SeaManager Google Sheets Bridge (Paste into Extensions > Apps Script)
const SHEET_ID = ${idLiteral};
const TABS = ["Meta_Profile", "Students", "Usthads", "Tarbiyah_Cycles", "Tarbiyah_Questions", "Tarbiyah_Records", "Patches_And_Requests"];

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.openById(SHEET_ID);
    const tabs = {};
    TABS.forEach(function(name) {
      const sh = ss.getSheetByName(name);
      tabs[name] = sh ? sh.getDataRange().getValues() : [];
    });
    return jsonResponse({ success: true, title: ss.getName(), tabs: tabs });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const body = JSON.parse(e.postData.contents || "{}");
    const ss = SpreadsheetApp.openById(SHEET_ID);

    if (body.action === "upsertRecord") {
      const sh = ss.getSheetByName("Tarbiyah_Records");
      if (!sh) throw new Error("Tarbiyah_Records tab missing");
      const data = sh.getDataRange().getValues();
      const rowKey = String(body.rowKey || "");
      let foundRow = -1;
      for (var i = 1; i < data.length; i++) {
        if (String(data[i][0]) === rowKey) {
          foundRow = i + 1;
          break;
        }
      }
      if (foundRow > 0) {
        sh.getRange(foundRow, 1, 1, body.rowValues.length).setValues([body.rowValues]);
      } else {
        sh.appendRow(body.rowValues);
      }
      return jsonResponse({ success: true });
    }

    if (body.action === "appendPatch") {
      const sh = ss.getSheetByName("Patches_And_Requests");
      if (!sh) throw new Error("Patches_And_Requests tab missing");
      sh.appendRow(body.rowValues);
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

import {
  Student,
  StudentTarbiyahRecord,
  TarbiyahCycle,
  TarbiyahPeriodLogEntry,
  TarbiyahQuestion,
  normalizeTarbiyahMadrasaId,
  recalculateStudentTarbiyahRecord,
} from "../types";
import {
  loadSheetsConfig,
  pullFullWorkspaceFromSheet,
  pushTarbiyahAllToSheet,
} from "../services/googleSheetsDb";

export const TARBIYAH_V2_CLEAN_SLATE_KEY = "tarbiyah_v2_clean_slate_done";

export interface TarbiyahV2Store {
  schemaVersion: 2;
  activeCycleId: string | null;
  cycles: TarbiyahCycle[];
  deletedIds: string[];
  updatedAt: string;
}

export function getTarbiyahV2StorageKey(madrasaId?: string | null): string {
  const canonicalId = normalizeTarbiyahMadrasaId(madrasaId, null, "default");
  return `madrasa_tarbiyah_v2_${canonicalId}`;
}

export function dispatchTarbiyahSyncEvents(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent("tarbiyah-hub-updated"));
    window.dispatchEvent(new CustomEvent("central-hub-updated"));
  } catch {}
}

export function loadTarbiyahV2Store(madrasaId?: string | null): TarbiyahV2Store {
  const empty: TarbiyahV2Store = {
    schemaVersion: 2,
    activeCycleId: null,
    cycles: [],
    deletedIds: [],
    updatedAt: new Date(0).toISOString(),
  };
  if (typeof window === "undefined") return empty;
  try {
    const key = getTarbiyahV2StorageKey(madrasaId);
    const raw = localStorage.getItem(key);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || parsed.schemaVersion !== 2) {
      return empty;
    }
    const deletedSet = new Set<string>(
      Array.isArray(parsed.deletedIds)
        ? parsed.deletedIds.map((id: unknown) => String(id || "").trim()).filter(Boolean)
        : []
    );
    const seen = new Set<string>();
    const cycles: TarbiyahCycle[] = (Array.isArray(parsed.cycles) ? parsed.cycles : [])
      .filter((c: TarbiyahCycle) => {
        if (!c || !c.id || deletedSet.has(c.id) || seen.has(c.id)) return false;
        seen.add(c.id);
        return true;
      })
      .sort((a: TarbiyahCycle, b: TarbiyahCycle) => {
        const orderA = a.sortOrder ?? a.cycleNumber ?? 999;
        const orderB = b.sortOrder ?? b.cycleNumber ?? 999;
        if (orderA !== orderB) return orderA - orderB;
        return (a.createdAt || a.updatedAt || "").localeCompare(b.createdAt || b.updatedAt || "");
      });

    const activeCycleId =
      parsed.activeCycleId && cycles.some((c) => c.id === parsed.activeCycleId)
        ? parsed.activeCycleId
        : cycles[0]?.id || null;

    return {
      schemaVersion: 2,
      activeCycleId,
      cycles,
      deletedIds: Array.from(deletedSet),
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
    };
  } catch {
    return empty;
  }
}

export function saveTarbiyahV2StoreLocally(
  madrasaId: string | null | undefined,
  store: TarbiyahV2Store
): TarbiyahV2Store {
  const deletedSet = new Set<string>(
    (store.deletedIds || []).map((id) => String(id).trim()).filter(Boolean)
  );
  const cleanCycles = (store.cycles || [])
    .filter((c) => c && c.id && !deletedSet.has(c.id))
    .map((c, idx) => ({
      ...c,
      schemaVersion: 2,
      sortOrder: c.sortOrder ?? idx + 1,
      cycleNumber: c.cycleNumber ?? c.sortOrder ?? idx + 1,
    }));

  const activeCycleId =
    store.activeCycleId && cleanCycles.some((c) => c.id === store.activeCycleId)
      ? store.activeCycleId
      : cleanCycles[0]?.id || null;

  const normalized: TarbiyahV2Store = {
    schemaVersion: 2,
    activeCycleId,
    cycles: cleanCycles,
    deletedIds: Array.from(deletedSet),
    updatedAt: new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    try {
      const key = getTarbiyahV2StorageKey(madrasaId);
      localStorage.setItem(key, JSON.stringify(normalized));
      localStorage.setItem(TARBIYAH_V2_CLEAN_SLATE_KEY, "1");
    } catch {}
    dispatchTarbiyahSyncEvents();
  }
  return normalized;
}

export function collectStoredTarbiyahCycles(madrasaId?: string | null): TarbiyahCycle[] {
  return loadTarbiyahV2Store(madrasaId).cycles;
}

export function migrateLegacyTarbiyahLocalStores(
  canonicalId: string,
  regNo?: string | null,
  madrasaName?: string | null
): { store: TarbiyahV2Store; migratedCount: number } {
  const current = loadTarbiyahV2Store(canonicalId);
  if (typeof window === "undefined" || !canonicalId || canonicalId === "demo-4092" || canonicalId === "demo_madrasa") {
    return { store: current, migratedCount: 0 };
  }

  const candidateIds = new Set<string>();
  const regNorm = normalizeTarbiyahMadrasaId(regNo, null, "");
  const nameNorm = normalizeTarbiyahMadrasaId(null, madrasaName, "");
  if (regNorm) candidateIds.add(regNorm);
  if (nameNorm) candidateIds.add(nameNorm);
  candidateIds.add("default");
  candidateIds.delete(normalizeTarbiyahMadrasaId(canonicalId, null, "default"));
  candidateIds.delete("");

  const deletedSet = new Set(current.deletedIds || []);
  const byId = new Map<string, TarbiyahCycle>();
  current.cycles.forEach((c) => {
    if (c?.id && !deletedSet.has(c.id)) byId.set(c.id, c);
  });

  const targetNameLower = String(madrasaName || "").trim().toLowerCase();
  let migratedCount = 0;

  candidateIds.forEach((legId) => {
    const legKey = getTarbiyahV2StorageKey(legId);
    const legStore = loadTarbiyahV2Store(legId);
    if (!legStore.cycles || legStore.cycles.length === 0) return;

    const remaining: TarbiyahCycle[] = [];
    legStore.cycles.forEach((c) => {
      if (!c?.id) return;
      const cNameLower = String(c.madrasaName || "").trim().toLowerCase();
      const belongsHere =
        legId !== "default" || !cNameLower || !targetNameLower || cNameLower === targetNameLower;
      if (!belongsHere) {
        remaining.push(c);
        return;
      }
      if (deletedSet.has(c.id)) return;
      const adopted: TarbiyahCycle = {
        ...c,
        madrasaId: canonicalId,
      };
      const existing = byId.get(c.id);
      byId.set(c.id, existing ? mergeTarbiyahCyclesClient(existing, adopted) : adopted);
      migratedCount++;
    });

    try {
      if (remaining.length === 0) {
        localStorage.removeItem(legKey);
      } else {
        saveTarbiyahV2StoreLocally(legId, { ...legStore, cycles: remaining });
      }
    } catch {}
  });

  if (migratedCount === 0) {
    return { store: current, migratedCount: 0 };
  }

  const saved = saveTarbiyahV2StoreLocally(canonicalId, {
    ...current,
    cycles: Array.from(byId.values()),
    activeCycleId: current.activeCycleId || Array.from(byId.values())[0]?.id || null,
  });
  return { store: saved, migratedCount };
}

function mergePeriodLogsSideMap(
  exSide?: Record<string, Record<string, TarbiyahPeriodLogEntry>>,
  inSide?: Record<string, Record<string, TarbiyahPeriodLogEntry>>
): Record<string, Record<string, TarbiyahPeriodLogEntry>> | undefined {
  if (!exSide && !inSide) return undefined;
  const ex = exSide && typeof exSide === "object" ? exSide : {};
  const inc = inSide && typeof inSide === "object" ? inSide : {};
  const allPks = new Set([...Object.keys(ex), ...Object.keys(inc)]);
  if (allPks.size === 0) return undefined;
  const out: Record<string, Record<string, TarbiyahPeriodLogEntry>> = {};
  allPks.forEach((pk) => {
    const exPk = ex[pk] && typeof ex[pk] === "object" ? ex[pk] : {};
    const inPk = inc[pk] && typeof inc[pk] === "object" ? inc[pk] : {};
    const allQids = new Set([...Object.keys(exPk), ...Object.keys(inPk)]);
    const nextPk: Record<string, TarbiyahPeriodLogEntry> = {};
    allQids.forEach((qid) => {
      const exE = exPk[qid];
      const inE = inPk[qid];
      if (!inE) {
        if (exE) nextPk[qid] = exE;
        return;
      }
      if (!exE) {
        nextPk[qid] = inE;
        return;
      }
      const exTs = exE.updatedAt ? Date.parse(exE.updatedAt) || 0 : 0;
      const inTs = inE.updatedAt ? Date.parse(inE.updatedAt) || 0 : 0;
      nextPk[qid] = exTs > inTs ? exE : inE;
    });
    if (Object.keys(nextPk).length > 0) out[pk] = nextPk;
  });
  return Object.keys(out).length > 0 ? out : undefined;
}

export function mergeTarbiyahStudentRecords(
  exRec: StudentTarbiyahRecord | undefined | null,
  inRec: StudentTarbiyahRecord | undefined | null,
  questions?: TarbiyahQuestion[],
  cycle?: Partial<TarbiyahCycle> | null
): StudentTarbiyahRecord {
  if (!inRec) return exRec as StudentTarbiyahRecord;
  if (!exRec) return inRec;

  const exPTime = exRec.parentEvaluatedAt ? Date.parse(exRec.parentEvaluatedAt) || 0 : 0;
  const inPTime = inRec.parentEvaluatedAt ? Date.parse(inRec.parentEvaluatedAt) || 0 : 0;
  const takeExParent = Boolean(
    exRec.parentVerified && (!inRec.parentVerified || exPTime > inPTime)
  );

  const exTTime = exRec.teacherEvaluatedAt ? Date.parse(exRec.teacherEvaluatedAt) || 0 : 0;
  const inTTime = inRec.teacherEvaluatedAt ? Date.parse(inRec.teacherEvaluatedAt) || 0 : 0;
  const exHasTeacher = Boolean(
    exRec.teacherEvaluatedAt || Object.keys(exRec.teacherScores || {}).length > 0
  );
  const inHasTeacher = Boolean(
    inRec.teacherEvaluatedAt || Object.keys(inRec.teacherScores || {}).length > 0
  );
  const takeExTeacher = Boolean(exHasTeacher && (!inHasTeacher || exTTime > inTTime));

  const pSrc = takeExParent ? exRec : inRec;
  const pOther = takeExParent ? inRec : exRec;
  const tSrc = takeExTeacher ? exRec : inRec;
  const tOther = takeExTeacher ? inRec : exRec;

  const mergedParentLogs = mergePeriodLogsSideMap(exRec.periodLogs?.parent, inRec.periodLogs?.parent);
  const mergedTeacherLogs = mergePeriodLogsSideMap(exRec.periodLogs?.teacher, inRec.periodLogs?.teacher);
  const mergedPeriodLogs =
    mergedParentLogs || mergedTeacherLogs
      ? {
          ...(mergedParentLogs ? { parent: mergedParentLogs } : {}),
          ...(mergedTeacherLogs ? { teacher: mergedTeacherLogs } : {}),
        }
      : undefined;

  const mergedParentScores = {
    ...(pOther.parentScores || {}),
    ...(pSrc.parentScores || {}),
  };
  const mergedTeacherScores = {
    ...(tOther.teacherScores || {}),
    ...(tSrc.teacherScores || {}),
  };
  const mergedParentChecklist =
    pOther.parentChecklistSelections || pSrc.parentChecklistSelections
      ? {
          ...(pOther.parentChecklistSelections || {}),
          ...(pSrc.parentChecklistSelections || {}),
        }
      : undefined;
  const mergedTeacherChecklist =
    tOther.teacherChecklistSelections || tSrc.teacherChecklistSelections
      ? {
          ...(tOther.teacherChecklistSelections || {}),
          ...(tSrc.teacherChecklistSelections || {}),
        }
      : undefined;
  const mergedParentNamaz =
    pOther.parentNamazDetails || pSrc.parentNamazDetails
      ? {
          ...(pOther.parentNamazDetails || {}),
          ...(pSrc.parentNamazDetails || {}),
        }
      : undefined;
  const mergedTeacherNamaz =
    tOther.teacherNamazDetails || tSrc.teacherNamazDetails
      ? {
          ...(tOther.teacherNamazDetails || {}),
          ...(tSrc.teacherNamazDetails || {}),
        }
      : undefined;

  const nextParentBonus = {
    ...(pOther.parentBonusScores || {}),
    ...(pSrc.parentBonusScores || {}),
  };
  const nextTeacherBonus = {
    ...(tOther.teacherBonusScores || {}),
    ...(tSrc.teacherBonusScores || {}),
  };
  const sumVals = (m: Record<string, number>) =>
    Number(Object.values(m).reduce((s, v) => s + (Math.max(0, Number(v) || 0)), 0).toFixed(2));
  const fallbackParentBonus = sumVals(nextParentBonus);
  const fallbackTeacherBonus = sumVals(nextTeacherBonus);
  const fallbackBonusTotal = Number((fallbackParentBonus + fallbackTeacherBonus).toFixed(2));
  const fallbackParentTotal = Number((sumVals(mergedParentScores) + fallbackParentBonus).toFixed(2));
  const fallbackTeacherTotal = Number((sumVals(mergedTeacherScores) + fallbackTeacherBonus).toFixed(2));
  const fallbackMaxParent = Math.max(Number(pSrc.maxParentPoints) || 0, Number(pOther.maxParentPoints) || 0, fallbackParentTotal);
  const fallbackMaxTeacher = Math.max(Number(tSrc.maxTeacherPoints) || 0, Number(tOther.maxTeacherPoints) || 0, fallbackTeacherTotal);

  const base: StudentTarbiyahRecord = {
    ...inRec,
    parentScores: mergedParentScores,
    ...(Object.keys(nextParentBonus).length > 0 ? { parentBonusScores: nextParentBonus } : {}),
    ...(mergedParentChecklist ? { parentChecklistSelections: mergedParentChecklist } : {}),
    ...(mergedParentNamaz ? { parentNamazDetails: mergedParentNamaz } : {}),
    parentVerified: Boolean(pSrc.parentVerified || pOther.parentVerified),
    parentEvaluatedAt: pSrc.parentEvaluatedAt || pOther.parentEvaluatedAt,
    termEvaluatedAt: pSrc.termEvaluatedAt || pOther.termEvaluatedAt,
    parentEvaluatorName: pSrc.parentEvaluatorName || pOther.parentEvaluatorName,
    totalParentPoints: fallbackParentTotal,
    maxParentPoints: Number(fallbackMaxParent.toFixed(2)),
    teacherScores: mergedTeacherScores,
    ...(Object.keys(nextTeacherBonus).length > 0 ? { teacherBonusScores: nextTeacherBonus } : {}),
    ...(mergedTeacherChecklist ? { teacherChecklistSelections: mergedTeacherChecklist } : {}),
    ...(mergedTeacherNamaz ? { teacherNamazDetails: mergedTeacherNamaz } : {}),
    teacherEvaluatedAt: tSrc.teacherEvaluatedAt || tOther.teacherEvaluatedAt,
    teacherEvaluatorName: tSrc.teacherEvaluatorName || tOther.teacherEvaluatorName,
    totalTeacherPoints: fallbackTeacherTotal,
    maxTeacherPoints: Number(fallbackMaxTeacher.toFixed(2)),
    ...(mergedPeriodLogs ? { periodLogs: mergedPeriodLogs } : {}),
    bonusPointsTotal: fallbackBonusTotal,
    totalScore: Number((fallbackParentTotal + fallbackTeacherTotal).toFixed(2)),
    maxTotalScore: Number((fallbackMaxParent + fallbackMaxTeacher).toFixed(2)),
    remarks: pSrc.remarks ?? tSrc.remarks ?? inRec.remarks ?? exRec.remarks,
    customPin: exRec.customPin ?? inRec.customPin,
    accessPin: exRec.accessPin ?? inRec.accessPin,
  };

  if (Array.isArray(questions) && questions.length > 0) {
    return recalculateStudentTarbiyahRecord(base, questions, cycle);
  }
  return {
    ...base,
    percentage:
      base.maxTotalScore > 0
        ? Math.min(100, Math.max(0, Math.round((base.totalScore / base.maxTotalScore) * 100)))
        : 0,
  };
}

export function mergeTarbiyahCyclesClient(
  existingCycle: TarbiyahCycle,
  incomingCycle: TarbiyahCycle
): TarbiyahCycle {
  if (!existingCycle || existingCycle.id !== incomingCycle.id) return incomingCycle;
  const exNewerMeta = (existingCycle.updatedAt || "") > (incomingCycle.updatedAt || "");
  const metaSrc = exNewerMeta ? existingCycle : incomingCycle;
  const qs =
    Array.isArray(metaSrc.questions) && metaSrc.questions.length > 0
      ? metaSrc.questions
      : Array.isArray(existingCycle.questions)
      ? existingCycle.questions
      : incomingCycle.questions || [];

  const exRecs = existingCycle.records || {};
  const inRecs = incomingCycle.records || {};
  const allClasses = new Set([...Object.keys(exRecs), ...Object.keys(inRecs)]);
  const mergedRecords: Record<string, Record<string, StudentTarbiyahRecord>> = {};

  allClasses.forEach((cls) => {
    const exCls = exRecs[cls] || {};
    const inCls = inRecs[cls] || {};
    const allSids = new Set([...Object.keys(exCls), ...Object.keys(inCls)]);
    const nextCls: Record<string, StudentTarbiyahRecord> = {};
    allSids.forEach((sid) => {
      const exR = exCls[sid];
      const inR = inCls[sid];
      if (!inR) {
        if (exR) nextCls[sid] = exR;
        return;
      }
      if (!exR) {
        nextCls[sid] = inR;
        return;
      }
      nextCls[sid] = mergeTarbiyahStudentRecords(exR, inR, qs, metaSrc);
    });
    if (Object.keys(nextCls).length > 0) {
      mergedRecords[cls] = nextCls;
    }
  });

  const mergedHistory =
    (incomingCycle.publishHistory?.length || 0) >= (existingCycle.publishHistory?.length || 0)
      ? incomingCycle.publishHistory
      : existingCycle.publishHistory;

  const nextClassOv = { ...(existingCycle.classParentOverrides || {}) };
  Object.entries(incomingCycle.classParentOverrides || {}).forEach(([clsKey, rOv]) => {
    const lOv = nextClassOv[clsKey];
    if (!lOv || (rOv?.unlockedAt || "") >= (lOv.unlockedAt || "")) {
      nextClassOv[clsKey] = rOv;
    }
  });

  const nextStudentOv = { ...(existingCycle.unlockedParentStudentIds || {}) };
  Object.entries(incomingCycle.unlockedParentStudentIds || {}).forEach(([stuId, rOv]) => {
    const lOv = nextStudentOv[stuId];
    if (!lOv || (rOv?.unlockedAt || "") >= (lOv.unlockedAt || "")) {
      nextStudentOv[stuId] = rOv;
    }
  });

  return {
    ...metaSrc,
    classParentOverrides: nextClassOv,
    unlockedParentStudentIds: nextStudentOv,
    ...(Array.isArray(mergedHistory) ? { publishHistory: mergedHistory } : {}),
    records: mergedRecords,
  };
}

export function formatTarbiyahPersistenceErrorMl(rawErr: unknown): string {
  const rawStr =
    rawErr instanceof Error
      ? rawErr.message
      : typeof rawErr === "string"
        ? rawErr
        : String(rawErr || "");
  const lower = rawStr.toLowerCase();

  if (lower.includes("offline") || lower.includes("failed to fetch") || lower.includes("network")) {
    return "ഇന്റർനെറ്റ് കണക്ഷൻ തടസ്സപ്പെട്ടിരിക്കുന്നു. ഡാറ്റ ഈ ഉപകരണത്തിൽ സേവ് ചെയ്തിട്ടുണ്ട്.";
  }
  return rawStr || "സെർവറിലേക്ക് ഡാറ്റ സേവ് ചെയ്യുന്നതിൽ തടസ്സം നേരിട്ടു. വീണ്ടും ശ്രമിക്കുക.";
}

export interface PersistTarbiyahResult {
  saved: TarbiyahV2Store;
  success: boolean;
  error?: string | null;
  pausedPrePull?: boolean;
}

export async function persistTarbiyahV2Store(params: {
  madrasaId: string;
  store: TarbiyahV2Store;
  cycleToCloud?: TarbiyahCycle | null;
  deletedCycleId?: string | null;
  ownerUid?: string | null;
  students?: Student[];
}): Promise<PersistTarbiyahResult> {
  let saved = saveTarbiyahV2StoreLocally(params.madrasaId, params.store);
  const cfg = loadSheetsConfig();

  if (!cfg?.spreadsheetId || !cfg?.bridgeUrl) {
    return { saved, success: true, error: null };
  }

  try {
    // Dynamically import helpers to keep bundle dependencies clean
    const [{ pushMetaProfileToSheet }, { withSyncRetry, addDirtyScopes }] = await Promise.all([
      import("../services/googleSheetsDb"),
      import("./multiDeviceSync"),
    ]);

    // Mandatory pre-pull guard: ABORT push on failure so stale cycles/records NEVER overwrite newer cloud data!
    let remoteSnap;
    try {
      const retried = await withSyncRetry(
        () =>
          pullFullWorkspaceFromSheet(cfg.spreadsheetId, {
            bridgeUrl: cfg.bridgeUrl,
            madrasaId: params.madrasaId,
          }),
        { maxRetries: 2, baseDelayMs: 900 }
      );
      remoteSnap = retried.result;
    } catch (prePullErr: any) {
      addDirtyScopes(params.deletedCycleId ? ["tarbiyah", "meta"] : ["tarbiyah"]);
      return {
        saved,
        success: false,
        pausedPrePull: true,
        error:
          "മറ്റു ഡിവൈസുകളിലെ പുതിയ തർബിയ്യത്ത് മാറ്റങ്ങൾ വായിക്കാൻ കഴിയാത്തതിനാൽ പുഷ് താൽക്കാലികമായി നിർത്തി. മാറ്റങ്ങൾ ഈ ഫോണിൽ സുരക്ഷിതമാണ് — ഇന്റർനെറ്റ് ശരിയാകുമ്പോൾ വീണ്ടും ശ്രമിക്കുക.",
      };
    }

    // Merge deletedCycleIds across both devices so deleted cycles never resurrect
    const localDeletedIds = Array.isArray(saved.deletedIds) ? saved.deletedIds : [];
    const remoteDeletedIds = Array.isArray(remoteSnap?.meta?.deletedCycleIds)
      ? remoteSnap.meta.deletedCycleIds
      : [];
    const mergedDeletedSet = new Set<string>([...localDeletedIds, ...remoteDeletedIds]);
    if (params.deletedCycleId) mergedDeletedSet.add(params.deletedCycleId);
    const mergedDeletedIds = Array.from(mergedDeletedSet);

    // Full merge of cycle metadata, questions, overrides, AND records (excluding deleted cycles)
    const cycleMap = new Map<string, TarbiyahCycle>();
    (saved.cycles || []).forEach((lc) => {
      if (lc?.id && !mergedDeletedSet.has(lc.id)) {
        cycleMap.set(lc.id, lc);
      }
    });
    (remoteSnap?.cycles || []).forEach((rc) => {
      if (!rc?.id || mergedDeletedSet.has(rc.id)) return;
      const lc = cycleMap.get(rc.id);
      if (!lc) {
        cycleMap.set(rc.id, rc);
      } else {
        // Merge metadata + questions + records using per-cycle updatedAt and per-side record timestamps
        const mergedFull = mergeTarbiyahCyclesClient(lc, rc);
        // Always keep newest parent/teacher unlock overrides from either side
        const nextClassOv = { ...(mergedFull.classParentOverrides || {}) };
        Object.entries(rc.classParentOverrides || {}).forEach(([clsKey, rOv]) => {
          const lOv = nextClassOv[clsKey];
          if (!lOv || (rOv?.unlockedAt || "") > (lOv.unlockedAt || "")) {
            nextClassOv[clsKey] = rOv;
          }
        });
        Object.entries(lc.classParentOverrides || {}).forEach(([clsKey, lOv]) => {
          const rOv = nextClassOv[clsKey];
          if (!rOv || (lOv?.unlockedAt || "") > (rOv.unlockedAt || "")) {
            nextClassOv[clsKey] = lOv;
          }
        });

        const nextStudentOv = { ...(mergedFull.unlockedParentStudentIds || {}) };
        Object.entries(rc.unlockedParentStudentIds || {}).forEach(([stuId, rOv]) => {
          const lOv = nextStudentOv[stuId];
          if (!lOv || (rOv?.unlockedAt || "") > (lOv.unlockedAt || "")) {
            nextStudentOv[stuId] = rOv;
          }
        });
        Object.entries(lc.unlockedParentStudentIds || {}).forEach(([stuId, lOv]) => {
          const rOv = nextStudentOv[stuId];
          if (!rOv || (lOv?.unlockedAt || "") > (rOv.unlockedAt || "")) {
            nextStudentOv[stuId] = lOv;
          }
        });

        cycleMap.set(rc.id, {
          ...mergedFull,
          classParentOverrides: nextClassOv,
          unlockedParentStudentIds: nextStudentOv,
        });
      }
    });

    saved = saveTarbiyahV2StoreLocally(params.madrasaId, {
      ...saved,
      deletedIds: mergedDeletedIds,
      cycles: Array.from(cycleMap.values()),
    });

    let studentsList = params.students || [];
    if (studentsList.length === 0 && typeof window !== "undefined") {
      try {
        const rawSt = localStorage.getItem("madrasa_students");
        if (rawSt) studentsList = JSON.parse(rawSt);
      } catch {}
    }

    await withSyncRetry(
      () =>
        pushTarbiyahAllToSheet(cfg.spreadsheetId, saved.cycles, studentsList, null, {
          madrasaId: params.madrasaId,
          bridgeUrl: cfg.bridgeUrl,
        }),
      { maxRetries: 2, baseDelayMs: 900 }
    );

    // Sync deletedCycleIds to Meta_Profile whenever new deletions exist so other devices respect them immediately
    const remoteDeletedSet = new Set(remoteDeletedIds);
    const hasNewDeletion = mergedDeletedIds.some((id) => !remoteDeletedSet.has(id));
    if (hasNewDeletion && remoteSnap?.meta) {
      await withSyncRetry(
        () =>
          pushMetaProfileToSheet(
            cfg.spreadsheetId,
            {
              ...remoteSnap.meta,
              deletedCycleIds: mergedDeletedIds,
              updatedAt: remoteSnap.meta.updatedAt || new Date().toISOString(),
            },
            null,
            { madrasaId: params.madrasaId, bridgeUrl: cfg.bridgeUrl }
          ),
        { maxRetries: 1, baseDelayMs: 800 }
      ).catch(() => {
        addDirtyScopes(["meta"]);
      });
    }

    return { saved, success: true, error: null };
  } catch (err: any) {
    try {
      const { addDirtyScopes } = await import("./multiDeviceSync");
      addDirtyScopes(["tarbiyah"]);
    } catch {}
    return {
      saved,
      success: false,
      error: formatTarbiyahPersistenceErrorMl(err),
    };
  }
}

export async function purgeLegacyTarbiyahStorageAndCloud(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TARBIYAH_V2_CLEAN_SLATE_KEY, "1");
  } catch {}
}

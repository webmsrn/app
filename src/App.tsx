/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from "react";
import {
  Student,
  CentralUsthad,
  TarbiyahCycle,
  TombstoneEntry,
  UsthadTombstoneEntry,
  StudentPinSourceType,
  SiblingSecurityMode,
  normalizeTarbiyahMadrasaId,
} from "./types";
import {
  HUB_KEYS,
  ClassDivisionEntry,
  runZeroGhostStartupMigration,
  getDeletedTombstones,
  saveDeletedTombstones,
  appendTombstones,
  removeTombstoneForStudent,
  getDeletedUsthadTombstones,
  saveDeletedUsthadTombstones,
  appendUsthadTombstones,
  removeUsthadTombstone,
  mergeStudentTombstones,
  mergeUsthadTombstones,
  mergeWorkspaceStudentsForSync,
  mergeMasterUsthads,
  loadCentralUsthads,
  saveCentralUsthads,
  mergeMasterStudents,
  cleanDuplicateAndPlaceholderStudents,
  getAutoMeeladCategorySetting,
  setAutoMeeladCategorySetting,
  dispatchHubSyncEvent,
} from "./utils/centralHubSync";
import {
  MEELAD_STORAGE_KEYS,
  getStoredMeeladRuleConfig,
  getStoredMadrasaTeams,
  getStoredTeamSpiritConfig,
  saveStoredMeeladRuleConfig,
  saveStoredMadrasaTeams,
  saveStoredTeamSpiritConfig,
} from "./utils/meeladTeamEngine";
import {
  loadTarbiyahV2Store,
  saveTarbiyahV2StoreLocally,
  mergeTarbiyahCyclesClient,
  mergeTarbiyahStudentRecords,
  migrateLegacyTarbiyahLocalStores,
} from "./utils/tarbiyahStore";
import {
  seedDemoRelatedStores,
  clearDemoRelatedStores,
  setDemoSandboxActive,
  setDemoOptedOut,
  isDemoSandboxActive,
} from "./utils/demoMadrasaSandbox";
import { getDynamicAcademicYear } from "./data/subjectDirectory";
import {
  SaasSadarSession,
  loadSadarSession,
  saveSadarSession,
  clearSadarSession,
} from "./services/saasMasterConfig";
import {
  GoogleSheetsConnectionConfig,
  loadSheetsConfig,
  saveSheetsConfig,
  pushFullWorkspaceToSheet,
  pushSelectiveWorkspaceToSheet,
  pullFullWorkspaceFromSheet,
  pushStudentsToSheet,
  pushUsthadsToSheet,
  pushTarbiyahAllToSheet,
  ackPatchesViaBridge,
  applySheetPatchesToWorkspace,
  migrateLegacyTarbiyahCyclesFromSheet,
} from "./services/googleSheetsDb";
import {
  SyncScope,
  MetaFieldKey,
  META_FIELD_LABELS_ML,
  SCOPE_LABELS_ML,
  loadDirtyScopes,
  addDirtyScopes,
  removeDirtyScopes,
  clearDirtyScopes,
  loadMetaFieldTimestamps,
  saveMetaFieldTimestamps,
  stampMetaFields,
  detectClockSkew,
  withSyncRetry,
  isTransientLockOrNetworkError,
  SyncConflictReport,
} from "./utils/multiDeviceSync";
import { ErrorBoundary } from "./ErrorBoundary";
import type { HubTab, MadrasaSectionKey } from "./components/MadrasaCentralHub";
import ConfirmModal, { ConfirmDialogOptions } from "./components/ConfirmModal";
import SyncConflictModal from "./components/SyncConflictModal";
import { Users, GraduationCap, Building2, X } from "lucide-react";

const MadrasaCentralHub = lazy(() => import("./components/MadrasaCentralHub"));
const TarbiyahManager = lazy(() => import("./components/TarbiyahManager"));
const UsthadPortal = lazy(() => import("./components/UsthadPortal"));
const ParentPortal = lazy(() => import("./components/ParentPortal"));
const SamasthaCsvImporterModal = lazy(() => import("./components/SamasthaCsvImporterModal"));
const SadarLoginGate = lazy(() => import("./components/SadarLoginGate"));

const PortalLoadingFallback: React.FC = () => (
  <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center gap-3">
    <div className="w-9 h-9 rounded-full border-3 border-emerald-200 border-t-emerald-600 animate-spin" />
    <p className="text-xs font-bold text-slate-600">തുറക്കുന്നു...</p>
  </div>
);

type ActiveAppView = "workspace" | "tarbiyah" | "usthad" | "parent";

function resolveInitialViewFromUrl(): ActiveAppView {
  if (typeof window === "undefined") return "parent";
  const sp = new URLSearchParams(window.location.search);
  const v = (sp.get("view") || "").trim().toLowerCase();
  if (v === "workspace" || v === "hub") return "workspace";
  if (v === "tarbiyah") return "tarbiyah";
  if (v === "usthad") return "usthad";
  if (v === "parent-portal" || v === "parent") return "parent";
  return "parent";
}

function resolveUrlPortalParams(): { inst: string; usthad: string } {
  if (typeof window === "undefined") return { inst: "", usthad: "" };
  const sp = new URLSearchParams(window.location.search);
  return {
    inst: (sp.get("inst") || "").trim(),
    usthad: (sp.get("usthad") || "").trim(),
  };
}

function syncUrlViewParam(view: ActiveAppView) {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (view === "parent") {
      url.searchParams.delete("view");
    } else {
      url.searchParams.set("view", view);
    }
    url.searchParams.delete("sheet");
    url.searchParams.delete("bridge");
    window.history.replaceState({}, "", url.toString());
  } catch {}
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveAppView>(() => resolveInitialViewFromUrl());
  const [isPortalSwitcherOpen, setIsPortalSwitcherOpen] = useState<boolean>(false);
  const urlPortalParams = useMemo(() => resolveUrlPortalParams(), []);
  const [hubInitialTab, setHubInitialTab] = useState<HubTab>("hub");
  const [hubFocusSection, setHubFocusSection] = useState<MadrasaSectionKey | undefined>(undefined);
  const [hubFocusNonce, setHubFocusNonce] = useState<number>(0);

  // Sadar SaaS Session State
  const [sadarSession, setSadarSession] = useState<SaasSadarSession | null>(() =>
    loadSadarSession()
  );

  // Madrasa Profile State
  const [madrasaName, setMadrasaName] = useState<string>(
    () => localStorage.getItem(HUB_KEYS.MADRASA_NAME) || sadarSession?.madrasaName || "സമസ്ത മദ്റസ"
  );
  const [madrasaRegNo, setMadrasaRegNo] = useState<string>(
    () => localStorage.getItem(HUB_KEYS.MADRASA_REG_NO) || sadarSession?.regNo || ""
  );
  const [madrasaPlace, setMadrasaPlace] = useState<string>(
    () => localStorage.getItem(HUB_KEYS.MADRASA_PLACE) || sadarSession?.place || ""
  );
  const [madrasaWhatsapp, setMadrasaWhatsapp] = useState<string>(
    () => localStorage.getItem(HUB_KEYS.MADRASA_PHONE) || sadarSession?.whatsapp || ""
  );
  const [academicYear, setAcademicYear] = useState<string>(
    () => localStorage.getItem(HUB_KEYS.ACADEMIC_YEAR) || sadarSession?.academicYear || getDynamicAcademicYear()
  );
  const [autoCalculateMeeladCategory, setAutoCalculateMeeladCategoryState] = useState<boolean>(() =>
    getAutoMeeladCategorySetting()
  );
  const [studentPinSource, setStudentPinSource] = useState<StudentPinSourceType>(
    () => (localStorage.getItem("madrasa_student_pin_source") as StudentPinSourceType) || "dob"
  );
  const [siblingSecurityMode, setSiblingSecurityMode] = useState<SiblingSecurityMode>(
    () =>
      (localStorage.getItem("madrasa_sibling_security_mode") as SiblingSecurityMode) ||
      "strict_family_phone"
  );
  const [requireParentCaptcha, setRequireParentCaptcha] = useState<boolean>(
    () => localStorage.getItem("madrasa_require_parent_captcha") === "true"
  );

  // Core Directory State
  const [students, setStudents] = useState<Student[]>(() => runZeroGhostStartupMigration());
  const [deletedStudentIds, setDeletedStudentIds] = useState<TombstoneEntry[]>(() =>
    getDeletedTombstones()
  );
  const [deletedUsthadIds, setDeletedUsthadIds] = useState<UsthadTombstoneEntry[]>(() =>
    getDeletedUsthadTombstones()
  );
  const [classDivisionsMap, setClassDivisionsMap] = useState<Record<string, ClassDivisionEntry[]>>(
    () => {
      try {
        const raw = localStorage.getItem(HUB_KEYS.CLASS_DIVISIONS_MAP);
        return raw ? JSON.parse(raw) : {};
      } catch {
        return {};
      }
    }
  );

  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => isDemoSandboxActive());

  const canonicalInstId = useMemo(() => {
    if (isDemoMode) return "demo-4092";
    if (sadarSession?.madrasaId) return sadarSession.madrasaId;
    return normalizeTarbiyahMadrasaId(madrasaRegNo, madrasaName, "default");
  }, [isDemoMode, sadarSession?.madrasaId, madrasaRegNo, madrasaName]);

  const [usthads, setUsthads] = useState<CentralUsthad[]>(() =>
    loadCentralUsthads(canonicalInstId)
  );
  const [activeUsthadSession, setActiveUsthadSession] = useState<CentralUsthad | null>(() => {
    try {
      const raw = localStorage.getItem(HUB_KEYS.ACTIVE_USTHAD_SESSION);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  // Master Cloud Bridge Config (invisible to end-users)
  const [sheetsConfig, setSheetsConfig] = useState<GoogleSheetsConnectionConfig | null>(() =>
    loadSheetsConfig()
  );
  const [isCloudSyncing, setIsCloudSyncing] = useState<boolean>(false);
  const [isCloudSyncPending, setIsCloudSyncPending] = useState<boolean>(() => {
    try {
      return localStorage.getItem("madrasa_cloud_sync_pending") === "true";
    } catch {
      return false;
    }
  });
  const [lastSyncedTime, setLastSyncedTime] = useState<string>("");
  const [isSamasthaModalOpen, setIsSamasthaModalOpen] = useState<boolean>(false);
  const [confirmOptions, setConfirmOptions] = useState<ConfirmDialogOptions | null>(null);
  const [syncConflictReport, setSyncConflictReport] = useState<SyncConflictReport | null>(null);
  const [lastConflictReport, setLastConflictReport] = useState<SyncConflictReport | null>(null);
  const [appToast, setAppToast] = useState<{ text: string; type: "ok" | "err" } | null>(null);

  const isCloudSyncingRef = useRef<boolean>(false);
  const isCloudSyncPendingRef = useRef<boolean>(isCloudSyncPending);
  const localMutationVersionRef = useRef<number>(0);
  const lastCloudActivityTsRef = useRef<number>(0);
  const pushQueueRef = useRef<Promise<void>>(Promise.resolve());
  const dirtyScopesRef = useRef<SyncScope[]>(loadDirtyScopes());
  const metaFieldTsRef = useRef<Partial<Record<MetaFieldKey, string>>>(loadMetaFieldTimestamps());
  const metaUpdatedAtRef = useRef<string>(
    (() => {
      try {
        return localStorage.getItem("madrasa_meta_updated_at") || "";
      } catch {
        return "";
      }
    })()
  );
  const latestWorkspaceRef = useRef({
    madrasaName,
    madrasaRegNo,
    madrasaPlace,
    madrasaWhatsapp,
    academicYear,
    studentPinSource,
    siblingSecurityMode,
    requireParentCaptcha,
    autoCalculateMeeladCategory,
    classDivisionsMap,
    students,
    usthads,
    deletedStudentIds,
    deletedUsthadIds,
  });

  latestWorkspaceRef.current = {
    madrasaName,
    madrasaRegNo,
    madrasaPlace,
    madrasaWhatsapp,
    academicYear,
    studentPinSource,
    siblingSecurityMode,
    requireParentCaptcha,
    autoCalculateMeeladCategory,
    classDivisionsMap,
    students,
    usthads,
    deletedStudentIds,
    deletedUsthadIds,
  };

  const updateCloudSyncing = useCallback((value: boolean) => {
    isCloudSyncingRef.current = value;
    setIsCloudSyncing(value);
  }, []);

  const updateCloudSyncPending = useCallback((value: boolean) => {
    isCloudSyncPendingRef.current = value;
    try {
      if (value) localStorage.setItem("madrasa_cloud_sync_pending", "true");
      else localStorage.removeItem("madrasa_cloud_sync_pending");
    } catch {}
    setIsCloudSyncPending(value);
  }, []);

  const reportSyncConflict = useCallback((report: SyncConflictReport, autoOpen = true) => {
    setLastConflictReport(report);
    if (autoOpen) setSyncConflictReport(report);
  }, []);

  const markLocalMutation = useCallback(
    (scopes?: SyncScope[]) => {
      localMutationVersionRef.current += 1;
      if (scopes && scopes.length > 0) {
        dirtyScopesRef.current = addDirtyScopes(scopes);
      }
      updateCloudSyncPending(true);
    },
    [updateCloudSyncPending]
  );

  const markMetaModifiedNow = useCallback(
    (fields?: MetaFieldKey[]) => {
      const now = new Date().toISOString();
      metaUpdatedAtRef.current = now;
      if (fields && fields.length > 0) {
        const stamped = stampMetaFields(metaFieldTsRef.current, fields, now);
        metaFieldTsRef.current = stamped.next;
      }
      try {
        localStorage.setItem("madrasa_meta_updated_at", now);
      } catch {}
      markLocalMutation(["meta"]);
    },
    [markLocalMutation]
  );

  // Mark metadata dirty whenever Team Studio / Meelad rules / Team Spirit configs are saved locally
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onHubSync = (e: Event) => {
      const detail = (e as CustomEvent<{ source?: string; type?: string; field?: MetaFieldKey }>)?.detail;
      if (detail?.source === "central_hub" && detail?.type === "profile_updated") {
        const validFields: MetaFieldKey[] = [
          "meeladRuleConfig",
          "madrasaTeams",
          "teamSpiritConfig",
        ];
        const field = detail.field && validFields.includes(detail.field) ? [detail.field] : undefined;
        markMetaModifiedNow(field);
      }
    };
    window.addEventListener("madrasa_hub_sync", onHubSync);
    return () => window.removeEventListener("madrasa_hub_sync", onHubSync);
  }, [markMetaModifiedNow]);

  const showAppToast = useCallback((text: string, type: "ok" | "err" = "ok") => {
    setAppToast({ text, type });
    setTimeout(() => {
      setAppToast((cur) => (cur?.text === text ? null : cur));
    }, 3800);
  }, []);

  // Navigation helper
  const navigateToView = useCallback((view: ActiveAppView) => {
    setActiveView(view);
    syncUrlViewParam(view);
  }, []);

  // Profile Updater
  const handleUpdateMadrasaProfile = useCallback(
    (patch: {
      madrasaName?: string;
      madrasaRegNo?: string;
      madrasaPlace?: string;
      madrasaWhatsapp?: string;
      academicYear?: string;
      autoCalculateMeeladCategory?: boolean;
    }) => {
      const changedMetaFields: MetaFieldKey[] = [];
      if (patch.madrasaName !== undefined) {
        latestWorkspaceRef.current.madrasaName = patch.madrasaName;
        setMadrasaName(patch.madrasaName);
        localStorage.setItem(HUB_KEYS.MADRASA_NAME, patch.madrasaName);
        changedMetaFields.push("madrasaName");
      }
      if (patch.madrasaRegNo !== undefined) {
        latestWorkspaceRef.current.madrasaRegNo = patch.madrasaRegNo;
        setMadrasaRegNo(patch.madrasaRegNo);
        localStorage.setItem(HUB_KEYS.MADRASA_REG_NO, patch.madrasaRegNo);
        changedMetaFields.push("madrasaRegNo");
      }
      if (patch.madrasaPlace !== undefined) {
        latestWorkspaceRef.current.madrasaPlace = patch.madrasaPlace;
        setMadrasaPlace(patch.madrasaPlace);
        localStorage.setItem(HUB_KEYS.MADRASA_PLACE, patch.madrasaPlace);
        changedMetaFields.push("madrasaPlace");
      }
      if (patch.madrasaWhatsapp !== undefined) {
        latestWorkspaceRef.current.madrasaWhatsapp = patch.madrasaWhatsapp;
        setMadrasaWhatsapp(patch.madrasaWhatsapp);
        localStorage.setItem(HUB_KEYS.MADRASA_PHONE, patch.madrasaWhatsapp);
        changedMetaFields.push("madrasaWhatsapp");
      }
      if (patch.academicYear !== undefined) {
        latestWorkspaceRef.current.academicYear = patch.academicYear;
        setAcademicYear(patch.academicYear);
        localStorage.setItem(HUB_KEYS.ACADEMIC_YEAR, patch.academicYear);
        changedMetaFields.push("academicYear");
      }
      if (patch.autoCalculateMeeladCategory !== undefined) {
        latestWorkspaceRef.current.autoCalculateMeeladCategory = patch.autoCalculateMeeladCategory;
        setAutoCalculateMeeladCategoryState(patch.autoCalculateMeeladCategory);
        setAutoMeeladCategorySetting(patch.autoCalculateMeeladCategory);
        changedMetaFields.push("autoCalculateMeeladCategory");
      }
      markMetaModifiedNow(changedMetaFields);
      dispatchHubSyncEvent("app", "profile_updated");
    },
    [markMetaModifiedNow]
  );

  // Students CRUD
  const persistStudents = useCallback(
    (nextList: Student[], alsoDirtyMeta = false) => {
      latestWorkspaceRef.current.students = nextList;
      setStudents(nextList);
      try {
        localStorage.setItem(HUB_KEYS.STUDENTS, JSON.stringify(nextList));
      } catch {}
      markLocalMutation(alsoDirtyMeta ? ["students", "meta"] : ["students"]);
      dispatchHubSyncEvent("app", "students_updated");
    },
    [markLocalMutation]
  );

  const handleUpsertStudents = useCallback(
    (upserted: Student[]) => {
      const now = new Date().toISOString();
      const stampedUpserts = upserted.map((s) => ({
        ...s,
        updatedAt: s.updatedAt || now,
      }));
      stampedUpserts.forEach((s) => {
        if (s.id) removeTombstoneForStudent(s.id);
      });
      const updatedTomb = getDeletedTombstones();
      latestWorkspaceRef.current.deletedStudentIds = updatedTomb;
      setDeletedStudentIds(updatedTomb);
      const merged = mergeMasterStudents(
        latestWorkspaceRef.current.students,
        stampedUpserts,
        updatedTomb,
        {
          autoCalculateMeeladCategory: latestWorkspaceRef.current.autoCalculateMeeladCategory,
        }
      );
      persistStudents(merged);
    },
    [persistStudents]
  );

  const handleDeleteStudent = useCallback(
    (studentId: string, permanent = false) => {
      const now = new Date().toISOString();
      if (permanent) {
        const nextTomb = appendTombstones([
          { studentId, deletedAt: now, deletedBy: "sadar" },
        ]);
        latestWorkspaceRef.current.deletedStudentIds = nextTomb;
        setDeletedStudentIds(nextTomb);
        persistStudents(
          latestWorkspaceRef.current.students.filter((s) => s.id !== studentId),
          true
        );
      } else {
        persistStudents(
          latestWorkspaceRef.current.students.map((s) =>
            s.id === studentId ? { ...s, isActive: false, updatedAt: now } : s
          )
        );
      }
    },
    [persistStudents]
  );

  const handleBulkDeleteStudents = useCallback(
    (studentIds: string[]) => {
      const idSet = new Set(studentIds);
      const now = new Date().toISOString();
      const nextTomb = appendTombstones(
        studentIds.map((studentId) => ({
          studentId,
          deletedAt: now,
          deletedBy: "sadar",
        }))
      );
      latestWorkspaceRef.current.deletedStudentIds = nextTomb;
      setDeletedStudentIds(nextTomb);
      persistStudents(
        latestWorkspaceRef.current.students.filter((s) => !idSet.has(s.id)),
        true
      );
    },
    [persistStudents]
  );

  const handleRestoreStudent = useCallback(
    (studentId: string) => {
      const now = new Date().toISOString();
      removeTombstoneForStudent(studentId);
      const updatedTomb = getDeletedTombstones();
      latestWorkspaceRef.current.deletedStudentIds = updatedTomb;
      setDeletedStudentIds(updatedTomb);
      persistStudents(
        latestWorkspaceRef.current.students.map((s) =>
          s.id === studentId ? { ...s, isActive: true, updatedAt: now } : s
        ),
        true
      );
    },
    [persistStudents]
  );

  const handleCleanDuplicatesAndPlaceholders = useCallback(() => {
    const res = cleanDuplicateAndPlaceholderStudents(latestWorkspaceRef.current.students, true);
    persistStudents(res.cleaned);
    return {
      removedPlaceholders: res.removedPlaceholders,
      mergedDuplicates: res.mergedDuplicates,
    };
  }, [persistStudents]);

  const handleSaveUsthads = useCallback(
    (next: CentralUsthad[]) => {
      const prev = latestWorkspaceRef.current.usthads || [];
      const prevIds = new Set(prev.map((u) => u?.id).filter(Boolean));
      const nextIds = new Set(next.map((u) => u.id));
      const removed = prev.filter((u) => u?.id && !nextIds.has(u.id));
      const now = new Date().toISOString();

      if (removed.length > 0) {
        appendUsthadTombstones(
          removed.map((u) => ({
            usthadId: u.id,
            name: u.name,
            deletedAt: now,
          }))
        );
      }
      // Only clear tombstones for IDs newly added/restored in this save so stale arrays never resurrect deleted Usthads
      next.forEach((u) => {
        if (u?.id && !prevIds.has(u.id)) removeUsthadTombstone(u.id);
      });
      const nextTomb = getDeletedUsthadTombstones();
      latestWorkspaceRef.current.deletedUsthadIds = nextTomb;
      setDeletedUsthadIds(nextTomb);

      const saved = saveCentralUsthads(next, canonicalInstId);
      latestWorkspaceRef.current.usthads = saved;
      setUsthads(saved);
      markLocalMutation(removed.length > 0 ? ["usthads", "meta"] : ["usthads"]);
    },
    [canonicalInstId, markLocalMutation]
  );

  const handleUpdateClassDivisions = useCallback(
    (nextMap: Record<string, ClassDivisionEntry[]>) => {
      latestWorkspaceRef.current.classDivisionsMap = nextMap;
      setClassDivisionsMap(nextMap);
      try {
        localStorage.setItem(HUB_KEYS.CLASS_DIVISIONS_MAP, JSON.stringify(nextMap));
      } catch {}
      markMetaModifiedNow(["classDivisionsMap"]);
    },
    [markMetaModifiedNow]
  );

  // --- MULTI-TENANT CLOUD PUSH & PULL VIA GAS BRIDGE (WITH SAFE PRE-PULL ABORT + PER-FIELD MERGE + DIRTY SCOPES) ---
  const executePushAllToSheet = useCallback(
    async (
      spreadsheetId: string,
      madrasaIdOverride?: string,
      options?: { forceFullPush?: boolean; silentConflictPopup?: boolean }
    ) => {
      const cfg = loadSheetsConfig();
      const targetId = madrasaIdOverride || canonicalInstId;
      const bridgeUrl = cfg?.bridgeUrl || sheetsConfig?.bridgeUrl || "";
      const pushStartVersion = localMutationVersionRef.current;
      const pushStartMetaTs = Date.parse(metaUpdatedAtRef.current || "") || 0;
      const initialDirty = options?.forceFullPush
        ? (["meta", "students", "usthads", "tarbiyah"] as SyncScope[])
        : loadDirtyScopes();
      const scopesRequested: SyncScope[] =
        initialDirty.length > 0 ? initialDirty : (["students", "usthads"] as SyncScope[]);

      let totalRetriesUsed = 0;
      let reportedPause = false;
      updateCloudSyncing(true);
      try {
        const snapLocal = latestWorkspaceRef.current;
        let effectiveMeta = {
          madrasaName: snapLocal.madrasaName,
          madrasaRegNo: snapLocal.madrasaRegNo,
          madrasaPlace: snapLocal.madrasaPlace,
          madrasaWhatsapp: snapLocal.madrasaWhatsapp,
          academicYear: snapLocal.academicYear,
          studentPinSource: snapLocal.studentPinSource,
          siblingSecurityMode: snapLocal.siblingSecurityMode,
          requireParentCaptcha: snapLocal.requireParentCaptcha,
          autoCalculateMeeladCategory: snapLocal.autoCalculateMeeladCategory,
          meeladRuleConfig: getStoredMeeladRuleConfig(),
          madrasaTeams: getStoredMadrasaTeams(),
          teamSpiritConfig: getStoredTeamSpiritConfig(),
          classDivisionsMap: snapLocal.classDivisionsMap,
        };
        let mergedMetaFieldTs: Partial<Record<MetaFieldKey, string>> = {
          ...metaFieldTsRef.current,
        };
        let mergedStudents = [...(snapLocal.students || [])];
        let mergedUsthads = [...(snapLocal.usthads || [])];
        let mergedDeletedStudentIds = [...(snapLocal.deletedStudentIds || [])];
        let mergedDeletedUsthadIds = [...(snapLocal.deletedUsthadIds || [])];
        let appliedPatchIdsToAck: string[] = [];
        const conflictNotes: string[] = [];
        let maxClockSkewMinutes = 0;

        let tarStore = migrateLegacyTarbiyahLocalStores(
          targetId,
          effectiveMeta.madrasaRegNo,
          effectiveMeta.madrasaName
        ).store;
        if (tarStore.cycles.length === 0) tarStore = loadTarbiyahV2Store(targetId);

        // Mandatory pre-pull guard: ABORT push on failure so stale local data NEVER overwrites newer cloud data!
        if (bridgeUrl) {
          let remoteSnap;
          try {
            const retried = await withSyncRetry(
              () =>
                pullFullWorkspaceFromSheet(spreadsheetId, {
                  bridgeUrl,
                  madrasaId: targetId,
                }),
              { maxRetries: 2, baseDelayMs: 900 }
            );
            remoteSnap = retried.result;
            totalRetriesUsed += retried.retriesUsed;
          } catch (err: any) {
            const retriesUsed = Number(err?.retriesUsed) || 0;
            const isBusy = isTransientLockOrNetworkError(err);
            const scopeLabels = scopesRequested.map((s) => SCOPE_LABELS_ML[s]);
            reportedPause = true;
            reportSyncConflict(
              {
                id: `pause_${Date.now()}`,
                kind: isBusy ? "paused_prepull" : "server_busy",
                title: "ക്ലൗഡ് സിങ്ക് താൽക്കാലികമായി നിർത്തി",
                summary:
                  "മറ്റു ഡിവൈസുകളിലെ പുതിയ മാറ്റങ്ങൾ വായിക്കാൻ കഴിയാത്തതിനാൽ, ഡാറ്റ നഷ്ടപ്പെടാതിരിക്കാൻ പുഷ് നിർത്തിവെച്ചു. നിങ്ങളുടെ മാറ്റങ്ങൾ ഈ ഫോണിൽ സുരക്ഷിതമാണ്.",
                details: [
                  err?.message || "നെറ്റ്‌വർക്ക് തടസ്സമോ സെർവർ തിരക്കോ ഉണ്ടായി.",
                  "ഇന്റർനെറ്റ് തിരിച്ചെത്തുമ്പോൾ ആപ്പ് സ്വയമേവ വീണ്ടും ശ്രമിക്കും.",
                ],
                affectedScopes: scopeLabels,
                retriesUsed,
                timestamp: new Date().toISOString(),
                canRetryPush: true,
                canPull: false,
              },
              !options?.silentConflictPopup
            );
            throw err;
          }

          // Clock-skew detection across remote timestamps
          const remoteTsPool: Array<string | undefined> = [
            remoteSnap?.meta?.updatedAt,
            ...Object.values(remoteSnap?.meta?.metaFieldTimestamps || {}),
            ...(remoteSnap?.students || []).slice(0, 50).map((s) => s.updatedAt),
            ...(remoteSnap?.usthads || []).map((u) => u.updatedAt),
            ...(remoteSnap?.cycles || []).map((c) => c.updatedAt),
          ];
          const skew = detectClockSkew(remoteTsPool);
          if (skew.hasSkew) {
            maxClockSkewMinutes = skew.maxAheadMinutes;
            conflictNotes.push(
              `ഫോണിന്റെ തീയതി/സമയം ക്ലൗഡ് സമയത്തേക്കാൾ ${skew.maxAheadMinutes} മിനിറ്റ് പിന്നിലാണെന്ന് സംശയിക്കുന്നു.`
            );
          }

          // 1. Merge deleted tombstones + Students & Usthads using per-record timestamps
          const candidateStudents = [...mergedStudents, ...(remoteSnap?.students || [])];
          mergedDeletedStudentIds = mergeStudentTombstones(
            mergedDeletedStudentIds,
            remoteSnap?.meta?.deletedStudentIds || [],
            candidateStudents
          );
          saveDeletedTombstones(mergedDeletedStudentIds);
          latestWorkspaceRef.current.deletedStudentIds = mergedDeletedStudentIds;
          setDeletedStudentIds(mergedDeletedStudentIds);

          mergedStudents = mergeWorkspaceStudentsForSync(
            mergedStudents,
            remoteSnap?.students || [],
            mergedDeletedStudentIds,
            { autoCalculateMeeladCategory: effectiveMeta.autoCalculateMeeladCategory }
          );

          const candidateUsthads = [...mergedUsthads, ...(remoteSnap?.usthads || [])];
          mergedDeletedUsthadIds = mergeUsthadTombstones(
            mergedDeletedUsthadIds,
            remoteSnap?.meta?.deletedUsthadIds || [],
            candidateUsthads
          );
          saveDeletedUsthadTombstones(mergedDeletedUsthadIds);
          latestWorkspaceRef.current.deletedUsthadIds = mergedDeletedUsthadIds;
          setDeletedUsthadIds(mergedDeletedUsthadIds);

          mergedUsthads = mergeMasterUsthads(
            mergedUsthads,
            remoteSnap?.usthads || [],
            mergedDeletedUsthadIds
          );

          // 2. Per-field Madrasa Meta merge (so Device A editing Teams & Device B editing Divisions both win!)
          const remoteMeta = remoteSnap?.meta;
          if (remoteMeta) {
            const remoteGlobalTs = Date.parse(remoteMeta.updatedAt || "") || 0;
            const localGlobalTs = Date.parse(metaUpdatedAtRef.current || "") || 0;
            const remoteFieldTsMap = remoteMeta.metaFieldTimestamps || {};

            const metaScopeDirty =
              Boolean(options?.forceFullPush) || scopesRequested.includes("meta");

            const resolveMetaFieldWinner = (key: MetaFieldKey, localVal: any, remoteVal: any) => {
              if (remoteVal === undefined) return "local" as const;
              const rTsStr = remoteFieldTsMap[key] || remoteMeta.updatedAt || "";
              const explicitLocalTsStr = mergedMetaFieldTs[key] || "";
              const rTs = Date.parse(rTsStr) || remoteGlobalTs;
              const lTs = Date.parse(explicitLocalTsStr) || 0;

              // Never let untouched local defaults/caches overwrite cloud settings
              if (!metaScopeDirty || !explicitLocalTsStr || rTs >= lTs) {
                if (rTsStr || remoteMeta.updatedAt) {
                  mergedMetaFieldTs[key] = rTsStr || remoteMeta.updatedAt || "";
                }
                const differs = JSON.stringify(localVal) !== JSON.stringify(remoteVal);
                if (differs && metaScopeDirty && lTs > 0 && rTs > lTs) {
                  conflictNotes.push(
                    `${META_FIELD_LABELS_ML[key]}: മറ്റൊരു ഡിവൈസിലെ പുതിയ മാറ്റം നിലനിർത്തി.`
                  );
                }
                return "remote" as const;
              }
              return "local" as const;
            };

            if (
              resolveMetaFieldWinner("madrasaName", effectiveMeta.madrasaName, remoteMeta.madrasaName) ===
                "remote" &&
              remoteMeta.madrasaName !== undefined
            ) {
              effectiveMeta.madrasaName = remoteMeta.madrasaName;
              latestWorkspaceRef.current.madrasaName = remoteMeta.madrasaName;
              setMadrasaName(remoteMeta.madrasaName);
              localStorage.setItem(HUB_KEYS.MADRASA_NAME, remoteMeta.madrasaName);
            }
            if (
              resolveMetaFieldWinner("madrasaRegNo", effectiveMeta.madrasaRegNo, remoteMeta.madrasaRegNo) ===
                "remote" &&
              remoteMeta.madrasaRegNo !== undefined
            ) {
              effectiveMeta.madrasaRegNo = remoteMeta.madrasaRegNo;
              latestWorkspaceRef.current.madrasaRegNo = remoteMeta.madrasaRegNo;
              setMadrasaRegNo(remoteMeta.madrasaRegNo);
              localStorage.setItem(HUB_KEYS.MADRASA_REG_NO, remoteMeta.madrasaRegNo);
            }
            if (
              resolveMetaFieldWinner("madrasaPlace", effectiveMeta.madrasaPlace, remoteMeta.madrasaPlace) ===
                "remote" &&
              remoteMeta.madrasaPlace !== undefined
            ) {
              effectiveMeta.madrasaPlace = remoteMeta.madrasaPlace;
              latestWorkspaceRef.current.madrasaPlace = remoteMeta.madrasaPlace;
              setMadrasaPlace(remoteMeta.madrasaPlace);
              localStorage.setItem(HUB_KEYS.MADRASA_PLACE, remoteMeta.madrasaPlace);
            }
            if (
              resolveMetaFieldWinner(
                "madrasaWhatsapp",
                effectiveMeta.madrasaWhatsapp,
                remoteMeta.madrasaWhatsapp
              ) === "remote" &&
              remoteMeta.madrasaWhatsapp !== undefined
            ) {
              effectiveMeta.madrasaWhatsapp = remoteMeta.madrasaWhatsapp;
              latestWorkspaceRef.current.madrasaWhatsapp = remoteMeta.madrasaWhatsapp;
              setMadrasaWhatsapp(remoteMeta.madrasaWhatsapp);
              localStorage.setItem(HUB_KEYS.MADRASA_PHONE, remoteMeta.madrasaWhatsapp);
            }
            if (
              resolveMetaFieldWinner("academicYear", effectiveMeta.academicYear, remoteMeta.academicYear) ===
                "remote" &&
              remoteMeta.academicYear !== undefined
            ) {
              effectiveMeta.academicYear = remoteMeta.academicYear;
              latestWorkspaceRef.current.academicYear = remoteMeta.academicYear;
              setAcademicYear(remoteMeta.academicYear);
              localStorage.setItem(HUB_KEYS.ACADEMIC_YEAR, remoteMeta.academicYear);
            }
            if (
              resolveMetaFieldWinner(
                "studentPinSource",
                effectiveMeta.studentPinSource,
                remoteMeta.studentPinSource
              ) === "remote" &&
              remoteMeta.studentPinSource
            ) {
              effectiveMeta.studentPinSource = remoteMeta.studentPinSource;
              latestWorkspaceRef.current.studentPinSource = remoteMeta.studentPinSource;
              setStudentPinSource(remoteMeta.studentPinSource);
              localStorage.setItem("madrasa_student_pin_source", remoteMeta.studentPinSource);
            }
            if (
              resolveMetaFieldWinner(
                "siblingSecurityMode",
                effectiveMeta.siblingSecurityMode,
                remoteMeta.siblingSecurityMode
              ) === "remote" &&
              remoteMeta.siblingSecurityMode
            ) {
              effectiveMeta.siblingSecurityMode = remoteMeta.siblingSecurityMode;
              latestWorkspaceRef.current.siblingSecurityMode = remoteMeta.siblingSecurityMode;
              setSiblingSecurityMode(remoteMeta.siblingSecurityMode);
              localStorage.setItem("madrasa_sibling_security_mode", remoteMeta.siblingSecurityMode);
            }
            if (
              resolveMetaFieldWinner(
                "requireParentCaptcha",
                effectiveMeta.requireParentCaptcha,
                remoteMeta.requireParentCaptcha
              ) === "remote" &&
              remoteMeta.requireParentCaptcha !== undefined
            ) {
              effectiveMeta.requireParentCaptcha = remoteMeta.requireParentCaptcha;
              latestWorkspaceRef.current.requireParentCaptcha = remoteMeta.requireParentCaptcha;
              setRequireParentCaptcha(remoteMeta.requireParentCaptcha);
              localStorage.setItem(
                "madrasa_require_parent_captcha",
                String(remoteMeta.requireParentCaptcha)
              );
            }
            if (
              resolveMetaFieldWinner(
                "autoCalculateMeeladCategory",
                effectiveMeta.autoCalculateMeeladCategory,
                remoteMeta.autoCalculateMeeladCategory
              ) === "remote" &&
              remoteMeta.autoCalculateMeeladCategory !== undefined
            ) {
              effectiveMeta.autoCalculateMeeladCategory = remoteMeta.autoCalculateMeeladCategory;
              latestWorkspaceRef.current.autoCalculateMeeladCategory = remoteMeta.autoCalculateMeeladCategory;
              setAutoCalculateMeeladCategoryState(remoteMeta.autoCalculateMeeladCategory);
              setAutoMeeladCategorySetting(remoteMeta.autoCalculateMeeladCategory);
            }
            if (
              resolveMetaFieldWinner(
                "meeladRuleConfig",
                effectiveMeta.meeladRuleConfig,
                remoteMeta.meeladRuleConfig
              ) === "remote" &&
              remoteMeta.meeladRuleConfig
            ) {
              effectiveMeta.meeladRuleConfig = remoteMeta.meeladRuleConfig;
              saveStoredMeeladRuleConfig(remoteMeta.meeladRuleConfig, { skipDispatch: true });
            }
            if (
              resolveMetaFieldWinner(
                "madrasaTeams",
                effectiveMeta.madrasaTeams,
                Array.isArray(remoteMeta.madrasaTeams) && remoteMeta.madrasaTeams.length > 0
                  ? remoteMeta.madrasaTeams
                  : undefined
              ) === "remote" &&
              Array.isArray(remoteMeta.madrasaTeams) &&
              remoteMeta.madrasaTeams.length > 0
            ) {
              effectiveMeta.madrasaTeams = remoteMeta.madrasaTeams;
              saveStoredMadrasaTeams(remoteMeta.madrasaTeams, { skipDispatch: true });
            }
            if (
              resolveMetaFieldWinner(
                "teamSpiritConfig",
                effectiveMeta.teamSpiritConfig,
                remoteMeta.teamSpiritConfig
              ) === "remote" &&
              remoteMeta.teamSpiritConfig
            ) {
              effectiveMeta.teamSpiritConfig = remoteMeta.teamSpiritConfig;
              saveStoredTeamSpiritConfig(remoteMeta.teamSpiritConfig, { skipDispatch: true });
            }
            if (
              resolveMetaFieldWinner(
                "classDivisionsMap",
                effectiveMeta.classDivisionsMap,
                remoteMeta.classDivisionsMap
              ) === "remote" &&
              remoteMeta.classDivisionsMap
            ) {
              effectiveMeta.classDivisionsMap = remoteMeta.classDivisionsMap;
              latestWorkspaceRef.current.classDivisionsMap = remoteMeta.classDivisionsMap;
              setClassDivisionsMap(remoteMeta.classDivisionsMap);
              localStorage.setItem(
                HUB_KEYS.CLASS_DIVISIONS_MAP,
                JSON.stringify(remoteMeta.classDivisionsMap)
              );
            }

            metaFieldTsRef.current = mergedMetaFieldTs;
            saveMetaFieldTimestamps(mergedMetaFieldTs);
            if (remoteGlobalTs > localGlobalTs && remoteMeta.updatedAt) {
              metaUpdatedAtRef.current = remoteMeta.updatedAt;
              try {
                localStorage.setItem("madrasa_meta_updated_at", remoteMeta.updatedAt);
              } catch {}
            }
          }

          // 3. Merge Tarbiyah cycles, questions, overrides & records safely
          const deletedCycleSet = new Set([
            ...(tarStore.deletedIds || []),
            ...(remoteSnap?.meta?.deletedCycleIds || []),
          ]);
          const cycleMap = new Map<string, TarbiyahCycle>();
          (tarStore.cycles || []).forEach((lc) => {
            if (lc?.id && !deletedCycleSet.has(lc.id)) cycleMap.set(lc.id, lc);
          });
          (remoteSnap?.cycles || []).forEach((rc) => {
            if (!rc?.id || deletedCycleSet.has(rc.id)) return;
            const lc = cycleMap.get(rc.id);
            cycleMap.set(rc.id, lc ? mergeTarbiyahCyclesClient(lc, rc) : rc);
          });
          const mergedCycles = Array.from(cycleMap.values());

          // 4. Apply any pending Parent/Usthad Portal patches before pushing back
          const patched = applySheetPatchesToWorkspace({
            students: mergedStudents,
            usthads: mergedUsthads,
            cycles: mergedCycles,
            patches: remoteSnap?.patches || [],
            deletedStudentIds: mergedDeletedStudentIds,
          });
          mergedStudents = patched.students;
          mergedUsthads = patched.usthads;
          appliedPatchIdsToAck = patched.appliedPatchIds;

          if (patched.changedStudents && !scopesRequested.includes("students")) {
            scopesRequested.push("students");
          }
          if (patched.changedUsthads && !scopesRequested.includes("usthads")) {
            scopesRequested.push("usthads");
          }
          if (patched.changedCycles && !scopesRequested.includes("tarbiyah")) {
            scopesRequested.push("tarbiyah");
          }

          tarStore = saveTarbiyahV2StoreLocally(targetId, {
            ...tarStore,
            deletedIds: Array.from(deletedCycleSet),
            cycles: patched.cycles,
          });

          // Only apply pre-pull merge to live React state if no newer local edits happened while pre-pulling
          if (localMutationVersionRef.current === pushStartVersion) {
            latestWorkspaceRef.current.students = mergedStudents;
            setStudents(mergedStudents);
            try {
              localStorage.setItem(HUB_KEYS.STUDENTS, JSON.stringify(mergedStudents));
            } catch {}
            const savedUsthads = saveCentralUsthads(mergedUsthads, targetId);
            mergedUsthads = savedUsthads;
            latestWorkspaceRef.current.usthads = savedUsthads;
            setUsthads(savedUsthads);
          }
        }

        // If another local edit occurred while pre-pulling, re-merge latest local state before pushing
        if (localMutationVersionRef.current !== pushStartVersion) {
          const freshLocal = latestWorkspaceRef.current;
          mergedDeletedStudentIds = mergeStudentTombstones(
            freshLocal.deletedStudentIds,
            mergedDeletedStudentIds,
            [...freshLocal.students, ...mergedStudents]
          );
          mergedStudents = mergeWorkspaceStudentsForSync(
            freshLocal.students,
            mergedStudents,
            mergedDeletedStudentIds,
            { autoCalculateMeeladCategory: freshLocal.autoCalculateMeeladCategory }
          );
          mergedDeletedUsthadIds = mergeUsthadTombstones(
            freshLocal.deletedUsthadIds,
            mergedDeletedUsthadIds,
            [...freshLocal.usthads, ...mergedUsthads]
          );
          mergedUsthads = mergeMasterUsthads(
            freshLocal.usthads,
            mergedUsthads,
            mergedDeletedUsthadIds
          );
          if ((Date.parse(metaUpdatedAtRef.current || "") || 0) > pushStartMetaTs) {
            effectiveMeta = {
              madrasaName: freshLocal.madrasaName,
              madrasaRegNo: freshLocal.madrasaRegNo,
              madrasaPlace: freshLocal.madrasaPlace,
              madrasaWhatsapp: freshLocal.madrasaWhatsapp,
              academicYear: freshLocal.academicYear,
              studentPinSource: freshLocal.studentPinSource,
              siblingSecurityMode: freshLocal.siblingSecurityMode,
              requireParentCaptcha: freshLocal.requireParentCaptcha,
              autoCalculateMeeladCategory: freshLocal.autoCalculateMeeladCategory,
              meeladRuleConfig: getStoredMeeladRuleConfig(),
              madrasaTeams: getStoredMadrasaTeams(),
              teamSpiritConfig: getStoredTeamSpiritConfig(),
              classDivisionsMap: freshLocal.classDivisionsMap,
            };
            mergedMetaFieldTs = { ...mergedMetaFieldTs, ...metaFieldTsRef.current };
          }
          loadDirtyScopes().forEach((s) => {
            if (!scopesRequested.includes(s)) scopesRequested.push(s);
          });
        }

        const metaNow = metaUpdatedAtRef.current || new Date().toISOString();
        const pushMetaPayload = {
          ...effectiveMeta,
          deletedStudentIds: mergedDeletedStudentIds,
          deletedUsthadIds: mergedDeletedUsthadIds,
          deletedCycleIds: tarStore.deletedIds || [],
          activeCycleId: tarStore.activeCycleId || null,
          appsScriptBridgeUrl: bridgeUrl,
          metaFieldTimestamps: mergedMetaFieldTs as Record<string, string>,
          updatedAt: metaNow,
        };

        const pushRes = await withSyncRetry(
          async () => {
            if (options?.forceFullPush) {
              await pushFullWorkspaceToSheet(
                spreadsheetId,
                {
                  meta: pushMetaPayload,
                  students: mergedStudents,
                  usthads: mergedUsthads,
                  cycles: tarStore.cycles || [],
                },
                null,
                { madrasaId: targetId, bridgeUrl }
              );
            } else {
              await pushSelectiveWorkspaceToSheet(
                spreadsheetId,
                scopesRequested,
                {
                  meta: pushMetaPayload,
                  students: mergedStudents,
                  usthads: mergedUsthads,
                  cycles: tarStore.cycles || [],
                },
                null,
                { madrasaId: targetId, bridgeUrl }
              );
            }
          },
          { maxRetries: 2, baseDelayMs: 1000 }
        );
        totalRetriesUsed += pushRes.retriesUsed;

        // Acknowledge patches ONLY AFTER the updated workspace is durably written to Sheets
        if (appliedPatchIdsToAck.length > 0 && bridgeUrl) {
          await ackPatchesViaBridge(spreadsheetId, appliedPatchIdsToAck, targetId, {
            bridgeUrl,
          }).catch(() => {});
        }

        if (localMutationVersionRef.current === pushStartVersion) {
          clearDirtyScopes();
          dirtyScopesRef.current = [];
          updateCloudSyncPending(false);
        } else {
          dirtyScopesRef.current = removeDirtyScopes(scopesRequested);
          if (dirtyScopesRef.current.length === 0) updateCloudSyncPending(false);
        }

        if (conflictNotes.length > 0) {
          reportSyncConflict(
            {
              id: `merge_${Date.now()}`,
              kind: maxClockSkewMinutes >= 5 ? "clock_skew" : "field_conflict",
              title:
                maxClockSkewMinutes >= 5
                  ? "ഫോൺ സമയം ശ്രദ്ധിക്കുക · സിങ്ക് പൂർത്തിയായി"
                  : "മൾട്ടി-ഡിവൈസ് കോൺഫ്ലിക്റ്റ് പരിഹരിച്ചു",
              summary:
                maxClockSkewMinutes >= 5
                  ? "സിങ്ക് വിജയകരമായി പൂർത്തിയായി, പക്ഷേ ഈ ഫോണിന്റെ സമയം തെറ്റാണെന്ന് സൂചനയുണ്ട്."
                  : "മറ്റൊരു ഡിവൈസിലും മാറ്റങ്ങൾ ഉണ്ടായിരുന്നതിനാൽ ഏറ്റവും പുതിയ ഫീൽഡുകൾ സുരക്ഷിതമായി ലയിപ്പിച്ചു.",
              details: conflictNotes,
              affectedScopes: scopesRequested.map((s) => SCOPE_LABELS_ML[s]),
              clockSkewMinutes: maxClockSkewMinutes >= 5 ? maxClockSkewMinutes : undefined,
              retriesUsed: totalRetriesUsed,
              timestamp: new Date().toISOString(),
              canPull: true,
            },
            !options?.silentConflictPopup
          );
        } else {
          setLastConflictReport(null);
        }

        lastCloudActivityTsRef.current = Date.now();
        setLastSyncedTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        const latestCfg = loadSheetsConfig();
        if (latestCfg) setSheetsConfig(latestCfg);
      } catch (err: any) {
        if (!reportedPause) {
          const isBusy = isTransientLockOrNetworkError(err);
          reportSyncConflict(
            {
              id: `push_err_${Date.now()}`,
              kind: isBusy ? "server_busy" : "paused_prepull",
              title: "സിങ്ക് പൂർത്തിയാക്കാൻ കഴിഞ്ഞില്ല",
              summary:
                "നിങ്ങളുടെ മാറ്റങ്ങൾ ഈ ഫോണിൽ സുരക്ഷിതമായി സൂക്ഷിച്ചിട്ടുണ്ട്. ഇന്റർനെറ്റ് ശരിയാകുമ്പോൾ വീണ്ടും ശ്രമിക്കാം.",
              details: [err?.message || "സെർവർ തിരക്കിലോ കണക്ഷൻ തകരാറിലോ ആണ്."],
              affectedScopes: scopesRequested.map((s) => SCOPE_LABELS_ML[s]),
              retriesUsed: Number(err?.retriesUsed) || totalRetriesUsed,
              timestamp: new Date().toISOString(),
              canRetryPush: true,
              canPull: false,
            },
            !options?.silentConflictPopup
          );
        }
        throw err;
      } finally {
        updateCloudSyncing(false);
      }
    },
    [canonicalInstId, sheetsConfig?.bridgeUrl, updateCloudSyncing, updateCloudSyncPending, reportSyncConflict]
  );

  // Serialize push calls so rapid Usthad/Student edits wait in order and never drop the latest state
  const handlePushAllToSheet = useCallback(
    (
      spreadsheetId: string,
      madrasaIdOverride?: string,
      options?: { forceFullPush?: boolean; silentConflictPopup?: boolean }
    ) => {
      const nextPromise = pushQueueRef.current
        .catch(() => {})
        .then(() => executePushAllToSheet(spreadsheetId, madrasaIdOverride, options));
      pushQueueRef.current = nextPromise;
      return nextPromise;
    },
    [executePushAllToSheet]
  );

  const handlePullAllFromSheet = useCallback(
    async (spreadsheetId: string, madrasaIdOverride?: string) => {
      const cfg = loadSheetsConfig();
      const targetId = madrasaIdOverride || canonicalInstId;
      const bridgeUrl = cfg?.bridgeUrl || sheetsConfig?.bridgeUrl || "";
      const pullStartVersion = localMutationVersionRef.current;
      updateCloudSyncing(true);
      try {
        const snapRetried = await withSyncRetry(
          () =>
            pullFullWorkspaceFromSheet(spreadsheetId, {
              bridgeUrl,
              madrasaId: targetId,
            }),
          { maxRetries: 2, baseDelayMs: 900 }
        );
        const snap = snapRetried.result;

        // Clock-skew detection during pull
        const skew = detectClockSkew([
          snap?.meta?.updatedAt,
          ...Object.values(snap?.meta?.metaFieldTimestamps || {}),
          ...(snap?.students || []).slice(0, 50).map((s) => s.updatedAt),
          ...(snap?.usthads || []).map((u) => u.updatedAt),
          ...(snap?.cycles || []).map((c) => c.updatedAt),
        ]);

        // Re-check pending status & mutation version AFTER await so an edit made while pulling is never overwritten
        const hasLocalPendingChanges =
          targetId === canonicalInstId &&
          (isCloudSyncPendingRef.current || localMutationVersionRef.current !== pullStartVersion);
        const remoteMetaTs = Date.parse(snap.meta.updatedAt || "") || 0;
        const localMetaTs = Date.parse(metaUpdatedAtRef.current || "") || 0;
        const remoteFieldTsMap = snap.meta.metaFieldTimestamps || {};
        const nextFieldTs: Partial<Record<MetaFieldKey, string>> = { ...metaFieldTsRef.current };
        const pullConflictNotes: string[] = [];

        const shouldApplyField = (key: MetaFieldKey, remoteVal: any, localVal: any): boolean => {
          if (remoteVal === undefined) return false;
          const isMetaDirty = dirtyScopesRef.current.includes("meta");
          const explicitLocalTsStr = metaFieldTsRef.current[key] || "";
          if (!hasLocalPendingChanges || !isMetaDirty || !explicitLocalTsStr) {
            if (remoteFieldTsMap[key] || snap.meta.updatedAt) {
              nextFieldTs[key] = remoteFieldTsMap[key] || snap.meta.updatedAt || "";
            }
            return true;
          }
          const rTsStr = remoteFieldTsMap[key] || snap.meta.updatedAt || "";
          const rTs = Date.parse(rTsStr) || remoteMetaTs;
          const lTs = Date.parse(explicitLocalTsStr) || 0;
          if (rTs >= lTs) {
            if (rTs > lTs && JSON.stringify(remoteVal) !== JSON.stringify(localVal)) {
              pullConflictNotes.push(
                `${META_FIELD_LABELS_ML[key]}: ക്ലൗഡിലെ പുതിയ മാറ്റം ലോഡ് ചെയ്തു.`
              );
            }
            if (rTsStr) nextFieldTs[key] = rTsStr;
            return true;
          }
          return false;
        };

        if (shouldApplyField("madrasaName", snap.meta.madrasaName, latestWorkspaceRef.current.madrasaName) && snap.meta.madrasaName !== undefined) {
          latestWorkspaceRef.current.madrasaName = snap.meta.madrasaName;
          setMadrasaName(snap.meta.madrasaName);
          localStorage.setItem(HUB_KEYS.MADRASA_NAME, snap.meta.madrasaName);
        }
        if (shouldApplyField("madrasaRegNo", snap.meta.madrasaRegNo, latestWorkspaceRef.current.madrasaRegNo) && snap.meta.madrasaRegNo !== undefined) {
          latestWorkspaceRef.current.madrasaRegNo = snap.meta.madrasaRegNo;
          setMadrasaRegNo(snap.meta.madrasaRegNo);
          localStorage.setItem(HUB_KEYS.MADRASA_REG_NO, snap.meta.madrasaRegNo);
        }
        if (shouldApplyField("madrasaPlace", snap.meta.madrasaPlace, latestWorkspaceRef.current.madrasaPlace) && snap.meta.madrasaPlace !== undefined) {
          latestWorkspaceRef.current.madrasaPlace = snap.meta.madrasaPlace;
          setMadrasaPlace(snap.meta.madrasaPlace);
          localStorage.setItem(HUB_KEYS.MADRASA_PLACE, snap.meta.madrasaPlace);
        }
        if (shouldApplyField("madrasaWhatsapp", snap.meta.madrasaWhatsapp, latestWorkspaceRef.current.madrasaWhatsapp) && snap.meta.madrasaWhatsapp !== undefined) {
          latestWorkspaceRef.current.madrasaWhatsapp = snap.meta.madrasaWhatsapp;
          setMadrasaWhatsapp(snap.meta.madrasaWhatsapp);
          localStorage.setItem(HUB_KEYS.MADRASA_PHONE, snap.meta.madrasaWhatsapp);
        }
        if (shouldApplyField("academicYear", snap.meta.academicYear, latestWorkspaceRef.current.academicYear) && snap.meta.academicYear !== undefined) {
          latestWorkspaceRef.current.academicYear = snap.meta.academicYear;
          setAcademicYear(snap.meta.academicYear);
          localStorage.setItem(HUB_KEYS.ACADEMIC_YEAR, snap.meta.academicYear);
        }
        if (shouldApplyField("studentPinSource", snap.meta.studentPinSource, latestWorkspaceRef.current.studentPinSource) && snap.meta.studentPinSource) {
          latestWorkspaceRef.current.studentPinSource = snap.meta.studentPinSource;
          setStudentPinSource(snap.meta.studentPinSource);
          localStorage.setItem("madrasa_student_pin_source", snap.meta.studentPinSource);
        }
        if (shouldApplyField("siblingSecurityMode", snap.meta.siblingSecurityMode, latestWorkspaceRef.current.siblingSecurityMode) && snap.meta.siblingSecurityMode) {
          latestWorkspaceRef.current.siblingSecurityMode = snap.meta.siblingSecurityMode;
          setSiblingSecurityMode(snap.meta.siblingSecurityMode);
          localStorage.setItem("madrasa_sibling_security_mode", snap.meta.siblingSecurityMode);
        }
        if (shouldApplyField("requireParentCaptcha", snap.meta.requireParentCaptcha, latestWorkspaceRef.current.requireParentCaptcha) && snap.meta.requireParentCaptcha !== undefined) {
          latestWorkspaceRef.current.requireParentCaptcha = snap.meta.requireParentCaptcha;
          setRequireParentCaptcha(snap.meta.requireParentCaptcha);
          localStorage.setItem(
            "madrasa_require_parent_captcha",
            String(snap.meta.requireParentCaptcha)
          );
        }
        if (
          shouldApplyField(
            "autoCalculateMeeladCategory",
            snap.meta.autoCalculateMeeladCategory,
            latestWorkspaceRef.current.autoCalculateMeeladCategory
          ) &&
          snap.meta.autoCalculateMeeladCategory !== undefined
        ) {
          latestWorkspaceRef.current.autoCalculateMeeladCategory = snap.meta.autoCalculateMeeladCategory;
          setAutoCalculateMeeladCategoryState(snap.meta.autoCalculateMeeladCategory);
          setAutoMeeladCategorySetting(snap.meta.autoCalculateMeeladCategory);
        }
        if (shouldApplyField("meeladRuleConfig", snap.meta.meeladRuleConfig, getStoredMeeladRuleConfig()) && snap.meta.meeladRuleConfig) {
          saveStoredMeeladRuleConfig(snap.meta.meeladRuleConfig, { skipDispatch: true });
        }
        if (
          Array.isArray(snap.meta.madrasaTeams) &&
          snap.meta.madrasaTeams.length > 0 &&
          shouldApplyField("madrasaTeams", snap.meta.madrasaTeams, getStoredMadrasaTeams())
        ) {
          saveStoredMadrasaTeams(snap.meta.madrasaTeams, { skipDispatch: true });
        }
        if (shouldApplyField("teamSpiritConfig", snap.meta.teamSpiritConfig, getStoredTeamSpiritConfig()) && snap.meta.teamSpiritConfig) {
          saveStoredTeamSpiritConfig(snap.meta.teamSpiritConfig, { skipDispatch: true });
        }
        if (shouldApplyField("classDivisionsMap", snap.meta.classDivisionsMap, latestWorkspaceRef.current.classDivisionsMap) && snap.meta.classDivisionsMap) {
          latestWorkspaceRef.current.classDivisionsMap = snap.meta.classDivisionsMap;
          setClassDivisionsMap(snap.meta.classDivisionsMap);
          localStorage.setItem(
            HUB_KEYS.CLASS_DIVISIONS_MAP,
            JSON.stringify(snap.meta.classDivisionsMap)
          );
        }
        metaFieldTsRef.current = nextFieldTs;
        saveMetaFieldTimestamps(nextFieldTs);
        if ((!hasLocalPendingChanges || remoteMetaTs >= localMetaTs) && snap.meta.updatedAt) {
          metaUpdatedAtRef.current = snap.meta.updatedAt;
          try {
            localStorage.setItem("madrasa_meta_updated_at", snap.meta.updatedAt);
          } catch {}
        }
        if (skew.hasSkew) {
          pullConflictNotes.unshift(
            `ഫോണിന്റെ തീയതി/സമയം ക്ലൗഡ് സമയത്തേക്കാൾ ${skew.maxAheadMinutes} മിനിറ്റ് പിന്നിലാണെന്ന് സംശയിക്കുന്നു.`
          );
        }

        const resolvedReg = snap.meta.madrasaRegNo ?? latestWorkspaceRef.current.madrasaRegNo;
        const resolvedName = snap.meta.madrasaName ?? latestWorkspaceRef.current.madrasaName;
        const localMig = migrateLegacyTarbiyahLocalStores(targetId, resolvedReg, resolvedName);
        const localStore = localMig.store;
        let rescuedCloudCycles: TarbiyahCycle[] = [];
        if (bridgeUrl && (resolvedReg || resolvedName)) {
          rescuedCloudCycles = await migrateLegacyTarbiyahCyclesFromSheet(spreadsheetId, {
            canonicalMadrasaId: targetId,
            regNo: resolvedReg,
            madrasaName: resolvedName,
            bridgeUrl,
          });
        }

        const deletedIds = Array.from(
          new Set([...(localStore.deletedIds || []), ...(snap.meta.deletedCycleIds || [])])
        );
        const deletedSet = new Set(deletedIds);
        const cycleMap = new Map<string, TarbiyahCycle>();
        (localStore.cycles || []).forEach((c) => {
          if (c?.id && !deletedSet.has(c.id)) cycleMap.set(c.id, c);
        });
        [...(snap.cycles || []), ...rescuedCloudCycles].forEach((c) => {
          if (!c?.id || deletedSet.has(c.id)) return;
          const prev = cycleMap.get(c.id);
          cycleMap.set(c.id, prev ? mergeTarbiyahCyclesClient(prev, c) : c);
        });
        const initialMergedCycles = Array.from(cycleMap.values());

        // Re-check mutation version again right before applying students/usthads (since rescue migration is async)
        const preserveLocalNow =
          targetId === canonicalInstId &&
          (hasLocalPendingChanges ||
            isCloudSyncPendingRef.current ||
            localMutationVersionRef.current !== pullStartVersion);

        // Merge tombstones and preserve local pending edits if any exist on this device
        const candidateStudents = preserveLocalNow
          ? [...(latestWorkspaceRef.current.students || []), ...(snap.students || [])]
          : snap.students || [];
        const resolvedDeletedStudents = mergeStudentTombstones(
          preserveLocalNow ? latestWorkspaceRef.current.deletedStudentIds : [],
          snap.meta.deletedStudentIds || [],
          candidateStudents
        );
        saveDeletedTombstones(resolvedDeletedStudents);
        latestWorkspaceRef.current.deletedStudentIds = resolvedDeletedStudents;
        setDeletedStudentIds(resolvedDeletedStudents);

        const candidateUsthads = preserveLocalNow
          ? [...(latestWorkspaceRef.current.usthads || []), ...(snap.usthads || [])]
          : snap.usthads || [];
        const resolvedDeletedUsthads = mergeUsthadTombstones(
          preserveLocalNow ? latestWorkspaceRef.current.deletedUsthadIds : [],
          snap.meta.deletedUsthadIds || [],
          candidateUsthads
        );
        saveDeletedUsthadTombstones(resolvedDeletedUsthads);
        latestWorkspaceRef.current.deletedUsthadIds = resolvedDeletedUsthads;
        setDeletedUsthadIds(resolvedDeletedUsthads);

        const baseStudents = preserveLocalNow
          ? mergeWorkspaceStudentsForSync(
              latestWorkspaceRef.current.students,
              snap.students || [],
              resolvedDeletedStudents,
              { autoCalculateMeeladCategory: latestWorkspaceRef.current.autoCalculateMeeladCategory }
            )
          : mergeWorkspaceStudentsForSync(
              [],
              snap.students || [],
              resolvedDeletedStudents,
              { autoCalculateMeeladCategory: latestWorkspaceRef.current.autoCalculateMeeladCategory }
            );

        const baseUsthads = preserveLocalNow
          ? mergeMasterUsthads(
              latestWorkspaceRef.current.usthads,
              snap.usthads || [],
              resolvedDeletedUsthads
            )
          : mergeMasterUsthads([], snap.usthads || [], resolvedDeletedUsthads);

        // Apply all pending two-way patches (Parent PIN reset, Usthad PIN approve/reject, student upsert, window overrides, 5-attempt lock alerts)
        const patched = applySheetPatchesToWorkspace({
          students: baseStudents,
          usthads: baseUsthads,
          cycles: initialMergedCycles,
          patches: snap.patches || [],
          deletedStudentIds: resolvedDeletedStudents,
        });

        const finalStudents = patched.changedStudents
          ? mergeMasterStudents(baseStudents, patched.students, resolvedDeletedStudents)
          : patched.students;

        latestWorkspaceRef.current.students = finalStudents;
        setStudents(finalStudents);
        try {
          localStorage.setItem(HUB_KEYS.STUDENTS, JSON.stringify(finalStudents));
        } catch {}

        const nextUsthads = saveCentralUsthads(patched.usthads, targetId);
        latestWorkspaceRef.current.usthads = nextUsthads;
        setUsthads(nextUsthads);

        saveTarbiyahV2StoreLocally(targetId, {
          schemaVersion: 2,
          activeCycleId:
            snap.meta.activeCycleId || localStore.activeCycleId || patched.cycles[0]?.id || null,
          deletedIds,
          cycles: patched.cycles,
          updatedAt: new Date().toISOString(),
        });

        const hasMigratedTarbiyah =
          (localMig.migratedCount > 0 || rescuedCloudCycles.length > 0) && patched.cycles.length > 0;
        if (hasMigratedTarbiyah && bridgeUrl) {
          try {
            await pushTarbiyahAllToSheet(spreadsheetId, patched.cycles, finalStudents, null, {
              bridgeUrl,
              madrasaId: targetId,
            });
          } catch {}
        }

        // Commit resolved patch mutations back to main Sheet tabs and acknowledge processed patches
        if (patched.appliedPatchIds.length > 0 && bridgeUrl) {
          try {
            if (patched.changedStudents) {
              await pushStudentsToSheet(spreadsheetId, finalStudents, null, {
                bridgeUrl,
                madrasaId: targetId,
              });
            }
            if (patched.changedUsthads) {
              await pushUsthadsToSheet(spreadsheetId, nextUsthads, null, {
                bridgeUrl,
                madrasaId: targetId,
              });
            }
            if (patched.changedCycles && !hasMigratedTarbiyah) {
              await pushTarbiyahAllToSheet(spreadsheetId, patched.cycles, finalStudents, null, {
                bridgeUrl,
                madrasaId: targetId,
              });
            }
            await ackPatchesViaBridge(spreadsheetId, patched.appliedPatchIds, targetId, {
              bridgeUrl,
            });
          } catch {}
        }

        if (!preserveLocalNow) {
          clearDirtyScopes();
          dirtyScopesRef.current = [];
          updateCloudSyncPending(false);
        }
        if (pullConflictNotes.length > 0 || skew.hasSkew) {
          reportSyncConflict(
            {
              id: `pull_${Date.now()}`,
              kind: skew.hasSkew ? "clock_skew" : "field_conflict",
              title: skew.hasSkew
                ? "ഫോൺ സമയം ശ്രദ്ധിക്കുക · ഡാറ്റ പുതുക്കി"
                : "ക്ലൗഡ് മാറ്റങ്ങൾ ലയിപ്പിച്ചു",
              summary: skew.hasSkew
                ? "ക്ലൗഡിൽ നിന്നുള്ള ഡാറ്റ ലോഡ് ചെയ്തു. എന്നാൽ ഈ ഫോണിന്റെ തീയതി/സമയം തെറ്റാണെന്ന് സൂചനയുണ്ട്."
                : "ഈ ഡിവൈസിലെ സേവ് ചെയ്യാത്ത മാറ്റങ്ങൾ സംരക്ഷിച്ചുകൊണ്ട് ക്ലൗഡിലെ പുതിയ വിവരങ്ങൾ ലയിപ്പിച്ചു.",
              details: pullConflictNotes,
              affectedScopes: ["മദ്റസ സെറ്റിംഗ്സ് & ടീമുകൾ"],
              clockSkewMinutes: skew.hasSkew ? skew.maxAheadMinutes : undefined,
              retriesUsed: snapRetried.retriesUsed,
              timestamp: new Date().toISOString(),
              canRetryPush: preserveLocalNow,
            },
            true
          );
        }
        lastCloudActivityTsRef.current = Date.now();
        setLastSyncedTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        dispatchHubSyncEvent("cloud_sync", "pulled");
      } finally {
        updateCloudSyncing(false);
      }
    },
    [sheetsConfig?.bridgeUrl, canonicalInstId, updateCloudSyncing, updateCloudSyncPending, reportSyncConflict]
  );

  // Manual refresh only policy: no automatic focus/visibility background pulls.
  // Debounced auto-push runs ONLY for local edits with mandatory safe pre-pull guard!
  useEffect(() => {
    if (!isCloudSyncPending || isDemoMode || !sadarSession?.madrasaId) return;
    if (activeView !== "workspace" && activeView !== "tarbiyah") return;
    const cfg = loadSheetsConfig();
    if (!cfg?.spreadsheetId || !cfg?.bridgeUrl) return;
    const timer = setTimeout(() => {
      if (!isCloudSyncPendingRef.current || isCloudSyncingRef.current) return;
      void handlePushAllToSheet(cfg.spreadsheetId, canonicalInstId).catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [
    isCloudSyncPending,
    isDemoMode,
    sadarSession?.madrasaId,
    activeView,
    canonicalInstId,
    handlePushAllToSheet,
    students,
    usthads,
    classDivisionsMap,
    madrasaName,
    madrasaRegNo,
    madrasaPlace,
    madrasaWhatsapp,
    academicYear,
    studentPinSource,
    siblingSecurityMode,
    requireParentCaptcha,
    autoCalculateMeeladCategory,
  ]);

  // Listen ONLY to 'online' event to safely retry a paused/pending push when internet returns
  useEffect(() => {
    if (typeof window === "undefined") return;
    const retryPausedPushOnOnline = () => {
      if (isDemoMode || !sadarSession?.madrasaId) return;
      if (activeView !== "workspace" && activeView !== "tarbiyah") return;
      if (!isCloudSyncPendingRef.current || isCloudSyncingRef.current) return;
      const cfg = loadSheetsConfig();
      if (!cfg?.spreadsheetId || !cfg?.bridgeUrl) return;
      void handlePushAllToSheet(cfg.spreadsheetId, canonicalInstId, {
        silentConflictPopup: false,
      }).catch(() => {});
    };
    window.addEventListener("online", retryPausedPushOnOnline);
    return () => window.removeEventListener("online", retryPausedPushOnOnline);
  }, [isDemoMode, sadarSession?.madrasaId, activeView, canonicalInstId, handlePushAllToSheet]);

  const triggerManualSyncToSheets = useCallback(() => {
    const cfg = loadSheetsConfig();
    if (!cfg?.spreadsheetId || !cfg?.bridgeUrl) {
      showAppToast("സെർവർ കണക്ഷൻ ലഭ്യമല്ല.", "err");
      return;
    }
    setConfirmOptions({
      title: "ക്ലൗഡിലേക്ക് സേവ് ചെയ്യണോ?",
      message: `മദ്റസ പ്രൊഫൈൽ, ${students.length} വിദ്യാർത്ഥികൾ, ${usthads.length} ഉസ്താദുമാർ, തർബിയ്യത്ത് ടേമുകൾ എന്നിവ സെൻട്രൽ സെർവറിലേക്ക് അപ്ഡേറ്റ് ചെയ്യും.`,
      confirmText: "സേവ് ചെയ്യുക",
      cancelText: "വേണ്ട",
      type: "warning",
      icon: "upload",
      onConfirm: async () => {
        try {
          await handlePushAllToSheet(cfg.spreadsheetId, canonicalInstId);
          showAppToast("✅ എല്ലാ ഡാറ്റയും സെർവറിലേക്ക് സേവ് ചെയ്തു!");
        } catch (err: any) {
          showAppToast(err?.message || "ഡാറ്റ സേവിംഗിൽ തടസ്സം.", "err");
        }
      },
    });
  }, [students.length, usthads.length, canonicalInstId, handlePushAllToSheet, showAppToast]);

  const triggerManualPullFromSheets = useCallback(() => {
    const cfg = loadSheetsConfig();
    if (!cfg?.spreadsheetId || !cfg?.bridgeUrl) {
      showAppToast("സെർവർ കണക്ഷൻ ലഭ്യമല്ല.", "err");
      return;
    }
    void handlePullAllFromSheet(cfg.spreadsheetId, canonicalInstId)
      .then(() => showAppToast("✅ പുതിയ ഡാറ്റ ലോഡ് ചെയ്തു!"))
      .catch((err: any) => showAppToast(err?.message || "ലോഡ് ചെയ്യാൻ കഴിഞ്ഞില്ല.", "err"));
  }, [canonicalInstId, handlePullAllFromSheet, showAppToast]);

  const handleSadarLoginSuccess = useCallback(
    async (session: SaasSadarSession) => {
      clearDemoRelatedStores();
      setDemoSandboxActive(false);
      setIsDemoMode(false);

      let lastMadrasaId = "";
      try {
        lastMadrasaId = localStorage.getItem("last_sadar_madrasa_id") || "";
      } catch {}
      const switchingMadrasa =
        (sadarSession?.madrasaId && sadarSession.madrasaId !== session.madrasaId) ||
        Boolean(lastMadrasaId && lastMadrasaId !== session.madrasaId);
      saveSadarSession(session);
      setSadarSession(session);
      try {
        localStorage.setItem("last_sadar_madrasa_id", session.madrasaId);
      } catch {}
      if (switchingMadrasa) {
        clearDirtyScopes();
        dirtyScopesRef.current = [];
        metaFieldTsRef.current = {};
        saveMetaFieldTimestamps({});
        updateCloudSyncPending(false);
        setSyncConflictReport(null);
        setLastConflictReport(null);
        metaUpdatedAtRef.current = "";
        latestWorkspaceRef.current.students = [];
        latestWorkspaceRef.current.usthads = [];
        latestWorkspaceRef.current.deletedStudentIds = [];
        latestWorkspaceRef.current.deletedUsthadIds = [];
        latestWorkspaceRef.current.studentPinSource = "dob";
        latestWorkspaceRef.current.siblingSecurityMode = "strict_family_phone";
        latestWorkspaceRef.current.requireParentCaptcha = false;
        latestWorkspaceRef.current.autoCalculateMeeladCategory = true;
        setStudents([]);
        setUsthads([]);
        setDeletedStudentIds([]);
        setDeletedUsthadIds([]);
        setStudentPinSource("dob");
        setSiblingSecurityMode("strict_family_phone");
        setRequireParentCaptcha(false);
        setAutoCalculateMeeladCategoryState(true);
        try {
          localStorage.removeItem(HUB_KEYS.STUDENTS);
          localStorage.removeItem(HUB_KEYS.CENTRAL_USTHADS);
          localStorage.removeItem(HUB_KEYS.DELETED_TOMBSTONES);
          localStorage.removeItem(HUB_KEYS.DELETED_USTHAD_TOMBSTONES);
          localStorage.removeItem(MEELAD_STORAGE_KEYS.RULES);
          localStorage.removeItem(MEELAD_STORAGE_KEYS.TEAMS);
          localStorage.removeItem(MEELAD_STORAGE_KEYS.TEAM_SPIRIT);
          localStorage.removeItem("madrasa_meta_updated_at");
          localStorage.removeItem("madrasa_student_pin_source");
          localStorage.removeItem("madrasa_sibling_security_mode");
          localStorage.removeItem("madrasa_require_parent_captcha");
          localStorage.removeItem(HUB_KEYS.AUTO_MEELAD_CATEGORY);
        } catch {}
      }

      if (session.madrasaName) {
        latestWorkspaceRef.current.madrasaName = session.madrasaName;
        setMadrasaName(session.madrasaName);
        localStorage.setItem(HUB_KEYS.MADRASA_NAME, session.madrasaName);
      }
      if (session.regNo !== undefined) {
        latestWorkspaceRef.current.madrasaRegNo = session.regNo;
        setMadrasaRegNo(session.regNo);
        localStorage.setItem(HUB_KEYS.MADRASA_REG_NO, session.regNo);
      }
      if (session.place !== undefined) {
        latestWorkspaceRef.current.madrasaPlace = session.place;
        setMadrasaPlace(session.place);
        localStorage.setItem(HUB_KEYS.MADRASA_PLACE, session.place);
      }
      if (session.whatsapp !== undefined) {
        latestWorkspaceRef.current.madrasaWhatsapp = session.whatsapp;
        setMadrasaWhatsapp(session.whatsapp);
        localStorage.setItem(HUB_KEYS.MADRASA_PHONE, session.whatsapp);
      }
      if (session.academicYear) {
        latestWorkspaceRef.current.academicYear = session.academicYear;
        setAcademicYear(session.academicYear);
        localStorage.setItem(HUB_KEYS.ACADEMIC_YEAR, session.academicYear);
      }

      const cfg = loadSheetsConfig();
      if (cfg?.spreadsheetId && cfg?.bridgeUrl) {
        try {
          await handlePullAllFromSheet(cfg.spreadsheetId, session.madrasaId);
        } catch {}
      }
      showAppToast(`✅ ${session.madrasaName || "മദ്റസ"} ലോഗിൻ വിജയിച്ചു!`);
    },
    [handlePullAllFromSheet, sadarSession?.madrasaId, showAppToast, updateCloudSyncPending]
  );

  const handleSadarLogout = useCallback(() => {
    clearSadarSession();
    setSadarSession(null);
    setActiveUsthadSession(null);
    localStorage.removeItem(HUB_KEYS.ACTIVE_USTHAD_SESSION);
    clearDirtyScopes();
    dirtyScopesRef.current = [];
    setSyncConflictReport(null);
    setLastConflictReport(null);
    updateCloudSyncPending(false);
    if (isDemoMode) {
      clearDemoRelatedStores();
      setDemoSandboxActive(false);
      setIsDemoMode(false);
    }
    navigateToView("parent");
    showAppToast("ലോഗൗട്ട് ചെയ്തു.");
  }, [isDemoMode, navigateToView, showAppToast, updateCloudSyncPending]);

  const handleActivateDemo = useCallback(() => {
    clearDemoRelatedStores();
    seedDemoRelatedStores();
    setDemoSandboxActive(true);
    setDemoOptedOut(false);
    setIsDemoMode(true);
    const demoName =
      localStorage.getItem(HUB_KEYS.MADRASA_NAME) || "ദാറുൽ ഹിദായ സമസ്ത മദ്റസ (ഡെമോ)";
    const demoStudents = runZeroGhostStartupMigration();
    const demoUsthads = loadCentralUsthads("demo-4092");
    latestWorkspaceRef.current.madrasaName = demoName;
    latestWorkspaceRef.current.madrasaRegNo = "DEMO-4092";
    latestWorkspaceRef.current.students = demoStudents;
    latestWorkspaceRef.current.usthads = demoUsthads;
    setMadrasaName(demoName);
    setMadrasaRegNo("DEMO-4092");
    setStudents(demoStudents);
    setUsthads(demoUsthads);
    updateCloudSyncPending(false);
    navigateToView("workspace");
  }, [navigateToView, updateCloudSyncPending]);

  const handleStartFreshMadrasa = useCallback(() => {
    clearDemoRelatedStores();
    setDemoSandboxActive(false);
    setDemoOptedOut(true);
    setIsDemoMode(false);
    localStorage.removeItem(HUB_KEYS.STUDENTS);
    localStorage.removeItem(HUB_KEYS.CENTRAL_USTHADS);
    localStorage.removeItem(HUB_KEYS.DELETED_TOMBSTONES);
    localStorage.removeItem(HUB_KEYS.DELETED_USTHAD_TOMBSTONES);
    latestWorkspaceRef.current.students = [];
    latestWorkspaceRef.current.usthads = [];
    latestWorkspaceRef.current.deletedStudentIds = [];
    latestWorkspaceRef.current.deletedUsthadIds = [];
    setStudents([]);
    setUsthads([]);
    setDeletedStudentIds([]);
    setDeletedUsthadIds([]);
    updateCloudSyncPending(false);
    showAppToast("പുതിയ മദ്റസ വർക്ക്‌സ്‌പേസ് സജ്ജമാക്കി!");
  }, [showAppToast, updateCloudSyncPending]);

  const needsSadarAuth =
    (activeView === "workspace" || activeView === "tarbiyah") && !isDemoMode && !sadarSession;

  return (
    <ErrorBoundary>
      {appToast && (
        <div className="fixed top-4 right-4 z-50 max-w-sm px-4 py-3 rounded-2xl shadow-xl text-xs font-extrabold text-white bg-slate-900 border border-slate-700">
          <span className={appToast.type === "err" ? "text-rose-300" : "text-emerald-300"}>
            {appToast.text}
          </span>
        </div>
      )}

      {needsSadarAuth && (
        <Suspense fallback={<PortalLoadingFallback />}>
          <SadarLoginGate
            onSuccess={(sess) => void handleSadarLoginSuccess(sess)}
            onBackToLanding={() => navigateToView("parent")}
            onOpenDemoMode={handleActivateDemo}
          />
        </Suspense>
      )}

      {!needsSadarAuth && activeView === "workspace" && (
        <Suspense fallback={<PortalLoadingFallback />}>
          <MadrasaCentralHub
          students={students}
          usthads={usthads}
          activeUsthadSession={activeUsthadSession}
          deletedStudentIds={deletedStudentIds}
          classDivisionsMap={classDivisionsMap}
          madrasaName={madrasaName}
          madrasaRegNo={madrasaRegNo}
          madrasaPlace={madrasaPlace}
          madrasaWhatsapp={madrasaWhatsapp}
          academicYear={academicYear}
          autoCalculateMeeladCategory={autoCalculateMeeladCategory}
          studentPinSource={studentPinSource}
          siblingSecurityMode={siblingSecurityMode}
          requireParentCaptcha={requireParentCaptcha}
          onUpdateRequireParentCaptcha={(req) => {
            latestWorkspaceRef.current.requireParentCaptcha = req;
            setRequireParentCaptcha(req);
            localStorage.setItem("madrasa_require_parent_captcha", String(req));
            markMetaModifiedNow(["requireParentCaptcha"]);
          }}
          isCloudSyncing={isCloudSyncing}
          isCloudSyncPending={isCloudSyncPending}
          onRetryCloudSync={() => {
            const cfg = loadSheetsConfig();
            if (cfg?.spreadsheetId && cfg?.bridgeUrl) {
              void handlePushAllToSheet(cfg.spreadsheetId, canonicalInstId)
                .then(() => showAppToast("✅ ക്ലൗഡ് സിങ്ക് പൂർത്തിയായി!"))
                .catch(() => {});
            } else {
              showAppToast("സെർവർ കണക്ഷൻ ലഭ്യമല്ല.", "err");
            }
          }}
          lastSyncedTime={lastSyncedTime}
          hasSyncConflict={Boolean(lastConflictReport)}
          onOpenSyncConflict={() => {
            if (lastConflictReport) setSyncConflictReport(lastConflictReport);
          }}
          onBackToLanding={() => setIsPortalSwitcherOpen(true)}
          onLaunchSuite={(suite) => {
            if (suite === "tarbiyah") navigateToView("tarbiyah");
          }}
          onOpenUsthadPortal={() => navigateToView("usthad")}
          onOpenParentPortal={() => navigateToView("parent")}
          sheetsConnected={Boolean(sheetsConfig?.spreadsheetId && sheetsConfig?.bridgeUrl)}
          sheetsTitle={sheetsConfig?.spreadsheetTitle}
          onUpdateMadrasaProfile={handleUpdateMadrasaProfile}
          onUpdateStudentPinSource={(src) => {
            latestWorkspaceRef.current.studentPinSource = src;
            setStudentPinSource(src);
            localStorage.setItem("madrasa_student_pin_source", src);
            markMetaModifiedNow(["studentPinSource"]);
          }}
          onUpdateSiblingSecurityMode={(mode) => {
            latestWorkspaceRef.current.siblingSecurityMode = mode;
            setSiblingSecurityMode(mode);
            localStorage.setItem("madrasa_sibling_security_mode", mode);
            markMetaModifiedNow(["siblingSecurityMode"]);
          }}
          onEnsureSnapshotPublished={async () => {
            const cfg = loadSheetsConfig();
            if (cfg?.spreadsheetId && cfg?.bridgeUrl) {
              try {
                await handlePushAllToSheet(cfg.spreadsheetId, canonicalInstId);
                return true;
              } catch (err: any) {
                showAppToast(
                  err?.message || "ക്ലൗഡ് അപ്‌ഡേറ്റ് ചെയ്യാൻ കഴിഞ്ഞില്ല. പിന്നീട് വീണ്ടും ശ്രമിക്കുക.",
                  "err"
                );
                return false;
              }
            }
            return false;
          }}
          onUpdateClassDivisions={handleUpdateClassDivisions}
          onUpsertStudents={handleUpsertStudents}
          onDeleteStudent={handleDeleteStudent}
          onBulkDeleteStudents={handleBulkDeleteStudents}
          onRestoreStudent={handleRestoreStudent}
          onCleanDuplicatesAndPlaceholders={handleCleanDuplicatesAndPlaceholders}
          onSaveUsthads={handleSaveUsthads}
          onUsthadSessionChange={(sess) => {
            setActiveUsthadSession(sess);
            if (sess) localStorage.setItem(HUB_KEYS.ACTIVE_USTHAD_SESSION, JSON.stringify(sess));
            else localStorage.removeItem(HUB_KEYS.ACTIVE_USTHAD_SESSION);
          }}
          onOpenSamasthaImporter={() => setIsSamasthaModalOpen(true)}
          onSyncToCloud={triggerManualSyncToSheets}
          onPullFromCloud={triggerManualPullFromSheets}
          institutionUid={canonicalInstId}
          isSadarAuthenticated={Boolean(sadarSession)}
          initialTab={hubInitialTab}
          focusSection={hubFocusSection}
          focusNonce={hubFocusNonce}
          isDemoMode={isDemoMode}
          onStartFreshMadrasa={handleStartFreshMadrasa}
          onSadarLogout={handleSadarLogout}
        />
        </Suspense>
      )}

      {!needsSadarAuth && activeView === "tarbiyah" && (
        <Suspense fallback={<PortalLoadingFallback />}>
          <TarbiyahManager
          madrasaId={canonicalInstId}
          madrasaName={madrasaName}
          madrasaRegNo={madrasaRegNo}
          madrasaPlace={madrasaPlace}
          madrasaPhone={madrasaWhatsapp}
          workspaceStudents={students}
          usthads={usthads}
          activeUsthadSession={activeUsthadSession}
          deletedStudentIds={deletedStudentIds}
          classDivisionsMap={classDivisionsMap}
          autoCalculateMeeladCategory={autoCalculateMeeladCategory}
          onBackToWorkspace={() => navigateToView("workspace")}
          onBackToLanding={() => setIsPortalSwitcherOpen(true)}
          onOpenParentPortal={() => navigateToView("parent")}
          onImportStudents={handleUpsertStudents}
          onUpdateWorkspaceStudents={persistStudents}
          onUpsertStudents={handleUpsertStudents}
          onSaveUsthads={handleSaveUsthads}
          onUsthadSessionChange={(sess) => setActiveUsthadSession(sess)}
          onUpdateClassDivisions={handleUpdateClassDivisions}
          onOpenCentralHub={(target) => {
            setHubInitialTab(target?.tab || "madrasa");
            if (target?.section && target.section !== "meelad") {
              setHubFocusSection(target.section);
              setHubFocusNonce((n) => n + 1);
            }
            navigateToView("workspace");
          }}
          studentPinSource={studentPinSource}
          onSyncStudentPinSource={(src) => {
            latestWorkspaceRef.current.studentPinSource = src;
            setStudentPinSource(src);
            try {
              localStorage.setItem("madrasa_student_pin_source", src);
            } catch {}
            markMetaModifiedNow(["studentPinSource"]);
          }}
        />
        </Suspense>
      )}

      {activeView === "usthad" && (
        <Suspense fallback={<PortalLoadingFallback />}>
          <UsthadPortal
            instId={urlPortalParams.inst || canonicalInstId}
            preselectedUsthadId={urlPortalParams.usthad || undefined}
            onBackToLanding={() => setIsPortalSwitcherOpen(true)}
          />
        </Suspense>
      )}

      {activeView === "parent" && (
        <Suspense fallback={<PortalLoadingFallback />}>
          <ParentPortal
            instId={urlPortalParams.inst || canonicalInstId}
            defaultMadrasaId={urlPortalParams.inst || canonicalInstId}
            requireCaptcha={requireParentCaptcha}
            onBackToLanding={() => setIsPortalSwitcherOpen(true)}
          />
        </Suspense>
      )}

      {/* PORTAL ROLE SWITCHER MODAL */}
      {isPortalSwitcherOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsPortalSwitcherOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">പോർട്ടൽ മാറ്റുക</h3>
                <p className="text-[11px] text-slate-500 font-semibold">{madrasaName}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsPortalSwitcherOpen(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  navigateToView("parent");
                  setIsPortalSwitcherOpen(false);
                }}
                className={`w-full min-h-[48px] px-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer transition ${
                  activeView === "parent"
                    ? "bg-emerald-50 border-emerald-400 text-emerald-950"
                    : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-extrabold">പാരന്റ് പോർട്ടൽ</h4>
                    <p className="text-[11px] text-slate-500">രക്ഷിതാക്കളുടെ തർബിയ്യത്ത് എൻട്രി</p>
                  </div>
                </div>
                {activeView === "parent" && (
                  <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                    ആക്ടീവ്
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  navigateToView("usthad");
                  setIsPortalSwitcherOpen(false);
                }}
                className={`w-full min-h-[48px] px-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer transition ${
                  activeView === "usthad"
                    ? "bg-sky-50 border-sky-400 text-sky-950"
                    : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-extrabold">ഉസ്താദ് പോർട്ടൽ</h4>
                    <p className="text-[11px] text-slate-500">ക്ലാസ്സ് ഉസ്താദിന്റെ വിലയിരുത്തൽ</p>
                  </div>
                </div>
                {activeView === "usthad" && (
                  <span className="text-[10px] font-extrabold text-sky-700 bg-sky-100 px-2 py-0.5 rounded-full">
                    ആക്ടീവ്
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  navigateToView("workspace");
                  setIsPortalSwitcherOpen(false);
                }}
                className={`w-full min-h-[48px] px-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer transition ${
                  activeView === "workspace" || activeView === "tarbiyah"
                    ? "bg-purple-50 border-purple-400 text-purple-950"
                    : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-extrabold">സദർ കൺസോൾ / ഹബ്</h4>
                    <p className="text-[11px] text-slate-500">അഡ്മിനിസ്ട്രേഷൻ & ക്രമീകരണങ്ങൾ</p>
                  </div>
                </div>
                {(activeView === "workspace" || activeView === "tarbiyah") && (
                  <span className="text-[10px] font-extrabold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                    ആക്ടീവ്
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}


      {/* SAMASTHA CSV IMPORTER */}
      {isSamasthaModalOpen && (
        <Suspense fallback={null}>
          <SamasthaCsvImporterModal
            isOpen={isSamasthaModalOpen}
            onClose={() => setIsSamasthaModalOpen(false)}
            onImportStudents={(imported) => {
              handleUpsertStudents(imported);
              setIsSamasthaModalOpen(false);
            }}
            madrasaName={madrasaName}
            existingStudentsCount={students.length}
            existingStudents={students}
          />
        </Suspense>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmOptions)}
        options={confirmOptions}
        onClose={() => setConfirmOptions(null)}
        lang="ml"
      />

      <SyncConflictModal
        report={syncConflictReport}
        isBusy={isCloudSyncing}
        onClose={() => setSyncConflictReport(null)}
        onRetryPush={() => {
          const cfg = loadSheetsConfig();
          if (cfg?.spreadsheetId && cfg?.bridgeUrl) {
            void handlePushAllToSheet(cfg.spreadsheetId, canonicalInstId)
              .then(() => showAppToast("✅ സിങ്ക് വിജയകരമായി പൂർത്തിയായി!"))
              .catch(() => {});
          }
        }}
        onPullCloud={() => {
          triggerManualPullFromSheets();
        }}
      />
    </ErrorBoundary>
  );
}

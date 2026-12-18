/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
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
  pullFullWorkspaceFromSheet,
  pushStudentsToSheet,
  pushUsthadsToSheet,
  pushTarbiyahAllToSheet,
  ackPatchesViaBridge,
  applySheetPatchesToWorkspace,
  migrateLegacyTarbiyahCyclesFromSheet,
} from "./services/googleSheetsDb";
import { ErrorBoundary } from "./ErrorBoundary";
import MadrasaCentralHub, { HubTab, MadrasaSectionKey } from "./components/MadrasaCentralHub";
import TarbiyahManager from "./components/TarbiyahManager";
import UsthadPortal from "./components/UsthadPortal";
import ParentPortal from "./components/ParentPortal";
import SamasthaCsvImporterModal from "./components/SamasthaCsvImporterModal";
import SadarLoginGate from "./components/SadarLoginGate";
import ConfirmModal, { ConfirmDialogOptions } from "./components/ConfirmModal";
import { Users, GraduationCap, Building2, X } from "lucide-react";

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
  const [appToast, setAppToast] = useState<{ text: string; type: "ok" | "err" } | null>(null);

  const isCloudSyncingRef = useRef<boolean>(false);
  const isCloudSyncPendingRef = useRef<boolean>(isCloudSyncPending);
  const localMutationVersionRef = useRef<number>(0);
  const lastCloudActivityTsRef = useRef<number>(0);
  const pushQueueRef = useRef<Promise<void>>(Promise.resolve());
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

  const markLocalMutation = useCallback(() => {
    localMutationVersionRef.current += 1;
    updateCloudSyncPending(true);
  }, [updateCloudSyncPending]);

  const markMetaModifiedNow = useCallback(() => {
    const now = new Date().toISOString();
    metaUpdatedAtRef.current = now;
    try {
      localStorage.setItem("madrasa_meta_updated_at", now);
    } catch {}
    markLocalMutation();
  }, [markLocalMutation]);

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
      if (patch.madrasaName !== undefined) {
        latestWorkspaceRef.current.madrasaName = patch.madrasaName;
        setMadrasaName(patch.madrasaName);
        localStorage.setItem(HUB_KEYS.MADRASA_NAME, patch.madrasaName);
      }
      if (patch.madrasaRegNo !== undefined) {
        latestWorkspaceRef.current.madrasaRegNo = patch.madrasaRegNo;
        setMadrasaRegNo(patch.madrasaRegNo);
        localStorage.setItem(HUB_KEYS.MADRASA_REG_NO, patch.madrasaRegNo);
      }
      if (patch.madrasaPlace !== undefined) {
        latestWorkspaceRef.current.madrasaPlace = patch.madrasaPlace;
        setMadrasaPlace(patch.madrasaPlace);
        localStorage.setItem(HUB_KEYS.MADRASA_PLACE, patch.madrasaPlace);
      }
      if (patch.madrasaWhatsapp !== undefined) {
        latestWorkspaceRef.current.madrasaWhatsapp = patch.madrasaWhatsapp;
        setMadrasaWhatsapp(patch.madrasaWhatsapp);
        localStorage.setItem(HUB_KEYS.MADRASA_PHONE, patch.madrasaWhatsapp);
      }
      if (patch.academicYear !== undefined) {
        latestWorkspaceRef.current.academicYear = patch.academicYear;
        setAcademicYear(patch.academicYear);
        localStorage.setItem(HUB_KEYS.ACADEMIC_YEAR, patch.academicYear);
      }
      if (patch.autoCalculateMeeladCategory !== undefined) {
        latestWorkspaceRef.current.autoCalculateMeeladCategory = patch.autoCalculateMeeladCategory;
        setAutoCalculateMeeladCategoryState(patch.autoCalculateMeeladCategory);
        setAutoMeeladCategorySetting(patch.autoCalculateMeeladCategory);
      }
      markMetaModifiedNow();
      dispatchHubSyncEvent("app", "profile_updated");
    },
    [markMetaModifiedNow]
  );

  // Students CRUD
  const persistStudents = useCallback(
    (nextList: Student[]) => {
      latestWorkspaceRef.current.students = nextList;
      setStudents(nextList);
      try {
        localStorage.setItem(HUB_KEYS.STUDENTS, JSON.stringify(nextList));
      } catch {}
      markLocalMutation();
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
        persistStudents(latestWorkspaceRef.current.students.filter((s) => s.id !== studentId));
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
      persistStudents(latestWorkspaceRef.current.students.filter((s) => !idSet.has(s.id)));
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
        )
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
      markLocalMutation();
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
      markMetaModifiedNow();
    },
    [markMetaModifiedNow]
  );

  // --- MULTI-TENANT CLOUD PUSH & PULL VIA GAS BRIDGE ---
  const executePushAllToSheet = useCallback(
    async (spreadsheetId: string, madrasaIdOverride?: string) => {
      const cfg = loadSheetsConfig();
      const targetId = madrasaIdOverride || canonicalInstId;
      const bridgeUrl = cfg?.bridgeUrl || sheetsConfig?.bridgeUrl || "";
      const pushStartVersion = localMutationVersionRef.current;
      const pushStartMetaTs = Date.parse(metaUpdatedAtRef.current || "") || 0;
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
          classDivisionsMap: snapLocal.classDivisionsMap,
        };
        let mergedStudents = [...(snapLocal.students || [])];
        let mergedUsthads = [...(snapLocal.usthads || [])];
        let mergedDeletedStudentIds = [...(snapLocal.deletedStudentIds || [])];
        let mergedDeletedUsthadIds = [...(snapLocal.deletedUsthadIds || [])];
        let appliedPatchIdsToAck: string[] = [];

        let tarStore = migrateLegacyTarbiyahLocalStores(
          targetId,
          effectiveMeta.madrasaRegNo,
          effectiveMeta.madrasaName
        ).store;
        if (tarStore.cycles.length === 0) tarStore = loadTarbiyahV2Store(targetId);

        // Best-effort remote pre-pull so multi-device Sadar edits, students, usthads, and live Parent/Usthad marks aren't overwritten
        if (bridgeUrl) {
          try {
            const remoteSnap = await pullFullWorkspaceFromSheet(spreadsheetId, {
              bridgeUrl,
              madrasaId: targetId,
            });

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

            // 2. Preserve newer remote Madrasa Meta if another device modified settings more recently
            const remoteMetaTs = Date.parse(remoteSnap?.meta?.updatedAt || "") || 0;
            const localMetaTs = Date.parse(metaUpdatedAtRef.current || "") || 0;
            if (remoteMetaTs > localMetaTs && remoteSnap?.meta) {
              if (remoteSnap.meta.madrasaName !== undefined) {
                effectiveMeta.madrasaName = remoteSnap.meta.madrasaName;
                latestWorkspaceRef.current.madrasaName = remoteSnap.meta.madrasaName;
                setMadrasaName(remoteSnap.meta.madrasaName);
                localStorage.setItem(HUB_KEYS.MADRASA_NAME, remoteSnap.meta.madrasaName);
              }
              if (remoteSnap.meta.madrasaRegNo !== undefined) {
                effectiveMeta.madrasaRegNo = remoteSnap.meta.madrasaRegNo;
                latestWorkspaceRef.current.madrasaRegNo = remoteSnap.meta.madrasaRegNo;
                setMadrasaRegNo(remoteSnap.meta.madrasaRegNo);
                localStorage.setItem(HUB_KEYS.MADRASA_REG_NO, remoteSnap.meta.madrasaRegNo);
              }
              if (remoteSnap.meta.madrasaPlace !== undefined) {
                effectiveMeta.madrasaPlace = remoteSnap.meta.madrasaPlace;
                latestWorkspaceRef.current.madrasaPlace = remoteSnap.meta.madrasaPlace;
                setMadrasaPlace(remoteSnap.meta.madrasaPlace);
                localStorage.setItem(HUB_KEYS.MADRASA_PLACE, remoteSnap.meta.madrasaPlace);
              }
              if (remoteSnap.meta.madrasaWhatsapp !== undefined) {
                effectiveMeta.madrasaWhatsapp = remoteSnap.meta.madrasaWhatsapp;
                latestWorkspaceRef.current.madrasaWhatsapp = remoteSnap.meta.madrasaWhatsapp;
                setMadrasaWhatsapp(remoteSnap.meta.madrasaWhatsapp);
                localStorage.setItem(HUB_KEYS.MADRASA_PHONE, remoteSnap.meta.madrasaWhatsapp);
              }
              if (remoteSnap.meta.academicYear !== undefined) {
                effectiveMeta.academicYear = remoteSnap.meta.academicYear;
                latestWorkspaceRef.current.academicYear = remoteSnap.meta.academicYear;
                setAcademicYear(remoteSnap.meta.academicYear);
                localStorage.setItem(HUB_KEYS.ACADEMIC_YEAR, remoteSnap.meta.academicYear);
              }
              if (remoteSnap.meta.studentPinSource) {
                effectiveMeta.studentPinSource = remoteSnap.meta.studentPinSource;
                latestWorkspaceRef.current.studentPinSource = remoteSnap.meta.studentPinSource;
                setStudentPinSource(remoteSnap.meta.studentPinSource);
                localStorage.setItem("madrasa_student_pin_source", remoteSnap.meta.studentPinSource);
              }
              if (remoteSnap.meta.siblingSecurityMode) {
                effectiveMeta.siblingSecurityMode = remoteSnap.meta.siblingSecurityMode;
                latestWorkspaceRef.current.siblingSecurityMode = remoteSnap.meta.siblingSecurityMode;
                setSiblingSecurityMode(remoteSnap.meta.siblingSecurityMode);
                localStorage.setItem("madrasa_sibling_security_mode", remoteSnap.meta.siblingSecurityMode);
              }
              if (remoteSnap.meta.requireParentCaptcha !== undefined) {
                effectiveMeta.requireParentCaptcha = remoteSnap.meta.requireParentCaptcha;
                latestWorkspaceRef.current.requireParentCaptcha = remoteSnap.meta.requireParentCaptcha;
                setRequireParentCaptcha(remoteSnap.meta.requireParentCaptcha);
                localStorage.setItem(
                  "madrasa_require_parent_captcha",
                  String(remoteSnap.meta.requireParentCaptcha)
                );
              }
              if (remoteSnap.meta.classDivisionsMap) {
                effectiveMeta.classDivisionsMap = remoteSnap.meta.classDivisionsMap;
                latestWorkspaceRef.current.classDivisionsMap = remoteSnap.meta.classDivisionsMap;
                setClassDivisionsMap(remoteSnap.meta.classDivisionsMap);
                localStorage.setItem(
                  HUB_KEYS.CLASS_DIVISIONS_MAP,
                  JSON.stringify(remoteSnap.meta.classDivisionsMap)
                );
              }
              if (remoteSnap.meta.updatedAt) {
                metaUpdatedAtRef.current = remoteSnap.meta.updatedAt;
                try {
                  localStorage.setItem("madrasa_meta_updated_at", remoteSnap.meta.updatedAt);
                } catch {}
              }
            }

            // 3. Merge Tarbiyah cycles & records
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
              if (!lc) {
                cycleMap.set(rc.id, rc);
              } else {
                const mergedRecs: Record<string, Record<string, any>> = {};
                const allCls = new Set([
                  ...Object.keys(rc.records || {}),
                  ...Object.keys(lc.records || {}),
                ]);
                allCls.forEach((cls) => {
                  const rCls = rc.records?.[cls] || {};
                  const lCls = lc.records?.[cls] || {};
                  const allSids = new Set([...Object.keys(rCls), ...Object.keys(lCls)]);
                  const nextCls: Record<string, any> = {};
                  allSids.forEach((sid) => {
                    const rR = rCls[sid];
                    const lR = lCls[sid];
                    if (!lR) {
                      if (rR) nextCls[sid] = rR;
                    } else if (!rR) {
                      nextCls[sid] = lR;
                    } else {
                      nextCls[sid] = mergeTarbiyahStudentRecords(rR, lR, lc.questions, lc);
                    }
                  });
                  if (Object.keys(nextCls).length > 0) mergedRecs[cls] = nextCls;
                });
                cycleMap.set(rc.id, { ...lc, records: mergedRecs });
              }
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
          } catch {}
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
              classDivisionsMap: freshLocal.classDivisionsMap,
            };
          }
        }

        const metaNow = metaUpdatedAtRef.current || new Date().toISOString();
        await pushFullWorkspaceToSheet(
          spreadsheetId,
          {
            meta: {
              ...effectiveMeta,
              deletedStudentIds: mergedDeletedStudentIds,
              deletedUsthadIds: mergedDeletedUsthadIds,
              deletedCycleIds: tarStore.deletedIds || [],
              activeCycleId: tarStore.activeCycleId || null,
              appsScriptBridgeUrl: bridgeUrl,
              updatedAt: metaNow,
            },
            students: mergedStudents,
            usthads: mergedUsthads,
            cycles: tarStore.cycles || [],
          },
          null,
          { madrasaId: targetId, bridgeUrl }
        );

        // Acknowledge patches ONLY AFTER the updated workspace is durably written to Sheets
        if (appliedPatchIdsToAck.length > 0 && bridgeUrl) {
          await ackPatchesViaBridge(spreadsheetId, appliedPatchIdsToAck, targetId, {
            bridgeUrl,
          }).catch(() => {});
        }

        if (localMutationVersionRef.current === pushStartVersion) {
          updateCloudSyncPending(false);
        }
        lastCloudActivityTsRef.current = Date.now();
        setLastSyncedTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        const latestCfg = loadSheetsConfig();
        if (latestCfg) setSheetsConfig(latestCfg);
      } finally {
        updateCloudSyncing(false);
      }
    },
    [canonicalInstId, sheetsConfig?.bridgeUrl, updateCloudSyncing, updateCloudSyncPending]
  );

  // Serialize push calls so rapid Usthad/Student edits wait in order and never drop the latest state
  const handlePushAllToSheet = useCallback(
    (spreadsheetId: string, madrasaIdOverride?: string) => {
      const nextPromise = pushQueueRef.current
        .catch(() => {})
        .then(() => executePushAllToSheet(spreadsheetId, madrasaIdOverride));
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
        const snap = await pullFullWorkspaceFromSheet(spreadsheetId, {
          bridgeUrl,
          madrasaId: targetId,
        });

        // Re-check pending status & mutation version AFTER await so an edit made while pulling is never overwritten
        const hasLocalPendingChanges =
          targetId === canonicalInstId &&
          (isCloudSyncPendingRef.current || localMutationVersionRef.current !== pullStartVersion);
        const remoteMetaTs = Date.parse(snap.meta.updatedAt || "") || 0;
        const localMetaTs = Date.parse(metaUpdatedAtRef.current || "") || 0;
        const shouldApplyRemoteMeta = !hasLocalPendingChanges || remoteMetaTs >= localMetaTs;

        if (shouldApplyRemoteMeta) {
          if (snap.meta.madrasaName !== undefined) {
            latestWorkspaceRef.current.madrasaName = snap.meta.madrasaName;
            setMadrasaName(snap.meta.madrasaName);
            localStorage.setItem(HUB_KEYS.MADRASA_NAME, snap.meta.madrasaName);
          }
          if (snap.meta.madrasaRegNo !== undefined) {
            latestWorkspaceRef.current.madrasaRegNo = snap.meta.madrasaRegNo;
            setMadrasaRegNo(snap.meta.madrasaRegNo);
            localStorage.setItem(HUB_KEYS.MADRASA_REG_NO, snap.meta.madrasaRegNo);
          }
          if (snap.meta.madrasaPlace !== undefined) {
            latestWorkspaceRef.current.madrasaPlace = snap.meta.madrasaPlace;
            setMadrasaPlace(snap.meta.madrasaPlace);
            localStorage.setItem(HUB_KEYS.MADRASA_PLACE, snap.meta.madrasaPlace);
          }
          if (snap.meta.madrasaWhatsapp !== undefined) {
            latestWorkspaceRef.current.madrasaWhatsapp = snap.meta.madrasaWhatsapp;
            setMadrasaWhatsapp(snap.meta.madrasaWhatsapp);
            localStorage.setItem(HUB_KEYS.MADRASA_PHONE, snap.meta.madrasaWhatsapp);
          }
          if (snap.meta.academicYear !== undefined) {
            latestWorkspaceRef.current.academicYear = snap.meta.academicYear;
            setAcademicYear(snap.meta.academicYear);
            localStorage.setItem(HUB_KEYS.ACADEMIC_YEAR, snap.meta.academicYear);
          }
          if (snap.meta.studentPinSource) {
            latestWorkspaceRef.current.studentPinSource = snap.meta.studentPinSource;
            setStudentPinSource(snap.meta.studentPinSource);
            localStorage.setItem("madrasa_student_pin_source", snap.meta.studentPinSource);
          }
          if (snap.meta.siblingSecurityMode) {
            latestWorkspaceRef.current.siblingSecurityMode = snap.meta.siblingSecurityMode;
            setSiblingSecurityMode(snap.meta.siblingSecurityMode);
            localStorage.setItem("madrasa_sibling_security_mode", snap.meta.siblingSecurityMode);
          }
          if (snap.meta.requireParentCaptcha !== undefined) {
            latestWorkspaceRef.current.requireParentCaptcha = snap.meta.requireParentCaptcha;
            setRequireParentCaptcha(snap.meta.requireParentCaptcha);
            localStorage.setItem(
              "madrasa_require_parent_captcha",
              String(snap.meta.requireParentCaptcha)
            );
          }
          if (snap.meta.classDivisionsMap) {
            latestWorkspaceRef.current.classDivisionsMap = snap.meta.classDivisionsMap;
            setClassDivisionsMap(snap.meta.classDivisionsMap);
            localStorage.setItem(
              HUB_KEYS.CLASS_DIVISIONS_MAP,
              JSON.stringify(snap.meta.classDivisionsMap)
            );
          }
          if (snap.meta.updatedAt) {
            metaUpdatedAtRef.current = snap.meta.updatedAt;
            try {
              localStorage.setItem("madrasa_meta_updated_at", snap.meta.updatedAt);
            } catch {}
          }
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
          updateCloudSyncPending(false);
        }
        lastCloudActivityTsRef.current = Date.now();
        setLastSyncedTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        dispatchHubSyncEvent("cloud_sync", "pulled");
      } finally {
        updateCloudSyncing(false);
      }
    },
    [sheetsConfig?.bridgeUrl, canonicalInstId, updateCloudSyncing, updateCloudSyncPending]
  );

  // Auto-pull when authenticated Sadar enters workspace/tarbiyah OR returns to an already open tab/device
  useEffect(() => {
    const cfg = loadSheetsConfig();
    if (
      cfg?.spreadsheetId &&
      cfg?.bridgeUrl &&
      sadarSession?.madrasaId &&
      !isDemoMode &&
      (activeView === "workspace" || activeView === "tarbiyah")
    ) {
      void handlePullAllFromSheet(cfg.spreadsheetId, sadarSession.madrasaId).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sadarSession?.madrasaId, activeView]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const maybePullOnResume = () => {
      if (document.visibilityState === "hidden") return;
      if (isDemoMode || !sadarSession?.madrasaId) return;
      if (activeView !== "workspace" && activeView !== "tarbiyah") return;
      if (isCloudSyncingRef.current || isCloudSyncPendingRef.current) return;
      if (Date.now() - lastCloudActivityTsRef.current < 15000) return;
      const cfg = loadSheetsConfig();
      if (cfg?.spreadsheetId && cfg?.bridgeUrl) {
        void handlePullAllFromSheet(cfg.spreadsheetId, sadarSession.madrasaId).catch(() => {});
      }
    };
    window.addEventListener("focus", maybePullOnResume);
    document.addEventListener("visibilitychange", maybePullOnResume);
    return () => {
      window.removeEventListener("focus", maybePullOnResume);
      document.removeEventListener("visibilitychange", maybePullOnResume);
    };
  }, [isDemoMode, sadarSession?.madrasaId, activeView, handlePullAllFromSheet]);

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
        updateCloudSyncPending(false);
        metaUpdatedAtRef.current = "";
        latestWorkspaceRef.current.students = [];
        latestWorkspaceRef.current.usthads = [];
        latestWorkspaceRef.current.deletedStudentIds = [];
        latestWorkspaceRef.current.deletedUsthadIds = [];
        setStudents([]);
        setUsthads([]);
        setDeletedStudentIds([]);
        setDeletedUsthadIds([]);
        try {
          localStorage.removeItem(HUB_KEYS.STUDENTS);
          localStorage.removeItem(HUB_KEYS.CENTRAL_USTHADS);
          localStorage.removeItem(HUB_KEYS.DELETED_TOMBSTONES);
          localStorage.removeItem(HUB_KEYS.DELETED_USTHAD_TOMBSTONES);
          localStorage.removeItem("madrasa_meta_updated_at");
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
        <SadarLoginGate
          onSuccess={(sess) => void handleSadarLoginSuccess(sess)}
          onBackToLanding={() => navigateToView("parent")}
          onOpenDemoMode={handleActivateDemo}
        />
      )}

      {!needsSadarAuth && activeView === "workspace" && (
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
            markMetaModifiedNow();
          }}
          isCloudSyncing={isCloudSyncing}
          isCloudSyncPending={isCloudSyncPending}
          onRetryCloudSync={triggerManualSyncToSheets}
          lastSyncedTime={lastSyncedTime}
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
            markMetaModifiedNow();
          }}
          onUpdateSiblingSecurityMode={(mode) => {
            latestWorkspaceRef.current.siblingSecurityMode = mode;
            setSiblingSecurityMode(mode);
            localStorage.setItem("madrasa_sibling_security_mode", mode);
            markMetaModifiedNow();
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
      )}

      {!needsSadarAuth && activeView === "tarbiyah" && (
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
            markMetaModifiedNow();
          }}
        />
      )}

      {activeView === "usthad" && (
        <UsthadPortal
          instId={urlPortalParams.inst || canonicalInstId}
          preselectedUsthadId={urlPortalParams.usthad || undefined}
          onBackToLanding={() => setIsPortalSwitcherOpen(true)}
        />
      )}

      {activeView === "parent" && (
        <ParentPortal
          instId={urlPortalParams.inst || canonicalInstId}
          defaultMadrasaId={urlPortalParams.inst || canonicalInstId}
          requireCaptcha={requireParentCaptcha}
          onBackToLanding={() => setIsPortalSwitcherOpen(true)}
        />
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

      <ConfirmModal
        isOpen={Boolean(confirmOptions)}
        options={confirmOptions}
        onClose={() => setConfirmOptions(null)}
        lang="ml"
      />
    </ErrorBoundary>
  );
}

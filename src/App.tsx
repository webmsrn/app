/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Student,
  CentralUsthad,
  TarbiyahCycle,
  TombstoneEntry,
  StudentPinSourceType,
  SiblingSecurityMode,
  normalizeTarbiyahMadrasaId,
} from "./types";
import {
  HUB_KEYS,
  ClassDivisionEntry,
  runZeroGhostStartupMigration,
  getDeletedTombstones,
  appendTombstones,
  removeTombstoneForStudent,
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
  const [isCloudSyncPending, setIsCloudSyncPending] = useState<boolean>(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<string>("");
  const [isSamasthaModalOpen, setIsSamasthaModalOpen] = useState<boolean>(false);
  const [confirmOptions, setConfirmOptions] = useState<ConfirmDialogOptions | null>(null);
  const [appToast, setAppToast] = useState<{ text: string; type: "ok" | "err" } | null>(null);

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
        setMadrasaName(patch.madrasaName);
        localStorage.setItem(HUB_KEYS.MADRASA_NAME, patch.madrasaName);
      }
      if (patch.madrasaRegNo !== undefined) {
        setMadrasaRegNo(patch.madrasaRegNo);
        localStorage.setItem(HUB_KEYS.MADRASA_REG_NO, patch.madrasaRegNo);
      }
      if (patch.madrasaPlace !== undefined) {
        setMadrasaPlace(patch.madrasaPlace);
        localStorage.setItem(HUB_KEYS.MADRASA_PLACE, patch.madrasaPlace);
      }
      if (patch.madrasaWhatsapp !== undefined) {
        setMadrasaWhatsapp(patch.madrasaWhatsapp);
        localStorage.setItem(HUB_KEYS.MADRASA_PHONE, patch.madrasaWhatsapp);
      }
      if (patch.academicYear !== undefined) {
        setAcademicYear(patch.academicYear);
        localStorage.setItem(HUB_KEYS.ACADEMIC_YEAR, patch.academicYear);
      }
      if (patch.autoCalculateMeeladCategory !== undefined) {
        setAutoCalculateMeeladCategoryState(patch.autoCalculateMeeladCategory);
        setAutoMeeladCategorySetting(patch.autoCalculateMeeladCategory);
      }
      setIsCloudSyncPending(true);
      dispatchHubSyncEvent("app", "profile_updated");
    },
    []
  );

  // Students CRUD
  const persistStudents = useCallback((nextList: Student[]) => {
    setStudents(nextList);
    try {
      localStorage.setItem(HUB_KEYS.STUDENTS, JSON.stringify(nextList));
    } catch {}
    setIsCloudSyncPending(true);
    dispatchHubSyncEvent("app", "students_updated");
  }, []);

  const handleUpsertStudents = useCallback(
    (upserted: Student[]) => {
      upserted.forEach((s) => {
        if (s.id) removeTombstoneForStudent(s.id);
      });
      setDeletedStudentIds(getDeletedTombstones());
      const merged = mergeMasterStudents(students, upserted, getDeletedTombstones(), {
        autoCalculateMeeladCategory,
      });
      persistStudents(merged);
    },
    [students, autoCalculateMeeladCategory, persistStudents]
  );

  const handleDeleteStudent = useCallback(
    (studentId: string, permanent = false) => {
      if (permanent) {
        const nextTomb = appendTombstones([
          { studentId, deletedAt: new Date().toISOString(), deletedBy: "sadar" },
        ]);
        setDeletedStudentIds(nextTomb);
        persistStudents(students.filter((s) => s.id !== studentId));
      } else {
        persistStudents(
          students.map((s) => (s.id === studentId ? { ...s, isActive: false } : s))
        );
      }
    },
    [students, persistStudents]
  );

  const handleBulkDeleteStudents = useCallback(
    (studentIds: string[]) => {
      const idSet = new Set(studentIds);
      const nextTomb = appendTombstones(
        studentIds.map((studentId) => ({
          studentId,
          deletedAt: new Date().toISOString(),
          deletedBy: "sadar",
        }))
      );
      setDeletedStudentIds(nextTomb);
      persistStudents(students.filter((s) => !idSet.has(s.id)));
    },
    [students, persistStudents]
  );

  const handleRestoreStudent = useCallback(
    (studentId: string) => {
      removeTombstoneForStudent(studentId);
      setDeletedStudentIds(getDeletedTombstones());
      persistStudents(
        students.map((s) => (s.id === studentId ? { ...s, isActive: true } : s))
      );
    },
    [students, persistStudents]
  );

  const handleCleanDuplicatesAndPlaceholders = useCallback(() => {
    const res = cleanDuplicateAndPlaceholderStudents(students, true);
    persistStudents(res.cleaned);
    return {
      removedPlaceholders: res.removedPlaceholders,
      mergedDuplicates: res.mergedDuplicates,
    };
  }, [students, persistStudents]);

  const handleSaveUsthads = useCallback(
    (next: CentralUsthad[]) => {
      const saved = saveCentralUsthads(next, canonicalInstId);
      setUsthads(saved);
      setIsCloudSyncPending(true);
    },
    [canonicalInstId]
  );

  const handleUpdateClassDivisions = useCallback((nextMap: Record<string, ClassDivisionEntry[]>) => {
    setClassDivisionsMap(nextMap);
    try {
      localStorage.setItem(HUB_KEYS.CLASS_DIVISIONS_MAP, JSON.stringify(nextMap));
    } catch {}
    setIsCloudSyncPending(true);
  }, []);

  // --- MULTI-TENANT CLOUD PUSH & PULL VIA GAS BRIDGE ---
  const handlePushAllToSheet = useCallback(
    async (spreadsheetId: string, madrasaIdOverride?: string) => {
      const cfg = loadSheetsConfig();
      const targetId = madrasaIdOverride || canonicalInstId;
      const bridgeUrl = cfg?.bridgeUrl || sheetsConfig?.bridgeUrl || "";
      setIsCloudSyncing(true);
      try {
        let tarStore = migrateLegacyTarbiyahLocalStores(targetId, madrasaRegNo, madrasaName).store;
        if (tarStore.cycles.length === 0) tarStore = loadTarbiyahV2Store(targetId);
        // Best-effort remote pre-pull so live Parent/Usthad Tarbiyah marks aren't overwritten by Hub full push
        if (bridgeUrl && tarStore.cycles.length > 0) {
          try {
            const remoteSnap = await pullFullWorkspaceFromSheet(spreadsheetId, {
              bridgeUrl,
              madrasaId: targetId,
            });
            if (Array.isArray(remoteSnap?.cycles) && remoteSnap.cycles.length > 0) {
              const rMap = new Map(remoteSnap.cycles.map((rc) => [rc.id, rc]));
              const mergedCycles = tarStore.cycles.map((lc) => {
                const rc = rMap.get(lc.id);
                if (!rc) return lc;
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
                return { ...lc, records: mergedRecs };
              });
              tarStore = saveTarbiyahV2StoreLocally(targetId, {
                ...tarStore,
                cycles: mergedCycles,
              });
            }
          } catch {}
        }

        await pushFullWorkspaceToSheet(
          spreadsheetId,
          {
            meta: {
              madrasaName,
              madrasaRegNo,
              madrasaPlace,
              madrasaWhatsapp,
              academicYear,
              studentPinSource,
              siblingSecurityMode,
              autoCalculateMeeladCategory,
              classDivisionsMap,
              deletedStudentIds,
              deletedCycleIds: tarStore.deletedIds || [],
              activeCycleId: tarStore.activeCycleId || null,
              appsScriptBridgeUrl: bridgeUrl,
            },
            students,
            usthads,
            cycles: tarStore.cycles || [],
          },
          null,
          { madrasaId: targetId, bridgeUrl }
        );
        setIsCloudSyncPending(false);
        setLastSyncedTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        const latestCfg = loadSheetsConfig();
        if (latestCfg) setSheetsConfig(latestCfg);
      } finally {
        setIsCloudSyncing(false);
      }
    },
    [
      canonicalInstId,
      sheetsConfig?.bridgeUrl,
      madrasaName,
      madrasaRegNo,
      madrasaPlace,
      madrasaWhatsapp,
      academicYear,
      studentPinSource,
      siblingSecurityMode,
      autoCalculateMeeladCategory,
      classDivisionsMap,
      deletedStudentIds,
      students,
      usthads,
    ]
  );

  const handlePullAllFromSheet = useCallback(
    async (spreadsheetId: string, madrasaIdOverride?: string) => {
      const cfg = loadSheetsConfig();
      const targetId = madrasaIdOverride || canonicalInstId;
      const bridgeUrl = cfg?.bridgeUrl || sheetsConfig?.bridgeUrl || "";
      setIsCloudSyncing(true);
      try {
        const snap = await pullFullWorkspaceFromSheet(spreadsheetId, {
          bridgeUrl,
          madrasaId: targetId,
        });

        if (snap.meta.madrasaName !== undefined) {
          setMadrasaName(snap.meta.madrasaName);
          localStorage.setItem(HUB_KEYS.MADRASA_NAME, snap.meta.madrasaName);
        }
        if (snap.meta.madrasaRegNo !== undefined) {
          setMadrasaRegNo(snap.meta.madrasaRegNo);
          localStorage.setItem(HUB_KEYS.MADRASA_REG_NO, snap.meta.madrasaRegNo);
        }
        if (snap.meta.madrasaPlace !== undefined) {
          setMadrasaPlace(snap.meta.madrasaPlace);
          localStorage.setItem(HUB_KEYS.MADRASA_PLACE, snap.meta.madrasaPlace);
        }
        if (snap.meta.madrasaWhatsapp !== undefined) {
          setMadrasaWhatsapp(snap.meta.madrasaWhatsapp);
          localStorage.setItem(HUB_KEYS.MADRASA_PHONE, snap.meta.madrasaWhatsapp);
        }
        if (snap.meta.academicYear !== undefined) {
          setAcademicYear(snap.meta.academicYear);
          localStorage.setItem(HUB_KEYS.ACADEMIC_YEAR, snap.meta.academicYear);
        }
        if (snap.meta.studentPinSource) {
          setStudentPinSource(snap.meta.studentPinSource);
          localStorage.setItem("madrasa_student_pin_source", snap.meta.studentPinSource);
        }
        if (snap.meta.siblingSecurityMode) {
          setSiblingSecurityMode(snap.meta.siblingSecurityMode);
          localStorage.setItem("madrasa_sibling_security_mode", snap.meta.siblingSecurityMode);
        }
        if (snap.meta.classDivisionsMap) {
          setClassDivisionsMap(snap.meta.classDivisionsMap);
          localStorage.setItem(
            HUB_KEYS.CLASS_DIVISIONS_MAP,
            JSON.stringify(snap.meta.classDivisionsMap)
          );
        }

        const resolvedReg = snap.meta.madrasaRegNo ?? madrasaRegNo;
        const resolvedName = snap.meta.madrasaName ?? madrasaName;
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

        // Apply all pending two-way patches (Parent PIN reset, Usthad PIN approve/reject, student upsert, window overrides, 5-attempt lock alerts)
        const patched = applySheetPatchesToWorkspace({
          students: snap.students || [],
          usthads: snap.usthads || [],
          cycles: initialMergedCycles,
          patches: snap.patches || [],
          deletedStudentIds: snap.meta.deletedStudentIds || deletedStudentIds,
        });

        const finalStudents = patched.changedStudents
          ? mergeMasterStudents(snap.students || [], patched.students, snap.meta.deletedStudentIds || deletedStudentIds)
          : patched.students;

        setStudents(finalStudents);
        try {
          localStorage.setItem(HUB_KEYS.STUDENTS, JSON.stringify(finalStudents));
        } catch {}

        const nextUsthads = saveCentralUsthads(patched.usthads, targetId);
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

        setIsCloudSyncPending(false);
        setLastSyncedTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        dispatchHubSyncEvent("cloud_sync", "pulled");
      } finally {
        setIsCloudSyncing(false);
      }
    },
    [sheetsConfig?.bridgeUrl, canonicalInstId, deletedStudentIds]
  );

  // Auto-pull once when authenticated Sadar enters workspace or tarbiyah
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
  }, [sadarSession?.madrasaId]);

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

      saveSadarSession(session);
      setSadarSession(session);

      if (session.madrasaName) {
        setMadrasaName(session.madrasaName);
        localStorage.setItem(HUB_KEYS.MADRASA_NAME, session.madrasaName);
      }
      if (session.regNo !== undefined) {
        setMadrasaRegNo(session.regNo);
        localStorage.setItem(HUB_KEYS.MADRASA_REG_NO, session.regNo);
      }
      if (session.place !== undefined) {
        setMadrasaPlace(session.place);
        localStorage.setItem(HUB_KEYS.MADRASA_PLACE, session.place);
      }
      if (session.whatsapp !== undefined) {
        setMadrasaWhatsapp(session.whatsapp);
        localStorage.setItem(HUB_KEYS.MADRASA_PHONE, session.whatsapp);
      }
      if (session.academicYear) {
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
    [handlePullAllFromSheet, showAppToast]
  );

  const handleSadarLogout = useCallback(() => {
    clearSadarSession();
    setSadarSession(null);
    setActiveUsthadSession(null);
    localStorage.removeItem(HUB_KEYS.ACTIVE_USTHAD_SESSION);
    if (isDemoMode) {
      clearDemoRelatedStores();
      setDemoSandboxActive(false);
      setIsDemoMode(false);
    }
    navigateToView("parent");
    showAppToast("ലോഗൗട്ട് ചെയ്തു.");
  }, [isDemoMode, navigateToView, showAppToast]);

  const handleActivateDemo = useCallback(() => {
    clearDemoRelatedStores();
    seedDemoRelatedStores();
    setDemoSandboxActive(true);
    setDemoOptedOut(false);
    setIsDemoMode(true);
    setMadrasaName(
      localStorage.getItem(HUB_KEYS.MADRASA_NAME) || "ദാറുൽ ഹിദായ സമസ്ത മദ്റസ (ഡെമോ)"
    );
    setMadrasaRegNo("DEMO-4092");
    setStudents(runZeroGhostStartupMigration());
    setUsthads(loadCentralUsthads("demo-4092"));
    navigateToView("workspace");
  }, [navigateToView]);

  const handleStartFreshMadrasa = useCallback(() => {
    clearDemoRelatedStores();
    setDemoSandboxActive(false);
    setDemoOptedOut(true);
    setIsDemoMode(false);
    localStorage.removeItem(HUB_KEYS.STUDENTS);
    localStorage.removeItem(HUB_KEYS.CENTRAL_USTHADS);
    setStudents([]);
    setUsthads([]);
    showAppToast("പുതിയ മദ്റസ വർക്ക്‌സ്‌പേസ് സജ്ജമാക്കി!");
  }, [showAppToast]);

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
            setRequireParentCaptcha(req);
            localStorage.setItem("madrasa_require_parent_captcha", String(req));
            setIsCloudSyncPending(true);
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
            setStudentPinSource(src);
            localStorage.setItem("madrasa_student_pin_source", src);
            setIsCloudSyncPending(true);
          }}
          onUpdateSiblingSecurityMode={(mode) => {
            setSiblingSecurityMode(mode);
            localStorage.setItem("madrasa_sibling_security_mode", mode);
            setIsCloudSyncPending(true);
          }}
          onEnsureSnapshotPublished={async () => {
            const cfg = loadSheetsConfig();
            if (cfg?.spreadsheetId && cfg?.bridgeUrl) {
              await handlePushAllToSheet(cfg.spreadsheetId, canonicalInstId);
              return true;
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
            setStudentPinSource(src);
            try {
              localStorage.setItem("madrasa_student_pin_source", src);
            } catch {}
            setIsCloudSyncPending(true);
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

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from "react";
import type { User } from "firebase/auth";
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
  persistTarbiyahV2Store,
  mergeTarbiyahCyclesClient,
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
  initGoogleAuth,
  googleSignInForSheets,
  getSheetsAccessToken,
  googleLogout,
} from "./services/googleAuth";
import {
  GoogleSheetsConnectionConfig,
  loadSheetsConfig,
  saveSheetsConfig,
  pushFullWorkspaceToSheet,
  pullFullWorkspaceFromSheet,
} from "./services/googleSheetsDb";
import { ErrorBoundary } from "./ErrorBoundary";
import LandingPage from "./components/LandingPage";
import MadrasaCentralHub, { HubTab, MadrasaSectionKey } from "./components/MadrasaCentralHub";
import TarbiyahManager from "./components/TarbiyahManager";
import UsthadPortal from "./components/UsthadPortal";
import ParentPortal from "./components/ParentPortal";
import SamasthaCsvImporterModal from "./components/SamasthaCsvImporterModal";
import GoogleSheetsConfigModal from "./components/GoogleSheetsConfigModal";
import ConfirmModal, { ConfirmDialogOptions } from "./components/ConfirmModal";

type ActiveAppView = "landing" | "workspace" | "tarbiyah" | "usthad" | "parent";

function resolveInitialViewFromUrl(): ActiveAppView {
  if (typeof window === "undefined") return "landing";
  const sp = new URLSearchParams(window.location.search);
  const v = (sp.get("view") || "").trim().toLowerCase();
  if (v === "workspace" || v === "hub") return "workspace";
  if (v === "tarbiyah") return "tarbiyah";
  if (v === "usthad") return "usthad";
  if (v === "parent-portal" || v === "parent") return "parent";
  return "landing";
}

function syncUrlViewParam(view: ActiveAppView) {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (view === "landing") {
      url.searchParams.delete("view");
    } else if (view === "parent") {
      url.searchParams.set("view", "parent-portal");
    } else {
      url.searchParams.set("view", view);
    }
    const cfg = loadSheetsConfig();
    if (cfg?.spreadsheetId) url.searchParams.set("sheet", cfg.spreadsheetId);
    if (cfg?.bridgeUrl) url.searchParams.set("bridge", cfg.bridgeUrl);
    window.history.replaceState({}, "", url.toString());
  } catch {}
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveAppView>(() => resolveInitialViewFromUrl());
  const [hubInitialTab, setHubInitialTab] = useState<HubTab>("hub");
  const [hubFocusSection, setHubFocusSection] = useState<MadrasaSectionKey | undefined>(undefined);
  const [hubFocusNonce, setHubFocusNonce] = useState<number>(0);

  // Madrasa Profile State
  const [madrasaName, setMadrasaName] = useState<string>(
    () => localStorage.getItem(HUB_KEYS.MADRASA_NAME) || "സമസ്ത മദ്റസ"
  );
  const [madrasaRegNo, setMadrasaRegNo] = useState<string>(
    () => localStorage.getItem(HUB_KEYS.MADRASA_REG_NO) || ""
  );
  const [madrasaPlace, setMadrasaPlace] = useState<string>(
    () => localStorage.getItem(HUB_KEYS.MADRASA_PLACE) || ""
  );
  const [madrasaWhatsapp, setMadrasaWhatsapp] = useState<string>(
    () => localStorage.getItem(HUB_KEYS.MADRASA_PHONE) || ""
  );
  const [academicYear, setAcademicYear] = useState<string>(
    () => localStorage.getItem(HUB_KEYS.ACADEMIC_YEAR) || getDynamicAcademicYear()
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

  const canonicalInstId = useMemo(
    () => normalizeTarbiyahMadrasaId(madrasaRegNo, madrasaName, "default"),
    [madrasaRegNo, madrasaName]
  );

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
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => isDemoSandboxActive());

  // Google OAuth + Google Sheets State
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasAccessToken, setHasAccessToken] = useState<boolean>(() =>
    Boolean(getSheetsAccessToken())
  );
  const [sheetsConfig, setSheetsConfig] = useState<GoogleSheetsConnectionConfig | null>(() =>
    loadSheetsConfig()
  );
  const [isSheetsModalOpen, setIsSheetsModalOpen] = useState<boolean>(false);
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

  // Initialize Firebase Google Auth listener (strict in-memory OAuth token)
  useEffect(() => {
    const unsub = initGoogleAuth(
      (user, token) => {
        setGoogleUser(user);
        setHasAccessToken(Boolean(token));
      },
      () => {
        setGoogleUser(null);
        setHasAccessToken(false);
      }
    );
    return () => unsub();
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

  // --- GOOGLE SHEETS PUSH & PULL ---
  const handlePushAllToSheet = useCallback(
    async (spreadsheetId: string, token: string) => {
      setIsCloudSyncing(true);
      try {
        const tarStore = loadTarbiyahV2Store(canonicalInstId);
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
              appsScriptBridgeUrl: sheetsConfig?.bridgeUrl || "",
            },
            students,
            usthads,
            cycles: tarStore.cycles || [],
          },
          token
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
      sheetsConfig?.bridgeUrl,
      students,
      usthads,
    ]
  );

  const handlePullAllFromSheet = useCallback(
    async (spreadsheetId: string, token?: string | null) => {
      setIsCloudSyncing(true);
      try {
        const snap = await pullFullWorkspaceFromSheet(spreadsheetId, {
          accessToken: token,
          bridgeUrl: sheetsConfig?.bridgeUrl,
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

        // Merge any pending Patches_And_Requests (PIN reset approvals or usthad student edits)
        let mergedStudents = snap.students || [];
        if (snap.patches && snap.patches.length > 0) {
          const pinResetByStudent = new Map<string, any>();
          const usthadAddedStudents: Student[] = [];
          snap.patches.forEach((p) => {
            if (p.type === "pin_reset_request" && p.status === "pending" && p.targetId) {
              pinResetByStudent.set(p.targetId, p.payload);
            } else if (
              p.type === "usthad_patch" &&
              p.status === "pending" &&
              p.payload?.kind === "students_upsert" &&
              Array.isArray(p.payload.students)
            ) {
              usthadAddedStudents.push(...p.payload.students);
            }
          });
          if (usthadAddedStudents.length > 0) {
            mergedStudents = mergeMasterStudents(mergedStudents, usthadAddedStudents, []);
          }
          if (pinResetByStudent.size > 0) {
            mergedStudents = mergedStudents.map((st) => {
              const pr = pinResetByStudent.get(st.id);
              if (!pr) return st;
              return {
                ...st,
                pinResetRequest: {
                  newPin: String(pr.newPin || ""),
                  requestedAt: pr.requestedAt || new Date().toISOString(),
                  status: "pending" as const,
                },
              };
            });
          }
        }

        const nextInst = normalizeTarbiyahMadrasaId(
          snap.meta.madrasaRegNo || madrasaRegNo,
          snap.meta.madrasaName || madrasaName,
          "default"
        );

        setStudents(mergedStudents);
        localStorage.setItem(HUB_KEYS.STUDENTS, JSON.stringify(mergedStudents));

        const nextUsthads = saveCentralUsthads(snap.usthads || [], nextInst);
        setUsthads(nextUsthads);

        const localStore = loadTarbiyahV2Store(nextInst);
        const deletedIds = Array.from(
          new Set([...(localStore.deletedIds || []), ...(snap.meta.deletedCycleIds || [])])
        );
        const deletedSet = new Set(deletedIds);
        const cycleMap = new Map<string, TarbiyahCycle>();
        (localStore.cycles || []).forEach((c) => {
          if (c?.id && !deletedSet.has(c.id)) cycleMap.set(c.id, c);
        });
        (snap.cycles || []).forEach((c) => {
          if (!c?.id || deletedSet.has(c.id)) return;
          const prev = cycleMap.get(c.id);
          cycleMap.set(c.id, prev ? mergeTarbiyahCyclesClient(prev, c) : c);
        });
        const mergedCycles = Array.from(cycleMap.values());
        void persistTarbiyahV2Store({
          madrasaId: nextInst,
          store: {
            schemaVersion: 2,
            activeCycleId:
              snap.meta.activeCycleId || localStore.activeCycleId || mergedCycles[0]?.id || null,
            deletedIds,
            cycles: mergedCycles,
            updatedAt: new Date().toISOString(),
          },
          students: mergedStudents,
        });

        setIsCloudSyncPending(false);
        setLastSyncedTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        dispatchHubSyncEvent("google_sheets", "pulled");
      } finally {
        setIsCloudSyncing(false);
      }
    },
    [sheetsConfig?.bridgeUrl, madrasaRegNo, madrasaName]
  );

  // Auto-pull once on startup if ?sheet=... is in URL
  useEffect(() => {
    const cfg = loadSheetsConfig();
    if (cfg?.spreadsheetId && activeView === "workspace") {
      void handlePullAllFromSheet(cfg.spreadsheetId, getSheetsAccessToken()).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const triggerManualSyncToSheets = useCallback(() => {
    const cfg = loadSheetsConfig();
    const token = getSheetsAccessToken();
    if (!cfg?.spreadsheetId || !token) {
      setIsSheetsModalOpen(true);
      return;
    }
    setConfirmOptions({
      title: "Google Sheet-ലേക്ക് സേവ് ചെയ്യണോ?",
      message: `മദ്റസ പ്രൊഫൈൽ, ${students.length} വിദ്യാർത്ഥികൾ, ${usthads.length} ഉസ്താദുമാർ, തർബിയ്യത്ത് ടേമുകൾ എന്നിവ "${
        cfg.spreadsheetTitle || cfg.spreadsheetId
      }" എന്ന Google Sheet-ലേക്ക് അപ്ഡേറ്റ് ചെയ്യും.`,
      confirmText: "ഷീറ്റിലേക്ക് സേവ് ചെയ്യുക",
      cancelText: "വേണ്ട",
      type: "warning",
      icon: "upload",
      onConfirm: async () => {
        try {
          await handlePushAllToSheet(cfg.spreadsheetId, token);
          showAppToast("✅ എല്ലാ ഡാറ്റയും Google Sheet-ലേക്ക് സേവ് ചെയ്തു!");
        } catch (err: any) {
          showAppToast(err?.message || "Google Sheet സേവിംഗിൽ തടസ്സം.", "err");
        }
      },
    });
  }, [students.length, usthads.length, handlePushAllToSheet, showAppToast]);

  const triggerManualPullFromSheets = useCallback(() => {
    const cfg = loadSheetsConfig();
    if (!cfg?.spreadsheetId) {
      setIsSheetsModalOpen(true);
      return;
    }
    void handlePullAllFromSheet(cfg.spreadsheetId, getSheetsAccessToken())
      .then(() => showAppToast("✅ Google Sheet-ൽ നിന്നുള്ള പുതിയ ഡാറ്റ ലോഡ് ചെയ്തു!"))
      .catch((err: any) => showAppToast(err?.message || "ലോഡ് ചെയ്യാൻ കഴിഞ്ഞില്ല.", "err"));
  }, [handlePullAllFromSheet, showAppToast]);

  const handleRequireGoogleLogin = useCallback(async () => {
    try {
      const res = await googleSignInForSheets();
      setGoogleUser(res.user);
      setHasAccessToken(true);
      showAppToast(`✅ ${res.user.email || "Google Account"} ബന്ധിപ്പിച്ചു!`);
      setIsSheetsModalOpen(true);
    } catch (err: any) {
      showAppToast(err?.message || "Google Sign-In പരാജയപ്പെട്ടു.", "err");
    }
  }, [showAppToast]);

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

  return (
    <ErrorBoundary>
      {appToast && (
        <div className="fixed top-4 right-4 z-50 max-w-sm px-4 py-3 rounded-2xl shadow-xl text-xs font-extrabold text-white bg-slate-900 border border-slate-700">
          <span className={appToast.type === "err" ? "text-rose-300" : "text-emerald-300"}>
            {appToast.text}
          </span>
        </div>
      )}

      {activeView === "landing" && (
        <LandingPage
          madrasaName={madrasaName}
          studentsCount={students.filter((s) => s.isActive !== false).length}
          usthadsCount={usthads.filter((u) => u.isActive !== false).length}
          sheetsConnected={Boolean(sheetsConfig?.spreadsheetId)}
          sheetsTitle={sheetsConfig?.spreadsheetTitle}
          isGoogleSignedIn={Boolean(googleUser && hasAccessToken)}
          googleEmail={googleUser?.email}
          onOpenCentralHub={() => navigateToView("workspace")}
          onOpenTarbiyahManager={() => navigateToView("tarbiyah")}
          onOpenUsthadPortal={() => navigateToView("usthad")}
          onOpenParentPortal={() => navigateToView("parent")}
          onOpenSheetsConfig={() => setIsSheetsModalOpen(true)}
          onOpenDemoMode={handleActivateDemo}
        />
      )}

      {activeView === "workspace" && (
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
          isCloudSyncing={isCloudSyncing}
          isCloudSyncPending={isCloudSyncPending}
          onRetryCloudSync={triggerManualSyncToSheets}
          lastSyncedTime={lastSyncedTime}
          onBackToLanding={() => navigateToView("landing")}
          onLaunchSuite={(suite) => {
            if (suite === "tarbiyah") navigateToView("tarbiyah");
          }}
          onOpenSheetsConfig={() => setIsSheetsModalOpen(true)}
          onOpenUsthadPortal={() => navigateToView("usthad")}
          onOpenParentPortal={() => navigateToView("parent")}
          sheetsConnected={Boolean(sheetsConfig?.spreadsheetId)}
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
            const token = getSheetsAccessToken();
            if (cfg?.spreadsheetId && token) {
              await handlePushAllToSheet(cfg.spreadsheetId, token);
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
          isSadarAuthenticated={Boolean(googleUser && hasAccessToken)}
          onRequireGoogleLogin={() => void handleRequireGoogleLogin()}
          initialTab={hubInitialTab}
          focusSection={hubFocusSection}
          focusNonce={hubFocusNonce}
          isDemoMode={isDemoMode}
          onStartFreshMadrasa={handleStartFreshMadrasa}
          onSadarLogout={() => {
            void googleLogout();
            setGoogleUser(null);
            setHasAccessToken(false);
          }}
        />
      )}

      {activeView === "tarbiyah" && (
        <TarbiyahManager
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
          onBackToLanding={() => navigateToView("landing")}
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
            localStorage.setItem("madrasa_student_pin_source", src);
          }}
        />
      )}

      {activeView === "usthad" && (
        <UsthadPortal
          instId={canonicalInstId}
          onBackToLanding={() => navigateToView("landing")}
        />
      )}

      {activeView === "parent" && (
        <ParentPortal
          instId={canonicalInstId}
          defaultMadrasaId={canonicalInstId}
          onBackToLanding={() => navigateToView("landing")}
        />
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

      {/* GOOGLE SHEETS DATABASE CONNECTION MODAL */}
      <GoogleSheetsConfigModal
        isOpen={isSheetsModalOpen}
        onClose={() => setIsSheetsModalOpen(false)}
        currentUser={googleUser}
        hasAccessToken={hasAccessToken}
        madrasaName={madrasaName}
        onTokenAcquired={(user) => {
          setGoogleUser(user);
          setHasAccessToken(true);
        }}
        onSignedOut={() => {
          setGoogleUser(null);
          setHasAccessToken(false);
        }}
        onSheetConnected={(cfg) => {
          setSheetsConfig(cfg);
          saveSheetsConfig(cfg);
          syncUrlViewParam(activeView);
        }}
        onPushAllToSheet={handlePushAllToSheet}
        onPullAllFromSheet={handlePullAllFromSheet}
        lang="ml"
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

function pNowIso() {
  return new Date().toISOString();
}

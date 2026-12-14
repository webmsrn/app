import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ListChecks,
  Plus,
  Save,
  Settings,
  X,
} from "lucide-react";
import {
  CentralUsthad,
  Student,
  StudentPinSourceType,
  TarbiyahCycle,
  TombstoneEntry,
  buildDefaultClasses1To12,
  normalizeTarbiyahMadrasaId,
} from "../types";
import {
  applySheetPatchesToWorkspace,
  loadSheetsConfig,
  migrateLegacyTarbiyahCyclesFromSheet,
  pullFullWorkspaceFromSheet,
  pushTarbiyahAllToSheet,
} from "../services/googleSheetsDb";
import {
  ClassDivisionEntry,
  dispatchHubSyncEvent,
  getDeletedTombstones,
  loadCentralUsthads,
  mergeMasterStudents,
  reconcileTarbiyahWithMasterStudents,
  sanitizeStudentRecord,
} from "../utils/centralHubSync";
import {
  DEFAULT_CYCLE_NAMES,
  DEFAULT_TARBIYAH_QUESTIONS,
  cloneTarbiyahQuestions,
  stampTarbiyahClassRanksInCycle,
} from "../utils/tarbiyahEngine";
import {
  TarbiyahV2Store,
  loadTarbiyahV2Store,
  mergeTarbiyahCyclesClient,
  migrateLegacyTarbiyahLocalStores,
  persistTarbiyahV2Store,
  purgeLegacyTarbiyahStorageAndCloud,
  saveTarbiyahV2StoreLocally,
} from "../utils/tarbiyahStore";
import { renderQuestionInputWidget } from "./tarbiyah/TarbiyahWidgets";
import TermCardHub from "./tarbiyah/TermCardHub";
import TermWizardModal from "./tarbiyah/TermWizardModal";
import SadarEntryTab from "./tarbiyah/SadarEntryTab";
import { SavingButtonContent } from "./SavingProgressLabel";
import SadarRemindersStaffTab from "./tarbiyah/SadarRemindersStaffTab";
import SadarRanksPublishTab from "./tarbiyah/SadarRanksPublishTab";
import SadarQuestionsTab from "./tarbiyah/SadarQuestionsTab";
import SadarSettingsTab from "./tarbiyah/SadarSettingsTab";
import ConfirmModal, { ConfirmDialogOptions } from "./ConfirmModal";
import SamasthaCsvImporterModal from "./SamasthaCsvImporterModal";
import QuickStudentAddSheet from "./QuickStudentAddSheet";
import TarbiyahSaveErrorModal from "./tarbiyah/TarbiyahSaveErrorModal";
import { validateTarbiyahCycleDeadlines, TarbiyahValidationError } from "../utils/tarbiyahValidation";
import { computeTarbiyahCycleDiffs } from "../utils/tarbiyahDiff";

export { DEFAULT_CYCLE_NAMES, DEFAULT_TARBIYAH_QUESTIONS, renderQuestionInputWidget };

interface TarbiyahManagerProps {
  madrasaId?: string;
  madrasaName: string;
  madrasaRegNo?: string;
  madrasaPlace?: string;
  madrasaPhone?: string;
  workspaceStudents: Student[];
  usthads?: CentralUsthad[];
  activeUsthadSession?: CentralUsthad | null;
  deletedStudentIds?: TombstoneEntry[];
  classDivisionsMap?: Record<string, ClassDivisionEntry[]>;
  autoCalculateMeeladCategory?: boolean;
  onBackToWorkspace: () => void;
  onBackToLanding: () => void;
  onOpenParentPortal?: () => void;
  onOpenPublicPortal?: () => void;
  onImportStudents?: (students: Student[]) => void;
  onUpdateWorkspaceStudents?: (students: Student[]) => void;
  onUpsertStudents?: (upserted: Student[]) => void;
  onSaveUsthads?: (usthads: CentralUsthad[]) => void;
  onUsthadSessionChange?: (session: CentralUsthad | null) => void;
  onUpdateClassDivisions?: (nextMap: Record<string, ClassDivisionEntry[]>) => void;
  onOpenCentralHub?: (target?: {
    tab?: "hub" | "madrasa";
    section?: "profile" | "divisions" | "security" | "teams" | "meelad";
  }) => void;
  studentPinSource?: StudentPinSourceType;
  onSyncStudentPinSource?: (nextPinSource: StudentPinSourceType) => void | Promise<void>;
}

type WorkspaceTab = "entry" | "reminders" | "ranks" | "questions" | "settings";

export default function TarbiyahManager({
  madrasaId,
  madrasaName,
  madrasaRegNo,
  madrasaPlace,
  workspaceStudents,
  usthads = [],
  activeUsthadSession = null,
  deletedStudentIds = [],
  classDivisionsMap = {},
  autoCalculateMeeladCategory = true,
  onBackToWorkspace,
  onImportStudents,
  onUpsertStudents,
  onUpdateClassDivisions,
  studentPinSource = "dob",
  onSyncStudentPinSource,
}: TarbiyahManagerProps) {
  const canonicalId = useMemo(
    () =>
      madrasaId && madrasaId.trim()
        ? madrasaId.trim()
        : normalizeTarbiyahMadrasaId(madrasaRegNo, madrasaName, "default"),
    [madrasaId, madrasaRegNo, madrasaName]
  );

  const [store, setStore] = useState<TarbiyahV2Store>(() => loadTarbiyahV2Store(canonicalId));
  const [viewMode, setViewMode] = useState<"hub" | "workspace">("hub");
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("entry");
  const [ranksInitialMode, setRanksInitialMode] = useState<"cycle_ranks" | "master_summary">("cycle_ranks");

  const [wizardOpen, setWizardOpen] = useState(false);
  const [cloneSource, setCloneSource] = useState<TarbiyahCycle | null>(null);
  const [editDraftSource, setEditDraftSource] = useState<TarbiyahCycle | null>(null);
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [pendingServerSync, setPendingServerSync] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`madrasa_tarbiyah_pending_sync_${canonicalId}`) === "1";
    } catch {
      return false;
    }
  });
  const setTarbiyahPendingSyncFlag = (pending: boolean) => {
    setPendingServerSync(pending);
    try {
      if (pending) {
        localStorage.setItem(`madrasa_tarbiyah_pending_sync_${canonicalId}`, "1");
      } else {
        localStorage.removeItem(`madrasa_tarbiyah_pending_sync_${canonicalId}`);
      }
      window.dispatchEvent(new CustomEvent("madrasa_pending_sync_updated", { detail: { source: "tarbiyah", pending } }));
    } catch {}
  };
  const [highlightedCycleId, setHighlightedCycleId] = useState<string | null>(null);
  const [hubFeedback, setHubFeedback] = useState<{ title: string; subtitle: string } | null>(null);
  const [confirmOptions, setConfirmOptions] = useState<ConfirmDialogOptions | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [validationErrors, setValidationErrors] = useState<TarbiyahValidationError[]>([]);
  const [serverErrorModalText, setServerErrorModalText] = useState<string | null>(null);
  const [isErrorModalOpen, setIsErrorModalOpen] = useState(false);
  const [focusedFieldId, setFocusedFieldId] = useState<string | null>(null);
  const [workspaceConfirmOpen, setWorkspaceConfirmOpen] = useState(false);
  const baselineCycleRef = useRef<TarbiyahCycle | null>(null);
  const hydratedRef = useRef(false);
  const focusTimerRef = useRef<number | null>(null);
  const hasUnsavedRef = useRef<boolean>(false);
  hasUnsavedRef.current = hasUnsaved;

  const [themeDark, setThemeDark] = useState<boolean>(() => {
    try {
      return document.documentElement.classList.contains("dark");
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const syncTheme = () => {
      try {
        setThemeDark(document.documentElement.classList.contains("dark"));
      } catch {}
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    try {
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    } catch {}
    window.addEventListener("storage", syncTheme);
    return () => {
      observer.disconnect();
      window.removeEventListener("storage", syncTheme);
    };
  }, []);

  const effectiveUsthads = useMemo(
    () => (usthads && usthads.length > 0 ? usthads : loadCentralUsthads(canonicalId)),
    [usthads, canonicalId]
  );

  const availableClasses = useMemo(() => {
    const extra = [
      ...Object.keys(classDivisionsMap || {}),
      ...workspaceStudents.filter((s) => s && s.isActive !== false).map((s) => s.classLevel),
    ];
    return buildDefaultClasses1To12(extra);
  }, [classDivisionsMap, workspaceStudents]);

  const activeCycle = useMemo(() => {
    if (!store.cycles.length) return null;
    return store.cycles.find((c) => c.id === store.activeCycleId) || store.cycles[0];
  }, [store]);

  // Sync baseline snapshot whenever viewing a workspace cycle or after saving
  useEffect(() => {
    if (viewMode === "workspace" && activeCycle) {
      if (!baselineCycleRef.current || baselineCycleRef.current.id !== activeCycle.id) {
        baselineCycleRef.current = JSON.parse(JSON.stringify(activeCycle));
      }
    }
  }, [viewMode, activeCycle]);

  const workspaceDiffs = useMemo(() => {
    if (!activeCycle || !baselineCycleRef.current || baselineCycleRef.current.id !== activeCycle.id) {
      return [];
    }
    return computeTarbiyahCycleDiffs(baselineCycleRef.current, activeCycle);
  }, [activeCycle]);

  // Specific list of modified areas to highlight in the sticky save bar
  const modifiedFieldLabels = useMemo<string[]>(() => {
    if (workspaceDiffs.length > 0) {
      return Array.from(new Set(workspaceDiffs.map((d) => d.labelMl)));
    }
    return hasUnsaved ? ["പുതിയ മാറ്റങ്ങൾ"] : [];
  }, [workspaceDiffs, hasUnsaved]);

  // Clean-slate legacy purge + Google Sheets sync pull on mount
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      await purgeLegacyTarbiyahStorageAndCloud();
      if (!mounted) return;
      const localMig = migrateLegacyTarbiyahLocalStores(canonicalId, madrasaRegNo, madrasaName);
      const localAfterPurge = localMig.store;

      // Reconcile local records against master students + tombstones
      const tombstoneMap = new Map<string, TombstoneEntry>();
      [...getDeletedTombstones(), ...(deletedStudentIds || [])].forEach((d) => {
        if (d && d.studentId) tombstoneMap.set(d.studentId, d);
      });
      const mergedTombstones = Array.from(tombstoneMap.values());

      const reconciledCycles = localAfterPurge.cycles.map((c) => {
        const res = reconcileTarbiyahWithMasterStudents(
          c.records || {},
          workspaceStudents,
          mergedTombstones,
          c.parentPinSource || studentPinSource
        );
        return res.changed
          ? { ...c, records: res.nextRecords, updatedAt: new Date().toISOString() }
          : c;
      });

      const nextStore: TarbiyahV2Store = {
        ...localAfterPurge,
        cycles: reconciledCycles,
      };
      setStore(saveTarbiyahV2StoreLocally(canonicalId, nextStore));

      // Pull from connected Google Sheet if configured (and rescue any orphaned cycles under regNo/name)
      const sheetsCfg = loadSheetsConfig();
      if (sheetsCfg?.spreadsheetId && sheetsCfg?.bridgeUrl && !hydratedRef.current) {
        hydratedRef.current = true;
        try {
          const [snap, rescuedCloud] = await Promise.all([
            pullFullWorkspaceFromSheet(sheetsCfg.spreadsheetId, {
              bridgeUrl: sheetsCfg.bridgeUrl,
              madrasaId: canonicalId,
            }),
            migrateLegacyTarbiyahCyclesFromSheet(sheetsCfg.spreadsheetId, {
              canonicalMadrasaId: canonicalId,
              regNo: madrasaRegNo,
              madrasaName,
              bridgeUrl: sheetsCfg.bridgeUrl,
            }),
          ]);
          const patched = applySheetPatchesToWorkspace({
            students: snap.students || workspaceStudents,
            usthads: snap.usthads || [],
            cycles: [...(snap.cycles || []), ...rescuedCloud],
            patches: snap.patches || [],
            deletedStudentIds,
          });
          if (mounted) {
            let finalStoreCycles: TarbiyahCycle[] = [];
            setStore((prev) => {
              const deletedIdsSet = new Set([...prev.deletedIds, ...(snap.meta.deletedCycleIds || [])]);
              const byId = new Map<string, TarbiyahCycle>();
              prev.cycles.forEach((c) => {
                if (!deletedIdsSet.has(c.id)) byId.set(c.id, c);
              });
              patched.cycles.forEach((srvC) => {
                if (!srvC?.id || deletedIdsSet.has(srvC.id)) return;
                const locC = byId.get(srvC.id);
                byId.set(srvC.id, locC ? mergeTarbiyahCyclesClient(locC, srvC) : srvC);
              });
              finalStoreCycles = Array.from(byId.values());
              return saveTarbiyahV2StoreLocally(canonicalId, {
                schemaVersion: 2,
                activeCycleId: prev.activeCycleId || snap.meta.activeCycleId || finalStoreCycles[0]?.id || null,
                cycles: finalStoreCycles,
                deletedIds: Array.from(deletedIdsSet),
                updatedAt: new Date().toISOString(),
              });
            });

            if (
              (localMig.migratedCount > 0 || rescuedCloud.length > 0) &&
              finalStoreCycles.length > 0
            ) {
              await pushTarbiyahAllToSheet(
                sheetsCfg.spreadsheetId,
                finalStoreCycles,
                snap.students?.length ? snap.students : workspaceStudents,
                null,
                { bridgeUrl: sheetsCfg.bridgeUrl, madrasaId: canonicalId }
              ).catch(() => {});
            }
          }
        } catch {}
      }
    };
    void init();
    return () => {
      mounted = false;
    };
  }, [canonicalId, workspaceStudents, deletedStudentIds]);

  // Live merge incoming Tarbiyah marks from Usthad/Parent Hub sync without overwriting unsaved Sadar edits
  useEffect(() => {
    const onHubSync = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.type !== "tarbiyah_updated" && e.type !== "tarbiyah-hub-updated") return;
      const freshLocal = loadTarbiyahV2Store(canonicalId);
      setStore((prev) => {
        const deletedSet = new Set([...prev.deletedIds, ...(freshLocal.deletedIds || [])]);
        const byId = new Map<string, TarbiyahCycle>();
        prev.cycles.forEach((c) => {
          if (!deletedSet.has(c.id)) byId.set(c.id, c);
        });
        freshLocal.cycles.forEach((inc) => {
          if (!inc?.id || deletedSet.has(inc.id)) return;
          const cur = byId.get(inc.id);
          byId.set(inc.id, cur ? mergeTarbiyahCyclesClient(cur, inc) : inc);
        });
        const nextCycles = Array.from(byId.values());
        if (!hasUnsavedRef.current && baselineCycleRef.current) {
          const matched = nextCycles.find((c) => c.id === baselineCycleRef.current?.id);
          if (matched) {
            baselineCycleRef.current = JSON.parse(JSON.stringify(matched));
          }
        }
        return {
          ...prev,
          cycles: nextCycles,
          deletedIds: Array.from(deletedSet),
          updatedAt: new Date().toISOString(),
        };
      });
    };
    window.addEventListener("madrasa_hub_sync", onHubSync);
    window.addEventListener("tarbiyah-hub-updated", onHubSync);
    return () => {
      window.removeEventListener("madrasa_hub_sync", onHubSync);
      window.removeEventListener("tarbiyah-hub-updated", onHubSync);
    };
  }, [canonicalId]);

  const handleOpenWorkspace = (cycleId: string, initialTab: WorkspaceTab = "entry") => {
    setHubFeedback(null);
    setHighlightedCycleId(null);
    setStore((prev) => saveTarbiyahV2StoreLocally(canonicalId, { ...prev, activeCycleId: cycleId }));
    setRanksInitialMode("cycle_ranks");
    setWorkspaceTab(initialTab);
    setViewMode("workspace");
  };

  const handleEditCycleFromHub = (targetCycle: TarbiyahCycle) => {
    setHubFeedback(null);
    setCloneSource(null);
    setEditDraftSource(targetCycle);
    setWizardOpen(true);
  };

  const handleCreateCycle = async (
    newCycle: TarbiyahCycle,
    options?: { openWorkspace?: boolean; replaceId?: string }
  ): Promise<boolean> => {
    const val = validateTarbiyahCycleDeadlines(newCycle, {
      requireQuestions: newCycle.status !== "draft",
    });
    if (!val.isValid) {
      setValidationErrors(val.errors);
      setServerErrorModalText(null);
      setIsErrorModalOpen(true);
      return false;
    }

    const existsReplace = Boolean(
      options?.replaceId && store.cycles.some((c) => c.id === options.replaceId)
    );
    const nextCycles = existsReplace
      ? store.cycles.map((c) => (c.id === options!.replaceId ? newCycle : c))
      : [...store.cycles, newCycle];
    const nextStore: TarbiyahV2Store = {
      ...store,
      activeCycleId: newCycle.id,
      cycles: nextCycles,
      updatedAt: new Date().toISOString(),
    };
    setSaving(true);
    const res = await persistTarbiyahV2Store({
      madrasaId: canonicalId,
      store: nextStore,
      cycleToCloud: newCycle,
      students: workspaceStudents,
    });
    setStore(res.saved);
    setSaving(false);
    if (!res.success) {
      setTarbiyahPendingSyncFlag(true);
      setValidationErrors([]);
      setServerErrorModalText(res.error || "സെർവറിലേക്ക് സേവ് ചെയ്യുന്നതിൽ പിശക് സംഭവിച്ചു");
      setIsErrorModalOpen(true);
      return false;
    }
    setTarbiyahPendingSyncFlag(false);
    setHasUnsaved(false);
    baselineCycleRef.current = newCycle ? JSON.parse(JSON.stringify(newCycle)) : null;
    if (newCycle.parentPinSource && newCycle.parentPinSource !== studentPinSource) {
      void onSyncStudentPinSource?.(newCycle.parentPinSource);
    }
    setViewMode("hub");
    setHighlightedCycleId(newCycle.id);

    if (newCycle.status === "draft") {
      setHubFeedback({
        title: "തർബിയ്യത്ത് ഡ്രാഫ്റ്റായി സേവ് ചെയ്തു",
        subtitle: `"${newCycle.title}" ടേം ഹബ്ബിൽ സേവ് ചെയ്തിട്ടുണ്ട്. 'ഡ്രാഫ്റ്റ് തുടരുക' അല്ലെങ്കിൽ 'എഡിറ്റ്' വഴി പൂർത്തിയാക്കാം.`,
      });
    } else if (existsReplace) {
      setHubFeedback({
        title: "തർബിയ്യത്ത് മാറ്റങ്ങൾ വിജയകരമായി സേവ് ചെയ്തു",
        subtitle: `"${newCycle.title}" അപ്‌ഡേറ്റ് ചെയ്ത് ടേം ഹബ്ബിൽ ചേർത്തു. താഴെയുള്ള കാർഡിൽ തുറക്കാനോ വീണ്ടും എഡിറ്റ് ചെയ്യാനോ കഴിയും.`,
      });
    } else {
      setHubFeedback({
        title: "തർബിയ്യത്ത് പ്രോഗ്രാം വിജയകരമായി പ്രസിദ്ധീകരിച്ചു",
        subtitle: `"${newCycle.title}" ടേം ഹബ്ബിൽ സജീവമായി ചേർത്തു. താഴെയുള്ള കാർഡിൽ 'തുറക്കുക' അല്ലെങ്കിൽ 'എഡിറ്റ്' ഉപയോഗിക്കാം.`,
      });
    }
    return true;
  };

  const handleUpdateActiveCycle = (updater: (prev: TarbiyahCycle) => TarbiyahCycle) => {
    if (!activeCycle) return;
    setStore((prev) => {
      const nextCycles = prev.cycles.map((c) => (c.id === activeCycle.id ? updater(c) : c));
      const updated = saveTarbiyahV2StoreLocally(canonicalId, {
        ...prev,
        cycles: nextCycles,
      });
      return updated;
    });
    setHasUnsaved(true);
  };

  const executeSaveAll = async (): Promise<boolean> => {
    const stampedActiveCycle = activeCycle ? stampTarbiyahClassRanksInCycle(activeCycle) : null;
    if (stampedActiveCycle) {
      const val = validateTarbiyahCycleDeadlines(stampedActiveCycle, {
        requireQuestions: stampedActiveCycle.status !== "draft",
      });
      if (!val.isValid) {
        setWorkspaceConfirmOpen(false);
        setValidationErrors(val.errors);
        setServerErrorModalText(null);
        setIsErrorModalOpen(true);
        return false;
      }
    }

    const storeToPersist: TarbiyahV2Store = stampedActiveCycle
      ? {
          ...store,
          cycles: store.cycles.map((c) => (c.id === stampedActiveCycle.id ? stampedActiveCycle : c)),
          updatedAt: new Date().toISOString(),
        }
      : store;

    setSaving(true);
    const res = await persistTarbiyahV2Store({
      madrasaId: canonicalId,
      store: storeToPersist,
      cycleToCloud: stampedActiveCycle,
      students: workspaceStudents,
    });
    setStore(res.saved);
    setSaving(false);

    if (!res.success) {
      setTarbiyahPendingSyncFlag(true);
      setWorkspaceConfirmOpen(false);
      setValidationErrors([]);
      setServerErrorModalText(res.error || "സെർവറിലേക്ക് സേവ് ചെയ്യുന്നതിൽ പിശക് സംഭവിച്ചു");
      setIsErrorModalOpen(true);
      return false;
    } else {
      const savedTarget =
        (stampedActiveCycle && res.saved.cycles.find((c) => c.id === stampedActiveCycle.id)) ||
        stampedActiveCycle;
      baselineCycleRef.current = savedTarget ? JSON.parse(JSON.stringify(savedTarget)) : null;
      if (savedTarget?.parentPinSource && savedTarget.parentPinSource !== studentPinSource) {
        void onSyncStudentPinSource?.(savedTarget.parentPinSource);
      }
      setTarbiyahPendingSyncFlag(false);
      setHasUnsaved(false);
      setWorkspaceConfirmOpen(false);
      setSaveFeedback("സേവ് ചെയ്തു");
      setTimeout(() => setSaveFeedback(null), 2200);
      return true;
    }
  };

  const handleRequestSaveAll = () => {
    if (activeCycle) {
      const val = validateTarbiyahCycleDeadlines(activeCycle, {
        requireQuestions: activeCycle.status !== "draft",
      });
      if (!val.isValid) {
        setValidationErrors(val.errors);
        setServerErrorModalText(null);
        setIsErrorModalOpen(true);
        return;
      }
    }
    const cfg = loadSheetsConfig();
    const hasSheetsToken = Boolean(cfg?.spreadsheetId && cfg?.bridgeUrl);
    const hasStructuralDiffs =
      hasSheetsToken ||
      workspaceDiffs.some((d) => d.category !== "entries") ||
      ((workspaceTab === "settings" || workspaceTab === "questions") && workspaceDiffs.length > 0);
    if (hasStructuralDiffs) {
      setWorkspaceConfirmOpen(true);
      return;
    }
    void executeSaveAll();
  };

  const handleJumpToValidationError = (err: TarbiyahValidationError) => {
    setViewMode("workspace");
    setWorkspaceTab(err.workspaceTab);
    setFocusedFieldId(err.targetId);
    if (focusTimerRef.current) window.clearTimeout(focusTimerRef.current);
    window.setTimeout(() => {
      try {
        document.getElementById(err.targetId)?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      } catch {}
    }, 150);
    focusTimerRef.current = window.setTimeout(() => {
      setFocusedFieldId(null);
    }, 2800);
  };

  const handleArchiveToggle = async (targetCycle: TarbiyahCycle) => {
    const nextArchived = !targetCycle.isArchived;
    const updatedCycle: TarbiyahCycle = {
      ...targetCycle,
      isArchived: nextArchived,
      status: nextArchived ? "archived" : "active",
      updatedAt: new Date().toISOString(),
    };
    const nextStore: TarbiyahV2Store = {
      ...store,
      cycles: store.cycles.map((c) => (c.id === targetCycle.id ? updatedCycle : c)),
    };
    setSaving(true);
    const res = await persistTarbiyahV2Store({
      madrasaId: canonicalId,
      store: nextStore,
      cycleToCloud: updatedCycle,
      students: workspaceStudents,
    });
    setStore(res.saved);
    setSaving(false);
    if (!res.success) {
      setTarbiyahPendingSyncFlag(true);
      setValidationErrors([]);
      setServerErrorModalText(res.error || "സെർവറിലേക്ക് സേവ് ചെയ്യുന്നതിൽ പിശക് സംഭവിച്ചു");
      setIsErrorModalOpen(true);
      return;
    }
    setTarbiyahPendingSyncFlag(false);
    setHasUnsaved(false);
  };

  const executeDeleteCycle = async (targetCycle: TarbiyahCycle) => {
    const remaining = store.cycles.filter((c) => c.id !== targetCycle.id);
    const nextStore: TarbiyahV2Store = {
      ...store,
      activeCycleId: remaining[0]?.id || null,
      cycles: remaining,
      deletedIds: Array.from(new Set([...store.deletedIds, targetCycle.id])).slice(-200),
      updatedAt: new Date().toISOString(),
    };
    setSaving(true);
    const res = await persistTarbiyahV2Store({
      madrasaId: canonicalId,
      store: nextStore,
      deletedCycleId: targetCycle.id,
      students: workspaceStudents,
    });
    setStore(res.saved);
    setSaving(false);
    if (!res.success) {
      setTarbiyahPendingSyncFlag(true);
      setValidationErrors([]);
      setServerErrorModalText(res.error || "സെർവറിലേക്ക് സേവ് ചെയ്യുന്നതിൽ പിശക് സംഭവിച്ചു");
      setIsErrorModalOpen(true);
    } else {
      setTarbiyahPendingSyncFlag(false);
    }
    setHasUnsaved(false);
    setViewMode("hub");
  };

  useEffect(() => {
    const onOnlineRetry = async () => {
      if (!pendingServerSync) return;
      const stamped = activeCycle ? stampTarbiyahClassRanksInCycle(activeCycle) : null;
      const storeToPersist: TarbiyahV2Store = stamped
        ? {
            ...store,
            cycles: store.cycles.map((c) => (c.id === stamped.id ? stamped : c)),
            updatedAt: new Date().toISOString(),
          }
        : store;
      const res = await persistTarbiyahV2Store({
        madrasaId: canonicalId,
        store: storeToPersist,
        cycleToCloud: stamped,
        students: workspaceStudents,
      });
      setStore(res.saved);
      if (res.success) {
        setTarbiyahPendingSyncFlag(false);
        setHasUnsaved(false);
      }
    };
    window.addEventListener("online", onOnlineRetry);
    return () => window.removeEventListener("online", onOnlineRetry);
  }, [pendingServerSync, canonicalId, store, activeCycle]);

  const handleRequestDeleteFromHub = (targetCycle: TarbiyahCycle) => {
    setConfirmOptions({
      title: "തർബിയ്യത്ത് ടേം ഡിലീറ്റ് ചെയ്യണോ?",
      message: `"${targetCycle.title}" എന്ന ടേമും അതിലെ മുഴുവൻ മാർക്കുകളും ശാശ്വതമായി നീക്കം ചെയ്യപ്പെടും.`,
      confirmText: "അതെ, ഡിലീറ്റ് ചെയ്യുക",
      cancelText: "റദ്ദാക്കുക",
      type: "danger",
      icon: "trash",
      onConfirm: () => {
        setConfirmOptions(null);
        void executeDeleteCycle(targetCycle);
      },
    });
  };

  const handleUpsertStudentPin = (st: Student, customPin: string) => {
    const updatedStudent = sanitizeStudentRecord({
      ...st,
      customPin: customPin || undefined,
      accessPin: customPin || undefined,
      updatedAt: new Date().toISOString(),
    });
    if (onUpsertStudents) {
      onUpsertStudents([updatedStudent]);
    } else {
      const next = mergeMasterStudents(workspaceStudents, [updatedStudent], getDeletedTombstones());
      try { localStorage.setItem("madrasa_students", JSON.stringify(next)); } catch {}
      dispatchHubSyncEvent("tarbiyah", "students_updated");
    }
  };

  const handleDuplicate = (source: TarbiyahCycle) => {
    setCloneSource({
      ...source,
      questions: cloneTarbiyahQuestions(source.questions || DEFAULT_TARBIYAH_QUESTIONS),
    });
    setWizardOpen(true);
  };

  const handleOpenMasterSummary = () => {
    if (!store.cycles.length) return;
    setRanksInitialMode("master_summary");
    setWorkspaceTab("ranks");
    setViewMode("workspace");
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-24">
      {/* Compact Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 print:hidden">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-[60px] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => (viewMode === "workspace" ? setViewMode("hub") : onBackToWorkspace())}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-bold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{viewMode === "workspace" ? "ടേമുകൾ" : "തിരികെ"}</span>
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black truncate">{madrasaName} · തർബിയ്യത്ത്</h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {viewMode === "workspace" && activeCycle ? activeCycle.title : "സദർ മാനേജ്‌മെന്റ് ഡാഷ്‌ബോർഡ്"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {viewMode === "workspace" && store.cycles.length > 1 && (
              <select
                value={activeCycle?.id || ""}
                onChange={(e) => handleOpenWorkspace(e.target.value, workspaceTab)}
                className="hidden md:block min-h-[40px] max-w-[220px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-bold"
              >
                {store.cycles.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => {
                setCloneSource(null);
                setEditDraftSource(null);
                setWizardOpen(true);
              }}
              className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">പുതിയ ടേം</span>
            </button>
          </div>
        </div>

        {/* Workspace Sub-Navigation Tabs */}
        {viewMode === "workspace" && activeCycle && (
          <div className="max-w-7xl mx-auto px-3 sm:px-6 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1 overflow-x-auto py-1.5">
            {(
              [
                { id: "entry", label: "എൻട്രി", icon: ClipboardCheck },
                { id: "reminders", label: "റീമൈൻഡറുകളും സ്റ്റാഫും", icon: BarChart3 },
                { id: "ranks", label: "റാങ്കുകളും പബ്ലിഷും", icon: Award },
                { id: "questions", label: "ചോദ്യങ്ങൾ", icon: ListChecks },
                { id: "settings", label: "ക്രമീകരണങ്ങൾ", icon: Settings },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = workspaceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorkspaceTab(tab.id)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                    active
                      ? "bg-emerald-600 text-white"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
        {pendingServerSync && (
          <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs print:hidden">
            <div className="flex items-start gap-2.5 min-w-0">
              <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold">
                  ⏳ തർബിയ്യത്ത് മാറ്റങ്ങൾ ഫോണിൽ സൂക്ഷിച്ചു · ക്ലൗഡ് സിങ്ക് ബാക്കി
                </p>
                <p className="text-[11px] text-amber-800">
                  സെർവറിലേക്ക് സിങ്ക് ചെയ്യാൻ താഴെയുള്ള ബട്ടൺ അമർത്തുക.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void executeSaveAll()}
              className="min-h-[38px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer shrink-0"
            >
              {saving ? "സിങ്ക് ചെയ്യുന്നു..." : "ഇപ്പോൾ സിങ്ക് ചെയ്യുക"}
            </button>
          </div>
        )}
        {viewMode === "hub" || !activeCycle ? (
          <TermCardHub
            cycles={store.cycles}
            activeCycleId={store.activeCycleId}
            students={workspaceStudents}
            onOpenWorkspace={handleOpenWorkspace}
            onCreateNew={() => {
              setHubFeedback(null);
              setCloneSource(null);
              setEditDraftSource(null);
              setWizardOpen(true);
            }}
            onEditCycle={handleEditCycleFromHub}
            onResumeDraft={handleEditCycleFromHub}
            onDuplicate={(src) => {
              setHubFeedback(null);
              setEditDraftSource(null);
              handleDuplicate(src);
            }}
            onArchiveToggle={handleArchiveToggle}
            onRequestDelete={handleRequestDeleteFromHub}
            onOpenMasterSummary={handleOpenMasterSummary}
            highlightedCycleId={highlightedCycleId}
            hubFeedback={hubFeedback}
            onDismissHubFeedback={() => {
              setHubFeedback(null);
              setHighlightedCycleId(null);
            }}
            themeDark={themeDark}
          />
        ) : (
          <>
            {workspaceTab === "entry" && (
              <SadarEntryTab
                cycle={activeCycle}
                students={workspaceStudents}
                availableClasses={availableClasses}
                defaultEvaluatorName={activeUsthadSession?.name || "സദർ ഉസ്താദ്"}
                onUpdateCycle={handleUpdateActiveCycle}
                onOpenQuickAdd={() => setQuickAddOpen(true)}
                onOpenCsvImporter={() => setCsvImportOpen(true)}
                onUpsertStudentPin={handleUpsertStudentPin}
                themeDark={themeDark}
              />
            )}
            {workspaceTab === "reminders" && (
              <SadarRemindersStaffTab
                cycle={activeCycle}
                students={workspaceStudents}
                usthads={effectiveUsthads}
                madrasaId={canonicalId}
                madrasaName={madrasaName}
                madrasaRegNo={madrasaRegNo}
                onUnlockStudent={(studentId) => {
                  handleUpdateActiveCycle((prev) => ({
                    ...prev,
                    unlockedParentStudentIds: {
                      ...(prev.unlockedParentStudentIds || {}),
                      [studentId]: {
                        unlockedAt: new Date().toISOString(),
                        unlockedById: "sadar",
                        unlockedByName: "സദർ ഉസ്താദ്",
                      },
                    },
                    updatedAt: new Date().toISOString(),
                  }));
                }}
                onJumpToEntry={() => setWorkspaceTab("entry")}
                themeDark={themeDark}
              />
            )}
            {workspaceTab === "ranks" && (
              <SadarRanksPublishTab
                cycle={activeCycle}
                allCycles={store.cycles}
                students={workspaceStudents}
                madrasaKey={canonicalId}
                madrasaName={madrasaName}
                madrasaRegNo={madrasaRegNo}
                madrasaPlace={madrasaPlace}
                initialViewMode={ranksInitialMode}
                onUpdateCycle={handleUpdateActiveCycle}
                themeDark={themeDark}
              />
            )}
            {workspaceTab === "questions" && (
              <SadarQuestionsTab
                cycle={activeCycle}
                onUpdateCycle={handleUpdateActiveCycle}
                focusedFieldId={focusedFieldId}
                themeDark={themeDark}
              />
            )}
            {workspaceTab === "settings" && (
              <SadarSettingsTab
                cycle={activeCycle}
                availableClasses={availableClasses}
                onUpdateCycle={handleUpdateActiveCycle}
                onArchiveToggle={handleArchiveToggle}
                onRequestDelete={executeDeleteCycle}
                focusedFieldId={focusedFieldId}
                themeDark={themeDark}
              />
            )}
          </>
        )}
      </main>

      {/* Compact Sticky Save Bar (<= 15% height) */}
      {(hasUnsaved || saving || saveFeedback) && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 print:hidden">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm font-bold flex flex-wrap items-center gap-2">
              {saveFeedback ? (
                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 font-black">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{saveFeedback}</span>
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-amber-700 dark:text-amber-400 font-extrabold">
                    മാറ്റങ്ങൾ വരുത്തിയവ:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {modifiedFieldLabels.map((lbl) => (
                      <span
                        key={lbl}
                        className="px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[11px] font-extrabold shadow-2xs"
                      >
                        {lbl}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleRequestSaveAll}
              className={`min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-80 shrink-0 shadow-sm transition active:scale-98 ${
                saving ? "btn-saving-active" : ""
              }`}
            >
              <SavingButtonContent
                isSaving={saving}
                savingLabel="സേവ് ചെയ്യുന്നു..."
                idleLabel="ക്ലൗഡിലേക്ക് സേവ് ചെയ്യുക"
                icon={<Save className="w-4 h-4 shrink-0" />}
              />
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      {wizardOpen && (
        <TermWizardModal
          isOpen={wizardOpen}
          onClose={() => {
            setWizardOpen(false);
            setCloneSource(null);
            setEditDraftSource(null);
          }}
          madrasaId={canonicalId}
          madrasaName={madrasaName}
          academicYear={activeCycle?.academicYear || new Date().getFullYear().toString()}
          availableClasses={availableClasses}
          students={workspaceStudents}
          existingCycles={store.cycles}
          initialCloneSource={cloneSource}
          initialEditDraft={editDraftSource}
          defaultPinSource={studentPinSource}
          onCreateCycle={handleCreateCycle}
          themeDark={themeDark}
        />
      )}

      {/* Workspace Pre-Save Diff Confirmation Modal */}
      {workspaceConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black">മാറ്റങ്ങൾ സേവ് ചെയ്യുന്നതിന് മുമ്പ് ഉറപ്പാക്കുക</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  താഴെ ഹൈലൈറ്റ് ചെയ്ത {workspaceDiffs.length} മാറ്റങ്ങളാണ് ക്ലൗഡിലേക്ക് അപ്‌ഡേറ്റ് ചെയ്യുന്നത്
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setWorkspaceConfirmOpen(false)}
                className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50"
                aria-label="അടയ്ക്കുക"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 max-h-[55vh] overflow-y-auto space-y-2.5">
              {workspaceDiffs.map((diff) => (
                <div
                  key={diff.key}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-1.5"
                >
                  <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                    {diff.labelMl}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
                    <span className="px-2 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400 line-through">
                      {diff.oldValueMl}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold">
                      {diff.newValueMl}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setWorkspaceConfirmOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-extrabold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                തിരികെ പോയി തിരുത്തുക
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void executeSaveAll()}
                className={`min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-80 ${
                  saving ? "btn-saving-active" : ""
                }`}
              >
                <SavingButtonContent
                  isSaving={saving}
                  savingLabel="സേവ് ചെയ്യുന്നു..."
                  idleLabel="ഉറപ്പാക്കി സേവ് ചെയ്യുക"
                  icon={<Save className="w-4 h-4 shrink-0" />}
                />
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmOptions)}
        options={confirmOptions}
        onClose={() => setConfirmOptions(null)}
        lang="ml"
      />

      <TarbiyahSaveErrorModal
        isOpen={isErrorModalOpen}
        onClose={() => setIsErrorModalOpen(false)}
        onRetry={() => void executeSaveAll()}
        onNavigateToSettings={() => {
          setViewMode("workspace");
          setWorkspaceTab("settings");
        }}
        onFixValidationError={handleJumpToValidationError}
        validationErrors={validationErrors}
        serverError={serverErrorModalText}
        themeDark={themeDark}
      />

      {quickAddOpen && (
        <QuickStudentAddSheet
          isOpen={quickAddOpen}
          onClose={() => setQuickAddOpen(false)}
          students={workspaceStudents}
          classDivisionsMap={classDivisionsMap}
          madrasaName={madrasaName}
          madrasaPlace={madrasaPlace}
          autoCalculateMeeladCategory={autoCalculateMeeladCategory}
          studentPinSource={studentPinSource}
          instId={canonicalId}
          onUpsertStudents={(upserted) => {
            if (onUpsertStudents) onUpsertStudents(upserted);
            else {
              const next = mergeMasterStudents(workspaceStudents, upserted, getDeletedTombstones());
              try { localStorage.setItem("madrasa_students", JSON.stringify(next)); } catch {}
              dispatchHubSyncEvent("tarbiyah", "students_updated");
            }
          }}
          onUpdateClassDivisions={onUpdateClassDivisions}
          onOpenSamasthaImporter={() => {
            setQuickAddOpen(false);
            setCsvImportOpen(true);
          }}
          isDark={themeDark}
        />
      )}

      {csvImportOpen && (
        <SamasthaCsvImporterModal
          isOpen={csvImportOpen}
          onClose={() => setCsvImportOpen(false)}
          onImportStudents={(imported) => {
            if (onImportStudents) onImportStudents(imported);
            else if (onUpsertStudents) onUpsertStudents(imported);
            else {
              const next = mergeMasterStudents(workspaceStudents, imported, getDeletedTombstones());
              try { localStorage.setItem("madrasa_students", JSON.stringify(next)); } catch {}
              dispatchHubSyncEvent("tarbiyah", "students_updated");
            }
          }}
          madrasaName={madrasaName}
          existingStudents={workspaceStudents}
          existingStudentsCount={workspaceStudents.length}
          isDark={themeDark}
        />
      )}
    </div>
  );
}

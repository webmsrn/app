import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Users,
  HeartHandshake,
  LogOut,
  RefreshCw,
  Search,
  Plus,
  Edit3,
  KeyRound,
  CheckCircle2,
  Lock,
  Save,
  Delete,
  X,
  AlertCircle,
  Cloud,
  ChevronLeft,
  ChevronRight,
  User,
  ArrowLeft,
  Sparkles,
  Printer,
  MessageCircle,
  Clock,
  Trophy,
  Unlock,
  Copy,
  ChevronDown,
  ShieldCheck,
  AlertTriangle,
  Home,
  Volume2,
  VolumeX,
  Download,
  Share2,
  Loader2,
  FileSpreadsheet,
  CalendarDays,
  Table2,
} from "lucide-react";
import {
  Student,
  CentralUsthad,
  UsthadCohortAssignment,
  TarbiyahCycle,
  TarbiyahQuestion,
  StudentTarbiyahRecord,
  evaluateParentEntryLockStatus,
  getEffectiveStudentPinInfo,
  getPasswordFieldMetaMl,
  isStudentPasswordMissing,
  StudentPinSourceType,
  formatDobReadable,
  isTarbiyahTeacherQuestion,
  isTarbiyahParentQuestion,
  computeTarbiyahQuestionMaxPoints,
  isClassApplicableToTarbiyahCycle,
  evaluateTarbiyahResultPublished,
  TarbiyahNamazDetailRecord,
  SiblingSecurityMode,
} from "../types";
import {
  ClassDivisionEntry,
  UsthadPortalPublicMeta,
  UsthadPortalScopedState,
  DEFAULT_USTHAD_PERMISSIONS,
  HUB_KEYS,
  normalizeHubClass,
  normalizeHubDivision,
  normalizeUsthadDivisionScope,
  getUsthadAssignedClasses,
  getUsthadAssignedCohorts,
  doesStudentMatchCohort,
  doesStudentBelongToUsthad,
  formatCohortShortLabel,
  formatCohortFullLabel,
  formatUsthadAssignmentsSummary,
  sanitizeStudentRecord,
  mergeMasterStudents,
  buildParentPortalUrl,
  loadCentralUsthads,
  dispatchHubSyncEvent,
  getAutoMeeladCategorySetting,
} from "../utils/centralHubSync";
import {
  DEFAULT_TARBIYAH_QUESTIONS,
  renderQuestionInputWidget,
} from "./TarbiyahManager";
import {
  PointRewardChip,
  TarbiyahBonusToggle,
  TarbiyahWidgetFeedbackMeta,
} from "./tarbiyah/TarbiyahWidgets";
import {
  TarbiyahFloatingParticle,
  TarbiyahFlyingParticles,
} from "./tarbiyah/TarbiyahGamifiedOverlay";
import {
  isTarbiyahSfxMuted,
  playTarbiyahPointSound,
  prefersReducedMotion,
  setTarbiyahSfxMuted,
  triggerTarbiyahHaptic,
} from "../utils/tarbiyahGamifiedFeedback";
import QuickStudentAddSheet from "./QuickStudentAddSheet";
import { UsthadTarbiyahReportSheet } from "./UsthadPrintViews";
import SamasthaCsvImporterModal from "./SamasthaCsvImporterModal";
import DateTimeDeadlineInput from "./DateTimeDeadlineInput";
import LiveCountdownTimer from "./LiveCountdownTimer";
import { SavingButtonContent } from "./SavingProgressLabel";
import ConfirmModal, { ConfirmDialogOptions } from "./ConfirmModal";
import {
  isDeadlineExpired,
  formatDeadlineDisplayMl,
  joinDateAndTime,
} from "../utils/deadlineTime";
import {
  buildDemoUsthadPortalMeta,
  buildDemoUsthadPortalState,
  applyDemoUsthadSyncPatch,
} from "../utils/demoMadrasaSandbox";
import PortalLoadingSkeleton, { InlineLoginSpinner } from "./PortalLoadingSkeleton";
import {
  getQuestionCadenceBucket,
  isPeriodicBucket,
  resolveActivePeriodKeyForQuestion,
  getCadenceShortMl,
  formatPeriodKeyMl,
  getIstWallDate,
  getLocalPeriodKey,
  mergeSidePeriodSubmission,
  computeStudentPublishBreakdown,
  sortQuestionsPinnedFirst,
  partitionQuestionsByPendingPriority,
  evaluateSideActivePeriodCompletion,
  buildPeriodHistoryTimeline,
  resolveCycleTermDateBounds,
  ymdToMiddayIstMs,
  formatYmdWithWeekdayMl,
  shiftYmd,
  PartitionedQuestionItem,
  getUsthadMissedDaysForStudentRecord,
  evaluateDateLockStatus,
} from "../utils/tarbiyahCadence";
import {
  buildWhatsAppShareUrl,
  copyTextToClipboard,
  formatCadenceBucketsMl,
} from "../utils/whatsappReminder";
import {
  downloadElementAsPng,
  shareElementPngToWhatsApp,
} from "../utils/pngExportShare";
import {
  loadTarbiyahV2Store,
  saveTarbiyahV2StoreLocally,
  mergeTarbiyahStudentRecords,
} from "../utils/tarbiyahStore";
import {
  applySheetPatchesToWorkspace,
  loadSheetsConfig,
  pullFullWorkspaceFromSheet,
  upsertSingleTarbiyahRecordToSheet,
  appendPatchEntryToSheet,
  FullSheetWorkspaceSnapshot,
} from "../services/googleSheetsDb";
import TarbiyahDailyLedgerModal from "./tarbiyah/TarbiyahDailyLedgerModal";

type UsthadPortalTab = "home" | "students" | "tarbiyah";

interface UsthadPortalProps {
  instId: string;
  preselectedUsthadId?: string;
  onBackToLanding?: () => void;
}

function extractTeacherDraftForCycle(
  clsRecs: Record<string, StudentTarbiyahRecord>,
  questions: TarbiyahQuestion[] | undefined,
  cycle?: Partial<TarbiyahCycle> | null,
  targetDateYmd?: string
): {
  scores: Record<string, Record<string, number>>;
  bonus: Record<string, Record<string, boolean>>;
  checklist: Record<string, Record<string, string[]>>;
  namaz: Record<string, Record<string, TarbiyahNamazDetailRecord>>;
} {
  const scores: Record<string, Record<string, number>> = {};
  const bonus: Record<string, Record<string, boolean>> = {};
  const checklist: Record<string, Record<string, string[]>> = {};
  const namaz: Record<string, Record<string, TarbiyahNamazDetailRecord>> = {};
  const qs = Array.isArray(questions) && questions.length > 0 ? questions : DEFAULT_TARBIYAH_QUESTIONS;
  const tQs = qs.filter(isTarbiyahTeacherQuestion);
  const evalMs = targetDateYmd ? ymdToMiddayIstMs(targetDateYmd) : Date.now();

  Object.entries(clsRecs || {}).forEach(([sid, rec]) => {
    if (!rec) return;
    const stuScores: Record<string, number> = {};
    const stuBonus: Record<string, boolean> = {};
    const stuChecklist: Record<string, string[]> = {};
    const stuNamaz: Record<string, TarbiyahNamazDetailRecord> = {};

    tQs.forEach((q) => {
      const bucket = getQuestionCadenceBucket(q);
      if (isPeriodicBucket(bucket)) {
        const pk = resolveActivePeriodKeyForQuestion(cycle, q, "teacher", evalMs);
        const periodEntry = rec.periodLogs?.teacher?.[pk]?.[q.id];
        if (periodEntry && typeof periodEntry.score === "number") {
          stuScores[q.id] = periodEntry.score;
          if (typeof periodEntry.bonusScore === "number" && periodEntry.bonusScore > 0) {
            stuBonus[q.id] = true;
          }
          if (Array.isArray(periodEntry.selectedChecklist)) {
            stuChecklist[q.id] = periodEntry.selectedChecklist;
          }
          if (periodEntry.namazDetail) {
            stuNamaz[q.id] = periodEntry.namazDetail;
          }
        }
      } else {
        if (typeof rec.teacherScores?.[q.id] === "number") {
          stuScores[q.id] = rec.teacherScores[q.id];
        }
        if (typeof rec.teacherBonusScores?.[q.id] === "number" && rec.teacherBonusScores[q.id] > 0) {
          stuBonus[q.id] = true;
        }
        if (Array.isArray(rec.teacherChecklistSelections?.[q.id])) {
          stuChecklist[q.id] = rec.teacherChecklistSelections[q.id];
        }
        if (rec.teacherNamazDetails?.[q.id]) {
          stuNamaz[q.id] = rec.teacherNamazDetails[q.id];
        }
      }
    });

    if (Object.keys(stuScores).length > 0) scores[sid] = stuScores;
    if (Object.keys(stuBonus).length > 0) bonus[sid] = stuBonus;
    if (Object.keys(stuChecklist).length > 0) checklist[sid] = stuChecklist;
    if (Object.keys(stuNamaz).length > 0) namaz[sid] = stuNamaz;
  });

  return { scores, bonus, checklist, namaz };
}

function isUsthadBeforeStartTimestamp(val?: string | null, nowMs: number = Date.now()): boolean {
  if (!val) return false;
  const raw = String(val).trim();
  if (!raw) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const startMs = new Date(`${raw}T00:00:00+05:30`).getTime();
    return !Number.isNaN(startMs) && nowMs < startMs;
  }
  const hasExplicitTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(raw);
  const ts = new Date(hasExplicitTz ? raw : `${raw}+05:30`).getTime();
  return !Number.isNaN(ts) && nowMs < ts;
}

interface UsthadOutboxItem {
  id: string;
  dedupKey: string;
  kind:
    | "students_upsert"
    | "tarbiyah_class_save"
    | "parent_window_override"
    | "parent_pin_reset";
  classKey?: string;
  payload: any;
  createdAt: string;
  retryPending?: boolean;
}

function getUsthadOutboxKey(instId: string, usthadId: string): string {
  return `usthad_outbox_${instId}_${usthadId}`;
}

function getUsthadOutboxDedupKey(kind: string, classKey: string | undefined, payload: any): string {
  const cls = normalizeHubClass(classKey || "");
  if (kind === "tarbiyah_class_save") return `tarbiyah:${cls}:${payload?.cycleId || "active"}`;
  if (kind === "parent_window_override") {
    return `parent_ov:${cls}:${payload?.cycleId || ""}:${payload?.scope || ""}:${payload?.studentId || ""}`;
  }
  if (kind === "parent_pin_reset") {
    return `pin_reset:${payload?.studentId || ""}`;
  }
  return `${kind}:${cls}:${Date.now()}`;
}

function loadUsthadOutbox(instId: string, usthadId: string): UsthadOutboxItem[] {
  try {
    const raw = localStorage.getItem(getUsthadOutboxKey(instId, usthadId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadPendingUsthadOutbox(instId: string, usthadId: string): UsthadOutboxItem[] {
  return loadUsthadOutbox(instId, usthadId).filter((i) => i.retryPending !== false);
}

function saveUsthadOutbox(instId: string, usthadId: string, list: UsthadOutboxItem[]): void {
  try {
    if (list.length === 0) localStorage.removeItem(getUsthadOutboxKey(instId, usthadId));
    else localStorage.setItem(getUsthadOutboxKey(instId, usthadId), JSON.stringify(list));
  } catch {}
}

function upsertUsthadOutbox(instId: string, usthadId: string, item: UsthadOutboxItem): void {
  const existing = loadUsthadOutbox(instId, usthadId).filter((i) => i.dedupKey !== item.dedupKey);
  existing.push(item);
  saveUsthadOutbox(instId, usthadId, existing);
}

function removeUsthadOutboxItem(instId: string, usthadId: string, dedupKey: string): void {
  const next = loadUsthadOutbox(instId, usthadId).filter((i) => i.dedupKey !== dedupKey);
  saveUsthadOutbox(instId, usthadId, next);
}

export default function UsthadPortal({
  instId,
  preselectedUsthadId,
  onBackToLanding,
}: UsthadPortalProps) {
  const [metaLoading, setMetaLoading] = useState<boolean>(true);
  const [metaError, setMetaError] = useState<string>("");
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const isExplicitDemoUrl =
    typeof window !== "undefined" &&
    (window.location.search.includes("demo=true") || window.location.hash.includes("demo"));

  const [publicMeta, setPublicMeta] = useState<UsthadPortalPublicMeta | null>(null);
  const [sheetUsthads, setSheetUsthads] = useState<CentralUsthad[]>([]);
  const [latestSnapshot, setLatestSnapshot] = useState<FullSheetWorkspaceSnapshot | null>(null);
  const [selectedUsthadId, setSelectedUsthadId] = useState<string>(preselectedUsthadId || "");
  const [pinInput, setPinInput] = useState<string>("");
  const [loginLoading, setLoginLoading] = useState<boolean>(false);
  const [loginStatusText, setLoginStatusText] = useState<string>("പരിശോധിക്കുന്നു...");
  const [loginError, setLoginError] = useState<string>("");
  const [cooldownRemainingSec, setCooldownRemainingSec] = useState<number>(0);
  const [lockedUsthadInfo, setLockedUsthadInfo] = useState<{
    usthadId: string;
    usthadName: string;
    classLevel: string;
    division: string;
    lockedAt?: string | null;
    sadarWhatsapp?: string;
    errorMsg?: string;
  } | null>(null);
  const [failCountMap, setFailCountMap] = useState<Record<string, number>>({});
  const [confirmOptions, setConfirmOptions] = useState<ConfirmDialogOptions | null>(null);

  useEffect(() => {
    if (cooldownRemainingSec <= 0) return;
    const t = setInterval(() => {
      setCooldownRemainingSec((sec) => (sec <= 1 ? 0 : sec - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownRemainingSec]);

  const [loggedInUsthad, setLoggedInUsthad] = useState<CentralUsthad | null>(() => {
    try {
      const raw =
        localStorage.getItem(`usthad_portal_auth_${instId}`) ||
        sessionStorage.getItem(`usthad_portal_auth_${instId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.usthad && parsed?.pin) return parsed.usthad;
      }
    } catch {}
    return null;
  });

  const [activePin, setActivePin] = useState<string>(() => {
    try {
      const raw =
        localStorage.getItem(`usthad_portal_auth_${instId}`) ||
        sessionStorage.getItem(`usthad_portal_auth_${instId}`);
      if (raw) return JSON.parse(raw)?.pin || "";
    } catch {}
    return "";
  });

  const [portalState, setPortalState] = useState<UsthadPortalScopedState | null>(null);
  const [isSyncingState, setIsSyncingState] = useState<boolean>(false);
  const [isSavingPatch, setIsSavingPatch] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("");
  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [sheetsStatusText, setSheetsStatusText] = useState<string>("");

  const [pendingOutboxItems, setPendingOutboxItems] = useState<UsthadOutboxItem[]>(() => {
    if (!loggedInUsthad?.id || !instId || instId === "demo_madrasa") return [];
    return loadPendingUsthadOutbox(instId, loggedInUsthad.id);
  });
  const [manualOutboxSyncBusy, setManualOutboxSyncBusy] = useState<boolean>(false);

  const syncOutboxState = useCallback(
    (ustIdOverride?: string) => {
      const uid = ustIdOverride || loggedInUsthad?.id;
      if (!uid || !instId || instId === "demo_madrasa" || isDemoMode) {
        setPendingOutboxItems([]);
        return [];
      }
      const next = loadPendingUsthadOutbox(instId, uid);
      setPendingOutboxItems(next);
      return next;
    },
    [instId, isDemoMode, loggedInUsthad?.id]
  );

  useEffect(() => {
    syncOutboxState();
  }, [syncOutboxState]);

  const isTarbiyahPendingSync = useMemo(
    () =>
      pendingOutboxItems.some(
        (ob) => ob.kind === "tarbiyah_class_save" || ob.kind === "parent_window_override"
      ),
    [pendingOutboxItems]
  );

  const [activeTab, setActiveTab] = useState<UsthadPortalTab>("home");
  const [activeCohort, setActiveCohort] = useState<UsthadCohortAssignment>(() => {
    try {
      if (loggedInUsthad) {
        const cohorts = getUsthadAssignedCohorts(loggedInUsthad);
        const savedRaw = localStorage.getItem(`usthad_active_cohort_${instId}_${loggedInUsthad.id}`);
        if (savedRaw) {
          const parsed = JSON.parse(savedRaw);
          if (parsed?.classLevel) {
            const found = cohorts.find(
              (c) =>
                c.classLevel === normalizeHubClass(parsed.classLevel) &&
                c.division === normalizeUsthadDivisionScope(parsed.division)
            );
            if (found) return found;
          }
        }
        return cohorts[0] || { classLevel: "Class 1", division: "All" };
      }
    } catch {}
    return { classLevel: "Class 1", division: "All" };
  });

  const activeCohortRef = useRef<UsthadCohortAssignment>(activeCohort);
  useEffect(() => {
    activeCohortRef.current = activeCohort;
  }, [activeCohort]);

  const [isClassSwitchModalOpen, setIsClassSwitchModalOpen] = useState<boolean>(false);
  const [pendingSwitchCohort, setPendingSwitchCohort] = useState<UsthadCohortAssignment | null>(null);
  const [studentSearch, setStudentSearch] = useState<string>("");
  const [filterMissingPasswordOnly, setFilterMissingPasswordOnly] = useState<boolean>(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState<boolean>(false);
  const [isUsthadSamasthaModalOpen, setIsUsthadSamasthaModalOpen] = useState<boolean>(false);
  const [quickEditStudent, setQuickEditStudent] = useState<Student | null>(null);

  const [selectedTarbiyahCycleId, setSelectedTarbiyahCycleId] = useState<string>("");
  const [tarbiyahDraftMap, setTarbiyahDraftMap] = useState<Record<string, Record<string, number>>>({});
  const [tarbiyahBonusDraftMap, setTarbiyahBonusDraftMap] = useState<
    Record<string, Record<string, boolean>>
  >({});
  const [tarbiyahChecklistDraftMap, setTarbiyahChecklistDraftMap] = useState<
    Record<string, Record<string, string[]>>
  >({});
  const [tarbiyahNamazDraftMap, setTarbiyahNamazDraftMap] = useState<
    Record<string, Record<string, TarbiyahNamazDetailRecord>>
  >({});
  const [expandedTarbiyahStudentId, setExpandedTarbiyahStudentId] = useState<string | null>(null);
  const [hasUnsavedTarbiyah, setHasUnsavedTarbiyah] = useState<boolean>(false);
  const [tarbiyahRankPngBusy, setTarbiyahRankPngBusy] = useState<"download" | "whatsapp" | null>(null);
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [tarbiyahSubTab, setTarbiyahSubTab] = useState<
    "entry" | "pending_reminders" | "rank_print"
  >("entry");
  const [tarbiyahEntryFilter, setTarbiyahEntryFilter] = useState<"all" | "pending_usthad">("all");
  const [tarbiyahPendingFilter, setTarbiyahPendingFilter] = useState<
    "parent_pending" | "usthad_pending" | "completed"
  >("parent_pending");
  const [selectedTarbiyahDateYmd, setSelectedTarbiyahDateYmd] = useState<string>(() =>
    getLocalPeriodKey("daily", getIstWallDate())
  );

  const [isUnlockParentClassModalOpen, setIsUnlockParentClassModalOpen] = useState<boolean>(false);
  const [studentUnlockModalTarget, setStudentUnlockModalTarget] = useState<{
    studentId: string;
    studentName: string;
    isCurrentlyUnlocked: boolean;
  } | null>(null);
  const [studentUnlockDayChoice, setStudentUnlockDayChoice] = useState<
    "latest" | "yesterday" | "custom"
  >("latest");
  const [studentUnlockCustomDate, setStudentUnlockCustomDate] = useState<string>("");
  const [studentUnlockDurationHours, setStudentUnlockDurationHours] = useState<24 | 48 | 168>(24);
  const [parentExtendDateDraft, setParentExtendDateDraft] = useState<string>(() => {
    const dt = new Date(Date.now() + 7 * 86400000);
    const ymd = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
      dt.getDate()
    ).padStart(2, "0")}`;
    return joinDateAndTime(ymd, "23:59");
  });

  const [timerRefreshTick, setTimerRefreshTick] = useState<number>(0);
  const [tarbiyahSfxMuted, setTarbiyahSfxMutedState] = useState<boolean>(() => isTarbiyahSfxMuted());
  const [tarbiyahParticles, setTarbiyahParticles] = useState<TarbiyahFloatingParticle[]>([]);
  const tarbiyahParticleIdRef = useRef<number>(1);
  const hasUnsavedTarbiyahRef = useRef(false);
  const selectedTarbiyahCycleIdRef = useRef<string>("");
  const selectedTarbiyahDateYmdRef = useRef<string>(selectedTarbiyahDateYmd);

  useEffect(() => {
    hasUnsavedTarbiyahRef.current = hasUnsavedTarbiyah;
  }, [hasUnsavedTarbiyah]);
  useEffect(() => {
    selectedTarbiyahCycleIdRef.current = selectedTarbiyahCycleId;
  }, [selectedTarbiyahCycleId]);
  useEffect(() => {
    selectedTarbiyahDateYmdRef.current = selectedTarbiyahDateYmd;
  }, [selectedTarbiyahDateYmd]);

  const showToast = useCallback((text: string, type: "success" | "error" = "success") => {
    setToastMsg({ text, type });
    setTimeout(() => {
      setToastMsg((curr) => (curr?.text === text ? null : curr));
    }, 3800);
  }, []);

  const handleToggleTarbiyahMute = () => {
    const next = !tarbiyahSfxMuted;
    setTarbiyahSfxMutedState(next);
    setTarbiyahSfxMuted(next);
  };

  const fireGamifiedWidgetFeedback = (meta: TarbiyahWidgetFeedbackMeta) => {
    const delta = Number(meta.delta ?? 0);
    if (delta !== 0) {
      playTarbiyahPointSound(delta, { isMilestone: meta.isMilestone });
    }
    triggerTarbiyahHaptic(meta.isMilestone ? "milestone" : "tap");

    if (delta > 0 && !prefersReducedMotion()) {
      const pid = tarbiyahParticleIdRef.current++;
      const x =
        meta.x && meta.x > 0
          ? meta.x
          : typeof window !== "undefined"
          ? window.innerWidth / 2
          : 180;
      const y =
        meta.y && meta.y > 0
          ? meta.y
          : typeof window !== "undefined"
          ? window.innerHeight * 0.45
          : 240;
      setTarbiyahParticles((prev) => [
        ...prev.slice(-8),
        { id: pid, x, y, delta, isMilestone: meta.isMilestone },
      ]);
      window.setTimeout(() => {
        setTarbiyahParticles((prev) => prev.filter((p) => p.id !== pid));
      }, 900);
    }
  };

  // --- BUILD STATE FROM GOOGLE SHEETS OR LOCAL STORAGE ---
  const buildScopedStateFromSnapshot = useCallback(
    (snap: FullSheetWorkspaceSnapshot, ust: CentralUsthad): UsthadPortalScopedState => {
      const patched = applySheetPatchesToWorkspace({
        students: snap.students || [],
        usthads: snap.usthads || [],
        cycles: Array.isArray(snap.cycles) ? snap.cycles : [],
        patches: snap.patches || [],
        deletedStudentIds: snap.meta.deletedStudentIds || [],
      });

      const storedCycles = patched.cycles.filter((c) => c && !c.isArchived && c.status !== "draft");
      const activeCycle =
        storedCycles.find((c) => c.id === snap.meta.activeCycleId) ||
        storedCycles.find((c) => c.status === "active") ||
        storedCycles[0] ||
        null;

      return {
        updatedAt: snap.meta.updatedAt || new Date().toISOString(),
        madrasaProfile: {
          madrasaName: snap.meta.madrasaName || "മദ്റസ",
          madrasaRegNo: snap.meta.madrasaRegNo || "",
          madrasaPlace: snap.meta.madrasaPlace || "",
          madrasaWhatsapp: snap.meta.madrasaWhatsapp || "",
          academicYear: snap.meta.academicYear || "",
          autoCalculateMeeladCategory: snap.meta.autoCalculateMeeladCategory !== false,
          siblingSecurityMode: snap.meta.siblingSecurityMode || "strict_family_phone",
          studentPinSource: snap.meta.studentPinSource || "dob",
        },
        classDivisionsMap: snap.meta.classDivisionsMap || {},
        classTimetables: {},
        examTitle: "",
        examTerm: "quarterly",
        examSettings: null,
        students: patched.students.filter((st) => doesStudentBelongToUsthad(st, ust)),
        resultsClasses: {},
        tarbiyahCycle: activeCycle,
        tarbiyahCyclesList: storedCycles,
      };
    },
    []
  );

  const buildLocalScopedState = useCallback((ust: CentralUsthad): UsthadPortalScopedState => {
    const rawStudents = localStorage.getItem(HUB_KEYS.STUDENTS);
    const allStudents: Student[] = rawStudents ? JSON.parse(rawStudents) : [];
    const divMapRaw = localStorage.getItem(HUB_KEYS.CLASS_DIVISIONS_MAP);
    const divMap = divMapRaw ? JSON.parse(divMapRaw) : {};
    const store = loadTarbiyahV2Store(instId);
    const cycles = (store.cycles || []).filter((c) => c && !c.isArchived && c.status !== "draft");
    const activeCycle =
      cycles.find((c) => c.id === store.activeCycleId) ||
      cycles.find((c) => c.status === "active") ||
      cycles[0] ||
      null;

    return {
      updatedAt: new Date().toISOString(),
      madrasaProfile: {
        madrasaName: localStorage.getItem(HUB_KEYS.MADRASA_NAME) || "മദ്റസ",
        madrasaRegNo: localStorage.getItem(HUB_KEYS.MADRASA_REG_NO) || "",
        madrasaPlace: localStorage.getItem(HUB_KEYS.MADRASA_PLACE) || "",
        madrasaWhatsapp: localStorage.getItem(HUB_KEYS.MADRASA_PHONE) || "",
        academicYear: localStorage.getItem(HUB_KEYS.ACADEMIC_YEAR) || "2025-2026",
        autoCalculateMeeladCategory: getAutoMeeladCategorySetting(),
        siblingSecurityMode:
          (localStorage.getItem("madrasa_sibling_security_mode") as SiblingSecurityMode) ||
          "strict_family_phone",
        studentPinSource:
          (localStorage.getItem("madrasa_student_pin_source") as StudentPinSourceType) || "dob",
      },
      classDivisionsMap: divMap,
      classTimetables: {},
      examTitle: "",
      examTerm: "quarterly",
      examSettings: null,
      students: allStudents.filter((st) => doesStudentBelongToUsthad(st, ust)),
      resultsClasses: {},
      tarbiyahCycle: activeCycle,
      tarbiyahCyclesList: cycles,
    };
  }, [instId]);

  const applyScopedStateToDrafts = useCallback(
    (
      st: UsthadPortalScopedState,
      ust: CentralUsthad,
      forceOverwriteDrafts = false,
      overrideCohort?: UsthadCohortAssignment | string
    ) => {
      setPortalState((prev) => {
        if (!prev || !prev.students || prev.students.length === 0) return st;
        return {
          ...st,
          students: mergeMasterStudents(prev.students, st.students || [], []),
        };
      });
      setLastSyncedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));

      const fallbackCohort = getUsthadAssignedCohorts(ust)[0] || {
        classLevel: normalizeHubClass(ust.classLevel),
        division: normalizeUsthadDivisionScope(ust.division || "All"),
      };
      const resolvedCohort: UsthadCohortAssignment =
        typeof overrideCohort === "string"
          ? { classLevel: normalizeHubClass(overrideCohort), division: fallbackCohort.division }
          : overrideCohort
          ? {
              classLevel: normalizeHubClass(overrideCohort.classLevel),
              division: normalizeUsthadDivisionScope(overrideCohort.division),
            }
          : activeCohortRef.current || fallbackCohort;
      const targetCls = resolvedCohort.classLevel;
      const targetDiv = resolvedCohort.division;

      const cyclesArr =
        Array.isArray(st.tarbiyahCyclesList) && st.tarbiyahCyclesList.length > 0
          ? st.tarbiyahCyclesList
          : st.tarbiyahCycle
          ? [st.tarbiyahCycle]
          : [];
      const resolvedTarCycle =
        cyclesArr.find((c: any) => c?.id === selectedTarbiyahCycleIdRef.current) ||
        st.tarbiyahCycle ||
        cyclesArr[0] ||
        null;

      if (resolvedTarCycle?.id && resolvedTarCycle.id !== selectedTarbiyahCycleIdRef.current) {
        setSelectedTarbiyahCycleId(resolvedTarCycle.id);
      }

      if (forceOverwriteDrafts || !hasUnsavedTarbiyahRef.current) {
        const bounds = resolveCycleTermDateBounds(resolvedTarCycle, "teacher");
        let targetDate = selectedTarbiyahDateYmdRef.current || bounds.maxEditableYmd;
        if (targetDate < bounds.startYmd) targetDate = bounds.startYmd;
        if (targetDate > bounds.maxEditableYmd) targetDate = bounds.maxEditableYmd;
        if (targetDate !== selectedTarbiyahDateYmdRef.current) {
          selectedTarbiyahDateYmdRef.current = targetDate;
          setSelectedTarbiyahDateYmd(targetDate);
        }

        const rawTarRecords = resolvedTarCycle?.records?.[targetCls] || {};
        const tarRecords =
          targetDiv === "All"
            ? rawTarRecords
            : Object.fromEntries(
                Object.entries(rawTarRecords).filter(
                  ([, rec]: [string, any]) => normalizeHubDivision(rec?.division) === targetDiv
                )
              );
        const extracted = extractTeacherDraftForCycle(
          tarRecords,
          resolvedTarCycle?.questions,
          resolvedTarCycle,
          targetDate
        );
        setTarbiyahDraftMap(extracted.scores);
        setTarbiyahBonusDraftMap(extracted.bonus);
        setTarbiyahChecklistDraftMap(extracted.checklist);
        setTarbiyahNamazDraftMap(extracted.namaz);
        setHasUnsavedTarbiyah(false);
      }
    },
    []
  );

  // --- LOAD PUBLIC META & USTHAD ROSTER FROM GOOGLE SHEETS OR LOCAL ---
  useEffect(() => {
    let cancelled = false;
    const loadMeta = async () => {
      setMetaLoading(true);
      setMetaError("");

      if (isExplicitDemoUrl || instId === "demo_madrasa") {
        const demo = buildDemoUsthadPortalMeta();
        if (!cancelled) {
          setIsDemoMode(true);
          setPublicMeta(demo.meta);
          setSheetUsthads(demo.usthads);
          setSelectedUsthadId((prev) => prev || demo.usthads[0]?.id || "");
          setMetaLoading(false);
        }
        return;
      }

      const cfg = loadSheetsConfig();
      if (cfg?.spreadsheetId && cfg?.bridgeUrl) {
        try {
          setSheetsStatusText("സെർവറിൽ നിന്ന് ഉസ്താദുമാരെ ലോഡ് ചെയ്യുന്നു...");
          const snap = await pullFullWorkspaceFromSheet(cfg.spreadsheetId, {
            bridgeUrl: cfg.bridgeUrl,
            madrasaId: instId,
          });
          if (cancelled) return;
          const patchedMeta = applySheetPatchesToWorkspace({
            students: snap.students || [],
            usthads: snap.usthads || [],
            cycles: snap.cycles || [],
            patches: snap.patches || [],
            deletedStudentIds: snap.meta.deletedStudentIds || [],
          });
          setLatestSnapshot(snap);
          setSheetUsthads(patchedMeta.usthads);
          const mappedList = (patchedMeta.usthads || [])
            .filter((u) => u && u.isActive !== false)
            .map((u) => {
              const cohorts = getUsthadAssignedCohorts(u);
              return {
                id: u.id,
                name: u.name,
                classLevel: cohorts[0]?.classLevel || normalizeHubClass(u.classLevel),
                assignedClasses: getUsthadAssignedClasses(u),
                division: cohorts[0]?.division || u.division || "All",
                assignedCohorts: cohorts,
                role: u.role || "class_usthad",
                isPinLocked: Boolean(u.isPinLocked),
                pinLockedAt: u.pinLockedAt || null,
              };
            });
          setPublicMeta({
            exists: true,
            madrasaName: snap.meta.madrasaName || snap.spreadsheetTitle || "മദ്റസ",
            madrasaPlace: snap.meta.madrasaPlace || "",
            madrasaRegNo: snap.meta.madrasaRegNo || "",
            academicYear: snap.meta.academicYear || "2025-2026",
            sadarWhatsapp: snap.meta.madrasaWhatsapp || "",
            usthadList: mappedList,
          });
          setSheetsStatusText("ക്ലൗഡ് സിങ്ക് സജീവം");
          if (preselectedUsthadId && mappedList.some((u) => u.id === preselectedUsthadId)) {
            setSelectedUsthadId(preselectedUsthadId);
          } else if (mappedList.length === 1) {
            setSelectedUsthadId(mappedList[0].id);
          }
          setMetaLoading(false);
          return;
        } catch (err: any) {
          if (!cancelled) {
            setMetaError(
              err?.message ||
                "വിവരങ്ങൾ ലോഡ് ചെയ്യാൻ സാധിച്ചില്ല. ഇന്റർനെറ്റ് കണക്ഷൻ പരിശോധിക്കുക."
            );
            setMetaLoading(false);
          }
          return;
        }
      }

      // Same-browser local Hub fallback if no Sheet connected yet
      const localUsthads = loadCentralUsthads(instId).filter((u) => u && u.isActive !== false);
      if (localUsthads.length > 0) {
        const mappedList = localUsthads.map((u) => {
          const cohorts = getUsthadAssignedCohorts(u);
          return {
            id: u.id,
            name: u.name,
            classLevel: cohorts[0]?.classLevel || normalizeHubClass(u.classLevel),
            assignedClasses: getUsthadAssignedClasses(u),
            division: cohorts[0]?.division || u.division || "All",
            assignedCohorts: cohorts,
            role: u.role || "class_usthad",
            isPinLocked: Boolean(u.isPinLocked),
          };
        });
        if (!cancelled) {
          setSheetUsthads(localUsthads);
          setPublicMeta({
            exists: true,
            madrasaName: localStorage.getItem(HUB_KEYS.MADRASA_NAME) || "മദ്റസ",
            madrasaPlace: localStorage.getItem(HUB_KEYS.MADRASA_PLACE) || "",
            madrasaRegNo: localStorage.getItem(HUB_KEYS.MADRASA_REG_NO) || "",
            academicYear: localStorage.getItem(HUB_KEYS.ACADEMIC_YEAR) || "2025-2026",
            sadarWhatsapp: localStorage.getItem(HUB_KEYS.MADRASA_PHONE) || "",
            usthadList: mappedList,
          });
          setSheetsStatusText("ലോക്കൽ ഹബ് മോഡ്");
          if (preselectedUsthadId && mappedList.some((u) => u.id === preselectedUsthadId)) {
            setSelectedUsthadId(preselectedUsthadId);
          } else if (mappedList.length === 1) {
            setSelectedUsthadId(mappedList[0].id);
          }
          setMetaLoading(false);
        }
        return;
      }

      if (!cancelled) {
        setMetaLoading(false);
        setMetaError(
          "ഈ മദ്റസയിലെ ഉസ്താദ് വിവരങ്ങൾ ലഭ്യമല്ല. സദർ ഉസ്താദിൽ നിന്ന് ശരിയായ പോർട്ടൽ ലിങ്ക് വാങ്ങുക."
        );
      }
    };

    loadMeta();
    return () => {
      cancelled = true;
    };
  }, [instId, preselectedUsthadId, isExplicitDemoUrl]);

  const persistStickySession = useCallback(
    (usthad: CentralUsthad, pin: string) => {
      try {
        localStorage.setItem(`usthad_portal_auth_${instId}`, JSON.stringify({ usthad, pin }));
      } catch {}
    },
    [instId]
  );

  const clearStickySession = useCallback(
    (reason?: string) => {
      setLoggedInUsthad(null);
      setActivePin("");
      setPortalState(null);
      setPinInput("");
      try {
        localStorage.removeItem(`usthad_portal_auth_${instId}`);
        sessionStorage.removeItem(`usthad_portal_auth_${instId}`);
      } catch {}
      if (reason) {
        setLoginError(reason);
        showToast(reason, "error");
      }
    },
    [instId, showToast]
  );

  const fetchFreshState = useCallback(
    async (ust: CentralUsthad, pin: string, forceOverwrite = false) => {
      if (!instId || instId === "demo_madrasa" || isDemoMode || !pin) {
        if (isDemoMode || !instId || instId === "demo_madrasa") {
          const demoState = buildDemoUsthadPortalState(ust);
          applyScopedStateToDrafts(demoState, ust, forceOverwrite);
        }
        return;
      }

      setIsSyncingState(true);
      try {
        const cfg = loadSheetsConfig();
        if (cfg?.spreadsheetId && cfg?.bridgeUrl) {
          const snap = await pullFullWorkspaceFromSheet(cfg.spreadsheetId, {
            bridgeUrl: cfg.bridgeUrl,
            madrasaId: instId,
          });
          const patchedFresh = applySheetPatchesToWorkspace({
            students: snap.students || [],
            usthads: snap.usthads || [],
            cycles: snap.cycles || [],
            patches: snap.patches || [],
            deletedStudentIds: snap.meta.deletedStudentIds || [],
          });
          setLatestSnapshot(snap);
          setSheetUsthads(patchedFresh.usthads);
          const freshUst = patchedFresh.usthads.find((u) => u.id === ust.id && u.isActive !== false);
          if (!freshUst || String(freshUst.pin || "").trim() !== String(pin).trim()) {
            clearStickySession("സദർ ഉസ്താദ് PIN മാറ്റിയതിനാലോ അക്കൗണ്ട് അപ്ഡേറ്റ് ചെയ്തതിനാലോ വീണ്ടും ലോഗിൻ ചെയ്യുക.");
            setIsSyncingState(false);
            return;
          }
          if (freshUst.isPinLocked) {
            clearStickySession("അക്കൗണ്ട് ലോക്ക് ചെയ്തിരിക്കുകയാണ്.");
            setLockedUsthadInfo({
              usthadId: freshUst.id,
              usthadName: freshUst.name,
              classLevel: normalizeHubClass(freshUst.classLevel),
              division: freshUst.division || "All",
              sadarWhatsapp: snap.meta.madrasaWhatsapp || "",
            });
            setIsSyncingState(false);
            return;
          }
          setLoggedInUsthad(freshUst);
          const scoped = buildScopedStateFromSnapshot(snap, freshUst);
          applyScopedStateToDrafts(scoped, freshUst, forceOverwrite);
          setIsSyncingState(false);
          return;
        }

        // Local fallback
        const localScoped = buildLocalScopedState(ust);
        applyScopedStateToDrafts(localScoped, ust, forceOverwrite);
      } catch (err: any) {
        showToast(err?.message || "സെർവർ സിങ്ക് പരാജയപ്പെട്ടു.", "error");
      } finally {
        setIsSyncingState(false);
      }
    },
    [
      instId,
      isDemoMode,
      applyScopedStateToDrafts,
      buildScopedStateFromSnapshot,
      buildLocalScopedState,
      clearStickySession,
      showToast,
    ]
  );

  useEffect(() => {
    if (loggedInUsthad && activePin && !isDemoMode && !metaLoading) {
      fetchFreshState(loggedInUsthad, activePin, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metaLoading]);

  // Auto-sync default cohort when usthad changes
  useEffect(() => {
    if (!loggedInUsthad) return;
    const cohorts = getUsthadAssignedCohorts(loggedInUsthad);
    const valid = cohorts.some(
      (c) => c.classLevel === activeCohort.classLevel && c.division === activeCohort.division
    );
    if (!valid && cohorts[0]) {
      setActiveCohort(cohorts[0]);
    }
  }, [loggedInUsthad, activeCohort.classLevel, activeCohort.division]);

  const handleInPlaceTimerRefresh = useCallback(() => {
    setTimerRefreshTick((n) => n + 1);
    if (loggedInUsthad && activePin && !isDemoMode) {
      fetchFreshState(loggedInUsthad, activePin, false);
    }
  }, [loggedInUsthad, activePin, isDemoMode, fetchFreshState]);

  const handleManualOutboxSync = async () => {
    if (!loggedInUsthad || isDemoMode) return;
    const cfg = loadSheetsConfig();
    if (!cfg?.spreadsheetId || !cfg?.bridgeUrl) {
      showToast("സെർവർ കണക്ഷൻ ലഭ്യമല്ല.", "error");
      return;
    }
    const items = loadPendingUsthadOutbox(instId, loggedInUsthad.id);
    if (items.length === 0) {
      await fetchFreshState(loggedInUsthad, activePin, false);
      return;
    }

    setConfirmOptions({
      title: "ക്ലൗഡിലേക്ക് സിങ്ക് ചെയ്യണോ?",
      message: `ഫോണിൽ സേവ് ചെയ്ത ${items.length} മാറ്റങ്ങൾ സെൻട്രൽ സെർവറിലേക്ക് അയക്കാൻ തയ്യാറാണ്.`,
      confirmText: "സിങ്ക് ചെയ്യുക",
      cancelText: "പിന്നീട്",
      type: "info",
      icon: "upload",
      onConfirm: async () => {
        setManualOutboxSyncBusy(true);
        let syncedCount = 0;
        try {
          const { withSyncRetry, detectClockSkew } = await import("../utils/multiDeviceSync");
          const hasTarbiyahOutbox = items.some((ob) => ob.kind === "tarbiyah_class_save");
          let remoteSnap: any = null;
          if (hasTarbiyahOutbox) {
            try {
              const retried = await withSyncRetry(
                () =>
                  pullFullWorkspaceFromSheet(cfg.spreadsheetId, {
                    bridgeUrl: cfg.bridgeUrl,
                    madrasaId: instId,
                  }),
                { maxRetries: 1, baseDelayMs: 650 }
              );
              remoteSnap = retried.result;
            } catch {
              showToast(
                "മറ്റു ഡിവൈസുകളിലെ മാർക്ക് വായിക്കാൻ കഴിഞ്ഞില്ല. ഓവർറൈറ്റ് ഒഴിവാക്കാൻ സിങ്ക് നിർത്തിവെച്ചു — വീണ്ടും ശ്രമിക്കുക.",
                "error"
              );
              return;
            }
          }

          const skew = remoteSnap
            ? detectClockSkew([
                remoteSnap?.meta?.updatedAt,
                ...(remoteSnap?.cycles || []).map((c: any) => c.updatedAt),
              ])
            : { hasSkew: false, maxAheadMinutes: 0 };

          for (const ob of items) {
            if (ob.kind === "tarbiyah_class_save" && ob.payload?.records) {
              const entries = Object.entries(ob.payload.records as Record<string, StudentTarbiyahRecord>);
              const clsKey = normalizeHubClass(ob.classKey);
              const remoteCycle = (remoteSnap?.cycles || []).find(
                (c: any) => c.id === ob.payload.cycleId
              );
              const remoteClsRecs = remoteCycle?.records?.[clsKey] || {};
              for (const [sid, rec] of entries) {
                const remoteRec = remoteClsRecs[sid];
                const safeRec = remoteRec
                  ? mergeTarbiyahStudentRecords(
                      remoteRec,
                      rec,
                      remoteCycle?.questions,
                      remoteCycle
                    )
                  : rec;
                const res = await upsertSingleTarbiyahRecordToSheet(
                  cfg.spreadsheetId,
                  {
                    cycleId: ob.payload.cycleId,
                    className: clsKey,
                    studentId: sid,
                    studentName: safeRec.studentName,
                    admissionNo: safeRec.admissionNumber,
                    record: safeRec,
                  },
                  { bridgeUrl: cfg.bridgeUrl, madrasaId: instId }
                );
                if (!res.ok) throw new Error("സെർവറിലേക്ക് സേവ് ചെയ്യാൻ സാധിച്ചില്ല.");
              }
              removeUsthadOutboxItem(instId, loggedInUsthad.id, ob.dedupKey);
              syncedCount++;
            } else {
              const res = await appendPatchEntryToSheet(
                cfg.spreadsheetId,
                {
                  id: ob.id,
                  type: "usthad_patch",
                  targetId: loggedInUsthad.id,
                  payload: {
                    usthadName: loggedInUsthad.name,
                    kind: ob.kind,
                    classKey: ob.classKey,
                    ...ob.payload,
                  },
                  status: "pending",
                  createdAt: ob.createdAt,
                },
                { bridgeUrl: cfg.bridgeUrl, madrasaId: instId }
              );
              if (!res.ok) throw new Error("സെർവറിലേക്ക് സേവ് ചെയ്യാൻ സാധിച്ചില്ല.");
              removeUsthadOutboxItem(instId, loggedInUsthad.id, ob.dedupKey);
              syncedCount++;
            }
          }
          syncOutboxState(loggedInUsthad.id);
          if (skew.hasSkew) {
            showToast(
              `✅ ${syncedCount} മാറ്റങ്ങൾ സിങ്ക് ചെയ്തു! (⚠️ ഫോൺ സമയം ${skew.maxAheadMinutes} മിനിറ്റ് പിന്നിലാണ് — Automatic Date & Time ഓൺ ചെയ്യുക.)`,
              "error"
            );
          } else {
            showToast(`✅ ${syncedCount} മാറ്റങ്ങൾ സുരക്ഷിതമായി സെർവറിലേക്ക് സിങ്ക് ചെയ്തു!`);
          }
          await fetchFreshState(loggedInUsthad, activePin, false);
        } catch (err: any) {
          showToast(err?.message || "സെർവർ സിങ്ക് പരാജയപ്പെട്ടു.", "error");
        } finally {
          setManualOutboxSyncBusy(false);
        }
      },
    });
  };

  // --- LOGIN LOGIC ---
  const loginDemoUsthad = (u: CentralUsthad) => {
    setLoggedInUsthad(u);
    setActivePin(u.pin || "111111");
    setPortalState(buildDemoUsthadPortalState(u));
    const cohorts = getUsthadAssignedCohorts(u);
    if (cohorts[0]) setActiveCohort(cohorts[0]);
    setPinInput("");
    setLoginError("");
  };

  const handleLogin = async (pinOverride?: string) => {
    const cleanPin = (pinOverride !== undefined ? pinOverride : pinInput).trim();
    if (!selectedUsthadId) {
      setLoginError("ദയവായി നിങ്ങളുടെ പേര് തിരഞ്ഞെടുക്കുക.");
      return;
    }
    if (cleanPin.length < 4) {
      setLoginError("ദയവായി 6 അക്ക PIN നൽകുക.");
      return;
    }

    const matched = sheetUsthads.find((u) => u.id === selectedUsthadId && u.isActive !== false);
    if (!matched) {
      setLoginError("ഉസ്താദ് വിവരം കണ്ടെത്താനായില്ല.");
      return;
    }

    if (matched.isPinLocked) {
      setLockedUsthadInfo({
        usthadId: matched.id,
        usthadName: matched.name,
        classLevel: normalizeHubClass(matched.classLevel),
        division: matched.division || "All",
        sadarWhatsapp: publicMeta?.sadarWhatsapp || "",
      });
      return;
    }

    setLoginLoading(true);
    setLoginStatusText("PIN പരിശോധിക്കുന്നു...");
    setLoginError("");

    await new Promise((r) => setTimeout(r, 150));

    if (String(matched.pin || "").trim() === cleanPin) {
      setFailCountMap((prev) => ({ ...prev, [matched.id]: 0 }));
      setLoggedInUsthad(matched);
      setActivePin(cleanPin);
      if (!isDemoMode) {
        persistStickySession(matched, cleanPin);
      }
      const cohorts = getUsthadAssignedCohorts(matched);
      const initialCohort = cohorts[0] || {
        classLevel: normalizeHubClass(matched.classLevel),
        division: normalizeUsthadDivisionScope(matched.division || "All"),
      };
      setActiveCohort(initialCohort);

      if (isDemoMode) {
        const demoState = buildDemoUsthadPortalState(matched);
        applyScopedStateToDrafts(demoState, matched, true, initialCohort);
      } else if (latestSnapshot) {
        const scoped = buildScopedStateFromSnapshot(latestSnapshot, matched);
        applyScopedStateToDrafts(scoped, matched, true, initialCohort);
      } else {
        const localScoped = buildLocalScopedState(matched);
        applyScopedStateToDrafts(localScoped, matched, true, initialCohort);
      }

      setPinInput("");
      setLoginLoading(false);
      return;
    }

    const nextFails = (failCountMap[matched.id] || 0) + 1;
    setFailCountMap((prev) => ({ ...prev, [matched.id]: nextFails }));
    setPinInput("");
    setLoginLoading(false);

    if (nextFails >= 5) {
      const lockedAtIso = new Date().toISOString();
      setLockedUsthadInfo({
        usthadId: matched.id,
        usthadName: matched.name,
        classLevel: normalizeHubClass(matched.classLevel),
        division: matched.division || "All",
        lockedAt: lockedAtIso,
        sadarWhatsapp: publicMeta?.sadarWhatsapp || "",
        errorMsg: "തുടർച്ചയായി 5 തവണ തെറ്റായ PIN നൽകിയതിനാൽ അക്കൗണ്ട് ലോക്കായി.",
      });
      setSheetUsthads((prev) =>
        prev.map((u) =>
          u.id === matched.id
            ? { ...u, isPinLocked: true, pinLockedAt: lockedAtIso, failedPinAttempts: nextFails }
            : u
        )
      );
      setPublicMeta((prev) =>
        prev
          ? {
              ...prev,
              usthadList: prev.usthadList.map((u) =>
                u.id === matched.id ? { ...u, isPinLocked: true, pinLockedAt: lockedAtIso } : u
              ),
            }
          : prev
      );
      const cfg = loadSheetsConfig();
      if (!isDemoMode && cfg?.spreadsheetId && cfg?.bridgeUrl) {
        void appendPatchEntryToSheet(
          cfg.spreadsheetId,
          {
            id: `${Date.now()}_lock`,
            type: "usthad_patch",
            targetId: matched.id,
            payload: {
              kind: "pin_lock_alert",
              usthadId: matched.id,
              usthadName: matched.name,
              classLevel: normalizeHubClass(matched.classLevel),
              division: matched.division || "All",
              failedAttempts: nextFails,
              lockedAt: lockedAtIso,
            },
            status: "pending",
            createdAt: lockedAtIso,
          },
          { bridgeUrl: cfg.bridgeUrl, madrasaId: instId }
        ).catch(() => {});
      }
    } else {
      setCooldownRemainingSec(nextFails >= 3 ? 10 : 0);
      const remainingAttempts = 5 - nextFails;
      if (remainingAttempts === 1) {
        setLoginError("⚠️ സുരക്ഷാ മുന്നറിയിപ്പ്: PIN തെറ്റാണ്! ഇനി 1 അവസരം മാത്രം ബാക്കി. വീണ്ടും തെറ്റിയാൽ അക്കൗണ്ട് സുരക്ഷയ്ക്കായി ലോക്ക് ആകും.");
      } else {
        setLoginError(`PIN ശരിയല്ല. (ഇനി ${remainingAttempts} അവസരങ്ങൾ കൂടി ബാക്കിയുണ്ട്)`);
      }
    }
  };

  // --- SCOPED COMPUTATIONS ---
  const assignedCohorts = useMemo(
    () => (loggedInUsthad ? getUsthadAssignedCohorts(loggedInUsthad) : []),
    [loggedInUsthad]
  );
  const assignedClass = activeCohort.classLevel;
  const assignedDiv = activeCohort.division;
  const activeCohortShort = formatCohortShortLabel(activeCohort);
  const activeCohortFull = formatCohortFullLabel(activeCohort);

  const perms = useMemo(
    () => ({ ...DEFAULT_USTHAD_PERMISSIONS, ...(loggedInUsthad?.permissions || {}) }),
    [loggedInUsthad]
  );
  const canEditStudents = perms.canEditStudents !== false;
  const canResetParentPin = perms.canResetParentPin !== false;
  const canManageTarbiyah = perms.canManageTarbiyah !== false;
  const canUnlockParentEntry = perms.canUnlockParentEntry === true;
  const canPrintClassReports = perms.canPrintClassReports !== false;

  const allowedTabs = useMemo(() => {
    const list: { id: UsthadPortalTab; label: string; icon: any }[] = [
      { id: "home", label: "ഹോം", icon: Home },
      { id: "students", label: "വിദ്യാർത്ഥികൾ", icon: Users },
    ];
    if (canManageTarbiyah) {
      list.push({ id: "tarbiyah", label: "തർബിയ്യത്ത്", icon: HeartHandshake });
    }
    return list;
  }, [canManageTarbiyah]);

  const scopedStudents = useMemo(() => {
    const raw = portalState?.students || [];
    return raw
      .filter((s) => doesStudentMatchCohort(s, activeCohort))
      .sort((a, b) => {
        const ra = parseInt(String(a.rollNo ?? a.rollNumber ?? "999"), 10) || 999;
        const rb = parseInt(String(b.rollNo ?? b.rollNumber ?? "999"), 10) || 999;
        if (ra !== rb) return ra - rb;
        return (a.name || "").localeCompare(b.name || "");
      });
  }, [portalState?.students, activeCohort]);

  const activePinSource: StudentPinSourceType =
    portalState?.madrasaProfile?.studentPinSource || "dob";
  const passwordFieldMeta = getPasswordFieldMetaMl(activePinSource);

  const missingPasswordStudents = useMemo(
    () => scopedStudents.filter((s) => isStudentPasswordMissing(s, activePinSource)),
    [scopedStudents, activePinSource]
  );

  const pendingPinResetStudents = useMemo(
    () => scopedStudents.filter((s) => s.pinResetRequest?.status === "pending"),
    [scopedStudents]
  );

  const boysCount = useMemo(
    () => scopedStudents.filter((s) => s.gender !== "Female").length,
    [scopedStudents]
  );
  const girlsCount = useMemo(
    () => scopedStudents.filter((s) => s.gender === "Female").length,
    [scopedStudents]
  );

  const tarbiyahCyclesList = useMemo(() => {
    const list =
      Array.isArray(portalState?.tarbiyahCyclesList) && portalState.tarbiyahCyclesList.length > 0
        ? portalState.tarbiyahCyclesList
        : portalState?.tarbiyahCycle
        ? [portalState.tarbiyahCycle]
        : [];
    return list.filter(
      (c: any) =>
        c &&
        !c.isArchived &&
        c.status !== "draft" &&
        isClassApplicableToTarbiyahCycle(c, assignedClass)
    );
  }, [portalState?.tarbiyahCyclesList, portalState?.tarbiyahCycle, assignedClass]);

  const activeTarbiyahCycle: TarbiyahCycle | null = useMemo(() => {
    if (tarbiyahCyclesList.length === 0) return null;
    return (
      tarbiyahCyclesList.find((c: any) => c?.id === selectedTarbiyahCycleId) ||
      tarbiyahCyclesList[0] ||
      null
    );
  }, [tarbiyahCyclesList, selectedTarbiyahCycleId]);

  const isGamifiedTarbiyah = activeTarbiyahCycle?.uiStyle !== "classic";

  const isTarbiyahTeacherNotStarted = useMemo(() => {
    return Boolean(
      activeTarbiyahCycle?.teacherStartDate &&
        isUsthadBeforeStartTimestamp(activeTarbiyahCycle.teacherStartDate)
    );
  }, [activeTarbiyahCycle?.teacherStartDate]);

  const isTarbiyahTeacherLocked = useMemo(() => {
    if (activeTarbiyahCycle?.isTeacherWindowOpen === false) return true;
    if (isTarbiyahTeacherNotStarted) return true;
    if (activeTarbiyahCycle?.teacherDeadline && isDeadlineExpired(activeTarbiyahCycle.teacherDeadline)) {
      return true;
    }
    return false;
  }, [
    activeTarbiyahCycle?.isTeacherWindowOpen,
    isTarbiyahTeacherNotStarted,
    activeTarbiyahCycle?.teacherDeadline,
  ]);

  const allTarbiyahQuestions: TarbiyahQuestion[] = useMemo(() => {
    const qs: TarbiyahQuestion[] =
      Array.isArray(activeTarbiyahCycle?.questions) && activeTarbiyahCycle.questions.length > 0
        ? activeTarbiyahCycle.questions
        : DEFAULT_TARBIYAH_QUESTIONS;
    return qs.filter((q) => q.enabled);
  }, [activeTarbiyahCycle?.questions]);

  const teacherQuestions: TarbiyahQuestion[] = useMemo(
    () => sortQuestionsPinnedFirst(allTarbiyahQuestions.filter(isTarbiyahTeacherQuestion)),
    [allTarbiyahQuestions]
  );

  const parentQuestions: TarbiyahQuestion[] = useMemo(
    () => sortQuestionsPinnedFirst(allTarbiyahQuestions.filter(isTarbiyahParentQuestion)),
    [allTarbiyahQuestions]
  );

  const usthadTermBounds = useMemo(
    () => resolveCycleTermDateBounds(activeTarbiyahCycle, "teacher"),
    [activeTarbiyahCycle]
  );

  const clampedTarbiyahDateYmd = useMemo(() => {
    let d = selectedTarbiyahDateYmd || usthadTermBounds.maxEditableYmd;
    if (d < usthadTermBounds.startYmd) d = usthadTermBounds.startYmd;
    if (d > usthadTermBounds.maxEditableYmd) d = usthadTermBounds.maxEditableYmd;
    return d;
  }, [selectedTarbiyahDateYmd, usthadTermBounds]);

  useEffect(() => {
    if (clampedTarbiyahDateYmd !== selectedTarbiyahDateYmd) {
      setSelectedTarbiyahDateYmd(clampedTarbiyahDateYmd);
    }
  }, [clampedTarbiyahDateYmd, selectedTarbiyahDateYmd]);

  const isBackdatedTarbiyahDate = clampedTarbiyahDateYmd < usthadTermBounds.todayYmd;
  const effectiveTeacherEvalMs = useMemo(
    () => (isBackdatedTarbiyahDate ? ymdToMiddayIstMs(clampedTarbiyahDateYmd) : Date.now()),
    [isBackdatedTarbiyahDate, clampedTarbiyahDateYmd]
  );
  const teacherEvalOptions = useMemo(
    () =>
      isBackdatedTarbiyahDate
        ? { backdatedBypassTimeWindow: true, targetPeriodKeyOverride: clampedTarbiyahDateYmd }
        : { targetPeriodKeyOverride: clampedTarbiyahDateYmd },
    [isBackdatedTarbiyahDate, clampedTarbiyahDateYmd]
  );
  const teacherDateLock = useMemo(
    () => evaluateDateLockStatus(activeTarbiyahCycle || undefined, clampedTarbiyahDateYmd, "teacher"),
    [activeTarbiyahCycle, clampedTarbiyahDateYmd]
  );
  const isSelectedDateHoliday = Boolean(
    activeTarbiyahCycle?.cadenceSchedules?.daily?.skippedDates?.includes(clampedTarbiyahDateYmd)
  );

  const tarbiyahAnalytics = useMemo(() => {
    const clsRecords: Record<string, StudentTarbiyahRecord> = {};
    Object.entries(activeTarbiyahCycle?.records || {}).forEach(([k, recMap]) => {
      if (k !== assignedClass && normalizeHubClass(k) === assignedClass && recMap) {
        Object.assign(clsRecords, recMap);
      }
    });
    if (activeTarbiyahCycle?.records?.[assignedClass]) {
      Object.assign(clsRecords, activeTarbiyahCycle.records[assignedClass]);
    }
    const round2 = (n: number): number => (Number.isFinite(n) ? Number(n.toFixed(2)) : 0);
    const getQuestionBonusMax = (q: TarbiyahQuestion) =>
      q.bonusConfig?.enabled && Number(q.bonusConfig.points) > 0 ? Number(q.bonusConfig.points) : 0;

    const maxTeacherPts = round2(
      teacherQuestions.reduce(
        (s, q) => s + computeTarbiyahQuestionMaxPoints(q) + getQuestionBonusMax(q),
        0
      )
    );
    const maxParentPts = round2(
      parentQuestions.reduce(
        (s, q) => s + computeTarbiyahQuestionMaxPoints(q) + getQuestionBonusMax(q),
        0
      )
    );
    const checkpoints = activeTarbiyahCycle?.publishHistory || [];
    const hasCheckpoints = checkpoints.length > 0;
    const skippedDates = activeTarbiyahCycle?.cadenceSchedules?.daily?.skippedDates;
    const skippedWeeks = activeTarbiyahCycle?.cadenceSchedules?.weekly?.skippedWeeks;

    const rows = scopedStudents.map((st) => {
      const rec: StudentTarbiyahRecord | undefined = clsRecords[st.id];
      const tScores = tarbiyahDraftMap[st.id] || {};
      const tBonusFlags = tarbiyahBonusDraftMap[st.id] || {};
      const tChecklist = tarbiyahChecklistDraftMap[st.id] || {};
      const tNamaz = tarbiyahNamazDraftMap[st.id] || {};
      const hasDraftOverride = Boolean(
        tarbiyahDraftMap[st.id] ||
          tarbiyahBonusDraftMap[st.id] ||
          tarbiyahChecklistDraftMap[st.id] ||
          tarbiyahNamazDraftMap[st.id]
      );

      const previewMerged = hasDraftOverride
        ? mergeSidePeriodSubmission({
            questions: allTarbiyahQuestions,
            existingRec: rec,
            side: "teacher",
            periodBaseScores: tScores,
            periodBonusChecked: tBonusFlags,
            periodChecklistSelections: tChecklist,
            periodNamazDetails: tNamaz,
            studentMeta: {
              studentId: st.id,
              studentName: st.name || "",
              classLevel: assignedClass,
              division: st.division,
            },
            evaluatorName: loggedInUsthad?.name || "ഉസ്താദ്",
            nowMs: effectiveTeacherEvalMs,
            cycle: activeTarbiyahCycle || undefined,
            targetPeriodKeyOverride: isBackdatedTarbiyahDate ? clampedTarbiyahDateYmd : undefined,
            skippedDates,
            skippedWeeks,
          })
        : rec;

      const teacherPts = round2(previewMerged?.totalTeacherPoints ?? 0);
      const parentScores = rec?.parentScores || {};
      const parentBasePts: number =
        parentQuestions.length > 0
          ? parentQuestions.reduce((sum, q) => sum + Math.max(0, Number(parentScores[q.id]) || 0), 0)
          : Object.values(parentScores).reduce<number>((sum, v) => sum + Math.max(0, Number(v) || 0), 0);
      const parentBonusPts = parentQuestions.reduce((sum, q) => {
        const bMax = getQuestionBonusMax(q);
        if (bMax <= 0) return sum;
        return sum + Math.min(bMax, Math.max(0, Number(rec?.parentBonusScores?.[q.id]) || 0));
      }, 0);
      const parentPts = round2(
        typeof rec?.totalParentPoints === "number"
          ? Math.max(0, rec.totalParentPoints)
          : parentBasePts + (Object.keys(parentScores).length > 0 ? parentBonusPts : 0)
      );

      const usthadPendEval = evaluateSideActivePeriodCompletion(
        teacherQuestions,
        previewMerged,
        "teacher",
        activeTarbiyahCycle || undefined,
        effectiveTeacherEvalMs,
        teacherEvalOptions
      );
      const parentPendEval = evaluateSideActivePeriodCompletion(
        parentQuestions,
        rec,
        "parent",
        activeTarbiyahCycle || undefined
      );
      const savedUsthadPendEval = evaluateSideActivePeriodCompletion(
        teacherQuestions,
        rec,
        "teacher",
        activeTarbiyahCycle || undefined,
        effectiveTeacherEvalMs,
        teacherEvalOptions
      );

      const savedTeacherDone =
        savedUsthadPendEval.openQuestionCount > 0
          ? savedUsthadPendEval.pendingBuckets.length === 0
          : teacherQuestions.length > 0
          ? teacherQuestions.every(
              (q) =>
                typeof rec?.teacherScores?.[q.id] === "number" &&
                !Number.isNaN(rec.teacherScores[q.id])
            )
          : true;

      const teacherDone =
        usthadPendEval.openQuestionCount > 0
          ? usthadPendEval.pendingBuckets.length === 0
          : teacherQuestions.length > 0
          ? teacherQuestions.every(
              (q) =>
                (typeof tScores[q.id] === "number" && !Number.isNaN(tScores[q.id])) ||
                (typeof rec?.teacherScores?.[q.id] === "number" &&
                  !Number.isNaN(rec.teacherScores[q.id]))
            )
          : true;

      const parentDone =
        parentPendEval.openQuestionCount > 0
          ? parentPendEval.pendingBuckets.length === 0
          : Boolean(rec?.parentVerified);
      const pendingParentBuckets =
        parentPendEval.pendingBuckets.length > 0
          ? parentPendEval.pendingBuckets
          : parentPendEval.openBuckets;

      const maxTeacherActual = round2(
        previewMerged && previewMerged.maxTeacherPoints > 0
          ? previewMerged.maxTeacherPoints
          : maxTeacherPts
      );
      const maxParentActual = round2(
        rec && rec.maxParentPoints > 0
          ? rec.maxParentPoints
          : maxParentPts
      );
      const maxTotal = round2(maxTeacherActual + maxParentActual);
      const totalScore = round2(teacherPts + parentPts);
      const percentage =
        maxTotal > 0 ? Math.min(100, Math.max(0, Math.round((totalScore / maxTotal) * 100))) : 0;
      const breakdown = computeStudentPublishBreakdown(
        checkpoints,
        assignedClass,
        st.id,
        totalScore,
        maxTotal
      );

      return {
        student: st,
        record: rec,
        previewRecord: previewMerged,
        teacherPts,
        parentPts,
        maxTeacherActual,
        maxParentActual,
        totalScore,
        maxTotalScore: maxTotal,
        percentage,
        rank: 0,
        savedTeacherDone,
        teacherDone,
        parentDone,
        pendingParentBuckets,
        usthadPendingCount: usthadPendEval.pendingCount,
        parentPendingCount: parentPendEval.pendingCount,
        previousPublishedScore: breakdown.previousScore,
        newSinceLastPublish: breakdown.latestDeltaScore,
      };
    });

    const fairTeacherMax = rows.reduce((m, r) => Math.max(m, r.maxTeacherActual), maxTeacherPts);
    const fairParentMax = rows.reduce((m, r) => Math.max(m, r.maxParentActual), maxParentPts);
    const fairClassTotalMax = round2(Math.max(1, fairTeacherMax + fairParentMax));

    const pendingUsthad = rows.filter((r) => !r.teacherDone);
    const pendingParents = rows.filter((r) => !r.parentDone);
    const bothCompleted = rows.filter((r) => r.teacherDone && r.parentDone);
    const rankedRows = rows
      .map((r) => {
        const fairPct =
          fairClassTotalMax > 0
            ? Math.min(100, Math.max(0, Math.round((r.totalScore / fairClassTotalMax) * 100)))
            : 0;
        const fairBreakdown = computeStudentPublishBreakdown(
          checkpoints,
          assignedClass,
          r.student.id,
          r.totalScore,
          fairClassTotalMax
        );
        return {
          ...r,
          maxTotalScore: fairClassTotalMax,
          percentage: fairPct,
          previousPublishedScore: fairBreakdown.previousScore,
          newSinceLastPublish: fairBreakdown.latestDeltaScore,
        };
      })
      .sort((a, b) => {
        if (b.percentage !== a.percentage) return b.percentage - a.percentage;
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        return String(a.student.name || "").localeCompare(String(b.student.name || ""));
      });

    let currentRank = 1;
    rankedRows.forEach((item, idx) => {
      if (
        idx > 0 &&
        (item.percentage < rankedRows[idx - 1].percentage ||
          item.totalScore < rankedRows[idx - 1].totalScore)
      ) {
        currentRank = idx + 1;
      }
      item.rank = currentRank;
    });

    return {
      maxTeacherPts,
      maxParentPts,
      fairTeacherMax,
      fairParentMax,
      fairClassTotalMax,
      hasCheckpoints,
      rows,
      entrySortedRows: rows,
      pendingUsthad,
      pendingParents,
      bothCompleted,
      rankedRows,
      usthadDoneCount: rows.filter((r) => r.teacherDone).length,
      parentDoneCount: rows.filter((r) => r.parentDone).length,
    };
  }, [
    activeTarbiyahCycle,
    assignedClass,
    scopedStudents,
    teacherQuestions,
    parentQuestions,
    allTarbiyahQuestions,
    tarbiyahDraftMap,
    tarbiyahBonusDraftMap,
    tarbiyahChecklistDraftMap,
    tarbiyahNamazDraftMap,
    loggedInUsthad?.name,
    effectiveTeacherEvalMs,
    teacherEvalOptions,
    isBackdatedTarbiyahDate,
    clampedTarbiyahDateYmd,
  ]);

  const applyTarbiyahDraftsForCycleDate = useCallback(
    (cycle: any, dateYmd: string) => {
      const rawClsRecs: Record<string, any> = {};
      Object.entries(cycle?.records || {}).forEach(([k, recMap]) => {
        if (k !== assignedClass && normalizeHubClass(k) === assignedClass && recMap && typeof recMap === "object") {
          Object.assign(rawClsRecs, recMap);
        }
      });
      if (cycle?.records?.[assignedClass]) {
        Object.assign(rawClsRecs, cycle.records[assignedClass]);
      }
      const clsRecs =
        assignedDiv === "All"
          ? rawClsRecs
          : Object.fromEntries(
              Object.entries(rawClsRecs).filter(
                ([, rec]: [string, any]) => normalizeHubDivision(rec?.division) === assignedDiv
              )
            );
      const extracted = extractTeacherDraftForCycle(clsRecs, cycle?.questions, cycle, dateYmd);
      setTarbiyahDraftMap(extracted.scores);
      setTarbiyahBonusDraftMap(extracted.bonus);
      setTarbiyahChecklistDraftMap(extracted.checklist);
      setTarbiyahNamazDraftMap(extracted.namaz);
      setHasUnsavedTarbiyah(false);
    },
    [assignedClass, assignedDiv]
  );

  const handleRequestTarbiyahDateChange = useCallback(
    (rawNextYmd: string) => {
      if (!activeTarbiyahCycle) return;
      let nextYmd = rawNextYmd.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nextYmd)) return;
      if (nextYmd < usthadTermBounds.startYmd) nextYmd = usthadTermBounds.startYmd;
      if (nextYmd > usthadTermBounds.maxEditableYmd) nextYmd = usthadTermBounds.maxEditableYmd;
      if (nextYmd === clampedTarbiyahDateYmd) return;

      const commitSwitch = () => {
        selectedTarbiyahDateYmdRef.current = nextYmd;
        setSelectedTarbiyahDateYmd(nextYmd);
        applyTarbiyahDraftsForCycleDate(activeTarbiyahCycle, nextYmd);
      };

      const isOpeningPastDate = nextYmd < usthadTermBounds.todayYmd;
      const pastDateLabel = formatYmdWithWeekdayMl(nextYmd);
      const todayDateLabel = formatYmdWithWeekdayMl(usthadTermBounds.todayYmd);

      const promptPastDateThenSwitch = () => {
        setConfirmOptions({
          title: `പഴയ തീയതി: ${pastDateLabel}`,
          message: `ഇന്നത്തെ (${todayDateLabel}) എൻട്രിയല്ല, കഴിഞ്ഞ ദിവസമായ ${pastDateLabel}-ലെ മാർക്കുകളാണ് തുറക്കാൻ പോകുന്നത്.`,
          subMessage: `തിരഞ്ഞെടുത്ത തീയതി: ${pastDateLabel}  •  ഇന്ന്: ${todayDateLabel}`,
          confirmText: `${pastDateLabel} തുടരാം`,
          cancelText: "വേണ്ട",
          type: "warning",
          icon: "warning",
          onConfirm: commitSwitch,
        });
      };

      if (hasUnsavedTarbiyah) {
        setConfirmOptions({
          title: "സേവ് ചെയ്യാത്ത മാറ്റങ്ങൾ",
          message: `${formatYmdWithWeekdayMl(clampedTarbiyahDateYmd)}-ലെ സേവ് ചെയ്യാത്ത മാർക്കുകൾ നഷ്ടപ്പെടും. തീയതി മാറ്റണോ?`,
          confirmText: "തീയതി മാറ്റുക",
          cancelText: "റദ്ദാക്കുക",
          type: "warning",
          icon: "warning",
          onConfirm: isOpeningPastDate ? promptPastDateThenSwitch : commitSwitch,
        });
        return;
      }
      if (isOpeningPastDate) {
        promptPastDateThenSwitch();
        return;
      }
      commitSwitch();
    },
    [
      activeTarbiyahCycle,
      usthadTermBounds.startYmd,
      usthadTermBounds.maxEditableYmd,
      usthadTermBounds.todayYmd,
      clampedTarbiyahDateYmd,
      hasUnsavedTarbiyah,
      applyTarbiyahDraftsForCycleDate,
    ]
  );

  const handleSelectTarbiyahCycle = useCallback(
    (cycle: any) => {
      if (!cycle?.id || cycle.id === activeTarbiyahCycle?.id) return;
      setSelectedTarbiyahCycleId(cycle.id);
      const bounds = resolveCycleTermDateBounds(cycle, "teacher");
      let nextDate = selectedTarbiyahDateYmdRef.current || bounds.maxEditableYmd;
      if (nextDate < bounds.startYmd) nextDate = bounds.startYmd;
      if (nextDate > bounds.maxEditableYmd) nextDate = bounds.maxEditableYmd;
      selectedTarbiyahDateYmdRef.current = nextDate;
      setSelectedTarbiyahDateYmd(nextDate);
      applyTarbiyahDraftsForCycleDate(cycle, nextDate);
    },
    [activeTarbiyahCycle?.id, applyTarbiyahDraftsForCycleDate]
  );

  // --- MUTATING ACTIONS WITH GOOGLE SHEETS + EXPLICIT CONFIRMMODAL ---
  const saveLocallyToTarbiyahStore = useCallback(
    (targetCycleId: string, recordsPatch: Record<string, StudentTarbiyahRecord>) => {
      try {
        const store = loadTarbiyahV2Store(instId);
        const nextCycles = store.cycles.map((c) =>
          c.id === targetCycleId
            ? {
                ...c,
                records: {
                  ...(c.records || {}),
                  [assignedClass]: {
                    ...(c.records?.[assignedClass] || {}),
                    ...recordsPatch,
                  },
                },
                updatedAt: new Date().toISOString(),
              }
            : c
        );
        saveTarbiyahV2StoreLocally(instId, {
          ...store,
          cycles: nextCycles,
          updatedAt: new Date().toISOString(),
        });
      } catch {}
    },
    [instId, assignedClass]
  );

  const executeTarbiyahCloudSave = async (
    targetCycleId: string,
    recordsPatch: Record<string, StudentTarbiyahRecord>
  ) => {
    if (!loggedInUsthad) return;
    setIsSavingPatch(true);

    try {
      if (isDemoMode) {
        applyDemoUsthadSyncPatch(
          loggedInUsthad,
          "tarbiyah_class_save",
          { cycleId: targetCycleId, division: assignedDiv, records: recordsPatch },
          assignedClass
        );
        setHasUnsavedTarbiyah(false);
        showToast("✅ ഡെമോ തർബിയ്യത്ത് സ്കോറുകൾ സേവ് ചെയ്തു!");
        return;
      }

      const cfg = loadSheetsConfig();
      if (!cfg?.spreadsheetId || !cfg?.bridgeUrl) {
        saveLocallyToTarbiyahStore(targetCycleId, recordsPatch);
        setHasUnsavedTarbiyah(false);
        showToast("✅ ഈ ഡിവൈസിൽ തർബിയ്യത്ത് സ്കോറുകൾ സേവ് ചെയ്തു.");
        return;
      }

      // Mandatory pre-pull guard so concurrent Parent marks in Tarbiyah_Records are preserved
      let mergedPatch: Record<string, StudentTarbiyahRecord> = { ...recordsPatch };
      let prePullFailed = false;
      try {
        const { withSyncRetry, detectClockSkew } = await import("../utils/multiDeviceSync");
        const retried = await withSyncRetry(
          () =>
            pullFullWorkspaceFromSheet(cfg.spreadsheetId, {
              bridgeUrl: cfg.bridgeUrl,
              madrasaId: instId,
            }),
          { maxRetries: 1, baseDelayMs: 650 }
        );
        const remoteSnap = retried.result;
        const skew = detectClockSkew([
          remoteSnap?.meta?.updatedAt,
          ...(remoteSnap?.cycles || []).map((c) => c.updatedAt),
        ]);
        if (skew.hasSkew) {
          showToast(
            `⚠️ ഈ ഫോണിന്റെ തീയതി/സമയം ഏകദേശം ${skew.maxAheadMinutes} മിനിറ്റ് പിന്നിലാണ്. ശരിയായ സമയം (Automatic Date & Time) ഓൺ ചെയ്യുക.`,
            "error"
          );
        }
        const remoteCycle = (remoteSnap?.cycles || []).find((c) => c.id === targetCycleId);
        const remoteClsRecs = remoteCycle?.records?.[assignedClass] || {};
        const qs = remoteCycle?.questions || activeTarbiyahCycle?.questions;
        Object.keys(mergedPatch).forEach((sid) => {
          const remoteRec = remoteClsRecs[sid];
          if (remoteRec) {
            mergedPatch[sid] = mergeTarbiyahStudentRecords(
              remoteRec,
              mergedPatch[sid],
              qs,
              remoteCycle || activeTarbiyahCycle
            );
          }
        });
      } catch {
        prePullFailed = true;
      }

      saveLocallyToTarbiyahStore(targetCycleId, mergedPatch);

      if (prePullFailed) {
        upsertUsthadOutbox(instId, loggedInUsthad.id, {
          id: `${Date.now()}_tar`,
          dedupKey: getUsthadOutboxDedupKey("tarbiyah_class_save", assignedClass, {
            cycleId: targetCycleId,
          }),
          kind: "tarbiyah_class_save",
          classKey: assignedClass,
          payload: {
            cycleId: targetCycleId,
            division: assignedDiv,
            records: mergedPatch,
          },
          createdAt: new Date().toISOString(),
          retryPending: true,
        });
        syncOutboxState(loggedInUsthad.id);
        setHasUnsavedTarbiyah(false);
        showToast(
          "മറ്റു ഡിവൈസുകളിലെ മാർക്ക് വായിക്കാൻ കഴിയാത്തതിനാൽ ഫോണിൽ സുരക്ഷിതമായി സേവ് ചെയ്തു — ഇന്റർനെറ്റ് വരുമ്പോൾ സിങ്ക് ചെയ്യുക.",
          "error"
        );
        return;
      }

      const entries = Object.entries(mergedPatch);
      const failedRecords: Record<string, StudentTarbiyahRecord> = {};
      let successCount = 0;
      for (const [sid, rec] of entries) {
        try {
          const res = await upsertSingleTarbiyahRecordToSheet(
            cfg.spreadsheetId,
            {
              cycleId: targetCycleId,
              className: assignedClass,
              studentId: sid,
              studentName: rec.studentName,
              admissionNo: rec.admissionNumber,
              record: rec,
            },
            { bridgeUrl: cfg.bridgeUrl, madrasaId: instId }
          );
          if (res.ok) {
            successCount += 1;
          } else {
            failedRecords[sid] = rec;
          }
        } catch {
          failedRecords[sid] = rec;
        }
      }

      const failedCount = Object.keys(failedRecords).length;
      if (failedCount === 0 && (entries.length === 0 || successCount > 0)) {
        removeUsthadOutboxItem(
          instId,
          loggedInUsthad.id,
          getUsthadOutboxDedupKey("tarbiyah_class_save", assignedClass, { cycleId: targetCycleId })
        );
        syncOutboxState(loggedInUsthad.id);
        setHasUnsavedTarbiyah(false);
        setLastSyncedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        showToast("✅ ക്ലാസ്സ് തർബിയ്യത്ത് സ്കോറുകൾ സെർവറിലേക്ക് സേവ് ചെയ്തു!");
      } else {
        upsertUsthadOutbox(instId, loggedInUsthad.id, {
          id: `${Date.now()}_tar`,
          dedupKey: getUsthadOutboxDedupKey("tarbiyah_class_save", assignedClass, {
            cycleId: targetCycleId,
          }),
          kind: "tarbiyah_class_save",
          classKey: assignedClass,
          payload: {
            cycleId: targetCycleId,
            division: assignedDiv,
            records: failedCount > 0 ? failedRecords : recordsPatch,
          },
          createdAt: new Date().toISOString(),
          retryPending: true,
        });
        syncOutboxState(loggedInUsthad.id);
        setHasUnsavedTarbiyah(false);
        showToast(
          successCount > 0
            ? `${successCount} പേർ സേവ് ചെയ്തു; ${failedCount} പേർ ഓഫ്‌ലൈനിൽ സൂക്ഷിച്ചു (പിന്നീട് വീണ്ടും സിങ്ക് ചെയ്യാം).`
            : "ഫോണിൽ സേവ് ചെയ്തു. സെർവർ സിങ്ക് പിന്നീട് പൂർത്തിയാക്കാം.",
          "error"
        );
      }
    } catch (err: any) {
      upsertUsthadOutbox(instId, loggedInUsthad.id, {
        id: `${Date.now()}_tar`,
        dedupKey: getUsthadOutboxDedupKey("tarbiyah_class_save", assignedClass, {
          cycleId: targetCycleId,
        }),
        kind: "tarbiyah_class_save",
        classKey: assignedClass,
        payload: { cycleId: targetCycleId, division: assignedDiv, records: recordsPatch },
        createdAt: new Date().toISOString(),
        retryPending: true,
      });
      syncOutboxState(loggedInUsthad.id);
      setHasUnsavedTarbiyah(false);
      showToast(err?.message || "സേവിംഗിൽ തടസ്സം — ഫോണിൽ സൂക്ഷിച്ചിട്ടുണ്ട്.", "error");
    } finally {
      setIsSavingPatch(false);
    }
  };

  const handleSaveClassTarbiyah = async () => {
    if (isTarbiyahTeacherLocked) {
      showToast("അധ്യാപക തർബിയ്യത്ത് എൻട്രി നിലവിൽ ലോക്ക് ചെയ്തിരിക്കുകയാണ്.", "error");
      return;
    }
    if (teacherDateLock.isLocked) {
      showToast(teacherDateLock.reasonMl, "error");
      return;
    }
    const targetCycleId = activeTarbiyahCycle?.id;
    if (!targetCycleId) return;

    const hasNonDailyTeacherQ = teacherQuestions.some(
      (q) => getQuestionCadenceBucket(q) !== "daily"
    );
    const hasDailyTeacherQ = teacherQuestions.some(
      (q) => getQuestionCadenceBucket(q) === "daily"
    );
    if (isSelectedDateHoliday && hasDailyTeacherQ && !hasNonDailyTeacherQ) {
      showToast(
        "ഈ തീയതി അവധി ദിനമാണ് — ദിവസേനയുള്ള ചോദ്യങ്ങൾക്ക് മാർക്ക് സേവ് ചെയ്യാനാവില്ല.",
        "error"
      );
      return;
    }

    const dailyTeacherQIds = new Set(
      teacherQuestions
        .filter((q) => getQuestionCadenceBucket(q) === "daily")
        .map((q) => q.id)
    );
    let skippedHolidayDailyCount = 0;
    const stripHolidayDailyKeys = <T,>(obj: Record<string, T>): Record<string, T> => {
      if (!isSelectedDateHoliday || dailyTeacherQIds.size === 0) return obj;
      const entries = Object.entries(obj);
      const filtered = entries.filter(([qId]) => {
        if (dailyTeacherQIds.has(qId)) {
          skippedHolidayDailyCount++;
          return false;
        }
        return true;
      });
      return Object.fromEntries(filtered);
    };

    const maxTeacherPts = teacherQuestions.reduce(
      (acc, q) =>
        acc +
        computeTarbiyahQuestionMaxPoints(q) +
        (q.bonusConfig?.enabled && Number(q.bonusConfig.points) > 0 ? Number(q.bonusConfig.points) : 0),
      0
    );
    const recordsPatch: Record<string, StudentTarbiyahRecord> = {};
    const existingRecs: Record<string, StudentTarbiyahRecord> = {};
    Object.entries(activeTarbiyahCycle?.records || {}).forEach(([k, recMap]) => {
      if (k !== assignedClass && normalizeHubClass(k) === assignedClass && recMap && typeof recMap === "object") {
        Object.assign(existingRecs, recMap);
      }
    });
    if (activeTarbiyahCycle?.records?.[assignedClass]) {
      Object.assign(existingRecs, activeTarbiyahCycle.records[assignedClass]);
    }
    const nowIso = new Date().toISOString();

    scopedStudents.forEach((st) => {
      const prev: StudentTarbiyahRecord = existingRecs[st.id] || ({} as StudentTarbiyahRecord);
      const tScores: Record<string, number> = stripHolidayDailyKeys(tarbiyahDraftMap[st.id] || {});
      const tBonusFlags: Record<string, boolean> = stripHolidayDailyKeys(tarbiyahBonusDraftMap[st.id] || {});
      const tChecklist: Record<string, string[]> = stripHolidayDailyKeys(tarbiyahChecklistDraftMap[st.id] || {});
      const tNamaz: Record<string, TarbiyahNamazDetailRecord> = stripHolidayDailyKeys(
        tarbiyahNamazDraftMap[st.id] || {}
      );
      const hasDraftChange =
        Object.keys(tScores).length > 0 ||
        Object.keys(tBonusFlags).length > 0 ||
        Object.keys(tChecklist).length > 0 ||
        Object.keys(tNamaz).length > 0;

      const merged = mergeSidePeriodSubmission({
        questions: allTarbiyahQuestions,
        existingRec: prev,
        side: "teacher",
        periodBaseScores: tScores,
        periodBonusChecked: tBonusFlags,
        periodChecklistSelections: tChecklist,
        periodNamazDetails: tNamaz,
        studentMeta: {
          studentId: st.id,
          studentName: st.name || "",
          classLevel: assignedClass,
          division: normalizeHubDivision(st.division),
          rollNo: String(st.rollNo ?? st.rollNumber ?? ""),
          admissionNumber: String(st.admissionNumber || ""),
        },
        evaluatorName: loggedInUsthad?.name || "ഉസ്താദ്",
        nowIso,
        nowMs: effectiveTeacherEvalMs,
        cycle: activeTarbiyahCycle || undefined,
        targetPeriodKeyOverride: isBackdatedTarbiyahDate ? clampedTarbiyahDateYmd : undefined,
        skippedDates: activeTarbiyahCycle?.cadenceSchedules?.daily?.skippedDates,
        skippedWeeks: activeTarbiyahCycle?.cadenceSchedules?.weekly?.skippedWeeks,
      });

      const hasAnyTeacherScore =
        merged.totalTeacherPoints > 0 ||
        teacherQuestions.some(
          (q) =>
            (typeof tScores[q.id] === "number" && !Number.isNaN(tScores[q.id])) ||
            (typeof prev.teacherScores?.[q.id] === "number" &&
              !Number.isNaN(prev.teacherScores[q.id]))
        );

      recordsPatch[st.id] = {
        ...prev,
        ...merged,
        studentId: st.id,
        studentName: st.name,
        classLevel: assignedClass,
        division: normalizeHubDivision(st.division),
        rollNo: String(st.rollNo ?? st.rollNumber ?? ""),
        admissionNumber: String(st.admissionNumber || ""),
        dob: st.dob || "",
        aadhaar: st.aadhaar || "",
        customPin: st.customPin,
        accessPin: st.accessPin,
        parentPhone: st.phone || "",
        parentScores: prev.parentScores || {},
        parentBonusScores: prev.parentBonusScores,
        parentVerified: Boolean(prev.parentVerified),
        teacherEvaluatedAt: hasAnyTeacherScore
          ? hasDraftChange
            ? nowIso
            : prev.teacherEvaluatedAt || nowIso
          : prev.teacherEvaluatedAt,
        teacherEvaluatorName: hasAnyTeacherScore
          ? hasDraftChange
            ? loggedInUsthad?.name
            : prev.teacherEvaluatorName || loggedInUsthad?.name
          : prev.teacherEvaluatorName,
        maxTeacherPoints: Math.max(maxTeacherPts, merged.maxTeacherPoints || 0),
      };
    });

    if (isSelectedDateHoliday && skippedHolidayDailyCount > 0) {
      showToast(
        "അവധി ദിനമായതിനാൽ ദിവസേനയുള്ള ചോദ്യങ്ങൾ ഒഴിവാക്കി, മറ്റുള്ളവ മാത്രം സേവ് ചെയ്യുന്നു."
      );
    }

    const applyOptimisticTarbiyahState = () => {
      setPortalState((prev) => {
        if (!prev) return prev;
        const nextPrimary =
          !targetCycleId || prev.tarbiyahCycle?.id === targetCycleId
            ? {
                ...(prev.tarbiyahCycle || { id: targetCycleId, records: {} }),
                records: {
                  ...(prev.tarbiyahCycle?.records || {}),
                  [assignedClass]: {
                    ...(prev.tarbiyahCycle?.records?.[assignedClass] || {}),
                    ...recordsPatch,
                  },
                },
              }
            : prev.tarbiyahCycle;
        const nextList = Array.isArray(prev.tarbiyahCyclesList)
          ? prev.tarbiyahCyclesList.map((c: any) =>
              c?.id === targetCycleId
                ? {
                    ...c,
                    records: {
                      ...(c.records || {}),
                      [assignedClass]: {
                        ...(c.records?.[assignedClass] || {}),
                        ...recordsPatch,
                      },
                    },
                  }
                : c
            )
          : prev.tarbiyahCyclesList;
        return {
          ...prev,
          tarbiyahCycle: nextPrimary,
          tarbiyahCyclesList: nextList,
        };
      });
    };

    const runUsthadSave = () => {
      applyOptimisticTarbiyahState();
      void executeTarbiyahCloudSave(targetCycleId, recordsPatch);
    };

    const cfg = loadSheetsConfig();
    const recordCount = Object.keys(recordsPatch).length;
    if (!isDemoMode && cfg?.spreadsheetId && cfg?.bridgeUrl) {
      const dateNote = isBackdatedTarbiyahDate
        ? ` (${formatYmdWithWeekdayMl(clampedTarbiyahDateYmd)})`
        : "";
      setConfirmOptions({
        title: "തർബിയ്യത്ത് സ്കോറുകൾ സേവ് ചെയ്യണോ?",
        message: `${activeCohortFull} ക്ലാസ്സിലെ ${recordCount} വിദ്യാർത്ഥികളുടെ${dateNote} തർബിയ്യത്ത് സ്കോറുകൾ ക്ലൗഡിലേക്ക് അപ്ഡേറ്റ് ചെയ്യും.`,
        confirmText: "സെർവറിൽ സേവ് ചെയ്യുക",
        cancelText: "വേണ്ട",
        type: "success",
        icon: "upload",
        onConfirm: runUsthadSave,
      });
    } else {
      applyOptimisticTarbiyahState();
      await executeTarbiyahCloudSave(targetCycleId, recordsPatch);
    }
  };

  const handleParentWindowOverride = async (opts: {
    scope: "class" | "student";
    studentId?: string;
    isOpen: boolean;
    extendedUntil?: string;
    targetPeriodKey?: string;
  }) => {
    if (!loggedInUsthad || !activeTarbiyahCycle?.id) return;
    const targetCycleId = activeTarbiyahCycle.id;
    const nowIso = new Date().toISOString();

    const applyLocalOverride = () => {
      setPortalState((prev) => {
        if (!prev) return prev;
        const patchCycle = (c: any) => {
          if (!c || c.id !== targetCycleId) return c;
          if (opts.scope === "class") {
            return {
              ...c,
              classParentOverrides: {
                ...(c.classParentOverrides || {}),
                [assignedClass]: {
                  isOpen: opts.isOpen,
                  extendedUntil: opts.extendedUntil || undefined,
                  unlockedAt: nowIso,
                  unlockedById: loggedInUsthad.id,
                  unlockedByName: loggedInUsthad.name,
                },
              },
            };
          }
          const nextStOv = { ...(c.unlockedParentStudentIds || {}) };
          if (opts.isOpen && opts.studentId) {
            nextStOv[opts.studentId] = {
              unlockedAt: nowIso,
              unlockedUntil: opts.extendedUntil || undefined,
              targetPeriodKey: opts.targetPeriodKey || undefined,
              unlockedById: loggedInUsthad.id,
              unlockedByName: loggedInUsthad.name,
            };
          } else if (opts.studentId) {
            delete nextStOv[opts.studentId];
          }
          return { ...c, unlockedParentStudentIds: nextStOv };
        };
        return {
          ...prev,
          tarbiyahCycle: patchCycle(prev.tarbiyahCycle),
          tarbiyahCyclesList: Array.isArray(prev.tarbiyahCyclesList)
            ? prev.tarbiyahCyclesList.map(patchCycle)
            : prev.tarbiyahCyclesList,
        };
      });
    };

    const cfg = loadSheetsConfig();
    const runOverrideWrite = async () => {
      applyLocalOverride();
      if (isDemoMode) {
        applyDemoUsthadSyncPatch(
          loggedInUsthad,
          "parent_window_override",
          { cycleId: targetCycleId, ...opts },
          assignedClass
        );
        showToast(opts.isOpen ? "പാരന്റ് എൻട്രി തുറന്നു!" : "അൺലോക്ക് പിൻവലിച്ചു.");
        return;
      }
      if (!cfg?.spreadsheetId) {
        showToast(opts.isOpen ? "ലോക്കലായി തുറന്നു." : "അൺലോക്ക് പിൻവലിച്ചു.");
        return;
      }
      setIsSavingPatch(true);
      try {
        const res = await appendPatchEntryToSheet(
          cfg.spreadsheetId,
          {
            id: `${Date.now()}_ov`,
            type: "usthad_patch",
            targetId: loggedInUsthad.id,
            payload: {
              usthadName: loggedInUsthad.name,
              kind: "parent_window_override",
              classKey: assignedClass,
              cycleId: targetCycleId,
              ...opts,
            },
            status: "pending",
            createdAt: nowIso,
          },
          { bridgeUrl: cfg.bridgeUrl, madrasaId: instId }
        );
        if (res.ok) {
          showToast(opts.isOpen ? "✅ പാരന്റ് അൺലോക്ക് സെർവറിലേക്ക് അയച്ചു!" : "അൺലോക്ക് പിൻവലിച്ചു.");
        } else {
          showToast("ലോക്കലായി തുറന്നു (ക്ലൗഡ് സിങ്ക് ലഭ്യമല്ല).", "error");
        }
      } catch (err: any) {
        showToast(err?.message || "അൺലോക്ക് അയക്കുന്നതിൽ തടസ്സം.", "error");
      } finally {
        setIsSavingPatch(false);
      }
    };

    if (!isDemoMode && cfg?.spreadsheetId && cfg?.bridgeUrl) {
      setConfirmOptions({
        title: opts.isOpen ? "പാരന്റ് എൻട്രി അൺലോക്ക് ചെയ്യണോ?" : "അൺലോക്ക് പിൻവലിക്കണോ?",
        message: "ഈ മാറ്റം സെൻട്രൽ സെർവറിലേക്ക് രേഖപ്പെടുത്തും (സദർ ഹബ്ബ് അപ്ഡേറ്റ് ചെയ്യുമ്പോൾ പാരന്റ് പോർട്ടലിൽ ബാധകമാകും).",
        confirmText: "തുടരുക",
        cancelText: "വേണ്ട",
        type: "info",
        icon: "sparkles",
        onConfirm: () => {
          void runOverrideWrite();
        },
      });
    } else {
      await runOverrideWrite();
    }
  };

  const handleUpsertScopedStudents = async (upserted: Student[]) => {
    if (!loggedInUsthad) return;
    const sanitized = upserted.map((s) =>
      sanitizeStudentRecord(
        {
          ...s,
          classLevel: assignedClass,
          division: assignedDiv !== "All" ? assignedDiv : normalizeHubDivision(s.division),
        },
        { autoCalculateMeeladCategory: portalState?.madrasaProfile?.autoCalculateMeeladCategory !== false }
      )
    );

    const applyLocal = () => {
      setPortalState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          students: mergeMasterStudents(prev.students || [], sanitized, []),
        };
      });
      try {
        const rawAll = localStorage.getItem(HUB_KEYS.STUDENTS);
        const existingAll: Student[] = rawAll ? JSON.parse(rawAll) : [];
        const mergedAll = mergeMasterStudents(existingAll, sanitized, []);
        localStorage.setItem(HUB_KEYS.STUDENTS, JSON.stringify(mergedAll));
        dispatchHubSyncEvent("usthad_portal", "students_updated");
      } catch {}
    };

    const cfg = loadSheetsConfig();
    if (!isDemoMode && cfg?.spreadsheetId && cfg?.bridgeUrl) {
      setConfirmOptions({
        title: "വിദ്യാർത്ഥി വിവരം സെർവറിലേക്ക് അയക്കണോ?",
        message: `${sanitized.length} വിദ്യാർത്ഥികളുടെ വിവരം സദർ ഉസ്താദിന്റെ പട്ടികയിലേക്ക് സേവ് ചെയ്യും.`,
        confirmText: "അയക്കുക",
        cancelText: "വേണ്ട",
        type: "info",
        icon: "upload",
        onConfirm: async () => {
          applyLocal();
          setIsSavingPatch(true);
          try {
            const res = await appendPatchEntryToSheet(
              cfg.spreadsheetId,
              {
                id: `${Date.now()}_stu`,
                type: "usthad_patch",
                targetId: loggedInUsthad.id,
                payload: {
                  usthadName: loggedInUsthad.name,
                  kind: "students_upsert",
                  classKey: assignedClass,
                  students: sanitized,
                },
                status: "pending",
                createdAt: new Date().toISOString(),
              },
              { bridgeUrl: cfg.bridgeUrl, madrasaId: instId }
            );
            if (res.ok) {
              showToast(`✅ ${sanitized.length} വിദ്യാർത്ഥി വിവരം സെർവറിലേക്ക് അയച്ചു!`);
            } else {
              showToast("ലോക്കലായി ചേർത്തു.", "error");
            }
          } catch (err: any) {
            showToast(err?.message || "വിദ്യാർത്ഥി വിവരം അയക്കുന്നതിൽ തടസ്സം.", "error");
          } finally {
            setIsSavingPatch(false);
          }
        },
      });
    } else {
      applyLocal();
      if (isDemoMode) {
        applyDemoUsthadSyncPatch(
          loggedInUsthad,
          "students_upsert",
          { students: sanitized },
          assignedClass
        );
      }
      showToast(`✅ ${sanitized.length} വിദ്യാർത്ഥി വിവരം സേവ് ചെയ്തു!`);
    }
  };

  const handleApprovePinReset = async (studentId: string, approve: boolean) => {
    if (!loggedInUsthad) return;
    const targetStu = scopedStudents.find((s) => s.id === studentId);
    const newPin = String(targetStu?.pinResetRequest?.newPin || "").trim();
    const nowIso = new Date().toISOString();

    const applyPinLocal = () => {
      setPortalState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          students: (prev.students || []).map((st) => {
            if (st.id !== studentId) return st;
            return {
              ...st,
              ...(approve && newPin ? { customPin: newPin, accessPin: newPin } : {}),
              pinResetRequest: st.pinResetRequest
                ? {
                    ...st.pinResetRequest,
                    status: approve ? ("approved" as const) : ("rejected" as const),
                    resolvedAt: nowIso,
                    resolvedBy: loggedInUsthad.name,
                  }
                : undefined,
              updatedAt: nowIso,
            };
          }),
        };
      });
    };

    const cfg = loadSheetsConfig();
    applyPinLocal();
    if (!isDemoMode && cfg?.spreadsheetId && cfg?.bridgeUrl) {
      setIsSavingPatch(true);
      try {
        const res = await appendPatchEntryToSheet(
          cfg.spreadsheetId,
          {
            id: `${Date.now()}_pin`,
            type: "usthad_patch",
            targetId: loggedInUsthad.id,
            payload: {
              usthadName: loggedInUsthad.name,
              kind: "parent_pin_reset",
              classKey: assignedClass,
              studentId,
              newPin: approve ? newPin : undefined,
              approve,
            },
            status: "pending",
            createdAt: nowIso,
          },
          { bridgeUrl: cfg.bridgeUrl, madrasaId: instId }
        );
        if (res.ok) {
          showToast(
            approve
              ? `✅ പാരന്റ് PIN (${newPin}) അംഗീകരിച്ച് സെർവറിലേക്ക് അയച്ചു.`
              : "അഭ്യർത്ഥന നിരസിച്ചു."
          );
        } else {
          showToast("ലോക്കലായി അപ്ഡേറ്റ് ചെയ്തു.", "error");
        }
      } catch (err: any) {
        showToast(err?.message || "PIN അപ്ഡേറ്റിൽ തടസ്സം.", "error");
      } finally {
        setIsSavingPatch(false);
      }
    } else {
      showToast(approve ? `✅ പാരന്റ് PIN (${newPin}) അംഗീകരിച്ചു.` : "അഭ്യർത്ഥന നിരസിച്ചു.");
    }
  };

  const handleCopyOrShareWhatsApp = async (
    phone: string | undefined,
    message: string,
    copiedToast: string
  ) => {
    const waShare = buildWhatsAppShareUrl(phone, message);
    // Launch WhatsApp synchronously inside the click gesture to prevent iOS Safari popup blocking.
    const link = document.createElement("a");
    link.href = waShare.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.click();

    const copied = await copyTextToClipboard(message);
    if (waShare.isTooLong) {
      showToast(
        copied
          ? "സന്ദേശം വലുതാണ് — ക്ലിപ്ബോർഡിൽ കോപ്പി ചെയ്തു. WhatsApp-ൽ മുറിഞ്ഞാൽ Paste ചെയ്യുക."
          : "സന്ദേശം വലുതായതിനാൽ WhatsApp-ൽ മുറിഞ്ഞുപോകാം. കോപ്പി ചെയ്യാൻ കഴിഞ്ഞില്ല.",
        "error"
      );
      return;
    }
    showToast(
      copied
        ? copiedToast
        : "WhatsApp തുറന്നു (ക്ലിപ്ബോർഡ് കോപ്പി ലഭ്യമായില്ല).",
      copied ? "success" : "error"
    );
  };

  // --- SWITCH CLASS / COHORT WITH UNSAVED SAVE PROTECTION ---
  const commitCohortSwitch = useCallback(
    (nextCohort: UsthadCohortAssignment) => {
      if (!loggedInUsthad) return;
      setActiveCohort(nextCohort);
      setExpandedTarbiyahStudentId(null);
      setIsClassSwitchModalOpen(false);
      setPendingSwitchCohort(null);
      try {
        localStorage.setItem(
          `usthad_active_cohort_${instId}_${loggedInUsthad.id}`,
          JSON.stringify(nextCohort)
        );
      } catch {}
      if (portalState) {
        applyScopedStateToDrafts(portalState, loggedInUsthad, true, nextCohort);
      }
      showToast(`${formatCohortFullLabel(nextCohort)}-ലേക്ക് മാറി.`);
    },
    [loggedInUsthad, instId, portalState, applyScopedStateToDrafts, showToast]
  );

  // =========================================================================
  // RENDER 1: LOGIN SCREEN
  // =========================================================================
  if (!loggedInUsthad) {
    const selectedMeta = publicMeta?.usthadList.find((u) => u.id === selectedUsthadId);
    const activeLockedInfo =
      lockedUsthadInfo ||
      (selectedMeta?.isPinLocked
        ? {
            usthadId: selectedMeta.id,
            usthadName: selectedMeta.name,
            classLevel: selectedMeta.classLevel,
            division: selectedMeta.division,
            lockedAt: selectedMeta.pinLockedAt,
            sadarWhatsapp: publicMeta?.sadarWhatsapp || "",
          }
        : null);

    const buildSadarUnlockWhatsAppHref = () => {
      if (!activeLockedInfo) return "#";
      const baseUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${window.location.pathname}`
          : "";
      const targetId = activeLockedInfo.usthadId || selectedUsthadId || "";
      const unlockUrl = targetId
        ? `${baseUrl}?view=workspace&unlockUsthad=${encodeURIComponent(targetId)}`
        : `${baseUrl}?view=workspace`;
      const madrasaTitle = publicMeta?.madrasaName || "മദ്റസ";
      const assignedSummary = selectedMeta
        ? formatUsthadAssignmentsSummary({
            ...selectedMeta,
            role:
              selectedMeta.role === "sadar" ||
              selectedMeta.role === "staff" ||
              selectedMeta.role === "class_usthad"
                ? selectedMeta.role
                : "class_usthad",
          })
        : `${activeLockedInfo.classLevel}${
            activeLockedInfo.division && activeLockedInfo.division !== "All"
              ? ` (${activeLockedInfo.division})`
              : ""
          }`;
      const msg = [
        `അസ്സലാമു അലൈക്കും സദർ ഉസ്താദ്,`,
        ``,
        `${madrasaTitle} ഉസ്താദ് പോർട്ടലിൽ തുടർച്ചയായി തെറ്റായ PIN നൽകിയതിനാൽ അക്കൗണ്ട് സുരക്ഷയ്ക്കായി ലോക്ക് ആയിട്ടുണ്ട്.`,
        `ഉസ്താദ്: ${activeLockedInfo.usthadName}`,
        `ചുമതല: ${assignedSummary}`,
        ``,
        `ദയവായി അക്കൗണ്ട് അൺലോക്ക് ചെയ്ത് പുതിയ 6 അക്ക PIN അനുവദിക്കുക:`,
        unlockUrl,
      ].join("\n");
      return buildWhatsAppShareUrl(
        activeLockedInfo.sadarWhatsapp || publicMeta?.sadarWhatsapp || "",
        msg
      ).url;
    };

    const isInputBlocked = cooldownRemainingSec > 0 || loginLoading;

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between px-4 py-5 sm:py-8">
        <div className="max-w-lg w-full mx-auto space-y-5">
          {isDemoMode && (
            <div className="flex justify-end">
              <span className="text-[11px] font-bold text-amber-800">ഡെമോ പ്രിവ്യൂ മോഡ്</span>
            </div>
          )}

          <div className="text-center space-y-1.5 pt-1">
            <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-sm">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
              {publicMeta?.madrasaName || "മദ്റസ ഉസ്താദ് പോർട്ടൽ"}
            </h1>
            <p className="text-xs text-slate-500">
              {publicMeta?.madrasaPlace ? `${publicMeta.madrasaPlace} · ` : ""}
              ഉസ്താദ് PIN ലോഗിൻ · തർബിയ്യത്ത് പോർട്ടൽ
            </p>
            {sheetsStatusText && (
              <p className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1 justify-center">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{sheetsStatusText}</span>
              </p>
            )}
          </div>

          {isExplicitDemoUrl && isDemoMode && sheetUsthads.length > 0 && !metaLoading && (
            <div className="bg-white border border-emerald-200 rounded-3xl p-4 sm:p-5 space-y-3 shadow-2xs">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold text-slate-900">
                    ഉസ്താദ് പോർട്ടൽ ഡെമോ വേർഷൻ
                  </h2>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                    ഡെമോ പരീക്ഷണത്തിനായി താഴെയുള്ള ഉസ്താദിനെ തിരഞ്ഞെടുക്കുക.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {sheetUsthads.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => loginDemoUsthad(u)}
                    className="min-h-[46px] p-2.5 rounded-2xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 text-left transition cursor-pointer flex flex-col justify-between"
                  >
                    <span className="text-xs font-extrabold text-slate-900 truncate block w-full">
                      {u.name}
                    </span>
                    <span className="text-[11px] font-bold text-emerald-700 tabular-nums mt-0.5 truncate block w-full">
                      {formatUsthadAssignmentsSummary(u)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {metaLoading ? (
            <PortalLoadingSkeleton variant="usthad" label="ഉസ്താദ് പോർട്ടൽ വിവരങ്ങൾ തയ്യാറാക്കുന്നു..." />
          ) : metaError ? (
            <div className="bg-white border border-rose-200 rounded-3xl p-6 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
              <p className="text-sm font-bold text-slate-800">{metaError}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                വീണ്ടും ശ്രമിക്കുക
              </button>
            </div>
          ) : activeLockedInfo ? (
            <div className="bg-white border-2 border-rose-200 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-rose-950">
                    അക്കൗണ്ട് സുരക്ഷയ്ക്കായി ലോക്ക് ചെയ്തു
                  </h2>
                  <p className="text-xs text-rose-700 mt-1 leading-relaxed">
                    <strong>{activeLockedInfo.usthadName}</strong> ({activeLockedInfo.classLevel}):
                    സദർ ഉസ്താദിന് മാത്രമേ ഈ അക്കൗണ്ട് അൺലോക്ക് ചെയ്ത് പുതിയ PIN നൽകാൻ സാധിക്കൂ.
                  </p>
                </div>
              </div>
              <a
                href={buildSadarUnlockWhatsAppHref()}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4 h-4" />
                <span>സദർ ഉസ്താദിന് WhatsApp അയക്കുക</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setLockedUsthadInfo(null);
                  setSelectedUsthadId("");
                  setPinInput("");
                  setLoginError("");
                }}
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                മറ്റൊരു ഉസ്താദിനെ തിരഞ്ഞെടുക്കുക
              </button>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xs">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                  ഉസ്താദിന്റെ പേര് തിരഞ്ഞെടുക്കുക
                </label>
                <select
                  value={selectedUsthadId}
                  onChange={(e) => {
                    setSelectedUsthadId(e.target.value);
                    setLoginError("");
                    setPinInput("");
                  }}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-900 outline-none focus:border-emerald-500"
                >
                  <option value="">-- ഉസ്താദിനെ തിരഞ്ഞെടുക്കുക --</option>
                  {(publicMeta?.usthadList || []).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ·{" "}
                      {formatUsthadAssignmentsSummary({
                        ...u,
                        role:
                          u.role === "sadar" || u.role === "staff" || u.role === "class_usthad"
                            ? u.role
                            : "class_usthad",
                      })}
                      {u.isPinLocked ? " (Locked)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              {selectedUsthadId && (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-extrabold text-slate-700">
                        6 അക്ക ഉസ്താദ് PIN
                      </label>
                      {cooldownRemainingSec > 0 && (
                        <span className="text-[11px] font-bold text-amber-700 tabular-nums">
                          {cooldownRemainingSec}s കാത്തിരിക്കുക
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-6 gap-2 py-1">
                      {[0, 1, 2, 3, 4, 5].map((slot) => (
                        <div
                          key={slot}
                          className={`h-12 rounded-xl border-2 flex items-center justify-center font-mono text-lg font-extrabold transition ${
                            pinInput.length > slot
                              ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                              : pinInput.length === slot
                              ? "border-slate-400 bg-white text-slate-400"
                              : "border-slate-200 bg-slate-50 text-slate-300"
                          }`}
                        >
                          {pinInput[slot] ? "●" : ""}
                        </div>
                      ))}
                    </div>

                    {/* Numeric Keypad */}
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                        <button
                          key={digit}
                          type="button"
                          disabled={isInputBlocked}
                          onClick={() => {
                            if (pinInput.length >= 6) return;
                            const next = `${pinInput}${digit}`;
                            setPinInput(next);
                            setLoginError("");
                            if (next.length === 6) {
                              void handleLogin(next);
                            }
                          }}
                          className="h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-900 font-mono text-lg font-extrabold cursor-pointer transition disabled:opacity-50"
                        >
                          {digit}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={isInputBlocked || !pinInput}
                        onClick={() => setPinInput("")}
                        className="h-12 rounded-2xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 text-xs font-bold cursor-pointer transition"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        disabled={isInputBlocked}
                        onClick={() => {
                          if (pinInput.length >= 6) return;
                          const next = `${pinInput}0`;
                          setPinInput(next);
                          setLoginError("");
                          if (next.length === 6) {
                            void handleLogin(next);
                          }
                        }}
                        className="h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-900 font-mono text-lg font-extrabold cursor-pointer transition disabled:opacity-50"
                      >
                        0
                      </button>
                      <button
                        type="button"
                        disabled={isInputBlocked || !pinInput}
                        onClick={() => setPinInput((p) => p.slice(0, -1))}
                        className="h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer transition"
                        aria-label="Backspace"
                      >
                        <Delete className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {loginError && (
                    <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{loginError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isInputBlocked || pinInput.length < 4}
                    onClick={() => void handleLogin()}
                    className="w-full min-h-[48px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition shadow-sm"
                  >
                    {loginLoading ? (
                      <InlineLoginSpinner label={loginStatusText} />
                    ) : (
                      <>
                        <KeyRound className="w-4 h-4" />
                        <span>പ്രവേശിക്കുക</span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="max-w-lg w-full mx-auto pt-6 text-center">
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>പ്രധാന പേജിലേക്ക് മടങ്ങുക</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER 2: AUTHENTICATED USTHAD PORTAL
  // =========================================================================
  const resolvedInstForLinks =
    (instId && instId !== "default" ? instId : "") ||
    portalState?.madrasaProfile?.madrasaRegNo ||
    portalState?.madrasaProfile?.madrasaName ||
    "default";

  const tarLockEval = activeTarbiyahCycle
    ? evaluateParentEntryLockStatus(activeTarbiyahCycle, assignedClass)
    : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col pb-24 md:pb-10">
      {/* TOP BAR */}
      <header className="print:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
                title="പ്രധാന പേജിലേക്ക്"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-emerald-700 truncate">
                {portalState?.madrasaProfile?.madrasaName || publicMeta?.madrasaName || "മദ്റസ"}
              </p>
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {loggedInUsthad.name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {assignedCohorts.length > 1 ? (
              <div className="hidden sm:inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200">
                {assignedCohorts.map((cohort) => {
                  const isCur =
                    cohort.classLevel === activeCohort.classLevel &&
                    cohort.division === activeCohort.division;
                  return (
                    <button
                      key={`${cohort.classLevel}_${cohort.division}`}
                      type="button"
                      onClick={() => {
                        if (isCur) return;
                        if (hasUnsavedTarbiyah) {
                          setPendingSwitchCohort(cohort);
                          setIsClassSwitchModalOpen(true);
                        } else {
                          commitCohortSwitch(cohort);
                        }
                      }}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-extrabold cursor-pointer whitespace-nowrap transition ${
                        isCur ? "bg-emerald-600 text-white shadow-2xs" : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {formatCohortShortLabel(cohort)}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="hidden sm:inline-flex px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-800">
                {activeCohortShort}
              </span>
            )}

            {assignedCohorts.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setPendingSwitchCohort(null);
                  setIsClassSwitchModalOpen(true);
                }}
                className="sm:hidden min-h-[40px] px-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-800 flex items-center gap-1 cursor-pointer"
              >
                <span>{activeCohortShort}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => void fetchFreshState(loggedInUsthad, activePin, false)}
              disabled={isSyncingState}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              title={lastSyncedAt ? `Last synced: ${lastSyncedAt}` : "സെർവറിൽ നിന്ന് പുതുക്കുക"}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingState ? "animate-spin text-emerald-600" : ""}`} />
              <span className="hidden sm:inline">സിങ്ക്</span>
            </button>

            <button
              type="button"
              onClick={() => clearStickySession()}
              className="min-h-[40px] px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ലോഗൗട്ട്</span>
            </button>
          </div>
        </div>
      </header>

      {/* PENDING OUTBOX BANNER */}
      {pendingOutboxItems.length > 0 && (
        <div className="print:hidden bg-amber-50 border-b border-amber-200 px-3.5 sm:px-6 py-2.5">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-amber-950 font-bold">
              <Cloud className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {pendingOutboxItems.length} മാറ്റങ്ങൾ ഫോണിൽ സൂക്ഷിച്ചിരിക്കുന്നു — സെർവറിലേക്ക് സിങ്ക് ബാക്കിയാണ്.
              </span>
            </div>
            <button
              type="button"
              disabled={manualOutboxSyncBusy}
              onClick={() => void handleManualOutboxSync()}
              className="min-h-[38px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${manualOutboxSyncBusy ? "animate-spin" : ""}`} />
              <span>{manualOutboxSyncBusy ? "സിങ്ക് ചെയ്യുന്നു..." : "ഇപ്പോൾ സിങ്ക് ചെയ്യുക"}</span>
            </button>
          </div>
        </div>
      )}

      {/* FLOATING TOAST */}
      {toastMsg && (
        <div className="print:hidden fixed bottom-20 md:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-50 max-w-sm">
          <div
            className={`p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 text-white shadow-xl border ${
              toastMsg.type === "error"
                ? "bg-rose-600 border-rose-500"
                : "bg-emerald-600 border-emerald-500"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {toastMsg.type === "error" ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{toastMsg.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center hover:bg-white/15 cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* MAIN WORKSPACE */}
      <main className="max-w-5xl mx-auto w-full px-3.5 sm:px-6 pt-4 space-y-4 flex-1 print:max-w-none print:px-0 print:pt-0">
        {/* DESKTOP TABS */}
        <div className="print:hidden hidden md:flex bg-white border border-slate-200/90 rounded-2xl p-2 shadow-2xs items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            {allowedTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? "bg-emerald-600 text-white shadow-2xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
          <div className="text-[11px] font-bold text-slate-500 tabular-nums shrink-0 px-2">
            {activeCohortShort} · {scopedStudents.length} കുട്ടികൾ
          </div>
        </div>

        {/* ==================== TAB 0: HOME ==================== */}
        {!portalState && isSyncingState ? (
          <PortalLoadingSkeleton variant="usthad" label="ക്ലാസ് ഡാറ്റ ലോഡ് ചെയ്യുന്നു..." />
        ) : activeTab === "home" ? (
          <div className="space-y-4 print:hidden">
            {/* Hero Summary Banner */}
            <div className="bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 rounded-3xl p-5 sm:p-6 text-white shadow-md">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-emerald-200 uppercase tracking-wider">
                    ഉസ്താദ് ക്ലാസ്സ് കൺസോൾ · {activeCohortFull}
                  </p>
                  <h2 className="text-lg sm:text-xl font-extrabold">
                    അസ്സലാമു അലൈക്കും, {loggedInUsthad.name}
                  </h2>
                  <p className="text-xs text-emerald-100/85 leading-relaxed">
                    വിദ്യാർത്ഥി വിവരങ്ങളും തർബിയ്യത്ത് മൂല്യനിർണ്ണയവും റാങ്ക് പട്ടികയും ഇവിടെ നിയന്ത്രിക്കാം.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2 shrink-0">
                  <div className="bg-white/10 rounded-2xl px-3.5 py-2.5 text-center border border-white/15">
                    <p className="text-lg font-black tabular-nums">{scopedStudents.length}</p>
                    <p className="text-[10px] font-bold text-emerald-100">കുട്ടികൾ</p>
                  </div>
                  <div className="bg-white/10 rounded-2xl px-3.5 py-2.5 text-center border border-white/15">
                    <p className="text-lg font-black tabular-nums">{tarbiyahAnalytics.usthadDoneCount}</p>
                    <p className="text-[10px] font-bold text-emerald-100">ഉസ്താദ്</p>
                  </div>
                  <div className="bg-white/10 rounded-2xl px-3.5 py-2.5 text-center border border-white/15">
                    <p className="text-lg font-black tabular-nums">{tarbiyahAnalytics.parentDoneCount}</p>
                    <p className="text-[10px] font-bold text-emerald-100">രക്ഷിതാവ്</p>
                  </div>
                </div>
              </div>
            </div>

            {pendingPinResetStudents.length > 0 && canResetParentPin && (
              <div className="p-4 rounded-3xl bg-indigo-50 border border-indigo-300 text-indigo-950 space-y-3 shadow-2xs">
                <div className="flex items-start gap-3">
                  <KeyRound className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs sm:text-sm font-extrabold">
                      🔑 രക്ഷിതാക്കളുടെ {pendingPinResetStudents.length} PIN മാറ്റൽ അപേക്ഷകൾ അപ്രൂവൽ കാത്തിരിക്കുന്നു!
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {pendingPinResetStudents.map((st) => (
                    <div
                      key={st.id}
                      className="p-3 bg-white border border-indigo-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {st.name} (Roll: {st.rollNo || st.rollNumber || "—"})
                        </p>
                        <p className="text-[11px] text-slate-600">
                          പുതിയ PIN അപേക്ഷ:{" "}
                          <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                            {st.pinResetRequest?.newPin}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleApprovePinReset(st.id, true)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>അംഗീകരിക്കുക</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleApprovePinReset(st.id, false)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>നിരസിക്കുക</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Tarbiyah Action Card */}
              {canManageTarbiyah && (
                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-3.5 shadow-2xs">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-bold text-emerald-700">തർബിയ്യത്ത് ടേം</span>
                      <span className="tabular-nums font-semibold">
                        {activeTarbiyahCycle
                          ? evaluateTarbiyahResultPublished(activeTarbiyahCycle).isPublished
                            ? "പ്രസിദ്ധീകരിച്ചു"
                            : tarLockEval && !tarLockEval.isLocked
                            ? "പാരന്റ് എൻട്രി തുറന്നു"
                            : "മൂല്യനിർണ്ണയം"
                          : "അസൈൻ ചെയ്തിട്ടില്ല"}
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                      {activeTarbiyahCycle?.title || "തർബിയ്യത്ത് മൂല്യനിർണ്ണയം"}
                    </h3>
                    {activeTarbiyahCycle?.teacherDeadline && (
                      <LiveCountdownTimer
                        refreshNonce={timerRefreshTick}
                        target={activeTarbiyahCycle.teacherDeadline}
                        label="ഉസ്താദ് അവസാന സമയം:"
                        variant="compact"
                        tone="emerald"
                        expiredLabel="സമയം കഴിഞ്ഞു"
                        refreshLabel="റീഫ്രഷ്"
                        onRefresh={handleInPlaceTimerRefresh}
                      />
                    )}
                    <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
                      ഉസ്താദ് പൂർത്തി: {tarbiyahAnalytics.usthadDoneCount}/{scopedStudents.length} · രക്ഷിതാവ്:{" "}
                      {tarbiyahAnalytics.parentDoneCount}/{scopedStudents.length}
                      {tarbiyahAnalytics.pendingUsthad.length > 0
                        ? ` · ഉസ്താദ് നൽകാനുള്ളത് ${tarbiyahAnalytics.pendingUsthad.length} പേർ`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("tarbiyah")}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <HeartHandshake className="w-4 h-4 shrink-0" />
                    <span>തർബിയ്യത്തിലേക്ക്</span>
                  </button>
                </div>
              )}

              {/* Students Roster Card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-3.5 shadow-2xs">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-bold text-indigo-700">ക്ലാസ്സ് രജിസ്റ്റർ</span>
                    <span className="tabular-nums font-semibold">{activeCohortShort}</span>
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                    വിദ്യാർത്ഥി പട്ടിക & രക്ഷിതാവിന്റെ PIN
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
                    ആകെ {scopedStudents.length} കുട്ടികൾ ({boysCount} ആൺ, {girlsCount} പെൺ).
                    {missingPasswordStudents.length > 0 && activePinSource !== "open_access"
                      ? ` · ${missingPasswordStudents.length} പേരുടെ ${passwordFieldMeta.shortFieldMl} ചേർക്കാൻ ബാക്കിയുണ്ട്.`
                      : " · എല്ലാവരുടെയും ലോഗിൻ വിവരം പൂർണ്ണമാണ്."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("students")}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span>വിദ്യാർത്ഥികളെ കാണുക</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* ==================== TAB 1: STUDENTS ==================== */}
        {activeTab === "students" && (() => {
          const displayedStudents = filterMissingPasswordOnly
            ? scopedStudents.filter((s) => isStudentPasswordMissing(s, activePinSource))
            : scopedStudents;
          const filteredList = displayedStudents.filter((st) => {
            const q = studentSearch.trim().toLowerCase();
            if (!q) return true;
            return (
              (st.name || "").toLowerCase().includes(q) ||
              String(st.admissionNumber || "").toLowerCase().includes(q) ||
              String(st.rollNo ?? st.rollNumber ?? "").toLowerCase().includes(q) ||
              (st.fatherName || "").toLowerCase().includes(q)
            );
          });

          return (
            <div className="space-y-4 print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold">
                    {assignedClass}
                    {assignedDiv !== "All" ? ` · ഡിവിഷൻ ${assignedDiv}` : ""} വിദ്യാർത്ഥികൾ
                  </h2>
                  <p className="text-xs text-slate-500 tabular-nums">
                    ആകെ {scopedStudents.length} · ആൺ {boysCount} · പെൺ {girlsCount}
                  </p>
                </div>
                {canEditStudents && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsUsthadSamasthaModalOpen(true)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      <span>സമസ്ത CSV ഇംപോർട്ട്</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickEditStudent(null);
                        setIsQuickAddOpen(true);
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>കുട്ടിയെ ചേർക്കുക</span>
                    </button>
                  </div>
                )}
              </div>

              {missingPasswordStudents.length > 0 && activePinSource !== "open_access" && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p className="text-xs font-bold leading-snug">
                      {missingPasswordStudents.length} വിദ്യാർത്ഥികളുടെ{" "}
                      <span className="underline">{passwordFieldMeta.shortFieldMl}</span> ബ്ലാങ്കാണ് —
                      രക്ഷിതാക്കൾക്ക് പാരന്റ് പോർട്ടലിൽ കയറാൻ ഇത് ആവശ്യമാണ്.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFilterMissingPasswordOnly((prev) => !prev)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold cursor-pointer shrink-0 transition ${
                      filterMissingPasswordOnly
                        ? "bg-slate-900 text-white"
                        : "bg-amber-600 hover:bg-amber-500 text-white"
                    }`}
                  >
                    {filterMissingPasswordOnly
                      ? "എല്ലാ കുട്ടികളെയും കാണുക"
                      : `ബ്ലാങ്കായവർ മാത്രം (${missingPasswordStudents.length})`}
                  </button>
                </div>
              )}

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="പേര്, റോൾ നമ്പർ, അഡ്മിഷൻ നമ്പർ എന്നിവ തിരയുക..."
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-2xl border border-slate-200 bg-white text-xs font-medium outline-none focus:border-emerald-500"
                />
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                {filteredList.length === 0 ? (
                  <div className="p-8 text-center text-xs font-bold text-slate-500">
                    വിദ്യാർത്ഥികളെ കണ്ടെത്തിയില്ല.
                  </div>
                ) : (
                  filteredList.map((st, idx) => {
                    const pinInfo = getEffectiveStudentPinInfo(st, activePinSource);
                    return (
                      <div
                        key={st.id}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-slate-400 tabular-nums">
                              {String(st.rollNo ?? st.rollNumber ?? idx + 1).padStart(2, "0")}
                            </span>
                            <p className="text-sm font-bold text-slate-900 truncate">{st.name}</p>
                            {st.division && (
                              <span className="text-[11px] font-bold text-slate-500">
                                ({st.division})
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate tabular-nums">
                            രക്ഷിതാവ്: {st.fatherName || "—"}
                            {st.phone ? ` · ${st.phone}` : ""}
                            {st.dob ? ` · DOB: ${formatDobReadable(st.dob)}` : ""}
                            {activePinSource !== "open_access"
                              ? ` · PIN: ${pinInfo.pin || "ബാക്കി"}`
                              : ""}
                          </p>
                        </div>
                        {canEditStudents && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setQuickEditStudent(st);
                                setIsQuickAddOpen(true);
                              }}
                              className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>തിരുത്തുക</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}

        {/* ==================== TAB 2: TARBIYAH ==================== */}
        {activeTab === "tarbiyah" && canManageTarbiyah && !activeTarbiyahCycle && (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2 shadow-2xs">
            <HeartHandshake className="w-10 h-10 text-emerald-600 mx-auto" />
            <h3 className="text-sm font-extrabold text-slate-900">
              {activeCohortFull} ക്ലാസ്സിന് സജീവ തർബിയ്യത്ത് ടേമുകൾ ഇല്ല
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              നിലവിൽ സദർ ഉസ്താദ് ഈ ക്ലാസ്സിനായി തർബിയ്യത്ത് മൂല്യനിർണ്ണയം അസൈൻ ചെയ്തിട്ടില്ല.
            </p>
          </div>
        )}

        {activeTab === "tarbiyah" && canManageTarbiyah && activeTarbiyahCycle && (
          <div className="space-y-4">
            {isGamifiedTarbiyah && <TarbiyahFlyingParticles particles={tarbiyahParticles} />}

            <div className="print:hidden space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold">
                    തർബിയ്യത്ത് മൂല്യനിർണ്ണയം · {activeCohortFull}
                  </h2>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {activeTarbiyahCycle.title || "തർബിയ്യത്ത് ടേം"} · {teacherQuestions.length}{" "}
                    അധ്യാപക ചോദ്യങ്ങൾ · ഉസ്താദ് {tarbiyahAnalytics.usthadDoneCount}/{scopedStudents.length}{" "}
                    · രക്ഷിതാവ് {tarbiyahAnalytics.parentDoneCount}/{scopedStudents.length}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isGamifiedTarbiyah && (
                    <button
                      type="button"
                      onClick={handleToggleTarbiyahMute}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        tarbiyahSfxMuted
                          ? "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                          : "bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100"
                      }`}
                    >
                      {tarbiyahSfxMuted ? (
                        <VolumeX className="w-4 h-4 shrink-0" />
                      ) : (
                        <Volume2 className="w-4 h-4 shrink-0" />
                      )}
                      <span>{tarbiyahSfxMuted ? "മ്യൂട്ട്" : "ശബ്ദം"}</span>
                    </button>
                  )}

                  {tarbiyahCyclesList.length > 1 && (
                    <div className="inline-flex items-center p-1 rounded-xl bg-white border border-slate-200 overflow-x-auto max-w-full">
                      {tarbiyahCyclesList.map((cy: any) => {
                        const isCur = cy.id === activeTarbiyahCycle?.id;
                        return (
                          <button
                            key={cy.id}
                            type="button"
                            onClick={() => handleSelectTarbiyahCycle(cy)}
                            className={`min-h-[40px] px-3 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                              isCur ? "bg-emerald-600 text-white" : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            {cy.title || "തർബിയ്യത്ത് ടേം"}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {isTarbiyahTeacherNotStarted ? (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-amber-950">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      അധ്യാപക തർബിയ്യത്ത് എൻട്രി ആരംഭിക്കുന്ന സമയം:{" "}
                      <span className="font-mono">
                        {formatDeadlineDisplayMl(activeTarbiyahCycle.teacherStartDate!)}
                      </span>
                    </span>
                  </div>
                  <LiveCountdownTimer
                    refreshNonce={timerRefreshTick}
                    target={activeTarbiyahCycle.teacherStartDate!}
                    label="തുറക്കാൻ:"
                    variant="compact"
                    tone="amber"
                    expiredLabel="ഇപ്പോൾ തുറന്നു"
                    refreshLabel="റീഫ്രഷ് ചെയ്യുക"
                    onRefresh={handleInPlaceTimerRefresh}
                  />
                </div>
              ) : isTarbiyahTeacherLocked ? (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs font-bold text-amber-950">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>സദർ ഉസ്താദ് ഈ ടേമിലെ അധ്യാപക തർബിയ്യത്ത് എൻട്രി വിൻഡോ ക്ലോസ് ചെയ്തിരിക്കുന്നു.</span>
                </div>
              ) : null}

              {/* Parent Window Lock & Class Unlock Bar */}
              {(() => {
                const parentLockEval = evaluateParentEntryLockStatus(
                  activeTarbiyahCycle,
                  assignedClass
                );
                const canUsthadUnlockHere =
                  canUnlockParentEntry && activeTarbiyahCycle?.allowUsthadParentUnlock === true;
                const clsOverride = activeTarbiyahCycle?.classParentOverrides?.[assignedClass];
                const isClsOverridden =
                  Boolean(clsOverride?.isOpen) &&
                  (!clsOverride?.extendedUntil || !isDeadlineExpired(clsOverride.extendedUntil));
                return (
                  <div
                    className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                      parentLockEval.isLocked
                        ? "bg-amber-50 border-amber-200 text-amber-950"
                        : "bg-white border-slate-200 text-slate-800"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {parentLockEval.isLocked ? (
                        <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      ) : (
                        <Clock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 space-y-1">
                        <span className="font-extrabold block">
                          രക്ഷിതാക്കളുടെ തർബിയ്യത്ത് സമയം:{" "}
                          {parentLockEval.isLocked ? "അടച്ചിരിക്കുന്നു" : "തുറന്നിരിക്കുന്നു"}
                        </span>
                        {parentLockEval.effectiveDeadline && (
                          <LiveCountdownTimer
                            refreshNonce={timerRefreshTick}
                            target={parentLockEval.effectiveDeadline}
                            label={parentLockEval.isLocked ? "അവസാനിച്ച സമയം:" : "ബാക്കി സമയം:"}
                            variant="compact"
                            tone={parentLockEval.isLocked ? "amber" : "emerald"}
                            expiredLabel="സമയം അവസാനിച്ചു"
                            refreshLabel="റീഫ്രഷ് ചെയ്യുക"
                            onRefresh={handleInPlaceTimerRefresh}
                          />
                        )}
                      </div>
                    </div>
                    {canUsthadUnlockHere && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setIsUnlockParentClassModalOpen(true)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>{isClsOverridden ? "അൺലോക്ക് സമയം മാറ്റുക" : "ക്ലാസ്സ് തുറക്കുക"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Subtabs Navigation & Save Button */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="p-1 rounded-2xl bg-slate-100 border border-slate-200 inline-flex items-center gap-1 overflow-x-auto max-w-full">
                  {[
                    { id: "entry" as const, label: "മൂല്യനിർണ്ണയം" },
                    {
                      id: "pending_reminders" as const,
                      label: `ബാക്കി & റിമൈൻഡർ (${
                        tarbiyahAnalytics.pendingParents.length +
                        tarbiyahAnalytics.pendingUsthad.length
                      })`,
                    },
                    { id: "rank_print" as const, label: "റാങ്ക് ലിസ്റ്റ് & പ്രിന്റ്" },
                  ].map((tab) => {
                    const isCur = tarbiyahSubTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setTarbiyahSubTab(tab.id)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer transition ${
                          isCur
                            ? "bg-white text-slate-900 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {tarbiyahSubTab === "entry" && !isTarbiyahTeacherLocked && !teacherDateLock.isLocked && (
                  <div className="flex items-center gap-2">
                    {!hasUnsavedTarbiyah && !isSavingPatch && (
                      <span className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>എല്ലാം സേവ് ആണ്</span>
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={isSavingPatch}
                      onClick={() => void handleSaveClassTarbiyah()}
                      className={`min-h-[44px] px-5 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition shadow-sm ${
                        hasUnsavedTarbiyah
                          ? "bg-emerald-600 hover:bg-emerald-500 shadow-md ring-2 ring-emerald-500/20"
                          : "bg-slate-900 hover:bg-slate-800"
                      }`}
                    >
                      <SavingButtonContent
                        isSaving={isSavingPatch}
                        savingLabel="സേവ് ചെയ്യുന്നു..."
                        idleLabel={hasUnsavedTarbiyah ? "മാറ്റങ്ങൾ സേവ് ചെയ്യുക" : "സ്കോർ സേവ് ചെയ്യുക"}
                        icon={<Save className="w-4 h-4 shrink-0" />}
                      />
                    </button>
                  </div>
                )}
              </div>

              {tarbiyahSubTab === "entry" && (
                <div className="space-y-2.5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                    <div className="p-1 rounded-2xl bg-slate-100/90 border border-slate-200/80 inline-flex items-center gap-1 self-start">
                      <button
                        type="button"
                        onClick={() => setTarbiyahEntryFilter("all")}
                        className={`min-h-[38px] px-3 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                          tarbiyahEntryFilter === "all"
                            ? "bg-white text-slate-900 shadow-2xs"
                            : "text-slate-600"
                        }`}
                      >
                        എല്ലാവരും ({tarbiyahAnalytics.rows.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTarbiyahEntryFilter("pending_usthad")}
                        className={`min-h-[38px] px-3 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                          tarbiyahEntryFilter === "pending_usthad"
                            ? "bg-white text-amber-800 shadow-2xs"
                            : "text-slate-600"
                        }`}
                      >
                        ഉസ്താദ് ബാക്കിയുള്ളവർ ({tarbiyahAnalytics.pendingUsthad.length})
                      </button>
                    </div>

                    {/* Term-bounded Backdated Date Switcher */}
                    <div className="flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 rounded-2xl p-1.5 shadow-2xs">
                      <span className="text-[11px] font-bold text-slate-500 pl-2 pr-1 inline-flex items-center gap-1 whitespace-nowrap">
                        <CalendarDays className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>തീയതി:</span>
                      </span>
                      <button
                        type="button"
                        disabled={clampedTarbiyahDateYmd <= usthadTermBounds.startYmd}
                        onClick={() =>
                          handleRequestTarbiyahDateChange(shiftYmd(clampedTarbiyahDateYmd, -1))
                        }
                        className="min-h-[38px] min-w-[38px] px-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 flex items-center justify-center cursor-pointer transition"
                        title="മുൻ ദിവസം"
                        aria-label="മുൻ ദിവസം"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <input
                        type="date"
                        value={clampedTarbiyahDateYmd}
                        min={usthadTermBounds.startYmd}
                        max={usthadTermBounds.maxEditableYmd}
                        onChange={(e) => handleRequestTarbiyahDateChange(e.target.value)}
                        className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono font-extrabold text-slate-900 outline-none focus:border-emerald-500 tabular-nums"
                        aria-label="തർബിയ്യത്ത് തീയതി തിരഞ്ഞെടുക്കുക"
                      />
                      <button
                        type="button"
                        disabled={clampedTarbiyahDateYmd >= usthadTermBounds.maxEditableYmd}
                        onClick={() =>
                          handleRequestTarbiyahDateChange(shiftYmd(clampedTarbiyahDateYmd, 1))
                        }
                        className="min-h-[38px] min-w-[38px] px-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 flex items-center justify-center cursor-pointer transition"
                        title="അടുത്ത ദിവസം"
                        aria-label="അടുത്ത ദിവസം"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      {isBackdatedTarbiyahDate && (
                        <button
                          type="button"
                          onClick={() =>
                            handleRequestTarbiyahDateChange(usthadTermBounds.maxEditableYmd)
                          }
                          className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold whitespace-nowrap cursor-pointer transition"
                        >
                          ഇന്ന്
                        </button>
                      )}
                    </div>
                  </div>

                  {teacherDateLock.isLocked ? (
                    <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-950 font-bold">
                      <span className="flex items-center gap-1.5">
                        <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>
                          <span className="font-mono tabular-nums">
                            {formatYmdWithWeekdayMl(clampedTarbiyahDateYmd)}
                          </span>
                          {" · "}
                          {teacherDateLock.reasonMl}
                        </span>
                      </span>
                      {isBackdatedTarbiyahDate && (
                        <button
                          type="button"
                          onClick={() =>
                            handleRequestTarbiyahDateChange(usthadTermBounds.maxEditableYmd)
                          }
                          className="min-h-[34px] px-3 rounded-xl bg-white border border-rose-200 text-rose-800 hover:bg-rose-100 text-xs font-extrabold whitespace-nowrap cursor-pointer"
                        >
                          ഇന്നത്തേക്ക് മടങ്ങുക
                        </button>
                      )}
                    </div>
                  ) : isBackdatedTarbiyahDate ? (
                    <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-950 font-bold">
                      <span>
                        കഴിഞ്ഞ തീയതി എൻട്രി / തിരുത്തൽ:{" "}
                        <span className="font-mono tabular-nums">
                          {formatYmdWithWeekdayMl(clampedTarbiyahDateYmd)}
                        </span>
                        {isSelectedDateHoliday
                          ? " · ഈ ദിവസം അവധി (Holiday) ആയി രേഖപ്പെടുത്തിയിരിക്കുന്നു"
                          : " · ഈ ദിവസത്തെ മാർക്കുകൾ ചേർക്കാനും തിരുത്താനും സാധിക്കും"}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleRequestTarbiyahDateChange(usthadTermBounds.maxEditableYmd)
                        }
                        className="min-h-[34px] px-3 rounded-xl bg-white border border-sky-200 text-sky-800 hover:bg-sky-100 text-xs font-extrabold whitespace-nowrap cursor-pointer"
                      >
                        ഇന്നത്തേക്ക് മടങ്ങുക
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            {/* SUB-TAB 1: TARBIYAH ENTRY */}
            {tarbiyahSubTab === "entry" && (
              <div className="print:hidden bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
                {tarbiyahAnalytics.entrySortedRows
                  .filter((r) => (tarbiyahEntryFilter === "pending_usthad" ? !r.teacherDone : true))
                  .map((row, idx) => {
                    const st = row.student;
                    const isExpanded = expandedTarbiyahStudentId === st.id;
                    const scores = tarbiyahDraftMap[st.id] || {};
                    const partitioned = partitionQuestionsByPendingPriority(
                      teacherQuestions,
                      row.previewRecord,
                      "teacher",
                      activeTarbiyahCycle || undefined,
                      effectiveTeacherEvalMs,
                      teacherEvalOptions
                    );
                    const timeline = isExpanded
                      ? buildPeriodHistoryTimeline(
                          row.record,
                          "teacher",
                          activeTarbiyahCycle || undefined,
                          10
                        )
                      : [];

                    const renderTeacherQ = (
                      { q, bucket, avail, submittedCurrent }: PartitionedQuestionItem,
                      highlightPending: boolean,
                      qIdx?: number
                    ) => {
                      const isBonusChecked = Boolean(tarbiyahBonusDraftMap[st.id]?.[q.id]);
                      const isHolidayDailyBlocked = Boolean(isSelectedDateHoliday && bucket === "daily");
                      const qDisabled =
                        isTarbiyahTeacherLocked ||
                        teacherDateLock.isLocked ||
                        !avail.isOpen ||
                        isHolidayDailyBlocked;
                      const slotTag = avail.activeSlot?.labelMl ? ` · ${avail.activeSlot.labelMl}` : "";
                      const qMaxPts = computeTarbiyahQuestionMaxPoints(q);
                      const qBonusPts =
                        q.bonusConfig?.enabled && Number(q.bonusConfig.points) > 0
                          ? Number(q.bonusConfig.points)
                          : 0;
                      const qEarnedNow = (scores[q.id] ?? 0) + (isBonusChecked ? qBonusPts : 0);
                      const qTotalMaxNow = qMaxPts + qBonusPts;

                      return (
                        <div
                          key={q.id}
                          className={`p-3 rounded-2xl border space-y-2 ${
                            !avail.isOpen
                              ? "bg-slate-100/80 border-slate-200 opacity-75"
                              : highlightPending
                              ? "bg-amber-50/60 border-amber-300"
                              : isGamifiedTarbiyah
                              ? "bg-gradient-to-br from-emerald-50/75 via-white to-amber-50/40 border-emerald-300 shadow-2xs"
                              : "bg-emerald-50/35 border-emerald-200"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-slate-800">
                              {typeof qIdx === "number" && (
                                <span className="font-mono text-[11px] text-slate-400 mr-1.5 tabular-nums">
                                  {String(qIdx + 1).padStart(2, "0")}.
                                </span>
                              )}
                              {q.pinned ? "📌 " : ""}
                              {q.titleMl || q.title}
                            </p>
                            <div className="flex flex-col items-end gap-0.5 shrink-0 tabular-nums">
                              {isGamifiedTarbiyah && (
                                <div className="flex items-center gap-1">
                                  <PointRewardChip points={qEarnedNow} selected={qEarnedNow > 0} compact />
                                  <span className="text-[10px] font-mono text-slate-500">
                                    / {qTotalMaxNow}
                                  </span>
                                </div>
                              )}
                              <span
                                className={`text-[11px] font-bold tabular-nums ${
                                  submittedCurrent
                                    ? isTarbiyahPendingSync
                                      ? "text-amber-700"
                                      : "text-emerald-700"
                                    : avail.isOpen
                                    ? "text-amber-700"
                                    : "text-slate-500"
                                }`}
                              >
                                {getCadenceShortMl(bucket)}
                                {slotTag}
                                {submittedCurrent
                                  ? isTarbiyahPendingSync
                                    ? " · ⏳ സിങ്ക് ബാക്കി"
                                    : " · രേഖപ്പെടുത്തി ✓"
                                  : avail.isOpen
                                  ? " · ബാക്കി"
                                  : ` · ${avail.windowLabelMl}`}
                              </span>
                            </div>
                          </div>

                          {(!avail.isOpen || isHolidayDailyBlocked) && (
                            <p className="text-[11px] font-bold text-amber-800 flex items-center gap-1">
                              <Lock className="w-3 h-3 shrink-0" />
                              <span>
                                {isHolidayDailyBlocked
                                  ? "അവധി ദിനം — പ്രതിദിന എൻട്രി ആവശ്യമില്ല"
                                  : avail.reasonMl}
                              </span>
                            </p>
                          )}

                          <div className={qDisabled ? "opacity-60 pointer-events-none" : ""}>
                            {renderQuestionInputWidget(
                              q,
                              scores[q.id],
                              (val) => {
                                if (qDisabled) return;
                                setHasUnsavedTarbiyah(true);
                                setTarbiyahDraftMap((prev) => ({
                                  ...prev,
                                  [st.id]: {
                                    ...(prev[st.id] || {}),
                                    [q.id]: val,
                                  },
                                }));
                              },
                              false,
                              {
                                widgetKey: `${st.id}_${q.id}`,
                                selectedChecklist: tarbiyahChecklistDraftMap[st.id]?.[q.id],
                                initialNamazDetail: tarbiyahNamazDraftMap[st.id]?.[q.id],
                                onNamazDetailChange: (detail) => {
                                  if (qDisabled) return;
                                  setHasUnsavedTarbiyah(true);
                                  setTarbiyahNamazDraftMap((prev) => ({
                                    ...prev,
                                    [st.id]: {
                                      ...(prev[st.id] || {}),
                                      [q.id]: detail,
                                    },
                                  }));
                                },
                                onChecklistChange: (keys, totalScore) => {
                                  if (qDisabled) return;
                                  setHasUnsavedTarbiyah(true);
                                  setTarbiyahChecklistDraftMap((prev) => ({
                                    ...prev,
                                    [st.id]: {
                                      ...(prev[st.id] || {}),
                                      [q.id]: keys,
                                    },
                                  }));
                                  setTarbiyahDraftMap((prev) => ({
                                    ...prev,
                                    [st.id]: {
                                      ...(prev[st.id] || {}),
                                      [q.id]: totalScore,
                                    },
                                  }));
                                },
                                ...(isGamifiedTarbiyah
                                  ? { uiStyle: "gamified", onFeedback: fireGamifiedWidgetFeedback }
                                  : {}),
                              }
                            )}
                          </div>

                          {q.answerType !== "namaz_options" && (
                            <TarbiyahBonusToggle
                              question={q}
                              checked={isBonusChecked}
                              disabled={qDisabled}
                              uiStyle={isGamifiedTarbiyah ? "gamified" : "classic"}
                              onFeedback={isGamifiedTarbiyah ? fireGamifiedWidgetFeedback : undefined}
                              onToggle={(checked) => {
                                if (qDisabled) return;
                                setHasUnsavedTarbiyah(true);
                                setTarbiyahBonusDraftMap((prev) => ({
                                  ...prev,
                                  [st.id]: {
                                    ...(prev[st.id] || {}),
                                    [q.id]: checked,
                                  },
                                }));
                              }}
                            />
                          )}
                        </div>
                      );
                    };

                    return (
                      <div key={st.id} className="p-3.5 space-y-3">
                        <button
                          type="button"
                          onClick={() => setExpandedTarbiyahStudentId(isExpanded ? null : st.id)}
                          className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              <span className="font-mono text-xs text-slate-400 mr-1.5 tabular-nums">
                                {String(st.rollNo || st.rollNumber || idx + 1).padStart(2, "0")}
                              </span>
                              {st.name}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              ഉസ്താദ്:{" "}
                              <strong className="text-emerald-700">
                                {row.teacherPts}/{row.maxTeacherActual}
                              </strong>
                              {" · "}രക്ഷിതാവ്:{" "}
                              <strong className="text-indigo-700">
                                {row.parentPts}/{row.maxParentActual}
                              </strong>
                              {" · "}
                              <strong
                                className={
                                  row.usthadPendingCount > 0 ? "text-amber-700" : "text-emerald-700"
                                }
                              >
                                {row.usthadPendingCount > 0
                                  ? `${row.usthadPendingCount} ചോദ്യം ബാക്കി`
                                  : "പൂർത്തിയായി ✓"}
                              </strong>
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-xs font-extrabold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-xl tabular-nums">
                              {row.totalScore}/{row.maxTotalScore}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-slate-400 transition-transform ${
                                isExpanded ? "rotate-180" : ""
                              }`}
                            />
                          </div>
                        </button>

                        {isExpanded && (() => {
                          const missedDaysForStudent = getUsthadMissedDaysForStudentRecord(
                            activeTarbiyahCycle,
                            teacherQuestions,
                            row.record,
                            usthadTermBounds
                          );
                          return (
                            <div className="space-y-3 pt-1">
                              {missedDaysForStudent.length > 0 && (
                                <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 space-y-2">
                                  <p className="text-xs font-extrabold text-sky-950 flex items-center gap-1.5">
                                    <CalendarDays className="w-4 h-4 text-sky-700 shrink-0" />
                                    <span>ഈ കുട്ടിക്ക് അധ്യാപക വിലയിരുത്തൽ ബാക്കിയുള്ള {missedDaysForStudent.length} ദിവസങ്ങൾ:</span>
                                  </p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {missedDaysForStudent.map((ymd) => (
                                      <button
                                        key={ymd}
                                        type="button"
                                        onClick={() => handleRequestTarbiyahDateChange(ymd)}
                                        className="min-h-[36px] px-3 rounded-xl bg-white border border-sky-200 text-sky-900 text-xs font-mono font-extrabold hover:bg-sky-100 cursor-pointer shadow-2xs"
                                      >
                                        {formatYmdWithWeekdayMl(ymd)}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            {partitioned.pendingPriority.length > 0 && (
                              <div className="space-y-2">
                                <p className="text-[11px] font-extrabold text-amber-800">
                                  രേഖപ്പെടുത്താൻ ബാക്കിയുള്ളവ
                                </p>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                  {partitioned.pendingPriority.map((item, qIdx) =>
                                    renderTeacherQ(item, true, qIdx)
                                  )}
                                </div>
                              </div>
                            )}
                            {[...partitioned.completedCurrent, ...partitioned.lockedOrClosed].length >
                              0 && (
                              <div className="space-y-2">
                                <p className="text-[11px] font-extrabold text-slate-600">
                                  പൂർത്തിയാക്കിയവ / അടച്ചവ
                                </p>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                  {[
                                    ...partitioned.completedCurrent,
                                    ...partitioned.lockedOrClosed,
                                  ].map((item, qIdx) => renderTeacherQ(item, false, qIdx))}
                                </div>
                              </div>
                            )}

                            {timeline.length > 0 && (
                              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                                <p className="text-[11px] font-extrabold text-slate-700">
                                  കഴിഞ്ഞ ദിവസങ്ങളിലെ ഹിസ്റ്ററി (തൊട്ട് തിരുത്താം)
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {timeline.map((t) => {
                                    const canJumpDaily =
                                      t.cadence === "daily" &&
                                      t.status !== "skipped" &&
                                      t.periodKey >= usthadTermBounds.startYmd &&
                                      t.periodKey <= usthadTermBounds.maxEditableYmd;
                                    const isActiveHistDay = canJumpDaily && t.periodKey === clampedTarbiyahDateYmd;
                                    return canJumpDaily ? (
                                      <button
                                        key={t.periodKey}
                                        type="button"
                                        onClick={() => handleRequestTarbiyahDateChange(t.periodKey)}
                                        className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-bold tabular-nums cursor-pointer transition ${
                                          isActiveHistDay
                                            ? "bg-sky-600 border-sky-600 text-white"
                                            : "bg-white border-slate-200 text-slate-700 hover:border-emerald-400 hover:bg-emerald-50"
                                        }`}
                                      >
                                        {t.labelMl}: {t.earnedPoints} pt
                                      </button>
                                    ) : (
                                      <span
                                        key={t.periodKey}
                                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-500 tabular-nums"
                                      >
                                        {t.labelMl}: {t.status === "skipped" ? "അവധി" : `${t.earnedPoints} pt`}
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                    );
                  })}
              </div>
            )}

            {/* SUB-TAB 2: PENDING & WHATSAPP REMINDERS */}
            {tarbiyahSubTab === "pending_reminders" && (
              <div className="print:hidden space-y-3">
                <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="p-1 rounded-2xl bg-slate-100 border border-slate-200 grid grid-cols-3 sm:inline-flex items-center gap-1 w-full sm:w-auto">
                    {[
                      {
                        id: "parent_pending" as const,
                        label: "രക്ഷിതാവ് ബാക്കി",
                        count: tarbiyahAnalytics.pendingParents.length,
                      },
                      {
                        id: "usthad_pending" as const,
                        label: "ഉസ്താദ് ബാക്കി",
                        count: tarbiyahAnalytics.pendingUsthad.length,
                      },
                      {
                        id: "completed" as const,
                        label: "പൂർത്തിയായവർ",
                        count: tarbiyahAnalytics.bothCompleted.length,
                      },
                    ].map((opt) => {
                      const active = tarbiyahPendingFilter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTarbiyahPendingFilter(opt.id)}
                          className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                            active ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                          }`}
                        >
                          {opt.label} ({opt.count})
                        </button>
                      );
                    })}
                  </div>
                  {tarbiyahPendingFilter === "parent_pending" &&
                    tarbiyahAnalytics.pendingParents.length > 0 && (() => {
                      const todayYmd = getLocalPeriodKey("daily", getIstWallDate(Date.now()));
                      const allPendingBuckets = Array.from(
                        new Set(
                          tarbiyahAnalytics.pendingParents.flatMap(
                            (r) => r.pendingParentBuckets || []
                          )
                        )
                      );
                      const cadenceLabel = formatCadenceBucketsMl(allPendingBuckets);
                      const divLabel =
                        assignedDiv && assignedDiv !== "All" ? ` · ഡിവിഷൻ ${assignedDiv}` : "";
                      const groupUrl = buildParentPortalUrl(resolvedInstForLinks, {
                        madrasa:
                          portalState?.madrasaProfile?.madrasaRegNo ||
                          portalState?.madrasaProfile?.madrasaName,
                        classLevel: assignedClass,
                        division: assignedDiv && assignedDiv !== "All" ? assignedDiv : undefined,
                        cycle: activeTarbiyahCycle?.id,
                        year: portalState?.madrasaProfile?.academicYear,
                      });
                      const names = tarbiyahAnalytics.pendingParents
                        .map((r, i) => `${i + 1}. ${r.student.name}`)
                        .join("\n");
                      const groupMsg = [
                        `*${portalState?.madrasaProfile?.madrasaName || "മദ്റസ"}*`,
                        `${assignedClass}${divLabel} — തർബിയ്യത്ത് ഓർമ്മപ്പെടുത്തൽ (${
                          activeTarbiyahCycle?.title || "തർബിയ്യത്ത്"
                        })`,
                        `തീയതി: ${formatYmdWithWeekdayMl(todayYmd)}`,
                        ...(cadenceLabel ? [`ബാക്കി വിഭാഗം: ${cadenceLabel}`] : []),
                        `താഴെ പറയുന്ന കുട്ടികളുടെ രക്ഷിതാക്കൾ ദയവായി തർബിയ്യത്ത് എൻട്രി പൂർത്തിയാക്കുക (ബാക്കി: ${tarbiyahAnalytics.pendingParents.length}):`,
                        names,
                        `ലിങ്ക്: ${groupUrl}`,
                      ].join("\n");
                      const waCheck = buildWhatsAppShareUrl(undefined, groupMsg);
                      return (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              void copyTextToClipboard(groupMsg).then((ok) => {
                                showToast(
                                  ok
                                    ? "ക്ലാസ് ഗ്രൂപ്പ് മെസ്സേജ് കോപ്പി ചെയ്തു!"
                                    : "കോപ്പി ചെയ്യാൻ കഴിഞ്ഞില്ല — വീണ്ടും ശ്രമിക്കുക.",
                                  ok ? "success" : "error"
                                );
                              });
                            }}
                            className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>ഗ്രൂപ്പ് മെസ്സേജ്</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyOrShareWhatsApp(
                                undefined,
                                groupMsg,
                                "ക്ലാസ് ഗ്രൂപ്പ് റിമൈൻഡർ തയ്യാറായി!"
                              )
                            }
                            className={`min-h-[38px] px-3 rounded-xl text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                              waCheck.isTooLong
                                ? "bg-amber-600 hover:bg-amber-500"
                                : "bg-emerald-600 hover:bg-emerald-500"
                            }`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp ഗ്രൂപ്പ്</span>
                          </button>
                        </div>
                      );
                    })()}
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                  {(tarbiyahPendingFilter === "parent_pending"
                    ? tarbiyahAnalytics.pendingParents
                    : tarbiyahPendingFilter === "usthad_pending"
                    ? tarbiyahAnalytics.pendingUsthad
                    : tarbiyahAnalytics.bothCompleted
                  ).map((row) => (
                    <div
                      key={row.student.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{row.student.name}</p>
                        <p className="text-xs text-slate-500 truncate tabular-nums">
                          രക്ഷിതാവ്: {row.student.fatherName || "—"}
                          {row.student.phone ? ` · ${row.student.phone}` : ""}
                          {" · "}ഉസ്താദ് {row.teacherPts} / രക്ഷിതാവ് {row.parentPts}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {canUnlockParentEntry &&
                          activeTarbiyahCycle?.allowUsthadParentUnlock === true && (
                            <button
                              type="button"
                              onClick={() => {
                                const yestYmd = getLocalPeriodKey(
                                  "daily",
                                  getIstWallDate(Date.now() - 86400000)
                                );
                                setStudentUnlockDayChoice("latest");
                                setStudentUnlockCustomDate(yestYmd);
                                setStudentUnlockDurationHours(24);
                                setStudentUnlockModalTarget({
                                  studentId: row.student.id,
                                  studentName: row.student.name,
                                  isCurrentlyUnlocked: Boolean(
                                    activeTarbiyahCycle?.unlockedParentStudentIds?.[row.student.id]
                                  ),
                                });
                              }}
                              className="min-h-[40px] px-3 rounded-xl border border-sky-300 bg-sky-50 text-sky-900 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Unlock className="w-3.5 h-3.5 shrink-0" />
                              <span>അൺലോക്ക്</span>
                            </button>
                          )}

                        {tarbiyahPendingFilter === "parent_pending" && (
                          <button
                            type="button"
                            onClick={() => {
                              const stDiv =
                                String(row.student.division || assignedDiv || "A").trim().toUpperCase() || "A";
                              const url = buildParentPortalUrl(resolvedInstForLinks, {
                                madrasa:
                                  portalState?.madrasaProfile?.madrasaRegNo ||
                                  portalState?.madrasaProfile?.madrasaName,
                                classLevel: assignedClass,
                                division: stDiv,
                                studentId: row.student.id,
                                cycle: activeTarbiyahCycle?.id,
                                year: portalState?.madrasaProfile?.academicYear,
                              });
                              const todayYmd = getLocalPeriodKey("daily", getIstWallDate(Date.now()));
                              const cadenceLabel = formatCadenceBucketsMl(row.pendingParentBuckets || []);
                              const pinInfo = getEffectiveStudentPinInfo(
                                row.student,
                                (activeTarbiyahCycle?.parentPinSource || "dob") as StudentPinSourceType
                              );
                              const msgLines = [
                                `അസ്സലാമു അലൈക്കും വറഹ്മതുല്ലാഹ്,`,
                                `*${portalState?.madrasaProfile?.madrasaName || "മദ്റസ"}*`,
                                `${assignedClass} · ഡിവിഷൻ ${stDiv} വിദ്യാർത്ഥി *${row.student.name}* - ന്റെ "${
                                  activeTarbiyahCycle?.title || "തർബിയ്യത്ത്"
                                }" വിലയിരുത്തൽ രക്ഷിതാവ് പൂരിപ്പിക്കാൻ ബാക്കിയുണ്ട്.`,
                                `തീയതി: ${formatYmdWithWeekdayMl(todayYmd)}`,
                                ...(cadenceLabel ? [`ബാക്കി വിഭാഗം: ${cadenceLabel}`] : []),
                                `താഴെ കാണുന്ന ലിങ്ക് തുറന്ന് ഉടൻ സമർപ്പിക്കുക:\n${url}`,
                                ...(pinInfo.pin ? [`PIN: ${pinInfo.pin}`] : []),
                              ];
                              void handleCopyOrShareWhatsApp(
                                row.student.phone,
                                msgLines.join("\n"),
                                `${row.student.name}-നുള്ള തർബിയ്യത്ത് റിമൈൻഡർ തയ്യാറായി!`
                              );
                            }}
                            className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp റിമൈൻഡർ</span>
                          </button>
                        )}

                        {tarbiyahPendingFilter === "usthad_pending" && (
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedTarbiyahStudentId(row.student.id);
                              setTarbiyahSubTab("entry");
                            }}
                            className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                          >
                            മാർക്ക് നൽകുക
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SUB-TAB 3: RANK LIST & PRINT */}
            {tarbiyahSubTab === "rank_print" && (
              <div className="space-y-4">
                <div className="print:hidden bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      ക്ലാസ് തർബിയ്യത്ത് റാങ്ക് പട്ടിക
                    </h3>
                    <p className="text-xs text-slate-500">
                      PNG ചിത്രമായി സേവ് ചെയ്യുകയോ WhatsApp വഴി ഷെയർ ചെയ്യുകയോ പ്രിന്റ് ചെയ്യുകയോ ചെയ്യാം.
                    </p>
                  </div>
                  {canPrintClassReports ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={tarbiyahRankPngBusy !== null}
                        onClick={async () => {
                          const el = document.getElementById("usthad-tarbiyah-rank-sheet");
                          if (!el) return;
                          setTarbiyahRankPngBusy("download");
                          try {
                            const mName =
                              portalState?.madrasaProfile?.madrasaName ||
                              publicMeta?.madrasaName ||
                              "Madrasa";
                            const slug = `${mName.replace(/\s+/g, "_")}_${assignedClass.replace(
                              /\s+/g,
                              "_"
                            )}_Tarbiyah_Rank.png`;
                            await downloadElementAsPng(el, slug);
                            showToast("റാങ്ക് പട്ടിക ചിത്രമായി (PNG) ഡൗൺലോഡ് ചെയ്തു!");
                          } catch {
                            showToast("ചിത്രം തയ്യാറാക്കുന്നതിൽ തടസ്സമുണ്ടായി.", "error");
                          } finally {
                            setTarbiyahRankPngBusy(null);
                          }
                        }}
                        className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {tarbiyahRankPngBusy === "download" ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                        <span>ചിത്രമായി (PNG)</span>
                      </button>

                      <button
                        type="button"
                        disabled={tarbiyahRankPngBusy !== null}
                        onClick={async () => {
                          const el = document.getElementById("usthad-tarbiyah-rank-sheet");
                          if (!el) return;
                          setTarbiyahRankPngBusy("whatsapp");
                          try {
                            const mName =
                              portalState?.madrasaProfile?.madrasaName ||
                              publicMeta?.madrasaName ||
                              "മദ്റസ";
                            const slug = `${mName.replace(/\s+/g, "_")}_${assignedClass.replace(
                              /\s+/g,
                              "_"
                            )}_Tarbiyah_Rank.png`;
                            const resMode = await shareElementPngToWhatsApp(el, {
                              fileName: slug,
                              title: `${mName} - ${assignedClass} തർബിയ്യത്ത് റാങ്ക് പട്ടിക`,
                              text: `*${mName}* — ${assignedClass} തർബിയ്യത്ത് റാങ്ക് പട്ടിക`,
                            });
                            showToast(
                              resMode === "web_share"
                                ? "വാട്സ്ആപ്പ് ഷെയർ തുറന്നു!"
                                : "PNG ചിത്രം സേവ് ചെയ്തു — വാട്സ്ആപ്പിൽ അയക്കാം."
                            );
                          } catch {
                            showToast("വാട്സ്ആപ്പ് ഷെയർ തയ്യാറാക്കാൻ കഴിഞ്ഞില്ല.", "error");
                          } finally {
                            setTarbiyahRankPngBusy(null);
                          }
                        }}
                        className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {tarbiyahRankPngBusy === "whatsapp" ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Share2 className="w-4 h-4" />
                        )}
                        <span>വാട്സ്ആപ്പ് (PNG)</span>
                      </button>

                      {activeTarbiyahCycle && (
                        <button
                          type="button"
                          onClick={() => setLedgerModalOpen(true)}
                          className="min-h-[42px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          title="ക്ലാസ്/ഡിവിഷൻ തിരിച്ച് ദൈനംദിന പോയിന്റ് നില (A4 Landscape PDF)"
                        >
                          <Table2 className="w-4 h-4" />
                          <span>പോയിന്റ് നില (A4 PDF)</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-4 h-4" />
                        <span>പ്രിന്റ് / PDF</span>
                      </button>
                    </div>
                  ) : (
                    <span className="min-h-[40px] px-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      <span>പ്രിന്റ് അനുമതി സദർ നിയന്ത്രിച്ചിരിക്കുന്നു</span>
                    </span>
                  )}
                </div>

                {tarbiyahAnalytics.rankedRows.length > 0 && (
                  <div className="print:hidden grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {tarbiyahAnalytics.rankedRows.slice(0, 3).map((item) => (
                      <div
                        key={item.student.id}
                        className={`bg-white border rounded-2xl p-4 text-center space-y-1 ${
                          item.rank === 1 ? "border-amber-400" : "border-slate-200"
                        }`}
                      >
                        <div className="inline-flex items-center justify-center gap-1 text-xs font-extrabold text-amber-700">
                          <Trophy className="w-4 h-4" />
                          <span>
                            {item.rank === 1
                              ? "1st · ബെസ്റ്റ് സ്റ്റുഡന്റ്"
                              : item.rank === 2
                              ? "2nd സ്ഥാനം"
                              : item.rank === 3
                              ? "3rd സ്ഥാനം"
                              : `${item.rank}th സ്ഥാനം`}
                          </span>
                        </div>
                        <p className="text-sm font-extrabold text-slate-900 truncate">
                          {item.student.name}
                        </p>
                        <p className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
                          {item.totalScore} / {item.maxTotalScore} ({item.percentage}%)
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <UsthadTarbiyahReportSheet
                  madrasaName={
                    portalState?.madrasaProfile?.madrasaName || publicMeta?.madrasaName || "മദ്റസ"
                  }
                  madrasaPlace={portalState?.madrasaProfile?.madrasaPlace}
                  madrasaRegNo={portalState?.madrasaProfile?.madrasaRegNo}
                  academicYear={portalState?.madrasaProfile?.academicYear}
                  cycleTitle={activeTarbiyahCycle.title || "തർബിയ്യത്ത് മൂല്യനിർണ്ണയം"}
                  assignedClass={assignedClass}
                  assignedDiv={assignedDiv}
                  usthadName={loggedInUsthad.name}
                  rankedRows={tarbiyahAnalytics.rankedRows}
                  hasCheckpoints={tarbiyahAnalytics.hasCheckpoints}
                />
              </div>
            )}
          </div>
        )}
      </main>

      {/* MOBILE BOTTOM NAV */}
      <div className="print:hidden md:hidden fixed bottom-3 left-2.5 right-2.5 z-40 flex items-center pointer-events-none">
        <nav
          aria-label="ഉസ്താദ് പോർട്ടൽ ടാബുകൾ"
          className="flex-1 min-w-0 pointer-events-auto bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-2xl rounded-2xl px-1.5 py-1.5 flex items-center gap-1"
        >
          {allowedTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] rounded-xl flex items-center justify-center transition-all duration-200 cursor-pointer ${
                  isActive
                    ? "flex-[1.8] min-w-0 px-2.5 bg-emerald-600 text-white shadow-sm font-extrabold gap-1.5"
                    : "flex-1 min-w-0 px-1.5 bg-transparent text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {isActive && (
                  <span className="text-[11px] leading-tight whitespace-nowrap truncate">
                    {tab.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* CLASS SWITCH MODAL (WITH UNSAVED PROTECTION) */}
      {isClassSwitchModalOpen && (
        <div className="print:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900">
                {pendingSwitchCohort ? "സേവ് ചെയ്യാത്ത മാറ്റങ്ങൾ ഉണ്ട്" : "ക്ലാസ്സ് / ഡിവിഷൻ മാറ്റുക"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsClassSwitchModalOpen(false);
                  setPendingSwitchCohort(null);
                }}
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {pendingSwitchCohort ? (
              <div className="space-y-3 text-xs">
                <p className="text-slate-600">
                  {activeCohortFull} ക്ലാസ്സിലെ തർബിയ്യത്ത് മാറ്റങ്ങൾ സേവ് ചെയ്തിട്ടില്ല. സേവ് ചെയ്യാതെ{" "}
                  <strong>{formatCohortFullLabel(pendingSwitchCohort)}</strong>-ലേക്ക് മാറണോ?
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingSwitchCohort(null)}
                    className="min-h-[42px] px-4 rounded-xl border border-slate-200 font-bold text-slate-700 cursor-pointer"
                  >
                    വേണ്ട
                  </button>
                  <button
                    type="button"
                    onClick={() => commitCohortSwitch(pendingSwitchCohort)}
                    className="min-h-[42px] px-4 rounded-xl bg-amber-600 text-white font-extrabold cursor-pointer"
                  >
                    സേവ് ചെയ്യാതെ മാറുക
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {assignedCohorts.map((c) => {
                  const isCur =
                    c.classLevel === activeCohort.classLevel &&
                    c.division === activeCohort.division;
                  return (
                    <button
                      key={`${c.classLevel}_${c.division}`}
                      type="button"
                      onClick={() => {
                        if (isCur) {
                          setIsClassSwitchModalOpen(false);
                        } else if (hasUnsavedTarbiyah) {
                          setPendingSwitchCohort(c);
                        } else {
                          commitCohortSwitch(c);
                        }
                      }}
                      className={`w-full min-h-[46px] px-4 rounded-2xl border text-left text-xs font-extrabold flex items-center justify-between cursor-pointer ${
                        isCur
                          ? "bg-emerald-50 border-emerald-500 text-emerald-900"
                          : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"
                      }`}
                    >
                      <span>{formatCohortFullLabel(c)}</span>
                      {isCur && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* UNLOCK PARENT CLASS MODAL */}
      {isUnlockParentClassModalOpen && activeTarbiyahCycle && (
        <div className="print:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900">
                {assignedClass} പാരന്റ് എൻട്രി അൺലോക്ക് ചെയ്യുക
              </h3>
              <button
                type="button"
                onClick={() => setIsUnlockParentClassModalOpen(false)}
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block font-bold text-slate-700">എത്ര സമയം വരെ തുറക്കണം?</label>
              <DateTimeDeadlineInput
                value={parentExtendDateDraft}
                onChange={setParentExtendDateDraft}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsUnlockParentClassModalOpen(false);
                    void handleParentWindowOverride({ scope: "class", isOpen: false });
                  }}
                  className="min-h-[42px] px-4 rounded-xl border border-rose-200 text-rose-700 font-bold cursor-pointer"
                >
                  ലോക്ക് ചെയ്യുക
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsUnlockParentClassModalOpen(false);
                    void handleParentWindowOverride({
                      scope: "class",
                      isOpen: true,
                      extendedUntil: parentExtendDateDraft,
                    });
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-white font-extrabold cursor-pointer"
                >
                  ക്ലാസ്സ് തുറക്കുക
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* UNLOCK INDIVIDUAL STUDENT MODAL */}
      {studentUnlockModalTarget && activeTarbiyahCycle && (() => {
        const todayPk = getLocalPeriodKey("daily", getIstWallDate());
        const yestPk = getLocalPeriodKey("daily", getIstWallDate(Date.now() - 86400000));
        const computedTargetPk =
          studentUnlockDayChoice === "latest"
            ? todayPk
            : studentUnlockDayChoice === "yesterday"
            ? yestPk
            : studentUnlockCustomDate || todayPk;
        const computeExtendedUntil = () =>
          new Date(Date.now() + studentUnlockDurationHours * 3600 * 1000).toISOString();

        return (
          <div className="print:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {studentUnlockModalTarget.studentName} · റീ-സബ്മിറ്റ് അൺലോക്ക്
                  </h3>
                  <p className="text-xs text-slate-500">
                    രക്ഷിതാവിന് വിട്ടുപോയ ദിവസത്തെ ഫോം വീണ്ടും സമർപ്പിക്കാൻ അനുമതി നൽകുക
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStudentUnlockModalTarget(null)}
                  className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <span className="font-extrabold text-slate-800 block">ഏത് ദിവസത്തേക്ക്?</span>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 border border-slate-200">
                  {[
                    { id: "latest" as const, label: "ഇന്ന്" },
                    { id: "yesterday" as const, label: "ഇന്നലെ" },
                    { id: "custom" as const, label: "മറ്റൊരു തിയ്യതി" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStudentUnlockDayChoice(opt.id)}
                      className={`min-h-[38px] px-2 rounded-xl font-bold cursor-pointer ${
                        studentUnlockDayChoice === opt.id
                          ? "bg-white text-slate-950 shadow-xs font-extrabold"
                          : "text-slate-600"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {studentUnlockDayChoice === "custom" && (
                  <input
                    type="date"
                    value={studentUnlockCustomDate}
                    onChange={(e) => setStudentUnlockCustomDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs"
                  />
                )}

                <span className="font-extrabold text-slate-800 block">അൺലോക്ക് കാലാവധി:</span>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 border border-slate-200">
                  {[
                    { hrs: 24 as const, label: "24 മണിക്കൂർ" },
                    { hrs: 48 as const, label: "48 മണിക്കൂർ" },
                    { hrs: 168 as const, label: "7 ദിവസം" },
                  ].map((opt) => (
                    <button
                      key={opt.hrs}
                      type="button"
                      onClick={() => setStudentUnlockDurationHours(opt.hrs)}
                      className={`min-h-[38px] px-2 rounded-xl font-bold cursor-pointer ${
                        studentUnlockDurationHours === opt.hrs
                          ? "bg-white text-slate-950 shadow-xs font-extrabold"
                          : "text-slate-600"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                {studentUnlockModalTarget.isCurrentlyUnlocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      const sid = studentUnlockModalTarget.studentId;
                      setStudentUnlockModalTarget(null);
                      void handleParentWindowOverride({
                        scope: "student",
                        studentId: sid,
                        isOpen: false,
                      });
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-700 text-xs font-extrabold cursor-pointer"
                  >
                    അൺലോക്ക് പിൻവലിക്കുക
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStudentUnlockModalTarget(null)}
                    className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    റദ്ദാക്കുക
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const sid = studentUnlockModalTarget.studentId;
                      setStudentUnlockModalTarget(null);
                      void handleParentWindowOverride({
                        scope: "student",
                        studentId: sid,
                        isOpen: true,
                        extendedUntil: computeExtendedUntil(),
                        targetPeriodKey: computedTargetPk,
                      });
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    അൺലോക്ക് നൽകുക
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* QUICK STUDENT ADD / EDIT SHEET */}
      <QuickStudentAddSheet
        isOpen={isQuickAddOpen}
        onClose={() => {
          setIsQuickAddOpen(false);
          setQuickEditStudent(null);
        }}
        students={portalState?.students || []}
        classDivisionsMap={portalState?.classDivisionsMap}
        madrasaName={portalState?.madrasaProfile?.madrasaName}
        madrasaPlace={portalState?.madrasaProfile?.madrasaPlace}
        autoCalculateMeeladCategory={
          portalState?.madrasaProfile?.autoCalculateMeeladCategory !== false
        }
        studentPinSource={activePinSource}
        lockedClassLevel={assignedClass}
        lockedDivision={assignedDiv}
        initialStudentToEdit={quickEditStudent}
        instId={resolvedInstForLinks}
        onUpsertStudents={(saved) => void handleUpsertScopedStudents(saved)}
      />

      {/* SAMASTHA CSV IMPORTER */}
      <SamasthaCsvImporterModal
        isOpen={isUsthadSamasthaModalOpen}
        onClose={() => setIsUsthadSamasthaModalOpen(false)}
        onImportStudents={(imported) => void handleUpsertScopedStudents(imported)}
        defaultClass={assignedClass}
        defaultDivision={assignedDiv}
        lockedClassLevel={assignedClass}
        lockedDivision={assignedDiv}
        madrasaName={portalState?.madrasaProfile?.madrasaName || publicMeta?.madrasaName}
        existingStudentsCount={scopedStudents.length}
        existingStudents={portalState?.students || []}
      />

      {activeTarbiyahCycle && (
        <TarbiyahDailyLedgerModal
          isOpen={ledgerModalOpen}
          onClose={() => setLedgerModalOpen(false)}
          cycle={activeTarbiyahCycle}
          students={portalState?.students || []}
          madrasaName={
            portalState?.madrasaProfile?.madrasaName || publicMeta?.madrasaName || "സമസ്ത മദ്റസ"
          }
          madrasaPlace={portalState?.madrasaProfile?.madrasaPlace || publicMeta?.madrasaPlace}
          madrasaRegNo={portalState?.madrasaProfile?.madrasaRegNo || publicMeta?.madrasaRegNo}
          lockedClass={assignedClass}
          lockedDivision={assignedDiv}
          usthadName={loggedInUsthad?.name}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(confirmOptions)}
        options={confirmOptions}
        onClose={() => setConfirmOptions(null)}
        lang="ml"
      />
    </div>
  );
}

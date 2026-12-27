import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  HeartHandshake,
  Trophy,
  Lock,
  Unlock,
  KeyRound,
  Users,
  CheckCircle2,
  Sparkles,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  LogOut,
  Eye,
  EyeOff,
  ShieldCheck,
  X,
  Check,
  Clock,
  Home,
  User,
  History,
  GitCompareArrows,
  ChevronRight,
  ChevronDown,
  FileSpreadsheet,
  AlertTriangle,
  Volume2,
  VolumeX,
  CalendarDays,
  Loader2,
} from "lucide-react";
import {
  Student,
  StudentPinSourceType,
  SiblingSecurityMode,
  StudentTarbiyahRecord,
  TarbiyahCycle,
  TarbiyahQuestion,
  TarbiyahCadenceBucketKey,
  CentralUsthad,
  verifyStrictStudentPin,
  getPasswordFieldMetaMl,
  getEffectiveStudentPinInfo,
  parseDobParts,
  evaluateParentEntryLockStatus,
  getLocalTodayYmd,
  isClassApplicableToTarbiyahCycle,
  isTarbiyahParentQuestion,
  computeTarbiyahQuestionMaxPoints,
  evaluateTarbiyahPortalVisibility,
  evaluateTarbiyahResultPublished,
  recalculateStudentTarbiyahRecord,
  TarbiyahNamazDetailRecord,
} from "../types";
import {
  HUB_KEYS,
  normalizeHubClass,
  normalizeHubDivision,
  sanitizeStudentRecord,
  loadCentralUsthads,
} from "../utils/centralHubSync";
import { normalizeWhatsAppPhone } from "../utils/whatsappReminder";
import { renderQuestionInputWidget } from "./TarbiyahManager";
import { TarbiyahBonusToggle, TarbiyahWidgetFeedbackMeta } from "./tarbiyah/TarbiyahWidgets";
import { ParentProgramCalendarPanel } from "./tarbiyah/ParentProgramCalendarPanel";
import { ParentTarbiyahSwipeDeck } from "./tarbiyah/ParentTarbiyahSwipeDeck";
import { ParentVictoryDashboard } from "./tarbiyah/ParentVictoryDashboard";
import type { VictoryReceiptSnapshot } from "../utils/tarbiyahVictoryInsights";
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
import {
  loadTarbiyahV2Store,
  saveTarbiyahV2StoreLocally,
  mergeTarbiyahStudentRecords,
} from "../utils/tarbiyahStore";
import {
  scrubRecordForParentView,
} from "../utils/tarbiyahEngine";
import {
  ALL_TARBIYAH_CADENCE_BUCKETS,
  getQuestionCadenceBucket,
  isPeriodicBucket,
  formatPeriodKeyMl,
  resolveActivePeriodKeyForQuestion,
  mergeSidePeriodSubmission,
  evaluateParentCategorySubmitLock,
  computeTarbiyahHomePrioritySummary,
  resolveParentUnifiedUrgentCountdown,
  resolveParentCadenceNextOpening,
  partitionQuestionsByPendingPriority,
  buildParentProgramDayCalendar,
  computeQuestionBaseMaxPoints,
  computeQuestionBonusMaxPoints,
  resolveCycleTermDateBounds,
  ymdToMiddayIstMs,
  formatYmdWithWeekdayMl,
  evaluateDateLockStatus,
  isTarbiyahQuestionMultiDayFlexible,
  formatQuestionRemainingReminderMl,
  type PartitionedQuestionItem,
  type TarbiyahAvailabilityEvalOptions,
} from "../utils/tarbiyahCadence";
import {
  buildDemoParentDirectory,
  buildDemoParentStudentPayload,
  saveDemoParentTarbiyahSubmission,
} from "../utils/demoMadrasaSandbox";
import { sortClassNames } from "../utils/tarbiyahCelebration";
import LiveCountdownTimer from "./LiveCountdownTimer";
import { SavingButtonContent } from "./SavingProgressLabel";
import ConfirmModal, { ConfirmDialogOptions } from "./ConfirmModal";
import PortalLoadingSkeleton, { InlineLoginSpinner } from "./PortalLoadingSkeleton";
import { formatDeadlineDisplayMl } from "../utils/deadlineTime";
import {
  applySheetPatchesToWorkspace,
  loadSheetsConfig,
  pullFullWorkspaceFromSheet,
  upsertSingleTarbiyahRecordToSheet,
  appendPatchEntryToSheet,
  FullSheetWorkspaceSnapshot,
} from "../services/googleSheetsDb";

export type ParentPortalTab = "home" | "tarbiyah" | "profile";

interface DirectoryStudentItem {
  id: string;
  name: string;
  division: string;
  rollNo?: string | number;
  hasCustomPin?: boolean;
}

interface MadrasaHeaderMeta {
  madrasaName: string;
  madrasaPlace: string;
  madrasaRegNo: string;
  madrasaWhatsapp: string;
  academicYear: string;
}

interface TarbiyahCyclePayload extends Partial<TarbiyahCycle> {
  record: StudentTarbiyahRecord | null;
  isParentWindowOpen?: boolean;
  rawIsParentWindowOpen?: boolean;
  rawLockReason?: "manual_closed" | "deadline_expired" | null;
  isPostSubmitLocked?: boolean;
  hasPostSubmitUnlock?: boolean;
  isPublishedBySadar?: boolean;
  portalVisibilityStatus?: "hidden" | "upcoming" | "visible" | "archived";
  classStats?: {
    totalStudents: number;
    evaluatedCount: number;
    highestScore: number;
    averagePercentage: number;
    fairMaxScore?: number;
  };
}

interface ScopedStudentPayload {
  student: {
    id: string;
    name: string;
    classLevel: string;
    division: string;
    rollNo?: string | number;
    admissionNumber?: string;
    fatherName?: string;
    gender?: "Male" | "Female";
    hasCustomPin?: boolean;
    phoneMasked?: string;
    pinResetRequest?: {
      newPin: string;
      requestedAt: string;
      status: "pending" | "approved" | "rejected";
      reviewedAt?: string;
      reviewedBy?: string;
    };
  };
  tarbiyah: TarbiyahCyclePayload | null;
  tarbiyahCycles?: TarbiyahCyclePayload[];
  adminLinkedSiblings: Array<{
    id: string;
    name: string;
    classLevel: string;
    division: string;
    rollNo?: string | number;
  }>;
}

interface ParentTarbiyahOutboxItem {
  id: string;
  studentId: string;
  cycleId: string;
  cadence: TarbiyahCadenceBucketKey;
  targetPeriodKey?: string;
  classLevel: string;
  record: StudentTarbiyahRecord;
  createdAt: string;
}

interface SimpleCaptchaChallenge {
  num1: number;
  num2: number;
  operator: "+" | "-";
  answer: number;
}

function generateSimpleCaptcha(): SimpleCaptchaChallenge {
  const n1 = Math.floor(Math.random() * 8) + 2; // 2 to 9
  const n2 = Math.floor(Math.random() * 7) + 1; // 1 to 7
  if (Math.random() > 0.35) {
    return { num1: n1, num2: n2, operator: "+", answer: n1 + n2 };
  } else {
    const higher = Math.max(n1, n2);
    const lower = Math.min(n1, n2);
    return { num1: higher, num2: lower, operator: "-", answer: higher - lower };
  }
}

interface ParentPortalProps {
  instId?: string;
  defaultMadrasaId?: string;
  requireCaptcha?: boolean;
  onBackToLanding?: () => void;
}

function getParentTarbiyahOutboxKey(instKey: string, studentId: string): string {
  return `parent_tarbiyah_outbox_${instKey}_${studentId}`;
}

function readParentOutboxesForStudent(instKey: string, studentId: string): ParentTarbiyahOutboxItem[] {
  try {
    const raw = localStorage.getItem(getParentTarbiyahOutboxKey(instKey, studentId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveParentOutboxItem(instKey: string, item: ParentTarbiyahOutboxItem): void {
  try {
    const existing = readParentOutboxesForStudent(instKey, item.studentId).filter(
      (i) => !(i.cycleId === item.cycleId && i.cadence === item.cadence)
    );
    existing.push(item);
    localStorage.setItem(getParentTarbiyahOutboxKey(instKey, item.studentId), JSON.stringify(existing));
  } catch {}
}

function removeParentOutboxItem(
  instKey: string,
  studentId: string,
  cycleId: string,
  cadence: TarbiyahCadenceBucketKey
): void {
  try {
    const next = readParentOutboxesForStudent(instKey, studentId).filter(
      (i) => !(i.cycleId === cycleId && i.cadence === cadence)
    );
    if (next.length === 0) {
      localStorage.removeItem(getParentTarbiyahOutboxKey(instKey, studentId));
    } else {
      localStorage.setItem(getParentTarbiyahOutboxKey(instKey, studentId), JSON.stringify(next));
    }
  } catch {}
}

function formatReceiptDateTimeWithSeconds(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

function normalizePhone10(raw?: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

interface UnifiedParentTarbiyahItem extends PartitionedQuestionItem {
  isMultiDay: boolean;
  isEditable: boolean;
  isDateLocked: boolean;
  isSubmittedAndLocked: boolean;
  reminder: { textMl: string; isUrgentLastDay: boolean } | null;
}

function buildUnifiedParentTarbiyahView(params: {
  cycle: TarbiyahCyclePayload;
  studentClassLevel: string;
  studentId: string;
  targetPeriodOverride?: string;
  nowMs?: number;
}) {
  const { cycle, studentClassLevel, studentId } = params;
  const nowMs = params.nowMs ?? Date.now();
  const todayYmd = getLocalTodayYmd();
  const cleanOverride = (params.targetPeriodOverride || "").trim();
  const isBackdatedTarget = Boolean(
    cleanOverride && /^\d{4}-\d{2}-\d{2}$/.test(cleanOverride) && cleanOverride < todayYmd
  );
  const parentQuestions = (cycle.questions || []).filter(isTarbiyahParentQuestion);
  const lockEval = evaluateParentEntryLockStatus(
    cycle as Partial<TarbiyahCycle>,
    studentClassLevel,
    studentId
  );

  const targetDateForDaily = /^\d{4}-\d{2}-\d{2}$/.test(cleanOverride) ? cleanOverride : todayYmd;
  const dailyDateLock = evaluateDateLockStatus(
    cycle as Partial<TarbiyahCycle>,
    targetDateForDaily,
    "parent"
  );
  const todayDateLock = evaluateDateLockStatus(
    cycle as Partial<TarbiyahCycle>,
    todayYmd,
    "parent"
  );

  const bounds = resolveCycleTermDateBounds(cycle as Partial<TarbiyahCycle>, "parent");
  const skippedDates = cycle.cadenceSchedules?.daily?.skippedDates || [];
  const isInvalidBackdatedDailyDate = Boolean(
    isBackdatedTarget &&
      (cleanOverride < bounds.startYmd ||
        cleanOverride > bounds.maxEditableYmd ||
        skippedDates.includes(cleanOverride))
  );

  const dailyQs = parentQuestions.filter((q) => getQuestionCadenceBucket(q) === "daily");
  const nonDailyQs = parentQuestions.filter((q) => getQuestionCadenceBucket(q) !== "daily");

  const dailyEvalMs = isBackdatedTarget ? ymdToMiddayIstMs(cleanOverride) : nowMs;
  const dailyEvalOptions: TarbiyahAvailabilityEvalOptions | undefined = cleanOverride
    ? { backdatedBypassTimeWindow: isBackdatedTarget, targetPeriodKeyOverride: cleanOverride }
    : undefined;

  const dailyPart = partitionQuestionsByPendingPriority(
    dailyQs,
    cycle.record,
    "parent",
    cycle as Partial<TarbiyahCycle>,
    dailyEvalMs,
    dailyEvalOptions
  );
  const nonDailyPart = partitionQuestionsByPendingPriority(
    nonDailyQs,
    cycle.record,
    "parent",
    cycle as Partial<TarbiyahCycle>,
    nowMs,
    undefined
  );

  const rawEvaluated: PartitionedQuestionItem[] = [
    ...dailyPart.pendingPriority,
    ...nonDailyPart.pendingPriority,
    ...dailyPart.completedCurrent,
    ...nonDailyPart.completedCurrent,
    ...dailyPart.lockedOrClosed,
    ...nonDailyPart.lockedOrClosed,
  ];

  const bucketLockMap: Partial<
    Record<TarbiyahCadenceBucketKey, ReturnType<typeof evaluateParentCategorySubmitLock>>
  > = {};
  ALL_TARBIYAH_CADENCE_BUCKETS.forEach((b) => {
    if (!parentQuestions.some((q) => getQuestionCadenceBucket(q) === b)) return;
    bucketLockMap[b] = evaluateParentCategorySubmitLock(
      cycle as Partial<TarbiyahCycle>,
      parentQuestions,
      cycle.record,
      studentId,
      b,
      nowMs,
      lockEval.isLocked,
      b === "daily" ? cleanOverride || undefined : undefined
    );
  });

  const unifiedItems: UnifiedParentTarbiyahItem[] = rawEvaluated.map((item) => {
    const bEval = bucketLockMap[item.bucket];
    const isMultiDay = isTarbiyahQuestionMultiDayFlexible(item.bucket);
    const isDateLocked = item.bucket === "daily" ? dailyDateLock.isLocked : todayDateLock.isLocked;
    const hasUnlockForItem = Boolean(bEval?.hasPostSubmitUnlock);
    const isBackdatedInvalid = item.bucket === "daily" && isInvalidBackdatedDailyDate;

    const isSubmittedAndLocked = !isMultiDay
      ? isBackdatedTarget
        ? Boolean(item.submittedCurrent && !hasUnlockForItem)
        : Boolean(bEval?.isCategoryLocked && !cleanOverride)
      : Boolean(bEval?.isCategoryLocked);

    const isEditable = Boolean(
      item.avail.isOpen &&
        !lockEval.isLocked &&
        !isDateLocked &&
        !isBackdatedInvalid &&
        !isSubmittedAndLocked
    );

    const reminder =
      isEditable && isMultiDay
        ? formatQuestionRemainingReminderMl(
            cycle as Partial<TarbiyahCycle>,
            item.q,
            item.avail,
            "parent",
            item.submittedCurrent,
            nowMs
          )
        : null;

    return {
      ...item,
      isMultiDay,
      isEditable,
      isDateLocked,
      isSubmittedAndLocked,
      reminder,
    };
  });

  // Sort: 1) Editable & unsubmitted, 2) Editable & submitted (multi-day), 3) Open but locked, 4) Closed/not-open
  const orderedItems = [
    ...unifiedItems.filter((x) => x.isEditable && !x.submittedCurrent),
    ...unifiedItems.filter((x) => x.isEditable && x.submittedCurrent),
    ...unifiedItems.filter((x) => !x.isEditable && x.avail.isOpen),
    ...unifiedItems.filter((x) => !x.avail.isOpen),
  ];

  const editableItems = orderedItems.filter((x) => x.isEditable);
  const editableByQId: Record<string, boolean> = {};
  orderedItems.forEach((x) => {
    editableByQId[x.q.id] = x.isEditable;
  });

  return {
    parentQuestions,
    lockEval,
    cleanOverride,
    isBackdatedTarget,
    isInvalidBackdatedDailyDate,
    dailyDateLock,
    todayDateLock,
    bucketLockMap,
    dailyEval: bucketLockMap.daily,
    orderedItems,
    editableItems,
    editableByQId,
  };
}

function buildStudentPayloadFromRaw(
  studentObj: Student,
  allStudents: Student[],
  cyclesList: TarbiyahCycle[],
  siblingSecurityMode: SiblingSecurityMode
): ScopedStudentPayload {
  const cls = normalizeHubClass(studentObj.classLevel);
  const today = getLocalTodayYmd();

  const visibleCycles: TarbiyahCyclePayload[] = cyclesList
    .map((tc): TarbiyahCyclePayload | null => {
      if (!tc || tc.isArchived || tc.status === "draft") return null;
      if (!isClassApplicableToTarbiyahCycle(tc, cls)) return null;
      const visEval = evaluateTarbiyahPortalVisibility(tc);
      if (visEval.status === "hidden") return null;

      let rawRec: StudentTarbiyahRecord | null =
        tc.records?.[cls]?.[studentObj.id] || tc.records?.[studentObj.classLevel]?.[studentObj.id] || null;
      if (!rawRec && tc.records) {
        for (const [k, recMap] of Object.entries(tc.records)) {
          if (k !== cls && normalizeHubClass(k) === cls && recMap?.[studentObj.id]) {
            rawRec = recMap[studentObj.id];
            break;
          }
        }
      }
      const recalcOwnRec = rawRec
        ? recalculateStudentTarbiyahRecord(rawRec, tc.questions || [], tc)
        : null;
      const lockEval = evaluateParentEntryLockStatus(tc, cls, studentObj.id, today);
      const pubEval = evaluateTarbiyahResultPublished(tc);
      const isPublished = pubEval.isPublished;
      const hasSubmitted = Boolean(recalcOwnRec?.parentVerified);
      if (!isPublished && visEval.status !== "visible" && visEval.status !== "upcoming" && !hasSubmitted) return null;

      const scrubbedRec = recalcOwnRec
        ? scrubRecordForParentView(tc, recalcOwnRec)
        : null;

      // Compute classStats strictly from recalculated & scrubbed peer records
      // so unpublished teacher marks NEVER leak and comparisons are apples-to-apples.
      const rawClsRecs: StudentTarbiyahRecord[] = [];
      const seenPeerIds = new Set<string>();
      const pushPeerMap = (recMap?: Record<string, StudentTarbiyahRecord>) => {
        Object.entries(recMap || {}).forEach(([sid, rec]) => {
          if (!rec || seenPeerIds.has(sid)) return;
          seenPeerIds.add(sid);
          rawClsRecs.push(rec);
        });
      };
      pushPeerMap(tc.records?.[cls]);
      Object.entries(tc.records || {}).forEach(([k, recMap]) => {
        if (k !== cls && normalizeHubClass(k) === cls) {
          pushPeerMap(recMap);
        }
      });
      const allClsRecs = rawClsRecs;
      const scrubbedPeers = allClsRecs
        .map((r) => scrubRecordForParentView(tc, recalculateStudentTarbiyahRecord(r, tc.questions || [], tc)))
        .filter((r): r is StudentTarbiyahRecord => Boolean(r));
      const evaluatedPeers = scrubbedPeers.filter(
        (r) => r.parentVerified || r.totalScore > 0 || (isPublished && pubEval.showTeacherMarks && Boolean(r.teacherEvaluatedAt))
      );
      const fairClsMax = evaluatedPeers.reduce(
        (max, r) => Math.max(max, Number(r.maxTotalScore || 0)),
        0
      );
      const highestScore = evaluatedPeers.reduce(
        (max, r) => Math.max(max, Number(r.totalScore || 0)),
        0
      );
      const averagePercentage =
        evaluatedPeers.length > 0 && fairClsMax > 0
          ? Math.min(
              100,
              Math.max(
                0,
                Math.round(
                  evaluatedPeers.reduce(
                    (sum, r) => sum + Math.min(100, Math.round((Number(r.totalScore || 0) / fairClsMax) * 100)),
                    0
                  ) / evaluatedPeers.length
                )
              )
            )
          : 0;

      return {
        ...tc,
        records: undefined,
        record: scrubbedRec,
        isParentWindowOpen: !lockEval.isLocked,
        rawIsParentWindowOpen: tc.isParentWindowOpen,
        rawLockReason: lockEval.lockReason,
        hasPostSubmitUnlock: lockEval.unlockSource === "student_override",
        isPublishedBySadar: isPublished,
        portalVisibilityStatus:
          visEval.status === "ended" ? "archived" : visEval.status,
        classStats: {
          totalStudents: allStudents.filter(
            (s) => s && s.isActive !== false && normalizeHubClass(s.classLevel) === cls
          ).length || allClsRecs.length,
          evaluatedCount: evaluatedPeers.length,
          highestScore: Number(highestScore.toFixed(2)),
          averagePercentage,
          fairMaxScore: Number(fairClsMax.toFixed(2)),
        },
      };
    })
    .filter((c): c is TarbiyahCyclePayload => Boolean(c));

  const myPhone10 = normalizePhone10(studentObj.phone);
  const adminLinkedSiblings = allStudents
    .filter((other) => {
      if (!other || other.id === studentObj.id || other.isActive === false) return false;
      if (studentObj.familyId && other.familyId && other.familyId === studentObj.familyId) {
        return true;
      }
      if (siblingSecurityMode === "admin_linked_only") {
        return false;
      }
      return Boolean(myPhone10 && normalizePhone10(other.phone) === myPhone10);
    })
          .map((s) => ({
            id: s.id,
            name: s.name,
            classLevel: normalizeHubClass(s.classLevel),
            division: normalizeHubDivision(s.division),
            rollNo: s.rollNo ?? s.rollNumber ?? "",
          }));

  const phoneDigits = String(studentObj.phone || "").replace(/\D/g, "");
  return {
    student: {
      id: studentObj.id,
      name: studentObj.name,
      classLevel: cls,
      division: normalizeHubDivision(studentObj.division),
      rollNo: studentObj.rollNo ?? studentObj.rollNumber ?? "",
      admissionNumber: studentObj.admissionNumber || "",
      fatherName: studentObj.fatherName || "",
      gender: studentObj.gender === "Female" ? "Female" : "Male",
      hasCustomPin: Boolean(studentObj.customPin),
      phoneMasked: phoneDigits.length >= 4 ? `******${phoneDigits.slice(-4)}` : "",
      pinResetRequest: studentObj.pinResetRequest,
    },
    tarbiyah: visibleCycles[0] || null,
    tarbiyahCycles: visibleCycles,
    adminLinkedSiblings,
  };
}

export default function ParentPortal({
  instId = "default",
  defaultMadrasaId = "default",
  requireCaptcha: propRequireCaptcha,
  onBackToLanding,
}: ParentPortalProps) {
  const urlParams = useMemo(() => {
    if (typeof window === "undefined") {
      return {
        inst: instId || defaultMadrasaId,
        classLevel: "",
        division: "",
        studentId: "",
        cycle: "",
        tab: "home" as ParentPortalTab,
        isDemo: false,
      };
    }
    const sp = new URLSearchParams(window.location.search);
    const rawTab = (sp.get("tab") || "").trim();
    const mappedTab: ParentPortalTab =
      rawTab === "tarbiyah" ? "tarbiyah" : rawTab === "profile" ? "profile" : "home";
    return {
      inst: (sp.get("inst") || instId || defaultMadrasaId || "default").trim(),
      classLevel: (sp.get("class") || "").trim(),
      division: (sp.get("division") || "").trim(),
      studentId: (sp.get("student") || "").trim(),
      cycle: (sp.get("cycle") || "").trim(),
      tab: mappedTab,
      isDemo: sp.get("demo") === "true" || window.location.hash.includes("demo"),
    };
  }, [instId, defaultMadrasaId]);

  const effectiveInstKey = urlParams.inst || "default";

  const [loadingDirectory, setLoadingDirectory] = useState<boolean>(true);
  const [directoryError, setDirectoryError] = useState<string>("");
  const [dataSourceMode, setDataSourceMode] = useState<"sheets" | "local" | "demo">("local");
  const [sheetsSnapshot, setSheetsSnapshot] = useState<FullSheetWorkspaceSnapshot | null>(null);

  const [madrasaMeta, setMadrasaMeta] = useState<MadrasaHeaderMeta>({
    madrasaName: "മദ്റസ പാരന്റ് പോർട്ടൽ",
    madrasaPlace: "",
    madrasaRegNo: "",
    madrasaWhatsapp: "",
    academicYear: "2025-2026",
  });
  const [allRawStudents, setAllRawStudents] = useState<Student[]>([]);
  const [allRawCycles, setAllRawCycles] = useState<TarbiyahCycle[]>([]);
  const [madrasaUsthads, setMadrasaUsthads] = useState<CentralUsthad[]>([]);
  const [directoryClasses, setDirectoryClasses] = useState<Record<string, DirectoryStudentItem[]>>(
    {}
  );
  const [studentPinSource, setStudentPinSource] = useState<StudentPinSourceType>("dob");
  const [siblingSecurityMode, setSiblingSecurityMode] = useState<SiblingSecurityMode>("strict_family_phone");
  const [requireCaptcha, setRequireCaptcha] = useState<boolean>(() => {
    if (typeof propRequireCaptcha === "boolean") return propRequireCaptcha;
    return localStorage.getItem("madrasa_require_parent_captcha") === "true";
  });
  const [captchaChallenge, setCaptchaChallenge] = useState<SimpleCaptchaChallenge>(() => generateSimpleCaptcha());
  const [captchaAnswerInput, setCaptchaAnswerInput] = useState<string>("");

  useEffect(() => {
    if (typeof propRequireCaptcha === "boolean") {
      setRequireCaptcha(propRequireCaptcha);
    }
  }, [propRequireCaptcha]);

  // Selection & Login State
  const [selectedClass, setSelectedClass] = useState<string>(
    urlParams.classLevel ? normalizeHubClass(urlParams.classLevel) : ""
  );
  const [selectedDivision, setSelectedDivision] = useState<string>(urlParams.division || "All");

  const availableDivisionsForSelectedClass = useMemo(() => {
    if (!selectedClass || !directoryClasses[selectedClass]) return [];
    const set = new Set<string>();
    directoryClasses[selectedClass].forEach((s) => {
      const d = (s.division || "").trim().toUpperCase();
      if (d && d !== "ALL" && d !== "-" && d !== "GENERAL") {
        set.add(d);
      }
    });
    return Array.from(set).sort();
  }, [directoryClasses, selectedClass]);

  const hasMultipleDivisions = availableDivisionsForSelectedClass.length > 1;

  const [selectedStudentId, setSelectedStudentId] = useState<string>(urlParams.studentId || "");
  const [enteredPin, setEnteredPin] = useState<string>("");
  const [showPinText, setShowPinText] = useState<boolean>(false);
  const [loginLoading, setLoginLoading] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Authenticated Parent State
  const [linkedChildren, setLinkedChildren] = useState<Record<string, ScopedStudentPayload>>({});
  const [activeChildId, setActiveChildId] = useState<string>("");
  const [activeTab, setActiveTab] = useState<ParentPortalTab>(urlParams.tab || "home");

  // Tarbiyah Interactive State
  const [selectedTarbiyahCycleId, setSelectedTarbiyahCycleId] = useState<string>(
    urlParams.cycle || ""
  );
  const [activeTargetPeriodKeyOverride, setActiveTargetPeriodKeyOverride] = useState<string>("");
  const [tarScores, setTarScores] = useState<Record<string, number>>({});
  const [tarBonusChecked, setTarBonusChecked] = useState<Record<string, boolean>>({});
  const [tarChecklistSelections, setTarChecklistSelections] = useState<Record<string, string[]>>({});
  const [tarNamazDetails, setTarNamazDetails] = useState<Record<string, TarbiyahNamazDetailRecord>>({});
  const [tarQuestionCompletion, setTarQuestionCompletion] = useState<Record<string, boolean>>({});
  const [directSubmitValidation, setDirectSubmitValidation] = useState<{
    missingItems: Array<{ qId: string; idx: number; titleMl: string; hasAnyScore: boolean }>;
    missingDeclaration: boolean;
  } | null>(null);
  const [tarParentName, setTarParentName] = useState<string>("");
  const [tarDeclaration, setTarDeclaration] = useState<boolean>(false);
  const [tarSubmitting, setTarSubmitting] = useState<boolean>(false);
  const [isTarbiyahFocusMode, setIsTarbiyahFocusMode] = useState<boolean>(false);
  const [gamifiedSfxMuted, setGamifiedSfxMuted] = useState<boolean>(() => isTarbiyahSfxMuted());
  const [gamifiedHudBumpKey, setGamifiedHudBumpKey] = useState<number>(0);
  const [tarbiyahParticles, setTarbiyahParticles] = useState<TarbiyahFloatingParticle[]>([]);
  const particleIdRef = useRef<number>(1);
  const [timerRefreshTick, setTimerRefreshTick] = useState<number>(0);
  const [tarbiyahViewMode, setTarbiyahViewMode] = useState<"auto" | "dashboard" | "edit">("auto");
  const [victoryCelebrateNonce, setVictoryCelebrateNonce] = useState<number>(0);
  const [lastVictorySnapshot, setLastVictorySnapshot] = useState<{
    studentId: string;
    cycleId: string;
    snapshot: VictoryReceiptSnapshot;
  } | null>(null);
  const [submissionReceipt, setSubmissionReceipt] = useState<{
    status: "submitting" | "success" | "offline_queued";
    studentId?: string;
    cycleId?: string;
    periodKey?: string;
    hidePoints: boolean;
    studentName: string;
    classLevel: string;
    cycleTitle: string;
    cadenceLabelMl: string;
    periodLabelMl: string;
    evaluatorName: string;
    submittedAtIso: string;
    earnedPoints: number;
    maxPoints: number;
    syncStatus: "synced" | "offline_queued";
    nextOpeningTargetIso?: string | null;
    nextOpeningLabelMl?: string;
    items: {
      questionId?: string;
      titleMl: string;
      score: number;
      max: number;
      bonusMax?: number;
      bonusEarned: number;
    }[];
  } | null>(null);

  // Modals & Confirm
  const [confirmOptions, setConfirmOptions] = useState<ConfirmDialogOptions | null>(null);
  const [isResetPinOpen, setIsResetPinOpen] = useState<boolean>(false);
  const [resetStudentId, setResetStudentId] = useState<string>("");
  const [resetNewPin, setResetNewPin] = useState<string>("");
  const [resetConfirmPin, setResetConfirmPin] = useState<string>("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetConfirmStep, setResetConfirmStep] = useState<boolean>(false);
  const [isResettingPin, setIsResettingPin] = useState<boolean>(false);

  const [isTarbiyahHistoryOpen, setIsTarbiyahHistoryOpen] = useState<boolean>(false);
  const [isTarbiyahCompareOpen, setIsTarbiyahCompareOpen] = useState<boolean>(false);
  const [compareBaseCycleId, setCompareBaseCycleId] = useState<string>("");
  const [toastMsg, setToastMsg] = useState<{
    text: string;
    type: "success" | "error" | "info";
  } | null>(null);
  const [pendingOutboxList, setPendingOutboxList] = useState<ParentTarbiyahOutboxItem[]>([]);
  const [manualSyncBusy, setManualSyncBusy] = useState<boolean>(false);

  const showToast = useCallback(
    (text: string, type: "success" | "error" | "info" = "success") => {
      setToastMsg({ text, type });
      setTimeout(() => {
        setToastMsg((cur) => (cur?.text === text ? null : cur));
      }, 4000);
    },
    []
  );

  const toggleGamifiedMute = () => {
    const next = !gamifiedSfxMuted;
    setGamifiedSfxMuted(next);
    setTarbiyahSfxMuted(next);
  };

  const fireGamifiedWidgetFeedback = useCallback((meta: TarbiyahWidgetFeedbackMeta, suppressPoints?: boolean) => {
    const delta = Number(meta.delta ?? 0);
    if (delta !== 0) {
      playTarbiyahPointSound(delta, { isMilestone: meta.isMilestone });
    }
    if (delta > 0 && !suppressPoints) {
      setGamifiedHudBumpKey((k) => k + 1);
    }
    triggerTarbiyahHaptic(meta.isMilestone ? "milestone" : "tap");

    if (delta > 0 && !suppressPoints && !prefersReducedMotion()) {
      const pid = particleIdRef.current++;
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
  }, []);

  const hydrateDirectoryClasses = useCallback((students: Student[]) => {
    const clsMap: Record<string, DirectoryStudentItem[]> = {};
    students
      .filter((s) => s && s.isActive !== false)
      .forEach((s) => {
        const cls = normalizeHubClass(s.classLevel);
        if (!clsMap[cls]) clsMap[cls] = [];
        clsMap[cls].push({
          id: s.id,
          name: s.name,
          division: normalizeHubDivision(s.division),
          rollNo: s.rollNo ?? s.rollNumber ?? "",
          hasCustomPin: Boolean(s.customPin),
        });
      });
    setDirectoryClasses(clsMap);
    const classesSorted = sortClassNames(Object.keys(clsMap));
    if (urlParams.classLevel) {
      const norm = normalizeHubClass(urlParams.classLevel);
      if (clsMap[norm]) setSelectedClass(norm);
    } else if (classesSorted.length > 0) {
      setSelectedClass((prev) => (prev && clsMap[prev] ? prev : classesSorted[0]));
    }
    if (urlParams.studentId) {
      for (const [cName, arr] of Object.entries(clsMap)) {
        const match = arr.find((x) => x.id === urlParams.studentId);
        if (match) {
          setSelectedClass(cName);
          setSelectedStudentId(match.id);
          break;
        }
      }
    }
  }, [urlParams.classLevel, urlParams.studentId]);

  // --- LOAD DIRECTORY FROM GOOGLE SHEETS, LOCAL HUB, OR DEMO ---
  const loadPortalDirectory = useCallback(async () => {
    setLoadingDirectory(true);
    setDirectoryError("");

    if (urlParams.isDemo || effectiveInstKey === "demo_madrasa") {
      const demo = buildDemoParentDirectory();
      setDataSourceMode("demo");
      setMadrasaMeta({
        madrasaName: demo.madrasaMeta.madrasaName,
        madrasaPlace: demo.madrasaMeta.madrasaPlace,
        madrasaRegNo: demo.madrasaMeta.madrasaRegNo,
        madrasaWhatsapp: demo.madrasaMeta.madrasaWhatsapp,
        academicYear: demo.madrasaMeta.academicYear,
      });
      setAllRawStudents(demo.students);
      setStudentPinSource("dob");
      hydrateDirectoryClasses(demo.students);
      setLoadingDirectory(false);
      return {
        students: demo.students,
        cycles: [] as TarbiyahCycle[],
        siblingSecurityMode: "strict_family_phone" as SiblingSecurityMode,
        mode: "demo" as const,
      };
    }

    const cfg = loadSheetsConfig();
    if (cfg?.spreadsheetId && cfg?.bridgeUrl) {
      try {
        const snap = await pullFullWorkspaceFromSheet(cfg.spreadsheetId, {
          bridgeUrl: cfg.bridgeUrl,
          madrasaId: effectiveInstKey,
        });
        const patched = applySheetPatchesToWorkspace({
          students: snap.students || [],
          usthads: snap.usthads || [],
          cycles: snap.cycles || [],
          patches: snap.patches || [],
          deletedStudentIds: snap.meta.deletedStudentIds || [],
        });
        const secMode = snap.meta.siblingSecurityMode || "strict_family_phone";
        setDataSourceMode("sheets");
        setSheetsSnapshot(snap);
        setMadrasaMeta({
          madrasaName: snap.meta.madrasaName || snap.spreadsheetTitle || "മദ്റസ",
          madrasaPlace: snap.meta.madrasaPlace || "",
          madrasaRegNo: snap.meta.madrasaRegNo || "",
          madrasaWhatsapp: snap.meta.madrasaWhatsapp || "",
          academicYear: snap.meta.academicYear || "2025-2026",
        });
        setStudentPinSource(snap.meta.studentPinSource || "dob");
        setSiblingSecurityMode(secMode);
        if (typeof (snap.meta as any)?.requireParentCaptcha === "boolean") {
          setRequireCaptcha((snap.meta as any).requireParentCaptcha);
        }
        setAllRawStudents(patched.students);
        setAllRawCycles(patched.cycles);
        setMadrasaUsthads(patched.usthads);
        hydrateDirectoryClasses(patched.students);
        setLoadingDirectory(false);
        return {
          students: patched.students,
          cycles: patched.cycles,
          siblingSecurityMode: secMode,
          mode: "sheets" as const,
        };
      } catch (err: any) {
        setDirectoryError(
          err?.message ||
            "വിവരങ്ങൾ ലോഡ് ചെയ്യാൻ സാധിച്ചില്ല. സദർ ഉസ്താദിൽ നിന്ന് ശരിയായ ലിങ്ക് വാങ്ങുകയോ ഇന്റർനെറ്റ് പരിശോധിക്കുകയോ ചെയ്യുക."
        );
        setLoadingDirectory(false);
        return null;
      }
    }

    // Same-browser local fallback
    try {
      const rawSt = localStorage.getItem(HUB_KEYS.STUDENTS);
      const localStudents: Student[] = rawSt ? JSON.parse(rawSt) : [];
      const store = loadTarbiyahV2Store(effectiveInstKey);
      const localUsthads = loadCentralUsthads(effectiveInstKey);

      setDataSourceMode("local");
      setMadrasaMeta({
        madrasaName: localStorage.getItem(HUB_KEYS.MADRASA_NAME) || "മദ്റസ",
        madrasaPlace: localStorage.getItem(HUB_KEYS.MADRASA_PLACE) || "",
        madrasaRegNo: localStorage.getItem(HUB_KEYS.MADRASA_REG_NO) || "",
        madrasaWhatsapp: localStorage.getItem(HUB_KEYS.MADRASA_PHONE) || "",
        academicYear: localStorage.getItem(HUB_KEYS.ACADEMIC_YEAR) || "2025-2026",
      });
      setStudentPinSource(
        (localStorage.getItem("madrasa_student_pin_source") as StudentPinSourceType) || "dob"
      );
      setAllRawStudents(localStudents);
      setAllRawCycles(store.cycles || []);
      setMadrasaUsthads(localUsthads);
      hydrateDirectoryClasses(localStudents);

      if (localStudents.length === 0) {
        setDirectoryError(
          "മദ്റസ ഡാറ്റ ഇതുവരെ ലഭ്യമല്ല. സദർ ഉസ്താദിൽ നിന്ന് ശരിയായ പോർട്ടൽ ലിങ്ക് വാങ്ങുക."
        );
      }
      return {
        students: localStudents,
        cycles: store.cycles || [],
        siblingSecurityMode,
        mode: "local" as const,
      };
    } catch {
      setDirectoryError("ഡാറ്റ ലോഡ് ചെയ്യുന്നതിൽ തടസ്സമുണ്ടായി.");
      return null;
    } finally {
      setLoadingDirectory(false);
    }
  }, [urlParams.isDemo, effectiveInstKey, hydrateDirectoryClasses, siblingSecurityMode]);

  useEffect(() => {
    void loadPortalDirectory();
  }, [loadPortalDirectory]);

  // Auto-restore sticky parent login if present
  useEffect(() => {
    if (loadingDirectory || activeChildId || allRawStudents.length === 0) return;
    try {
      const saved = localStorage.getItem(`parent_portal_session_${effectiveInstKey}`);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      const stu = allRawStudents.find((s) => s.id === parsed?.activeChildId && s.isActive !== false);
      if (!stu) return;
      const payload =
        dataSourceMode === "demo"
          ? (buildDemoParentStudentPayload(stu) as unknown as ScopedStudentPayload)
          : buildStudentPayloadFromRaw(stu, allRawStudents, allRawCycles, siblingSecurityMode);
      setLinkedChildren({ [stu.id]: payload });
      setActiveChildId(stu.id);
    } catch {}
  }, [loadingDirectory, activeChildId, allRawStudents, allRawCycles, siblingSecurityMode, dataSourceMode, effectiveInstKey]);

  const activeChild = useMemo(
    () => (activeChildId ? linkedChildren[activeChildId] || null : null),
    [linkedChildren, activeChildId]
  );

  useEffect(() => {
    if (!activeChild) {
      setPendingOutboxList([]);
      return;
    }
    setPendingOutboxList(readParentOutboxesForStudent(effectiveInstKey, activeChild.student.id));
  }, [activeChild, effectiveInstKey]);

  const visibleTarbiyahCyclesList = useMemo(() => {
    if (!activeChild) return [];
    if (Array.isArray(activeChild.tarbiyahCycles) && activeChild.tarbiyahCycles.length > 0) {
      return activeChild.tarbiyahCycles;
    }
    return activeChild.tarbiyah ? [activeChild.tarbiyah] : [];
  }, [activeChild]);

  const activeTarbiyahCycle = useMemo(() => {
    if (!activeChild || visibleTarbiyahCyclesList.length === 0) return null;
    if (selectedTarbiyahCycleId) {
      const found = visibleTarbiyahCyclesList.find((c) => c.id === selectedTarbiyahCycleId);
      if (found) return found;
    }
    return visibleTarbiyahCyclesList[0] || null;
  }, [activeChild, visibleTarbiyahCyclesList, selectedTarbiyahCycleId]);

  const publishedRecurringCycles = useMemo(
    () => visibleTarbiyahCyclesList.filter((c) => c.isPublishedBySadar),
    [visibleTarbiyahCyclesList]
  );

  const hydrateTarbiyahDraftForPeriod = useCallback(
    (
      cycle: TarbiyahCyclePayload,
      studentId: string,
      fatherName?: string,
      overridePk?: string
    ) => {
      const qs = (cycle.questions || []).filter(isTarbiyahParentQuestion);
      const rec = cycle.record;
      const nextScores: Record<string, number> = {};
      const nextBonus: Record<string, boolean> = {};
      const nextChecklist: Record<string, string[]> = {};
      const nextNamaz: Record<string, TarbiyahNamazDetailRecord> = {};

      const evalMs =
        overridePk && /^\d{4}-\d{2}-\d{2}$/.test(overridePk)
          ? ymdToMiddayIstMs(overridePk)
          : Date.now();
      qs.forEach((q) => {
        const bucket = getQuestionCadenceBucket(q);
        if (isPeriodicBucket(bucket)) {
          const pk =
            overridePk && bucket === "daily"
              ? overridePk
              : resolveActivePeriodKeyForQuestion(
                  cycle as Partial<TarbiyahCycle>,
                  q,
                  "parent",
                  bucket === "daily" ? evalMs : Date.now()
                );
          const entry = rec?.periodLogs?.parent?.[pk]?.[q.id];
          if (entry && typeof entry.score === "number") {
            nextScores[q.id] = entry.score;
            if (typeof entry.bonusScore === "number" && entry.bonusScore > 0) nextBonus[q.id] = true;
            if (Array.isArray(entry.selectedChecklist)) {
              nextChecklist[q.id] = entry.selectedChecklist;
            }
            if (entry.namazDetail) {
              nextNamaz[q.id] = entry.namazDetail;
            }
          }
        } else {
          if (typeof rec?.parentScores?.[q.id] === "number") {
            nextScores[q.id] = rec.parentScores[q.id];
          }
          if (typeof rec?.parentBonusScores?.[q.id] === "number" && rec.parentBonusScores[q.id] > 0) {
            nextBonus[q.id] = true;
          }
          if (Array.isArray(rec?.parentChecklistSelections?.[q.id])) {
            nextChecklist[q.id] = rec.parentChecklistSelections[q.id];
          }
          if (rec?.parentNamazDetails?.[q.id]) {
            nextNamaz[q.id] = rec.parentNamazDetails[q.id];
          }
        }
      });

      setTarScores(nextScores);
      setTarBonusChecked(nextBonus);
      setTarChecklistSelections(nextChecklist);
      setTarNamazDetails(nextNamaz);
      setTarQuestionCompletion({});
      setDirectSubmitValidation(null);
      setTarParentName(rec?.parentEvaluatorName || fatherName || "രക്ഷിതാവ്");
      setTarDeclaration(Boolean(rec?.parentVerified));
    },
    []
  );

  useEffect(() => {
    setTarbiyahViewMode("auto");
    setLastVictorySnapshot(null);
  }, [activeChild?.student.id, activeTarbiyahCycle?.id]);

  useEffect(() => {
    if (!activeChild || !activeTarbiyahCycle?.id) return;
    hydrateTarbiyahDraftForPeriod(
      activeTarbiyahCycle,
      activeChild.student.id,
      activeChild.student.fatherName,
      activeTargetPeriodKeyOverride || undefined
    );
  }, [
    activeChild?.student.id,
    activeTarbiyahCycle?.id,
    activeTargetPeriodKeyOverride,
    hydrateTarbiyahDraftForPeriod,
    activeChild,
    activeTarbiyahCycle,
  ]);

  // --- LOGIN & SIBLING LINKING ---
  const handleParentLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoginError(null);

    if (!selectedClass) {
      setLoginError("ദയവായി ക്ലാസ്സ് തിരഞ്ഞെടുക്കുക.");
      return;
    }

    if (hasMultipleDivisions && (!selectedDivision || selectedDivision === "All")) {
      setLoginError("ദയവായി ഡിവിഷൻ തിരഞ്ഞെടുക്കുക.");
      return;
    }

    if (!selectedStudentId) {
      setLoginError("ദയവായി വിദ്യാർത്ഥിയുടെ പേര് തിരഞ്ഞെടുക്കുക.");
      return;
    }

    if (requireCaptcha) {
      const enteredNum = parseInt(captchaAnswerInput.trim(), 10);
      if (isNaN(enteredNum) || enteredNum !== captchaChallenge.answer) {
        setLoginError("ക്യാപ്ച ഉത്തരം തെറ്റാണ്. പുതിയ ചോദ്യത്തിന് ശരിയായ ഉത്തരം നൽകുക.");
        setCaptchaChallenge(generateSimpleCaptcha());
        setCaptchaAnswerInput("");
        return;
      }
    }

    const stu = allRawStudents.find((s) => s.id === selectedStudentId && s.isActive !== false);
    if (!stu) {
      setLoginError("വിദ്യാർത്ഥി വിവരം കണ്ടെത്താനായില്ല.");
      return;
    }

    const effectiveStuDob =
      stu.dob ||
      (stu as any).DOB ||
      (stu as any).dateOfBirth ||
      (stu as any).birthDate ||
      (stu as any)["Date of Birth"] ||
      "";
    const hydratedStu: Student = {
      ...stu,
      dob: effectiveStuDob || stu.dob,
    };

    setLoginLoading(true);
    await new Promise((r) => setTimeout(r, 150));

    const cleanPin = enteredPin.trim();
    if (studentPinSource !== "open_access") {
      const pinInfo = getEffectiveStudentPinInfo(hydratedStu, studentPinSource);
      if (pinInfo.missingPrimaryField) {
        setLoginError(
          pinInfo.fallbackReasonMalayalam ||
            "ഈ വിദ്യാർത്ഥിയുടെ സുരക്ഷാ വിവരം മദ്റസ രേഖയിൽ നൽകിയിട്ടില്ല."
        );
        setLoginLoading(false);
        return;
      }
      if (!cleanPin) {
        setLoginError("ദയവായി വിദ്യാർത്ഥിയുടെ PIN / ജനനത്തീയതി നൽകുക.");
        setLoginLoading(false);
        return;
      }
      const isValid = verifyStrictStudentPin(hydratedStu, cleanPin, studentPinSource);
      if (!isValid) {
        setLoginError("നൽകിയ PIN / വിവരം ശരിയല്ല. ദയവായി വീണ്ടും പരിശോധിക്കുക.");
        setLoginLoading(false);
        return;
      }
    }

    const primaryPayload =
      dataSourceMode === "demo"
        ? (buildDemoParentStudentPayload(stu) as unknown as ScopedStudentPayload)
        : buildStudentPayloadFromRaw(stu, allRawStudents, allRawCycles, siblingSecurityMode);

    const childrenMap: Record<string, ScopedStudentPayload> = {
      [stu.id]: primaryPayload,
    };

    // Hydrate eligible siblings so parent can switch children without logging out
    primaryPayload.adminLinkedSiblings.forEach((sib) => {
      const sibRaw = allRawStudents.find((x) => x.id === sib.id);
      if (sibRaw) {
        childrenMap[sib.id] =
          dataSourceMode === "demo"
            ? (buildDemoParentStudentPayload(sibRaw) as unknown as ScopedStudentPayload)
            : buildStudentPayloadFromRaw(sibRaw, allRawStudents, allRawCycles, siblingSecurityMode);
      }
    });

    setLinkedChildren(childrenMap);
    setActiveChildId(stu.id);
    setEnteredPin("");
    setLoginLoading(false);

    try {
      localStorage.setItem(
        `parent_portal_session_${effectiveInstKey}`,
        JSON.stringify({ activeChildId: stu.id })
      );
    } catch {}
  };

  const handleParentLogout = () => {
    setIsTarbiyahFocusMode(false);
    try {
      localStorage.removeItem(`parent_portal_session_${effectiveInstKey}`);
    } catch {}
    setLinkedChildren({});
    setActiveChildId("");
    setEnteredPin("");
    setSelectedTarbiyahCycleId("");
    setActiveTargetPeriodKeyOverride("");
    setTarScores({});
    setTarBonusChecked({});
    setTarChecklistSelections({});
    setTarNamazDetails({});
    setTarQuestionCompletion({});
    setTarDeclaration(false);
    setActiveTab("home");
    setLoginError(null);
    showToast("പോർട്ടലിൽ നിന്ന് വിജയകരമായി പുറത്തിറങ്ങി.", "info");
  };

  const refreshParentPortalData = useCallback(async () => {
    setTimerRefreshTick((t) => t + 1);
    const loaded = await loadPortalDirectory();
    if (activeChildId) {
      const freshStudents = loaded?.students || allRawStudents;
      const freshCycles = loaded?.cycles || allRawCycles;
      const freshSec = loaded?.siblingSecurityMode || siblingSecurityMode;
      const stu = freshStudents.find((s) => s.id === activeChildId);
      if (stu) {
        const nextPayload =
          dataSourceMode === "demo"
            ? (buildDemoParentStudentPayload(stu) as unknown as ScopedStudentPayload)
            : buildStudentPayloadFromRaw(stu, freshStudents, freshCycles, freshSec);
        setLinkedChildren((prev) => ({ ...prev, [stu.id]: nextPayload }));
      }
    }
    showToast("വിവരങ്ങൾ പുതുക്കി!", "info");
  }, [loadPortalDirectory, activeChildId, allRawStudents, allRawCycles, siblingSecurityMode, dataSourceMode, showToast]);

  // --- SUBMIT TARBIYAH SCORES ---
  const executeParentTarbiyahWrite = async (
    targetCycle: TarbiyahCyclePayload,
    submittedQuestions: TarbiyahQuestion[],
    mergedRecord: StudentTarbiyahRecord,
    demoScores?: Record<string, number>,
    demoBonus?: Record<string, boolean>,
    demoChecklist?: Record<string, string[]>,
    demoNamazDetails?: Record<string, TarbiyahNamazDetailRecord>
  ) => {
    if (!activeChild || !targetCycle.id) return;
    setTarSubmitting(true);
    const submitStartMs = Date.now();
    const cls = normalizeHubClass(activeChild.student.classLevel);
    const stuId = activeChild.student.id;
    const hidePoints =
      evaluateTarbiyahResultPublished(targetCycle as Partial<TarbiyahCycle>).showParentPoints === false;

    const parentQs = (targetCycle.questions || []).filter(isTarbiyahParentQuestion);
    const activeScoreMap = demoScores || tarScores;
    const activeBonusMap = demoBonus || tarBonusChecked;
    const receiptQs = submittedQuestions.filter((q) => {
      const bMax = computeQuestionBonusMaxPoints(q);
      return (
        typeof activeScoreMap[q.id] === "number" ||
        (bMax > 0 && Boolean(activeBonusMap[q.id]))
      );
    });
    let catEarned = 0;
    let catMax = 0;
    const itemLines = receiptQs.map((q) => {
      const baseMax = computeQuestionBaseMaxPoints(q);
      const bonusMax = computeQuestionBonusMaxPoints(q);
      const bEarned = bonusMax > 0 && activeBonusMap[q.id] ? bonusMax : 0;
      const sEarned = Math.max(0, Number(activeScoreMap[q.id] ?? 0));
      catMax += baseMax + bonusMax;
      catEarned += sEarned + bEarned;
      return {
        questionId: q.id,
        titleMl: q.titleMl || q.title,
        score: Number(sEarned.toFixed(2)),
        max: Number(baseMax.toFixed(2)),
        bonusMax: Number(bonusMax.toFixed(2)),
        bonusEarned: Number(bEarned.toFixed(2)),
      };
    });

    const submittedPeriodKey = activeTargetPeriodKeyOverride || getLocalTodayYmd();
    const periodLabelMl = activeTargetPeriodKeyOverride
      ? formatYmdWithWeekdayMl(activeTargetPeriodKeyOverride)
      : "ഇന്നത്തെ ദിനം";

    const outboxCadenceKey: TarbiyahCadenceBucketKey = "daily";

    // Open Receipt window immediately with submitting animation
    setIsTarbiyahFocusMode(false);
    setSubmissionReceipt({
      status: "submitting",
      studentId: stuId,
      cycleId: targetCycle.id,
      periodKey: submittedPeriodKey,
      hidePoints,
      studentName: activeChild.student.name,
      classLevel: cls,
      cycleTitle: targetCycle.title || "തർബിയ്യത്ത്",
      cadenceLabelMl: "തർബിയ്യത്ത് വിലയിരുത്തൽ",
      periodLabelMl,
      evaluatorName: mergedRecord.parentEvaluatorName || "രക്ഷിതാവ്",
      submittedAtIso: new Date().toISOString(),
      earnedPoints: Number(catEarned.toFixed(2)),
      maxPoints: Number(catMax.toFixed(2)),
      syncStatus: "synced",
      nextOpeningTargetIso: null,
      nextOpeningLabelMl: "അടുത്ത സ്ലോട്ട്",
      items: itemLines,
    });

    const triggerReceiptAndFinishWrite = async (
      finalRec: StudentTarbiyahRecord,
      isSynced: boolean
    ) => {
      const elapsed = Date.now() - submitStartMs;
      if (elapsed < 450) {
        await new Promise((r) => setTimeout(r, 450 - elapsed));
      }
      const nowMs = Date.now();
      const summaryEval = computeTarbiyahHomePrioritySummary(
        targetCycle as Partial<TarbiyahCycle>,
        finalRec,
        stuId,
        nowMs
      );
      const directDailySlot = resolveParentCadenceNextOpening(
        targetCycle as Partial<TarbiyahCycle>,
        "daily",
        parentQs,
        finalRec,
        stuId,
        nowMs
      );
      const nextSlot = directDailySlot || summaryEval.upcomingSlots[0];

      setSubmissionReceipt({
        status: isSynced ? "success" : "offline_queued",
        studentId: stuId,
        cycleId: targetCycle.id,
        periodKey: submittedPeriodKey,
        hidePoints,
        studentName: activeChild.student.name,
        classLevel: cls,
        cycleTitle: targetCycle.title || "തർബിയ്യത്ത്",
        cadenceLabelMl: "തർബിയ്യത്ത് വിലയിരുത്തൽ",
        periodLabelMl,
        evaluatorName: finalRec.parentEvaluatorName || "രക്ഷിതാവ്",
        submittedAtIso: new Date().toISOString(),
        earnedPoints: Number(catEarned.toFixed(2)),
        maxPoints: Number(catMax.toFixed(2)),
        syncStatus: isSynced ? "synced" : "offline_queued",
        nextOpeningTargetIso: nextSlot?.targetIso || null,
        nextOpeningLabelMl: nextSlot?.subtitleMl || nextSlot?.titleMl || "അടുത്ത സ്ലോട്ട്",
        items: itemLines,
      });

      // Store snapshot immediately so dashboard shows exact submitted score on receipt close
      setLastVictorySnapshot({
        studentId: stuId,
        cycleId: targetCycle.id || "",
        snapshot: {
          periodKey: submittedPeriodKey,
          periodLabelMl,
          submittedAtIso: new Date().toISOString(),
          earnedPoints: Number(catEarned.toFixed(2)),
          maxPoints: Number(catMax.toFixed(2)),
          items: itemLines,
        },
      });
      setTarbiyahViewMode("dashboard");
      setActiveTargetPeriodKeyOverride("");
      setDirectSubmitValidation(null);
    };

    try {
      if (dataSourceMode === "demo") {
        saveDemoParentTarbiyahSubmission(
          stuId,
          mergedRecord.parentEvaluatorName || activeChild.student.fatherName || "രക്ഷിതാവ്",
          demoScores || {},
          targetCycle.id,
          demoBonus || {},
          undefined,
          activeTargetPeriodKeyOverride || undefined,
          demoChecklist,
          demoNamazDetails
        );
        const rawStu = allRawStudents.find((s) => s.id === stuId);
        if (rawStu) {
          setLinkedChildren((prev) => ({
            ...prev,
            [stuId]: buildDemoParentStudentPayload(rawStu) as unknown as ScopedStudentPayload,
          }));
        }
        await triggerReceiptAndFinishWrite(mergedRecord, true);
        return;
      }

      const cfg = loadSheetsConfig();
      let finalMergedRecord = mergedRecord;

      // Mandatory pre-pull guard so concurrent Teacher marks in Tarbiyah_Records aren't overwritten
      let prePullFailed = false;
      if (cfg?.spreadsheetId && cfg?.bridgeUrl) {
        try {
          const { withSyncRetry, detectClockSkew } = await import("../utils/multiDeviceSync");
          const retried = await withSyncRetry(
            () =>
              pullFullWorkspaceFromSheet(cfg.spreadsheetId, {
                bridgeUrl: cfg.bridgeUrl,
                madrasaId: effectiveInstKey,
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
          const remoteCycle = (remoteSnap?.cycles || []).find((c) => c.id === targetCycle.id);
          const remoteRec = remoteCycle?.records?.[cls]?.[stuId];
          if (remoteRec) {
            finalMergedRecord = mergeTarbiyahStudentRecords(
              remoteRec,
              mergedRecord,
              targetCycle.questions,
              targetCycle as Partial<TarbiyahCycle>
            );
          }
        } catch {
          prePullFailed = true;
        }
      }

      // Persist locally in tarbiyahStore + linkedChildren immediately
      const store = loadTarbiyahV2Store(effectiveInstKey);
      const nextCycles = store.cycles.map((c) =>
        c.id === targetCycle.id
          ? {
              ...c,
              records: {
                ...(c.records || {}),
                [cls]: {
                  ...(c.records?.[cls] || {}),
                  [stuId]: finalMergedRecord,
                },
              },
              updatedAt: new Date().toISOString(),
            }
          : c
      );
      saveTarbiyahV2StoreLocally(effectiveInstKey, {
        ...store,
        cycles: nextCycles,
        updatedAt: new Date().toISOString(),
      });

      setLinkedChildren((prev) => {
        const cur = prev[stuId];
        if (!cur) return prev;
        const patchCy = (cy: TarbiyahCyclePayload) =>
          cy.id === targetCycle.id ? { ...cy, record: finalMergedRecord } : cy;
        return {
          ...prev,
          [stuId]: {
            ...cur,
            tarbiyah: cur.tarbiyah ? patchCy(cur.tarbiyah) : null,
            tarbiyahCycles: (cur.tarbiyahCycles || []).map(patchCy),
          },
        };
      });

      if (cfg?.spreadsheetId && cfg?.bridgeUrl) {
        if (prePullFailed) {
          saveParentOutboxItem(effectiveInstKey, {
            id: `${Date.now()}_ptar`,
            studentId: stuId,
            cycleId: targetCycle.id,
            cadence: outboxCadenceKey,
            targetPeriodKey: activeTargetPeriodKeyOverride || undefined,
            classLevel: cls,
            record: mergedRecord,
            createdAt: new Date().toISOString(),
          });
          setPendingOutboxList(readParentOutboxesForStudent(effectiveInstKey, stuId));
          await triggerReceiptAndFinishWrite(finalMergedRecord, false);
          showToast(
            "ഫോണിൽ സുരക്ഷിതമായി സേവ് ചെയ്തു — മറ്റൊരു ഡിവൈസിലെ മാർക്ക് നഷ്ടപ്പെടാതിരിക്കാൻ ഇന്റർനെറ്റ് വരുമ്പോൾ സിങ്ക് ചെയ്യുക.",
            "error"
          );
          return;
        }
        const res = await upsertSingleTarbiyahRecordToSheet(
          cfg.spreadsheetId,
          {
            cycleId: targetCycle.id,
            className: cls,
            studentId: stuId,
            studentName: activeChild.student.name,
            admissionNo: activeChild.student.admissionNumber,
            record: finalMergedRecord,
          },
          { bridgeUrl: cfg.bridgeUrl, madrasaId: effectiveInstKey }
        );
        if (res.ok) {
          removeParentOutboxItem(effectiveInstKey, stuId, targetCycle.id, outboxCadenceKey);
          setPendingOutboxList(readParentOutboxesForStudent(effectiveInstKey, stuId));
          await triggerReceiptAndFinishWrite(finalMergedRecord, true);
          return;
        }
        saveParentOutboxItem(effectiveInstKey, {
          id: `${Date.now()}_ptar`,
          studentId: stuId,
          cycleId: targetCycle.id,
          cadence: outboxCadenceKey,
          targetPeriodKey: activeTargetPeriodKeyOverride || undefined,
          classLevel: cls,
          record: mergedRecord,
          createdAt: new Date().toISOString(),
        });
        setPendingOutboxList(readParentOutboxesForStudent(effectiveInstKey, stuId));
        await triggerReceiptAndFinishWrite(finalMergedRecord, false);
        showToast("ഫോണിൽ സേവ് ചെയ്തു. ഇന്റർനെറ്റ് വരുമ്പോൾ സിങ്ക് ചെയ്യുക.", "error");
        return;
      }

      await triggerReceiptAndFinishWrite(finalMergedRecord, true);
    } catch (err: any) {
      saveParentOutboxItem(effectiveInstKey, {
        id: `${Date.now()}_ptar`,
        studentId: stuId,
        cycleId: targetCycle.id,
        cadence: outboxCadenceKey,
        targetPeriodKey: activeTargetPeriodKeyOverride || undefined,
        classLevel: cls,
        record: mergedRecord,
        createdAt: new Date().toISOString(),
      });
      setPendingOutboxList(readParentOutboxesForStudent(effectiveInstKey, stuId));
      await triggerReceiptAndFinishWrite(mergedRecord, false);
      showToast(err?.message || "സേവ് ചെയ്യുന്നതിൽ തടസ്സം — ഫോണിൽ സൂക്ഷിച്ചിട്ടുണ്ട്.", "error");
    } finally {
      setTarSubmitting(false);
    }
  };

  const handleSubmitTarbiyahUnified = () => {
    if (!activeChild || !activeTarbiyahCycle || !activeTarbiyahCycle.id) return;

    const view = buildUnifiedParentTarbiyahView({
      cycle: activeTarbiyahCycle,
      studentClassLevel: activeChild.student.classLevel,
      studentId: activeChild.student.id,
      targetPeriodOverride: activeTargetPeriodKeyOverride,
      nowMs: Date.now(),
    });

    const {
      cleanOverride,
      isBackdatedTarget,
      isInvalidBackdatedDailyDate,
      dailyDateLock,
      orderedItems,
      editableItems,
    } = view;

    if (isInvalidBackdatedDailyDate && editableItems.length === 0) {
      showToast("തിരഞ്ഞെടുത്ത തീയതി ഈ പ്രോഗ്രാമിൽ എൻട്രി ചെയ്യാൻ അനുവദനീയമല്ല.", "error");
      return;
    }

    if (editableItems.length === 0) {
      if (dailyDateLock.isLocked) {
        showToast(dailyDateLock.reasonMl, "error");
      } else if (isBackdatedTarget) {
        showToast("ഈ പഴയ തീയതി ഇതിനകം സമർപ്പിച്ചതിനാൽ തിരുത്താൻ കഴിയില്ല.", "error");
      } else {
        showToast("നിലവിൽ സമർപ്പിക്കാൻ തുറന്ന ചോദ്യങ്ങളൊന്നുമില്ല.", "error");
      }
      return;
    }

    const missingItems: Array<{ qId: string; idx: number; titleMl: string; hasAnyScore: boolean }> = [];
    orderedItems.forEach((item, idx) => {
      if (!item.isEditable) return;
      const hasScore = typeof tarScores[item.q.id] === "number";
      // Multi-day / non-daily questions are optional unless already started (partial multi-part)
      if (item.isMultiDay && !hasScore) return;

      const isMultiNamaz =
        item.q.answerType === "namaz_options" &&
        (item.q.namazConfig?.mode || "five_waqt") !== "simple";
      const isChecklist = item.q.answerType === "checklist_points";
      const isComplete =
        hasScore &&
        (!isMultiNamaz || (tarQuestionCompletion[item.q.id] ?? Boolean(item.submittedCurrent))) &&
        (!isChecklist ||
          (tarChecklistSelections[item.q.id]?.length || 0) > 0 ||
          (tarQuestionCompletion[item.q.id] ?? Boolean(item.submittedCurrent)));
      if (!isComplete) {
        missingItems.push({
          qId: item.q.id,
          idx,
          titleMl: item.q.titleMl || item.q.title,
          hasAnyScore: hasScore,
        });
      }
    });

    const answeredEditableItems = editableItems.filter(
      (item) => typeof tarScores[item.q.id] === "number"
    );

    if (missingItems.length > 0 || !tarDeclaration) {
      setDirectSubmitValidation({
        missingItems,
        missingDeclaration: !tarDeclaration,
      });
      showToast(
        missingItems.length > 0
          ? `ദയവായി ബാക്കിയുള്ള ${missingItems.length} ചോദ്യങ്ങൾ കൂടി പൂർത്തിയാക്കുക.`
          : "ദയവായി സത്യപ്രതിജ്ഞ ടിക്ക് ചെയ്യുക.",
        "error"
      );
      return;
    }

    if (answeredEditableItems.length === 0) {
      showToast("സമർപ്പിക്കാൻ കുറഞ്ഞത് ഒരു ചോദ്യത്തിനെങ്കിലും ഉത്തരം നൽകുക.", "error");
      return;
    }

    setDirectSubmitValidation(null);

    const scopedScores: Record<string, number> = {};
    const scopedBonus: Record<string, boolean> = {};
    const scopedChecklist: Record<string, string[]> = {};
    const scopedNamaz: Record<string, TarbiyahNamazDetailRecord> = {};
    const submittedQuestionsList: TarbiyahQuestion[] = [];

    editableItems.forEach((item) => {
      const { q } = item;
      if (typeof tarScores[q.id] !== "number") return;
      submittedQuestionsList.push(q);
      scopedScores[q.id] = tarScores[q.id];
      if (tarBonusChecked[q.id]) scopedBonus[q.id] = true;
      if (q.answerType === "checklist_points" && Array.isArray(tarChecklistSelections[q.id])) {
        scopedChecklist[q.id] = tarChecklistSelections[q.id];
      }
      if (q.answerType === "namaz_options" && tarNamazDetails[q.id]) {
        scopedNamaz[q.id] = tarNamazDetails[q.id];
      }
    });

    if (Object.keys(scopedScores).length === 0) {
      showToast("സമർപ്പിക്കാൻ ഉത്തരം തിരഞ്ഞെടുത്തിട്ടില്ല.", "error");
      return;
    }

    const merged = mergeSidePeriodSubmission({
      questions: activeTarbiyahCycle.questions || [],
      existingRec: activeTarbiyahCycle.record || undefined,
      side: "parent",
      periodBaseScores: scopedScores,
      periodBonusChecked: scopedBonus,
      periodChecklistSelections: scopedChecklist,
      periodNamazDetails: scopedNamaz,
      studentMeta: {
        studentId: activeChild.student.id,
        studentName: activeChild.student.name,
        classLevel: activeChild.student.classLevel,
        division: activeChild.student.division,
        rollNo: String(activeChild.student.rollNo || ""),
        admissionNumber: activeChild.student.admissionNumber || "",
      },
      evaluatorName: tarParentName.trim() || activeChild.student.fatherName || "രക്ഷിതാവ്",
      nowIso: new Date().toISOString(),
      nowMs: Date.now(),
      cycle: activeTarbiyahCycle as Partial<TarbiyahCycle>,
      targetPeriodKeyOverride: cleanOverride || undefined,
      skippedDates: activeTarbiyahCycle.cadenceSchedules?.daily?.skippedDates,
      skippedWeeks: activeTarbiyahCycle.cadenceSchedules?.weekly?.skippedWeeks,
    });

    const finalRecord: StudentTarbiyahRecord = {
      ...(activeTarbiyahCycle.record || {}),
      ...merged,
      parentVerified: true,
      parentEvaluatorName: tarParentName.trim() || activeChild.student.fatherName || "രക്ഷിതാവ്",
      parentEvaluatedAt: new Date().toISOString(),
    };

    const runParentWrite = () => {
      void executeParentTarbiyahWrite(
        activeTarbiyahCycle,
        submittedQuestionsList,
        finalRecord,
        scopedScores,
        scopedBonus,
        scopedChecklist,
        scopedNamaz
      );
    };

    const cfg = loadSheetsConfig();
    if (dataSourceMode !== "demo" && cfg?.spreadsheetId && cfg?.bridgeUrl) {
      setConfirmOptions({
        title: "തർബിയ്യത്ത് സമർപ്പിക്കണോ?",
        message: `${activeChild.student.name}-ന്റെ${
          isBackdatedTarget ? ` (${formatYmdWithWeekdayMl(cleanOverride)})` : ""
        } തർബിയ്യത്ത് വിവരങ്ങൾ മദ്റസ സെർവറിലേക്ക് സമർപ്പിക്കും.`,
        confirmText: "സമർപ്പിക്കുക",
        cancelText: "പരിശോധിക്കാം",
        type: "success",
        icon: "sparkles",
        onConfirm: runParentWrite,
      });
    } else {
      runParentWrite();
    }
  };

  const requestOpenPastDate = (
    ymd: string,
    opts?: {
      cycleId?: string;
      switchToTarbiyahTab?: boolean;
      openFocus?: boolean;
      editMode?: boolean;
    }
  ) => {
    const cleanYmd = (ymd || "").trim();
    const todayYmdNow = getLocalTodayYmd();
    const isPast = /^\d{4}-\d{2}-\d{2}$/.test(cleanYmd) && cleanYmd < todayYmdNow;
    const applyOpen = () => {
      if (opts?.cycleId) setSelectedTarbiyahCycleId(opts.cycleId);
      setActiveTargetPeriodKeyOverride(cleanYmd);
      if (opts?.switchToTarbiyahTab) setActiveTab("tarbiyah");
      if (opts?.editMode !== false) setTarbiyahViewMode("edit");
      if (opts?.openFocus) setIsTarbiyahFocusMode(true);
    };
    if (!isPast) {
      applyOpen();
      return;
    }
    const pastLabel = formatYmdWithWeekdayMl(cleanYmd);
    const todayLabel = formatYmdWithWeekdayMl(todayYmdNow);
    setConfirmOptions({
      title: `പഴയ തീയതി: ${pastLabel}`,
      message: `നിങ്ങൾ ഇന്നത്തെ (${todayLabel}) എൻട്രിയല്ല, കഴിഞ്ഞ ദിവസമായ ${pastLabel}-ലെ വിവരങ്ങളാണ് പൂരിപ്പിക്കാൻ തുടങ്ങുന്നത്.`,
      subMessage: `തിരഞ്ഞെടുത്ത തീയതി: ${pastLabel}  •  ഇന്ന്: ${todayLabel}`,
      confirmText: `${pastLabel} തുടരാം`,
      cancelText: "ഇന്നത്തേക്ക് മാറാം",
      type: "warning",
      icon: "warning",
      onConfirm: applyOpen,
      onCancel: () => {
        setActiveTargetPeriodKeyOverride("");
        if (opts?.cycleId) setSelectedTarbiyahCycleId(opts.cycleId);
        if (opts?.switchToTarbiyahTab) setActiveTab("tarbiyah");
      },
    });
  };

  const handleManualOutboxSync = async () => {
    if (!activeChild || pendingOutboxList.length === 0) return;
    const cfg = loadSheetsConfig();
    if (!cfg?.spreadsheetId || !cfg?.bridgeUrl) {
      showToast("സെർവർ കണക്ഷൻ ലഭ്യമല്ല.", "error");
      return;
    }

    setConfirmOptions({
      title: "ബാക്കിയുള്ള സ്കോറുകൾ സിങ്ക് ചെയ്യണോ?",
      message: `ഫോണിൽ സൂക്ഷിച്ച ${pendingOutboxList.length} തർബിയ്യത്ത് സമർപ്പണങ്ങൾ സെർവറിലേക്ക് അയക്കും.`,
      confirmText: "സിങ്ക് ചെയ്യുക",
      cancelText: "വേണ്ട",
      type: "info",
      icon: "upload",
      onConfirm: async () => {
        setManualSyncBusy(true);
        try {
          const { withSyncRetry, detectClockSkew } = await import("../utils/multiDeviceSync");
          let remoteSnap;
          try {
            const retried = await withSyncRetry(
              () =>
                pullFullWorkspaceFromSheet(cfg.spreadsheetId, {
                  bridgeUrl: cfg.bridgeUrl,
                  madrasaId: effectiveInstKey,
                }),
              { maxRetries: 1, baseDelayMs: 650 }
            );
            remoteSnap = retried.result;
          } catch {
            showToast(
              "മറ്റു ഡിവൈസുകളിലെ മാറ്റങ്ങൾ വായിക്കാൻ കഴിഞ്ഞില്ല. മാർക്കുകൾ നഷ്ടപ്പെടാതിരിക്കാൻ സിങ്ക് നിർത്തിവെച്ചു — വീണ്ടും ശ്രമിക്കുക.",
              "error"
            );
            return;
          }

          const skew = detectClockSkew([
            remoteSnap?.meta?.updatedAt,
            ...(remoteSnap?.cycles || []).map((c) => c.updatedAt),
          ]);
          const failedList = [];

          for (const item of pendingOutboxList) {
            const remoteCycle = (remoteSnap?.cycles || []).find((c) => c.id === item.cycleId);
            const remoteRec = remoteCycle?.records?.[item.classLevel]?.[item.studentId];
            const safeRecord = remoteRec
              ? mergeTarbiyahStudentRecords(
                  remoteRec,
                  item.record,
                  remoteCycle?.questions,
                  remoteCycle
                )
              : item.record;
            const res = await upsertSingleTarbiyahRecordToSheet(
              cfg.spreadsheetId,
              {
                cycleId: item.cycleId,
                className: item.classLevel,
                studentId: item.studentId,
                studentName: activeChild.student.name,
                record: safeRecord,
              },
              { bridgeUrl: cfg.bridgeUrl, madrasaId: effectiveInstKey }
            );
            if (!res.ok) {
              failedList.push(item);
              continue;
            }
            removeParentOutboxItem(effectiveInstKey, item.studentId, item.cycleId, item.cadence);
          }
          setPendingOutboxList(readParentOutboxesForStudent(effectiveInstKey, activeChild.student.id));
          if (failedList.length > 0) {
            showToast("ചില രേഖകൾ സിങ്ക് ചെയ്യാൻ കഴിഞ്ഞില്ല. വീണ്ടും ശ്രമിക്കുക.", "error");
          } else if (skew.hasSkew) {
            showToast(
              `✅ സിങ്ക് ചെയ്തു! (⚠️ ഫോൺ സമയം ${skew.maxAheadMinutes} മിനിറ്റ് പിന്നിലാണ് — Automatic Date & Time ഓൺ ചെയ്യുക.)`,
              "error"
            );
          } else {
            showToast("✅ എല്ലാം സുരക്ഷിതമായി സെർവറിലേക്ക് സിങ്ക് ചെയ്തു!");
          }
        } catch (err: any) {
          showToast(err?.message || "സിങ്ക് പരാജയപ്പെട്ടു.", "error");
        } finally {
          setManualSyncBusy(false);
        }
      },
    });
  };

  // --- PIN RESET REQUEST ---
  const openResetPinModal = (studentIdToReset: string) => {
    setResetStudentId(studentIdToReset);
    setResetNewPin("");
    setResetConfirmPin("");
    setResetError(null);
    setResetConfirmStep(false);
    setIsResetPinOpen(true);
  };

  const handleConfirmPinReset = async () => {
    setResetError(null);
    const cleanPin = resetNewPin.trim();
    if (!/^[a-zA-Z0-9]{4,8}$/.test(cleanPin) || cleanPin === "1234" || cleanPin === "0000") {
      setResetError("സുരക്ഷിതമായ 4-8 അക്ക/അക്ഷര PIN നൽകുക (1234, 0000 ഒഴിവാക്കുക).");
      return;
    }
    if (cleanPin !== resetConfirmPin.trim()) {
      setResetError("പുതിയ PIN-ഉം കൺഫേം PIN-ഉം ഒരുപോലെയല്ല.");
      return;
    }

    const submitPinReset = async () => {
      setIsResettingPin(true);
      try {
        const nowIso = new Date().toISOString();
        const cfg = loadSheetsConfig();
        if (dataSourceMode === "sheets" && cfg?.spreadsheetId && cfg?.bridgeUrl) {
          const res = await appendPatchEntryToSheet(
            cfg.spreadsheetId,
            {
              id: `${Date.now()}_ppin`,
              type: "pin_reset_request",
              targetId: resetStudentId,
              payload: {
                studentId: resetStudentId,
                newPin: cleanPin,
                requestedAt: nowIso,
              },
              status: "pending",
              createdAt: nowIso,
            },
            { bridgeUrl: cfg.bridgeUrl, madrasaId: effectiveInstKey }
          );
          if (!res.ok) {
            throw new Error("അപേക്ഷ അയക്കാൻ സാധിച്ചില്ല. ഇന്റർനെറ്റ് പരിശോധിക്കുക.");
          }
        }
        setLinkedChildren((prev) => {
          const cur = prev[resetStudentId];
          if (!cur) return prev;
          return {
            ...prev,
            [resetStudentId]: {
              ...cur,
              student: {
                ...cur.student,
                pinResetRequest: {
                  newPin: cleanPin,
                  requestedAt: nowIso,
                  status: "pending",
                },
              },
            },
          };
        });
        setAllRawStudents((prev) =>
          prev.map((s) =>
            s.id === resetStudentId
              ? {
                  ...s,
                  pinResetRequest: {
                    newPin: cleanPin,
                    requestedAt: nowIso,
                    status: "pending",
                  },
                }
              : s
          )
        );
        setResetConfirmStep(true);
        showToast("PIN മാറ്റാനുള്ള അപേക്ഷ ഉസ്താദിന്റെ അംഗീകാരത്തിനായി സമർപ്പിച്ചു!");
      } catch (err: any) {
        setResetError(err?.message || "PIN അപേക്ഷ സമർപ്പിക്കാൻ കഴിഞ്ഞില്ല.");
      } finally {
        setIsResettingPin(false);
      }
    };

    await submitPinReset();
  };

  // =========================================================================
  // RENDER 1: PARENT LOGIN SCREEN
  // =========================================================================
  if (!activeChild) {
    const classNames = sortClassNames(Object.keys(directoryClasses));
    const classStudents = (directoryClasses[selectedClass] || []).filter((s) => {
      if (hasMultipleDivisions) {
        const sDiv = (s.division || "").trim().toUpperCase();
        const curDiv = (selectedDivision || "").trim().toUpperCase();
        return curDiv && curDiv !== "ALL" ? sDiv === curDiv : false;
      }
      return selectedDivision && selectedDivision !== "All"
        ? (s.division || "").trim().toUpperCase() === selectedDivision.trim().toUpperCase()
        : true;
    });
    const pinMeta = getPasswordFieldMetaMl(studentPinSource);

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between px-4 py-6">
        <div className="max-w-md w-full mx-auto space-y-5">
          <div className="text-center space-y-1.5">
            <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-sm">
              <HeartHandshake className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">{madrasaMeta.madrasaName}</h1>
            <p className="text-xs text-slate-500">
              {madrasaMeta.madrasaPlace ? `${madrasaMeta.madrasaPlace} · ` : ""}
              പാരന്റ് & സ്റ്റുഡന്റ് തർബിയ്യത്ത് പോർട്ടൽ
            </p>
            {dataSourceMode === "sheets" && (
              <p className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1 justify-center">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>തത്സമയ ക്ലൗഡ് കണക്ഷൻ സജീവം</span>
              </p>
            )}
          </div>

          {loadingDirectory ? (
            <PortalLoadingSkeleton variant="parent" label="വിദ്യാർത്ഥി പട്ടിക ലോഡ് ചെയ്യുന്നു..." />
          ) : directoryError ? (
            <div className="bg-white border border-rose-200 rounded-3xl p-6 text-center space-y-3">
              <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
              <p className="text-sm font-bold text-slate-800">{directoryError}</p>
              <button
                type="button"
                onClick={() => void loadPortalDirectory()}
                className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                വീണ്ടും ശ്രമിക്കുക
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleParentLogin(e)}
              className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xs"
            >
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                  ക്ലാസ്സ് തിരഞ്ഞെടുക്കുക
                </label>
                <select
                  value={selectedClass}
                  onChange={(e) => {
                    setSelectedClass(e.target.value);
                    setSelectedDivision("All");
                    setSelectedStudentId("");
                    setLoginError(null);
                  }}
                  className="w-full min-h-[46px] px-3.5 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-bold outline-none focus:border-emerald-500"
                >
                  <option value="">-- ക്ലാസ്സ് തിരഞ്ഞെടുക്കുക --</option>
                  {classNames.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              {hasMultipleDivisions && (
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1.5 flex items-center justify-between">
                    <span>ഡിവിഷൻ തിരഞ്ഞെടുക്കുക (നിർബന്ധം)</span>
                    <span className="text-[10px] text-emerald-700 font-extrabold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                      {availableDivisionsForSelectedClass.length} ഡിവിഷനുകൾ ലഭ്യമാണ്
                    </span>
                  </label>
                  <select
                    value={selectedDivision === "All" ? "" : selectedDivision}
                    onChange={(e) => {
                      setSelectedDivision(e.target.value || "All");
                      setSelectedStudentId("");
                      setLoginError(null);
                    }}
                    className="w-full min-h-[46px] px-3.5 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-bold outline-none focus:border-emerald-500 ring-1 ring-emerald-500/20"
                    required
                  >
                    <option value="">-- ഡിവിഷൻ തിരഞ്ഞെടുക്കുക --</option>
                    {availableDivisionsForSelectedClass.map((div) => (
                      <option key={div} value={div}>
                        ഡിവിഷൻ {div}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                  വിദ്യാർത്ഥിയുടെ പേര്
                </label>
                <select
                  value={selectedStudentId}
                  disabled={!selectedClass || (hasMultipleDivisions && (!selectedDivision || selectedDivision === "All"))}
                  onChange={(e) => {
                    setSelectedStudentId(e.target.value);
                    setLoginError(null);
                  }}
                  className="w-full min-h-[46px] px-3.5 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-bold outline-none focus:border-emerald-500 disabled:opacity-60 disabled:bg-slate-100"
                >
                  <option value="">
                    {!selectedClass
                      ? "-- ആദ്യം ക്ലാസ്സ് തിരഞ്ഞെടുക്കുക --"
                      : hasMultipleDivisions && (!selectedDivision || selectedDivision === "All")
                      ? "-- ആദ്യം ഡിവിഷൻ തിരഞ്ഞെടുക്കുക --"
                      : classStudents.length === 0
                      ? "-- കുട്ടികളെ കണ്ടെത്തിയില്ല --"
                      : "-- കുട്ടിയെ തിരഞ്ഞെടുക്കുക --"}
                  </option>
                  {classStudents.map((stu) => (
                    <option key={stu.id} value={stu.id}>
                      {stu.rollNo ? `${stu.rollNo}. ` : ""}
                      {stu.name} {stu.division ? `(${stu.division})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {selectedStudentId && studentPinSource !== "open_access" && (() => {
                const selectedRawStudent = allRawStudents.find((s) => s.id === selectedStudentId);
                const hasApprovedCustomPin = Boolean(
                  selectedRawStudent?.customPin &&
                  selectedRawStudent.customPin !== "1234" &&
                  selectedRawStudent.pinResetRequest?.status === "approved"
                );
                const isInputDobPicker = studentPinSource === "dob" && !hasApprovedCustomPin;
                const selectedPinInfo = selectedRawStudent
                  ? getEffectiveStudentPinInfo(selectedRawStudent, studentPinSource)
                  : null;
                const parsedEnteredDob = isInputDobPicker ? parseDobParts(enteredPin) : null;
                const dobIsoValue = parsedEnteredDob
                  ? `${parsedEnteredDob.year}-${parsedEnteredDob.month}-${parsedEnteredDob.day}`
                  : "";
                return (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-extrabold text-slate-700">
                        {hasApprovedCustomPin
                          ? "വ്യക്തിഗത PIN (ഉസ്താദ് അംഗീകരിച്ചത്)"
                          : `${pinMeta.shortFieldMl} / PIN`}
                      </label>
                      <button
                        type="button"
                        onClick={() => openResetPinModal(selectedStudentId)}
                        className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer flex items-center gap-1"
                      >
                        {selectedRawStudent?.pinResetRequest?.status === "pending" ? (
                          <span className="text-amber-700 font-extrabold">PIN അപേക്ഷ കാത്തിരിക്കുന്നു</span>
                        ) : (
                          <span>PIN മറന്നോ / മാറ്റണോ?</span>
                        )}
                      </button>
                    </div>

                    {isInputDobPicker ? (
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                          <CalendarDays className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span>ജനനത്തീയതി (DOB) തിരഞ്ഞെടുക്കുക</span>
                        </label>
                        <input
                          type="date"
                          value={dobIsoValue}
                          max={getLocalTodayYmd()}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                              const [y, m, d] = val.split("-");
                              setEnteredPin(`${d}/${m}/${y}`);
                            } else {
                              setEnteredPin("");
                            }
                            setLoginError(null);
                          }}
                          aria-label="ജനനത്തീയതി കലണ്ടർ"
                          className="w-full min-h-[46px] px-3.5 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-mono font-bold outline-none focus:border-emerald-500"
                        />
                      </div>
                    ) : (
                      <div className="relative">
                        <input
                          type={showPinText ? "text" : "password"}
                          value={enteredPin}
                          onChange={(e) => {
                            setEnteredPin(e.target.value);
                            setLoginError(null);
                          }}
                          placeholder={
                            hasApprovedCustomPin
                              ? "ഉസ്താദ് അംഗീകരിച്ച PIN നൽകുക"
                              : pinMeta.exampleMl || "PIN നൽകുക"
                          }
                          className="w-full min-h-[46px] pl-3.5 pr-11 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-bold outline-none focus:border-emerald-500 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPinText((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-200/70 cursor-pointer"
                        >
                          {showPinText ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    )}

                    {selectedPinInfo?.missingPrimaryField && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                        {selectedPinInfo.fallbackReasonMalayalam}
                      </div>
                    )}
                  </div>
                );
              })()}

              {loginError && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
                  {loginError}
                </div>
              )}

              {/* SIMPLE CAPTCHA CHALLENGE */}
              {requireCaptcha && (
                <div className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50/70 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>സുരക്ഷാ പരിശോധന (Captcha)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCaptchaChallenge(generateSimpleCaptcha());
                        setCaptchaAnswerInput("");
                      }}
                      className="text-[11px] font-bold text-amber-800 hover:text-amber-950 flex items-center gap-1 cursor-pointer"
                      title="പുതിയ ചോദ്യം"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>മാറ്റുക</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="px-4 min-h-[44px] flex items-center justify-center rounded-xl bg-white border border-amber-300 font-mono text-base font-extrabold text-slate-800 tracking-wider shadow-2xs select-none tabular-nums">
                      {captchaChallenge.num1} {captchaChallenge.operator} {captchaChallenge.num2} = ?
                    </div>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={captchaAnswerInput}
                      onChange={(e) => {
                        setCaptchaAnswerInput(e.target.value);
                        setLoginError(null);
                      }}
                      placeholder="ഉത്തരം"
                      className="flex-1 min-w-[100px] max-w-[140px] min-h-[44px] px-3 rounded-xl border border-amber-300 bg-white text-base font-bold text-center outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 shadow-2xs tabular-nums"
                      required
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={
                  loginLoading ||
                  !selectedStudentId ||
                  (hasMultipleDivisions && (!selectedDivision || selectedDivision === "All")) ||
                  (requireCaptcha && !captchaAnswerInput.trim())
                }
                className="w-full min-h-[48px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition shadow-sm"
              >
                {loginLoading ? (
                  <InlineLoginSpinner label="പരിശോധിക്കുന്നു..." />
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>പോർട്ടലിൽ പ്രവേശിക്കുക</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        <div className="max-w-md w-full mx-auto pt-6 text-center">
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

        {/* PIN Reset Request Modal on Login screen */}
        {isResetPinOpen && (() => {
          const targetStudentForReset = allRawStudents.find((s) => s.id === resetStudentId);
          const existingResetRequest = targetStudentForReset?.pinResetRequest;
          return (
            <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
              <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">പുതിയ PIN-ന് അപേക്ഷിക്കുക</h3>
                    {targetStudentForReset && (
                      <p className="text-[11px] text-slate-500 font-bold">
                        {targetStudentForReset.name} ({targetStudentForReset.classLevel})
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsResetPinOpen(false)}
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Real-time status of submitted PIN reset request */}
                {existingResetRequest && existingResetRequest.status && (
                  <div
                    className={`p-3 rounded-2xl border text-xs space-y-1.5 ${
                      existingResetRequest.status === "pending"
                        ? "bg-amber-50 border-amber-200 text-amber-950"
                        : existingResetRequest.status === "approved"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                        : "bg-rose-50 border-rose-200 text-rose-950"
                    }`}
                  >
                    <div className="flex items-center justify-between font-extrabold">
                      <span className="flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 shrink-0" />
                        {existingResetRequest.status === "pending"
                          ? "അപേക്ഷ ഉസ്താദിന്റെ പരിഗണനയിലാണ്"
                          : existingResetRequest.status === "approved"
                          ? "പുതിയ PIN അംഗീകരിച്ചു"
                          : "PIN അപേക്ഷ നിരസിച്ചു"}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                          existingResetRequest.status === "pending"
                            ? "bg-amber-200/80 text-amber-900"
                            : existingResetRequest.status === "approved"
                            ? "bg-emerald-200/80 text-emerald-900"
                            : "bg-rose-200/80 text-rose-900"
                        }`}
                      >
                        {existingResetRequest.status === "pending"
                          ? "Pending"
                          : existingResetRequest.status === "approved"
                          ? "Approved"
                          : "Rejected"}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed opacity-90">
                      {existingResetRequest.status === "pending"
                        ? "നിങ്ങൾ ആവശ്യപ്പെട്ട പുതിയ PIN ക്ലാസ് ഉസ്താദ് അംഗീകരിക്കുന്നതോടെ ആക്റ്റീവ് ആകും. മാറ്റം വരുത്തണമെങ്കിൽ താഴെ പുതിയ PIN നൽകാം."
                        : existingResetRequest.status === "approved"
                        ? `നിങ്ങളുടെ പുതിയ PIN ഉസ്താദ് (${existingResetRequest.reviewedBy || "ഉസ്താദ്"}) അംഗീകരിച്ചിട്ടുണ്ട്. ഇനി മുതൽ ഈ PIN ഉപയോഗിച്ച് പ്രവേശിക്കാം (പഴയ DOB പ്രവർത്തിക്കില്ല).`
                        : "മുൻപത്തെ PIN മാറ്റൽ അപേക്ഷ നിരസിക്കപ്പെട്ടു. പുതിയ PIN നൽകി വീണ്ടും അപേക്ഷ സമർപ്പിക്കാം."}
                    </p>
                  </div>
                )}

                {resetConfirmStep ? (
                  <div className="space-y-3 text-center py-2">
                    <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                    <p className="text-sm font-extrabold text-slate-900">അപേക്ഷ സമർപ്പിച്ചു!</p>
                    <p className="text-xs text-slate-600">
                      ക്ലാസ് ഉസ്താദ് അംഗീകരിച്ചാൽ പുതിയ PIN ഉപയോഗിച്ച് പ്രവേശിക്കാം.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsResetPinOpen(false)}
                      className="w-full min-h-[42px] rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                    >
                      അടയ്ക്കുക
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">പുതിയ PIN (4-8 അക്കങ്ങൾ)</label>
                      <input
                        type="text"
                        value={resetNewPin}
                        onChange={(e) => setResetNewPin(e.target.value)}
                        placeholder="ഉദാ: 4589"
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">PIN വീണ്ടും നൽകുക</label>
                      <input
                        type="text"
                        value={resetConfirmPin}
                        onChange={(e) => setResetConfirmPin(e.target.value)}
                        placeholder="വീണ്ടും നൽകുക"
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono"
                      />
                    </div>
                    {resetError && <p className="text-rose-600 font-bold">{resetError}</p>}
                    <button
                      type="button"
                      disabled={isResettingPin}
                      onClick={() => void handleConfirmPinReset()}
                      className="w-full min-h-[44px] rounded-xl bg-emerald-600 text-white font-extrabold cursor-pointer"
                    >
                      {isResettingPin ? "സമർപ്പിക്കുന്നു..." : "അപേക്ഷ അയക്കുക"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        <ConfirmModal
          isOpen={Boolean(confirmOptions)}
          options={confirmOptions}
          onClose={() => setConfirmOptions(null)}
          lang="ml"
        />
      </div>
    );
  }

  // =========================================================================
  // RENDER 2: AUTHENTICATED PARENT PORTAL
  // =========================================================================
  const openTarCards = visibleTarbiyahCyclesList
    .map((cycle) => {
      const lockEval = evaluateParentEntryLockStatus(
        cycle as Partial<TarbiyahCycle>,
        activeChild.student.classLevel,
        activeChild.student.id
      );
      const evalInfo = computeTarbiyahHomePrioritySummary(
        cycle as Partial<TarbiyahCycle>,
        cycle.record,
        activeChild.student.id,
        Date.now()
      );
      return { cycle, evalInfo, lockEval };
    })
    .filter((item) => item.evalInfo.isOpenNow && !item.lockEval.isLocked);

  const upcomingHomeCards = visibleTarbiyahCyclesList.flatMap((cycle) => {
    const lockEval = evaluateParentEntryLockStatus(
      cycle as Partial<TarbiyahCycle>,
      activeChild.student.classLevel,
      activeChild.student.id
    );
    if (lockEval.isLocked) return [];
    const evalInfo = computeTarbiyahHomePrioritySummary(
      cycle as Partial<TarbiyahCycle>,
      cycle.record,
      activeChild.student.id,
      Date.now()
    );
    return evalInfo.upcomingSlots.map((slot) => ({
      cycle,
      slot,
      evalInfo,
    }));
  });

  const tabs: { id: ParentPortalTab; label: string; icon: any }[] = [
    { id: "home", label: "ഹോം", icon: Home },
    { id: "tarbiyah", label: "തർബിയ്യത്ത്", icon: HeartHandshake },
    { id: "profile", label: "പ്രൊഫൈൽ", icon: User },
  ];

  const classUsthad =
    madrasaUsthads.find(
      (u) =>
        normalizeHubClass(u.classLevel) === normalizeHubClass(activeChild.student.classLevel) &&
        (!u.division || u.division === "All" || u.division === activeChild.student.division)
    ) || madrasaUsthads[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col pb-24 md:pb-10">
      <TarbiyahFlyingParticles particles={tarbiyahParticles} />

      {/* TOP HEADER */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-emerald-700 truncate">
                {madrasaMeta.madrasaName}
              </p>
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {activeChild.student.name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {Object.keys(linkedChildren).length > 1 && (
              <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-300 rounded-xl px-2 py-0.5">
                <Users className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <select
                  value={activeChild.student.id}
                  aria-label="കുട്ടിയെ മാറ്റുക"
                  onChange={(e) => {
                    setActiveChildId(e.target.value);
                    setActiveTargetPeriodKeyOverride("");
                  }}
                  className="min-h-[38px] bg-transparent text-xs font-extrabold text-emerald-950 outline-none cursor-pointer"
                >
                  {(Object.values(linkedChildren) as ScopedStudentPayload[]).map((ch) => (
                    <option key={ch.student.id} value={ch.student.id}>
                      {ch.student.name} ({ch.student.classLevel})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => void refreshParentPortalData()}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">പുതുക്കുക</span>
            </button>

            <button
              type="button"
              onClick={handleParentLogout}
              className="min-h-[38px] px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ലോഗൗട്ട്</span>
            </button>
          </div>
        </div>
      </header>

      {/* FLOATING TOAST */}
      {toastMsg && (
        <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-50 max-w-sm">
          <div
            className={`p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 text-white shadow-xl border ${
              toastMsg.type === "error"
                ? "bg-rose-600 border-rose-500"
                : toastMsg.type === "info"
                ? "bg-slate-900 border-slate-700"
                : "bg-emerald-600 border-emerald-500"
            }`}
          >
            <span>{toastMsg.text}</span>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="max-w-5xl mx-auto w-full px-3.5 sm:px-6 pt-4 space-y-4 flex-1">
        {/* DESKTOP TABS */}
        <div className="hidden md:flex bg-white border border-slate-200 rounded-2xl p-2 shadow-2xs items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {tabs.map((t) => {
              const Icon = t.icon;
              const isCur = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition ${
                    isCur ? "bg-emerald-600 text-white shadow-2xs" : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
          <div className="text-xs font-bold text-slate-500 px-2">
            {activeChild.student.classLevel} · ഡിവിഷൻ {activeChild.student.division}
          </div>
        </div>

        {/* PENDING OUTBOX ALERT */}
        {pendingOutboxList.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-amber-950">
              {pendingOutboxList.length} തർബിയ്യത്ത് സമർപ്പണം സെർവറിലേക്ക് സിങ്ക് ചെയ്യാൻ ബാക്കിയാണ്.
            </span>
            <button
              type="button"
              disabled={manualSyncBusy}
              onClick={() => void handleManualOutboxSync()}
              className="min-h-[38px] px-3.5 rounded-xl bg-amber-600 text-white font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${manualSyncBusy ? "animate-spin" : ""}`} />
              <span>ഇപ്പോൾ സിങ്ക് ചെയ്യുക</span>
            </button>
          </div>
        )}

            {/* ==================== TAB: HOME ==================== */}
        {activeTab === "home" && (
          <div className="space-y-4">
            <div className="bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 rounded-3xl p-5 sm:p-6 text-white shadow-md">
              <p className="text-[11px] font-bold text-emerald-200 uppercase tracking-wider">
                പാരന്റ് തർബിയ്യത്ത് ഡാഷ്ബോർഡ്
              </p>
              <h2 className="text-lg sm:text-xl font-extrabold mt-1">
                അസ്സലാമു അലൈക്കും, {activeChild.student.fatherName || "രക്ഷിതാവ്"}
              </h2>
              <p className="text-xs text-emerald-100/85 mt-1">
                {activeChild.student.name} · {activeChild.student.classLevel} (ഡിവിഷൻ{" "}
                {activeChild.student.division}) · അധ്യയന വർഷം {madrasaMeta.academicYear}
              </p>
            </div>

            {/* TODAY / CURRENT SECTION AT THE TOP */}
            {openTarCards.length > 0 ? (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {openTarCards.map(({ cycle: openTarCycle, evalInfo }) => {
                    const openDeadline = openTarCycle.parentDeadline || openTarCycle.endDate;
                    const homePart = partitionQuestionsByPendingPriority(
                      (openTarCycle.questions || []).filter(isTarbiyahParentQuestion),
                      openTarCycle.record,
                      "parent",
                      openTarCycle as Partial<TarbiyahCycle>,
                      Date.now()
                    );
                    const urgentCd = resolveParentUnifiedUrgentCountdown(
                      openTarCycle as Partial<TarbiyahCycle>,
                      homePart.fixedOpen,
                      openDeadline
                    );
                    return (
                      <div
                        key={openTarCycle.id || openTarCycle.title}
                        className="bg-emerald-50/90 border-2 border-emerald-400 rounded-2xl p-5 space-y-3 shadow-sm"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                            <HeartHandshake className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-700 block">
                              ഇപ്പോൾ തുറന്നത്
                            </span>
                            <h4 className="font-extrabold text-sm text-emerald-950 truncate">
                              {openTarCycle.title || "തർബിയ്യത്ത് വിലയിരുത്തൽ"}
                            </h4>
                            <p className="text-xs text-emerald-800">
                              {evalInfo.openPendingCount > 0
                                ? `${evalInfo.openPendingCount} ചോദ്യങ്ങൾ രേഖപ്പെടുത്താനുണ്ട്`
                                : "തർബിയ്യത്ത് രേഖപ്പെടുത്താൻ തുറന്നിരിക്കുന്നു"}
                            </p>
                          </div>
                        </div>

                        {urgentCd.targetIso && (
                          <LiveCountdownTimer
                            refreshNonce={timerRefreshTick}
                            target={urgentCd.targetIso}
                            label={urgentCd.labelMl}
                            variant="cards"
                            tone="emerald"
                            expiredLabel="സമയം അവസാനിച്ചു"
                            refreshLabel="റീഫ്രഷ്"
                            onRefresh={() => void refreshParentPortalData()}
                          />
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (openTarCycle.id) setSelectedTarbiyahCycleId(openTarCycle.id);
                            setActiveTargetPeriodKeyOverride("");
                            setActiveTab("tarbiyah");
                            setIsTarbiyahFocusMode(true);
                          }}
                          className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                        >
                          <HeartHandshake className="w-4 h-4" />
                          <span>ഇപ്പോൾ രേഖപ്പെടുത്തുക</span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Post-submission upcoming countdown for submitted cadences (e.g., today done while weekly still open) */}
                {upcomingHomeCards.filter((u) => u.slot.isPostSubmitNext).length > 0 && (
                  <div className="pt-1 space-y-2">
                    <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                      ഇന്നത്തെ സമർപ്പണ നില · അടുത്ത ഓപ്പണിംഗ് സമയം
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {upcomingHomeCards
                        .filter((u) => u.slot.isPostSubmitNext)
                        .map(({ cycle: upCycle, slot }) => (
                          <div
                            key={slot.key}
                            className="bg-white border border-emerald-200 rounded-2xl p-4 space-y-2.5 shadow-2xs"
                          >
                            <div className="flex items-start gap-2">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <span className="text-[10px] font-extrabold text-emerald-700 block">
                                  ഇന്നത്തെ എൻട്രി സമർപ്പിച്ചു ✓
                                </span>
                                <h5 className="font-extrabold text-xs text-slate-900 truncate">
                                  {upCycle.title || "തർബിയ്യത്ത്"} · {slot.titleMl}
                                </h5>
                                <p className="text-[11px] text-slate-500">{slot.subtitleMl}</p>
                              </div>
                            </div>
                            {slot.targetIso && (
                              <LiveCountdownTimer
                                refreshNonce={timerRefreshTick}
                                target={slot.targetIso}
                                label="തുറക്കാൻ ബാക്കി സമയം:"
                                variant="compact"
                                tone="emerald"
                                expiredLabel="ഇപ്പോൾ തുറന്നു"
                                refreshLabel="റീഫ്രഷ്"
                                onRefresh={() => void refreshParentPortalData()}
                              />
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            ) : upcomingHomeCards.length > 0 ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {upcomingHomeCards.map(({ cycle: upCycle, slot }) => (
                    <div
                      key={slot.key || upCycle.id}
                      className="bg-white border-2 border-emerald-300 rounded-2xl p-5 space-y-3.5 shadow-sm"
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                          {slot.isPostSubmitNext ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                          ) : (
                            <Clock className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-700 block">
                            {slot.isPostSubmitNext ? "ഇന്നത്തെ എൻട്രി സമർപ്പിച്ചു ✓" : "തുറക്കാനിരിക്കുന്ന സ്ലോട്ട്"}
                          </span>
                          <h4 className="font-extrabold text-sm text-slate-900 truncate">
                            {upCycle.title || "തർബിയ്യത്ത് വിലയിരുത്തൽ"}
                          </h4>
                          <p className="text-xs text-slate-600 font-semibold">
                            {slot.titleMl} · {slot.subtitleMl}
                          </p>
                        </div>
                      </div>

                      {slot.targetIso && (
                        <LiveCountdownTimer
                          refreshNonce={timerRefreshTick}
                          target={slot.targetIso}
                          label="അടുത്ത എൻട്രി തുറക്കാൻ ബാക്കി സമയം:"
                          variant="cards"
                          tone="emerald"
                          expiredLabel="ഇപ്പോൾ തുറന്നു"
                          refreshLabel="റീഫ്രഷ്"
                          onRefresh={() => void refreshParentPortalData()}
                        />
                      )}

                      {slot.instructionMl && (
                        <p className="text-xs text-slate-600 leading-relaxed font-medium">
                          {slot.instructionMl}
                        </p>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (upCycle.id) setSelectedTarbiyahCycleId(upCycle.id);
                          setActiveTab("tarbiyah");
                        }}
                        className="w-full min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <CalendarDays className="w-4 h-4" />
                        <span>തർബിയ്യത്ത് കലണ്ടർ / വിവരങ്ങൾ കാണുക</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-3xl p-6 text-center space-y-2">
                <ShieldCheck className="w-9 h-9 text-emerald-600 mx-auto" />
                <h4 className="text-sm font-extrabold text-slate-900">
                  നിലവിൽ പെൻഡിംഗ് തർബിയ്യത്ത് ടാസ്കുകളില്ല
                </h4>
                <p className="text-xs text-slate-500">
                  പുതിയ തർബിയ്യത്ത് പ്രോഗ്രാമോ ഫലപ്രഖ്യാപനമോ മദ്റസയിൽ നിന്ന് പ്രസിദ്ധീകരിക്കുമ്പോൾ ഇവിടെ കാണാവുന്നതാണ്.
                </p>
                {visibleTarbiyahCyclesList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("tarbiyah")}
                    className="mt-2 min-h-[42px] px-5 rounded-xl bg-slate-900 text-white text-xs font-extrabold cursor-pointer"
                  >
                    തർബിയ്യത്ത് വിവരങ്ങൾ കാണുക
                  </button>
                )}
              </div>
            )}

            {/* PAST / MISSED DAYS SECTION BELOW TODAY */}
            {(() => {
              const homeMissedEntries = visibleTarbiyahCyclesList
                .filter((cy) => {
                  const pubEval = evaluateTarbiyahResultPublished(cy as Partial<TarbiyahCycle>);
                  const isManualClosed = cy.rawIsParentWindowOpen === false;
                  return !pubEval.isPublished && !isManualClosed;
                })
                .map((cy) => {
                  const pQs = (cy.questions || []).filter(isTarbiyahParentQuestion);
                  const cal = buildParentProgramDayCalendar(
                    cy as Partial<TarbiyahCycle>,
                    pQs,
                    cy.record,
                    {
                      isPublishedBySadar: false,
                      showTeacherMarks: false,
                      showQuestionBreakdown: false,
                      allQuestions: cy.questions,
                    }
                  );
                  const missed = cal.days.filter((d) => d.status === "missed");
                  return { cy, missed };
                })
                .filter((x) => x.missed.length > 0);

              if (homeMissedEntries.length === 0) return null;
              return (
                <div className="space-y-2.5 pt-1">
                  <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    കഴിഞ്ഞ ദിവസങ്ങൾ (പഴയത്)
                  </h3>
                  {homeMissedEntries.map(({ cy, missed }) => {
                    const latestMissed = missed[missed.length - 1];
                    return (
                      <div
                        key={`missed_${cy.id}`}
                        className="bg-sky-50 border border-sky-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-sky-950">
                            {cy.title || "തർബിയ്യത്ത്"} · വിട്ടുപോയ {missed.length} ദിവസങ്ങളുണ്ട്
                          </p>
                          <p className="text-[11px] text-sky-800 mt-0.5">
                            കഴിഞ്ഞ വിട്ടുപോയ ദിവസങ്ങളിലെ വിവരങ്ങൾ ഇപ്പോൾ പൂരിപ്പിക്കാം.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            requestOpenPastDate(latestMissed.ymd, {
                              cycleId: cy.id || undefined,
                              switchToTarbiyahTab: true,
                              openFocus: true,
                            });
                          }}
                          className="min-h-[42px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <CalendarDays className="w-4 h-4" />
                          <span>{formatYmdWithWeekdayMl(latestMissed.ymd)} പൂരിപ്പിക്കുക</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {/* Published Tarbiyah Cards (Past Published Results Below) */}
            {publishedRecurringCycles.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                  പ്രസിദ്ധീകരിച്ച തർബിയ്യത്ത് ഫലങ്ങൾ
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {publishedRecurringCycles.map((cy) => {
                    const r = cy.record;
                    const cyPubEval = evaluateTarbiyahResultPublished(cy as Partial<TarbiyahCycle>);
                    const cyHidePoints = cyPubEval.showParentPoints === false;
                    return (
                      <div
                        key={cy.id}
                        className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-slate-900 truncate">{cy.title}</p>
                          <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                            {cyHidePoints
                              ? `ഫലം പ്രസിദ്ധീകരിച്ചു ✓${r?.rank && cyPubEval.showRank ? ` · റാങ്ക് #${r.rank}` : ""}`
                              : `സ്കോർ: ${r?.totalScore ?? 0} / ${r?.maxTotalScore ?? 0} (സമർപ്പിച്ച ദി. ${r?.percentage ?? 0}%)${
                                  r?.rank && cyPubEval.showRank ? ` · റാങ്ക് #${r.rank}` : ""
                                }`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (cy.id) setSelectedTarbiyahCycleId(cy.id);
                            setActiveTab("tarbiyah");
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold cursor-pointer shrink-0"
                        >
                          കാണുക
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB: TARBIYAH ==================== */}
        {activeTab === "tarbiyah" && (() => {
          const tc = activeTarbiyahCycle;
          if (!tc || visibleTarbiyahCyclesList.length === 0) {
            return (
              <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-3">
                <HeartHandshake className="w-10 h-10 text-emerald-600 mx-auto" />
                <h3 className="text-sm font-extrabold text-slate-900">തർബിയ്യത്ത് വിവരങ്ങൾ സജ്ജമായിട്ടില്ല</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  നിലവിൽ ഈ അധ്യയന വർഷത്തെ തർബിയ്യത്ത് മൂല്യനിർണ്ണയം മദ്റസയിൽ നിന്ന് ആരംഭിച്ചിട്ടില്ല.
                </p>
              </div>
            );
          }

          const rec = tc.record;
          const pubEval = evaluateTarbiyahResultPublished(tc as Partial<TarbiyahCycle>);
          const isPublishedBySadar = tc.isPublishedBySadar === true || pubEval.isPublished;
          const hidePoints = pubEval.showParentPoints === false;
          const showTeacherMarks = pubEval.showTeacherMarks;
          const showQuestionBreakdown = pubEval.showQuestionBreakdown;
          const unifiedView = buildUnifiedParentTarbiyahView({
            cycle: tc,
            studentClassLevel: activeChild.student.classLevel,
            studentId: activeChild.student.id,
            targetPeriodOverride: activeTargetPeriodKeyOverride,
            nowMs: Date.now(),
          });
          const {
            parentQuestions: parentTarbiyahQuestions,
            lockEval,
            cleanOverride,
            isBackdatedTarget,
            dailyDateLock,
            todayDateLock,
            dailyEval,
            orderedItems,
            editableItems,
            editableByQId,
          } = unifiedView;

          const dailyItems = orderedItems.filter((item) => item.bucket === "daily");
          const isDailyAllLockedSubmitted = Boolean(
            dailyItems.length > 0 && dailyItems.every((item) => !item.isEditable && item.avail.isOpen)
          );
          const isPastSubmittedLockedForParent = Boolean(
            isBackdatedTarget &&
              !dailyEval?.hasPostSubmitUnlock &&
              dailyItems.length > 0 &&
              dailyItems.every((item) => item.submittedCurrent) &&
              editableItems.length === 0
          );

          let catEarnedPts = 0;
          let catMaxPts = 0;
          const liveScoredItems = orderedItems.filter(
            (it) => it.isEditable || it.submittedCurrent
          );
          liveScoredItems.forEach(({ q }) => {
            const baseMax = computeQuestionBaseMaxPoints(q);
            const bonusMax = computeQuestionBonusMaxPoints(q);
            catMaxPts += baseMax + bonusMax;
            catEarnedPts += Math.max(0, Number(tarScores[q.id] ?? 0));
            if (bonusMax > 0 && tarBonusChecked[q.id]) catEarnedPts += bonusMax;
          });

          const isGamifiedTerm = tc.uiStyle !== "classic";
          const editablePendingItems = editableItems.filter((item) => !item.submittedCurrent);
          const urgentCountdown = resolveParentUnifiedUrgentCountdown(
            tc as Partial<TarbiyahCycle>,
            editableItems,
            tc.parentDeadline || tc.endDate
          );
          const nextOpeningSlot = resolveParentCadenceNextOpening(
            tc as Partial<TarbiyahCycle>,
            "daily",
            parentTarbiyahQuestions,
            rec,
            activeChild.student.id,
            Date.now()
          );

          const calendarData = buildParentProgramDayCalendar(
            tc as Partial<TarbiyahCycle>,
            parentTarbiyahQuestions,
            rec,
            {
              isPublishedBySadar,
              showTeacherMarks,
              showQuestionBreakdown,
              allQuestions: tc.questions,
            }
          );
          const allowMissedPastEntry = Boolean(
            !isPublishedBySadar && tc.rawIsParentWindowOpen !== false
          );
          const missedEditableDays = allowMissedPastEntry
            ? calendarData.days.filter((d) => d.status === "missed" && !d.isLockedBySadar)
            : [];

          const activeVictorySnapshot =
            lastVictorySnapshot &&
            lastVictorySnapshot.studentId === activeChild.student.id &&
            lastVictorySnapshot.cycleId === (tc.id || "")
              ? lastVictorySnapshot.snapshot
              : null;

          const hasSubmittedAnyEntry = Boolean(
            activeVictorySnapshot ||
              orderedItems.some((item) => item.submittedCurrent) ||
              (rec?.periodLogs?.parent && Object.keys(rec.periodLogs.parent).length > 0) ||
              rec?.parentVerified
          );

          const hasSubmittedCurrentPeriod = Boolean(
            activeVictorySnapshot ||
              (orderedItems.length > 0 && orderedItems.every((item) => item.submittedCurrent)) ||
              isDailyAllLockedSubmitted
          );

          const shouldShowVictoryDashboard = Boolean(
            !activeTargetPeriodKeyOverride &&
              hasSubmittedAnyEntry &&
              (tarbiyahViewMode === "dashboard" ||
                (tarbiyahViewMode === "auto" &&
                  (hasSubmittedCurrentPeriod || editablePendingItems.length === 0)))
          );

          const canEditFromDashboard = Boolean(
            !lockEval.isLocked && !dailyDateLock.isLocked && editableItems.length > 0
          );

          const editLockedReasonMl = lockEval.isLocked
            ? "രക്ഷിതാക്കളുടെ എൻട്രി സമയം അവസാനിച്ചതിനാൽ തിരുത്താൻ കഴിയില്ല."
            : dailyDateLock.isLocked
            ? dailyDateLock.reasonMl
            : "സദർ ഉസ്താദിന്റെ അനുമതിയുണ്ടെങ്കിൽ മാത്രമേ എൻട്രി തിരുത്താൻ കഴിയൂ.";

          return (
            <div className="space-y-4">
              {/* Program Header */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <HeartHandshake className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                      {tc.title || "തർബിയ്യത്ത് വിലയിരുത്തൽ"}
                    </h3>
                    <p className="text-[11px] text-slate-500 font-semibold">
                      {isPublishedBySadar
                        ? "ഫലം പ്രസിദ്ധീകരിച്ചു"
                        : lockEval.isLocked
                        ? "രക്ഷിതാക്കളുടെ എൻട്രി സമയം അവസാനിച്ചു"
                        : "രക്ഷിതാവിന്റെ വിലയിരുത്തൽ തുറന്നിരിക്കുന്നു"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isGamifiedTerm && (
                    <button
                      type="button"
                      onClick={toggleGamifiedMute}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                    >
                      {gamifiedSfxMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      <span>{gamifiedSfxMuted ? "മ്യൂട്ട്" : "ശബ്ദം"}</span>
                    </button>
                  )}
                  {visibleTarbiyahCyclesList.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setIsTarbiyahHistoryOpen(true)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-extrabold text-slate-800 flex items-center gap-1.5 cursor-pointer"
                    >
                      <History className="w-4 h-4" />
                      <span>മുൻകാല പ്രോഗ്രാമുകൾ</span>
                    </button>
                  )}
                  {publishedRecurringCycles.filter((c) => evaluateTarbiyahResultPublished(c as Partial<TarbiyahCycle>).showParentPoints !== false).length >= 2 && !hidePoints && (
                    <button
                      type="button"
                      onClick={() => {
                        setCompareBaseCycleId(publishedRecurringCycles[1]?.id || "");
                        setIsTarbiyahCompareOpen(true);
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-extrabold text-indigo-800 flex items-center gap-1.5 cursor-pointer"
                    >
                      <GitCompareArrows className="w-4 h-4" />
                      <span>താരതമ്യം</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Program Switcher */}
              {visibleTarbiyahCyclesList.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {visibleTarbiyahCyclesList.map((cy) => {
                    const isSel = cy.id === tc.id;
                    return (
                      <button
                        key={cy.id}
                        type="button"
                        onClick={() => {
                          if (cy.id) {
                            setActiveTargetPeriodKeyOverride("");
                            setSelectedTarbiyahCycleId(cy.id);
                          }
                        }}
                        className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer border transition ${
                          isSel
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white text-slate-700 border-slate-200"
                        }`}
                      >
                        {cy.title || "തർബിയ്യത്ത്"}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Published Scorecard (If Published) */}
              {isPublishedBySadar && rec && (
                <div className="bg-gradient-to-br from-emerald-900 to-teal-900 rounded-3xl p-5 text-white space-y-4 shadow-md">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-bold text-emerald-200 uppercase">
                        ഔദ്യോഗിക തർബിയ്യത്ത് ഫലം
                      </span>
                      <h4 className="text-lg font-extrabold">{activeChild.student.name}</h4>
                    </div>
                    {rec.rank && pubEval.showRank && (
                      <div className="px-4 py-2 rounded-2xl bg-amber-400 text-slate-950 font-black text-sm flex items-center gap-1.5">
                        <Trophy className="w-4 h-4" />
                        <span>റാങ്ക് #{rec.rank}</span>
                      </div>
                    )}
                  </div>
                  {!hidePoints ? (
                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="bg-white/10 rounded-2xl p-3 border border-white/15">
                        <p className="text-lg font-black tabular-nums">{rec.totalParentPoints}</p>
                        <p className="text-[11px] text-emerald-100">രക്ഷിതാവ് ({rec.maxParentPoints})</p>
                      </div>
                      {showTeacherMarks && (
                        <div className="bg-white/10 rounded-2xl p-3 border border-white/15">
                          <p className="text-lg font-black tabular-nums">{rec.totalTeacherPoints}</p>
                          <p className="text-[11px] text-emerald-100">ഉസ്താദ് ({rec.maxTeacherPoints})</p>
                        </div>
                      )}
                      <div className="bg-white/10 rounded-2xl p-3 border border-white/15">
                        <p className="text-lg font-black tabular-nums">{rec.percentage}%</p>
                        <p className="text-[11px] text-emerald-100">
                          ആകെ ({rec.totalScore}/{rec.maxTotalScore})
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15 text-xs font-bold text-emerald-50 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                      <span>ഈ ഘട്ടത്തിലെ തർബിയ്യത്ത് മൂല്യനിർണ്ണയം പൂർത്തിയായി ✓</span>
                    </div>
                  )}
                  {pubEval.showRemarks && rec.remarks && (
                    <div className="p-3 rounded-2xl bg-white/10 text-xs text-emerald-50">
                      <strong>ഉസ്താദിന്റെ കുറിപ്പ്:</strong> {rec.remarks}
                    </div>
                  )}
                </div>
              )}

              {/* Unified Entry Area + Program Calendar */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className={calendarData.days.length > 1 ? "lg:col-span-7 space-y-4" : "lg:col-span-12 space-y-4"}>
                  {missedEditableDays.length > 0 && !activeTargetPeriodKeyOverride && !shouldShowVictoryDashboard && (
                    <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="font-extrabold text-sky-950 flex items-center gap-1.5">
                          <CalendarDays className="w-4 h-4 text-sky-700 shrink-0" />
                          <span>വിട്ടുപോയ {missedEditableDays.length} ദിവസങ്ങളിലെ എൻട്രി ബാക്കിയുണ്ട്</span>
                        </p>
                        <p className="text-[11px] text-sky-800 mt-0.5">
                          കലണ്ടറിൽ തൊട്ടോ താഴെ നിന്ന് തിരഞ്ഞെടുത്തോ വിട്ടുപോയ ദിവസങ്ങൾ പൂരിപ്പിക്കാം.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <select
                          value=""
                          onChange={(e) => {
                            if (!e.target.value) return;
                            requestOpenPastDate(e.target.value, { editMode: true });
                          }}
                          className="min-h-[38px] px-2.5 rounded-xl border border-sky-200 bg-white text-xs font-bold text-sky-900 outline-none cursor-pointer"
                          aria-label="വിട്ടുപോയ ദിവസം തിരഞ്ഞെടുക്കുക"
                        >
                          <option value="">-- വിട്ടുപോയ ദിവസം തിരഞ്ഞെടുക്കുക --</option>
                          {missedEditableDays
                            .slice()
                            .reverse()
                            .map((d) => (
                              <option key={d.ymd} value={d.ymd}>
                                {d.labelMl} · {formatYmdWithWeekdayMl(d.ymd)}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const latest = missedEditableDays[missedEditableDays.length - 1];
                            if (!latest) return;
                            requestOpenPastDate(latest.ymd, { openFocus: true, editMode: true });
                          }}
                          className="min-h-[38px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold whitespace-nowrap cursor-pointer"
                        >
                          {formatYmdWithWeekdayMl(missedEditableDays[missedEditableDays.length - 1].ymd)} എൻട്രി
                        </button>
                      </div>
                    </div>
                  )}

                  {activeTargetPeriodKeyOverride && (
                    <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-2 text-xs text-sky-900 font-bold">
                      <span>
                        {dailyEval?.hasPostSubmitUnlock
                          ? "അൺലോക്ക് ചെയ്ത തീയതി തിരുത്തുന്നു: "
                          : "വിട്ടുപോയ തിയ്യതി എൻട്രി: "}
                        {/^\d{4}-\d{2}-\d{2}$/.test(activeTargetPeriodKeyOverride)
                          ? formatYmdWithWeekdayMl(activeTargetPeriodKeyOverride)
                          : formatPeriodKeyMl(activeTargetPeriodKeyOverride, tc as Partial<TarbiyahCycle>)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTargetPeriodKeyOverride("");
                          if (hasSubmittedAnyEntry) {
                            setTarbiyahViewMode("dashboard");
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-sky-800 cursor-pointer whitespace-nowrap"
                      >
                        ഇന്നത്തേക്ക് മടങ്ങുക
                      </button>
                    </div>
                  )}

                  {shouldShowVictoryDashboard ? (
                    <ParentVictoryDashboard
                      cycle={tc as Partial<TarbiyahCycle>}
                      record={rec}
                      studentName={activeChild.student.name}
                      hidePoints={hidePoints}
                      lastReceipt={activeVictorySnapshot}
                      classStats={tc.classStats || null}
                      sfxMuted={gamifiedSfxMuted}
                      onToggleMute={toggleGamifiedMute}
                      celebrateNonce={victoryCelebrateNonce}
                      nextOpeningSlot={
                        nextOpeningSlot?.targetIso
                          ? {
                              targetIso: nextOpeningSlot.targetIso,
                              titleMl: nextOpeningSlot.titleMl,
                              subtitleMl: nextOpeningSlot.subtitleMl,
                              instructionMl: nextOpeningSlot.instructionMl,
                            }
                          : null
                      }
                      timerRefreshTick={timerRefreshTick}
                      onRefreshPortal={() => void refreshParentPortalData()}
                      canEditEntry={canEditFromDashboard}
                      editButtonLabelMl={
                        editablePendingItems.length > 0
                          ? "ബാക്കിയുള്ള ചോദ്യങ്ങൾ പൂരിപ്പിക്കുക / തിരുത്തുക"
                          : "എൻട്രി തിരുത്തുക"
                      }
                      editLockedReasonMl={editLockedReasonMl}
                      onEditEntry={() => setTarbiyahViewMode("edit")}
                      missedDaysCount={missedEditableDays.length}
                      onOpenMissedDay={
                        missedEditableDays.length > 0
                          ? () => {
                              const latest = missedEditableDays[missedEditableDays.length - 1];
                              if (!latest) return;
                              requestOpenPastDate(latest.ymd, { openFocus: true, editMode: true });
                            }
                          : undefined
                      }
                    />
                  ) : lockEval.isLocked && !activeTargetPeriodKeyOverride ? (
                    <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-950 flex items-center gap-2">
                      <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        രക്ഷിതാക്കളുടെ മാർക്ക് എൻട്രി സമയം അവസാനിച്ചു.
                        {lockEval.effectiveDeadline
                          ? ` (${formatDeadlineDisplayMl(lockEval.effectiveDeadline)})`
                          : ""}
                      </span>
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
                      {!activeTargetPeriodKeyOverride && hasSubmittedAnyEntry && (
                        <div className="flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => setTarbiyahViewMode("dashboard")}
                            className="min-h-[38px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Trophy className="w-3.5 h-3.5 text-amber-600" />
                            <span>{hidePoints ? "ചുരുക്കത്തിലേക്ക് മടങ്ങുക" : "വിജയ ഡാഷ്ബോർഡിലേക്ക് മടങ്ങുക"}</span>
                          </button>
                        </div>
                      )}
                      {/* Urgent closing countdown: show when editable pending questions exist */}
                      {urgentCountdown.targetIso &&
                        !activeTargetPeriodKeyOverride &&
                        editablePendingItems.length > 0 && (
                          <LiveCountdownTimer
                            refreshNonce={timerRefreshTick}
                            target={urgentCountdown.targetIso}
                            label={urgentCountdown.labelMl}
                            variant="compact"
                            tone="emerald"
                            expiredLabel="സമയം അവസാനിച്ചു"
                            refreshLabel="റീഫ്രഷ്"
                            onRefresh={() => void refreshParentPortalData()}
                          />
                        )}

                      {/* Next Opening Countdown: shown when daily entry is submitted or closed */}
                      {nextOpeningSlot?.targetIso &&
                        !activeTargetPeriodKeyOverride &&
                        (isDailyAllLockedSubmitted || editableItems.length === 0) && (
                          <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-950">
                              <Clock className="w-4 h-4 text-emerald-700 shrink-0" />
                              <span>{nextOpeningSlot.titleMl}</span>
                              {nextOpeningSlot.subtitleMl && (
                                <span className="text-[11px] font-bold text-emerald-700">
                                  ({nextOpeningSlot.subtitleMl})
                                </span>
                              )}
                            </div>
                            <LiveCountdownTimer
                              refreshNonce={timerRefreshTick}
                              target={nextOpeningSlot.targetIso}
                              label="അടുത്ത എൻട്രി തുറക്കാൻ ബാക്കി സമയം:"
                              variant="cards"
                              tone="emerald"
                              expiredLabel="ഇപ്പോൾ തുറന്നു"
                              refreshLabel="റീഫ്രഷ്"
                              onRefresh={() => void refreshParentPortalData()}
                            />
                            {nextOpeningSlot.instructionMl && (
                              <p className="text-xs text-emerald-800 leading-relaxed font-medium">
                                {nextOpeningSlot.instructionMl}
                              </p>
                            )}
                          </div>
                        )}

                      {/* Completed / Submitted banner for today when daily is submitted & locked */}
                      {isDailyAllLockedSubmitted &&
                        !dailyEval?.hasPostSubmitUnlock &&
                        !activeTargetPeriodKeyOverride && (
                          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span>
                                {editableItems.length > 0
                                  ? "ഇന്നത്തെ പ്രധാന ചോദ്യങ്ങൾ സമർപ്പിച്ചു ✓ (താഴെയുള്ള മറ്റ് ചോദ്യങ്ങൾ സമയം കഴിയുംവരെ നൽകാം/തിരുത്താം)"
                                  : "ഇന്നത്തെ തർബിയ്യത്ത് ഇതിനകം സമർപ്പിച്ചു കഴിഞ്ഞു ✓"}
                              </span>
                            </div>
                            {calendarData.days.length > 1 && (
                              <span className="text-[11px] text-emerald-700 font-semibold">
                                (വിട്ടുപോയ മുൻദിനങ്ങളുണ്ടെങ്കിൽ താഴെയുള്ള കലണ്ടർ ക്ലിക്ക് ചെയ്ത് രേഖപ്പെടുത്താം)
                              </span>
                            )}
                          </div>
                        )}

                      {dailyDateLock.isLocked && (
                        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-950 flex items-center gap-2">
                          <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>{dailyDateLock.reasonMl}</span>
                        </div>
                      )}

                      {isPastSubmittedLockedForParent && !dailyDateLock.isLocked && (
                        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-950 flex items-center gap-2">
                          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>
                            ഈ ദിവസത്തെ തർബിയ്യത്ത് ഇതിനകം സമർപ്പിച്ചിട്ടുള്ളതാണ്. തിരുത്താൻ സദർ ഉസ്താദിന്റെയോ ക്ലാസ്സ് ഉസ്താദിന്റെയോ അൺലോക്ക് ആവശ്യമാണ്.
                          </span>
                        </div>
                      )}

                      {orderedItems.length > 0 && editableItems.length > 0 && (
                        <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-sm font-extrabold text-emerald-950">
                                {editableItems.length === orderedItems.length
                                  ? `${orderedItems.length} ചോദ്യങ്ങൾ`
                                  : `${orderedItems.length} ചോദ്യങ്ങൾ (${editableItems.length} എണ്ണം നൽകാം)`}
                              </p>
                              {!hidePoints && (
                                <p className="text-xs font-semibold text-emerald-800 tabular-nums">
                                  സ്കോർ: {Number(catEarnedPts.toFixed(2))} / {Number(catMaxPts.toFixed(2))}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setIsTarbiyahFocusMode(true)}
                              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            >
                              <Sparkles className="w-4 h-4" />
                              <span>ഫോക്കസ് സ്വൈപ്പ് വ്യൂ</span>
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Direct Form Cards */}
                      <div className="space-y-3">
                        {orderedItems.map((item, idx) => {
                          const {
                            q,
                            avail,
                            submittedCurrent,
                            isEditable,
                            isDateLocked,
                            reminder,
                          } = item;
                          const qDisabled = !isEditable;
                          const isBonusChecked = Boolean(tarBonusChecked[q.id]);
                          const isFlaggedMissing = Boolean(
                            directSubmitValidation?.missingItems.some((m) => m.qId === q.id)
                          );
                          return (
                            <div
                              id={`tarbiyah-direct-q-${q.id}`}
                              key={q.id}
                              className={`p-3.5 rounded-2xl border space-y-2.5 transition ${
                                isFlaggedMissing
                                  ? "bg-rose-50/70 border-rose-400 ring-2 ring-rose-300/60"
                                  : qDisabled
                                  ? "bg-slate-50 border-slate-200 opacity-75"
                                  : "bg-emerald-50/30 border-emerald-200"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                                  {idx + 1}. {q.titleMl || q.title}
                                </p>
                                {!hidePoints && (
                                  <span className="text-[11px] font-mono font-bold text-emerald-700 shrink-0 tabular-nums">
                                    {computeTarbiyahQuestionMaxPoints(q)} pt
                                  </span>
                                )}
                              </div>
                              {!avail.isOpen ? (
                                <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5">
                                  <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                  <span>{avail.reasonMl || "ഈ ചോദ്യം ഇപ്പോൾ തുറന്നിട്ടില്ല."}</span>
                                </p>
                              ) : !isEditable ? (
                                <p className="text-[11px] font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5">
                                  <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                  <span>
                                    {isDateLocked
                                      ? dailyDateLock.reasonMl
                                      : "ഇതിനകം സമർപ്പിച്ചു ✓"}
                                  </span>
                                </p>
                              ) : reminder ? (
                                <p
                                  className={`text-[11px] font-bold rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 border ${
                                    reminder.isUrgentLastDay
                                      ? "text-amber-900 bg-amber-50 border-amber-200"
                                      : "text-sky-900 bg-sky-50 border-sky-200"
                                  }`}
                                >
                                  <Clock
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      reminder.isUrgentLastDay ? "text-amber-600" : "text-sky-600"
                                    }`}
                                  />
                                  <span>{reminder.textMl}</span>
                                </p>
                              ) : null}
                              <div className={qDisabled ? "pointer-events-none opacity-60" : ""}>
                                {renderQuestionInputWidget(
                                  q,
                                  tarScores[q.id],
                                  (val) => {
                                    if (qDisabled) return;
                                    setTarScores((prev) => ({ ...prev, [q.id]: val }));
                                    setDirectSubmitValidation((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            missingItems: prev.missingItems.filter((m) => m.qId !== q.id),
                                          }
                                        : null
                                    );
                                  },
                                  false,
                                  {
                                    widgetKey: `${activeChild.student.id}_${cleanOverride || "cur"}_${q.id}`,
                                    hidePoints,
                                    initialCompleted: Boolean(submittedCurrent),
                                    selectedChecklist: tarChecklistSelections[q.id],
                                    initialNamazDetail: tarNamazDetails[q.id],
                                    onNamazDetailChange: (detail) => {
                                      if (qDisabled) return;
                                      setTarNamazDetails((prev) => ({ ...prev, [q.id]: detail }));
                                    },
                                    onChecklistChange: (keys, totalScore) => {
                                      if (qDisabled) return;
                                      setTarChecklistSelections((prev) => ({ ...prev, [q.id]: keys }));
                                      setTarScores((prev) => ({ ...prev, [q.id]: totalScore }));
                                      const complete = keys.length > 0;
                                      setTarQuestionCompletion((prev) => ({ ...prev, [q.id]: complete }));
                                      if (complete) {
                                        setDirectSubmitValidation((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                missingItems: prev.missingItems.filter((m) => m.qId !== q.id),
                                              }
                                            : null
                                        );
                                      }
                                    },
                                    onCompletionChange: (complete) => {
                                      setTarQuestionCompletion((prev) => ({ ...prev, [q.id]: complete }));
                                      if (complete) {
                                        setDirectSubmitValidation((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                missingItems: prev.missingItems.filter((m) => m.qId !== q.id),
                                              }
                                            : null
                                        );
                                      }
                                    },
                                    ...(isGamifiedTerm
                                      ? {
                                          uiStyle: "gamified",
                                          onFeedback: (meta) => fireGamifiedWidgetFeedback(meta, hidePoints),
                                        }
                                      : {}),
                                  }
                                )}
                              </div>
                              {q.answerType !== "namaz_options" && (
                                <TarbiyahBonusToggle
                                  question={q}
                                  checked={isBonusChecked}
                                  disabled={qDisabled}
                                  hidePoints={hidePoints}
                                  uiStyle={isGamifiedTerm ? "gamified" : "classic"}
                                  onFeedback={
                                    isGamifiedTerm
                                      ? (meta) => fireGamifiedWidgetFeedback(meta, hidePoints)
                                      : undefined
                                  }
                                  onToggle={(next) => {
                                    if (qDisabled) return;
                                    setTarBonusChecked((prev) => ({ ...prev, [q.id]: next }));
                                  }}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {editableItems.length > 0 && (
                        <div className="pt-3 border-t border-slate-200 space-y-3">
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              രക്ഷിതാവിന്റെ പേര്
                            </label>
                            <input
                              type="text"
                              value={tarParentName}
                              onChange={(e) => setTarParentName(e.target.value)}
                              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                            />
                          </div>
                          <label className="flex items-start gap-2.5 text-xs text-slate-700 font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tarDeclaration}
                              onChange={(e) => {
                                setTarDeclaration(e.target.checked);
                                if (e.target.checked) {
                                  setDirectSubmitValidation((prev) =>
                                    prev ? { ...prev, missingDeclaration: false } : null
                                  );
                                }
                              }}
                              className="mt-0.5 w-4 h-4 accent-emerald-600"
                            />
                            <span>
                              ഞാൻ രേഖപ്പെടുത്തിയ ഈ വിവരങ്ങൾ സത്യസന്ധവും കൃത്യവുമാണെന്ന് ഉറപ്പുനൽകുന്നു.
                            </span>
                          </label>

                          {directSubmitValidation &&
                            (directSubmitValidation.missingItems.length > 0 ||
                              directSubmitValidation.missingDeclaration) && (
                              <div
                                role="alert"
                                className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 space-y-2 text-xs"
                              >
                                <div className="flex items-start gap-2 font-extrabold text-rose-900">
                                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                  <span>
                                    {directSubmitValidation.missingItems.length > 0
                                      ? `താഴെ പറയുന്ന ${directSubmitValidation.missingItems.length} ചോദ്യങ്ങൾ കൂടി പൂർത്തിയാക്കുക:`
                                      : "ദയവായി സത്യപ്രതിജ്ഞ ബോക്സ് ടിക്ക് ചെയ്യുക."}
                                  </span>
                                </div>
                                {directSubmitValidation.missingItems.length > 0 && (
                                  <div className="space-y-1.5">
                                    {directSubmitValidation.missingItems.map((m) => (
                                      <div
                                        key={m.qId}
                                        className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-rose-200"
                                      >
                                        <div className="min-w-0 flex-1">
                                          <p className="font-bold text-slate-900 truncate">
                                            ചോദ്യം {m.idx + 1}: {m.titleMl}
                                          </p>
                                          <p className="text-[11px] text-rose-700 font-semibold">
                                            {m.hasAnyScore
                                              ? "എല്ലാ ഉപ-ചോദ്യങ്ങളും പൂർത്തിയാക്കുക"
                                              : "ഉത്തരം നൽകിയിട്ടില്ല"}
                                          </p>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const el = document.getElementById(`tarbiyah-direct-q-${m.qId}`);
                                            el?.scrollIntoView({ behavior: "smooth", block: "center" });
                                          }}
                                          className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                                        >
                                          <span>ചോദ്യത്തിലേക്ക് പോവുക</span>
                                          <ArrowRight className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {directSubmitValidation.missingDeclaration && (
                                  <p className="text-[11px] font-bold text-rose-800">
                                    • മുകളിലെ സത്യപ്രതിജ്ഞ ബോക്സ് ടിക്ക് ചെയ്യുക.
                                  </p>
                                )}
                              </div>
                            )}

                          <div className="space-y-2">
                            <p className="text-[11px] font-semibold text-slate-500 text-center flex items-center justify-center gap-1">
                              <Lock className="w-3 h-3 text-amber-600 shrink-0" />
                              <span>ഒരിക്കൽ സമർപ്പിച്ചാൽ പിന്നീട് തിരുത്താൻ ഉസ്താദിന്റെ അനുമതി ആവശ്യമാണ്.</span>
                            </p>
                            <button
                              type="button"
                              disabled={tarSubmitting}
                              onClick={handleSubmitTarbiyahUnified}
                              className="w-full min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                            >
                              <SavingButtonContent
                                isSaving={tarSubmitting}
                                savingLabel="സേവ് ചെയ്ത് സമർപ്പിക്കുന്നു..."
                                idleLabel="സമർപ്പിച്ച് ലോക്ക് ചെയ്യുക (Submit & Lock)"
                                icon={<Lock className="w-4 h-4 shrink-0" />}
                              />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {calendarData.days.length > 1 && (
                  <div className="lg:col-span-5">
                    <ParentProgramCalendarPanel
                      cycle={tc as Partial<TarbiyahCycle>}
                      parentQuestions={parentTarbiyahQuestions}
                      allQuestions={tc.questions}
                      record={rec}
                      days={calendarData.days}
                      upcomingDays={calendarData.upcomingDays}
                      summary={calendarData.summary}
                      todayYmd={getLocalTodayYmd()}
                      isPublishedBySadar={isPublishedBySadar}
                      showTeacherMarks={showTeacherMarks}
                      showQuestionBreakdown={showQuestionBreakdown}
                      hidePoints={hidePoints}
                      isTodayStillOpen={!lockEval.isLocked && !todayDateLock.isLocked}
                      allowMissedPastEntry={allowMissedPastEntry}
                      unlockedTargetPeriodKey={
                        tc.unlockedParentStudentIds?.[activeChild.student.id]?.targetPeriodKey
                      }
                      onJumpToTodayEntry={() => {
                        setActiveTargetPeriodKeyOverride("");
                        setTarbiyahViewMode("edit");
                        setIsTarbiyahFocusMode(true);
                      }}
                      onEditUnlockedDay={(ymd) => {
                        requestOpenPastDate(ymd, { openFocus: true, editMode: true });
                      }}
                      onEnterMissedDay={(ymd) => {
                        requestOpenPastDate(ymd, { openFocus: true, editMode: true });
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Focus Swipe Deck Overlay (strictly filtered to open or already-submitted items) */}
              {isTarbiyahFocusMode && (() => {
                const focusVisibleItems = orderedItems.filter(
                  (item) => item.avail.isOpen || item.submittedCurrent
                );
                if (focusVisibleItems.length === 0) {
                  return (
                    <div
                      role="dialog"
                      aria-modal="true"
                      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
                      onClick={() => setIsTarbiyahFocusMode(false)}
                    >
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 text-center space-y-4"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                          <CheckCircle2 className="w-6 h-6" />
                        </div>
                        <p className="text-sm sm:text-base font-extrabold text-slate-900">
                          ഇന്ന് നൽകാൻ ചോദ്യങ്ങൾ ലഭ്യമല്ല.
                        </p>
                        <button
                          type="button"
                          onClick={() => setIsTarbiyahFocusMode(false)}
                          className="w-full min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer transition"
                        >
                          തിരികെ
                        </button>
                      </div>
                    </div>
                  );
                }
                return (
                  <ParentTarbiyahSwipeDeck
                    variant="focus"
                    resetKey={`${activeChild.student.id}::${tc.id || "c"}::${
                      activeTargetPeriodKeyOverride || "cur"
                    }`}
                    studentId={activeChild.student.id}
                    studentName={activeChild.student.name}
                    cycle={tc as Partial<TarbiyahCycle>}
                    record={rec}
                    curCad="daily"
                    catLabelMl="തർബിയ്യത്ത് വിലയിരുത്തൽ"
                    backdatedDateLabel={
                      activeTargetPeriodKeyOverride &&
                      /^\d{4}-\d{2}-\d{2}$/.test(activeTargetPeriodKeyOverride) &&
                      activeTargetPeriodKeyOverride < getLocalTodayYmd()
                        ? formatYmdWithWeekdayMl(activeTargetPeriodKeyOverride)
                        : undefined
                    }
                    todayDateLabel={formatYmdWithWeekdayMl(getLocalTodayYmd())}
                    fixedOpen={focusVisibleItems}
                    editableByQId={editableByQId}
                    tarScores={tarScores}
                  tarBonusChecked={tarBonusChecked}
                  tarChecklistSelections={tarChecklistSelections}
                  tarNamazDetails={tarNamazDetails}
                  questionCompletion={tarQuestionCompletion}
                  onNamazDetailChange={(q, detail) => {
                    if (!editableByQId[q.id]) return;
                    setTarNamazDetails((prev) => ({ ...prev, [q.id]: detail }));
                  }}
                  onQuestionCompletionChange={(qId, ok) =>
                    setTarQuestionCompletion((prev) => ({ ...prev, [qId]: ok }))
                  }
                  onChecklistChange={(q, keys, totalScore) => {
                    if (!editableByQId[q.id]) return;
                    setTarChecklistSelections((prev) => ({ ...prev, [q.id]: keys }));
                    setTarScores((prev) => ({ ...prev, [q.id]: totalScore }));
                    setTarQuestionCompletion((prev) => ({ ...prev, [q.id]: keys.length > 0 }));
                  }}
                  tarParentName={tarParentName}
                  setTarParentName={setTarParentName}
                  defaultParentNameFallback={activeChild.student.fatherName || "രക്ഷിതാവ്"}
                  tarDeclaration={tarDeclaration}
                  setTarDeclaration={setTarDeclaration}
                  isGamifiedTerm={isGamifiedTerm}
                  hidePoints={hidePoints}
                  catEarnedPts={Number(catEarnedPts.toFixed(2))}
                  catMaxPts={Number(catMaxPts.toFixed(2))}
                  tarSubmitting={tarSubmitting}
                  sfxMuted={gamifiedSfxMuted}
                  onToggleMute={toggleGamifiedMute}
                  hudBumpKey={gamifiedHudBumpKey}
                  onCloseFocus={() => setIsTarbiyahFocusMode(false)}
                  fireGamifiedWidgetFeedback={
                    isGamifiedTerm
                      ? (meta) => fireGamifiedWidgetFeedback(meta, hidePoints)
                      : undefined
                  }
                  onChangeScore={(q, val) => {
                    if (!editableByQId[q.id]) return;
                    setTarScores((prev) => ({ ...prev, [q.id]: val }));
                  }}
                  onToggleBonus={(q, next) => {
                    if (!editableByQId[q.id]) return;
                    setTarBonusChecked((prev) => ({ ...prev, [q.id]: next }));
                  }}
                  onSubmitCategory={handleSubmitTarbiyahUnified}
                  />
                );
              })()}
            </div>
          );
        })()}

        {/* ==================== TAB: PROFILE ==================== */}
        {activeTab === "profile" && (
          <div className="space-y-4 max-w-2xl mx-auto">
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-2xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3.5">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                    <span>പ്രൊഫൈലും സുരക്ഷയും</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeChild.student.classLevel} · ഡിവിഷൻ {activeChild.student.division} · Roll:{" "}
                    {activeChild.student.rollNo || "—"}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">വിദ്യാർത്ഥി:</span>
                  <span className="font-extrabold text-slate-900">{activeChild.student.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">ക്ലാസ്സ് & ഡിവിഷൻ:</span>
                  <span className="font-bold text-slate-800">
                    {activeChild.student.classLevel} · ഡിവിഷൻ {activeChild.student.division}
                  </span>
                </div>
                {activeChild.student.fatherName && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">രക്ഷിതാവിന്റെ പേര്:</span>
                    <span className="font-bold text-slate-800">{activeChild.student.fatherName}</span>
                  </div>
                )}
                {activeChild.student.phoneMasked && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">രജിസ്റ്റർ ചെയ്ത ഫോൺ:</span>
                    <span className="font-mono font-bold text-slate-800">
                      {activeChild.student.phoneMasked}
                    </span>
                  </div>
                )}
              </div>

              {Object.keys(linkedChildren).length > 1 && (
                <div className="space-y-2">
                  <p className="font-extrabold text-slate-700 text-xs">
                    ബന്ധിപ്പിച്ച സഹോദരങ്ങൾ ({Object.keys(linkedChildren).length}):
                  </p>
                  <div className="space-y-1.5">
                    {(Object.values(linkedChildren) as ScopedStudentPayload[]).map((child) => {
                      const isCur = child.student.id === activeChild.student.id;
                      return (
                        <button
                          key={child.student.id}
                          type="button"
                          onClick={() => setActiveChildId(child.student.id)}
                          className={`w-full min-h-[42px] px-3.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                            isCur
                              ? "bg-emerald-50 border-emerald-300 text-emerald-950 font-extrabold"
                              : "bg-white border-slate-200 text-slate-700 font-bold"
                          }`}
                        >
                          <span>
                            {child.student.name} ({child.student.classLevel} · {child.student.division})
                          </span>
                          {isCur && <Check className="w-4 h-4 text-emerald-700 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {classUsthad && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-extrabold text-emerald-950">ക്ലാസ്സ് ഉസ്താദ്: {classUsthad.name}</p>
                    {classUsthad.phone && (
                      <p className="text-emerald-800 font-mono">{classUsthad.phone}</p>
                    )}
                  </div>
                  {classUsthad.phone && normalizeWhatsAppPhone(classUsthad.phone) && (
                    <a
                      href={`https://wa.me/${normalizeWhatsAppPhone(classUsthad.phone)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 rounded-xl bg-emerald-600 text-white font-bold flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => openResetPinModal(activeChild.student.id)}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>PIN മാറ്റാൻ അപേക്ഷിക്കുക</span>
                </button>
                <button
                  type="button"
                  onClick={handleParentLogout}
                  className="min-h-[42px] px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>ലോഗൗട്ട്</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MOBILE BOTTOM NAV */}
      <div className="md:hidden fixed bottom-3 left-2.5 right-2.5 z-40">
        <nav className="bg-white/95 backdrop-blur-md border border-slate-200 shadow-2xl rounded-2xl px-1.5 py-1.5 flex items-center gap-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[44px] rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                  isActive
                    ? "flex-[1.8] px-3 bg-emerald-600 text-white font-extrabold gap-1.5"
                    : "flex-1 px-2 text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {isActive && <span className="text-[11px] whitespace-nowrap">{t.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* PAST TARBIYAH PICKER MODAL */}
      {isTarbiyahHistoryOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsTarbiyahHistoryOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900">മുൻകാല തർബിയ്യത്ത് പ്രോഗ്രാമുകൾ</h3>
              <button
                type="button"
                onClick={() => setIsTarbiyahHistoryOpen(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-[60vh] overflow-y-auto">
              {visibleTarbiyahCyclesList.map((cy) => {
                const cyHidePts =
                  evaluateTarbiyahResultPublished(cy as Partial<TarbiyahCycle>).showParentPoints === false;
                return (
                  <button
                    key={cy.id}
                    type="button"
                    onClick={() => {
                      if (cy.id) setSelectedTarbiyahCycleId(cy.id);
                      setIsTarbiyahHistoryOpen(false);
                    }}
                    className={`w-full p-3 rounded-2xl border text-left text-xs flex items-center justify-between cursor-pointer ${
                      cy.id === activeTarbiyahCycle?.id
                        ? "bg-emerald-50 border-emerald-400 text-emerald-950 font-extrabold"
                        : "bg-white border-slate-200 text-slate-700 font-bold"
                    }`}
                  >
                    <span>{cy.title}</span>
                    {!cyHidePts && (
                      <span className="tabular-nums text-[11px] text-slate-500">
                        {cy.record?.totalScore ?? 0}/{cy.record?.maxTotalScore ?? 0}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* COMPARE TERMS MODAL */}
      {isTarbiyahCompareOpen && publishedRecurringCycles.length >= 2 && (() => {
        const primary = activeTarbiyahCycle || publishedRecurringCycles[0];
        const base =
          publishedRecurringCycles.find((c) => c.id === compareBaseCycleId) ||
          publishedRecurringCycles[1];
        const diffPts = (primary.record?.totalScore ?? 0) - (base.record?.totalScore ?? 0);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setIsTarbiyahCompareOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">തർബിയ്യത്ത് പുരോഗതി താരതമ്യം</h3>
                <button
                  type="button"
                  onClick={() => setIsTarbiyahCompareOpen(false)}
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500 font-bold truncate">{base.title}</p>
                  <p className="text-lg font-black text-slate-900 tabular-nums mt-1">
                    {base.record?.totalScore ?? 0}/{base.record?.maxTotalScore ?? 0}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <p className="text-emerald-700 font-bold truncate">{primary.title}</p>
                  <p className="text-lg font-black text-emerald-950 tabular-nums mt-1">
                    {primary.record?.totalScore ?? 0}/{primary.record?.maxTotalScore ?? 0}
                  </p>
                </div>
              </div>
              <p className="text-xs font-bold text-center text-slate-700">
                വ്യത്യാസം:{" "}
                <span className={diffPts >= 0 ? "text-emerald-700" : "text-rose-600"}>
                  {diffPts >= 0 ? `+${diffPts}` : diffPts} പോയിന്റുകൾ
                </span>
              </p>
            </div>
          </div>
        );
      })()}

      {/* PIN RESET MODAL */}
      {isResetPinOpen && (() => {
        const targetStudentForReset =
          allRawStudents.find((s) => s.id === resetStudentId) || activeChild?.student;
        const existingResetRequest = targetStudentForReset?.pinResetRequest;
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">പുതിയ PIN-ന് അപേക്ഷിക്കുക</h3>
                  {targetStudentForReset && (
                    <p className="text-[11px] text-slate-500 font-bold">
                      {targetStudentForReset.name} ({targetStudentForReset.classLevel})
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsResetPinOpen(false)}
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Real-time status of submitted PIN reset request */}
              {existingResetRequest && existingResetRequest.status && (
                <div
                  className={`p-3 rounded-2xl border text-xs space-y-1.5 ${
                    existingResetRequest.status === "pending"
                      ? "bg-amber-50 border-amber-200 text-amber-950"
                      : existingResetRequest.status === "approved"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                      : "bg-rose-50 border-rose-200 text-rose-950"
                  }`}
                >
                  <div className="flex items-center justify-between font-extrabold">
                    <span className="flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 shrink-0" />
                      {existingResetRequest.status === "pending"
                        ? "അപേക്ഷ ഉസ്താദിന്റെ പരിഗണനയിലാണ്"
                        : existingResetRequest.status === "approved"
                        ? "പുതിയ PIN അംഗീകരിച്ചു"
                        : "PIN അപേക്ഷ നിരസിച്ചു"}
                    </span>
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        existingResetRequest.status === "pending"
                          ? "bg-amber-200/80 text-amber-900"
                          : existingResetRequest.status === "approved"
                          ? "bg-emerald-200/80 text-emerald-900"
                          : "bg-rose-200/80 text-rose-900"
                      }`}
                    >
                      {existingResetRequest.status === "pending"
                        ? "Pending"
                        : existingResetRequest.status === "approved"
                        ? "Approved"
                        : "Rejected"}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed opacity-90">
                    {existingResetRequest.status === "pending"
                      ? "നിങ്ങൾ ആവശ്യപ്പെട്ട പുതിയ PIN ക്ലാസ് ഉസ്താദ് അംഗീകരിക്കുന്നതോടെ ആക്റ്റീവ് ആകും. മാറ്റം വരുത്തണമെങ്കിൽ താഴെ പുതിയ PIN നൽകാം."
                      : existingResetRequest.status === "approved"
                      ? `നിങ്ങളുടെ പുതിയ PIN ഉസ്താദ് (${existingResetRequest.reviewedBy || "ഉസ്താദ്"}) അംഗീകരിച്ചിട്ടുണ്ട്. ഇനി മുതൽ ഈ PIN ഉപയോഗിച്ച് പ്രവേശിക്കാം (പഴയ DOB പ്രവർത്തിക്കില്ല).`
                      : "മുൻപത്തെ PIN മാറ്റൽ അപേക്ഷ നിരസിക്കപ്പെട്ടു. പുതിയ PIN നൽകി വീണ്ടും അപേക്ഷ സമർപ്പിക്കാം."}
                  </p>
                </div>
              )}

              {resetConfirmStep ? (
                <div className="space-y-3 text-center py-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <p className="text-sm font-extrabold text-slate-900">അപേക്ഷ സമർപ്പിച്ചു!</p>
                  <p className="text-xs text-slate-600">
                    ക്ലാസ് ഉസ്താദ് അംഗീകരിച്ചാൽ പുതിയ PIN ഉപയോഗിച്ച് പ്രവേശിക്കാം.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsResetPinOpen(false)}
                    className="w-full min-h-[42px] rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                  >
                    അടയ്ക്കുക
                  </button>
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">പുതിയ PIN (4-8 അക്കങ്ങൾ)</label>
                    <input
                      type="text"
                      value={resetNewPin}
                      onChange={(e) => setResetNewPin(e.target.value)}
                      placeholder="ഉദാ: 4589"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">വീണ്ടും നൽകുക</label>
                    <input
                      type="text"
                      value={resetConfirmPin}
                      onChange={(e) => setResetConfirmPin(e.target.value)}
                      placeholder="വീണ്ടും നൽകുക"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                  {resetError && <p className="text-rose-600 font-bold">{resetError}</p>}
                  <button
                    type="button"
                    disabled={isResettingPin}
                    onClick={() => void handleConfirmPinReset()}
                    className="w-full min-h-[44px] rounded-xl bg-emerald-600 text-white font-extrabold cursor-pointer"
                  >
                    {isResettingPin ? "സമർപ്പിക്കുന്നു..." : "അപേക്ഷ അയക്കുക"}
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* SUBMISSION RECEIPT MODAL */}
      {submissionReceipt && (() => {
        const handleCloseSubmissionReceipt = () => {
          if (submissionReceipt.status === "submitting") return;
          const shouldCelebrate = !submissionReceipt.hidePoints;
          if (submissionReceipt.items.length > 0 && submissionReceipt.studentId && submissionReceipt.cycleId) {
            setLastVictorySnapshot({
              studentId: submissionReceipt.studentId,
              cycleId: submissionReceipt.cycleId,
              snapshot: {
                periodKey: submissionReceipt.periodKey,
                periodLabelMl: submissionReceipt.periodLabelMl,
                submittedAtIso: submissionReceipt.submittedAtIso,
                earnedPoints: submissionReceipt.earnedPoints,
                maxPoints: submissionReceipt.maxPoints,
                items: submissionReceipt.items,
              },
            });
          }
          setSubmissionReceipt(null);
          setTarbiyahViewMode("dashboard");
          if (shouldCelebrate) {
            setVictoryCelebrateNonce((n) => n + 1);
          }
        };
        return (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={handleCloseSubmissionReceipt}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden p-5 sm:p-6 space-y-4 max-h-[90vh] flex flex-col"
          >
            {submissionReceipt.status === "submitting" ? (
              <div className="py-10 px-4 flex flex-col items-center justify-center text-center space-y-4">
                <div className="relative w-20 h-20 flex items-center justify-center">
                  <span className="absolute inset-0 rounded-full bg-emerald-100 animate-ping opacity-60" />
                  <div className="relative w-16 h-16 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-lg">
                    <Loader2 className="w-8 h-8 animate-spin" />
                  </div>
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-extrabold text-slate-900">
                    സമർപ്പിക്കുന്നു...
                  </h3>
                  <p className="text-xs font-semibold text-slate-500">
                    {submissionReceipt.studentName} · {submissionReceipt.periodLabelMl}
                  </p>
                  <p className="text-[11px] text-emerald-700 font-bold pt-1">
                    തർബിയ്യത്ത് വിവരങ്ങൾ സുരക്ഷിതമായി സേവ് ചെയ്യുന്നു...
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Animated Success Header */}
                <div className="flex flex-col items-center text-center space-y-2 pb-3 border-b border-slate-100 relative">
                  <button
                    type="button"
                    onClick={handleCloseSubmissionReceipt}
                    className="absolute right-0 top-0 min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                    aria-label="അടയ്ക്കുക"
                  >
                    <X className="w-5 h-5" />
                  </button>

                  <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center animate-tarbiyah-pop shadow-xs">
                    <svg
                      viewBox="0 0 64 64"
                      className="w-12 h-12 text-emerald-600"
                      fill="none"
                      aria-hidden="true"
                    >
                      <circle
                        cx="32"
                        cy="32"
                        r="26"
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeLinecap="round"
                        className="animate-tarbiyah-circle"
                      />
                      <path
                        d="M20 33 L28.5 41.5 L45 24"
                        stroke="currentColor"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="animate-tarbiyah-check"
                      />
                    </svg>
                  </div>

                  <div className="space-y-0.5">
                    <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                      തർബിയ്യത്ത് വിജയകരമായി സമർപ്പിച്ചു!
                    </h3>
                    <p className="text-xs text-slate-500 font-semibold">
                      {submissionReceipt.studentName} · {submissionReceipt.classLevel}
                    </p>
                  </div>
                </div>

                {/* Meta Details with Date + Time + Seconds */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">പ്രോഗ്രാം:</span>
                    <span className="font-extrabold text-slate-900 text-right">{submissionReceipt.cycleTitle}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">തീയതി / സമയം:</span>
                    <span className="font-bold text-slate-800 text-right">
                      {submissionReceipt.periodLabelMl}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">സമർപ്പിച്ച സമയം:</span>
                    <span className="font-mono font-extrabold text-slate-900 tabular-nums text-right">
                      {formatReceiptDateTimeWithSeconds(submissionReceipt.submittedAtIso)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">രേഖപ്പെടുത്തിയത്:</span>
                    <span className="font-bold text-slate-800 text-right">{submissionReceipt.evaluatorName}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">സ്റ്റാറ്റസ്:</span>
                    <span
                      className={`font-extrabold text-right ${
                        submissionReceipt.syncStatus === "synced"
                          ? "text-emerald-700"
                          : "text-amber-700"
                      }`}
                    >
                      {submissionReceipt.syncStatus === "synced"
                        ? "സെർവറിലേക്ക് സമർപ്പിച്ചു ✓"
                        : "ഫോണിൽ സേവ് ചെയ്തു (Pending Sync)"}
                    </span>
                  </div>
                  {!submissionReceipt.hidePoints && (
                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60">
                      <span className="text-slate-700 font-bold">ആകെ സ്കോർ:</span>
                      <span className="font-mono font-black text-sm text-emerald-700 tabular-nums">
                        {submissionReceipt.earnedPoints} / {submissionReceipt.maxPoints} pt
                      </span>
                    </div>
                  )}
                </div>

                {/* Questions Breakdown */}
                <div className="flex-1 overflow-y-auto space-y-1.5 max-h-40 border border-slate-100 rounded-2xl p-2.5 divide-y divide-slate-100 text-xs">
                  {submissionReceipt.items.map((item, idx) => (
                    <div key={idx} className="pt-1.5 first:pt-0 flex items-center justify-between gap-2">
                      <span className="text-slate-800 font-semibold truncate min-w-0">
                        {idx + 1}. {item.titleMl}
                      </span>
                      {submissionReceipt.hidePoints ? (
                        <span className="font-bold text-emerald-700 shrink-0">
                          രേഖപ്പെടുത്തി ✓
                        </span>
                      ) : (
                        <span className="font-mono font-bold text-emerald-700 tabular-nums shrink-0">
                          {Number((item.score + item.bonusEarned).toFixed(2))} / {Number((item.max + (item.bonusMax || 0)).toFixed(2))} pt
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {/* Next Opening Countdown Preview */}
                {submissionReceipt.nextOpeningTargetIso && (
                  <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-emerald-950">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>അടുത്ത എൻട്രി തുറക്കാൻ ബാക്കി സമയം:</span>
                      </span>
                      {submissionReceipt.nextOpeningLabelMl && (
                        <span className="text-[11px] font-bold text-emerald-700">
                          {submissionReceipt.nextOpeningLabelMl}
                        </span>
                      )}
                    </div>
                    <LiveCountdownTimer
                      target={submissionReceipt.nextOpeningTargetIso}
                      variant="compact"
                      tone="emerald"
                      expiredLabel="ഇപ്പോൾ തുറന്നു"
                    />
                  </div>
                )}

                {/* Close Only Button */}
                <button
                  type="button"
                  onClick={handleCloseSubmissionReceipt}
                  className="w-full min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition shadow-2xs"
                >
                  <span>{submissionReceipt.hidePoints ? "അടയ്ക്കുക" : "അടച്ച് പോയിന്റ് വിവരങ്ങൾ കാണുക"}</span>
                </button>
              </>
            )}
          </div>
        </div>
        );
      })()}

      <ConfirmModal
        isOpen={Boolean(confirmOptions)}
        options={confirmOptions}
        onClose={() => setConfirmOptions(null)}
        lang="ml"
      />
    </div>
  );
}

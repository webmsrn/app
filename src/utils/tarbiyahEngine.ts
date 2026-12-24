import {
  CentralUsthad,
  ExamTermType,
  MadrasaExamResult,
  Student,
  StudentPinSourceType,
  StudentTarbiyahRecord,
  TarbiyahAnswerType,
  TarbiyahCadenceBucketKey,
  TarbiyahCycle,
  TarbiyahLifecycleStatus,
  TarbiyahQuestion,
  TombstoneEntry,
  computeTarbiyahQuestionMaxPoints,
  evaluateTarbiyahPortalVisibility,
  evaluateTarbiyahResultPublished,
  hasTarbiyahParentCompleted,
  hasTarbiyahTeacherCompleted,
  hasTarbiyahTeacherProgress,
  isClassApplicableToTarbiyahCycle,
  isTarbiyahParentQuestion,
  isTarbiyahTeacherQuestion,
  normalizeTarbiyahClassName,
  recalculateStudentTarbiyahRecord,
} from "../types";
import { parseDeadlineTimestampMs } from "./deadlineTime";
import { calculateStudentOverallResult, getLocalMadrasaResults } from "./resultUtils";
import {
  ALL_TARBIYAH_CADENCE_BUCKETS,
  TarbiyahAvailabilityEvalOptions,
  doesPeriodKeyMatchBucket,
  evaluateSideActivePeriodCompletion,
  evaluateTarbiyahQuestionAvailability,
  getQuestionCadenceBucket,
  hasPendingQuestionsInActivePeriod,
  isCustomIntervalBucket,
  isPeriodicBucket,
  resolveActivePeriodKeyForQuestion,
} from "./tarbiyahCadence";
import { compareStudentsByRollAndName } from "./whatsappReminder";
import { formatUsthadAssignmentsSummary, getUsthadAssignedCohorts } from "./centralHubSync";

export const DEFAULT_CYCLE_NAMES = [
  "1-ആം മാസം (റബീഉൽ അവ്വൽ മൂല്യനിർണ്ണയം)",
  "2-ആം മാസം (റബീഉൽ ആഖിർ മൂല്യനിർണ്ണയം)",
  "3-ആം മാസം (ജമാദുൽ അവ്വൽ മൂല്യനിർണ്ണയം)",
  "4-ആം മാസം (ജമാദുൽ ആഖിർ മൂല്യനിർണ്ണയം)",
  "5-ആം മാസം (റജബ് മൂല്യനിർണ്ണയം)",
  "6-ആം മാസം (ശഅ്ബാൻ മൂല്യനിർണ്ണയം)",
  "7-ആം മാസം (റമളാൻ മൂല്യനിർണ്ണയം)",
  "8-ആം മാസം (ശവ്വൽ മൂല്യനിർണ്ണയം)",
  "9-ആം മാസം (ദുൽഖഅ്ദ മൂല്യനിർണ്ണയം)",
  "10-ആം മാസം (ദുൽഹിജ്ജ മൂല്യനിർണ്ണയം)",
  "11-ആം മാസം (മുഹറം മൂല്യനിർണ്ണയം)",
  "12-ആം മാസം (സഫർ മൂല്യനിർണ്ണയം)",
];

export const DEFAULT_TARBIYAH_QUESTIONS: TarbiyahQuestion[] = [
  {
    id: "p_wudu",
    title: "Night Wudu",
    titleMl: "രാത്രി വുളൂഅ് ചെയ്ത് ഉറങ്ങൽ",
    descriptionMl: "ഉറങ്ങുന്നതിന് തൊട്ടുമുമ്പ് വുളൂഅ് ചെയ്യുന്ന ശീലമുണ്ടോ?",
    target: "parent",
    answerType: "stars",
    cadence: "term",
    maxPoints: 5,
    category: "worship",
    order: 1,
    enabled: true,
  },
  {
    id: "p_brush",
    title: "Night Brushing",
    titleMl: "രാത്രി ബ്രഷ് ചെയ്യൽ (പല്ല് തേക്കൽ)",
    descriptionMl: "ഭക്ഷണശേഷവും ഉറങ്ങുന്നതിന് മുമ്പും കൃത്യമായി പല്ല് തേക്കുന്നുണ്ടോ?",
    target: "parent",
    answerType: "stars",
    cadence: "term",
    maxPoints: 5,
    category: "habits",
    order: 2,
    enabled: true,
  },
  {
    id: "p_dhikr",
    title: "Bedtime Dhikr & Dua",
    titleMl: "ഉറങ്ങുമ്പോൾ ഉള്ള ദിക്റും ദുആയും",
    descriptionMl: "ഉറക്കത്തിന്റെ ദുആയും ആയത്തുൽ കുർസിയ്യും സൂറത്തുകളും ഓതാറുണ്ടോ?",
    target: "parent",
    answerType: "stars",
    cadence: "term",
    maxPoints: 5,
    category: "worship",
    order: 3,
    enabled: true,
  },
  {
    id: "p_obedience",
    title: "Obedience at Home",
    titleMl: "രക്ഷിതാക്കളോടുള്ള അനുസരണവും ആദരവും",
    descriptionMl: "മാതാപിതാക്കളുടെ വാക്ക് അനുസരിക്കുകയും ബഹുമാനത്തോടെ പെരുമാറുകയും ചെയ്യുന്നുണ്ടോ?",
    target: "parent",
    answerType: "stars",
    cadence: "term",
    maxPoints: 5,
    category: "discipline",
    order: 4,
    enabled: true,
  },
  {
    id: "p_etiquette",
    title: "Islamic Etiquettes",
    titleMl: "ആചാരനിഷ്ഠയും സദാചാരവും",
    descriptionMl: "ഭക്ഷണ മര്യാദ, സലാം പറയൽ, വലിയവരോടുള്ള ബഹുമാനം എന്നിവ പാലിക്കുന്നുണ്ടോ?",
    target: "parent",
    answerType: "stars",
    cadence: "term",
    maxPoints: 5,
    category: "habits",
    order: 5,
    enabled: true,
  },
  {
    id: "p_namaz",
    title: "5 Waqt Daily Namaz",
    titleMl: "5 വക്ത് നിസ്കാരം (പ്രതിദിന നിസ്കാരം)",
    descriptionMl: "ദിവസേനയുള്ള അഞ്ച് നേരത്തെ നിസ്കാരങ്ങളുടെ നിഷ്ഠ",
    target: "parent",
    answerType: "namaz_options",
    cadence: "daily",
    maxPoints: 10,
    namazConfig: {
      mode: "five_waqt",
      fardPoints: { jamaath: 2, adaa: 1.5, qaza: 1, missed: 0 },
      rawatibPoints: 1,
      rawatibWaqtConfig: { subh: true, dhuhrBefore: true, dhuhrAfter: true, asr: false, maghrib: true, isha: true },
      extraWaqtItems: [],
    },
    options: [
      { label: "jamaath", labelMl: "ജമാഅത്തായി പള്ളിയിൽ", points: 10 },
      { label: "adaa", labelMl: "കൃത്യസമയത്ത് അദാആയി", points: 7.5 },
      { label: "qaza", labelMl: "ഖളാആയി നിസ്കരിച്ചു", points: 5 },
      { label: "missed", labelMl: "ഉപേക്ഷിച്ചു / നിർവ്വഹിച്ചില്ല", points: 0 },
    ],
    category: "worship",
    order: 6,
    enabled: true,
  },
  {
    id: "u_study",
    title: "Studies & Lesson Preparation",
    titleMl: "പഠനവും പാഠം ഒരുക്കലും",
    descriptionMl: "ദിവസേനയുള്ള പാഠഭാഗങ്ങൾ കൃത്യമായി പഠിച്ചും എഴുതിയും വരുന്നുണ്ടോ?",
    target: "teacher",
    answerType: "stars",
    cadence: "term",
    maxPoints: 5,
    category: "academics",
    order: 7,
    enabled: true,
  },
  {
    id: "u_behavior",
    title: "Behavior in Madrasa",
    titleMl: "മദ്റസയിലെ പെരുമാറ്റം & സ്വഭാവശുദ്ധി",
    descriptionMl: "കൂട്ടുകാരോടും അധ്യാപകരോടും മാന്യമായ പെരുമാറ്റമാണോ?",
    target: "teacher",
    answerType: "stars",
    cadence: "term",
    maxPoints: 5,
    category: "discipline",
    order: 8,
    enabled: true,
  },
  {
    id: "u_obedience",
    title: "Obedience to Usthad",
    titleMl: "ഉസ്താദുമാരോടുള്ള അനുസരണ",
    descriptionMl: "അധ്യാപകരുടെ നിർദ്ദേശങ്ങൾ അനുസരിക്കുകയും ആദരിക്കുകയും ചെയ്യുന്നുണ്ടോ?",
    target: "teacher",
    answerType: "stars",
    cadence: "term",
    maxPoints: 5,
    category: "discipline",
    order: 9,
    enabled: true,
  },
  {
    id: "u_punctuality",
    title: "Punctuality",
    titleMl: "കൃത്യനിഷ്ഠ (സമയപാലനം)",
    descriptionMl: "മദ്റസയിൽ കൃത്യസമയത്ത് എത്തുകയും വരികളിൽ നിൽക്കുകയും ചെയ്യുന്നുണ്ടോ?",
    target: "teacher",
    answerType: "stars",
    cadence: "term",
    maxPoints: 5,
    category: "discipline",
    order: 10,
    enabled: true,
  },
  {
    id: "u_attendance",
    title: "Attendance & Presence",
    titleMl: "ഹാജർ നില (അറ്റൻഡൻസ്)",
    descriptionMl: "കാരണമില്ലാതെ അവധിയെടുക്കാതെ കൃത്യമായി മദ്റസയിൽ ഹാജരാകുന്നുണ്ടോ?",
    target: "teacher",
    answerType: "stars",
    cadence: "term",
    maxPoints: 5,
    category: "discipline",
    order: 11,
    enabled: true,
  },
  {
    id: "u_uniform",
    title: "Dress & Hygiene",
    titleMl: "വേഷം, തൊപ്പി, വസ്ത്രശുചിത്വം",
    descriptionMl: "നിശ്ചിത വസ്ത്രധാരണം, തൊപ്പി, ശരീര ശുചിത്വം എന്നിവ പാലിക്കുന്നുണ്ടോ?",
    target: "teacher",
    answerType: "stars",
    cadence: "term",
    maxPoints: 5,
    category: "habits",
    order: 12,
    enabled: true,
  },
];

export function generateTarbiyahCycleId(canonicalMadrasaId: string, academicYear: string): string {
  const cleanM = (canonicalMadrasaId || "default").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60);
  const cleanY = (academicYear || "year").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 20);
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${cleanM}__t2_${cleanY}_${ts}_${rand}`;
}

export function cloneTarbiyahQuestions(questions: TarbiyahQuestion[]): TarbiyahQuestion[] {
  return (questions || []).map((q, idx) => {
    const dailyTime = q.dailyTimeBySide
      ? {
          ...(q.dailyTimeBySide.parent?.startTime || q.dailyTimeBySide.parent?.endTime
            ? { parent: { ...q.dailyTimeBySide.parent } }
            : {}),
          ...(q.dailyTimeBySide.teacher?.startTime || q.dailyTimeBySide.teacher?.endTime
            ? { teacher: { ...q.dailyTimeBySide.teacher } }
            : {}),
        }
      : undefined;
    const hasDailyTime = Boolean(dailyTime && (dailyTime.parent || dailyTime.teacher));
    const cloned: TarbiyahQuestion = {
      ...q,
      order: idx + 1,
    };
    if (q.options) cloned.options = q.options.map((o) => ({ ...o }));
    if (q.quickPresets) cloned.quickPresets = [...q.quickPresets];
    if (q.tierLabels) cloned.tierLabels = [...q.tierLabels];
    if (q.bonusConfig) cloned.bonusConfig = { ...q.bonusConfig };
    if (q.namazConfig) {
      cloned.namazConfig = {
        ...q.namazConfig,
        ...(q.namazConfig.simplePoints ? { simplePoints: { ...q.namazConfig.simplePoints } } : {}),
        ...(q.namazConfig.fardPoints ? { fardPoints: { ...q.namazConfig.fardPoints } } : {}),
        ...(q.namazConfig.simpleRawatibWaqts ? { simpleRawatibWaqts: { ...q.namazConfig.simpleRawatibWaqts } } : {}),
        ...(q.namazConfig.rawatibWaqtConfig ? { rawatibWaqtConfig: { ...q.namazConfig.rawatibWaqtConfig } } : {}),
        ...(Array.isArray(q.namazConfig.extraWaqtItems)
          ? {
              extraWaqtItems: q.namazConfig.extraWaqtItems.map((it) => ({
                ...it,
                waqts: Array.isArray(it.waqts) ? [...it.waqts] : [],
              })),
            }
          : {}),
      };
    }
    if (hasDailyTime && dailyTime) cloned.dailyTimeBySide = dailyTime;
    if (q.specialWindow) {
      const sw = q.specialWindow;
      const clonedBySide = sw.bySide
        ? {
            ...(sw.bySide.parent?.startAt || sw.bySide.parent?.endAt
              ? { parent: { ...sw.bySide.parent } }
              : {}),
            ...(sw.bySide.teacher?.startAt || sw.bySide.teacher?.endAt
              ? { teacher: { ...sw.bySide.teacher } }
              : {}),
          }
        : undefined;
      cloned.specialWindow = {
        ...(sw.enabled !== undefined ? { enabled: sw.enabled } : {}),
        ...(sw.labelMl ? { labelMl: sw.labelMl } : {}),
        ...(sw.startAt ? { startAt: sw.startAt } : {}),
        ...(sw.endAt ? { endAt: sw.endAt } : {}),
        ...(clonedBySide && (clonedBySide.parent || clonedBySide.teacher)
          ? { bySide: clonedBySide }
          : {}),
      };
    }
    return cloned;
  });
}

export function createQuestionDefaultsForType(answerType: TarbiyahAnswerType): Partial<TarbiyahQuestion> {
  if (answerType === "namaz_options") {
    return {
      answerType,
      cadence: "daily",
      maxPoints: 15,
      namazConfig: {
        mode: "five_waqt_rawatib",
        simplePoints: { yes: 10, no: 0 },
        fardPoints: { jamaath: 2, adaa: 1.5, qaza: 1, missed: 0 },
        rawatibStyle: "simple_binary",
        rawatibPoints: 1,
        simpleRawatibWaqts: { subh: true, dhuhr: true, asr: true, maghrib: true, isha: true },
        rawatibWaqtConfig: { subh: true, dhuhrBefore: true, dhuhrAfter: true, asr: false, maghrib: true, isha: true },
        extraWaqtItems: [],
      },
      options: [
        { label: "yes", labelMl: "നിസ്കരിച്ചു", points: 10 },
        { label: "no", labelMl: "ഇല്ല", points: 0 },
      ],
    };
  }
  if (answerType === "yes_no") {
    return {
      answerType,
      maxPoints: 5,
      options: [
        { label: "yes", labelMl: "✓ ഉണ്ട്", points: 5 },
        { label: "partial", labelMl: "ഭാഗികം", points: 3 },
        { label: "no", labelMl: "✕ ഇല്ല", points: 0 },
      ],
    };
  }
  if (answerType === "grade_pills") {
    return {
      answerType,
      maxPoints: 10,
      options: [
        { label: "A+", labelMl: "A+", points: 10 },
        { label: "A", labelMl: "A", points: 8 },
        { label: "B", labelMl: "B", points: 6 },
        { label: "C", labelMl: "C", points: 4 },
        { label: "D", labelMl: "D", points: 2 },
      ],
    };
  }
  if (answerType === "mcq_points") {
    return {
      answerType,
      maxPoints: 10,
      options: [
        { label: "opt1", labelMl: "മികച്ച പ്രകടനം", points: 10 },
        { label: "opt2", labelMl: "തൃപ്തികരം", points: 6 },
        { label: "opt3", labelMl: "ശ്രദ്ധിക്കേണ്ടതുണ്ട്", points: 2 },
      ],
    };
  }
  if (answerType === "checklist_points") {
    return {
      answerType,
      maxPoints: 10,
      options: [
        { label: "chk1", labelMl: "കൃത്യമായി ചെയ്തു", points: 4 },
        { label: "chk2", labelMl: "നല്ല ശ്രദ്ധ കാണിച്ചു", points: 3 },
        { label: "chk3", labelMl: "സ്വയം താൽപ്പര്യമെടുത്തു", points: 3 },
      ],
    };
  }
  if (answerType === "slider") {
    return {
      answerType,
      maxPoints: 10,
      stepSize: 1,
      tierLabels: ["ശ്രദ്ധിക്കണം", "ശരാശരി", "നല്ലത്", "വളരെ നല്ലത്", "അത്യുത്തമം"],
    };
  }
  if (answerType === "numeric") {
    return {
      answerType,
      maxPoints: 20,
      stepSize: 1,
      quickPresets: [0, 5, 10, 15, 20],
    };
  }
  return {
    answerType: "stars",
    starCount: 5,
    maxPoints: 5,
  };
}

export function createBlankTarbiyahCycle(params: {
  madrasaId: string;
  madrasaName: string;
  academicYear: string;
  title?: string;
  frequency?: string;
  startDate?: string;
  endDate?: string;
  teacherStartDate?: string;
  parentStartDate?: string;
  teacherDeadline?: string;
  parentDeadline?: string;
  applicableClasses?: string[] | "ALL";
  parentPinSource?: StudentPinSourceType;
  parentSecurityEnabled?: boolean;
  portalVisibilityMode?: "immediate" | "scheduled" | "hidden";
  visibleFrom?: string;
  visibleUntil?: string;
  questions?: TarbiyahQuestion[];
  sortOrder?: number;
  status?: TarbiyahLifecycleStatus;
  uiStyle?: "classic" | "gamified";
}): TarbiyahCycle {
  const now = new Date();
  const startDt = params.startDate || now.toISOString().split("T")[0];
  const plus30 = new Date(now.getTime() + 30 * 86400000).toISOString().split("T")[0];
  const endDt = params.endDate || plus30;
  const sortOrder = params.sortOrder ?? 1;
  const nowIso = now.toISOString();

  return {
    id: generateTarbiyahCycleId(params.madrasaId, params.academicYear),
    schemaVersion: 2,
    madrasaId: params.madrasaId,
    madrasaName: params.madrasaName,
    academicYear: params.academicYear,
    sortOrder,
    cycleNumber: sortOrder,
    status: params.status || "active",
    uiStyle: params.uiStyle === "gamified" ? "gamified" : "classic",
    title: (params.title || "").trim() || `തർബിയ്യത്ത് പ്രോഗ്രാം ${sortOrder}`,
    frequency: params.frequency || "term_based",
    repeatRule: false,
    startDate: startDt,
    endDate: endDt,
    teacherStartDate: params.teacherStartDate || startDt,
    parentStartDate: params.parentStartDate || startDt,
    teacherDeadline: params.teacherDeadline || endDt,
    parentDeadline: params.parentDeadline || endDt,
    isParentWindowOpen: true,
    isTeacherWindowOpen: true,
    isPublishedBySadar: false,
    isArchived: params.status === "archived",
    allowParentEditBeforeDeadline: false,
    allowUsthadParentUnlock: false,
    applicableClasses: params.applicableClasses ?? "ALL",
    portalVisibility: {
      mode: params.portalVisibilityMode || "immediate",
      visibleFrom: params.visibleFrom,
      visibleUntil: params.visibleUntil,
      showUpcomingCountdown: true,
    },
    cadenceSchedules: {
      daily: { enabled: true },
      weekly: { enabled: true },
      term: { enabled: true },
    },
    resultPublishConfig: {
      mode: "manual",
      showParentPoints: true,
      showTeacherMarks: true,
      showRank: true,
      showRemarks: true,
      showQuestionBreakdown: true,
    },
    publishHistory: [],
    classParentOverrides: {},
    unlockedParentStudentIds: {},
    includeExamMarksInBestStudent: false,
    teamSpiritEnabled: false,
    parentSecurityEnabled: params.parentSecurityEnabled ?? true,
    parentPinSource: params.parentPinSource || "dob",
    questions: cloneTarbiyahQuestions(
      params.questions && params.questions.length > 0 ? params.questions : DEFAULT_TARBIYAH_QUESTIONS
    ),
    records: {},
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function deriveCycleLifecycleStatus(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  nowMs: number = Date.now()
): "archived" | "draft" | "scheduled" | "active" {
  if (!cycle) return "draft";
  if (cycle.isArchived || cycle.status === "archived") return "archived";
  if (cycle.status === "draft") return "draft";
  const visEval = evaluateTarbiyahPortalVisibility(cycle, nowMs);
  if (visEval.status === "upcoming") {
    return "scheduled";
  }
  if (cycle.status === "scheduled" && cycle.portalVisibility?.mode === "scheduled") {
    const fromMs = cycle.portalVisibility?.visibleFrom
      ? parseDeadlineTimestampMs(cycle.portalVisibility.visibleFrom)
      : null;
    if (fromMs !== null && nowMs < fromMs) return "scheduled";
  }
  return "active";
}

export function computeCycleMaxPoints(questions?: TarbiyahQuestion[] | null): {
  parentMax: number;
  teacherMax: number;
  totalMax: number;
  parentCount: number;
  teacherCount: number;
} {
  const qs = (Array.isArray(questions) ? questions : []).filter((q) => q && q.enabled !== false);
  let parentMax = 0;
  let teacherMax = 0;
  let parentCount = 0;
  let teacherCount = 0;
  qs.forEach((q) => {
    const qMax = computeTarbiyahQuestionMaxPoints(q) + (q.bonusConfig?.enabled ? Number(q.bonusConfig.points) || 0 : 0);
    if (isTarbiyahParentQuestion(q)) {
      parentMax += qMax;
      parentCount++;
    }
    if (isTarbiyahTeacherQuestion(q)) {
      teacherMax += qMax;
      teacherCount++;
    }
  });
  return {
    parentMax,
    teacherMax,
    totalMax: parentMax + teacherMax,
    parentCount,
    teacherCount,
  };
}

export function computeCycleOverviewStats(
  cycle: TarbiyahCycle,
  students: Student[]
): {
  applicableStudents: Student[];
  totalStudents: number;
  parentCompleted: number;
  teacherCompleted: number;
  bothCompleted: number;
  completionPct: number;
} {
  const activeStudents = (students || []).filter(
    (s) => s && s.isActive !== false && isClassApplicableToTarbiyahCycle(cycle, s.classLevel)
  );
  const qs = cycle.questions || [];
  let parentCompleted = 0;
  let teacherCompleted = 0;
  let bothCompleted = 0;

  activeStudents.forEach((st) => {
    const cls = normalizeTarbiyahClassName(st.classLevel);
    const rec = cycle.records?.[cls]?.[st.id] || cycle.records?.[st.classLevel]?.[st.id];
    const pDone = hasTarbiyahParentCompleted(rec);
    const tDone = hasTarbiyahTeacherCompleted(rec, qs);
    if (pDone) parentCompleted++;
    if (tDone) teacherCompleted++;
    if (pDone && tDone) bothCompleted++;
  });

  const totalStudents = activeStudents.length;
  const completionPct =
    totalStudents > 0
      ? Math.round(((parentCompleted + teacherCompleted) / (totalStudents * 2)) * 100)
      : 0;

  return {
    applicableStudents: activeStudents,
    totalStudents,
    parentCompleted,
    teacherCompleted,
    bothCompleted,
    completionPct,
  };
}

export interface ClassDivisionProgressRow {
  key: string;
  classLevel: string;
  division: string;
  label: string;
  students: Student[];
  totalStudents: number;
  pendingParents: Student[];
  completedParentsCount: number;
  pendingUsthads: Student[];
  completedUsthadsCount: number;
  bothCompletedCount: number;
  parentPct: number;
  usthadPct: number;
  pendingParentBuckets: TarbiyahCadenceBucketKey[];
  pendingTeacherBuckets: TarbiyahCadenceBucketKey[];
  pendingParentBucketsByStudentId: Record<string, TarbiyahCadenceBucketKey[]>;
  pendingTeacherBucketsByStudentId: Record<string, TarbiyahCadenceBucketKey[]>;
}

export function computeClassProgressMatrix(
  cycle: TarbiyahCycle,
  students: Student[],
  evalMs: number = Date.now(),
  evalOptions?: TarbiyahAvailabilityEvalOptions,
  cadenceScope: "all" | "daily_only" = "all"
): ClassDivisionProgressRow[] {
  const active = (students || []).filter(
    (s) => s && s.isActive !== false && isClassApplicableToTarbiyahCycle(cycle, s.classLevel)
  );
  const groups = new Map<string, { classLevel: string; division: string; students: Student[] }>();

  active.forEach((st) => {
    const cls = normalizeTarbiyahClassName(st.classLevel);
    const div = String(st.division || "A").trim().toUpperCase() || "A";
    const key = `${cls}::${div}`;
    const existing = groups.get(key);
    if (existing) existing.students.push(st);
    else groups.set(key, { classLevel: cls, division: div, students: [st] });
  });

  const allQs = cycle.questions || [];
  const isDailyOnly = cadenceScope === "daily_only";
  const qs = isDailyOnly
    ? allQs.filter((q) => q && q.enabled !== false && getQuestionCadenceBucket(q) === "daily")
    : allQs;
  const targetYmd = evalOptions?.targetPeriodKeyOverride;
  const isHolidaySkipped = Boolean(
    isDailyOnly &&
      targetYmd &&
      cycle.cadenceSchedules?.daily?.skippedDates?.includes(targetYmd)
  );
  const rows: ClassDivisionProgressRow[] = [];

  groups.forEach((grp, key) => {
    grp.students.sort(compareStudentsByRollAndName);
    const pendingParents: Student[] = [];
    const pendingUsthads: Student[] = [];
    const pendingParentBucketsSet = new Set<TarbiyahCadenceBucketKey>();
    const pendingTeacherBucketsSet = new Set<TarbiyahCadenceBucketKey>();
    const pendingParentBucketsByStudentId: Record<string, TarbiyahCadenceBucketKey[]> = {};
    const pendingTeacherBucketsByStudentId: Record<string, TarbiyahCadenceBucketKey[]> = {};
    let completedParentsCount = 0;
    let completedUsthadsCount = 0;
    let bothCompletedCount = 0;

    grp.students.forEach((st) => {
      if (isDailyOnly && (qs.length === 0 || isHolidaySkipped)) {
        return;
      }
      const rec = cycle.records?.[grp.classLevel]?.[st.id] || cycle.records?.[st.classLevel]?.[st.id];
      const pEval = evaluateSideActivePeriodCompletion(qs, rec, "parent", cycle, evalMs, evalOptions);
      const tEval = evaluateSideActivePeriodCompletion(qs, rec, "teacher", cycle, evalMs, evalOptions);
      // In "all" mode, require ALL open cadence buckets (including term) so counts match the top pending summary.
      const pDone = isDailyOnly
        ? pEval.openQuestionCount > 0 && pEval.pendingBuckets.length === 0
        : pEval.openQuestionCount > 0
        ? pEval.pendingBuckets.length === 0
        : hasTarbiyahParentCompleted(rec);
      const tDone = isDailyOnly
        ? tEval.openQuestionCount > 0 && tEval.pendingBuckets.length === 0
        : tEval.openQuestionCount > 0
        ? tEval.pendingBuckets.length === 0
        : hasTarbiyahTeacherCompleted(rec, qs);
      if (pDone) {
        completedParentsCount++;
      } else if (!isDailyOnly || pEval.openQuestionCount > 0) {
        pendingParents.push(st);
        const buckets = pEval.pendingBuckets.length > 0 ? pEval.pendingBuckets : pEval.openBuckets;
        pendingParentBucketsByStudentId[st.id] = buckets;
        buckets.forEach((b) => pendingParentBucketsSet.add(b));
      }
      if (tDone) {
        completedUsthadsCount++;
      } else if (!isDailyOnly || tEval.openQuestionCount > 0) {
        pendingUsthads.push(st);
        const buckets = tEval.pendingBuckets.length > 0 ? tEval.pendingBuckets : tEval.openBuckets;
        pendingTeacherBucketsByStudentId[st.id] = buckets;
        buckets.forEach((b) => pendingTeacherBucketsSet.add(b));
      }
      if (pDone && tDone) bothCompletedCount++;
    });

    const totalStudents = grp.students.length;
    rows.push({
      key,
      classLevel: grp.classLevel,
      division: grp.division,
      label: `${grp.classLevel} · ഡിവിഷൻ ${grp.division}`,
      students: grp.students,
      totalStudents,
      pendingParents,
      completedParentsCount,
      pendingUsthads,
      completedUsthadsCount,
      bothCompletedCount,
      parentPct: totalStudents > 0 ? Math.round((completedParentsCount / totalStudents) * 100) : 0,
      usthadPct: totalStudents > 0 ? Math.round((completedUsthadsCount / totalStudents) * 100) : 0,
      pendingParentBuckets: Array.from(pendingParentBucketsSet),
      pendingTeacherBuckets: Array.from(pendingTeacherBucketsSet),
      pendingParentBucketsByStudentId,
      pendingTeacherBucketsByStudentId,
    });
  });

  return rows.sort((a, b) => {
    const numA = parseInt(a.classLevel.replace(/\D/g, ""), 10) || 999;
    const numB = parseInt(b.classLevel.replace(/\D/g, ""), 10) || 999;
    if (numA !== numB) return numA - numB;
    return a.division.localeCompare(b.division);
  });
}

export interface StaffEffortRow {
  usthadId: string;
  usthadName: string;
  phone?: string;
  classLabel: string;
  totalAssigned: number;
  evaluatedCount: number;
  parentVerifiedCount: number;
  completionPct: number;
  pendingStudents: Student[];
  pendingBuckets: TarbiyahCadenceBucketKey[];
  pendingByClass: Array<{ label: string; studentNames: string[] }>;
}

export function computeStaffEffortLeaderboard(
  cycle: TarbiyahCycle,
  students: Student[],
  usthads: CentralUsthad[],
  evalMs: number = Date.now(),
  evalOptions?: TarbiyahAvailabilityEvalOptions,
  cadenceScope: "all" | "daily_only" = "all"
): StaffEffortRow[] {
  const allQs = cycle.questions || [];
  const isDailyOnly = cadenceScope === "daily_only";
  const qs = isDailyOnly
    ? allQs.filter((q) => q && q.enabled !== false && getQuestionCadenceBucket(q) === "daily")
    : allQs;
  const targetYmd = evalOptions?.targetPeriodKeyOverride;
  const isHolidaySkipped = Boolean(
    isDailyOnly &&
      targetYmd &&
      cycle.cadenceSchedules?.daily?.skippedDates?.includes(targetYmd)
  );
  const activeUsthads = (usthads || []).filter((u) => u && u.isActive !== false);
  const rows: StaffEffortRow[] = activeUsthads.map((u) => {
    const cohorts = getUsthadAssignedCohorts(u).map((c) => ({
      classLevel: normalizeTarbiyahClassName(c.classLevel),
      division: c.division && c.division !== "All" ? c.division.trim().toUpperCase() : "All",
    }));

    const assignedStudents = (students || []).filter((st) => {
      if (!st || st.isActive === false) return false;
      const stCls = normalizeTarbiyahClassName(st.classLevel);
      if (!isClassApplicableToTarbiyahCycle(cycle, stCls)) return false;
      const stDiv = String(st.division || "A").trim().toUpperCase() || "A";
      return cohorts.some(
        (c) => c.classLevel === stCls && (c.division === "All" || c.division === stDiv)
      );
    });

    let evaluatedCount = 0;
    let parentVerifiedCount = 0;
    const pendingStudents: Student[] = [];
    const pendingBucketsSet = new Set<TarbiyahCadenceBucketKey>();
    const pendingByClassMap = new Map<string, { classLevel: string; division: string; students: Student[] }>();

    assignedStudents.forEach((st) => {
      if (isDailyOnly && (qs.length === 0 || isHolidaySkipped)) {
        return;
      }
      const cls = normalizeTarbiyahClassName(st.classLevel);
      const div = String(st.division || "A").trim().toUpperCase() || "A";
      const rec = cycle.records?.[cls]?.[st.id] || cycle.records?.[st.classLevel]?.[st.id];
      const tEval = evaluateSideActivePeriodCompletion(qs, rec, "teacher", cycle, evalMs, evalOptions);
      const pEval = evaluateSideActivePeriodCompletion(qs, rec, "parent", cycle, evalMs, evalOptions);
      const tDone = isDailyOnly
        ? tEval.openQuestionCount > 0 && tEval.pendingBuckets.length === 0
        : tEval.openQuestionCount > 0
        ? tEval.pendingBuckets.length === 0
        : hasTarbiyahTeacherCompleted(rec, qs);
      const pDone = isDailyOnly
        ? pEval.openQuestionCount > 0 && pEval.pendingBuckets.length === 0
        : pEval.openQuestionCount > 0
        ? pEval.pendingBuckets.length === 0
        : hasTarbiyahParentCompleted(rec);
      if (tDone) {
        evaluatedCount++;
      } else if (!isDailyOnly || tEval.openQuestionCount > 0) {
        pendingStudents.push(st);
        const buckets = tEval.pendingBuckets.length > 0 ? tEval.pendingBuckets : tEval.openBuckets;
        buckets.forEach((b) => pendingBucketsSet.add(b));
        const grpKey = `${cls}::${div}`;
        const existingGrp = pendingByClassMap.get(grpKey);
        if (existingGrp) existingGrp.students.push(st);
        else pendingByClassMap.set(grpKey, { classLevel: cls, division: div, students: [st] });
      }
      if (pDone) parentVerifiedCount++;
    });

    pendingStudents.sort(compareStudentsByRollAndName);
    const pendingByClass = Array.from(pendingByClassMap.values())
      .sort((a, b) => {
        const numA = parseInt(a.classLevel.replace(/\D/g, ""), 10) || 999;
        const numB = parseInt(b.classLevel.replace(/\D/g, ""), 10) || 999;
        if (numA !== numB) return numA - numB;
        return a.division.localeCompare(b.division);
      })
      .map((grp) => {
        grp.students.sort(compareStudentsByRollAndName);
        return {
          label: `${grp.classLevel} · ഡിവിഷൻ ${grp.division}`,
          studentNames: grp.students.map((s) => s.name),
        };
      });

    const totalAssigned = assignedStudents.length;
    return {
      usthadId: u.id,
      usthadName: u.name,
      phone: u.phone,
      classLabel: formatUsthadAssignmentsSummary(u),
      totalAssigned,
      evaluatedCount,
      parentVerifiedCount,
      completionPct: totalAssigned > 0 ? Math.round((evaluatedCount / totalAssigned) * 100) : 0,
      pendingStudents,
      pendingBuckets: Array.from(pendingBucketsSet),
      pendingByClass,
    };
  });

  return rows.sort((a, b) => {
    if (b.completionPct !== a.completionPct) return b.completionPct - a.completionPct;
    return b.evaluatedCount - a.evaluatedCount;
  });
}

export interface RemindersPeriodPendingCounts {
  daily: number;
  weekly: number;
  custom: number;
  term: number;
}

export interface RemindersDashboardSnapshot {
  matrix: ClassDivisionProgressRow[];
  staffRows: StaffEffortRow[];
  periodPendingSummary: {
    parent: RemindersPeriodPendingCounts;
    teacher: RemindersPeriodPendingCounts;
  };
  totals: {
    students: number;
    parentDone: number;
    usthadDone: number;
    bothDone: number;
  };
}

interface PrecomputedQuestionSlot {
  id: string;
  bucket: TarbiyahCadenceBucketKey;
  isPeriodic: boolean;
  periodKey: string;
}

interface StudentSideEvalSummary {
  isDone: boolean;
  openQuestionCount: number;
  pendingBuckets: TarbiyahCadenceBucketKey[];
  hasPendingDaily: boolean;
  hasPendingWeekly: boolean;
  hasPendingCustom: boolean;
  hasPendingTerm: boolean;
}

/**
 * Single-pass reminder snapshot for SadarRemindersStaffTab.
 * Hoists question availability & active period key resolution outside the student loop,
 * cutting thousands of redundant Date/locale calls down to one evaluation per question.
 */
export function computeRemindersDashboardSnapshot(
  cycle: TarbiyahCycle,
  students: Student[],
  usthads: CentralUsthad[],
  evalMs: number = Date.now(),
  evalOptions?: TarbiyahAvailabilityEvalOptions,
  cadenceScope: "all" | "daily_only" = "all"
): RemindersDashboardSnapshot {
  const allQs = cycle.questions || [];
  const isDailyOnly = cadenceScope === "daily_only";
  const qs = isDailyOnly
    ? allQs.filter((q) => q && q.enabled !== false && getQuestionCadenceBucket(q) === "daily")
    : allQs;
  const targetYmd = evalOptions?.targetPeriodKeyOverride;
  const cleanOverride = typeof targetYmd === "string" ? targetYmd.trim() : "";
  const isHolidaySkipped = Boolean(
    isDailyOnly &&
      targetYmd &&
      cycle.cadenceSchedules?.daily?.skippedDates?.includes(targetYmd)
  );

  // Precompute open questions and their active period keys ONCE per side (independent of student).
  const buildOpenQuestionSlots = (side: "parent" | "teacher"): Map<TarbiyahCadenceBucketKey, PrecomputedQuestionSlot[]> => {
    const byBucket = new Map<TarbiyahCadenceBucketKey, PrecomputedQuestionSlot[]>();
    if (isDailyOnly && (qs.length === 0 || isHolidaySkipped)) return byBucket;
    qs.forEach((q) => {
      if (!q || q.enabled === false) return;
      if (q.target !== "both" && q.target !== side) return;
      const avail = evaluateTarbiyahQuestionAvailability(cycle, q, side, evalMs, evalOptions);
      if (!avail.isOpen) return;
      const bucket = getQuestionCadenceBucket(q);
      const periodic = isPeriodicBucket(bucket);
      const periodKey = periodic
        ? cleanOverride && doesPeriodKeyMatchBucket(bucket, cleanOverride)
          ? cleanOverride
          : resolveActivePeriodKeyForQuestion(cycle, q, side, evalMs)
        : "term";
      const list = byBucket.get(bucket);
      const slot: PrecomputedQuestionSlot = { id: q.id, bucket, isPeriodic: periodic, periodKey };
      if (list) list.push(slot);
      else byBucket.set(bucket, [slot]);
    });
    return byBucket;
  };

  const parentOpenByBucket = buildOpenQuestionSlots("parent");
  const teacherOpenByBucket = buildOpenQuestionSlots("teacher");
  const parentOpenBuckets = ALL_TARBIYAH_CADENCE_BUCKETS.filter((b) => parentOpenByBucket.has(b));
  const teacherOpenBuckets = ALL_TARBIYAH_CADENCE_BUCKETS.filter((b) => teacherOpenByBucket.has(b));
  const customBucketSet = new Set<TarbiyahCadenceBucketKey>(
    ALL_TARBIYAH_CADENCE_BUCKETS.filter((b) => isCustomIntervalBucket(b))
  );

  let parentOpenCount = 0;
  parentOpenByBucket.forEach((list) => { parentOpenCount += list.length; });
  let teacherOpenCount = 0;
  teacherOpenByBucket.forEach((list) => { teacherOpenCount += list.length; });

  const evaluateStudentSide = (
    rec: StudentTarbiyahRecord | undefined,
    side: "parent" | "teacher",
    openBuckets: TarbiyahCadenceBucketKey[],
    openByBucket: Map<TarbiyahCadenceBucketKey, PrecomputedQuestionSlot[]>,
    openQuestionCount: number
  ): StudentSideEvalSummary => {
    const pendingBuckets: TarbiyahCadenceBucketKey[] = [];
    let hasPendingDaily = false;
    let hasPendingWeekly = false;
    let hasPendingCustom = false;
    let hasPendingTerm = false;

    const sideLogs = rec?.periodLogs?.[side];
    const sideScores = side === "parent" ? rec?.parentScores : rec?.teacherScores;

    for (let i = 0; i < openBuckets.length; i++) {
      const bucket = openBuckets[i];
      const slots = openByBucket.get(bucket);
      if (!slots || slots.length === 0) continue;
      let completedInBucket = 0;
      let pendingInBucket = 0;
      for (let j = 0; j < slots.length; j++) {
        const s = slots[j];
        const submitted = s.isPeriodic
          ? Boolean(sideLogs?.[s.periodKey]?.[s.id])
          : typeof sideScores?.[s.id] === "number" && !Number.isNaN(sideScores[s.id]);
        if (submitted) completedInBucket++;
        else pendingInBucket++;
      }
      if (pendingInBucket > 0 || completedInBucket === 0) {
        pendingBuckets.push(bucket);
        if (pendingInBucket > 0) {
          if (bucket === "daily") hasPendingDaily = true;
          else if (bucket === "weekly") hasPendingWeekly = true;
          else if (customBucketSet.has(bucket)) hasPendingCustom = true;
          else if (bucket === "term") hasPendingTerm = true;
        }
      }
    }

    const legacyDone =
      side === "parent"
        ? hasTarbiyahParentCompleted(rec)
        : hasTarbiyahTeacherCompleted(rec, qs);
    const isDone = isDailyOnly
      ? openQuestionCount > 0 && pendingBuckets.length === 0
      : openQuestionCount > 0
      ? pendingBuckets.length === 0
      : legacyDone;

    return {
      isDone,
      openQuestionCount,
      pendingBuckets: pendingBuckets.length > 0 ? pendingBuckets : openBuckets,
      hasPendingDaily,
      hasPendingWeekly,
      hasPendingCustom,
      hasPendingTerm,
    };
  };

  // Single pass over active students: populate class groups, summary counts, and cached per-student results.
  const activeStudents = (students || []).filter(
    (s) => s && s.isActive !== false && isClassApplicableToTarbiyahCycle(cycle, s.classLevel)
  );
  const parentSummary: RemindersPeriodPendingCounts = { daily: 0, weekly: 0, custom: 0, term: 0 };
  const teacherSummary: RemindersPeriodPendingCounts = { daily: 0, weekly: 0, custom: 0, term: 0 };
  const studentEvalCache = new Map<string, {
    st: Student;
    cls: string;
    div: string;
    p: StudentSideEvalSummary;
    t: StudentSideEvalSummary;
  }>();
  const groups = new Map<string, { classLevel: string; division: string; students: Student[] }>();

  activeStudents.forEach((st) => {
    const cls = normalizeTarbiyahClassName(st.classLevel);
    const div = String(st.division || "A").trim().toUpperCase() || "A";
    const key = `${cls}::${div}`;
    const existing = groups.get(key);
    if (existing) existing.students.push(st);
    else groups.set(key, { classLevel: cls, division: div, students: [st] });

    if (isDailyOnly && (qs.length === 0 || isHolidaySkipped)) return;

    const rec = cycle.records?.[cls]?.[st.id] || cycle.records?.[st.classLevel]?.[st.id];
    const p = evaluateStudentSide(rec, "parent", parentOpenBuckets, parentOpenByBucket, parentOpenCount);
    const t = evaluateStudentSide(rec, "teacher", teacherOpenBuckets, teacherOpenByBucket, teacherOpenCount);
    studentEvalCache.set(st.id, { st, cls, div, p, t });

    if (p.hasPendingDaily) parentSummary.daily++;
    if (p.hasPendingWeekly) parentSummary.weekly++;
    if (p.hasPendingCustom) parentSummary.custom++;
    if (p.hasPendingTerm) parentSummary.term++;
    if (t.hasPendingDaily) teacherSummary.daily++;
    if (t.hasPendingWeekly) teacherSummary.weekly++;
    if (t.hasPendingCustom) teacherSummary.custom++;
    if (t.hasPendingTerm) teacherSummary.term++;
  });

  // Build class-division matrix & totals from cached evaluations.
  const matrix: ClassDivisionProgressRow[] = [];
  const totals = { students: 0, parentDone: 0, usthadDone: 0, bothDone: 0 };

  groups.forEach((grp, key) => {
    grp.students.sort(compareStudentsByRollAndName);
    const pendingParents: Student[] = [];
    const pendingUsthads: Student[] = [];
    const pendingParentBucketsSet = new Set<TarbiyahCadenceBucketKey>();
    const pendingTeacherBucketsSet = new Set<TarbiyahCadenceBucketKey>();
    const pendingParentBucketsByStudentId: Record<string, TarbiyahCadenceBucketKey[]> = {};
    const pendingTeacherBucketsByStudentId: Record<string, TarbiyahCadenceBucketKey[]> = {};
    let completedParentsCount = 0;
    let completedUsthadsCount = 0;
    let bothCompletedCount = 0;

    grp.students.forEach((st) => {
      const cached = studentEvalCache.get(st.id);
      if (!cached) return;
      if (cached.p.isDone) {
        completedParentsCount++;
      } else if (!isDailyOnly || cached.p.openQuestionCount > 0) {
        pendingParents.push(st);
        pendingParentBucketsByStudentId[st.id] = cached.p.pendingBuckets;
        cached.p.pendingBuckets.forEach((b) => pendingParentBucketsSet.add(b));
      }
      if (cached.t.isDone) {
        completedUsthadsCount++;
      } else if (!isDailyOnly || cached.t.openQuestionCount > 0) {
        pendingUsthads.push(st);
        pendingTeacherBucketsByStudentId[st.id] = cached.t.pendingBuckets;
        cached.t.pendingBuckets.forEach((b) => pendingTeacherBucketsSet.add(b));
      }
      if (cached.p.isDone && cached.t.isDone) bothCompletedCount++;
    });

    const totalStudents = grp.students.length;
    totals.students += totalStudents;
    totals.parentDone += completedParentsCount;
    totals.usthadDone += completedUsthadsCount;
    totals.bothDone += bothCompletedCount;

    matrix.push({
      key,
      classLevel: grp.classLevel,
      division: grp.division,
      label: `${grp.classLevel} · ഡിവിഷൻ ${grp.division}`,
      students: grp.students,
      totalStudents,
      pendingParents,
      completedParentsCount,
      pendingUsthads,
      completedUsthadsCount,
      bothCompletedCount,
      parentPct: totalStudents > 0 ? Math.round((completedParentsCount / totalStudents) * 100) : 0,
      usthadPct: totalStudents > 0 ? Math.round((completedUsthadsCount / totalStudents) * 100) : 0,
      pendingParentBuckets: Array.from(pendingParentBucketsSet),
      pendingTeacherBuckets: Array.from(pendingTeacherBucketsSet),
      pendingParentBucketsByStudentId,
      pendingTeacherBucketsByStudentId,
    });
  });

  matrix.sort((a, b) => {
    const numA = parseInt(a.classLevel.replace(/\D/g, ""), 10) || 999;
    const numB = parseInt(b.classLevel.replace(/\D/g, ""), 10) || 999;
    if (numA !== numB) return numA - numB;
    return a.division.localeCompare(b.division);
  });

  // Build staff effort leaderboard from the already-grouped matrix rows (zero re-evaluation!).
  const activeUsthads = (usthads || []).filter((u) => u && u.isActive !== false);
  const staffRows: StaffEffortRow[] = activeUsthads.map((u) => {
    const cohorts = getUsthadAssignedCohorts(u).map((c) => ({
      classLevel: normalizeTarbiyahClassName(c.classLevel),
      division: c.division && c.division !== "All" ? c.division.trim().toUpperCase() : "All",
    }));

    let totalAssigned = 0;
    let evaluatedCount = 0;
    let parentVerifiedCount = 0;
    const pendingStudents: Student[] = [];
    const pendingBucketsSet = new Set<TarbiyahCadenceBucketKey>();
    const pendingByClass: Array<{ label: string; studentNames: string[] }> = [];

    matrix.forEach((row) => {
      const matches = cohorts.some(
        (c) => c.classLevel === row.classLevel && (c.division === "All" || c.division === row.division)
      );
      if (!matches) return;
      totalAssigned += row.totalStudents;
      evaluatedCount += row.completedUsthadsCount;
      parentVerifiedCount += row.completedParentsCount;
      if (row.pendingUsthads.length > 0) {
        pendingStudents.push(...row.pendingUsthads);
        row.pendingTeacherBuckets.forEach((b) => pendingBucketsSet.add(b));
        pendingByClass.push({
          label: row.label,
          studentNames: row.pendingUsthads.map((s) => s.name),
        });
      }
    });

    pendingStudents.sort(compareStudentsByRollAndName);
    return {
      usthadId: u.id,
      usthadName: u.name,
      phone: u.phone,
      classLabel: formatUsthadAssignmentsSummary(u),
      totalAssigned,
      evaluatedCount,
      parentVerifiedCount,
      completionPct: totalAssigned > 0 ? Math.round((evaluatedCount / totalAssigned) * 100) : 0,
      pendingStudents,
      pendingBuckets: Array.from(pendingBucketsSet),
      pendingByClass,
    };
  });

  staffRows.sort((a, b) => {
    if (b.completionPct !== a.completionPct) return b.completionPct - a.completionPct;
    return b.evaluatedCount - a.evaluatedCount;
  });

  return {
    matrix,
    staffRows,
    periodPendingSummary: {
      parent: parentSummary,
      teacher: teacherSummary,
    },
    totals,
  };
}

export interface RankedTarbiyahStudent {
  studentId: string;
  studentName: string;
  classLevel: string;
  division: string;
  rollNo: string;
  parentPoints: number;
  maxParentPoints: number;
  teacherPoints: number;
  maxTeacherPoints: number;
  tarbiyahScore: number;
  tarbiyahMaxScore: number;
  tarbiyahPct: number;
  examPct: number | null;
  compositeScore: number; // Tarbiyah % (or blended with Exam % if enabled)
  rank: number;
  parentVerified: boolean;
  teacherEvaluated: boolean;
  record?: StudentTarbiyahRecord;
}

export function computeBestStudentStandings(params: {
  cycle: TarbiyahCycle;
  students: Student[];
  madrasaKey: string;
  examTerm?: ExamTermType;
  classFilter?: string;
}): RankedTarbiyahStudent[] {
  const { cycle, students, madrasaKey, examTerm = "annual", classFilter } = params;
  const qs = cycle.questions || [];
  const includeExam = Boolean(cycle.includeExamMarksInBestStudent);

  let examRes: MadrasaExamResult | null = null;
  if (includeExam && typeof window !== "undefined") {
    try {
      examRes = getLocalMadrasaResults(madrasaKey, "default", examTerm);
    } catch {}
  }

  const allApplicable = (students || []).filter((st) => {
    if (!st || st.isActive === false) return false;
    return isClassApplicableToTarbiyahCycle(cycle, st.classLevel);
  });

  const eligible = allApplicable.filter((st) => {
    if (classFilter && classFilter !== "ALL") {
      if (normalizeTarbiyahClassName(st.classLevel) !== normalizeTarbiyahClassName(classFilter)) return false;
    }
    return true;
  });

  const round2 = (n: number): number => (Number.isFinite(n) ? Number(n.toFixed(2)) : 0);
  const { fairParentMax, fairTeacherMax, fairCycleMax, recalcByStudentId } = computeCycleFairMaxes(
    cycle,
    allApplicable
  );

  const rawRows = eligible.map((st) => {
    const cls = normalizeTarbiyahClassName(st.classLevel);
    const rec = recalcByStudentId.get(st.id);

    const tarbiyahScore = round2(rec?.totalScore || 0);

    let examPct: number | null = null;
    const classExamRows = includeExam ? examRes?.classes?.[cls] : undefined;
    const classHasExamData = Boolean(Array.isArray(classExamRows) && classExamRows.length > 0);
    if (classHasExamData && classExamRows) {
      const entry = classExamRows.find((e) => e.studentId === st.id);
      if (entry) {
        if (typeof entry.percentage === "number") {
          examPct = Math.min(100, Math.max(0, entry.percentage));
        } else {
          const calc = calculateStudentOverallResult(
            entry.subjectMarks || {},
            examRes!.settings,
            undefined,
            entry.absentSubjects || [],
            cls,
            examTerm
          );
          examPct = Math.min(100, Math.max(0, calc.percentage));
        }
      }
    }

    return {
      st,
      cls,
      rec,
      tarbiyahScore,
      examPct,
      classHasExamData,
    };
  });

  const list: RankedTarbiyahStudent[] = rawRows.map(({ st, cls, rec, tarbiyahScore, examPct, classHasExamData }) => {
    const tarbiyahMaxScore = fairCycleMax;
    const tarbiyahPct =
      tarbiyahMaxScore > 0
        ? Math.min(100, Math.max(0, Math.round((tarbiyahScore / tarbiyahMaxScore) * 100)))
        : 0;

    const compositeScore =
      includeExam && classHasExamData
        ? Math.round((tarbiyahPct + (examPct ?? 0)) / 2)
        : tarbiyahPct;

    return {
      studentId: st.id,
      studentName: st.name,
      classLevel: cls,
      division: String(st.division || "A").toUpperCase(),
      rollNo: String(st.rollNo ?? st.rollNumber ?? ""),
      parentPoints: round2(rec?.totalParentPoints || 0),
      maxParentPoints: fairParentMax,
      teacherPoints: round2(rec?.totalTeacherPoints || 0),
      maxTeacherPoints: fairTeacherMax,
      tarbiyahScore,
      tarbiyahMaxScore,
      tarbiyahPct,
      examPct,
      compositeScore,
      rank: 0,
      parentVerified: Boolean(rec?.parentVerified),
      teacherEvaluated: hasTarbiyahTeacherProgress(rec, qs),
      record: rec,
    };
  });

  list.sort((a, b) => {
    if (b.compositeScore !== a.compositeScore) return b.compositeScore - a.compositeScore;
    if (b.tarbiyahScore !== a.tarbiyahScore) return b.tarbiyahScore - a.tarbiyahScore;
    return a.studentName.localeCompare(b.studentName);
  });

  let currentRank = 1;
  list.forEach((item, idx) => {
    if (
      idx > 0 &&
      (item.compositeScore < list[idx - 1].compositeScore ||
        (item.compositeScore === list[idx - 1].compositeScore && item.tarbiyahScore < list[idx - 1].tarbiyahScore))
    ) {
      currentRank = idx + 1;
    }
    item.rank = currentRank;
  });

  return list;
}

export interface QuestionChampion {
  questionId: string;
  questionTitleMl: string;
  target: string;
  topStudents: Array<{ studentId: string; studentName: string; classLevel: string; score: number; daysLogged?: number }>;
  highestScore: number;
}

export function computeQuestionChampions(
  cycle: TarbiyahCycle,
  students: Student[],
  classFilter?: string
): QuestionChampion[] {
  const qs = (cycle.questions || []).filter((q) => q && q.enabled !== false);
  const eligible = (students || []).filter((st) => {
    if (!st || st.isActive === false) return false;
    if (!isClassApplicableToTarbiyahCycle(cycle, st.classLevel)) return false;
    if (classFilter && classFilter !== "ALL") {
      if (normalizeTarbiyahClassName(st.classLevel) !== normalizeTarbiyahClassName(classFilter)) return false;
    }
    return true;
  });

  const skippedDatesSet = new Set(cycle.cadenceSchedules?.daily?.skippedDates || []);
  const skippedWeeksSet = new Set(cycle.cadenceSchedules?.weekly?.skippedWeeks || []);

  return qs
    .map((q) => {
      let bestScore = 0;
      const scoresList: Array<{ studentId: string; studentName: string; classLevel: string; score: number; daysLogged?: number }> = [];

      eligible.forEach((st) => {
        const cls = normalizeTarbiyahClassName(st.classLevel);
        const rawRec = cycle.records?.[cls]?.[st.id] || cycle.records?.[st.classLevel]?.[st.id];
        if (!rawRec) return;
        const rec = recalculateStudentTarbiyahRecord(rawRec, cycle.questions || [], cycle);
        const bonusOn = Boolean(q.bonusConfig?.enabled && Number(q.bonusConfig.points) > 0);
        const pVal = isTarbiyahParentQuestion(q)
          ? (Number(rec.parentScores?.[q.id] || 0) + (bonusOn ? Number(rec.parentBonusScores?.[q.id] || 0) : 0))
          : 0;
        const tVal = isTarbiyahTeacherQuestion(q)
          ? (Number(rec.teacherScores?.[q.id] || 0) + (bonusOn ? Number(rec.teacherBonusScores?.[q.id] || 0) : 0))
          : 0;
        const val = Number((q.target === "both" ? pVal + tVal : q.target === "parent" ? pVal : tVal).toFixed(2));
        if (val > 0) {
          const pks = new Set<string>();
          const countSide = (sideMap?: Record<string, Record<string, unknown>>) => {
            Object.entries(sideMap || {}).forEach(([pk, qMap]) => {
              if (skippedDatesSet.has(pk) || skippedWeeksSet.has(pk)) return;
              if (qMap?.[q.id]) pks.add(pk);
            });
          };
          if (isTarbiyahParentQuestion(q)) countSide(rec.periodLogs?.parent);
          if (isTarbiyahTeacherQuestion(q)) countSide(rec.periodLogs?.teacher);
          const daysLogged = pks.size > 0 ? pks.size : 1;
          scoresList.push({ studentId: st.id, studentName: st.name, classLevel: cls, score: val, daysLogged });
          if (val > bestScore) bestScore = val;
        }
      });

      const topStudents = bestScore > 0 ? scoresList.filter((s) => s.score === bestScore) : [];
      return {
        questionId: q.id,
        questionTitleMl: q.titleMl || q.title,
        target: q.target,
        topStudents,
        highestScore: bestScore,
      };
    })
    .filter((item) => item.topStudents.length > 0);
}

export interface MasterTermSummaryRow {
  studentId: string;
  studentName: string;
  classLevel: string;
  division: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  termsParticipated: number;
  perTerm: Record<string, { title: string; score: number; maxScore: number; pct: number }>;
  rank: number;
}

export function computeMasterTermSummary(
  cycles: TarbiyahCycle[],
  students: Student[]
): MasterTermSummaryRow[] {
  const round2 = (n: number): number => (Number.isFinite(n) ? Number(n.toFixed(2)) : 0);
  const nonArchived = (cycles || []).filter((c) => !c.isArchived && c.status !== "archived");
  const activeStudents = (students || []).filter((s) => s && s.isActive !== false);

  // Precompute recalculated records and unified Fair Cycle Max (fairParentMax + fairTeacherMax) per cycle
  const cycleFairMax = new Map<string, number>();
  const recalcCache = new Map<string, StudentTarbiyahRecord>();
  nonArchived.forEach((c) => {
    const applicable = activeStudents.filter((st) => isClassApplicableToTarbiyahCycle(c, st.classLevel));
    const { fairCycleMax, recalcByStudentId } = computeCycleFairMaxes(c, applicable);
    recalcByStudentId.forEach((rec, sid) => {
      recalcCache.set(`${c.id}::${sid}`, rec);
    });
    cycleFairMax.set(c.id, fairCycleMax);
  });

  const rows: MasterTermSummaryRow[] = activeStudents.map((st) => {
    const cls = normalizeTarbiyahClassName(st.classLevel);
    let totalScore = 0;
    let maxScore = 0;
    let termsParticipated = 0;
    const perTerm: Record<string, { title: string; score: number; maxScore: number; pct: number }> = {};

    nonArchived.forEach((c) => {
      if (!isClassApplicableToTarbiyahCycle(c, cls)) return;
      const rec = recalcCache.get(`${c.id}::${st.id}`);
      if (!rec) return;
      const cScore = round2(Number(rec.totalScore) || 0);
      const cMax = round2(cycleFairMax.get(c.id) || Number(rec.maxTotalScore) || 0);
      if (cScore > 0 || rec.parentVerified || hasTarbiyahTeacherProgress(rec, c.questions)) {
        termsParticipated++;
        totalScore += cScore;
        maxScore += cMax;
        perTerm[c.id] = {
          title: c.title,
          score: cScore,
          maxScore: cMax,
          pct: cMax > 0 ? Math.min(100, Math.max(0, Math.round((cScore / cMax) * 100))) : 0,
        };
      }
    });

    const rTotal = round2(totalScore);
    const rMax = round2(maxScore);
    return {
      studentId: st.id,
      studentName: st.name,
      classLevel: cls,
      division: String(st.division || "A").toUpperCase(),
      totalScore: rTotal,
      maxScore: rMax,
      percentage: rMax > 0 ? Math.min(100, Math.max(0, Math.round((rTotal / rMax) * 100))) : 0,
      termsParticipated,
      perTerm,
      rank: 0,
    };
  });

  rows.sort((a, b) => {
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return a.studentName.localeCompare(b.studentName);
  });

  let rank = 1;
  rows.forEach((r, idx) => {
    if (idx > 0 && (r.percentage < rows[idx - 1].percentage || r.totalScore < rows[idx - 1].totalScore)) {
      rank = idx + 1;
    }
    r.rank = rank;
  });

  return rows;
}

export function scrubRecordForParentView(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  record: StudentTarbiyahRecord | null | undefined,
  nowMs: number = Date.now()
): StudentTarbiyahRecord | null {
  if (!record) return null;
  const pub = evaluateTarbiyahResultPublished(cycle, nowMs);
  const parentOnlyPeriodLogs = record.periodLogs?.parent
    ? { parent: record.periodLogs.parent }
    : undefined;

  if (!pub.showParentPoints) {
    return {
      ...record,
      teacherScores: {},
      teacherBonusScores: {},
      teacherChecklistSelections: undefined,
      teacherEvaluatedAt: undefined,
      teacherEvaluatorName: undefined,
      periodLogs: parentOnlyPeriodLogs,
      totalParentPoints: 0,
      maxParentPoints: 0,
      totalTeacherPoints: 0,
      maxTeacherPoints: 0,
      totalScore: 0,
      maxTotalScore: 0,
      percentage: 0,
      rank: pub.isPublished && pub.showRank ? record.rank : undefined,
      questionRanks: undefined,
      remarks: pub.isPublished && pub.showRemarks ? record.remarks : undefined,
    };
  }

  if (!pub.isPublished) {
    return {
      ...record,
      teacherScores: {},
      teacherBonusScores: {},
      teacherChecklistSelections: undefined,
      teacherEvaluatedAt: undefined,
      teacherEvaluatorName: undefined,
      periodLogs: parentOnlyPeriodLogs,
      totalTeacherPoints: 0,
      maxTeacherPoints: 0,
      totalScore: record.totalParentPoints || 0,
      maxTotalScore: record.maxParentPoints || 0,
      percentage:
        (record.maxParentPoints || 0) > 0
          ? Math.min(100, Math.max(0, Math.round(((record.totalParentPoints || 0) / record.maxParentPoints) * 100)))
          : 0,
      rank: undefined,
      questionRanks: undefined,
      remarks: undefined,
    };
  }

  const allowTeacherBreakdown = pub.showTeacherMarks && pub.showQuestionBreakdown;
  return {
    ...record,
    teacherScores: allowTeacherBreakdown ? record.teacherScores : {},
    teacherBonusScores: allowTeacherBreakdown ? record.teacherBonusScores : {},
    teacherChecklistSelections: allowTeacherBreakdown ? record.teacherChecklistSelections : undefined,
    teacherEvaluatedAt: pub.showTeacherMarks ? record.teacherEvaluatedAt : undefined,
    teacherEvaluatorName: pub.showTeacherMarks ? record.teacherEvaluatorName : undefined,
    periodLogs: allowTeacherBreakdown ? record.periodLogs : parentOnlyPeriodLogs,
    totalTeacherPoints: pub.showTeacherMarks ? record.totalTeacherPoints : 0,
    maxTeacherPoints: pub.showTeacherMarks ? record.maxTeacherPoints : 0,
    totalScore: pub.showTeacherMarks ? record.totalScore : record.totalParentPoints || 0,
    maxTotalScore: pub.showTeacherMarks ? record.maxTotalScore : record.maxParentPoints || 0,
    percentage: pub.showTeacherMarks
      ? Math.min(100, Math.max(0, record.percentage || 0))
      : (record.maxParentPoints || 0) > 0
      ? Math.min(100, Math.max(0, Math.round(((record.totalParentPoints || 0) / record.maxParentPoints) * 100)))
      : 0,
    rank: pub.showRank ? record.rank : undefined,
    questionRanks: pub.showRank && pub.showQuestionBreakdown ? record.questionRanks : undefined,
    remarks: pub.showRemarks ? record.remarks : undefined,
  };
}

function computeCycleFairMaxes(
  cycle: TarbiyahCycle,
  students?: Student[]
): {
  fairParentMax: number;
  fairTeacherMax: number;
  fairCycleMax: number;
  recalcByStudentId: Map<string, StudentTarbiyahRecord>;
  recalcByClassStudent: Map<string, StudentTarbiyahRecord>;
} {
  const round2 = (n: number): number => (Number.isFinite(n) ? Number(n.toFixed(2)) : 0);
  const qs = cycle.questions || [];
  const baseMax = computeCycleMaxPoints(qs);
  let fairParentMax = round2(baseMax.parentMax || 0);
  let fairTeacherMax = round2(baseMax.teacherMax || 0);
  const recalcByStudentId = new Map<string, StudentTarbiyahRecord>();
  const recalcByClassStudent = new Map<string, StudentTarbiyahRecord>();

  const registerRecord = (clsKey: string, sid: string, rawRec: StudentTarbiyahRecord | undefined) => {
    if (!rawRec) return;
    const rec = recalculateStudentTarbiyahRecord(rawRec, qs, cycle);
    recalcByStudentId.set(sid, rec);
    recalcByClassStudent.set(`${clsKey}::${sid}`, rec);
    if ((rec.maxParentPoints || 0) > fairParentMax) fairParentMax = round2(rec.maxParentPoints);
    if ((rec.maxTeacherPoints || 0) > fairTeacherMax) fairTeacherMax = round2(rec.maxTeacherPoints);
  };

  if (Array.isArray(students) && students.length > 0) {
    students.forEach((st) => {
      if (!st || st.isActive === false) return;
      const cls = normalizeTarbiyahClassName(st.classLevel);
      const rawKey = cycle.records?.[cls]?.[st.id] ? cls : st.classLevel;
      registerRecord(rawKey, st.id, cycle.records?.[cls]?.[st.id] || cycle.records?.[st.classLevel]?.[st.id]);
    });
  } else {
    Object.entries(cycle.records || {}).forEach(([clsKey, clsRecs]) => {
      Object.entries(clsRecs || {}).forEach(([sid, rawRec]) => {
        registerRecord(clsKey, sid, rawRec);
      });
    });
  }

  return {
    fairParentMax,
    fairTeacherMax,
    fairCycleMax: round2(Math.max(1, fairParentMax + fairTeacherMax)),
    recalcByStudentId,
    recalcByClassStudent,
  };
}

export function stampTarbiyahClassRanksInCycle(
  cycle: TarbiyahCycle,
  options?: {
    students?: Student[];
    madrasaKey?: string;
    examTerm?: ExamTermType;
  }
): TarbiyahCycle {
  if (!cycle || !cycle.records) return cycle;
  const nextRecords: Record<string, Record<string, StudentTarbiyahRecord>> = {};

  const hasStudentsList = Array.isArray(options?.students) && options.students.length > 0;
  const activeApplicable = hasStudentsList
    ? options!.students!.filter(
        (st) => st && st.isActive !== false && isClassApplicableToTarbiyahCycle(cycle, st.classLevel)
      )
    : undefined;
  const activeStudentById = new Map<string, Student>();
  (activeApplicable || []).forEach((st) => activeStudentById.set(st.id, st));

  const includeExam = Boolean(cycle.includeExamMarksInBestStudent && options?.madrasaKey);
  const examTerm: ExamTermType = options?.examTerm || "annual";
  let examRes: MadrasaExamResult | null = null;
  if (includeExam && typeof window !== "undefined") {
    try {
      examRes = getLocalMadrasaResults(options!.madrasaKey!, "default", examTerm);
    } catch {}
  }

  // Use the exact same unified Fair Cycle Max (fairParentMax + fairTeacherMax) as standings
  const {
    fairCycleMax: fairClassMax,
    recalcByStudentId,
    recalcByClassStudent,
  } = computeCycleFairMaxes(cycle, activeApplicable);

  Object.entries(cycle.records).forEach(([clsKey, clsRecs]) => {
    if (!clsRecs || typeof clsRecs !== "object") return;
    const normCls = normalizeTarbiyahClassName(clsKey);
    const classExamRows = includeExam ? examRes?.classes?.[normCls] : undefined;
    const classHasExamData = Boolean(Array.isArray(classExamRows) && classExamRows.length > 0);
    const nextClsRecs: Record<string, StudentTarbiyahRecord> = {};

    const evaluated: Array<{
      sid: string;
      rec: StudentTarbiyahRecord;
      composite: number;
      score: number;
      name: string;
    }> = [];

    Object.entries(clsRecs).forEach(([sid, rawRec]) => {
      if (!rawRec) return;
      const rec =
        recalcByClassStudent.get(`${clsKey}::${sid}`) ||
        recalcByStudentId.get(sid) ||
        recalculateStudentTarbiyahRecord(rawRec, cycle.questions || [], cycle);

      // Skip inactive/deleted students or stale records from a student's previous class
      if (hasStudentsList) {
        const activeSt = activeStudentById.get(sid);
        if (!activeSt || normalizeTarbiyahClassName(activeSt.classLevel) !== normCls) {
          nextClsRecs[sid] = { ...rec, rank: undefined };
          return;
        }
      }

      const hasEval = Boolean(
        (rec.totalScore || 0) > 0 || rec.parentVerified || rec.teacherEvaluatedAt
      );
      if (hasEval) {
        const sc = Number(rec.totalScore) || 0;
        const fairPct = fairClassMax > 0 ? Math.min(100, Math.max(0, Math.round((sc / fairClassMax) * 100))) : 0;

        let examPct: number | null = null;
        if (classHasExamData && classExamRows) {
          const entry = classExamRows.find((e) => e.studentId === sid);
          if (entry) {
            if (typeof entry.percentage === "number") {
              examPct = Math.min(100, Math.max(0, entry.percentage));
            } else {
              const calc = calculateStudentOverallResult(
                entry.subjectMarks || {},
                examRes!.settings,
                undefined,
                entry.absentSubjects || [],
                normCls,
                examTerm
              );
              examPct = Math.min(100, Math.max(0, calc.percentage));
            }
          }
        }

        const composite =
          includeExam && classHasExamData ? Math.round((fairPct + (examPct ?? 0)) / 2) : fairPct;

        evaluated.push({
          sid,
          rec,
          composite,
          score: sc,
          name: String(rec.studentName || ""),
        });
      } else {
        nextClsRecs[sid] = { ...rec, rank: undefined };
      }
    });

    evaluated.sort((a, b) => {
      if (b.composite !== a.composite) return b.composite - a.composite;
      if (b.score !== a.score) return b.score - a.score;
      return a.name.localeCompare(b.name);
    });

    let currentRank = 0;
    let prevComposite = -1;
    let prevScore = -1;
    evaluated.forEach((item, idx) => {
      if (idx === 0 || item.composite !== prevComposite || item.score !== prevScore) {
        currentRank = idx + 1;
        prevComposite = item.composite;
        prevScore = item.score;
      }
      nextClsRecs[item.sid] = { ...item.rec, rank: currentRank };
    });

    nextRecords[clsKey] = nextClsRecs;
  });

  return {
    ...cycle,
    records: nextRecords,
  };
}


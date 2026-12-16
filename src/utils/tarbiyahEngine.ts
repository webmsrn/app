import {
  CentralUsthad,
  ExamTermType,
  MadrasaExamResult,
  Student,
  StudentPinSourceType,
  StudentTarbiyahRecord,
  TarbiyahAnswerType,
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
  TarbiyahAvailabilityEvalOptions,
  evaluateSideActivePeriodCompletion,
  hasPendingQuestionsInActivePeriod,
} from "./tarbiyahCadence";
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
      { label: "adaa", labelMl: "കൃത്യസമയത്ത് അദാആയി", points: 7 },
      { label: "qaza", labelMl: "ഖളാആയി നിസ്കരിച്ചു", points: 4 },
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
    const tDone = hasTarbiyahTeacherCompleted(rec, qs) || hasTarbiyahTeacherProgress(rec, qs);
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
}

export function computeClassProgressMatrix(
  cycle: TarbiyahCycle,
  students: Student[],
  evalMs: number = Date.now(),
  evalOptions?: TarbiyahAvailabilityEvalOptions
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

  const qs = cycle.questions || [];
  const rows: ClassDivisionProgressRow[] = [];

  groups.forEach((grp, key) => {
    const pendingParents: Student[] = [];
    const pendingUsthads: Student[] = [];
    let completedParentsCount = 0;
    let completedUsthadsCount = 0;
    let bothCompletedCount = 0;

    grp.students.forEach((st) => {
      const rec = cycle.records?.[grp.classLevel]?.[st.id] || cycle.records?.[st.classLevel]?.[st.id];
      const pEval = evaluateSideActivePeriodCompletion(qs, rec, "parent", cycle, evalMs, evalOptions);
      const tEval = evaluateSideActivePeriodCompletion(qs, rec, "teacher", cycle, evalMs, evalOptions);
      const pDone = pEval.openQuestionCount > 0 ? pEval.isDone : hasTarbiyahParentCompleted(rec);
      const tDone = tEval.openQuestionCount > 0 ? tEval.isDone : hasTarbiyahTeacherCompleted(rec, qs);
      if (pDone) completedParentsCount++;
      else pendingParents.push(st);
      if (tDone) completedUsthadsCount++;
      else pendingUsthads.push(st);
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
}

export function computeStaffEffortLeaderboard(
  cycle: TarbiyahCycle,
  students: Student[],
  usthads: CentralUsthad[],
  evalMs: number = Date.now(),
  evalOptions?: TarbiyahAvailabilityEvalOptions
): StaffEffortRow[] {
  const qs = cycle.questions || [];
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
    assignedStudents.forEach((st) => {
      const cls = normalizeTarbiyahClassName(st.classLevel);
      const rec = cycle.records?.[cls]?.[st.id];
      const tEval = evaluateSideActivePeriodCompletion(qs, rec, "teacher", cycle, evalMs, evalOptions);
      const pEval = evaluateSideActivePeriodCompletion(qs, rec, "parent", cycle, evalMs, evalOptions);
      const tDone = tEval.openQuestionCount > 0
        ? tEval.isDone
        : hasTarbiyahTeacherCompleted(rec, qs) || hasTarbiyahTeacherProgress(rec, qs);
      const pDone = pEval.openQuestionCount > 0 ? pEval.isDone : hasTarbiyahParentCompleted(rec);
      if (tDone) evaluatedCount++;
      if (pDone) parentVerifiedCount++;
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
    };
  });

  return rows.sort((a, b) => {
    if (b.completionPct !== a.completionPct) return b.completionPct - a.completionPct;
    return b.evaluatedCount - a.evaluatedCount;
  });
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

  const eligible = (students || []).filter((st) => {
    if (!st || st.isActive === false) return false;
    if (!isClassApplicableToTarbiyahCycle(cycle, st.classLevel)) return false;
    if (classFilter && classFilter !== "ALL") {
      if (normalizeTarbiyahClassName(st.classLevel) !== normalizeTarbiyahClassName(classFilter)) return false;
    }
    return true;
  });

  const list: RankedTarbiyahStudent[] = eligible.map((st) => {
    const cls = normalizeTarbiyahClassName(st.classLevel);
    const rawRec = cycle.records?.[cls]?.[st.id] || cycle.records?.[st.classLevel]?.[st.id];
    const rec = rawRec ? recalculateStudentTarbiyahRecord(rawRec, qs, cycle) : undefined;

    const tarbiyahScore = rec?.totalScore || 0;
    const tarbiyahMaxScore = rec?.maxTotalScore || computeCycleMaxPoints(qs).totalMax || 1;
    const tarbiyahPct = tarbiyahMaxScore > 0 ? Math.round((tarbiyahScore / tarbiyahMaxScore) * 100) : 0;

    let examPct: number | null = null;
    if (includeExam && examRes?.classes?.[cls]) {
      const entry = examRes.classes[cls].find((e) => e.studentId === st.id);
      if (entry) {
        if (typeof entry.percentage === "number") {
          examPct = entry.percentage;
        } else {
          const calc = calculateStudentOverallResult(
            entry.subjectMarks || {},
            examRes.settings,
            undefined,
            entry.absentSubjects || [],
            cls,
            examTerm
          );
          examPct = calc.percentage;
        }
      }
    }

    const compositeScore =
      includeExam && examPct !== null ? Math.round((tarbiyahPct + examPct) / 2) : tarbiyahPct;

    return {
      studentId: st.id,
      studentName: st.name,
      classLevel: cls,
      division: String(st.division || "A").toUpperCase(),
      rollNo: String(st.rollNo ?? st.rollNumber ?? ""),
      parentPoints: rec?.totalParentPoints || 0,
      maxParentPoints: rec?.maxParentPoints || computeCycleMaxPoints(qs).parentMax,
      teacherPoints: rec?.totalTeacherPoints || 0,
      maxTeacherPoints: rec?.maxTeacherPoints || computeCycleMaxPoints(qs).teacherMax,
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
  topStudents: Array<{ studentId: string; studentName: string; classLevel: string; score: number }>;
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

  return qs
    .map((q) => {
      let bestScore = 0;
      const scoresList: Array<{ studentId: string; studentName: string; classLevel: string; score: number }> = [];

      eligible.forEach((st) => {
        const cls = normalizeTarbiyahClassName(st.classLevel);
        const rec = cycle.records?.[cls]?.[st.id];
        if (!rec) return;
        const pVal = isTarbiyahParentQuestion(q) ? Number(rec.parentScores?.[q.id] || 0) : 0;
        const tVal = isTarbiyahTeacherQuestion(q) ? Number(rec.teacherScores?.[q.id] || 0) : 0;
        const val = q.target === "both" ? pVal + tVal : q.target === "parent" ? pVal : tVal;
        if (val > 0) {
          scoresList.push({ studentId: st.id, studentName: st.name, classLevel: cls, score: val });
          if (val > bestScore) bestScore = val;
        }
      });

      const topStudents = bestScore > 0 ? scoresList.filter((s) => s.score === bestScore).slice(0, 5) : [];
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
  const nonArchived = (cycles || []).filter((c) => !c.isArchived && c.status !== "archived");
  const activeStudents = (students || []).filter((s) => s && s.isActive !== false);

  const rows: MasterTermSummaryRow[] = activeStudents.map((st) => {
    const cls = normalizeTarbiyahClassName(st.classLevel);
    let totalScore = 0;
    let maxScore = 0;
    let termsParticipated = 0;
    const perTerm: Record<string, { title: string; score: number; maxScore: number; pct: number }> = {};

    nonArchived.forEach((c) => {
      if (!isClassApplicableToTarbiyahCycle(c, cls)) return;
      const rec = c.records?.[cls]?.[st.id] || c.records?.[st.classLevel]?.[st.id];
      if (!rec) return;
      const cScore = Number(rec.totalScore) || 0;
      const cMax = Number(rec.maxTotalScore) || computeCycleMaxPoints(c.questions).totalMax || 0;
      if (cScore > 0 || rec.parentVerified || hasTarbiyahTeacherProgress(rec, c.questions)) {
        termsParticipated++;
        totalScore += cScore;
        maxScore += cMax;
        perTerm[c.id] = {
          title: c.title,
          score: cScore,
          maxScore: cMax,
          pct: cMax > 0 ? Math.round((cScore / cMax) * 100) : 0,
        };
      }
    });

    return {
      studentId: st.id,
      studentName: st.name,
      classLevel: cls,
      division: String(st.division || "A").toUpperCase(),
      totalScore,
      maxScore,
      percentage: maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0,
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
          ? Math.round(((record.totalParentPoints || 0) / record.maxParentPoints) * 100)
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
      ? record.percentage
      : (record.maxParentPoints || 0) > 0
      ? Math.round(((record.totalParentPoints || 0) / record.maxParentPoints) * 100)
      : 0,
    rank: pub.showRank ? record.rank : undefined,
    questionRanks: pub.showRank && pub.showQuestionBreakdown ? record.questionRanks : undefined,
    remarks: pub.showRemarks ? record.remarks : undefined,
  };
}

export function stampTarbiyahClassRanksInCycle(cycle: TarbiyahCycle): TarbiyahCycle {
  if (!cycle || !cycle.records) return cycle;
  const nextRecords: Record<string, Record<string, StudentTarbiyahRecord>> = {};

  Object.entries(cycle.records).forEach(([clsKey, clsRecs]) => {
    if (!clsRecs || typeof clsRecs !== "object") return;
    const nextClsRecs: Record<string, StudentTarbiyahRecord> = {};
    const evaluated: Array<{
      sid: string;
      rec: StudentTarbiyahRecord;
      pct: number;
      score: number;
      name: string;
    }> = [];

    Object.entries(clsRecs).forEach(([sid, rec]) => {
      if (!rec) return;
      const hasEval = Boolean(
        (rec.totalScore || 0) > 0 || rec.parentVerified || rec.teacherEvaluatedAt
      );
      if (hasEval) {
        evaluated.push({
          sid,
          rec,
          pct: Number(rec.percentage) || 0,
          score: Number(rec.totalScore) || 0,
          name: String(rec.studentName || ""),
        });
      } else {
        nextClsRecs[sid] = { ...rec, rank: undefined };
      }
    });

    evaluated.sort((a, b) => {
      if (b.pct !== a.pct) return b.pct - a.pct;
      if (b.score !== a.score) return b.score - a.score;
      return a.name.localeCompare(b.name);
    });

    let currentRank = 0;
    let prevPct = -1;
    let prevScore = -1;
    evaluated.forEach((item, idx) => {
      if (idx === 0 || item.pct !== prevPct || item.score !== prevScore) {
        currentRank = idx + 1;
        prevPct = item.pct;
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


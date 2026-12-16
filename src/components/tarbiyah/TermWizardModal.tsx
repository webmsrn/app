import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Pin,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import {
  Student,
  StudentPinSourceType,
  TarbiyahAnswerType,
  TarbiyahCadenceBucketKey,
  TarbiyahCadenceSchedule,
  TarbiyahCycle,
  TarbiyahMcqOption,
  TarbiyahNamazConfig,
  TarbiyahQuestion,
  TarbiyahQuestionTarget,
  TarbiyahUiStyle,
  TarbiyahWeeklyRoleWindow,
  TarbiyahWeeklyWeekOverride,
  buildDefaultClasses1To12,
  computeTarbiyahQuestionMaxPoints,
  normalizeTarbiyahClassName,
} from "../../types";
import {
  DEFAULT_TARBIYAH_QUESTIONS,
  cloneTarbiyahQuestions,
  createBlankTarbiyahCycle,
  createQuestionDefaultsForType,
} from "../../utils/tarbiyahEngine";
import {
  ALL_TARBIYAH_CADENCE_BUCKETS,
  bucketToQuestionCadenceFields,
  computeDefaultWeekDatesForSlot,
  computeProgramPeriodSummary,
  enumerateProgramDays,
  enumerateProgramWeeks,
  format12HourTime,
  formatQuestionDailySummaryMl,
  formatWeeklyWindowSummaryMl,
  getCadenceLabelMl,
  getCadenceShortMl,
  getProgramDayDisplayLabel,
  getProgramWeekDisplayLabel,
  getQuestionCadenceBucket,
  isCustomIntervalBucket,
  resolveQuestionDailyWindow,
  resolveWeekEffectiveWindow,
} from "../../utils/tarbiyahCadence";
import DateTimeDeadlineInput from "../DateTimeDeadlineInput";
import { SavingButtonContent } from "../SavingProgressLabel";
import { parseDeadlineTimestampMs } from "../../utils/deadlineTime";
import { computeTarbiyahCycleDiffs } from "../../utils/tarbiyahDiff";
import {
  TarbiyahValidationError,
  validateTarbiyahCycleDeadlines,
} from "../../utils/tarbiyahValidation";
import CustomIntervalSlotsPanel, { SlotPrefixBar } from "./CustomIntervalSlotsPanel";
import {
  NamazConfigEditor,
  createDefaultNamazConfig,
  formatNamazConfigSummaryMl,
  normalizeNamazConfigForForm,
} from "./NamazConfigEditor";
import { TarbiyahSadarNamazGuideModal } from "./TarbiyahSadarNamazGuideModal";
import { TarbiyahUiStyleSelector } from "./TarbiyahUiStyleSelector";

interface TermWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  madrasaId: string;
  madrasaName: string;
  academicYear: string;
  availableClasses: string[];
  students?: Student[];
  existingCycles: TarbiyahCycle[];
  initialCloneSource?: TarbiyahCycle | null;
  initialEditDraft?: TarbiyahCycle | null;
  defaultPinSource?: StudentPinSourceType;
  onCreateCycle: (
    cycle: TarbiyahCycle,
    options?: { openWorkspace?: boolean; replaceId?: string }
  ) => Promise<boolean | void> | boolean | void;
  themeDark?: boolean;
}

type WizardStep = 1 | 2 | 3;

interface BuilderDraftPayload {
  step?: WizardStep;
  title: string;
  uiStyle?: TarbiyahUiStyle;
  allClassesMode: boolean;
  selectedClasses: string[];
  questions: TarbiyahQuestion[];
  startDate: string;
  endDate: string;
  dailyEnabled: boolean;
  parentDailyStartTime: string;
  parentDailyEndTime: string;
  teacherDailyStartTime: string;
  teacherDailyEndTime: string;
  skippedDates: string[];
  dailySlotPrefixMl?: string;
  weeklyEnabled: boolean;
  weeklyStartDay?: number;
  weeklyEndDay?: number;
  parentWeeklyWindow?: TarbiyahWeeklyRoleWindow;
  teacherWeeklyWindow?: TarbiyahWeeklyRoleWindow;
  weekOverrides?: Record<
    string,
    {
      parent?: TarbiyahWeeklyWeekOverride;
      teacher?: TarbiyahWeeklyWeekOverride;
    }
  >;
  skippedWeeks: string[];
  weeklySlotPrefixMl?: string;
  weeklySlotLabels?: Record<string, string>;
  customSchedules?: Partial<Record<TarbiyahCadenceBucketKey, TarbiyahCadenceSchedule>>;
  termEnabled: boolean;
  portalMode: "immediate" | "scheduled" | "hidden";
  visibleFrom: string;
  visibleUntil: string;
  resultMode: "manual" | "scheduled" | "auto_after_deadline";
  resultScheduledAt: string;
  allowParentEditBeforeDeadline?: boolean;
  allowUsthadParentUnlock?: boolean;
  updatedAt: string;
}

const WEEKDAYS = [
  { val: 0, label: "ഞായർ" },
  { val: 1, label: "തിങ്കൾ" },
  { val: 2, label: "ചൊവ്വ" },
  { val: 3, label: "ബുധൻ" },
  { val: 4, label: "വ്യാഴം" },
  { val: 5, label: "വെള്ളി" },
  { val: 6, label: "ശനി" },
];

function sanitizeWeeklyRoleWin(w: TarbiyahWeeklyRoleWindow): TarbiyahWeeklyRoleWindow {
  const out: TarbiyahWeeklyRoleWindow = {
    startDay: w.startDay ?? 4,
    endDay: w.endDay ?? 5,
  };
  if (w.startTime) out.startTime = w.startTime;
  if (w.endTime) out.endTime = w.endTime;
  return out;
}

function sanitizeWeekOverrides(
  raw:
    | Record<string, { parent?: TarbiyahWeeklyWeekOverride; teacher?: TarbiyahWeeklyWeekOverride }>
    | undefined,
  includeParent: boolean,
  includeTeacher: boolean
):
  | Record<string, { parent?: TarbiyahWeeklyWeekOverride; teacher?: TarbiyahWeeklyWeekOverride }>
  | undefined {
  if (!raw) return undefined;
  const cleaned: Record<
    string,
    { parent?: TarbiyahWeeklyWeekOverride; teacher?: TarbiyahWeeklyWeekOverride }
  > = {};
  Object.entries(raw).forEach(([wkKey, roleMap]) => {
    if (!roleMap) return;
    const entry: { parent?: TarbiyahWeeklyWeekOverride; teacher?: TarbiyahWeeklyWeekOverride } = {};
    if (includeParent && roleMap.parent) {
      const p: TarbiyahWeeklyWeekOverride = {};
      if (roleMap.parent.startYmd) p.startYmd = roleMap.parent.startYmd;
      if (roleMap.parent.endYmd) p.endYmd = roleMap.parent.endYmd;
      if (roleMap.parent.startDay !== undefined) p.startDay = roleMap.parent.startDay;
      if (roleMap.parent.endDay !== undefined) p.endDay = roleMap.parent.endDay;
      if (roleMap.parent.startTime !== undefined && roleMap.parent.startTime !== "") {
        p.startTime = roleMap.parent.startTime;
      } else if (roleMap.parent.startTime === "") {
        p.startTime = "";
      }
      if (roleMap.parent.endTime !== undefined && roleMap.parent.endTime !== "") {
        p.endTime = roleMap.parent.endTime;
      } else if (roleMap.parent.endTime === "") {
        p.endTime = "";
      }
      if (Object.keys(p).length > 0) entry.parent = p;
    }
    if (includeTeacher && roleMap.teacher) {
      const t: TarbiyahWeeklyWeekOverride = {};
      if (roleMap.teacher.startYmd) t.startYmd = roleMap.teacher.startYmd;
      if (roleMap.teacher.endYmd) t.endYmd = roleMap.teacher.endYmd;
      if (roleMap.teacher.startDay !== undefined) t.startDay = roleMap.teacher.startDay;
      if (roleMap.teacher.endDay !== undefined) t.endDay = roleMap.teacher.endDay;
      if (roleMap.teacher.startTime !== undefined && roleMap.teacher.startTime !== "") {
        t.startTime = roleMap.teacher.startTime;
      } else if (roleMap.teacher.startTime === "") {
        t.startTime = "";
      }
      if (roleMap.teacher.endTime !== undefined && roleMap.teacher.endTime !== "") {
        t.endTime = roleMap.teacher.endTime;
      } else if (roleMap.teacher.endTime === "") {
        t.endTime = "";
      }
      if (Object.keys(t).length > 0) entry.teacher = t;
    }
    if (entry.parent || entry.teacher) {
      cleaned[wkKey] = entry;
    }
  });
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

function addDaysYmd(baseYmd: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(baseYmd);
  const dt = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    : new Date();
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const mo = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${mo}-${d}`;
}

export default function TermWizardModal({
  isOpen,
  onClose,
  madrasaId,
  madrasaName,
  academicYear,
  availableClasses,
  students = [],
  existingCycles,
  initialCloneSource = null,
  initialEditDraft = null,
  defaultPinSource = "dob",
  onCreateCycle,
  themeDark = false,
}: TermWizardModalProps) {
  const draftStorageKey = `madrasa_tarbiyah_builder_draft_${madrasaId || "default"}`;
  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);
  const plus90Str = useMemo(() => addDaysYmd(todayStr, 90), [todayStr]);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const seedSource = initialEditDraft || initialCloneSource;

  const initialDraft = useMemo<BuilderDraftPayload | null>(() => {
    if (seedSource || typeof window === "undefined") return null;
    try {
      const raw = localStorage.getItem(draftStorageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as BuilderDraftPayload;
      if (parsed && typeof parsed === "object") return parsed;
    } catch {}
    return null;
  }, [draftStorageKey, seedSource]);

  const [step, setStep] = useState<WizardStep>(() => {
    if (seedSource) return 1;
    const savedStep = initialDraft?.step;
    return savedStep === 2 || savedStep === 3 ? savedStep : 1;
  });

  // Step 1: Name, Dates & Classes
  const [title, setTitle] = useState<string>(() => {
    if (initialEditDraft) return initialEditDraft.title || "";
    if (initialCloneSource) return `${initialCloneSource.title} (പകർപ്പ്)`;
    return initialDraft?.title || "";
  });
  const [uiStyle, setUiStyle] = useState<TarbiyahUiStyle>(() => {
    if (seedSource?.uiStyle === "gamified") return "gamified";
    if (initialDraft?.uiStyle === "gamified") return "gamified";
    return "classic";
  });
  const [allClassesMode, setAllClassesMode] = useState<boolean>(() => {
    if (seedSource) {
      return !seedSource.applicableClasses || seedSource.applicableClasses === "ALL";
    }
    return initialDraft ? initialDraft.allClassesMode : true;
  });
  const [selectedClasses, setSelectedClasses] = useState<string[]>(() => {
    if (seedSource && Array.isArray(seedSource.applicableClasses)) {
      return seedSource.applicableClasses.map((c) => normalizeTarbiyahClassName(c));
    }
    return initialDraft?.selectedClasses || [];
  });
  const [startDate, setStartDate] = useState<string>(
    seedSource?.startDate || initialDraft?.startDate || todayStr
  );
  const [endDate, setEndDate] = useState<string>(
    seedSource?.endDate || initialDraft?.endDate || plus90Str
  );

  // Step 2: Questions
  const [questions, setQuestions] = useState<TarbiyahQuestion[]>(() => {
    if (seedSource?.questions) return cloneTarbiyahQuestions(seedSource.questions);
    if (initialDraft?.questions) return cloneTarbiyahQuestions(initialDraft.questions);
    return [];
  });

  // Daily Role Default Schedules (auto-remembered from first Daily question)
  const seedDaily = seedSource?.cadenceSchedules?.daily;
  const legacyDailyStart = seedDaily?.dailyStartTime || (seedSource?.dailyTimeWindow?.enabled ? seedSource.dailyTimeWindow.startTime : "") || "";
  const legacyDailyEnd = seedDaily?.dailyEndTime || (seedSource?.dailyTimeWindow?.enabled ? seedSource.dailyTimeWindow.endTime : "") || "";

  const [dailyEnabled, setDailyEnabled] = useState<boolean>(
    seedDaily?.enabled ?? initialDraft?.dailyEnabled ?? true
  );
  const [parentDailyStartTime, setParentDailyStartTime] = useState<string>(
    seedDaily?.parentDailyStartTime || legacyDailyStart || initialDraft?.parentDailyStartTime || ""
  );
  const [parentDailyEndTime, setParentDailyEndTime] = useState<string>(
    seedDaily?.parentDailyEndTime || legacyDailyEnd || initialDraft?.parentDailyEndTime || ""
  );
  const [teacherDailyStartTime, setTeacherDailyStartTime] = useState<string>(
    seedDaily?.teacherDailyStartTime || legacyDailyStart || initialDraft?.teacherDailyStartTime || ""
  );
  const [teacherDailyEndTime, setTeacherDailyEndTime] = useState<string>(
    seedDaily?.teacherDailyEndTime || legacyDailyEnd || initialDraft?.teacherDailyEndTime || ""
  );
  const [skippedDates, setSkippedDates] = useState<string[]>(
    seedDaily?.skippedDates || initialDraft?.skippedDates || []
  );
  const [dailySlotPrefixMl, setDailySlotPrefixMl] = useState<string>(
    seedDaily?.slotPrefixMl || initialDraft?.dailySlotPrefixMl || ""
  );
  const [dayMonthFilter, setDayMonthFilter] = useState<string>("ALL");

  // Inline Question Creator state
  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [qTitleMl, setQTitleMl] = useState("");
  const [qDescMl, setQDescMl] = useState("");
  const [qTarget, setQTarget] = useState<TarbiyahQuestionTarget>("parent");
  const [qCadenceBucket, setQCadenceBucket] = useState<TarbiyahCadenceBucketKey>("daily");
  const [qAnswerType, setQAnswerType] = useState<TarbiyahAnswerType>("stars");
  const [qMaxPoints, setQMaxPoints] = useState(5);
  const [qStarCount, setQStarCount] = useState(5);
  const [qOptions, setQOptions] = useState<TarbiyahMcqOption[]>([]);
  const [qNamazConfig, setQNamazConfig] = useState<TarbiyahNamazConfig>(() =>
    createDefaultNamazConfig("five_waqt_rawatib")
  );
  const [showNamazGuideModal, setShowNamazGuideModal] = useState(false);
  const [qBonusEnabled, setQBonusEnabled] = useState(false);
  const [qBonusLabelMl, setQBonusLabelMl] = useState("");
  const [qBonusPoints, setQBonusPoints] = useState(2);
  const [qPinned, setQPinned] = useState(false);
  const [qParentStartTime, setQParentStartTime] = useState<string>(parentDailyStartTime);
  const [qParentEndTime, setQParentEndTime] = useState<string>(parentDailyEndTime);
  const [qTeacherStartTime, setQTeacherStartTime] = useState<string>(teacherDailyStartTime);
  const [qTeacherEndTime, setQTeacherEndTime] = useState<string>(teacherDailyEndTime);
  const [showCustomQuestionTime, setShowCustomQuestionTime] = useState<boolean>(false);
  const [questionTimeError, setQuestionTimeError] = useState<string | null>(null);

  // Weekly Category Schedule (Role-Gated Defaults + Per-Week Card Overrides)
  const seedWeekly = seedSource?.cadenceSchedules?.weekly;
  const [weeklyEnabled, setWeeklyEnabled] = useState<boolean>(
    seedWeekly?.enabled ?? initialDraft?.weeklyEnabled ?? true
  );
  const [parentWeeklyWindow, setParentWeeklyWindow] = useState<TarbiyahWeeklyRoleWindow>(() => ({
    startDay:
      seedWeekly?.parentWeeklyWindow?.startDay ??
      seedWeekly?.weeklyStartDay ??
      initialDraft?.parentWeeklyWindow?.startDay ??
      initialDraft?.weeklyStartDay ??
      4,
    endDay:
      seedWeekly?.parentWeeklyWindow?.endDay ??
      seedWeekly?.weeklyEndDay ??
      initialDraft?.parentWeeklyWindow?.endDay ??
      initialDraft?.weeklyEndDay ??
      5,
    startTime: seedWeekly?.parentWeeklyWindow?.startTime ?? initialDraft?.parentWeeklyWindow?.startTime ?? "",
    endTime: seedWeekly?.parentWeeklyWindow?.endTime ?? initialDraft?.parentWeeklyWindow?.endTime ?? "",
  }));
  const [teacherWeeklyWindow, setTeacherWeeklyWindow] = useState<TarbiyahWeeklyRoleWindow>(() => ({
    startDay:
      seedWeekly?.teacherWeeklyWindow?.startDay ??
      seedWeekly?.weeklyStartDay ??
      initialDraft?.teacherWeeklyWindow?.startDay ??
      initialDraft?.weeklyStartDay ??
      4,
    endDay:
      seedWeekly?.teacherWeeklyWindow?.endDay ??
      seedWeekly?.weeklyEndDay ??
      initialDraft?.teacherWeeklyWindow?.endDay ??
      initialDraft?.weeklyEndDay ??
      5,
    startTime: seedWeekly?.teacherWeeklyWindow?.startTime ?? initialDraft?.teacherWeeklyWindow?.startTime ?? "",
    endTime: seedWeekly?.teacherWeeklyWindow?.endTime ?? initialDraft?.teacherWeeklyWindow?.endTime ?? "",
  }));
  const [weekOverrides, setWeekOverrides] = useState<
    Record<string, { parent?: TarbiyahWeeklyWeekOverride; teacher?: TarbiyahWeeklyWeekOverride }>
  >(() => seedWeekly?.weekOverrides || initialDraft?.weekOverrides || {});
  const [skippedWeeks, setSkippedWeeks] = useState<string[]>(
    seedWeekly?.skippedWeeks || initialDraft?.skippedWeeks || []
  );
  const [weeklySlotPrefixMl, setWeeklySlotPrefixMl] = useState<string>(
    seedWeekly?.slotPrefixMl || initialDraft?.weeklySlotPrefixMl || ""
  );
  const [weeklySlotLabels, setWeeklySlotLabels] = useState<Record<string, string>>(
    seedWeekly?.slotLabels || initialDraft?.weeklySlotLabels || {}
  );
  const [customSchedules, setCustomSchedules] = useState<
    Partial<Record<TarbiyahCadenceBucketKey, TarbiyahCadenceSchedule>>
  >(() => {
    if (seedSource?.cadenceSchedules) {
      const out: Partial<Record<TarbiyahCadenceBucketKey, TarbiyahCadenceSchedule>> = {};
      ALL_TARBIYAH_CADENCE_BUCKETS.forEach((b) => {
        if (isCustomIntervalBucket(b) && seedSource.cadenceSchedules?.[b]) {
          out[b] = { ...seedSource.cadenceSchedules[b] };
        }
      });
      return out;
    }
    return initialDraft?.customSchedules || {};
  });

  // Term Toggle
  const [termEnabled, setTermEnabled] = useState<boolean>(
    seedSource?.cadenceSchedules?.term?.enabled ?? initialDraft?.termEnabled ?? true
  );

  // Portal Visibility & Result Publishing
  const [portalMode, setPortalMode] = useState<"immediate" | "scheduled" | "hidden">(
    seedSource?.portalVisibility?.mode || initialDraft?.portalMode || "immediate"
  );
  const [visibleFrom, setVisibleFrom] = useState<string>(
    seedSource?.portalVisibility?.visibleFrom || initialDraft?.visibleFrom || ""
  );
  const [visibleUntil, setVisibleUntil] = useState<string>(
    seedSource?.portalVisibility?.visibleUntil || initialDraft?.visibleUntil || ""
  );
  const [resultMode, setResultMode] = useState<"manual" | "scheduled" | "auto_after_deadline">(
    seedSource?.resultPublishConfig?.mode || initialDraft?.resultMode || "manual"
  );
  const [resultScheduledAt, setResultScheduledAt] = useState<string>(
    seedSource?.resultPublishConfig?.scheduledAt || initialDraft?.resultScheduledAt || ""
  );
  const [showParentPoints, setShowParentPoints] = useState<boolean>(
    seedSource?.resultPublishConfig?.showParentPoints !== false
  );
  const [allowParentEditBeforeDeadline, setAllowParentEditBeforeDeadline] = useState<boolean>(
    Boolean(seedSource?.allowParentEditBeforeDeadline ?? initialDraft?.allowParentEditBeforeDeadline ?? false)
  );
  const [allowUsthadParentUnlock, setAllowUsthadParentUnlock] = useState<boolean>(
    Boolean(seedSource?.allowUsthadParentUnlock ?? initialDraft?.allowUsthadParentUnlock ?? false)
  );

  const [autoSavedLabel, setAutoSavedLabel] = useState<string>(
    initialDraft ? "മുൻപ് നിർത്തിയ ഡ്രാഫ്റ്റ് പുനഃസ്ഥാപിച്ചു" : ""
  );
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<TarbiyahValidationError[]>([]);
  const [focusedFieldId, setFocusedFieldId] = useState<string | null>(null);
  const [savingWizard, setSavingWizard] = useState<boolean>(false);
  const [confirmPublishCycle, setConfirmPublishCycle] = useState<TarbiyahCycle | null>(null);

  const classes1To12 = useMemo(
    () => buildDefaultClasses1To12(availableClasses),
    [availableClasses]
  );

  const eligibleStudentsCount = useMemo(() => {
    const active = students.filter((s) => s && s.isActive !== false);
    if (allClassesMode || selectedClasses.length === 0) return active.length;
    const set = new Set(selectedClasses.map((c) => normalizeTarbiyahClassName(c)));
    return active.filter((s) => set.has(normalizeTarbiyahClassName(s.classLevel))).length;
  }, [students, allClassesMode, selectedClasses]);

  const activeQuestions = useMemo(
    () => questions.filter((q) => q && q.enabled !== false),
    [questions]
  );

  const cadenceRoleFlags = useMemo(() => {
    let hasDailyParent = false;
    let hasDailyTeacher = false;
    let hasWeeklyParent = false;
    let hasWeeklyTeacher = false;
    let hasCustom = false;
    let hasTerm = false;

    activeQuestions.forEach((q) => {
      const bucket = getQuestionCadenceBucket(q);
      if (bucket === "daily") {
        if (q.target === "parent" || q.target === "both") hasDailyParent = true;
        if (q.target === "teacher" || q.target === "both") hasDailyTeacher = true;
      } else if (bucket === "weekly") {
        if (q.target === "parent" || q.target === "both") hasWeeklyParent = true;
        if (q.target === "teacher" || q.target === "both") hasWeeklyTeacher = true;
      } else if (bucket === "term") {
        hasTerm = true;
      } else {
        hasCustom = true;
      }
    });

    return {
      hasDailyParent,
      hasDailyTeacher,
      hasAnyDaily: hasDailyParent || hasDailyTeacher,
      hasWeeklyParent,
      hasWeeklyTeacher,
      hasWeekly: hasWeeklyParent || hasWeeklyTeacher,
      hasCustom,
      hasTerm,
    };
  }, [activeQuestions]);

  const programDays = useMemo(
    () => enumerateProgramDays(startDate, endDate),
    [startDate, endDate]
  );

  const programMonths = useMemo(() => {
    const map = new Map<string, string>();
    programDays.forEach((d) => {
      if (!map.has(d.monthKey)) map.set(d.monthKey, d.monthLabelMl);
    });
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [programDays]);

  const activeDaysList = useMemo(
    () => programDays.filter((d) => !skippedDates.includes(d.ymd)),
    [programDays, skippedDates]
  );

  const visibleActiveDaysList = useMemo(() => {
    if (dayMonthFilter === "ALL") return activeDaysList;
    return activeDaysList.filter((d) => d.monthKey === dayMonthFilter);
  }, [activeDaysList, dayMonthFilter]);

  const removedDaysList = useMemo(
    () => programDays.filter((d) => skippedDates.includes(d.ymd)),
    [programDays, skippedDates]
  );

  const programWeeks = useMemo(
    () => enumerateProgramWeeks(startDate, endDate),
    [startDate, endDate]
  );

  const activeWeeksList = useMemo(
    () => programWeeks.filter((wk) => !skippedWeeks.includes(wk.weekKey)),
    [programWeeks, skippedWeeks]
  );

  const removedWeeksList = useMemo(
    () => programWeeks.filter((wk) => skippedWeeks.includes(wk.weekKey)),
    [programWeeks, skippedWeeks]
  );

  const periodSummary = useMemo(
    () =>
      computeProgramPeriodSummary({
        startDate,
        endDate,
        questions,
        skippedDates,
        skippedWeeks,
        dailyEnabled: cadenceRoleFlags.hasAnyDaily ? dailyEnabled : false,
        weeklyEnabled: cadenceRoleFlags.hasWeekly ? weeklyEnabled : false,
        termEnabled,
        cadenceSchedules: customSchedules,
      }),
    [
      startDate,
      endDate,
      questions,
      skippedDates,
      skippedWeeks,
      cadenceRoleFlags.hasAnyDaily,
      cadenceRoleFlags.hasWeekly,
      dailyEnabled,
      weeklyEnabled,
      termEnabled,
      customSchedules,
    ]
  );

  const draftPreviewCycle = useMemo<Partial<TarbiyahCycle>>(
    () => ({
      title,
      uiStyle,
      startDate,
      endDate,
      questions,
      portalVisibility: {
        mode: portalMode,
        ...(portalMode === "scheduled" && visibleFrom ? { visibleFrom } : {}),
        ...(portalMode === "scheduled" && visibleUntil ? { visibleUntil } : {}),
      },
      cadenceSchedules: {
        ...customSchedules,
        daily: {
          enabled: dailyEnabled,
          ...(cadenceRoleFlags.hasDailyParent && parentDailyStartTime
            ? { parentDailyStartTime }
            : cadenceRoleFlags.hasDailyParent
              ? { parentDailyStartTime: "" }
              : {}),
          ...(cadenceRoleFlags.hasDailyParent && parentDailyEndTime
            ? { parentDailyEndTime }
            : cadenceRoleFlags.hasDailyParent
              ? { parentDailyEndTime: "" }
              : {}),
          ...(cadenceRoleFlags.hasDailyTeacher && teacherDailyStartTime
            ? { teacherDailyStartTime }
            : cadenceRoleFlags.hasDailyTeacher
              ? { teacherDailyStartTime: "" }
              : {}),
          ...(cadenceRoleFlags.hasDailyTeacher && teacherDailyEndTime
            ? { teacherDailyEndTime }
            : cadenceRoleFlags.hasDailyTeacher
              ? { teacherDailyEndTime: "" }
              : {}),
          ...(dailySlotPrefixMl ? { slotPrefixMl: dailySlotPrefixMl } : {}),
          ...(skippedDates.length > 0 ? { skippedDates } : {}),
        },
        weekly: {
          enabled: weeklyEnabled,
          weeklyStartDay: parentWeeklyWindow.startDay ?? teacherWeeklyWindow.startDay ?? 4,
          weeklyEndDay: parentWeeklyWindow.endDay ?? teacherWeeklyWindow.endDay ?? 5,
          parentWeeklyWindow: sanitizeWeeklyRoleWin(parentWeeklyWindow),
          teacherWeeklyWindow: sanitizeWeeklyRoleWin(teacherWeeklyWindow),
          weekOverrides,
          ...(weeklySlotPrefixMl ? { slotPrefixMl: weeklySlotPrefixMl } : {}),
          ...(Object.keys(weeklySlotLabels).length > 0 ? { slotLabels: weeklySlotLabels } : {}),
          ...(skippedWeeks.length > 0 ? { skippedWeeks } : {}),
        },
      },
      resultPublishConfig: {
        mode: resultMode,
        showParentPoints,
        ...(resultMode === "scheduled" && resultScheduledAt ? { scheduledAt: resultScheduledAt } : {}),
      },
    }),
    [
      title,
      uiStyle,
      startDate,
      endDate,
      questions,
      portalMode,
      visibleFrom,
      visibleUntil,
      dailyEnabled,
      cadenceRoleFlags.hasDailyParent,
      cadenceRoleFlags.hasDailyTeacher,
      parentDailyStartTime,
      parentDailyEndTime,
      teacherDailyStartTime,
      teacherDailyEndTime,
      dailySlotPrefixMl,
      skippedDates,
      weeklyEnabled,
      parentWeeklyWindow,
      teacherWeeklyWindow,
      weekOverrides,
      weeklySlotPrefixMl,
      weeklySlotLabels,
      skippedWeeks,
      customSchedules,
      resultMode,
      resultScheduledAt,
      showParentPoints,
    ]
  );

  const liveValidation = useMemo(
    () => validateTarbiyahCycleDeadlines(draftPreviewCycle, { requireQuestions: false }),
    [draftPreviewCycle]
  );

  const editDiffs = useMemo(
    () =>
      initialEditDraft && confirmPublishCycle
        ? computeTarbiyahCycleDiffs(initialEditDraft, confirmPublishCycle)
        : [],
    [initialEditDraft, confirmPublishCycle]
  );

  // Keep month filter valid when program dates change
  useEffect(() => {
    if (dayMonthFilter !== "ALL" && !programMonths.some((m) => m.key === dayMonthFilter)) {
      setDayMonthFilter("ALL");
    }
  }, [dayMonthFilter, programMonths]);

  // Auto-save builder progress silently when creating fresh
  useEffect(() => {
    if (!isOpen || seedSource || typeof window === "undefined") return;
    const payload: BuilderDraftPayload = {
      step,
      title,
      uiStyle,
      allClassesMode,
      selectedClasses,
      questions,
      startDate,
      endDate,
      dailyEnabled,
      parentDailyStartTime,
      parentDailyEndTime,
      teacherDailyStartTime,
      teacherDailyEndTime,
      skippedDates,
      dailySlotPrefixMl,
      weeklyEnabled,
      weeklyStartDay: parentWeeklyWindow.startDay ?? teacherWeeklyWindow.startDay ?? 4,
      weeklyEndDay: parentWeeklyWindow.endDay ?? teacherWeeklyWindow.endDay ?? 5,
      parentWeeklyWindow,
      teacherWeeklyWindow,
      weekOverrides,
      skippedWeeks,
      weeklySlotPrefixMl,
      weeklySlotLabels,
      customSchedules,
      termEnabled,
      portalMode,
      visibleFrom,
      visibleUntil,
      resultMode,
      resultScheduledAt,
      allowParentEditBeforeDeadline,
      allowUsthadParentUnlock,
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(draftStorageKey, JSON.stringify(payload));
      setAutoSavedLabel("ഡ്രാഫ്റ്റ് സ്വയം സേവ് ആയി");
    } catch {}
  }, [
    isOpen,
    seedSource,
    draftStorageKey,
    step,
    title,
    uiStyle,
    allClassesMode,
    selectedClasses,
    questions,
    startDate,
    endDate,
    dailyEnabled,
    parentDailyStartTime,
    parentDailyEndTime,
    teacherDailyStartTime,
    teacherDailyEndTime,
    skippedDates,
    dailySlotPrefixMl,
    weeklyEnabled,
    parentWeeklyWindow,
    teacherWeeklyWindow,
    weekOverrides,
    skippedWeeks,
    weeklySlotPrefixMl,
    weeklySlotLabels,
    customSchedules,
    termEnabled,
    portalMode,
    visibleFrom,
    visibleUntil,
    resultMode,
    resultScheduledAt,
    allowParentEditBeforeDeadline,
    allowUsthadParentUnlock,
  ]);

  if (!isOpen) return null;

  const clearLocalDraft = () => {
    try {
      localStorage.removeItem(draftStorageKey);
    } catch {}
  };

  const scrollBodyToTop = () => {
    scrollBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const focusCls = (id: string) =>
    focusedFieldId === id ? "ring-2 ring-rose-500 border-rose-500" : "";

  const jumpToError = (err: TarbiyahValidationError) => {
    if (err.wizardStep !== step) {
      setStep(err.wizardStep);
    }
    setFocusedFieldId(err.targetId);
    setTimeout(() => {
      const el = document.getElementById(err.targetId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 90);
    setTimeout(() => {
      setFocusedFieldId((cur) => (cur === err.targetId ? null : cur));
    }, 2600);
  };

  const renderInlineFieldErrors = (fields: string[], targetId?: string) => {
    const matched = liveValidation.errors.filter(
      (err) => fields.includes(err.field) && (!targetId || err.targetId === targetId)
    );
    if (matched.length === 0) return null;
    return (
      <div className="space-y-1.5 pt-1">
        {matched.map((err, i) => (
          <div
            key={`${err.targetId}_${i}`}
            className="p-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/40 text-xs space-y-1"
          >
            <div className="flex items-start gap-1.5 font-bold text-rose-800 dark:text-rose-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span>കാരണം: {err.messageMl}</span>
            </div>
            <div className="flex items-start gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 pl-5">
              <Wrench className="w-3 h-3 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                <strong className="text-emerald-700 dark:text-emerald-400">പരിഹാരം: </strong>
                {err.resolutionMl}
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const handleResetFresh = () => {
    clearLocalDraft();
    setStep(1);
    setTitle("");
    setUiStyle("classic");
    setAllClassesMode(true);
    setSelectedClasses([]);
    setQuestions([]);
    setStartDate(todayStr);
    setEndDate(plus90Str);
    setParentDailyStartTime("");
    setParentDailyEndTime("");
    setTeacherDailyStartTime("");
    setTeacherDailyEndTime("");
    setQParentStartTime("");
    setQParentEndTime("");
    setQTeacherStartTime("");
    setQTeacherEndTime("");
    setShowCustomQuestionTime(false);
    setQuestionTimeError(null);
    setSkippedDates([]);
    setDailySlotPrefixMl("");
    setParentWeeklyWindow({ startDay: 4, endDay: 5, startTime: "", endTime: "" });
    setTeacherWeeklyWindow({ startDay: 4, endDay: 5, startTime: "", endTime: "" });
    setWeekOverrides({});
    setSkippedWeeks([]);
    setWeeklySlotPrefixMl("");
    setWeeklySlotLabels({});
    setCustomSchedules({});
    setPortalMode("immediate");
    setVisibleFrom("");
    setVisibleUntil("");
    setResultMode("manual");
    setResultScheduledAt("");
    setAllowParentEditBeforeDeadline(false);
    setAllowUsthadParentUnlock(false);
    setDayMonthFilter("ALL");
    setValidationMsg(null);
    setValidationErrors([]);
    setFocusedFieldId(null);
    setAutoSavedLabel("പുതിയ ഫോം തുടങ്ങി");
  };

  const validateStep1 = (): boolean => {
    const step1Errs = liveValidation.errors.filter((e) => e.wizardStep === 1);
    if (step1Errs.length > 0) {
      setValidationErrors(step1Errs);
      setValidationMsg(null);
      jumpToError(step1Errs[0]);
      return false;
    }
    if (!allClassesMode && selectedClasses.length === 0) {
      setValidationErrors([]);
      setValidationMsg("കുറഞ്ഞത് ഒരു ക്ലാസ് തിരഞ്ഞെടുക്കുക അല്ലെങ്കിൽ 'എല്ലാ ക്ലാസുകളും' ഓൺ ആക്കുക.");
      return false;
    }
    setValidationErrors([]);
    setValidationMsg(null);
    return true;
  };

  const validateStep2 = (): boolean => {
    if (activeQuestions.length === 0) {
      setValidationErrors([]);
      setValidationMsg(
        qTitleMl.trim()
          ? "മുകളിലെ ചോദ്യം '+ ചോദ്യം ലിസ്റ്റിലേക്ക് ചേർക്കുക' അമർത്തി ലിസ്റ്റിൽ ചേർക്കുക."
          : "ചുരുങ്ങിയത് ഒരു ചോദ്യമെങ്കിലും നിർമ്മിക്കുക."
      );
      return false;
    }
    const step2Errs = liveValidation.errors.filter((e) => e.wizardStep === 2);
    if (step2Errs.length > 0) {
      setValidationErrors(step2Errs);
      setValidationMsg(null);
      jumpToError(step2Errs[0]);
      return false;
    }
    setValidationErrors([]);
    setValidationMsg(null);
    return true;
  };

  const goToStep = (targetStep: WizardStep) => {
    if (targetStep === step) return;
    if (targetStep < step) {
      setValidationMsg(null);
      setValidationErrors([]);
      setStep(targetStep);
      scrollBodyToTop();
      return;
    }
    if (step === 1 && !validateStep1()) return;
    if (targetStep === 3 && !validateStep2()) return;
    setValidationMsg(null);
    setValidationErrors([]);
    setStep(targetStep);
    scrollBodyToTop();
  };

  const toggleClass = (cls: string) => {
    setSelectedClasses((prev) =>
      prev.includes(cls) ? prev.filter((x) => x !== cls) : [...prev, cls]
    );
  };

  const resetQuestionCreator = (overrideDefaults?: {
    pStart?: string;
    pEnd?: string;
    tStart?: string;
    tEnd?: string;
  }) => {
    setEditingQId(null);
    setQTitleMl("");
    setQDescMl("");
    setQTarget("parent");
    setQCadenceBucket("daily");
    setQAnswerType("stars");
    setQMaxPoints(5);
    setQStarCount(5);
    setQOptions([]);
    setQNamazConfig(createDefaultNamazConfig("five_waqt_rawatib"));
    setQBonusEnabled(false);
    setQBonusLabelMl("");
    setQBonusPoints(2);
    setQPinned(false);
    setQParentStartTime(overrideDefaults?.pStart ?? parentDailyStartTime);
    setQParentEndTime(overrideDefaults?.pEnd ?? parentDailyEndTime);
    setQTeacherStartTime(overrideDefaults?.tStart ?? teacherDailyStartTime);
    setQTeacherEndTime(overrideDefaults?.tEnd ?? teacherDailyEndTime);
    setShowCustomQuestionTime(false);
    setQuestionTimeError(null);
  };

  const handleQTypeChange = (nextType: TarbiyahAnswerType) => {
    setQAnswerType(nextType);
    const defs = createQuestionDefaultsForType(nextType);
    if (defs.cadence) {
      const nextB = getQuestionCadenceBucket({ cadence: defs.cadence, intervalDays: defs.intervalDays });
      setQCadenceBucket(nextB);
      if (nextB === "daily") {
        if (!qParentStartTime && parentDailyStartTime) setQParentStartTime(parentDailyStartTime);
        if (!qParentEndTime && parentDailyEndTime) setQParentEndTime(parentDailyEndTime);
        if (!qTeacherStartTime && teacherDailyStartTime) setQTeacherStartTime(teacherDailyStartTime);
        if (!qTeacherEndTime && teacherDailyEndTime) setQTeacherEndTime(teacherDailyEndTime);
      }
    }
    if (defs.maxPoints !== undefined) setQMaxPoints(defs.maxPoints);
    if (defs.starCount !== undefined) setQStarCount(defs.starCount);
    setQOptions(defs.options ? defs.options.map((o) => ({ ...o })) : []);
    if (nextType === "namaz_options") {
      setQNamazConfig(normalizeNamazConfigForForm(defs.namazConfig, "five_waqt_rawatib"));
      setQBonusEnabled(false);
    }
  };

  const handleAddOrUpdateQuestion = () => {
    if (!qTitleMl.trim()) {
      setValidationMsg("ചോദ്യത്തിന്റെ പേര് നൽകുക.");
      return;
    }

    const dailyTimeBySide: TarbiyahQuestion["dailyTimeBySide"] = {};
    if (qCadenceBucket === "daily" && showCustomQuestionTime) {
      if (qTarget === "parent" || qTarget === "both") {
        const ps = qParentStartTime.trim();
        const pe = qParentEndTime.trim();
        if ((ps && !pe) || (!ps && pe)) {
          setQuestionTimeError("രക്ഷിതാവിന്റെ പ്രത്യേക സമയത്തിൽ തുടക്കവും അവസാനവും രണ്ടും നൽകുക.");
          return;
        }
        if (ps && pe && ps === pe) {
          setQuestionTimeError("രക്ഷിതാവിന്റെ ആരംഭ സമയവും അവസാന സമയവും ഒന്നാകാൻ പാടില്ല.");
          return;
        }
        if (ps && pe) {
          dailyTimeBySide.parent = { startTime: ps, endTime: pe };
        }
      }
      if (qTarget === "teacher" || qTarget === "both") {
        const ts = qTeacherStartTime.trim();
        const te = qTeacherEndTime.trim();
        if ((ts && !te) || (!ts && te)) {
          setQuestionTimeError("ഉസ്താദിന്റെ പ്രത്യേക സമയത്തിൽ തുടക്കവും അവസാനവും രണ്ടും നൽകുക.");
          return;
        }
        if (ts && te && ts === te) {
          setQuestionTimeError("ഉസ്താദിന്റെ ആരംഭ സമയവും അവസാന സമയവും ഒന്നാകാൻ പാടില്ല.");
          return;
        }
        if (ts && te) {
          dailyTimeBySide.teacher = { startTime: ts, endTime: te };
        }
      }
    }

    setQuestionTimeError(null);
    setValidationMsg(null);
    setValidationErrors([]);

    const sanitizedNamazConfig: TarbiyahNamazConfig | undefined =
      qAnswerType === "namaz_options"
        ? {
            ...qNamazConfig,
            extraWaqtItems:
              qNamazConfig.mode === "five_waqt_rawatib"
                ? (qNamazConfig.extraWaqtItems || [])
                    .map((it) => ({
                      ...it,
                      labelMl: String(it.labelMl || "").trim(),
                      points: Math.max(0.5, Number(it.points) || 1),
                      waqts: Array.isArray(it.waqts) ? it.waqts : [],
                    }))
                    .filter((it) => it.labelMl.length > 0 && it.waqts.length > 0)
                : [],
          }
        : undefined;

    const effectiveQOptions: TarbiyahMcqOption[] =
      qAnswerType === "namaz_options" && sanitizedNamazConfig?.mode === "simple"
        ? [
            {
              label: "yes",
              labelMl: "നിസ്കരിച്ചു",
              points: Math.max(0, Number(sanitizedNamazConfig.simplePoints?.yes ?? 10)),
            },
            {
              label: "no",
              labelMl: "ഇല്ല",
              points: Math.max(0, Number(sanitizedNamazConfig.simplePoints?.no ?? 0)),
            },
          ]
        : qOptions;

    const computedMax =
      qAnswerType === "namaz_options"
        ? computeTarbiyahQuestionMaxPoints({
            answerType: "namaz_options",
            namazConfig: sanitizedNamazConfig,
            options: effectiveQOptions,
            maxPoints: qMaxPoints,
          })
        : qAnswerType === "stars"
          ? Math.max(1, Number(qMaxPoints) || 5)
          : effectiveQOptions.length > 0 && qAnswerType === "checklist_points"
            ? Math.max(
                effectiveQOptions.reduce((s, o) => s + Math.max(0, Number(o.points) || 0), 0),
                1
              )
            : effectiveQOptions.length > 0 &&
                (qAnswerType === "mcq_points" ||
                  qAnswerType === "grade_pills" ||
                  qAnswerType === "yes_no")
              ? Math.max(...effectiveQOptions.map((o) => Number(o.points) || 0), 1)
              : Math.max(1, Number(qMaxPoints) || 5);

    const hasDailySideOverride = Boolean(dailyTimeBySide.parent || dailyTimeBySide.teacher);
    const prevQ = editingQId ? questions.find((x) => x.id === editingQId) : undefined;

    const cadFields = bucketToQuestionCadenceFields(qCadenceBucket);
    const nextQ: TarbiyahQuestion = {
      id: editingQId || `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      title: qTitleMl.trim(),
      titleMl: qTitleMl.trim(),
      ...(qDescMl.trim() ? { descriptionMl: qDescMl.trim() } : {}),
      target: qTarget,
      cadence: cadFields.cadence,
      ...(cadFields.intervalDays ? { intervalDays: cadFields.intervalDays } : {}),
      ...(prevQ?.category ? { category: prevQ.category } : {}),
      ...(hasDailySideOverride ? { dailyTimeBySide } : {}),
      answerType: qAnswerType,
      maxPoints: computedMax,
      pinned: qPinned,
      ...(qAnswerType === "stars" ? { starCount: qStarCount } : {}),
      ...(effectiveQOptions.length > 0 ? { options: effectiveQOptions } : {}),
      ...(qAnswerType === "namaz_options" && sanitizedNamazConfig ? { namazConfig: sanitizedNamazConfig } : {}),
      ...(qAnswerType !== "namaz_options" && qBonusEnabled && qBonusPoints > 0
        ? {
            bonusConfig: {
              enabled: true,
              labelMl: qBonusLabelMl.trim() || "ബോണസ് പ്രവർത്തനം",
              points: Math.max(1, Number(qBonusPoints) || 2),
            },
          }
        : {}),
      order: editingQId ? prevQ?.order || questions.length + 1 : questions.length + 1,
      enabled: true,
    };

    setQuestions((prev) => {
      const updated = editingQId
        ? prev.map((x) => (x.id === editingQId ? nextQ : x))
        : [...prev, nextQ];
      return updated.map((q, i) => ({ ...q, order: i + 1 }));
    });
    resetQuestionCreator();
  };

  const editQuestion = (q: TarbiyahQuestion) => {
    const bucket = getQuestionCadenceBucket(q);
    const hasOverride = Boolean(q.dailyTimeBySide?.parent || q.dailyTimeBySide?.teacher);
    const pw = hasOverride
      ? q.dailyTimeBySide?.parent
      : resolveQuestionDailyWindow(draftPreviewCycle, q, "parent");
    const tw = hasOverride
      ? q.dailyTimeBySide?.teacher
      : resolveQuestionDailyWindow(draftPreviewCycle, q, "teacher");
    const effMax =
      q.answerType === "stars"
        ? Number(q.maxPoints) > 0
          ? Number(q.maxPoints)
          : (q.starCount || 5) * (q.pointsPerStar || 1)
        : q.maxPoints || 5;
    setEditingQId(q.id);
    setQTitleMl(q.titleMl || "");
    setQDescMl(q.descriptionMl || "");
    setQTarget(q.target);
    setQCadenceBucket(bucket);
    setQAnswerType(q.answerType);
    setQMaxPoints(effMax);
    setQStarCount(q.starCount || 5);
    setQOptions(q.options ? q.options.map((o) => ({ ...o })) : []);
    setQNamazConfig(
      normalizeNamazConfigForForm(
        q.namazConfig,
        q.answerType === "namaz_options" ? "five_waqt" : "five_waqt_rawatib",
        q.options
      )
    );
    setQBonusEnabled(q.answerType !== "namaz_options" && Boolean(q.bonusConfig?.enabled));
    setQBonusLabelMl(q.bonusConfig?.labelMl || "");
    setQBonusPoints(q.bonusConfig?.points || 2);
    setQPinned(Boolean(q.pinned));
    setShowCustomQuestionTime(hasOverride);
    setQuestionTimeError(null);
    setQParentStartTime(pw?.startTime || parentDailyStartTime || "");
    setQParentEndTime(pw?.endTime || parentDailyEndTime || "");
    setQTeacherStartTime(tw?.startTime || teacherDailyStartTime || "");
    setQTeacherEndTime(tw?.endTime || teacherDailyEndTime || "");
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    setQuestions((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next.map((q, i) => ({ ...q, order: i + 1 }));
    });
  };

  const toggleSkippedDate = (ymd: string) => {
    setSkippedDates((prev) =>
      prev.includes(ymd) ? prev.filter((d) => d !== ymd) : [...prev, ymd].sort()
    );
  };

  const toggleSkippedWeek = (weekKey: string) => {
    setSkippedWeeks((prev) =>
      prev.includes(weekKey) ? prev.filter((w) => w !== weekKey) : [...prev, weekKey]
    );
  };

  const buildCycleObject = (asDraft: boolean): TarbiyahCycle | null => {
    const cleanTitle = title.trim();
    const applicable: string[] | "ALL" =
      allClassesMode || selectedClasses.length === 0 ? "ALL" : selectedClasses;

    const finalQuestions =
      questions.length > 0 ? questions : asDraft ? [] : cloneTarbiyahQuestions(DEFAULT_TARBIYAH_QUESTIONS);

    const startTs = parseDeadlineTimestampMs(startDate);
    const isFutureStart = startTs !== null && Date.now() < startTs;

    const created = createBlankTarbiyahCycle({
      madrasaId,
      madrasaName,
      academicYear,
      title: cleanTitle || (asDraft ? "ഡ്രാഫ്റ്റ് തർബിയ്യത്ത്" : ""),
      frequency: "term_based",
      startDate,
      endDate,
      teacherStartDate: startDate,
      parentStartDate: startDate,
      teacherDeadline: endDate,
      parentDeadline: endDate,
      applicableClasses: applicable,
      portalVisibilityMode: portalMode,
      visibleFrom: portalMode === "scheduled" ? visibleFrom || undefined : undefined,
      visibleUntil: portalMode === "scheduled" ? visibleUntil || undefined : undefined,
      parentPinSource: initialEditDraft?.parentPinSource || defaultPinSource,
      parentSecurityEnabled: (initialEditDraft?.parentPinSource || defaultPinSource) !== "open_access",
      questions: [],
      sortOrder: existingCycles.length + 1,
      uiStyle,
      status: asDraft
        ? "draft"
        : initialEditDraft?.isArchived
          ? "archived"
          : isFutureStart || (portalMode === "scheduled" && visibleFrom)
            ? "scheduled"
            : "active",
    });

    if (initialEditDraft) {
      created.id = initialEditDraft.id;
      created.schemaVersion = initialEditDraft.schemaVersion ?? created.schemaVersion;
      created.cycleNumber = initialEditDraft.cycleNumber ?? created.cycleNumber;
      created.sortOrder = initialEditDraft.sortOrder ?? created.sortOrder;
      created.createdAt = initialEditDraft.createdAt || created.createdAt;
      created.isArchived = asDraft ? false : Boolean(initialEditDraft.isArchived);
      created.isPublishedBySadar = Boolean(initialEditDraft.isPublishedBySadar);
      created.isParentWindowOpen =
        initialEditDraft.isParentWindowOpen ?? created.isParentWindowOpen;
      created.isTeacherWindowOpen =
        initialEditDraft.isTeacherWindowOpen ?? created.isTeacherWindowOpen;
      created.includeExamMarksInBestStudent =
        initialEditDraft.includeExamMarksInBestStudent ?? created.includeExamMarksInBestStudent;
      created.teamSpiritEnabled =
        initialEditDraft.teamSpiritEnabled ?? created.teamSpiritEnabled;
      if (initialEditDraft.allowParentEditBeforeDeadline !== undefined) {
        created.allowParentEditBeforeDeadline = initialEditDraft.allowParentEditBeforeDeadline;
      }
      if (initialEditDraft.allowUsthadParentUnlock !== undefined) {
        created.allowUsthadParentUnlock = initialEditDraft.allowUsthadParentUnlock;
      }
      if (initialEditDraft.repeatRule !== undefined) {
        created.repeatRule = initialEditDraft.repeatRule;
      }
      if (initialEditDraft.termCode) {
        created.termCode = initialEditDraft.termCode;
      }
      created.records = initialEditDraft.records || {};
      created.publishHistory = initialEditDraft.publishHistory || [];
      created.classParentOverrides = initialEditDraft.classParentOverrides || {};
      created.unlockedParentStudentIds = initialEditDraft.unlockedParentStudentIds || {};
    }

    created.allowParentEditBeforeDeadline = Boolean(allowParentEditBeforeDeadline);
    created.allowUsthadParentUnlock = Boolean(allowUsthadParentUnlock);

    created.questions = cloneTarbiyahQuestions(finalQuestions);

    const hasParentDef =
      cadenceRoleFlags.hasDailyParent && Boolean(parentDailyStartTime && parentDailyEndTime);
    const hasTeacherDef =
      cadenceRoleFlags.hasDailyTeacher && Boolean(teacherDailyStartTime && teacherDailyEndTime);

    const cleanedWeekOverrides = sanitizeWeekOverrides(
      weekOverrides,
      cadenceRoleFlags.hasWeeklyParent,
      cadenceRoleFlags.hasWeeklyTeacher
    );
    const cleanParentWeekly = sanitizeWeeklyRoleWin(parentWeeklyWindow);
    const cleanTeacherWeekly = sanitizeWeeklyRoleWin(teacherWeeklyWindow);

    created.cadenceSchedules = {
      ...customSchedules,
      daily: {
        enabled: cadenceRoleFlags.hasAnyDaily ? dailyEnabled : true,
        ...(cadenceRoleFlags.hasDailyParent
          ? { parentDailyStartTime, parentDailyEndTime }
          : {}),
        ...(cadenceRoleFlags.hasDailyTeacher
          ? { teacherDailyStartTime, teacherDailyEndTime }
          : {}),
        ...(hasParentDef
          ? { dailyStartTime: parentDailyStartTime, dailyEndTime: parentDailyEndTime }
          : hasTeacherDef
            ? { dailyStartTime: teacherDailyStartTime, dailyEndTime: teacherDailyEndTime }
            : {}),
        ...(dailySlotPrefixMl.trim() ? { slotPrefixMl: dailySlotPrefixMl.trim() } : {}),
        ...(cadenceRoleFlags.hasAnyDaily && skippedDates.length > 0 ? { skippedDates } : {}),
      },
      weekly: {
        enabled: cadenceRoleFlags.hasWeekly ? weeklyEnabled : true,
        ...(cadenceRoleFlags.hasWeekly
          ? {
              weeklyStartDay:
                (cadenceRoleFlags.hasWeeklyParent
                  ? cleanParentWeekly.startDay
                  : cleanTeacherWeekly.startDay) ?? 4,
              weeklyEndDay:
                (cadenceRoleFlags.hasWeeklyParent
                  ? cleanParentWeekly.endDay
                  : cleanTeacherWeekly.endDay) ?? 5,
            }
          : {}),
        ...(cadenceRoleFlags.hasWeeklyParent ? { parentWeeklyWindow: cleanParentWeekly } : {}),
        ...(cadenceRoleFlags.hasWeeklyTeacher ? { teacherWeeklyWindow: cleanTeacherWeekly } : {}),
        ...(cadenceRoleFlags.hasWeekly && cleanedWeekOverrides
          ? { weekOverrides: cleanedWeekOverrides }
          : {}),
        ...(weeklySlotPrefixMl.trim() ? { slotPrefixMl: weeklySlotPrefixMl.trim() } : {}),
        ...(Object.keys(weeklySlotLabels).length > 0 ? { slotLabels: weeklySlotLabels } : {}),
        ...(cadenceRoleFlags.hasWeekly && skippedWeeks.length > 0 ? { skippedWeeks } : {}),
      },
      term: {
        enabled: termEnabled,
        startDate,
        endDate,
      },
    };
    created.dailyTimeWindow = {
      enabled: Boolean(hasParentDef),
      startTime: hasParentDef ? parentDailyStartTime : "",
      endTime: hasParentDef ? parentDailyEndTime : "",
    };

    const basePublishCfg: NonNullable<TarbiyahCycle["resultPublishConfig"]> =
      initialEditDraft?.resultPublishConfig || created.resultPublishConfig || { mode: resultMode };
    const { scheduledAt: _prevScheduledAt, ...cleanBasePublishCfg } = basePublishCfg;
    created.resultPublishConfig = {
      ...cleanBasePublishCfg,
      mode: resultMode,
      showParentPoints,
      ...(resultMode === "scheduled" && resultScheduledAt ? { scheduledAt: resultScheduledAt } : {}),
    };

    if (!asDraft) {
      const valRes = validateTarbiyahCycleDeadlines(created, { requireQuestions: true });
      if (!valRes.isValid) {
        setValidationErrors(valRes.errors);
        setValidationMsg(null);
        return null;
      }
      if (!allClassesMode && selectedClasses.length === 0) {
        setValidationErrors([]);
        setValidationMsg("കുറഞ്ഞത് ഒരു ക്ലാസ് തിരഞ്ഞെടുക്കുക അല്ലെങ്കിൽ 'എല്ലാ ക്ലാസുകളും' ഓൺ ആക്കുക.");
        return null;
      }
    }

    setValidationErrors([]);
    setValidationMsg(null);
    return created;
  };

  const handleSaveAsDraftCycle = async () => {
    const obj = buildCycleObject(true);
    if (!obj || savingWizard) return;
    setSavingWizard(true);
    try {
      const ok = await onCreateCycle(obj, { openWorkspace: false, replaceId: initialEditDraft?.id });
      if (ok !== false) {
        clearLocalDraft();
        onClose();
      }
    } finally {
      setSavingWizard(false);
    }
  };

  const handlePublishAndOpen = () => {
    const obj = buildCycleObject(false);
    if (!obj) return;
    setConfirmPublishCycle(obj);
  };

  const handleConfirmPublish = async () => {
    if (!confirmPublishCycle || savingWizard) return;
    setSavingWizard(true);
    try {
      const ok = await onCreateCycle(confirmPublishCycle, {
        openWorkspace: true,
        replaceId: initialEditDraft?.id,
      });
      if (ok !== false) {
        clearLocalDraft();
        setConfirmPublishCycle(null);
        onClose();
      } else {
        setConfirmPublishCycle(null);
      }
    } finally {
      setSavingWizard(false);
    }
  };

  const modalBg = themeDark
    ? "bg-slate-900 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";
  const sectionBg = themeDark
    ? "bg-slate-950/60 border-slate-800"
    : "bg-slate-50/80 border-slate-200";
  const inputCls = themeDark
    ? "bg-slate-950 border-slate-800 text-white focus:border-emerald-500"
    : "bg-white border-slate-200 text-slate-900 focus:border-emerald-600";

  const stepTabs: Array<{ id: WizardStep; label: string }> = [
    { id: 1, label: "1. പേരും തീയതിയും" },
    { id: 2, label: `2. ചോദ്യങ്ങൾ (${activeQuestions.length})` },
    { id: 3, label: "3. പൂർത്തിയാക്കൽ" },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className={`w-full sm:max-w-3xl max-h-[94vh] rounded-t-2xl sm:rounded-2xl border flex flex-col overflow-hidden ${modalBg}`}>
        {/* Compact Sticky Header */}
        <div className="px-4 sm:px-6 pt-3.5 pb-3 border-b border-slate-200 dark:border-slate-800 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black flex items-center gap-2 truncate">
                <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {initialEditDraft
                    ? initialEditDraft.status === "draft"
                      ? "ഡ്രാഫ്റ്റ് തർബിയ്യത്ത് തുടരുക"
                      : "തർബിയ്യത്ത് എഡിറ്റ് ചെയ്യുക"
                    : initialCloneSource
                      ? "തർബിയ്യത്ത് ഡ്യൂപ്ലിക്കേറ്റ് ചെയ്യുക"
                      : "പുതിയ തർബിയ്യത്ത് നിർമ്മിക്കുക"}
                </span>
              </h3>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2 tabular-nums">
                <span>{autoSavedLabel || "3 ലളിതമായ ഘട്ടങ്ങളിലൂടെ തർബിയ്യത്ത് നിർമ്മിക്കാം"}</span>
                {!seedSource && (title || questions.length > 0) && (
                  <button
                    type="button"
                    onClick={handleResetFresh}
                    className="text-rose-600 dark:text-rose-400 font-bold underline cursor-pointer"
                  >
                    പുതിയത് തുടങ്ങുക
                  </button>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label="അടയ്ക്കുക"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 3-Step Segmented Navigation */}
          <div className={`grid grid-cols-3 gap-1 p-1 rounded-2xl border ${sectionBg}`}>
            {stepTabs.map((t) => {
              const isActive = step === t.id;
              const isCompleted = step > t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => goToStep(t.id)}
                  className={`min-h-[38px] px-2 rounded-xl text-xs font-extrabold transition cursor-pointer whitespace-nowrap truncate tabular-nums ${
                    isActive
                      ? "bg-emerald-600 text-white"
                      : isCompleted
                        ? themeDark
                          ? "text-emerald-400 hover:bg-slate-900"
                          : "text-emerald-700 hover:bg-white"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step Content Area */}
        <div ref={scrollBodyRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* STEP 1: പേരും തീയതിയും ക്ലാസുകളും */}
          {step === 1 && (
            <div className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${sectionBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm sm:text-base font-black">
                  ഘട്ടം 1 · പ്രോഗ്രാം പേര്, തീയതി & ക്ലാസുകൾ
                </h4>
                <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-bold tabular-nums">
                  {allClassesMode
                    ? `ക്ലാസ് 1–12 (${eligibleStudentsCount} കുട്ടികൾ)`
                    : `${selectedClasses.length} ക്ലാസ് · ${eligibleStudentsCount} കുട്ടികൾ`}
                </span>
              </div>

              <div
                id="tarbiyah-field-title"
                className={`space-y-1.5 rounded-xl p-1 -m-1 transition ${focusCls("tarbiyah-field-title")}`}
              >
                <label className="block text-xs font-bold">തർബിയ്യത്ത് പ്രോഗ്രാമിന്റെ പേര് *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="ഉദാ: 3 മാസ തർബിയ്യത്ത് പ്രോഗ്രാം / റമളാൻ തർബിയ്യത്ത്"
                  className={`w-full min-h-[44px] px-3.5 rounded-xl border text-sm font-bold outline-none ${inputCls}`}
                />
                {renderInlineFieldErrors(["title"], "tarbiyah-field-title")}
              </div>

              <div
                id="tarbiyah-field-programDates"
                className={`space-y-2 rounded-xl p-1 -m-1 transition ${focusCls("tarbiyah-field-programDates")}`}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <DateTimeDeadlineInput
                    label="പ്രോഗ്രാം ആരംഭ തീയതി"
                    value={startDate}
                    onChange={setStartDate}
                    defaultTime="00:00"
                    isDark={themeDark}
                  />
                  <DateTimeDeadlineInput
                    label="പ്രോഗ്രാം അവസാന തീയതി"
                    value={endDate}
                    onChange={setEndDate}
                    defaultTime="23:59"
                    isDark={themeDark}
                  />
                </div>
                <div className="text-[11px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
                  {programDays.length > 0
                    ? `തിരഞ്ഞെടുത്ത കാലാവധി: ${programDays.length} ദിവസം · ${programWeeks.length} ആഴ്ച`
                    : "അവസാന തീയതി ആരംഭ തീയതിക്ക് ശേഷമായിരിക്കണം."}
                </div>
                {renderInlineFieldErrors(["programDates"], "tarbiyah-field-programDates")}
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold">ഏതൊക്കെ ക്ലാസ്സുകൾക്കാണ് ബാധകം? (Class 1–12)</label>
                  <button
                    type="button"
                    onClick={() => setAllClassesMode(!allClassesMode)}
                    className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition ${
                      allClassesMode
                        ? "bg-emerald-600 text-white border-emerald-500"
                        : themeDark
                          ? "border-slate-700 text-slate-200 bg-slate-900"
                          : "border-slate-300 text-slate-700 bg-white"
                    }`}
                  >
                    {allClassesMode ? "✓ എല്ലാ ക്ലാസുകളും (1–12)" : "തിരഞ്ഞെടുത്ത ക്ലാസുകൾ മാത്രം"}
                  </button>
                </div>

                {!allClassesMode && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                    {classes1To12.map((cls) => {
                      const active = selectedClasses.includes(cls);
                      return (
                        <button
                          key={cls}
                          type="button"
                          onClick={() => toggleClass(cls)}
                          className={`min-h-[44px] px-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                            active ? "bg-emerald-600 text-white border-emerald-500" : inputCls
                          }`}
                        >
                          {cls}
                        </button>
                      );
                    })}
                  </div>
                )}

                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {allClassesMode
                    ? `എല്ലാ ക്ലാസുകളിലെയും (${classes1To12.length} ക്ലാസുകൾ) ${eligibleStudentsCount} സജീവ കുട്ടികൾക്ക് ഈ പ്രോഗ്രാം ലഭിക്കും.`
                    : selectedClasses.length > 0
                      ? `തിരഞ്ഞെടുത്തത്: ${selectedClasses.join(", ")} · ${eligibleStudentsCount} കുട്ടികൾക്ക് പോർട്ടലിലും ഉസ്താദ് ലിസ്റ്റിലും ലഭ്യമാകും.`
                      : "കുറഞ്ഞത് ഒരു ക്ലാസ് തിരഞ്ഞെടുക്കുക അല്ലെങ്കിൽ 'എല്ലാ ക്ലാസുകളും' ഓൺ ആക്കുക."}
                </p>
              </div>

              <TarbiyahUiStyleSelector
                value={uiStyle}
                onChange={setUiStyle}
                themeDark={themeDark}
              />
            </div>
          )}

          {/* STEP 2: ചോദ്യങ്ങൾ നിർമ്മിക്കുക */}
          {step === 2 && (
            <div id="tarbiyah-field-questions" className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${sectionBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm sm:text-base font-black">
                    ഘട്ടം 2 · ചോദ്യങ്ങൾ നിർമ്മിക്കുക ({activeQuestions.length})
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    രക്ഷിതാവിനോ ഉസ്താദിനോ ഉള്ള Daily, Weekly, അല്ലെങ്കിൽ Term ചോദ്യങ്ങൾ ചേർക്കുക.
                  </p>
                </div>
                {questions.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setQuestions(cloneTarbiyahQuestions(DEFAULT_TARBIYAH_QUESTIONS))}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${inputCls}`}
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                    <span>സ്റ്റാൻഡേർഡ് മാതൃക ചേർക്കുക</span>
                  </button>
                )}
              </div>

              {/* Direct Question Creator Form */}
              <div className={`p-4 rounded-2xl border space-y-3 ${themeDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-emerald-700 dark:text-emerald-400">
                    {editingQId ? "ചോദ്യം തിരുത്തുക" : "+ പുതിയ ചോദ്യം നിർമ്മിക്കുക"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQPinned((p) => !p)}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                      qPinned ? "bg-amber-500 text-white border-amber-400" : inputCls
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5" />
                    <span>{qPinned ? "പിൻ ചെയ്തു" : "പിൻ ചെയ്യുക"}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold">ചോദ്യം (മലയാളത്തിൽ) *</label>
                    <input
                      type="text"
                      value={qTitleMl}
                      onChange={(e) => setQTitleMl(e.target.value)}
                      placeholder="ഉദാ: 5 വക്ത് നിസ്കാരം / നഖം മുറിക്കൽ"
                      className={`w-full min-h-[44px] px-3 rounded-xl border text-sm font-bold outline-none ${inputCls}`}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold">ചെറിയ വിവരണം (ഓപ്ഷണൽ)</label>
                    <input
                      type="text"
                      value={qDescMl}
                      onChange={(e) => setQDescMl(e.target.value)}
                      placeholder="രക്ഷിതാവിനോ ഉസ്താദിനോ ഉള്ള നിർദ്ദേശം"
                      className={`w-full min-h-[44px] px-3 rounded-xl border text-sm outline-none ${inputCls}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold">ആർക്കാണ്?</label>
                    <select
                      value={qTarget}
                      onChange={(e) => setQTarget(e.target.value as TarbiyahQuestionTarget)}
                      className={`w-full min-h-[44px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
                    >
                      <option value="parent">രക്ഷിതാവ്</option>
                      <option value="teacher">ഉസ്താദ്</option>
                      <option value="both">ഇരുവരും</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold">ആവർത്തന ഇടവേള</label>
                    <select
                      value={qCadenceBucket}
                      onChange={(e) => {
                        const nextBucket = e.target.value as TarbiyahCadenceBucketKey;
                        setQCadenceBucket(nextBucket);
                        if (nextBucket === "daily") {
                          if (!qParentStartTime && parentDailyStartTime) setQParentStartTime(parentDailyStartTime);
                          if (!qParentEndTime && parentDailyEndTime) setQParentEndTime(parentDailyEndTime);
                          if (!qTeacherStartTime && teacherDailyStartTime) setQTeacherStartTime(teacherDailyStartTime);
                          if (!qTeacherEndTime && teacherDailyEndTime) setQTeacherEndTime(teacherDailyEndTime);
                        }
                      }}
                      className={`w-full min-h-[44px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
                    >
                      {ALL_TARBIYAH_CADENCE_BUCKETS.map((b) => (
                        <option key={b} value={b}>
                          {getCadenceLabelMl(b)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold">ഉത്തര രീതി</label>
                    <select
                      value={qAnswerType}
                      onChange={(e) => handleQTypeChange(e.target.value as TarbiyahAnswerType)}
                      className={`w-full min-h-[44px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
                    >
                      <option value="stars">നക്ഷത്രങ്ങൾ (1–10)</option>
                      <option value="namaz_options">നിസ്കാര ഓപ്ഷനുകൾ</option>
                      <option value="yes_no">ഉണ്ട് / ഭാഗികം / ഇല്ല</option>
                      <option value="mcq_points">ഓപ്ഷനുകൾ (ഒരെണ്ണം തിരഞ്ഞെടുക്കാം)</option>
                      <option value="checklist_points">ടിക്ക് ചെക്ക്‌ലിസ്റ്റ് (ഒന്നിലധികം തിരഞ്ഞെടുക്കാം)</option>
                      <option value="grade_pills">ഗ്രേഡുകൾ (A+ – D)</option>
                      <option value="slider">സ്ലൈഡർ</option>
                      <option value="numeric">നമ്പർ</option>
                    </select>
                  </div>
                </div>

                {/* Optional Daily Custom Time Override (Schedule is configured centrally in Step 3) */}
                {qCadenceBucket === "daily" && (
                  <div className={`p-3 rounded-xl border space-y-2.5 ${sectionBg}`}>
                    <label className="flex items-start sm:items-center justify-between gap-2 cursor-pointer">
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <input
                          type="checkbox"
                          checked={showCustomQuestionTime}
                          onChange={(e) => {
                            const next = e.target.checked;
                            setShowCustomQuestionTime(next);
                            setQuestionTimeError(null);
                            if (next) {
                              if (!qParentStartTime && parentDailyStartTime) setQParentStartTime(parentDailyStartTime);
                              if (!qParentEndTime && parentDailyEndTime) setQParentEndTime(parentDailyEndTime);
                              if (!qTeacherStartTime && teacherDailyStartTime) setQTeacherStartTime(teacherDailyStartTime);
                              if (!qTeacherEndTime && teacherDailyEndTime) setQTeacherEndTime(teacherDailyEndTime);
                            }
                          }}
                          className="w-4 h-4 accent-emerald-600 shrink-0"
                        />
                        <span>ഈ ചോദ്യത്തിന് മാത്രം പ്രത്യേക സമയം നൽകണോ? (ഓപ്ഷണൽ)</span>
                      </div>
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                        {showCustomQuestionTime ? "പ്രത്യേക സമയം" : "ഡിഫോൾട്ട് സമയം"}
                      </span>
                    </label>

                    {!showCustomQuestionTime ? (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-6">
                        പ്രതിദിന ഡിഫോൾട്ട് സമയം ഘട്ടം 3-ൽ ('പൂർത്തിയാക്കൽ') ക്രമീകരിക്കാം. വ്യത്യസ്ത സമയം വേണമെങ്കിൽ മാത്രം മുകളിൽ ടിക്ക് ചെയ്യുക.
                      </p>
                    ) : (
                      <div className="space-y-2.5 pt-1">
                        <div className={`grid grid-cols-1 ${qTarget === "both" ? "sm:grid-cols-2" : ""} gap-3`}>
                          {(qTarget === "parent" || qTarget === "both") && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <label className="text-[11px] font-bold">രക്ഷിതാവിന്റെ സമയം</label>
                                {parentDailyStartTime && parentDailyEndTime && (
                                  <span className="text-[10px] text-slate-500 font-mono">
                                    ഡിഫോൾട്ട്: {format12HourTime(parentDailyStartTime)}
                                  </span>
                                )}
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="time"
                                  value={qParentStartTime}
                                  onChange={(e) => {
                                    setQParentStartTime(e.target.value);
                                    setQuestionTimeError(null);
                                  }}
                                  aria-label="രക്ഷിതാവിന്റെ ആരംഭ സമയം"
                                  className={`w-full min-h-[42px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                                />
                                <input
                                  type="time"
                                  value={qParentEndTime}
                                  onChange={(e) => {
                                    setQParentEndTime(e.target.value);
                                    setQuestionTimeError(null);
                                  }}
                                  aria-label="രക്ഷിതാവിന്റെ അവസാന സമയം"
                                  className={`w-full min-h-[42px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                                />
                              </div>
                            </div>
                          )}

                          {(qTarget === "teacher" || qTarget === "both") && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <label className="text-[11px] font-bold">ഉസ്താദിന്റെ സമയം</label>
                                {teacherDailyStartTime && teacherDailyEndTime && (
                                  <span className="text-[10px] text-slate-500 font-mono">
                                    ഡിഫോൾട്ട്: {format12HourTime(teacherDailyStartTime)}
                                  </span>
                                )}
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="time"
                                  value={qTeacherStartTime}
                                  onChange={(e) => {
                                    setQTeacherStartTime(e.target.value);
                                    setQuestionTimeError(null);
                                  }}
                                  aria-label="ഉസ്താദിന്റെ ആരംഭ സമയം"
                                  className={`w-full min-h-[42px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                                />
                                <input
                                  type="time"
                                  value={qTeacherEndTime}
                                  onChange={(e) => {
                                    setQTeacherEndTime(e.target.value);
                                    setQuestionTimeError(null);
                                  }}
                                  aria-label="ഉസ്താദിന്റെ അവസാന സമയം"
                                  className={`w-full min-h-[42px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                        {questionTimeError && (
                          <div className="p-2.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/40 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                            {questionTimeError}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {(qCadenceBucket === "weekly" || isCustomIntervalBucket(qCadenceBucket)) && (
                  <div className={`px-3 py-2.5 rounded-xl border text-[11px] font-bold text-emerald-700 dark:text-emerald-300 ${sectionBg}`}>
                    {getCadenceLabelMl(qCadenceBucket)} ചോദ്യങ്ങൾക്കുള്ള സ്ലോട്ടുകൾ (Task 1, Task 2...) അടുത്ത ഘട്ടമായ '3. പൂർത്തിയാക്കൽ'-ൽ സ്വയം വരും — അവിടെ പേരും തീയതിയും നേരിട്ട് മാറ്റാം.
                  </div>
                )}

                {qAnswerType === "stars" && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold">എത്ര നക്ഷത്രം (1–10)</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={qStarCount}
                        onChange={(e) => setQStarCount(Math.min(10, Math.max(1, Number(e.target.value) || 5)))}
                        className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold">പരമാവധി പോയിന്റ്</label>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={qMaxPoints}
                        onChange={(e) => setQMaxPoints(Math.max(1, Number(e.target.value) || 5))}
                        className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                      />
                    </div>
                  </div>
                )}

                {(qAnswerType === "slider" || qAnswerType === "numeric") && (
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold">പരമാവധി പോയിന്റ്</label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={qMaxPoints}
                      onChange={(e) => setQMaxPoints(Math.max(1, Number(e.target.value) || 10))}
                      className={`w-40 min-h-[44px] px-3 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                    />
                  </div>
                )}

                {qAnswerType === "namaz_options" && (
                  <NamazConfigEditor
                    value={qNamazConfig}
                    onChange={setQNamazConfig}
                    options={qOptions}
                    themeDark={themeDark}
                    onOpenGuide={() => setShowNamazGuideModal(true)}
                  />
                )}

                {qOptions.length > 0 && qAnswerType !== "namaz_options" && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="text-[11px] font-bold block">ഓപ്ഷനുകൾ & പോയിന്റ്</label>
                        {qAnswerType === "checklist_points" && (
                          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            ടിക്ക് ചെയ്യുന്നവയുടെ പോയിന്റ് കൂടും · ആകെ പരമാവധി:{" "}
                            {qOptions.reduce((s, o) => s + Math.max(0, Number(o.points) || 0), 0)} pt
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setQOptions((prev) => [
                            ...prev,
                            { label: `opt_${prev.length + 1}`, labelMl: "പുതിയ ഓപ്ഷൻ", points: 5 },
                          ])
                        }
                        className="text-xs font-bold text-emerald-600 cursor-pointer"
                      >
                        + ഓപ്ഷൻ
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {qOptions.map((opt, oIdx) => (
                        <div key={oIdx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={opt.labelMl}
                            onChange={(e) =>
                              setQOptions((prev) =>
                                prev.map((o, i) => (i === oIdx ? { ...o, labelMl: e.target.value } : o))
                              )
                            }
                            className={`flex-1 min-h-[40px] px-3 rounded-xl border text-xs font-bold ${inputCls}`}
                          />
                          <input
                            type="number"
                            min={0}
                            max={200}
                            value={opt.points}
                            onChange={(e) =>
                              setQOptions((prev) =>
                                prev.map((o, i) => (i === oIdx ? { ...o, points: Number(e.target.value) || 0 } : o))
                              )
                            }
                            className={`w-20 min-h-[40px] px-2 rounded-xl border text-xs font-mono font-bold text-center ${inputCls}`}
                          />
                          {qOptions.length > 2 && (
                            <button
                              type="button"
                              onClick={() => setQOptions((prev) => prev.filter((_, i) => i !== oIdx))}
                              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-500 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className={`flex flex-wrap items-center ${qAnswerType !== "namaz_options" ? "justify-between" : "justify-end"} gap-2 pt-1`}>
                  {qAnswerType !== "namaz_options" && (
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={qBonusEnabled}
                        onChange={(e) => setQBonusEnabled(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600"
                      />
                      <span>ബോണസ് പോയിന്റ് ചേർക്കുക</span>
                    </label>
                  )}

                  <div className="flex items-center gap-2">
                    {editingQId && (
                      <button
                        type="button"
                        onClick={() => resetQuestionCreator()}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                      >
                        റദ്ദാക്കുക
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleAddOrUpdateQuestion}
                      className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{editingQId ? "ചോദ്യം അപ്ഡേറ്റ് ചെയ്യുക" : "ചോദ്യം ലിസ്റ്റിലേക്ക് ചേർക്കുക"}</span>
                    </button>
                  </div>
                </div>

                {qAnswerType !== "namaz_options" && qBonusEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={qBonusLabelMl}
                      onChange={(e) => setQBonusLabelMl(e.target.value)}
                      placeholder="ബോണസ് പേര് (ഉദാ: തഹിയ്യത്തുൽ മസ്ജിദ്)"
                      className={`sm:col-span-2 min-h-[40px] px-3 rounded-xl border text-xs font-bold ${inputCls}`}
                    />
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={qBonusPoints}
                      onChange={(e) => setQBonusPoints(Math.max(1, Number(e.target.value) || 2))}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                    />
                  </div>
                )}
              </div>

              {/* Created Questions List */}
              {questions.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-3">
                  മുകളിലെ ഫോം വഴി നിങ്ങളുടെ സ്വന്തം ചോദ്യങ്ങൾ നിർമ്മിക്കുകയോ സ്റ്റാൻഡേർഡ് മാതൃക ചേർക്കുകയോ ചെയ്യുക.
                </div>
              ) : (
                <div className="space-y-2">
                  {questions.map((q, idx) => {
                    const qCardId = `tarbiyah-field-question-${q.id}`;
                    const effMaxPts = computeTarbiyahQuestionMaxPoints(q);
                    return (
                    <div
                      key={q.id}
                      id={qCardId}
                      className={`p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition ${
                        focusCls(qCardId)
                      } ${
                        themeDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {q.pinned && <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                          <span className="text-xs sm:text-sm font-extrabold truncate">
                            {idx + 1}. {q.titleMl}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {q.target === "parent" ? "രക്ഷിതാവ്" : q.target === "teacher" ? "ഉസ്താദ്" : "ഇരുവരും"} ·{" "}
                          {getCadenceShortMl(getQuestionCadenceBucket(q))} · {effMaxPts} pt
                          {q.answerType === "namaz_options" ? ` · ${formatNamazConfigSummaryMl(q.namazConfig)}` : ""}
                          {(() => {
                            const summary = formatQuestionDailySummaryMl(draftPreviewCycle, q);
                            return summary ? ` · ${summary}` : "";
                          })()}
                          {q.answerType !== "namaz_options" && q.bonusConfig?.enabled ? ` (+${q.bonusConfig.points} ബോണസ്)` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setQuestions((prev) =>
                              prev.map((item) =>
                                item.id === q.id ? { ...item, pinned: !item.pinned } : item
                              )
                            )
                          }
                          title={q.pinned ? "പിൻ ഒഴിവാക്കുക" : "മുകളിൽ പിൻ ചെയ്യുക"}
                          className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center cursor-pointer ${
                            q.pinned
                              ? "bg-amber-500 text-white border-amber-400"
                              : "border-slate-200 dark:border-slate-700 text-slate-500"
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => editQuestion(q)}
                          className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                        >
                          {q.answerType === "namaz_options" ? "ക്രമീകരിക്കുക / എഡിറ്റ്" : "തിരുത്തുക"}
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveQuestion(idx, -1)}
                          className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === questions.length - 1}
                          onClick={() => moveQuestion(idx, 1)}
                          className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setQuestions((prev) =>
                              prev.filter((item) => item.id !== q.id).map((item, i) => ({ ...item, order: i + 1 }))
                            )
                          }
                          className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-500 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
              {renderInlineFieldErrors(["questionDailyTime"])}
            </div>
          )}

          {/* STEP 3: പൂർത്തിയാക്കൽ (Contextual Schedules & Day/Week Cards) */}
          {step === 3 && (
            <div className="space-y-4">
              {/* Contextual Summary Header */}
              <div className={`px-4 py-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 ${sectionBg}`}>
                <div>
                  <h4 className="text-sm sm:text-base font-black">
                    ഘട്ടം 3 · ദിവസങ്ങളും ക്രമീകരണവും
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {title.trim() || "തർബിയ്യത്ത്"} · {periodSummary.startYmd} – {periodSummary.endYmd} ·{" "}
                    {activeQuestions.length} ചോദ്യങ്ങൾ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="text-xs font-bold text-emerald-600 dark:text-emerald-400 underline cursor-pointer whitespace-nowrap"
                >
                  ചോദ്യങ്ങൾ തിരുത്തുക
                </button>
              </div>

              {/* Daily Day Cards & Role-Gated Daily Default Timing — shown ONLY if Daily questions exist */}
              {cadenceRoleFlags.hasAnyDaily && (
                <div className={`p-4 rounded-2xl border space-y-3.5 ${sectionBg}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-black">
                      പ്രതിദിന സമയവും ദിവസ കാർഡുകളും
                    </span>
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dailyEnabled}
                        onChange={(e) => setDailyEnabled(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600"
                      />
                      <span>സജീവം</span>
                    </label>
                  </div>

                  {/* Role-conditional Daily Default Time strip */}
                  <div
                    className={`grid grid-cols-1 ${
                      cadenceRoleFlags.hasDailyParent && cadenceRoleFlags.hasDailyTeacher ? "sm:grid-cols-2" : ""
                    } gap-3`}
                  >
                    {cadenceRoleFlags.hasDailyParent && (
                      <div
                        id="tarbiyah-field-parentDailyTime"
                        className={`space-y-1.5 rounded-xl p-2 border border-transparent transition ${focusCls("tarbiyah-field-parentDailyTime")}`}
                      >
                        <label className="block text-[11px] font-bold">രക്ഷിതാവിന്റെ പ്രതിദിന ഡിഫോൾട്ട് സമയം</label>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="time"
                            value={parentDailyStartTime}
                            onChange={(e) => {
                              const v = e.target.value;
                              const prev = parentDailyStartTime;
                              setParentDailyStartTime(v);
                              if (!editingQId && (!qParentStartTime || qParentStartTime === prev)) {
                                setQParentStartTime(v);
                              }
                            }}
                            className={`w-full min-h-[42px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                          />
                          <input
                            type="time"
                            value={parentDailyEndTime}
                            onChange={(e) => {
                              const v = e.target.value;
                              const prev = parentDailyEndTime;
                              setParentDailyEndTime(v);
                              if (!editingQId && (!qParentEndTime || qParentEndTime === prev)) {
                                setQParentEndTime(v);
                              }
                            }}
                            className={`w-full min-h-[42px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                          />
                        </div>
                        {renderInlineFieldErrors(["parentDailyTime"], "tarbiyah-field-parentDailyTime")}
                      </div>
                    )}

                    {cadenceRoleFlags.hasDailyTeacher && (
                      <div
                        id="tarbiyah-field-teacherDailyTime"
                        className={`space-y-1.5 rounded-xl p-2 border border-transparent transition ${focusCls("tarbiyah-field-teacherDailyTime")}`}
                      >
                        <label className="block text-[11px] font-bold">ഉസ്താദിന്റെ പ്രതിദിന ഡിഫോൾട്ട് സമയം</label>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="time"
                            value={teacherDailyStartTime}
                            onChange={(e) => {
                              const v = e.target.value;
                              const prev = teacherDailyStartTime;
                              setTeacherDailyStartTime(v);
                              if (!editingQId && (!qTeacherStartTime || qTeacherStartTime === prev)) {
                                setQTeacherStartTime(v);
                              }
                            }}
                            className={`w-full min-h-[42px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                          />
                          <input
                            type="time"
                            value={teacherDailyEndTime}
                            onChange={(e) => {
                              const v = e.target.value;
                              const prev = teacherDailyEndTime;
                              setTeacherDailyEndTime(v);
                              if (!editingQId && (!qTeacherEndTime || qTeacherEndTime === prev)) {
                                setQTeacherEndTime(v);
                              }
                            }}
                            className={`w-full min-h-[42px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                          />
                        </div>
                        {renderInlineFieldErrors(["teacherDailyTime"], "tarbiyah-field-teacherDailyTime")}
                      </div>
                    )}
                  </div>

                  {/* Dated Day Cards Grid (Delete / Restore) */}
                  {programDays.length > 0 && (
                    <div
                      id="tarbiyah-field-dailySkippedDates"
                      className={`space-y-2.5 pt-1 rounded-xl transition ${focusCls("tarbiyah-field-dailySkippedDates")}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[11px] font-bold tabular-nums">
                          സജീവ ദിവസ കാർഡുകൾ ({activeDaysList.length} / {programDays.length})
                          <span className="text-slate-500 dark:text-slate-400 font-medium ml-2">
                            · അവധി ദിവസങ്ങൾ Delete ചെയ്യുക
                          </span>
                        </div>
                        {programMonths.length > 1 && (
                          <select
                            value={dayMonthFilter}
                            onChange={(e) => setDayMonthFilter(e.target.value)}
                            aria-label="മാസം തിരഞ്ഞെടുക്കുക"
                            className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
                          >
                            <option value="ALL">എല്ലാ മാസങ്ങളും ({activeDaysList.length})</option>
                            {programMonths.map((m) => (
                              <option key={m.key} value={m.key}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <SlotPrefixBar
                        labelMl="ദിവസ കാർഡ് പേര്"
                        currentPrefix={dailySlotPrefixMl}
                        defaultPrefix="ദിവസം"
                        presets={["ദിവസം", "Task", "Day"]}
                        onChangePrefix={setDailySlotPrefixMl}
                        surfaceCls={themeDark ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"}
                        inputCls={inputCls}
                      />

                      {activeDaysList.length === 0 ? (
                        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                          എല്ലാ ദിവസങ്ങളും ഒഴിവാക്കിയിരിക്കുന്നു. താഴെ നിന്ന് ആവശ്യമുള്ള ദിവസങ്ങൾ തിരിച്ചെടുക്കാം.
                        </div>
                      ) : visibleActiveDaysList.length === 0 ? (
                        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500">
                          ഈ മാസത്തിൽ സജീവ ദിവസങ്ങളൊന്നും ബാക്കിയില്ല.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
                          {visibleActiveDaysList.map((d) => {
                            const dispLbl = getProgramDayDisplayLabel(draftPreviewCycle, d);
                            return (
                            <div
                              key={d.ymd}
                              className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                                themeDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-black truncate tabular-nums">{dispLbl}</div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                                  {d.dateLabel} · {d.weekdayMl}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleSkippedDate(d.ymd)}
                                title={`${dispLbl} (${d.dateLabel}) അവധിയായി ഒഴിവാക്കുക`}
                                aria-label={`${dispLbl} (${d.dateLabel}) നീക്കം ചെയ്യുക`}
                                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer shrink-0 transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                            );
                          })}
                        </div>
                      )}

                      {removedDaysList.length > 0 && (
                        <div className="pt-1 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                              ഒഴിവാക്കിയ ദിവസങ്ങൾ ({removedDaysList.length}) · ടാപ്പ് ചെയ്ത് തിരിച്ചെടുക്കാം:
                            </span>
                            {removedDaysList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setSkippedDates([])}
                                className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 underline cursor-pointer"
                              >
                                എല്ലാം തിരിച്ചെടുക്കുക
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                            {removedDaysList.map((d) => (
                              <button
                                key={d.ymd}
                                type="button"
                                onClick={() => toggleSkippedDate(d.ymd)}
                                className="min-h-[36px] px-2.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5 cursor-pointer tabular-nums"
                              >
                                <RotateCcw className="w-3 h-3 shrink-0" />
                                <span>
                                  {d.labelMl} ({d.dateLabel})
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {renderInlineFieldErrors(["dailySkippedDates"], "tarbiyah-field-dailySkippedDates")}
                    </div>
                  )}
                </div>
              )}

              {/* Weekly Section — shown ONLY when at least one Weekly question exists */}
              {cadenceRoleFlags.hasWeekly && (
                <div className={`p-4 rounded-2xl border space-y-3.5 ${sectionBg}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-black">
                      ആഴ്ചതോറുമുള്ള സമയക്രമവും ആഴ്ച കാർഡുകളും
                    </span>
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={weeklyEnabled}
                        onChange={(e) => setWeeklyEnabled(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600"
                      />
                      <span>സജീവം</span>
                    </label>
                  </div>

                  {/* Role-gated Weekly Default Day + Optional Time */}
                  <div
                    className={`grid grid-cols-1 ${
                      cadenceRoleFlags.hasWeeklyParent && cadenceRoleFlags.hasWeeklyTeacher ? "sm:grid-cols-2" : ""
                    } gap-3`}
                  >
                    {cadenceRoleFlags.hasWeeklyParent && (
                      <div
                        id="tarbiyah-field-parentWeeklyDefault"
                        className={`p-3 rounded-2xl border space-y-2 transition ${focusCls("tarbiyah-field-parentWeeklyDefault")} ${
                          themeDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                        }`}
                      >
                        <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-400">
                          രക്ഷിതാവിന്റെ ആഴ്ച ഡിഫോൾട്ട്
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold mb-1">തുടങ്ങുന്ന ദിവസം</label>
                            <select
                              value={parentWeeklyWindow.startDay ?? 4}
                              onChange={(e) =>
                                setParentWeeklyWindow((prev) => ({
                                  ...prev,
                                  startDay: Number(e.target.value),
                                }))
                              }
                              className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
                            >
                              {WEEKDAYS.map((d) => (
                                <option key={d.val} value={d.val}>
                                  {d.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold mb-1">അവസാനിക്കുന്ന ദിവസം</label>
                            <select
                              value={parentWeeklyWindow.endDay ?? 5}
                              onChange={(e) =>
                                setParentWeeklyWindow((prev) => ({
                                  ...prev,
                                  endDay: Number(e.target.value),
                                }))
                              }
                              className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
                            >
                              {WEEKDAYS.map((d) => (
                                <option key={d.val} value={d.val}>
                                  {d.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold mb-1">സമയം മുതൽ (ഓപ്ഷണൽ)</label>
                            <input
                              type="time"
                              value={parentWeeklyWindow.startTime || ""}
                              onChange={(e) =>
                                setParentWeeklyWindow((prev) => ({
                                  ...prev,
                                  startTime: e.target.value,
                                }))
                              }
                              className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold mb-1">സമയം വരെ (ഓപ്ഷണൽ)</label>
                            <input
                              type="time"
                              value={parentWeeklyWindow.endTime || ""}
                              onChange={(e) =>
                                setParentWeeklyWindow((prev) => ({
                                  ...prev,
                                  endTime: e.target.value,
                                }))
                              }
                              className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                            />
                          </div>
                        </div>
                        {renderInlineFieldErrors(["parentWeeklyDefault"], "tarbiyah-field-parentWeeklyDefault")}
                      </div>
                    )}

                    {cadenceRoleFlags.hasWeeklyTeacher && (
                      <div
                        id="tarbiyah-field-teacherWeeklyDefault"
                        className={`p-3 rounded-2xl border space-y-2 transition ${focusCls("tarbiyah-field-teacherWeeklyDefault")} ${
                          themeDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                        }`}
                      >
                        <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-400">
                          ഉസ്താദിന്റെ ആഴ്ച ഡിഫോൾട്ട്
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold mb-1">തുടങ്ങുന്ന ദിവസം</label>
                            <select
                              value={teacherWeeklyWindow.startDay ?? 4}
                              onChange={(e) =>
                                setTeacherWeeklyWindow((prev) => ({
                                  ...prev,
                                  startDay: Number(e.target.value),
                                }))
                              }
                              className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
                            >
                              {WEEKDAYS.map((d) => (
                                <option key={d.val} value={d.val}>
                                  {d.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold mb-1">അവസാനിക്കുന്ന ദിവസം</label>
                            <select
                              value={teacherWeeklyWindow.endDay ?? 5}
                              onChange={(e) =>
                                setTeacherWeeklyWindow((prev) => ({
                                  ...prev,
                                  endDay: Number(e.target.value),
                                }))
                              }
                              className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
                            >
                              {WEEKDAYS.map((d) => (
                                <option key={d.val} value={d.val}>
                                  {d.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold mb-1">സമയം മുതൽ (ഓപ്ഷണൽ)</label>
                            <input
                              type="time"
                              value={teacherWeeklyWindow.startTime || ""}
                              onChange={(e) =>
                                setTeacherWeeklyWindow((prev) => ({
                                  ...prev,
                                  startTime: e.target.value,
                                }))
                              }
                              className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold mb-1">സമയം വരെ (ഓപ്ഷണൽ)</label>
                            <input
                              type="time"
                              value={teacherWeeklyWindow.endTime || ""}
                              onChange={(e) =>
                                setTeacherWeeklyWindow((prev) => ({
                                  ...prev,
                                  endTime: e.target.value,
                                }))
                              }
                              className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                            />
                          </div>
                        </div>
                        {renderInlineFieldErrors(["teacherWeeklyDefault"], "tarbiyah-field-teacherWeeklyDefault")}
                      </div>
                    )}
                  </div>

                  {programWeeks.length > 0 && (
                    <div
                      id="tarbiyah-field-weeklySkippedWeeks"
                      className={`space-y-2 pt-1 rounded-xl transition ${focusCls("tarbiyah-field-weeklySkippedWeeks")}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
                        <span>
                          ആഴ്ച കാർഡുകൾ ({activeWeeksList.length} / {programWeeks.length})
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 font-medium">
                          ഓരോ കാർഡിലും പേരും തീയതിയും സമയവും നേരിട്ട് മാറ്റാം
                        </span>
                      </div>

                      <SlotPrefixBar
                        labelMl="ആഴ്ച കാർഡ് പേര്"
                        currentPrefix={weeklySlotPrefixMl}
                        defaultPrefix="ആഴ്ച"
                        presets={["ആഴ്ച", "Task", "ഘട്ടം", "Week"]}
                        onChangePrefix={setWeeklySlotPrefixMl}
                        surfaceCls={themeDark ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"}
                        inputCls={inputCls}
                      />

                      {activeWeeksList.length === 0 ? (
                        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                          എല്ലാ ആഴ്ചകളും നീക്കം ചെയ്തിരിക്കുന്നു. താഴെ നിന്ന് ആവശ്യമുള്ള ആഴ്ച തിരിച്ചെടുക്കാം.
                        </div>
                      ) : (
                        <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                          {activeWeeksList.map((wk) => {
                            const parentEff = cadenceRoleFlags.hasWeeklyParent
                              ? resolveWeekEffectiveWindow(draftPreviewCycle, wk.weekKey, "parent")
                              : null;
                            const teacherEff = cadenceRoleFlags.hasWeeklyTeacher
                              ? resolveWeekEffectiveWindow(draftPreviewCycle, wk.weekKey, "teacher")
                              : null;
                            const hasCustom = Boolean(parentEff?.isCustom || teacherEff?.isCustom);
                            const wkOv = weekOverrides[wk.weekKey] || {};
                            const bothRoles =
                              cadenceRoleFlags.hasWeeklyParent && cadenceRoleFlags.hasWeeklyTeacher;

                            const parentDefaultDates = computeDefaultWeekDatesForSlot(
                              wk,
                              parentWeeklyWindow.startDay ?? 4,
                              parentWeeklyWindow.endDay ?? 5
                            );
                            const teacherDefaultDates = computeDefaultWeekDatesForSlot(
                              wk,
                              teacherWeeklyWindow.startDay ?? 4,
                              teacherWeeklyWindow.endDay ?? 5
                            );

                            const pStartVal = wkOv.parent?.startYmd || parentDefaultDates.startYmd;
                            const pEndVal = wkOv.parent?.endYmd || parentDefaultDates.endYmd;
                            const pStartTimeVal =
                              wkOv.parent?.startTime ?? parentWeeklyWindow.startTime ?? "";
                            const pEndTimeVal =
                              wkOv.parent?.endTime ?? parentWeeklyWindow.endTime ?? "";

                            const tStartVal = wkOv.teacher?.startYmd || teacherDefaultDates.startYmd;
                            const tEndVal = wkOv.teacher?.endYmd || teacherDefaultDates.endYmd;
                            const tStartTimeVal =
                              wkOv.teacher?.startTime ?? teacherWeeklyWindow.startTime ?? "";
                            const tEndTimeVal =
                              wkOv.teacher?.endTime ?? teacherWeeklyWindow.endTime ?? "";

                            const updateRoleOv = (
                              role: "parent" | "teacher",
                              patch: Partial<TarbiyahWeeklyWeekOverride>
                            ) => {
                              setWeekOverrides((prev) => {
                                const curWk = prev[wk.weekKey] || {};
                                const curRole = curWk[role] || {};
                                const nextRole = { ...curRole, ...patch };
                                return {
                                  ...prev,
                                  [wk.weekKey]: { ...curWk, [role]: nextRole },
                                };
                              });
                            };

                            const wkCardId = `tarbiyah-field-weeklyCard-${wk.weekKey}`;
                            return (
                              <div
                                key={wk.weekKey}
                                id={wkCardId}
                                className={`p-3.5 rounded-2xl border space-y-3 transition ${
                                  focusCls(wkCardId)
                                } ${
                                  hasCustom
                                    ? themeDark
                                      ? "bg-slate-900 border-amber-700/70"
                                      : "bg-white border-amber-300"
                                    : themeDark
                                      ? "bg-slate-900 border-slate-800"
                                      : "bg-white border-slate-200"
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <input
                                        type="text"
                                        value={weeklySlotLabels[wk.weekKey] ?? getProgramWeekDisplayLabel(draftPreviewCycle, wk)}
                                        onChange={(e) => {
                                          const nextVal = e.target.value;
                                          setWeeklySlotLabels((prev) => {
                                            const copy = { ...prev };
                                            if (!nextVal.trim()) delete copy[wk.weekKey];
                                            else copy[wk.weekKey] = nextVal;
                                            return copy;
                                          });
                                        }}
                                        aria-label={`${wk.labelMl} പേര്`}
                                        className={`w-36 sm:w-44 min-h-[34px] px-2.5 rounded-xl border text-xs font-black ${inputCls}`}
                                      />
                                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold tabular-nums">
                                        {wk.rangeLabel}
                                      </span>
                                      {hasCustom && (
                                        <span className="text-[11px] font-extrabold text-amber-600 dark:text-amber-400">
                                          · കസ്റ്റം സമയം
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                                      {parentEff && (
                                        <span>രക്ഷിതാവ്: {formatWeeklyWindowSummaryMl(parentEff)}</span>
                                      )}
                                      {teacherEff && (
                                        <span>ഉസ്താദ്: {formatWeeklyWindowSummaryMl(teacherEff)}</span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {hasCustom && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setWeekOverrides((prev) => {
                                            const next = { ...prev };
                                            delete next[wk.weekKey];
                                            return next;
                                          })
                                        }
                                        className="min-h-[38px] px-2.5 rounded-xl border border-amber-300 dark:border-amber-800 text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                      >
                                        <RotateCcw className="w-3 h-3" />
                                        <span>ഡിഫോൾട്ടാക്കുക</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => toggleSkippedWeek(wk.weekKey)}
                                      title={`${wk.labelMl} (${wk.rangeLabel}) നീക്കം ചെയ്യുക`}
                                      aria-label={`${wk.labelMl} നീക്കം ചെയ്യുക`}
                                      className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer shrink-0 transition"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>

                                <div
                                  className={`grid grid-cols-1 ${
                                    bothRoles ? "md:grid-cols-2" : ""
                                  } gap-3`}
                                >
                                  {cadenceRoleFlags.hasWeeklyParent && (
                                    <div className={`p-3 rounded-xl border space-y-2 ${sectionBg}`}>
                                      <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-400">
                                        രക്ഷിതാവ് · {wk.labelMl}
                                      </div>
                                      <div
                                        className={`grid grid-cols-2 ${
                                          bothRoles ? "" : "sm:grid-cols-4"
                                        } gap-2`}
                                      >
                                        <div>
                                          <label className="block text-[10px] font-bold mb-1">
                                            തുടങ്ങുന്ന തീയതി
                                          </label>
                                          <input
                                            type="date"
                                            value={pStartVal}
                                            onChange={(e) => {
                                              const v = e.target.value;
                                              updateRoleOv("parent", {
                                                startYmd: v,
                                                endYmd: pEndVal >= v ? pEndVal : v,
                                              });
                                            }}
                                            className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[10px] font-bold mb-1">
                                            അവസാന തീയതി
                                          </label>
                                          <input
                                            type="date"
                                            value={pEndVal}
                                            onChange={(e) => {
                                              const v = e.target.value;
                                              updateRoleOv("parent", {
                                                startYmd: pStartVal <= v ? pStartVal : v,
                                                endYmd: v,
                                              });
                                            }}
                                            className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[10px] font-bold mb-1">
                                            സമയം മുതൽ
                                          </label>
                                          <input
                                            type="time"
                                            value={pStartTimeVal}
                                            onChange={(e) =>
                                              updateRoleOv("parent", { startTime: e.target.value })
                                            }
                                            className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[10px] font-bold mb-1">
                                            സമയം വരെ
                                          </label>
                                          <input
                                            type="time"
                                            value={pEndTimeVal}
                                            onChange={(e) =>
                                              updateRoleOv("parent", { endTime: e.target.value })
                                            }
                                            className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                                          />
                                        </div>
                                      </div>
                                    </div>
                                  )}

                                  {cadenceRoleFlags.hasWeeklyTeacher && (
                                    <div className={`p-3 rounded-xl border space-y-2 ${sectionBg}`}>
                                      <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-400">
                                        ഉസ്താദ് · {wk.labelMl}
                                      </div>
                                      <div
                                        className={`grid grid-cols-2 ${
                                          bothRoles ? "" : "sm:grid-cols-4"
                                        } gap-2`}
                                      >
                                        <div>
                                          <label className="block text-[10px] font-bold mb-1">
                                            തുടങ്ങുന്ന തീയതി
                                          </label>
                                          <input
                                            type="date"
                                            value={tStartVal}
                                            onChange={(e) => {
                                              const v = e.target.value;
                                              updateRoleOv("teacher", {
                                                startYmd: v,
                                                endYmd: tEndVal >= v ? tEndVal : v,
                                              });
                                            }}
                                            className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[10px] font-bold mb-1">
                                            അവസാന തീയതി
                                          </label>
                                          <input
                                            type="date"
                                            value={tEndVal}
                                            onChange={(e) => {
                                              const v = e.target.value;
                                              updateRoleOv("teacher", {
                                                startYmd: tStartVal <= v ? tStartVal : v,
                                                endYmd: v,
                                              });
                                            }}
                                            className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[10px] font-bold mb-1">
                                            സമയം മുതൽ
                                          </label>
                                          <input
                                            type="time"
                                            value={tStartTimeVal}
                                            onChange={(e) =>
                                              updateRoleOv("teacher", { startTime: e.target.value })
                                            }
                                            className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[10px] font-bold mb-1">
                                            സമയം വരെ
                                          </label>
                                          <input
                                            type="time"
                                            value={tEndTimeVal}
                                            onChange={(e) =>
                                              updateRoleOv("teacher", { endTime: e.target.value })
                                            }
                                            className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                                          />
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                                {renderInlineFieldErrors(["weeklyCard"], `tarbiyah-field-weeklyCard-${wk.weekKey}`)}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {removedWeeksList.length > 0 && (
                        <div className="pt-1 space-y-1.5">
                          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                            നീക്കം ചെയ്ത ആഴ്ചകൾ ({removedWeeksList.length}) · ടാപ്പ് ചെയ്ത് തിരിച്ചെടുക്കാം:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {removedWeeksList.map((wk) => (
                              <button
                                key={wk.weekKey}
                                type="button"
                                onClick={() => toggleSkippedWeek(wk.weekKey)}
                                className="min-h-[36px] px-2.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5 cursor-pointer tabular-nums"
                              >
                                <RotateCcw className="w-3 h-3 shrink-0" />
                                <span>
                                  {wk.labelMl} ({wk.rangeLabel}) · തിരിച്ചെടുക്കുക
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {renderInlineFieldErrors(["weeklySkippedWeeks"], "tarbiyah-field-weeklySkippedWeeks")}
                    </div>
                  )}
                </div>
              )}

              {/* Custom Interval Slots (2-6 Days, Biweekly, Monthly) */}
              {cadenceRoleFlags.hasCustom && (
                <CustomIntervalSlotsPanel
                  cycle={draftPreviewCycle}
                  onPatchBucketSched={(bucket, patch) => {
                    setCustomSchedules((prev) => ({
                      ...prev,
                      [bucket]: {
                        ...(prev[bucket] || {}),
                        ...patch,
                      },
                    }));
                  }}
                  focusedFieldId={focusedFieldId}
                  validationErrors={liveValidation.errors}
                  themeDark={themeDark}
                />
              )}

              {/* Quiet Term-only Confirmation when neither Daily, Weekly, nor Custom exist */}
              {!cadenceRoleFlags.hasAnyDaily && !cadenceRoleFlags.hasWeekly && !cadenceRoleFlags.hasCustom && (
                <div className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-2 ${sectionBg}`}>
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    ഈ പ്രോഗ്രാമിൽ Term ചോദ്യങ്ങൾ മാത്രമാണുള്ളത് · ഘട്ടം 1-ൽ നൽകിയ പ്രോഗ്രാം തീയതികളിൽ ഇവ ലഭ്യമാകും.
                  </div>
                  <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={termEnabled}
                      onChange={(e) => setTermEnabled(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>സജീവം</span>
                  </label>
                </div>
              )}

              {/* Simplified Portal Visibility & Result Publishing */}
              <div className={`p-3.5 rounded-2xl border space-y-3.5 ${sectionBg}`}>
                <div
                  id="tarbiyah-field-portalVisibility"
                  className={`space-y-2 rounded-xl transition ${focusCls("tarbiyah-field-portalVisibility")}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-[11px] font-bold">രക്ഷിതാക്കളുടെ പോർട്ടൽ ദൃശ്യത</label>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      ഘട്ടം 1-ലെ തീയതി അനുസരിച്ച് സ്വയം പ്രവർത്തിക്കും
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[
                      { id: "immediate", label: "പ്രോഗ്രാം സമയത്ത് തുറക്കുക" },
                      { id: "hidden", label: "താൽക്കാലികമായി മറയ്ക്കുക" },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setPortalMode(m.id as "immediate" | "hidden");
                          setVisibleFrom("");
                          setVisibleUntil("");
                        }}
                        className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                          portalMode === m.id
                            ? "bg-emerald-600 text-white border-emerald-500"
                            : inputCls
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    ആരംഭ തീയതി ഭാവിയിലാണെങ്കിൽ അതുവരെ രക്ഷിതാക്കൾക്ക് സ്വയം കൗണ്ട്ഡൗൺ കാണിക്കും.
                  </p>
                  {portalMode === "scheduled" && (
                    <div className="p-2.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-amber-900 dark:text-amber-300">
                        പഴയ പ്രത്യേക പോർട്ടൽ സമയം സജീവമാണ് — പ്രോഗ്രാം തീയതിയിലേക്ക് ഏകീകരിക്കാം.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPortalMode("immediate");
                          setVisibleFrom("");
                          setVisibleUntil("");
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        പ്രോഗ്രാം തീയതിയിലേക്ക് ഏകീകരിക്കുക
                      </button>
                    </div>
                  )}
                  {renderInlineFieldErrors(["portalVisibility"], "tarbiyah-field-portalVisibility")}
                </div>

                <div
                  id="tarbiyah-field-resultPublish"
                  className={`space-y-2 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 rounded-xl transition ${focusCls("tarbiyah-field-resultPublish")}`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold">ഫലം പ്രസിദ്ധീകരിക്കുന്ന രീതി</label>
                      <select
                        value={resultMode}
                        onChange={(e) =>
                          setResultMode(e.target.value as "manual" | "scheduled" | "auto_after_deadline")
                        }
                        className={`w-full min-h-[42px] px-3 rounded-xl border text-xs font-bold ${inputCls}`}
                      >
                        <option value="manual">സദർ നേരിട്ട് പബ്ലിഷ് ചെയ്യുക</option>
                        <option value="auto_after_deadline">സമയപരിധിക്ക് ശേഷം സ്വയം</option>
                        <option value="scheduled">നിശ്ചിത തീയതിയിൽ</option>
                      </select>
                    </div>

                    {resultMode === "scheduled" && (
                      <DateTimeDeadlineInput
                        label="ഫലം പബ്ലിഷ് ആകുന്ന സമയം"
                        value={resultScheduledAt}
                        onChange={setResultScheduledAt}
                        defaultTime="10:00"
                        isDark={themeDark}
                        allowClear
                      />
                    )}
                  </div>
                  {renderInlineFieldErrors(["resultPublish"], "tarbiyah-field-resultPublish")}
                  <label className="flex items-start gap-2.5 text-xs font-bold cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={showParentPoints}
                      onChange={(e) => setShowParentPoints(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-emerald-600 shrink-0"
                    />
                    <div>
                      <span>രക്ഷിതാവിന് പോയിന്റുകൾ കാണിക്കുക</span>
                      <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        ഓഫ് ചെയ്താൽ ചോദ്യങ്ങളിലും ഹെഡറിലും സമ്മറിയിലും രസീതിലും പോയിന്റുകളൊന്നും രക്ഷിതാവിന് കാണിക്കില്ല.
                      </span>
                    </div>
                  </label>
                </div>

                <div className="space-y-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-800">
                  <div className="text-[11px] font-bold">രക്ഷിതാക്കളുടെ സമർപ്പണ ലോക്ക് & ഉസ്താദ് അനുമതി</div>
                  <div className="grid grid-cols-1 gap-2.5">
                    <label className="flex items-start gap-2.5 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowParentEditBeforeDeadline}
                        onChange={(e) => setAllowParentEditBeforeDeadline(e.target.checked)}
                        className="w-4 h-4 mt-0.5 accent-emerald-600 shrink-0"
                      />
                      <div>
                        <span>അവസാന തീയതിക്ക് മുമ്പ് രക്ഷിതാക്കൾക്ക് തിരുത്താൻ അനുവദിക്കുക</span>
                        <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          ഓഫ് ആണെങ്കിൽ (ഡിഫോൾട്ട്) രക്ഷിതാവ് സമർപ്പിച്ച ഉടൻ ആ വിഭാഗം ലോക്കാവും.
                        </span>
                      </div>
                    </label>
                    <label className="flex items-start gap-2.5 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowUsthadParentUnlock}
                        onChange={(e) => setAllowUsthadParentUnlock(e.target.checked)}
                        className="w-4 h-4 mt-0.5 accent-emerald-600 shrink-0"
                      />
                      <div>
                        <span>ലോക്കായ രക്ഷിതാക്കളെ അൺലോക്ക് ചെയ്യാൻ ക്ലാസ് ഉസ്താദിന് അനുമതി നൽകുക</span>
                        <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          സദർ ഇത് ഓൺ ചെയ്താൽ മാത്രമേ ക്ലാസ് ഉസ്താദുമാർക്ക് ലോക്കായ രക്ഷിതാക്കളെ അൺലോക്ക് ചെയ്യാൻ സാധിക്കൂ.
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {validationErrors.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-rose-50/85 dark:bg-rose-950/45 border border-rose-300 dark:border-rose-800 space-y-2.5">
              <div className="text-xs font-black text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>സേവ് ചെയ്യുന്നതിന് മുമ്പ് താഴെ പറയുന്ന {validationErrors.length} കാര്യങ്ങൾ തിരുത്തുക:</span>
              </div>
              <div className="space-y-2">
                {validationErrors.map((err, i) => (
                  <div
                    key={`${err.targetId}_${i}`}
                    className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-rose-200 dark:border-rose-900/60 text-xs space-y-1"
                  >
                    <div className="font-black text-rose-800 dark:text-rose-300">{err.fieldLabelMl}</div>
                    <div className="text-rose-700 dark:text-rose-400 font-semibold">കാരണം: {err.messageMl}</div>
                    <div className="text-[11px] text-slate-700 dark:text-slate-300">
                      <strong className="text-emerald-700 dark:text-emerald-400">പരിഹാരം: </strong>
                      {err.resolutionMl}
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpToError(err)}
                      className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 underline cursor-pointer pt-0.5"
                    >
                      തിരുത്താൻ ഈ ഭാഗത്തേക്ക് പോവുക →
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {validationMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
              {validationMsg}
            </div>
          )}
        </div>

        {/* Sticky Step Action Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {step === 1 ? (
            <button
              type="button"
              onClick={onClose}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold cursor-pointer ${
                themeDark ? "border-slate-700 text-slate-300" : "border-slate-200 text-slate-700"
              }`}
            >
              റദ്ദാക്കുക
            </button>
          ) : (
            <button
              type="button"
              onClick={() => goToStep((step - 1) as WizardStep)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                themeDark ? "border-slate-700 text-slate-200" : "border-slate-300 text-slate-700"
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>പിന്നിലേക്ക്</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            {step >= 2 && (!initialEditDraft || initialEditDraft.status === "draft") && (
              <button
                type="button"
                disabled={savingWizard}
                onClick={handleSaveAsDraftCycle}
                className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-70 ${
                  themeDark
                    ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                    : "border-slate-300 text-slate-800 hover:bg-slate-50"
                }`}
              >
                <SavingButtonContent
                  isSaving={savingWizard}
                  savingLabel="സേവ് ചെയ്യുന്നു..."
                  idleLabel="ഡ്രാഫ്റ്റായി സേവ് ചെയ്യുക"
                  icon={<Save className="w-4 h-4 shrink-0" />}
                />
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => goToStep((step + 1) as WizardStep)}
                className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{step === 1 ? "അടുത്തത് · ചോദ്യങ്ങൾ" : "അടുത്തത് · പൂർത്തിയാക്കൽ"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={savingWizard}
                onClick={handlePublishAndOpen}
                className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-70"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {initialEditDraft && initialEditDraft.status !== "draft"
                    ? "മാറ്റങ്ങൾ സേവ് ചെയ്യുക"
                    : "സേവ് ചെയ്ത് പ്രസിദ്ധീകരിക്കുക"}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Pre-Publish Confirmation Overlay with Before -> After Highlight */}
        {confirmPublishCycle && (
          <div className="fixed inset-0 z-60 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className={`w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border p-5 sm:p-6 space-y-4 shadow-xl ${modalBg}`}>
              <div className="space-y-1">
                <h4 className="text-base sm:text-lg font-black">
                  {initialEditDraft && initialEditDraft.status !== "draft"
                    ? "മാറ്റങ്ങൾ സേവ് ചെയ്യുന്നതിന് മുമ്പ് ഉറപ്പാക്കുക"
                    : "പ്രോഗ്രാം സേവ് ചെയ്ത് പ്രസിദ്ധീകരിക്കുന്നതിന് മുമ്പ് ഉറപ്പാക്കുക"}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {confirmPublishCycle.title} · {periodSummary.startYmd} – {periodSummary.endYmd}
                </p>
              </div>

              {initialEditDraft && (
                <div className={`p-3.5 rounded-2xl border space-y-2.5 ${sectionBg}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-amber-700 dark:text-amber-400">
                      വരുത്തിയ മാറ്റങ്ങൾ (പഴയത് → പുതിയത്)
                    </span>
                    <span className="text-[11px] font-mono font-bold text-slate-500 tabular-nums">
                      {editDiffs.length} മാറ്റം
                    </span>
                  </div>
                  {editDiffs.length === 0 ? (
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      സമയത്തിലോ വിവരങ്ങളിലോ പ്രത്യേക മാറ്റങ്ങളൊന്നും വരുത്തിയിട്ടില്ല.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {editDiffs.map((diff) => (
                        <div
                          key={diff.key}
                          className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                            themeDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                          }`}
                        >
                          <div className="font-extrabold text-slate-800 dark:text-slate-200">
                            {diff.labelMl}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums">
                            <span className="line-through text-slate-400 dark:text-slate-500">
                              {diff.oldValueMl}
                            </span>
                            <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="font-bold text-emerald-700 dark:text-emerald-400">
                              {diff.newValueMl}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className={`grid ${cadenceRoleFlags.hasWeekly ? "grid-cols-2" : "grid-cols-1"} gap-3 tabular-nums`}>
                <div className={`p-3.5 rounded-2xl border ${sectionBg}`}>
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    സജീവ ദിവസങ്ങൾ
                  </div>
                  <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {periodSummary.activeDays} ദിവസം
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    ആകെ {periodSummary.totalDays} · അവധി {periodSummary.skippedDaysCount}
                  </div>
                </div>
                {cadenceRoleFlags.hasWeekly && (
                  <div className={`p-3.5 rounded-2xl border ${sectionBg}`}>
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      സജീവ ആഴ്ചകൾ
                    </div>
                    <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {periodSummary.activeWeeks} ആഴ്ച
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      ആകെ {periodSummary.totalWeeks} · നീക്കം {periodSummary.skippedWeeksCount}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
                <div className={`p-3.5 rounded-2xl border space-y-1 ${sectionBg}`}>
                  <div className="text-xs font-black">രക്ഷിതാക്കൾക്ക് (Parent)</div>
                  {periodSummary.parent.totalQuestions > 0 ? (
                    <>
                      <div className="text-xs font-bold">
                        {periodSummary.parent.totalQuestions} ചോദ്യങ്ങൾ ·{" "}
                        <span className="text-emerald-600 dark:text-emerald-400">
                          ആകെ {periodSummary.parent.expectedEntries} എൻട്രികൾ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Daily {periodSummary.parent.dailyQuestions} · Weekly {periodSummary.parent.weeklyQuestions}
                        {periodSummary.parent.customQuestions > 0 ? ` · ഇടവേള ${periodSummary.parent.customQuestions}` : ""} · Term{" "}
                        {periodSummary.parent.termQuestions}
                      </div>
                    </>
                  ) : (
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      ചോദ്യങ്ങളില്ല (0)
                    </div>
                  )}
                </div>

                <div className={`p-3.5 rounded-2xl border space-y-1 ${sectionBg}`}>
                  <div className="text-xs font-black">ഉസ്താദുമാർക്ക് (Usthad)</div>
                  {periodSummary.teacher.totalQuestions > 0 ? (
                    <>
                      <div className="text-xs font-bold">
                        {periodSummary.teacher.totalQuestions} ചോദ്യങ്ങൾ ·{" "}
                        <span className="text-emerald-600 dark:text-emerald-400">
                          ആകെ {periodSummary.teacher.expectedEntries} എൻട്രികൾ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Daily {periodSummary.teacher.dailyQuestions} · Weekly {periodSummary.teacher.weeklyQuestions}
                        {periodSummary.teacher.customQuestions > 0 ? ` · ഇടവേള ${periodSummary.teacher.customQuestions}` : ""} · Term{" "}
                        {periodSummary.teacher.termQuestions}
                      </div>
                    </>
                  ) : (
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      ചോദ്യങ്ങളില്ല (0)
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingWizard}
                  onClick={() => setConfirmPublishCycle(null)}
                  className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-50 ${
                    themeDark ? "border-slate-700 text-slate-300" : "border-slate-300 text-slate-700"
                  }`}
                >
                  തിരികെ പോയി തിരുത്തുക
                </button>
                <button
                  type="button"
                  disabled={savingWizard}
                  onClick={handleConfirmPublish}
                  className={`min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-80 ${
                    savingWizard ? "btn-saving-active" : ""
                  }`}
                >
                  <SavingButtonContent
                    isSaving={savingWizard}
                    savingLabel="സേവ് ചെയ്യുന്നു..."
                    idleLabel={
                      initialEditDraft && initialEditDraft.status !== "draft"
                        ? "ഉറപ്പാക്കി സേവ് ചെയ്യുക"
                        : "ഉറപ്പാക്കി പ്രസിദ്ധീകരിക്കുക"
                    }
                    icon={<CheckCircle2 className="w-4 h-4 shrink-0" />}
                  />
                </button>
              </div>
            </div>
          </div>
        )}

        <TarbiyahSadarNamazGuideModal
          isOpen={showNamazGuideModal}
          onClose={() => setShowNamazGuideModal(false)}
          lang="ml"
        />
      </div>
    </div>
  );
}

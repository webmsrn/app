import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  KeyRound,
  Lock,
  Pin,
  Search,
  Star,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  Student,
  StudentPinSourceType,
  StudentTarbiyahRecord,
  TarbiyahCadenceBucketKey,
  TarbiyahCycle,
  computeTarbiyahQuestionMaxPoints,
  evaluateParentEntryLockStatus,
  getEffectiveStudentPinInfo,
  hasTarbiyahParentCompleted,
  hasTarbiyahTeacherCompleted,
  isClassApplicableToTarbiyahCycle,
  isTarbiyahTeacherQuestion,
  normalizeTarbiyahClassName,
} from "../../types";
import { isDeadlineExpired } from "../../utils/deadlineTime";
import {
  PointRewardChip,
  TarbiyahBonusToggle,
  TarbiyahWidgetFeedbackMeta,
  renderQuestionInputWidget,
} from "./TarbiyahWidgets";
import {
  TarbiyahFloatingParticle,
  TarbiyahFlyingParticles,
} from "./TarbiyahGamifiedOverlay";
import {
  isTarbiyahSfxMuted,
  playTarbiyahPointSound,
  prefersReducedMotion,
  setTarbiyahSfxMuted,
  triggerTarbiyahHaptic,
} from "../../utils/tarbiyahGamifiedFeedback";
import {
  ALL_TARBIYAH_CADENCE_BUCKETS,
  TarbiyahAvailabilityEvalOptions,
  buildPeriodHistoryTimeline,
  doesPeriodKeyMatchBucket,
  evaluateTarbiyahQuestionAvailability,
  formatPeriodKeyMl,
  formatQuestionSpecialSummaryMl,
  formatYmdWithWeekdayMl,
  getCadenceShortMl,
  getIstWallDate,
  getLocalPeriodKey,
  getLoggedPeriodCountForQuestion,
  getQuestionCadenceBucket,
  isPeriodicBucket,
  mergeSidePeriodSubmission,
  partitionQuestionsByPendingPriority,
  resolveActivePeriodKeyForQuestion,
  resolveCycleTermDateBounds,
  shiftYmd,
  sortQuestionsPinnedFirst,
  ymdToMiddayIstMs,
} from "../../utils/tarbiyahCadence";
import {
  compareStudentsByRollAndName,
  formatCadenceBucketsMl,
} from "../../utils/whatsappReminder";

interface SadarEntryTabProps {
  cycle: TarbiyahCycle;
  students: Student[];
  availableClasses: string[];
  defaultEvaluatorName?: string;
  onUpdateCycle: (updater: (prev: TarbiyahCycle) => TarbiyahCycle) => void;
  onUpsertStudentPin?: (student: Student, customPin: string) => void;
  themeDark?: boolean;
}

type EntryFilter = "all" | "teacher_pending" | "parent_pending" | "completed";

export default function SadarEntryTab({
  cycle,
  students,
  availableClasses,
  defaultEvaluatorName = "സദർ ഉസ്താദ്",
  onUpdateCycle,
  onUpsertStudentPin,
  themeDark = false,
}: SadarEntryTabProps) {
  const eligibleClasses = useMemo(() => {
    const base = availableClasses.length > 0
      ? availableClasses
      : Array.from(new Set(students.filter((s) => s.isActive !== false).map((s) => normalizeTarbiyahClassName(s.classLevel))));
    const norm = Array.from(new Set(base.map((c) => normalizeTarbiyahClassName(c))));
    const filtered = norm.filter((c) => isClassApplicableToTarbiyahCycle(cycle, c));
    return (filtered.length > 0 ? filtered : norm).sort(
      (a, b) => (parseInt(a.replace(/\D/g, ""), 10) || 999) - (parseInt(b.replace(/\D/g, ""), 10) || 999)
    );
  }, [availableClasses, students, cycle]);

  const [selectedClass, setSelectedClass] = useState<string>(() => eligibleClasses[0] || "Class 1");
  const [selectedDiv, setSelectedDiv] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [entryFilter, setEntryFilter] = useState<EntryFilter>("all");
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [roleViewByStudent, setRoleViewByStudent] = useState<Record<string, "teacher" | "parent">>({});
  const [evaluatorName, setEvaluatorName] = useState<string>(defaultEvaluatorName || "സദർ ഉസ്താദ്");
  const [pinEditStudent, setPinEditStudent] = useState<Student | null>(null);
  const [pinDraftValue, setPinDraftValue] = useState("");
  const [unlockModalStudent, setUnlockModalStudent] = useState<Student | null>(null);
  const [unlockDayChoice, setUnlockDayChoice] = useState<"latest" | "yesterday" | "custom">("latest");
  const [unlockCustomDate, setUnlockCustomDate] = useState<string>("");
  const [unlockDurationHours, setUnlockDurationHours] = useState<24 | 48 | 168>(24);
  const termBounds = useMemo(() => resolveCycleTermDateBounds(cycle, "teacher"), [cycle]);
  const [selectedDateYmd, setSelectedDateYmd] = useState<string>(() => termBounds.maxEditableYmd);
  const clampedDateYmd = useMemo(() => {
    let d = selectedDateYmd || termBounds.maxEditableYmd;
    if (d < termBounds.startYmd) d = termBounds.startYmd;
    if (d > termBounds.maxEditableYmd) d = termBounds.maxEditableYmd;
    return d;
  }, [selectedDateYmd, termBounds.startYmd, termBounds.maxEditableYmd]);
  const isBackdatedDate = clampedDateYmd < termBounds.maxEditableYmd;
  const evalMs = useMemo(
    () => (isBackdatedDate ? ymdToMiddayIstMs(clampedDateYmd) : Date.now()),
    [isBackdatedDate, clampedDateYmd]
  );
  const evalOptions = useMemo<TarbiyahAvailabilityEvalOptions>(
    () => ({
      ignoreDateLock: true,
      targetPeriodKeyOverride: clampedDateYmd,
      ...(isBackdatedDate ? { backdatedBypassTimeWindow: true } : {}),
    }),
    [isBackdatedDate, clampedDateYmd]
  );
  // Pending status/badges MUST respect date locks (matching Reminders tab), unlike Sadar's override editor.
  const statusEvalOptions = useMemo<TarbiyahAvailabilityEvalOptions>(
    () => ({
      targetPeriodKeyOverride: clampedDateYmd,
      ...(isBackdatedDate ? { backdatedBypassTimeWindow: true } : {}),
    }),
    [isBackdatedDate, clampedDateYmd]
  );
  const isSkippedSelectedDate = useMemo(
    () => (cycle.cadenceSchedules?.daily?.skippedDates || []).includes(clampedDateYmd),
    [cycle.cadenceSchedules?.daily?.skippedDates, clampedDateYmd]
  );
  const selectedDateLockScope = cycle.cadenceSchedules?.daily?.lockedDates?.[clampedDateYmd];

  const isGamifiedTerm = cycle?.uiStyle === "gamified";
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => isTarbiyahSfxMuted());
  const [particles, setParticles] = useState<TarbiyahFloatingParticle[]>([]);
  const particleIdRef = React.useRef(1);

  const handleToggleSfxMute = () => {
    setSfxMuted((prev) => {
      const next = !prev;
      setTarbiyahSfxMuted(next);
      return next;
    });
  };

  const fireGamifiedWidgetFeedback = (meta: TarbiyahWidgetFeedbackMeta) => {
    if (!isGamifiedTerm) return;
    const delta = Number(meta.delta) || 0;
    playTarbiyahPointSound(delta, { isMilestone: meta.isMilestone });
    triggerTarbiyahHaptic(meta.isMilestone ? "milestone" : delta > 0 ? "collect" : "tap");
    if (delta > 0 && !prefersReducedMotion()) {
      const pid = particleIdRef.current++;
      const x = meta.x && meta.x > 0 ? meta.x : typeof window !== "undefined" ? window.innerWidth / 2 : 180;
      const y = meta.y && meta.y > 0 ? meta.y : typeof window !== "undefined" ? window.innerHeight * 0.45 : 240;
      setParticles((prev) => [...prev.slice(-8), { id: pid, x, y, delta, isMilestone: meta.isMilestone }]);
      window.setTimeout(() => {
        setParticles((prev) => prev.filter((p) => p.id !== pid));
      }, 900);
    }
  };

  const effectiveClass = eligibleClasses.includes(selectedClass)
    ? selectedClass
    : eligibleClasses[0] || selectedClass;

  const divisions = useMemo(() => {
    const set = new Set<string>();
    students
      .filter((s) => s.isActive !== false && normalizeTarbiyahClassName(s.classLevel) === effectiveClass)
      .forEach((s) => set.add(String(s.division || "A").toUpperCase()));
    return ["ALL", ...Array.from(set).sort()];
  }, [students, effectiveClass]);

  // Precompute open questions and active period keys ONCE per side (matches Reminders tab logic & avoids O(students * questions) Date stalls).
  const precomputedStatusSlots = useMemo(() => {
    const cleanOverride = clampedDateYmd.trim();
    const qs = cycle.questions || [];
    const build = (side: "parent" | "teacher") => {
      const byBucket = new Map<
        TarbiyahCadenceBucketKey,
        Array<{ id: string; isPeriodic: boolean; periodKey: string }>
      >();
      let openCount = 0;
      qs.forEach((q) => {
        if (!q || q.enabled !== false) return;
        if (q.target !== "both" && q.target !== side) return;
        const avail = evaluateTarbiyahQuestionAvailability(cycle, q, side, evalMs, statusEvalOptions);
        if (!avail.isOpen) return;
        const bucket = getQuestionCadenceBucket(q);
        const periodic = isPeriodicBucket(bucket);
        const periodKey = periodic
          ? cleanOverride && doesPeriodKeyMatchBucket(bucket, cleanOverride)
            ? cleanOverride
            : resolveActivePeriodKeyForQuestion(cycle, q, side, evalMs)
          : "term";
        const slot = { id: q.id, isPeriodic: periodic, periodKey };
        const arr = byBucket.get(bucket);
        if (arr) arr.push(slot);
        else byBucket.set(bucket, [slot]);
        openCount++;
      });
      const openBuckets = ALL_TARBIYAH_CADENCE_BUCKETS.filter((b) => byBucket.has(b));
      return { byBucket, openBuckets, openCount };
    };
    return { parent: build("parent"), teacher: build("teacher") };
  }, [cycle, evalMs, statusEvalOptions, clampedDateYmd]);

  const { classStudents, entryFilterCounts, studentStatusMap } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const statusMap = new Map<
      string,
      {
        pDone: boolean;
        tDone: boolean;
        pendingParentCount: number;
        pendingTeacherCount: number;
        pendingParentLabel: string;
        pendingTeacherLabel: string;
      }
    >();
    const counts = {
      all: 0,
      teacher_pending: 0,
      parent_pending: 0,
      completed: 0,
    };

    const evalSide = (
      rec: StudentTarbiyahRecord | undefined,
      side: "parent" | "teacher"
    ) => {
      const cfg = side === "parent" ? precomputedStatusSlots.parent : precomputedStatusSlots.teacher;
      const pendingBuckets: TarbiyahCadenceBucketKey[] = [];
      let pendingCount = 0;
      const sideLogs = rec?.periodLogs?.[side];
      const sideScores = side === "parent" ? rec?.parentScores : rec?.teacherScores;

      for (let i = 0; i < cfg.openBuckets.length; i++) {
        const bucket = cfg.openBuckets[i];
        const slots = cfg.byBucket.get(bucket);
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
          pendingCount += pendingInBucket;
        }
      }

      const legacyDone =
        side === "parent"
          ? hasTarbiyahParentCompleted(rec)
          : hasTarbiyahTeacherCompleted(rec, cycle.questions);
      const isDone = cfg.openCount > 0 ? pendingBuckets.length === 0 : legacyDone;
      const label = !isDone
        ? formatCadenceBucketsMl(pendingBuckets.length > 0 ? pendingBuckets : cfg.openBuckets)
        : "";
      return { isDone, pendingCount, label };
    };

    const filtered: Student[] = [];
    students.forEach((s) => {
      if (!s || s.isActive === false) return;
      if (normalizeTarbiyahClassName(s.classLevel) !== effectiveClass) return;
      if (selectedDiv !== "ALL" && String(s.division || "A").toUpperCase() !== selectedDiv) return;
      if (q) {
        const matchName = s.name.toLowerCase().includes(q);
        const matchAdm = String(s.admissionNumber || "").toLowerCase().includes(q);
        const matchRoll = String(s.rollNo ?? s.rollNumber ?? "").toLowerCase().includes(q);
        if (!matchName && !matchAdm && !matchRoll) return;
      }

      // Check both normalized class key and raw legacy class key so older submissions aren't miscounted as pending.
      const rec = cycle.records?.[effectiveClass]?.[s.id] || cycle.records?.[s.classLevel]?.[s.id];
      const pRes = evalSide(rec, "parent");
      const tRes = evalSide(rec, "teacher");
      statusMap.set(s.id, {
        pDone: pRes.isDone,
        tDone: tRes.isDone,
        pendingParentCount: pRes.pendingCount,
        pendingTeacherCount: tRes.pendingCount,
        pendingParentLabel: pRes.label,
        pendingTeacherLabel: tRes.label,
      });

      counts.all++;
      if (!tRes.isDone) counts.teacher_pending++;
      if (!pRes.isDone) counts.parent_pending++;
      if (tRes.isDone && pRes.isDone) counts.completed++;

      if (entryFilter === "teacher_pending" && tRes.isDone) return;
      if (entryFilter === "parent_pending" && pRes.isDone) return;
      if (entryFilter === "completed" && !(tRes.isDone && pRes.isDone)) return;
      filtered.push(s);
    });

    filtered.sort(compareStudentsByRollAndName);
    return {
      classStudents: filtered,
      entryFilterCounts: counts,
      studentStatusMap: statusMap,
    };
  }, [students, effectiveClass, selectedDiv, searchQuery, entryFilter, cycle, precomputedStatusSlots]);

  const parentQs = useMemo(
    () =>
      sortQuestionsPinnedFirst(
        (cycle.questions || []).filter((q) => q && q.enabled !== false && (q.target === "parent" || q.target === "both"))
      ),
    [cycle.questions]
  );

  const classLockEval = evaluateParentEntryLockStatus(cycle, effectiveClass);
  const getDraftScoreForPeriod = (rec: StudentTarbiyahRecord | undefined, q: TarbiyahCycle["questions"][number]) => {
    if (!rec) return undefined;
    const bucket = getQuestionCadenceBucket(q);
    if (isPeriodicBucket(bucket)) {
      const pk = resolveActivePeriodKeyForQuestion(cycle, q, "teacher", evalMs);
      return rec.periodLogs?.teacher?.[pk]?.[q.id]?.score;
    }
    return rec.teacherScores?.[q.id];
  };

  const getBonusCheckedForPeriod = (rec: StudentTarbiyahRecord | undefined, q: TarbiyahCycle["questions"][number]) => {
    if (!rec) return false;
    const bucket = getQuestionCadenceBucket(q);
    if (isPeriodicBucket(bucket)) {
      const pk = resolveActivePeriodKeyForQuestion(cycle, q, "teacher", evalMs);
      return (rec.periodLogs?.teacher?.[pk]?.[q.id]?.bonusScore || 0) > 0;
    }
    return (rec.teacherBonusScores?.[q.id] || 0) > 0;
  };

  const getDraftChecklistForPeriod = (
    rec: StudentTarbiyahRecord | undefined,
    q: TarbiyahCycle["questions"][number]
  ): string[] | undefined => {
    if (!rec) return undefined;
    const bucket = getQuestionCadenceBucket(q);
    if (isPeriodicBucket(bucket)) {
      const pk = resolveActivePeriodKeyForQuestion(cycle, q, "teacher", evalMs);
      return rec.periodLogs?.teacher?.[pk]?.[q.id]?.selectedChecklist;
    }
    return rec.teacherChecklistSelections?.[q.id];
  };

  const handleTeacherChange = (
    student: Student,
    qId: string,
    val: number,
    isBonusToggle?: boolean,
    bonusChecked?: boolean,
    checklistKeys?: string[]
  ) => {
    onUpdateCycle((prev) => {
      const cls = normalizeTarbiyahClassName(student.classLevel);
      const existingRec = prev.records?.[cls]?.[student.id] || prev.records?.[student.classLevel]?.[student.id];
      const baseMap: Record<string, number> = {};
      const bonusMap: Record<string, boolean> = {};
      const checklistMap: Record<string, string[]> = {};

      (prev.questions || []).filter(isTarbiyahTeacherQuestion).forEach((q) => {
        const cur = getDraftScoreForPeriod(existingRec, q);
        if (typeof cur === "number") baseMap[q.id] = cur;
        bonusMap[q.id] = getBonusCheckedForPeriod(existingRec, q);
        const curChecklist = getDraftChecklistForPeriod(existingRec, q);
        if (Array.isArray(curChecklist)) checklistMap[q.id] = curChecklist;
      });

      if (isBonusToggle) {
        bonusMap[qId] = Boolean(bonusChecked);
      } else {
        baseMap[qId] = val;
        if (Array.isArray(checklistKeys)) {
          checklistMap[qId] = checklistKeys;
        }
      }

      const merged = mergeSidePeriodSubmission({
        questions: prev.questions || [],
        existingRec,
        side: "teacher",
        periodBaseScores: baseMap,
        periodBonusChecked: bonusMap,
        periodChecklistSelections: checklistMap,
        skippedDates: prev.cadenceSchedules?.daily?.skippedDates,
        skippedWeeks: prev.cadenceSchedules?.weekly?.skippedWeeks,
        cycle: prev,
        nowMs: evalMs,
        targetPeriodKeyOverride: isBackdatedDate ? clampedDateYmd : undefined,
        studentMeta: {
          studentId: student.id,
          studentName: student.name,
          classLevel: cls,
          division: String(student.division || "A").toUpperCase(),
          rollNo: String(student.rollNo ?? student.rollNumber ?? ""),
          admissionNumber: student.admissionNumber,
        },
        evaluatorName: evaluatorName.trim() || "സദർ ഉസ്താദ്",
      });

      return {
        ...prev,
        records: {
          ...(prev.records || {}),
          [cls]: {
            ...(prev.records?.[cls] || {}),
            [student.id]: merged,
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleRemarksChange = (student: Student, remarks: string) => {
    onUpdateCycle((prev) => {
      const cls = normalizeTarbiyahClassName(student.classLevel);
      const existingRec = prev.records?.[cls]?.[student.id] || prev.records?.[student.classLevel]?.[student.id];
      const base: StudentTarbiyahRecord = existingRec || {
        studentId: student.id,
        studentName: student.name,
        classLevel: cls,
        division: String(student.division || "A").toUpperCase(),
        rollNo: String(student.rollNo ?? student.rollNumber ?? ""),
        admissionNumber: student.admissionNumber,
        parentScores: {},
        parentVerified: false,
        teacherScores: {},
        totalParentPoints: 0,
        maxParentPoints: 0,
        totalTeacherPoints: 0,
        maxTeacherPoints: 0,
        totalScore: 0,
        maxTotalScore: 0,
        percentage: 0,
      };
      return {
        ...prev,
        records: {
          ...(prev.records || {}),
          [cls]: {
            ...(prev.records?.[cls] || {}),
            [student.id]: { ...base, remarks },
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleToggleClassParentOverride = () => {
    onUpdateCycle((prev) => {
      const current = prev.classParentOverrides?.[effectiveClass];
      const nextOpen = current ? !current.isOpen : classLockEval.isLocked;
      return {
        ...prev,
        classParentOverrides: {
          ...(prev.classParentOverrides || {}),
          [effectiveClass]: {
            isOpen: nextOpen,
            unlockedAt: new Date().toISOString(),
            unlockedById: "sadar",
            unlockedByName: "സദർ ഉസ്താദ്",
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleToggleStudentUnlock = (
    studentId: string,
    grantUnlock?: boolean,
    targetPeriodKey?: string,
    durationHours: number = 24
  ) => {
    onUpdateCycle((prev) => {
      const nextMap = { ...(prev.unlockedParentStudentIds || {}) };
      const shouldGrant = grantUnlock !== undefined ? grantUnlock : !nextMap[studentId];
      if (!shouldGrant) {
        delete nextMap[studentId];
      } else {
        const now = new Date();
        const untilIso = new Date(now.getTime() + Math.max(1, durationHours) * 3600000).toISOString();
        nextMap[studentId] = {
          unlockedAt: now.toISOString(),
          unlockedUntil: untilIso,
          unlockedById: "sadar",
          unlockedByName: evaluatorName.trim() || "സദർ ഉസ്താദ്",
          ...(targetPeriodKey ? { targetPeriodKey } : {}),
        };
      }
      return {
        ...prev,
        unlockedParentStudentIds: nextMap,
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const surfaceCls = themeDark
    ? "bg-slate-900 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";
  const inputCls = themeDark
    ? "bg-slate-950 border-slate-800 text-white"
    : "bg-slate-50 border-slate-200 text-slate-900";

  return (
    <div className="space-y-4">
      {isGamifiedTerm && <TarbiyahFlyingParticles particles={particles} />}
      {/* Top Controls */}
      <div className={`p-4 rounded-2xl border space-y-3 ${surfaceCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={effectiveClass}
              onChange={(e) => {
                setSelectedClass(e.target.value);
                setSelectedDiv("ALL");
              }}
              className={`min-h-[44px] px-3 rounded-xl border text-xs sm:text-sm font-bold ${inputCls}`}
            >
              {eligibleClasses.map((cls) => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>
            <select
              value={selectedDiv}
              onChange={(e) => setSelectedDiv(e.target.value)}
              className={`min-h-[44px] px-3 rounded-xl border text-xs sm:text-sm font-bold ${inputCls}`}
            >
              {divisions.map((d) => (
                <option key={d} value={d}>{d === "ALL" ? "എല്ലാ ഡിവിഷനും" : `ഡിവിഷൻ ${d}`}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleToggleClassParentOverride}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                classLockEval.isLocked
                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300"
                  : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-300"
              }`}
            >
              {classLockEval.isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
              <span>{classLockEval.isLocked ? `${effectiveClass} പാരന്റ് ലോക്ക് (അൺലോക്ക് ചെയ്യുക)` : `${effectiveClass} പാരന്റ് തുറന്നത്`}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={evaluatorName}
              onChange={(e) => setEvaluatorName(e.target.value)}
              placeholder="വിലയിരുത്തുന്ന ആളുടെ പേര്"
              aria-label="വിലയിരുത്തുന്ന ആളുടെ പേര്"
              className={`min-h-[44px] w-44 px-3 rounded-xl border text-xs font-bold ${inputCls}`}
            />
            {isGamifiedTerm && (
              <button
                type="button"
                onClick={handleToggleSfxMute}
                aria-label={sfxMuted ? "ശബ്ദവും വൈബ്രേഷനും ഓൺ ചെയ്യുക" : "ശബ്ദവും വൈബ്രേഷനും മ്യൂട്ട് ചെയ്യുക"}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  sfxMuted
                    ? themeDark
                      ? "border-slate-700 text-slate-300 bg-slate-900"
                      : "border-slate-200 text-slate-600 bg-slate-50"
                    : "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-300"
                }`}
              >
                {sfxMuted ? <VolumeX className="w-4 h-4 shrink-0" /> : <Volume2 className="w-4 h-4 shrink-0" />}
                <span>{sfxMuted ? "മ്യൂട്ട്" : "ശബ്ദം"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Term-bounded Back-Date Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 mr-1">
              <CalendarDays className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>വിലയിരുത്തൽ തീയതി:</span>
            </span>
            <button
              type="button"
              disabled={clampedDateYmd <= termBounds.startYmd}
              onClick={() => setSelectedDateYmd(shiftYmd(clampedDateYmd, -1))}
              className={`min-h-[40px] min-w-[40px] px-2 rounded-xl border disabled:opacity-40 flex items-center justify-center cursor-pointer transition ${inputCls}`}
              title="മുൻ ദിവസം"
              aria-label="മുൻ ദിവസം"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={clampedDateYmd}
              min={termBounds.startYmd}
              max={termBounds.maxEditableYmd}
              onChange={(e) => {
                const v = e.target.value;
                if (/^\d{4}-\d{2}-\d{2}$/.test(v)) setSelectedDateYmd(v);
              }}
              aria-label="വിലയിരുത്തൽ തീയതി തിരഞ്ഞെടുക്കുക"
              className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-mono font-extrabold outline-none focus:border-emerald-500 tabular-nums ${inputCls}`}
            />
            <button
              type="button"
              disabled={clampedDateYmd >= termBounds.maxEditableYmd}
              onClick={() => setSelectedDateYmd(shiftYmd(clampedDateYmd, 1))}
              className={`min-h-[40px] min-w-[40px] px-2 rounded-xl border disabled:opacity-40 flex items-center justify-center cursor-pointer transition ${inputCls}`}
              title="അടുത്ത ദിവസം"
              aria-label="അടുത്ത ദിവസം"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {isBackdatedDate && (
              <button
                type="button"
                onClick={() => setSelectedDateYmd(termBounds.maxEditableYmd)}
                className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold whitespace-nowrap cursor-pointer transition"
              >
                ഇന്ന്
              </button>
            )}
          </div>
          <div className="text-xs font-bold tabular-nums flex flex-wrap items-center gap-2">
            {isSkippedSelectedDate ? (
              <span className="text-rose-600 dark:text-rose-400">
                {formatYmdWithWeekdayMl(clampedDateYmd)} · അവധി / ഒഴിവാക്കിയ ദിനം
              </span>
            ) : isBackdatedDate ? (
              <span className="text-sky-700 dark:text-sky-300">
                മുൻ ദിവസത്തെ എൻട്രി: {formatYmdWithWeekdayMl(clampedDateYmd)}
              </span>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                ഇന്നത്തെ ദിനം · {formatYmdWithWeekdayMl(clampedDateYmd)}
              </span>
            )}
            {selectedDateLockScope && (
              <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  ലോക്ക് (
                  {selectedDateLockScope === "both"
                    ? "രക്ഷിതാവും ഉസ്താദും"
                    : selectedDateLockScope === "parent"
                    ? "രക്ഷിതാവ്"
                    : "ഉസ്താദ്"}
                  ) · സദറിന് എഡിറ്റ് ചെയ്യാം
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="കുട്ടിയുടെ പേര് / റോൾ നമ്പർ / അഡ്മിഷൻ നമ്പർ..."
              className={`w-full min-h-[44px] pl-9 pr-3 rounded-xl border text-sm outline-none ${inputCls}`}
            />
          </div>
          <div className={`flex items-center gap-1 p-1 rounded-xl border overflow-x-auto ${inputCls}`}>
            {(
              [
                { id: "all", label: "എല്ലാവരും", count: entryFilterCounts.all },
                { id: "teacher_pending", label: "ഉസ്താദ് ബാക്കി", count: entryFilterCounts.teacher_pending },
                { id: "parent_pending", label: "രക്ഷിതാവ് ബാക്കി", count: entryFilterCounts.parent_pending },
                { id: "completed", label: "പൂർത്തിയായത്", count: entryFilterCounts.completed },
              ] as Array<{ id: EntryFilter; label: string; count: number }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setEntryFilter(f.id);
                  setExpandedStudentId(null);
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer tabular-nums ${
                  entryFilter === f.id ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {f.label} ({f.count})
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Students List */}
      {classStudents.length === 0 ? (
        <div className={`p-8 rounded-2xl border text-center text-sm text-slate-500 ${surfaceCls}`}>
          ഈ ക്ലാസിൽ തിരഞ്ഞെടുത്ത ഫിൽറ്റർ അനുസരിച്ച് കുട്ടികളില്ല.
        </div>
      ) : (
        <div className="space-y-3">
          {classStudents.map((st, idx) => {
            const cls = normalizeTarbiyahClassName(st.classLevel);
            const rec = cycle.records?.[cls]?.[st.id] || cycle.records?.[st.classLevel]?.[st.id];
            const isExpanded = expandedStudentId === st.id;
            const studentRoleView = roleViewByStudent[st.id] || "teacher";
            const cachedStatus = studentStatusMap.get(st.id);
            const pDone = cachedStatus ? cachedStatus.pDone : hasTarbiyahParentCompleted(rec);
            const tDone = cachedStatus ? cachedStatus.tDone : hasTarbiyahTeacherCompleted(rec, cycle.questions);
            const pendingParentCount = cachedStatus?.pendingParentCount ?? 0;
            const pendingTeacherCount = cachedStatus?.pendingTeacherCount ?? 0;
            const pendingParentLabel = cachedStatus?.pendingParentLabel || "";
            const pendingTeacherLabel = cachedStatus?.pendingTeacherLabel || "";
            const stOv = cycle.unlockedParentStudentIds?.[st.id] as
              | { unlockedAt?: string; unlockedUntil?: string; extendedUntil?: string; targetPeriodKey?: string }
              | undefined;
            const stOvUntil = stOv?.unlockedUntil || stOv?.extendedUntil;
            const stOvExpired = Boolean(stOvUntil && isDeadlineExpired(stOvUntil));
            const stTargetPk = typeof stOv?.targetPeriodKey === "string" ? stOv.targetPeriodKey.trim() : "";
            let stLastSub: string | undefined = rec?.parentEvaluatedAt || rec?.termEvaluatedAt;
            if (stTargetPk) {
              if (stTargetPk === "term") {
                stLastSub = rec?.termEvaluatedAt;
              } else {
                const pMap = rec?.periodLogs?.parent?.[stTargetPk] || {};
                let latestTargetTs = NaN;
                Object.values(pMap).forEach((entry) => {
                  const ts = entry?.updatedAt ? Date.parse(entry.updatedAt) : NaN;
                  if (!Number.isNaN(ts) && (Number.isNaN(latestTargetTs) || ts > latestTargetTs)) {
                    latestTargetTs = ts;
                  }
                });
                stLastSub = !Number.isNaN(latestTargetTs) ? new Date(latestTargetTs).toISOString() : undefined;
              }
            }
            const hasStudentUnlock = Boolean(
              stOv?.unlockedAt &&
                !stOvExpired &&
                (!stLastSub || Date.parse(stOv.unlockedAt) > Date.parse(stLastSub))
            );
            const pinInfo = getEffectiveStudentPinInfo(
              st,
              (cycle.parentPinSource || "dob") as StudentPinSourceType
            );

            return (
              <div
                key={st.id}
                style={{ "--stagger-i": idx } as React.CSSProperties}
                className={`rounded-2xl border overflow-hidden animate-stagger-item ${surfaceCls}`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedStudentId(isExpanded ? null : st.id)}
                  className="w-full min-h-[60px] px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-slate-500 tabular-nums">
                        #{st.rollNo ?? st.rollNumber ?? "-"}
                      </span>
                      <span className="text-sm sm:text-base font-extrabold truncate">{st.name}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {cls} {st.division || "A"} ·{" "}
                      <span className={pDone ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-amber-600 dark:text-amber-400"}>
                        രക്ഷിതാവ് {pDone ? "✓" : pendingParentLabel ? `ബാക്കി (${pendingParentLabel})` : "ബാക്കി"}
                      </span>{" "}
                      ·{" "}
                      <span className={tDone ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-amber-600 dark:text-amber-400"}>
                        ഉസ്താദ് {tDone ? "✓" : pendingTeacherLabel ? `ബാക്കി (${pendingTeacherLabel})` : "ബാക്കി"}
                      </span>
                      {pinInfo.pin && (
                        <>
                          {" · "}
                          <span className="font-mono">PIN: {pinInfo.pin}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isGamifiedTerm ? (
                      <div className="flex flex-col items-end gap-0.5 tabular-nums">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-mono text-xs font-black border ${
                            (rec?.totalScore || 0) > 0
                              ? "bg-amber-400 text-slate-950 border-amber-300 shadow-2xs"
                              : themeDark
                                ? "bg-slate-800 text-slate-300 border-slate-700"
                                : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 shrink-0 ${
                              (rec?.totalScore || 0) > 0
                                ? "fill-slate-950 text-slate-950"
                                : "text-amber-500"
                            }`}
                          />
                          <span>
                            {rec?.totalScore || 0}/{rec?.maxTotalScore || 0}
                          </span>
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">സമർപ്പിച്ച ദി. {rec?.percentage || 0}%</span>
                      </div>
                    ) : (
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400">
                          {rec?.totalScore || 0}/{rec?.maxTotalScore || 0}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">സമർപ്പിച്ച ദി. {rec?.percentage || 0}%</div>
                      </div>
                    )}
                    {isExpanded ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
                    {/* Role Split + Quick Student Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className={`inline-flex p-1 rounded-xl border ${inputCls}`}>
                        <button
                          type="button"
                          onClick={() => setRoleViewByStudent((prev) => ({ ...prev, [st.id]: "teacher" }))}
                          className={`min-h-[38px] px-3 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                            studentRoleView === "teacher" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          ഉസ്താദ് മൂല്യനിർണ്ണയം {pendingTeacherCount > 0 ? `(${pendingTeacherCount} ബാക്കി)` : ""}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRoleViewByStudent((prev) => ({ ...prev, [st.id]: "parent" }))}
                          className={`min-h-[38px] px-3 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                            studentRoleView === "parent" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          രക്ഷിതാവ് (കാണാൻ മാത്രം) {pendingParentCount > 0 ? `(${pendingParentCount} ബാക്കി)` : ""}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const yestDt = getIstWallDate(Date.now() - 86400000);
                            const yestYmd = getLocalPeriodKey("daily", yestDt);
                            const curTarget = stTargetPk;
                            if (curTarget) {
                              if (curTarget === yestYmd) {
                                setUnlockDayChoice("yesterday");
                              } else {
                                setUnlockDayChoice("custom");
                                setUnlockCustomDate(curTarget);
                              }
                            } else {
                              setUnlockDayChoice("latest");
                              setUnlockCustomDate(yestYmd);
                            }
                            setUnlockDurationHours(24);
                            setUnlockModalStudent(st);
                          }}
                          className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                            hasStudentUnlock
                              ? "bg-emerald-600 text-white border-emerald-500"
                              : themeDark
                                ? "border-slate-700 text-slate-300"
                                : "border-slate-200 text-slate-700"
                          }`}
                        >
                          {hasStudentUnlock ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          <span>
                            {hasStudentUnlock
                              ? `അൺലോക്ക് സജീവം${stTargetPk ? ` (${formatPeriodKeyMl(stTargetPk, cycle)})` : ""}`
                              : "പാരന്റ് അൺലോക്ക് / തിരുത്തൽ"}
                          </span>
                        </button>
                        {onUpsertStudentPin && (
                          <button
                            type="button"
                            onClick={() => {
                              setPinEditStudent(st);
                              setPinDraftValue(st.customPin || "");
                            }}
                            className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                              themeDark ? "border-slate-700 text-slate-300" : "border-slate-200 text-slate-700"
                            }`}
                          >
                            <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                            <span>PIN മാറ്റുക</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {studentRoleView === "teacher" ? (
                      (() => {
                        const part = partitionQuestionsByPendingPriority(
                          cycle.questions || [],
                          rec,
                          "teacher",
                          cycle,
                          evalMs,
                          evalOptions
                        );
                        const orderedActive = part.fixedOpen;
                        const timeline = buildPeriodHistoryTimeline(rec, "teacher", cycle, 8);
                        return (
                          <div className="space-y-4">
                            {orderedActive.length > 0 && (
                              <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold flex flex-wrap items-center justify-between gap-2 tabular-nums">
                                <span className={part.pendingPriority.length > 0 ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-400"}>
                                  {part.pendingPriority.length > 0
                                    ? `ഈ പിരീഡിൽ ${part.pendingPriority.length} ചോദ്യങ്ങൾ ബാക്കി`
                                    : "ഈ പിരീഡിലെ എല്ലാ ചോദ്യങ്ങളും പൂർത്തിയായി ✓"}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  രേഖപ്പെടുത്തിയത്: {part.completedCurrent.length}/{orderedActive.length}
                                </span>
                              </div>
                            )}

                            {orderedActive.length === 0 && part.lockedOrClosed.length === 0 ? (
                              <p className="text-xs text-slate-500">ഉസ്താദിനുള്ള ചോദ്യങ്ങളൊന്നും സജീവമല്ല.</p>
                            ) : (
                              <>
                                {orderedActive.length > 0 && (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {orderedActive.map(({ q, bucket, avail, submittedCurrent }, qIdx) => {
                                      const currentVal = getDraftScoreForPeriod(rec, q);
                                      const bonusChecked = getBonusCheckedForPeriod(rec, q);
                                      const qMaxPts = computeTarbiyahQuestionMaxPoints(q);
                                      const qBonusPts = q.bonusConfig?.enabled && Number(q.bonusConfig.points) > 0 ? Number(q.bonusConfig.points) : 0;
                                      const qEarnedNow = (currentVal ?? 0) + (bonusChecked ? qBonusPts : 0);
                                      const qTotalMaxNow = qMaxPts + qBonusPts;
                                      return (
                                        <div
                                          key={q.id}
                                          className={`p-3 rounded-2xl border ${
                                            !submittedCurrent
                                              ? themeDark
                                                ? "bg-slate-950 border-amber-700/60"
                                                : "bg-amber-50/35 border-amber-200"
                                              : isGamifiedTerm
                                                ? themeDark
                                                  ? "bg-emerald-950/30 border-emerald-700/80 shadow-2xs"
                                                  : "bg-gradient-to-br from-emerald-50/75 via-white to-amber-50/40 border-emerald-300 shadow-2xs"
                                                : themeDark
                                                  ? "bg-emerald-950/20 border-emerald-800/70"
                                                  : "bg-emerald-50/35 border-emerald-200"
                                          }`}
                                        >
                                          <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold">
                                                <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                                                  {String(qIdx + 1).padStart(2, "0")}.
                                                </span>
                                                {q.pinned && <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                                                <span>{q.titleMl}</span>
                                              </div>
                                              {q.descriptionMl && (
                                                <p className="text-[11px] text-slate-500 mt-0.5">{q.descriptionMl}</p>
                                              )}
                                              {(() => {
                                                const spSummary = formatQuestionSpecialSummaryMl(q);
                                                return spSummary ? (
                                                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 mt-0.5 tabular-nums">
                                                    {spSummary}
                                                  </p>
                                                ) : null;
                                              })()}
                                            </div>
                                            <div className="text-right shrink-0 tabular-nums flex flex-col items-end gap-0.5">
                                              {isGamifiedTerm ? (
                                                <div className="flex items-center gap-1">
                                                  <PointRewardChip
                                                    points={qEarnedNow}
                                                    selected={qEarnedNow > 0}
                                                    compact
                                                    themeDark={themeDark}
                                                  />
                                                  <span className="text-[10px] font-mono text-slate-500">
                                                    / {qTotalMaxNow}
                                                  </span>
                                                </div>
                                              ) : (
                                                <span className="text-[11px] font-mono text-slate-500 block">
                                                  {avail.activeSlot?.labelMl ? `${avail.activeSlot.labelMl} · ` : ""}
                                                  {getCadenceShortMl(bucket)} · {qMaxPts}pt
                                                </span>
                                              )}
                                              <span className={`text-[10px] font-extrabold ${submittedCurrent ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                                                {isGamifiedTerm
                                                  ? `${avail.activeSlot?.labelMl ? `${avail.activeSlot.labelMl} · ` : ""}${getCadenceShortMl(bucket)} · `
                                                  : ""}
                                                {submittedCurrent ? "രേഖപ്പെടുത്തി ✓" : "ബാക്കി"}
                                              </span>
                                            </div>
                                          </div>
                                           {renderQuestionInputWidget(
                                            q,
                                            currentVal,
                                            (v) => handleTeacherChange(st, q.id, v),
                                            themeDark,
                                            {
                                              widgetKey: `${st.id}_${q.id}_${clampedDateYmd}`,
                                              selectedChecklist: getDraftChecklistForPeriod(rec, q),
                                              onChecklistChange: (keys, totalScore) =>
                                                handleTeacherChange(st, q.id, totalScore, false, undefined, keys),
                                              ...(isGamifiedTerm
                                                ? { uiStyle: "gamified", onFeedback: fireGamifiedWidgetFeedback }
                                                : {}),
                                            }
                                          )}
                                          {q.answerType !== "namaz_options" && (
                                            <TarbiyahBonusToggle
                                              question={q}
                                              checked={bonusChecked}
                                              onToggle={(checked) => handleTeacherChange(st, q.id, currentVal ?? 0, true, checked)}
                                              themeDark={themeDark}
                                              uiStyle={isGamifiedTerm ? "gamified" : "classic"}
                                              onFeedback={isGamifiedTerm ? fireGamifiedWidgetFeedback : undefined}
                                            />
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {part.lockedOrClosed.length > 0 && (
                                  <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5 opacity-80">
                                    <div className="text-xs font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                                      <Clock className="w-3.5 h-3.5" />
                                      <span>നിലവിൽ തുറന്നിട്ടില്ലാത്ത വിഭാഗങ്ങൾ ({part.lockedOrClosed.length})</span>
                                    </div>
                                    <div className="text-[11px] text-slate-500 space-y-0.5">
                                      {part.lockedOrClosed.map(({ q, avail }) => (
                                        <div key={q.id}>
                                          {q.titleMl} — {avail.reasonMl}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </>
                            )}

                            {timeline.length > 0 && (
                              <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                                <div className="font-bold text-slate-600 dark:text-slate-300">
                                  മുൻ പിരീഡ് രേഖകൾ (ദിവസം തുറക്കാൻ ടാപ്പ് ചെയ്യുക)
                                </div>
                                <div className="flex flex-wrap gap-1.5 text-[11px] font-mono tabular-nums">
                                  {timeline.map((item) => {
                                    const isDailyYmd =
                                      /^\d{4}-\d{2}-\d{2}$/.test(item.periodKey) &&
                                      item.periodKey >= termBounds.startYmd &&
                                      item.periodKey <= termBounds.maxEditableYmd;
                                    const isSelectedDay = item.periodKey === clampedDateYmd;
                                    if (isDailyYmd) {
                                      return (
                                        <button
                                          key={item.periodKey}
                                          type="button"
                                          onClick={() => setSelectedDateYmd(item.periodKey)}
                                          className={`min-h-[30px] px-2.5 rounded-lg border cursor-pointer transition ${
                                            isSelectedDay
                                              ? "bg-emerald-600 text-white border-emerald-600 font-extrabold"
                                              : themeDark
                                                ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                                                : "border-slate-200 text-slate-600 bg-slate-50 hover:bg-slate-100"
                                          }`}
                                        >
                                          {item.labelMl}: {item.status === "skipped" ? "അവധി" : `${item.earnedPoints} pt`}
                                        </button>
                                      );
                                    }
                                    return (
                                      <span
                                        key={item.periodKey}
                                        className="px-2 py-1 text-slate-500"
                                      >
                                        {item.labelMl}: {item.status === "skipped" ? "അവധി" : `${item.earnedPoints} pt`}
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Remarks */}
                            <div className="space-y-1">
                              <label className="block text-xs font-bold">ഉസ്താദ് / സദർ കുറിപ്പ്</label>
                              <input
                                type="text"
                                value={rec?.remarks || ""}
                                onChange={(e) => handleRemarksChange(st, e.target.value)}
                                placeholder="കുട്ടിയെക്കുറിച്ചുള്ള അഭിപ്രായം രേഖപ്പെടുത്തുക..."
                                className={`w-full min-h-[44px] px-3 rounded-xl border text-xs sm:text-sm outline-none ${inputCls}`}
                              />
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      /* Separate Parent Read-Only Role Summary View */
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-slate-600 dark:text-slate-400">
                            രക്ഷിതാവിന്റെ വിലയിരുത്തൽ ({rec?.totalParentPoints || 0}/{rec?.maxParentPoints || 0} pt)
                          </span>
                          {rec?.parentEvaluatedAt && (
                            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{rec.parentEvaluatorName || "രക്ഷിതാവ്"}</span>
                            </span>
                          )}
                        </div>
                        {parentQs.length === 0 ? (
                          <p className="text-xs text-slate-500">രക്ഷിതാക്കൾക്കുള്ള ചോദ്യങ്ങളൊന്നുമില്ല.</p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {parentQs.map((q) => {
                              const pBucket = getQuestionCadenceBucket(q);
                              const loggedCount = isPeriodicBucket(pBucket)
                                ? getLoggedPeriodCountForQuestion(rec, "parent", q.id, pBucket)
                                : 1;
                              const pMaxQ = computeTarbiyahQuestionMaxPoints(q);
                              return (
                                <div
                                  key={q.id}
                                  className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                                    themeDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"
                                  }`}
                                >
                                  <span className="truncate text-slate-600 dark:text-slate-300 flex items-center gap-1">
                                    {q.pinned && <Pin className="w-3 h-3 text-amber-500 shrink-0" />}
                                    <span className="truncate">{q.titleMl}</span>
                                  </span>
                                  <span className="font-mono font-bold tabular-nums shrink-0">
                                    {rec?.parentScores?.[q.id] ?? "—"}/
                                    {isPeriodicBucket(pBucket) ? pMaxQ * Math.max(1, loggedCount) : pMaxQ}
                                    {isPeriodicBucket(pBucket) && loggedCount > 0 ? ` (${loggedCount}x)` : ""}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Inline Custom PIN Modal */}
      {pinEditStudent && onUpsertStudentPin && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className={`w-full max-w-sm rounded-2xl border p-5 space-y-4 ${surfaceCls}`}>
            <h4 className="text-base font-black">കസ്റ്റം PIN തിരുത്തുക · {pinEditStudent.name}</h4>
            <input
              type="text"
              value={pinDraftValue}
              onChange={(e) => setPinDraftValue(e.target.value.slice(0, 12))}
              placeholder="പുതിയ 4–6 അക്ക PIN നൽകുക"
              className={`w-full min-h-[44px] px-3 rounded-xl border text-sm font-mono font-bold ${inputCls}`}
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPinEditStudent(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                റദ്ദാക്കുക
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpsertStudentPin(pinEditStudent, pinDraftValue.trim());
                  setPinEditStudent(null);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
              >
                സേവ് ചെയ്യുക
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Student Past-Day Resubmit Unlock Modal */}
      {unlockModalStudent && (() => {
        const todayYmd = getLocalPeriodKey("daily", getIstWallDate());
        const yestYmd = getLocalPeriodKey("daily", getIstWallDate(Date.now() - 86400000));
        const curOv = cycle.unlockedParentStudentIds?.[unlockModalStudent.id];
        const minDateYmd = cycle.startDate || "";
        const computedTargetPk =
          unlockDayChoice === "yesterday"
            ? yestYmd
            : unlockDayChoice === "custom"
            ? unlockCustomDate.trim() || yestYmd
            : undefined;
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setUnlockModalStudent(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md rounded-t-3xl sm:rounded-2xl border p-5 space-y-4 shadow-2xl ${surfaceCls}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-extrabold text-sm sm:text-base flex items-center gap-1.5">
                    <Unlock className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>രക്ഷിതാവിന് റീ-സബ്മിറ്റ് അൺലോക്ക് നൽകുക</span>
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {unlockModalStudent.name} · {normalizeTarbiyahClassName(unlockModalStudent.classLevel)}{" "}
                    {unlockModalStudent.division || "A"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setUnlockModalStudent(null)}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-extrabold block">തുറന്നു നൽകേണ്ട ദിവസം / പിരീഡ്:</span>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  {[
                    { id: "latest" as const, label: "ഇന്ന് / ഇപ്പോൾ" },
                    { id: "yesterday" as const, label: "ഇന്നലെ" },
                    { id: "custom" as const, label: "മറ്റു തീയതി" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setUnlockDayChoice(opt.id)}
                      className={`min-h-[42px] px-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                        unlockDayChoice === opt.id
                          ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs font-extrabold"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {unlockDayChoice === "custom" && (
                  <div className="pt-1 space-y-1">
                    <label className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                      <CalendarDays className="w-3.5 h-3.5" />
                      <span>കഴിഞ്ഞ തീയതി തിരഞ്ഞെടുക്കുക</span>
                    </label>
                    <input
                      type="date"
                      value={unlockCustomDate}
                      min={minDateYmd || undefined}
                      max={todayYmd}
                      onChange={(e) => setUnlockCustomDate(e.target.value)}
                      className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <span className="text-xs font-extrabold block">അൺലോക്ക് കാലാവധി:</span>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  {[
                    { hrs: 24 as const, label: "24 മണിക്കൂർ" },
                    { hrs: 48 as const, label: "48 മണിക്കൂർ" },
                    { hrs: 168 as const, label: "7 ദിവസം" },
                  ].map((opt) => (
                    <button
                      key={opt.hrs}
                      type="button"
                      onClick={() => setUnlockDurationHours(opt.hrs)}
                      className={`min-h-[40px] px-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                        unlockDurationHours === opt.hrs
                          ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs font-extrabold"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {curOv?.unlockedAt ? (
                  <button
                    type="button"
                    onClick={() => {
                      handleToggleStudentUnlock(unlockModalStudent.id, false);
                      setUnlockModalStudent(null);
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-700 text-xs font-extrabold cursor-pointer"
                  >
                    അൺലോക്ക് പിൻവലിക്കുക
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUnlockModalStudent(null)}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    റദ്ദാക്കുക
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleToggleStudentUnlock(
                        unlockModalStudent.id,
                        true,
                        computedTargetPk,
                        unlockDurationHours
                      );
                      setUnlockModalStudent(null);
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    അൺലോക്ക് നൽകുക
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

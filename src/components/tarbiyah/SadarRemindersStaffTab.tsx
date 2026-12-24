import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  MessageCircle,
  Unlock,
  Users,
  X,
} from "lucide-react";
import {
  CentralUsthad,
  Student,
  StudentPinSourceType,
  TarbiyahCycle,
  getEffectiveStudentPinInfo,
  isClassApplicableToTarbiyahCycle,
  normalizeTarbiyahClassName,
} from "../../types";
import {
  ClassDivisionProgressRow,
  StaffEffortRow,
  computeClassProgressMatrix,
  computeStaffEffortLeaderboard,
} from "../../utils/tarbiyahEngine";
import {
  ALL_TARBIYAH_CADENCE_BUCKETS,
  TarbiyahAvailabilityEvalOptions,
  formatYmdWithWeekdayMl,
  getQuestionCadenceBucket,
  hasPendingQuestionsInActivePeriod,
  isCustomIntervalBucket,
  resolveCycleTermDateBounds,
  shiftYmd,
  ymdToMiddayIstMs,
} from "../../utils/tarbiyahCadence";
import {
  buildParentPortalUrl,
  buildUsthadPortalUrl,
  getUsthadAssignedCohorts,
} from "../../utils/centralHubSync";
import {
  buildWhatsAppShareUrl,
  copyTextToClipboard,
  formatCadenceBucketsMl,
} from "../../utils/whatsappReminder";

interface SadarRemindersStaffTabProps {
  cycle: TarbiyahCycle;
  students: Student[];
  usthads: CentralUsthad[];
  madrasaId?: string;
  madrasaName: string;
  madrasaRegNo?: string;
  onUnlockStudent: (studentId: string, targetPeriodKey?: string) => void;
  onJumpToEntry: () => void;
  themeDark?: boolean;
}

export default function SadarRemindersStaffTab({
  cycle,
  students,
  usthads,
  madrasaId,
  madrasaName,
  madrasaRegNo,
  onUnlockStudent,
  onJumpToEntry,
  themeDark = false,
}: SadarRemindersStaffTabProps) {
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
  const [cadenceScope, setCadenceScope] = useState<"all" | "daily_only">("all");
  const [groupListTarget, setGroupListTarget] = useState<"parent" | "usthad">("parent");
  const [includeStudentNames, setIncludeStudentNames] = useState<boolean>(true);
  const [includePinInParentMsg, setIncludePinInParentMsg] = useState<boolean>(true);
  const [modalRowKey, setModalRowKey] = useState<string | null>(null);
  const [modalSide, setModalSide] = useState<"parent" | "usthad">("parent");
  const [roleView, setRoleView] = useState<"all" | "usthad" | "parent">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyErrorId, setCopyErrorId] = useState<string | null>(null);
  const [recentlyUnlockedId, setRecentlyUnlockedId] = useState<string | null>(null);

  const hasDailyQuestions = useMemo(
    () =>
      (cycle.questions || []).some(
        (q) => q && q.enabled !== false && getQuestionCadenceBucket(q) === "daily"
      ),
    [cycle.questions]
  );
  const isSelectedDateHoliday = Boolean(
    cycle.cadenceSchedules?.daily?.skippedDates?.includes(clampedDateYmd)
  );
  const effectiveCadenceScope: "all" | "daily_only" =
    cadenceScope === "daily_only" && hasDailyQuestions ? "daily_only" : "all";

  const evalOptions = useMemo<TarbiyahAvailabilityEvalOptions>(
    () =>
      isBackdatedDate
        ? { backdatedBypassTimeWindow: true, targetPeriodKeyOverride: clampedDateYmd }
        : { targetPeriodKeyOverride: clampedDateYmd },
    [isBackdatedDate, clampedDateYmd]
  );

  const matrix = useMemo(
    () => computeClassProgressMatrix(cycle, students, evalMs, evalOptions, effectiveCadenceScope),
    [cycle, students, evalMs, evalOptions, effectiveCadenceScope]
  );
  const staffRows = useMemo(
    () => computeStaffEffortLeaderboard(cycle, students, usthads, evalMs, evalOptions, effectiveCadenceScope),
    [cycle, students, usthads, evalMs, evalOptions, effectiveCadenceScope]
  );

  // Keep modal data live whenever cycle/date/scope updates.
  const modalRow = useMemo(
    () => (modalRowKey ? matrix.find((r) => r.key === modalRowKey) || null : null),
    [modalRowKey, matrix]
  );

  // Map each class-division key to assigned active Usthad names.
  const usthadsByClassDiv = useMemo(() => {
    const map = new Map<string, CentralUsthad[]>();
    const activeUsthads = (usthads || []).filter((u) => u && u.isActive !== false);
    matrix.forEach((row) => {
      const matched = activeUsthads.filter((u) =>
        getUsthadAssignedCohorts(u).some((c) => {
          const cCls = normalizeTarbiyahClassName(c.classLevel);
          const cDiv = c.division && c.division !== "All" ? c.division.trim().toUpperCase() : "All";
          return cCls === row.classLevel && (cDiv === "All" || cDiv === row.division);
        })
      );
      map.set(row.key, matched);
    });
    return map;
  }, [matrix, usthads]);

  const periodPendingSummary = useMemo(() => {
    const active = students.filter(
      (s) => s && s.isActive !== false && isClassApplicableToTarbiyahCycle(cycle, s.classLevel)
    );
    const parent = { daily: 0, weekly: 0, custom: 0, term: 0 };
    const teacher = { daily: 0, weekly: 0, custom: 0, term: 0 };
    if (effectiveCadenceScope === "daily_only" && isSelectedDateHoliday) {
      return { parent, teacher };
    }
    const qsForSummary =
      effectiveCadenceScope === "daily_only"
        ? (cycle.questions || []).filter(
            (q) => q && q.enabled !== false && getQuestionCadenceBucket(q) === "daily"
          )
        : cycle.questions;
    const customBuckets = ALL_TARBIYAH_CADENCE_BUCKETS.filter((b) => isCustomIntervalBucket(b));
    active.forEach((st) => {
      const cls = normalizeTarbiyahClassName(st.classLevel);
      const rec = cycle.records?.[cls]?.[st.id] || cycle.records?.[st.classLevel]?.[st.id];
      const pInfo = hasPendingQuestionsInActivePeriod(
        qsForSummary,
        rec,
        "parent",
        cycle,
        evalMs,
        evalOptions
      );
      const tInfo = hasPendingQuestionsInActivePeriod(
        qsForSummary,
        rec,
        "teacher",
        cycle,
        evalMs,
        evalOptions
      );
      if ((pInfo.pendingByCadence.daily || 0) > 0) parent.daily++;
      if ((pInfo.pendingByCadence.weekly || 0) > 0) parent.weekly++;
      if (customBuckets.some((b) => (pInfo.pendingByCadence[b] || 0) > 0)) parent.custom++;
      if ((pInfo.pendingByCadence.term || 0) > 0) parent.term++;
      if ((tInfo.pendingByCadence.daily || 0) > 0) teacher.daily++;
      if ((tInfo.pendingByCadence.weekly || 0) > 0) teacher.weekly++;
      if (customBuckets.some((b) => (tInfo.pendingByCadence[b] || 0) > 0)) teacher.custom++;
      if ((tInfo.pendingByCadence.term || 0) > 0) teacher.term++;
    });
    return { parent, teacher };
  }, [cycle, students, evalMs, evalOptions, effectiveCadenceScope, isSelectedDateHoliday]);

  const totals = useMemo(() => {
    return matrix.reduce(
      (acc, r) => {
        acc.students += r.totalStudents;
        acc.parentDone += r.completedParentsCount;
        acc.usthadDone += r.completedUsthadsCount;
        acc.bothDone += r.bothCompletedCount;
        return acc;
      },
      { students: 0, parentDone: 0, usthadDone: 0, bothDone: 0 }
    );
  }, [matrix]);

  const resolvedInst = (madrasaId || cycle?.madrasaId || madrasaRegNo || madrasaName || "default").trim();
  const resolvedMadrasaLabel = (madrasaRegNo || madrasaName || "").trim() || undefined;

  const dateContextLabel =
    effectiveCadenceScope === "daily_only"
      ? `${formatYmdWithWeekdayMl(clampedDateYmd)} (പ്രതിദിനം മാത്രം)`
      : isBackdatedDate
      ? `${formatYmdWithWeekdayMl(clampedDateYmd)} + ആഴ്ച/മാസ/ടേം`
      : `${formatYmdWithWeekdayMl(clampedDateYmd)}`;

  const buildStudentParentMessage = (st: Student, row?: ClassDivisionProgressRow) => {
    const cls = normalizeTarbiyahClassName(st.classLevel);
    const div = String(st.division || "A").trim().toUpperCase() || "A";
    const portalUrl = buildParentPortalUrl(resolvedInst, {
      madrasa: resolvedMadrasaLabel,
      classLevel: cls,
      division: div,
      studentId: st.id,
      cycle: cycle.id,
      tab: "tarbiyah",
    });
    const pinInfo = getEffectiveStudentPinInfo(
      st,
      (cycle.parentPinSource || "dob") as StudentPinSourceType
    );
    const studentBuckets = row?.pendingParentBucketsByStudentId?.[st.id] || [];
    const cadenceLabel = formatCadenceBucketsMl(studentBuckets);
    const cadenceLine = cadenceLabel ? `\nബാക്കി വിഭാഗം: ${cadenceLabel}` : "";
    const pinLine = includePinInParentMsg && pinInfo.pin ? `\nPIN: ${pinInfo.pin}` : "";
    return `*${madrasaName}*\nപ്രിയ രക്ഷിതാവേ,\n*${st.name}* (${cls} · ഡിവിഷൻ ${div}) എന്ന വിദ്യാർത്ഥിയുടെ "${cycle.title}" തർബിയ്യത്ത് വിലയിരുത്തൽ പൂർത്തിയാക്കാനുണ്ട്.\nതീയതി: ${dateContextLabel}${cadenceLine}\nലിങ്ക്: ${portalUrl}${pinLine}`;
  };

  const buildBroadcastMessage = (row: ClassDivisionProgressRow, side: "parent" | "usthad" = "parent") => {
    const pendingList = side === "parent" ? row.pendingParents : row.pendingUsthads;
    const buckets = side === "parent" ? row.pendingParentBuckets : row.pendingTeacherBuckets;
    const cadenceLabel = formatCadenceBucketsMl(buckets);
    const cadenceLine = cadenceLabel ? `\nബാക്കി വിഭാഗം: ${cadenceLabel}` : "";
    const names = pendingList.map((s, idx) => `${idx + 1}. ${s.name}`).join("\n");

    if (side === "usthad") {
      const assigned = usthadsByClassDiv.get(row.key) || [];
      const usthadNames = assigned.map((u) => u.name).join(", ");
      const portalUrl = buildUsthadPortalUrl(resolvedInst, assigned[0]?.id);
      const usthadLine = usthadNames ? `\nഉസ്താദ്: ${usthadNames}` : "";
      return `*${madrasaName}*\n${row.label} — ഉസ്താദ് തർബിയ്യത്ത് ഓർമ്മപ്പെടുത്തൽ (${cycle.title})${usthadLine}\nതീയതി: ${dateContextLabel}${cadenceLine}\nബാക്കിയുള്ള വിദ്യാർത്ഥികൾ (${pendingList.length}):\n${names}\nലിങ്ക്: ${portalUrl}`;
    }

    const portalUrl = buildParentPortalUrl(resolvedInst, {
      madrasa: resolvedMadrasaLabel,
      classLevel: row.classLevel,
      division: row.division,
      cycle: cycle.id,
      tab: "tarbiyah",
    });
    return `*${madrasaName}*\n${row.label} — തർബിയ്യത്ത് ഓർമ്മപ്പെടുത്തൽ (${cycle.title})\nതീയതി: ${dateContextLabel}${cadenceLine}\nതാഴെ പറയുന്ന കുട്ടികളുടെ രക്ഷിതാക്കൾ ദയവായി തർബിയ്യത്ത് എൻട്രി പൂർത്തിയാക്കുക (ബാക്കി: ${pendingList.length}):\n${names}\nലിങ്ക്: ${portalUrl}`;
  };

  const buildStaffMessage = (u: StaffEffortRow) => {
    const pendingCount = u.pendingStudents.length;
    const cadenceLabel = formatCadenceBucketsMl(u.pendingBuckets);
    const cadenceLine = cadenceLabel ? `\nബാക്കി വിഭാഗം: ${cadenceLabel}` : "";
    const portalUrl = buildUsthadPortalUrl(resolvedInst, u.usthadId);

    const maxNamesPerClass = 20;
    const breakdownLines = u.pendingByClass.map((grp) => {
      const shown = grp.studentNames.slice(0, maxNamesPerClass);
      const extra = grp.studentNames.length - shown.length;
      const listStr = shown.map((name, i) => `${i + 1}. ${name}`).join("\n");
      const tail = extra > 0 ? `\n...കൂടാതെ ${extra} കുട്ടികൾ കൂടി` : "";
      return `*${grp.label}* (${grp.studentNames.length}):\n${listStr}${tail}`;
    });
    const detailBlock = breakdownLines.length > 0 ? `\n\n${breakdownLines.join("\n\n")}` : "";

    return `*${madrasaName}*\nപ്രിയ ${u.usthadName},\n"${cycle.title}" തർബിയ്യത്ത് എൻട്രിയിൽ *${pendingCount}* കുട്ടികൾ ബാക്കിയുണ്ട്.\nതീയതി: ${dateContextLabel}${cadenceLine}${detailBlock}\n\nഉസ്താദ് പോർട്ടൽ: ${portalUrl}\nദയവായി ഉടൻ പൂർത്തിയാക്കുക.`;
  };

  const madrasaWideSummary = useMemo(() => {
    const targetSide = groupListTarget;
    const rowsWithPending = matrix.filter((r) =>
      targetSide === "parent" ? r.pendingParents.length > 0 : r.pendingUsthads.length > 0
    );
    const totalPendingCount = rowsWithPending.reduce(
      (sum, r) => sum + (targetSide === "parent" ? r.pendingParents.length : r.pendingUsthads.length),
      0
    );
    const allBuckets = Array.from(
      new Set(
        rowsWithPending.flatMap((r) =>
          targetSide === "parent" ? r.pendingParentBuckets : r.pendingTeacherBuckets
        )
      )
    );
    const cadenceLabel = formatCadenceBucketsMl(allBuckets);
    const cadenceLine = cadenceLabel ? `\nബാക്കി വിഭാഗം: ${cadenceLabel}` : "";

    const portalUrl =
      targetSide === "parent"
        ? buildParentPortalUrl(resolvedInst, {
            madrasa: resolvedMadrasaLabel,
            cycle: cycle.id,
            tab: "tarbiyah",
          })
        : buildUsthadPortalUrl(resolvedInst);

    const headerTitle =
      targetSide === "parent"
        ? "തർബിയ്യത്ത് ഓർമ്മപ്പെടുത്തൽ — രക്ഷിതാക്കൾ"
        : "തർബിയ്യത്ത് ഓർമ്മപ്പെടുത്തൽ — ഉസ്താദുമാർ";
    const subLine =
      targetSide === "parent"
        ? "താഴെ പറയുന്ന കുട്ടികളുടെ രക്ഷിതാക്കൾ ദയവായി തർബിയ്യത്ത് എൻട്രി പൂർത്തിയാക്കുക:"
        : "താഴെ പറയുന്ന ക്ലാസുകളിലെ ഉസ്താദുമാർ ദയവായി ബാക്കിയുള്ള മൂല്യനിർണ്ണയം പൂർത്തിയാക്കുക:";

    const sections = rowsWithPending.map((row) => {
      const list = targetSide === "parent" ? row.pendingParents : row.pendingUsthads;
      const rowBuckets = targetSide === "parent" ? row.pendingParentBuckets : row.pendingTeacherBuckets;
      const rowCadence = formatCadenceBucketsMl(rowBuckets);
      const usthadNames =
        targetSide === "usthad"
          ? (usthadsByClassDiv.get(row.key) || []).map((u) => u.name).join(", ")
          : "";
      const usthadTag = usthadNames ? ` — ഉസ്താദ്: ${usthadNames}` : "";
      const cadenceTag = rowCadence ? ` [${rowCadence}]` : "";
      if (!includeStudentNames) {
        return `▪ *${row.label}*${usthadTag} — ബാക്കി: ${list.length}${cadenceTag}`;
      }
      const lines = list.map((s, idx) => `${idx + 1}. ${s.name}`).join("\n");
      return `*${row.label}*${usthadTag} (ബാക്കി: ${list.length}${cadenceTag})\n${lines}`;
    });

    const body = sections.join("\n\n");
    const linkLabel = targetSide === "parent" ? "ലിങ്ക്" : "ഉസ്താദ് പോർട്ടൽ";
    const message =
      rowsWithPending.length > 0
        ? `*${madrasaName}*\n${headerTitle}\n${cycle.title}\nതീയതി: ${dateContextLabel}${cadenceLine}\nആകെ ബാക്കി: ${totalPendingCount} കുട്ടികൾ (${rowsWithPending.length} ക്ലാസ്/ഡിവിഷൻ)\n\n${subLine}\n\n${body}\n\n${linkLabel}: ${portalUrl}`
        : "";

    const waShare = message ? buildWhatsAppShareUrl(undefined, message) : null;

    return {
      rowsWithPending,
      totalPendingCount,
      message,
      waShare,
    };
  }, [
    matrix,
    usthadsByClassDiv,
    groupListTarget,
    includeStudentNames,
    resolvedInst,
    resolvedMadrasaLabel,
    madrasaName,
    cycle.id,
    cycle.title,
    dateContextLabel,
  ]);

  const copyText = async (key: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopyErrorId(null);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2200);
    } else {
      setCopiedId(null);
      setCopyErrorId(key);
      window.setTimeout(() => setCopyErrorId((prev) => (prev === key ? null : prev)), 3000);
    }
  };

  const handleUnlock = (studentId: string) => {
    onUnlockStudent(studentId, isBackdatedDate ? clampedDateYmd : undefined);
    setRecentlyUnlockedId(studentId);
    window.setTimeout(() => setRecentlyUnlockedId((prev) => (prev === studentId ? null : prev)), 2400);
  };

  const surfaceCls = themeDark
    ? "bg-slate-900 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";

  return (
    <div className="space-y-4">
      {/* Date Switcher Bar */}
      <div className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5 ${surfaceCls}`}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 mr-1">
            <CalendarDays className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>തീയതി:</span>
          </span>
          <button
            type="button"
            disabled={clampedDateYmd <= termBounds.startYmd}
            onClick={() => setSelectedDateYmd(shiftYmd(clampedDateYmd, -1))}
            className={`min-h-[40px] min-w-[40px] px-2 rounded-xl border disabled:opacity-40 flex items-center justify-center cursor-pointer transition ${
              themeDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200 text-slate-800"
            }`}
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
            aria-label="റിമൈൻഡർ തീയതി തിരഞ്ഞെടുക്കുക"
            className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-mono font-extrabold outline-none focus:border-emerald-500 tabular-nums ${
              themeDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200 text-slate-900"
            }`}
          />
          <button
            type="button"
            disabled={clampedDateYmd >= termBounds.maxEditableYmd}
            onClick={() => setSelectedDateYmd(shiftYmd(clampedDateYmd, 1))}
            className={`min-h-[40px] min-w-[40px] px-2 rounded-xl border disabled:opacity-40 flex items-center justify-center cursor-pointer transition ${
              themeDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200 text-slate-800"
            }`}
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
        <div className="flex flex-wrap items-center gap-2">
          {hasDailyQuestions && (
            <div className={`inline-flex p-1 rounded-xl border ${themeDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              {[
                { id: "daily_only", label: "പ്രതിദിനം മാത്രം" },
                { id: "all", label: "എല്ലാ പിരീഡും" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCadenceScope(opt.id as "all" | "daily_only")}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap transition ${
                    cadenceScope === opt.id
                      ? "bg-emerald-600 text-white"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
          <p className="text-xs font-bold tabular-nums text-slate-600 dark:text-slate-300">
            {effectiveCadenceScope === "daily_only"
              ? isSelectedDateHoliday
                ? `${formatYmdWithWeekdayMl(clampedDateYmd)} — അവധി ദിനം (ഓർമ്മപ്പെടുത്തലുകൾ ഇല്ല)`
                : `${formatYmdWithWeekdayMl(clampedDateYmd)} — ഈ ദിവസത്തെ (പ്രതിദിനം) വിവരങ്ങൾ മാത്രം`
              : isBackdatedDate
              ? `${formatYmdWithWeekdayMl(clampedDateYmd)} — പ്രതിദിനം + ആഴ്ച/മാസ/ടേം വിവരങ്ങൾ`
              : `ഇന്ന് (${formatYmdWithWeekdayMl(clampedDateYmd)}) — പ്രതിദിനം + നിലവിലെ ആഴ്ച/മാസ/ടേം`}
          </p>
        </div>
      </div>

      {effectiveCadenceScope === "daily_only" && isSelectedDateHoliday && (
        <div className="p-3.5 rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs font-bold text-amber-800 dark:text-amber-200">
          തിരഞ്ഞെടുത്ത തീയതി ({formatYmdWithWeekdayMl(clampedDateYmd)}) അവധി ദിനമായി സ്കിപ്പ് ചെയ്തിരിക്കുന്നതിനാൽ ഈ ദിവസത്തെ പ്രതിദിന ഓർമ്മപ്പെടുത്തലുകൾ ഇല്ല. ആഴ്ച/മാസ വിവരങ്ങൾ കാണാൻ &ldquo;എല്ലാ പിരീഡും&rdquo; തിരഞ്ഞെടുക്കുക.
        </div>
      )}

      {/* Top Overview Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "ആകെ കുട്ടികൾ", val: totals.students, sub: "സജീവം" },
          { label: "രക്ഷിതാക്കൾ പൂർത്തിയാക്കി", val: totals.parentDone, sub: `${totals.students > 0 ? Math.round((totals.parentDone / totals.students) * 100) : 0}%` },
          { label: "ഉസ്താദുമാർ പൂർത്തിയാക്കി", val: totals.usthadDone, sub: `${totals.students > 0 ? Math.round((totals.usthadDone / totals.students) * 100) : 0}%` },
          { label: "രണ്ടും പൂർത്തിയായത്", val: totals.bothDone, sub: `${totals.students > 0 ? Math.round((totals.bothDone / totals.students) * 100) : 0}%` },
        ].map((m) => (
          <div key={m.label} className={`p-4 rounded-2xl border ${surfaceCls}`}>
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{m.label}</div>
            <div className="mt-1 flex items-baseline justify-between gap-2 tabular-nums">
              <span className="text-2xl font-black font-mono">{m.val}</span>
              <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">{m.sub}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Role Switch & Period Pending Breakdown */}
      <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${surfaceCls}`}>
        <div className={`inline-flex p-1 rounded-xl border ${themeDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
          {[
            { id: "all", label: "എല്ലാവരും" },
            { id: "usthad", label: "ഉസ്താദ് വിഭാഗം" },
            { id: "parent", label: "രക്ഷിതാവ് വിഭാഗം" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleView(tab.id as "all" | "usthad" | "parent")}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                roleView === tab.id ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          {effectiveCadenceScope === "daily_only" ? (
            <>
              {roleView !== "parent" && (
                <span>ഉസ്താദ് ബാക്കി · പ്രതിദിനം {periodPendingSummary.teacher.daily}</span>
              )}
              {roleView === "all" && <span className="mx-2 text-slate-400">|</span>}
              {roleView !== "usthad" && (
                <span>രക്ഷിതാവ് ബാക്കി · പ്രതിദിനം {periodPendingSummary.parent.daily}</span>
              )}
            </>
          ) : (
            <>
              {roleView !== "parent" && (
                <span>
                  ഉസ്താദ് ബാക്കി · പ്രതിദിനം {periodPendingSummary.teacher.daily} · ആഴ്ചതോറും {periodPendingSummary.teacher.weekly}
                  {periodPendingSummary.teacher.custom > 0 ? ` · പ്രത്യേക ഇടവേള ${periodPendingSummary.teacher.custom}` : ""}
                  {` · ടേം ${periodPendingSummary.teacher.term}`}
                </span>
              )}
              {roleView === "all" && <span className="mx-2 text-slate-400">|</span>}
              {roleView !== "usthad" && (
                <span>
                  രക്ഷിതാവ് ബാക്കി · പ്രതിദിനം {periodPendingSummary.parent.daily} · ആഴ്ചതോറും {periodPendingSummary.parent.weekly}
                  {periodPendingSummary.parent.custom > 0 ? ` · പ്രത്യേക ഇടവേള ${periodPendingSummary.parent.custom}` : ""}
                  {` · ടേം ${periodPendingSummary.parent.term}`}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* Madrasa-Wide General WhatsApp Group Reminder Card */}
      <div className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${surfaceCls}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h3 className="text-base font-black">മദ്റസ പൊതു ഗ്രൂപ്പ് റിമൈൻഡർ</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              എല്ലാ ക്ലാസുകളും ഡിവിഷനുകളും തിരിച്ച് ഒരൊറ്റ WhatsApp മെസ്സേജിൽ കോപ്പി ചെയ്യുകയോ ഷെയർ ചെയ്യുകയോ ചെയ്യാം.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className={`inline-flex p-1 rounded-xl border ${themeDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              {[
                { id: "parent", label: "രക്ഷിതാക്കൾ" },
                { id: "usthad", label: "ഉസ്താദുമാർ" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setGroupListTarget(opt.id as "parent" | "usthad")}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                    groupListTarget === opt.id
                      ? "bg-emerald-600 text-white"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none px-2">
              <input
                type="checkbox"
                checked={includeStudentNames}
                onChange={(e) => setIncludeStudentNames(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 cursor-pointer"
              />
              <span>പേരുകൾ ഉൾപ്പെടുത്തുക</span>
            </label>
          </div>
        </div>

        {madrasaWideSummary.totalPendingCount === 0 ? (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {effectiveCadenceScope === "daily_only" && isSelectedDateHoliday
                ? "അവധി ദിനമായതിനാൽ പ്രതിദിന റിമൈൻഡർ ലിസ്റ്റ് ഇല്ല."
                : groupListTarget === "parent"
                ? "എല്ലാ ക്ലാസുകളിലെയും രക്ഷിതാക്കൾ പൂർത്തിയാക്കി!"
                : "എല്ലാ ക്ലാസുകളിലെയും ഉസ്താദുമാർ പൂർത്തിയാക്കി!"}
            </span>
          </div>
        ) : (
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                ആകെ ബാക്കി:{" "}
                <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">
                  {madrasaWideSummary.totalPendingCount}
                </span>{" "}
                കുട്ടികൾ · {madrasaWideSummary.rowsWithPending.length} ക്ലാസ്/ഡിവിഷൻ
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void copyText("madrasa_wide_group", madrasaWideSummary.message)}
                  className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                    copyErrorId === "madrasa_wide_group"
                      ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                      : themeDark
                      ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                      : "border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {copiedId === "madrasa_wide_group" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : copyErrorId === "madrasa_wide_group" ? (
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>
                    {copiedId === "madrasa_wide_group"
                      ? "കോപ്പി ചെയ്തു"
                      : copyErrorId === "madrasa_wide_group"
                      ? "കോപ്പി ആയില്ല — വീണ്ടും ശ്രമിക്കുക"
                      : "ലിസ്റ്റ് കോപ്പി ചെയ്യുക"}
                  </span>
                </button>
                {madrasaWideSummary.waShare && (
                  <a
                    href={madrasaWideSummary.waShare.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`min-h-[42px] px-4 rounded-xl text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition ${
                      madrasaWideSummary.waShare.isTooLong
                        ? "bg-amber-600 hover:bg-amber-700"
                        : "bg-emerald-600 hover:bg-emerald-700"
                    }`}
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp-ൽ ഷെയർ</span>
                  </a>
                )}
              </div>
            </div>

            {madrasaWideSummary.waShare?.isTooLong && (
              <div className="p-2.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-[11px] font-bold text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  ഈ ലിസ്റ്റ് വലുതായതിനാൽ നേരിട്ടുള്ള WhatsApp ലിങ്ക് വഴി സന്ദേശം മുറിഞ്ഞുപോകാൻ സാധ്യതയുണ്ട്. ദയവായി ആദ്യം{" "}
                  <strong>&ldquo;ലിസ്റ്റ് കോപ്പി ചെയ്യുക&rdquo;</strong> അമർത്തി WhatsApp ഗ്രൂപ്പിൽ Paste ചെയ്യുക (അല്ലെങ്കിൽ പേരുകൾ ഒഴിവാക്കി സംഗ്രഹം മാത്രം അയക്കുക).
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Class-Division Matrix */}
      <div className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${surfaceCls}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-black">ക്ലാസ്സ് & ഡിവിഷൻ പുരോഗതി</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {effectiveCadenceScope === "daily_only"
                ? isSelectedDateHoliday
                  ? `${formatYmdWithWeekdayMl(clampedDateYmd)} അവധി ദിനമായി അടയാളപ്പെടുത്തിയിരിക്കുന്നു.`
                  : `${formatYmdWithWeekdayMl(clampedDateYmd)} തീയതിയിലെ പ്രതിദിന ചോദ്യങ്ങളിൽ ബാക്കിയുള്ളവരെ മാത്രം കാണിക്കുന്നു.`
                : isBackdatedDate
                ? `${formatYmdWithWeekdayMl(clampedDateYmd)} തീയതിയിലെ പ്രതിദിനവും ആഴ്ച/മാസ/ടേം വിവരങ്ങളും കാണിക്കുന്നു (അവധി/സ്കിപ്പ് ഒഴികെ).`
                : "നിലവിലെ പിരീഡിൽ ബാക്കിയുള്ള രക്ഷിതാക്കൾക്കും ഉസ്താദുമാർക്കും 1-ടാപ്പിൽ ഓർമ്മപ്പെടുത്തൽ അയയ്ക്കാം (അവധി/സ്കിപ്പ് ഒഴികെ)."}
            </p>
          </div>
        </div>

        {matrix.length === 0 ? (
          <div className="text-xs text-slate-500 py-4 text-center">ക്ലാസ് വിവരങ്ങളൊന്നും ലഭ്യമല്ല.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {matrix.map((row) => {
              const parentMsg = row.pendingParents.length > 0 ? buildBroadcastMessage(row, "parent") : "";
              const parentWa = parentMsg ? buildWhatsAppShareUrl(undefined, parentMsg) : null;
              const usthadMsg = row.pendingUsthads.length > 0 ? buildBroadcastMessage(row, "usthad") : "";
              const assignedUsthad = (usthadsByClassDiv.get(row.key) || [])[0];
              const usthadWa = usthadMsg ? buildWhatsAppShareUrl(assignedUsthad?.phone, usthadMsg) : null;
              return (
                <div key={row.key} className="py-3 flex flex-col gap-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold">{row.label}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        ആകെ {row.totalStudents}
                        {roleView !== "usthad" && ` · രക്ഷിതാവ് ${row.completedParentsCount}/${row.totalStudents} (${row.parentPct}%)`}
                        {roleView !== "parent" && ` · ഉസ്താദ് ${row.completedUsthadsCount}/${row.totalStudents} (${row.usthadPct}%)`}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {roleView !== "usthad" && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalRowKey(row.key);
                            setModalSide("parent");
                          }}
                          className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                            row.pendingParents.length > 0
                              ? "bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300"
                              : "border-emerald-200 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400"
                          }`}
                        >
                          <Users className="w-4 h-4" />
                          <span>രക്ഷിതാവ് ബാക്കി ({row.pendingParents.length})</span>
                        </button>
                      )}
                      {roleView !== "parent" && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalRowKey(row.key);
                            setModalSide("usthad");
                          }}
                          className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                            row.pendingUsthads.length > 0
                              ? "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:border-rose-800 dark:text-rose-300"
                              : "border-emerald-200 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400"
                          }`}
                        >
                          <Users className="w-4 h-4" />
                          <span>ഉസ്താദ് ബാക്കി ({row.pendingUsthads.length})</span>
                        </button>
                      )}
                      {roleView !== "usthad" && row.pendingParents.length > 0 && parentWa && (
                        <>
                          <button
                            type="button"
                            onClick={() => void copyText(row.key, parentMsg)}
                            aria-label={`${row.label} രക്ഷിതാവ് ഗ്രൂപ്പ് മെസ്സേജ് കോപ്പി ചെയ്യുക`}
                            className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                              copyErrorId === row.key
                                ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                                : themeDark
                                ? "border-slate-700 text-slate-200"
                                : "border-slate-200 text-slate-700"
                            }`}
                          >
                            {copiedId === row.key ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : copyErrorId === row.key ? (
                              <AlertTriangle className="w-4 h-4 text-rose-600" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                            <span>
                              {copiedId === row.key
                                ? "കോപ്പി ചെയ്തു"
                                : copyErrorId === row.key
                                ? "കോപ്പി ആയില്ല"
                                : "ഗ്രൂപ്പ് മെസ്സേജ്"}
                            </span>
                          </button>
                          <a
                            href={parentWa.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="WhatsApp ഗ്രൂപ്പിലേക്ക് ഷെയർ ചെയ്യുക"
                            aria-label={`${row.label} WhatsApp ഗ്രൂപ്പിലേക്ക് ഷെയർ ചെയ്യുക`}
                            className={`min-h-[44px] min-w-[44px] rounded-xl text-white flex items-center justify-center cursor-pointer transition ${
                              parentWa.isTooLong ? "bg-amber-600 hover:bg-amber-700" : "bg-emerald-600 hover:bg-emerald-700"
                            }`}
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                        </>
                      )}
                      {roleView !== "parent" && row.pendingUsthads.length > 0 && usthadWa && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void copyText(`cls_ust_${row.key}`, usthadMsg)}
                            title="ഉസ്താദ് മെസ്സേജ് കോപ്പി ചെയ്യുക"
                            aria-label={`${row.label} ഉസ്താദ് മെസ്സേജ് കോപ്പി ചെയ്യുക`}
                            className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                              copyErrorId === `cls_ust_${row.key}`
                                ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                                : themeDark
                                ? "border-slate-700 text-slate-200"
                                : "border-slate-200 text-slate-700"
                            }`}
                          >
                            {copiedId === `cls_ust_${row.key}` ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : copyErrorId === `cls_ust_${row.key}` ? (
                              <AlertTriangle className="w-4 h-4 text-rose-600" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                            <span>
                              {copiedId === `cls_ust_${row.key}`
                                ? "കോപ്പി ചെയ്തു"
                                : copyErrorId === `cls_ust_${row.key}`
                                ? "കോപ്പി ആയില്ല"
                                : "ഉസ്താദ് മെസ്സേജ്"}
                            </span>
                          </button>
                          <a
                            href={usthadWa.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="ഉസ്താദിന് WhatsApp-ൽ ഷെയർ ചെയ്യുക"
                            aria-label={`${row.label} ഉസ്താദിന് WhatsApp-ൽ ഷെയർ ചെയ്യുക`}
                            className={`min-h-[44px] min-w-[44px] rounded-xl text-white flex items-center justify-center cursor-pointer transition ${
                              usthadWa.isTooLong ? "bg-amber-600 hover:bg-amber-700" : "bg-sky-600 hover:bg-sky-700"
                            }`}
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                  {(parentWa?.isTooLong || usthadWa?.isTooLong) && (
                    <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      ലിസ്റ്റ് വലുതായതിനാൽ നേരിട്ടുള്ള WhatsApp ലിങ്ക് മുറിഞ്ഞുപോകാം — ആദ്യം കോപ്പി ബട്ടൺ അമർത്തി Paste ചെയ്യുക.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Staff Effort Leaderboard */}
      {roleView !== "parent" && (
        <div className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${surfaceCls}`}>
          <div>
            <h3 className="text-base font-black">ഉസ്താദുമാരുടെ പുരോഗതി</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ഓരോ ക്ലാസ് ഉസ്താദും പൂർത്തിയാക്കിയ മൂല്യനിർണ്ണയങ്ങളുടെ ശതമാനം.
            </p>
          </div>
          {staffRows.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">ഉസ്താദുമാരുടെ ലിസ്റ്റ് ലഭ്യമല്ല.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {staffRows.map((u, idx) => {
                const msg = u.pendingStudents.length > 0 ? buildStaffMessage(u) : "";
                const waShare = msg ? buildWhatsAppShareUrl(u.phone, msg) : null;
                return (
                  <div key={u.usthadId} className="py-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                            #{idx + 1}
                          </span>
                          <span className="text-sm font-bold truncate">{u.usthadName}</span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {u.classLabel} · ഉസ്താദ് {u.evaluatedCount}/{u.totalAssigned} ({u.completionPct}%) · രക്ഷിതാവ് {u.parentVerifiedCount}/{u.totalAssigned}
                        </div>
                      </div>
                      {!(effectiveCadenceScope === "daily_only" && isSelectedDateHoliday) &&
                        u.pendingStudents.length > 0 &&
                        waShare && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <a
                              href={waShare.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`min-h-[44px] px-3 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                                waShare.isTooLong ? "bg-amber-600 hover:bg-amber-700" : "bg-emerald-600 hover:bg-emerald-700"
                              }`}
                            >
                              <MessageCircle className="w-4 h-4" />
                              <span>ഓർമ്മിപ്പിക്കുക</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => void copyText(`staff_${u.usthadId}`, msg)}
                              title="മെസ്സേജ് കോപ്പി ചെയ്യുക"
                              aria-label={`${u.usthadName} മെസ്സേജ് കോപ്പി ചെയ്യുക`}
                              className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer ${
                                copyErrorId === `staff_${u.usthadId}`
                                  ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                                  : themeDark
                                  ? "border-slate-700 text-slate-300"
                                  : "border-slate-200 text-slate-600"
                              }`}
                            >
                              {copiedId === `staff_${u.usthadId}` ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              ) : copyErrorId === `staff_${u.usthadId}` ? (
                                <AlertTriangle className="w-4 h-4 text-rose-600" />
                              ) : (
                                <Copy className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        )}
                    </div>
                    {waShare?.isTooLong && (
                      <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                        പേരുകൾ കൂടുതലായതിനാൽ ആദ്യം കോപ്പി ബട്ടൺ അമർത്തി WhatsApp-ൽ Paste ചെയ്യുക.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Remaining Students Modal */}
      {modalRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className={`w-full sm:max-w-xl max-h-[88vh] rounded-t-2xl sm:rounded-2xl border flex flex-col overflow-hidden ${surfaceCls}`}>
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h4 className="text-base font-black">{modalRow.label} · ബാക്കിയുള്ളവർ</h4>
                <p className="text-xs text-slate-500 tabular-nums">
                  രക്ഷിതാവ് ബാക്കി: {modalRow.pendingParents.length} · ഉസ്താദ് ബാക്കി: {modalRow.pendingUsthads.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalRowKey(null)}
                aria-label="മോഡൽ അടയ്ക്കുക"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 pt-3 flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalSide("parent")}
                  className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold cursor-pointer ${
                    modalSide === "parent" ? "bg-emerald-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  രക്ഷിതാവ് ബാക്കി ({modalRow.pendingParents.length})
                </button>
                <button
                  type="button"
                  onClick={() => setModalSide("usthad")}
                  className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold cursor-pointer ${
                    modalSide === "usthad" ? "bg-emerald-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  ഉസ്താദ് ബാക്കി ({modalRow.pendingUsthads.length})
                </button>
              </div>
              {modalSide === "parent" && (
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includePinInParentMsg}
                    onChange={(e) => setIncludePinInParentMsg(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                  <span>വ്യക്തിഗത WhatsApp മെസ്സേജിൽ PIN ഉൾപ്പെടുത്തുക</span>
                </label>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
              {(modalSide === "parent" ? modalRow.pendingParents : modalRow.pendingUsthads).length === 0 ? (
                <p className="text-center text-sm text-emerald-600 font-bold py-6">
                  എല്ലാവരും പൂർത്തിയാക്കി!
                </p>
              ) : (
                (modalSide === "parent" ? modalRow.pendingParents : modalRow.pendingUsthads).map((st) => {
                  const pMsg = buildStudentParentMessage(st, modalRow);
                  const pWa = buildWhatsAppShareUrl(st.phone, pMsg);
                  const isUnlockedNow =
                    recentlyUnlockedId === st.id ||
                    Boolean(cycle.unlockedParentStudentIds?.[st.id]);
                  const studentBuckets =
                    modalSide === "parent"
                      ? modalRow.pendingParentBucketsByStudentId?.[st.id] || []
                      : modalRow.pendingTeacherBucketsByStudentId?.[st.id] || [];
                  const studentCadenceLabel = formatCadenceBucketsMl(studentBuckets);
                  return (
                    <div
                      key={st.id}
                      className={`p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        themeDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">
                          #{st.rollNo ?? st.rollNumber ?? "-"} {st.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {st.fatherName || "—"}
                          {studentCadenceLabel ? ` · ബാക്കി: ${studentCadenceLabel}` : ""}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {modalSide === "parent" ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleUnlock(st.id)}
                              className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer transition ${
                                isUnlockedNow
                                  ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                                  : "border-slate-300 dark:border-slate-700"
                              }`}
                            >
                              {isUnlockedNow ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                              )}
                              <span>
                                {recentlyUnlockedId === st.id
                                  ? "അൺലോക്ക് ചെയ്തു"
                                  : isUnlockedNow
                                  ? "അൺലോക്കാണ്"
                                  : "അൺലോക്ക്"}
                              </span>
                            </button>
                            <a
                              href={pWa.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => void copyText(`st_${st.id}`, pMsg)}
                              title="മെസ്സേജ് കോപ്പി ചെയ്യുക"
                              aria-label={`${st.name} മെസ്സേജ് കോപ്പി ചെയ്യുക`}
                              className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center cursor-pointer ${
                                copyErrorId === `st_${st.id}`
                                  ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                                  : "border-slate-300 dark:border-slate-700"
                              }`}
                            >
                              {copiedId === `st_${st.id}` ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              ) : copyErrorId === `st_${st.id}` ? (
                                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setModalRowKey(null);
                              onJumpToEntry();
                            }}
                            className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                          >
                            എൻട്രിയിലേക്ക് പോകുക
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

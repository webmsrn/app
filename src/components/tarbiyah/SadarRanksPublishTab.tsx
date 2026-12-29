import React, { useMemo, useState } from "react";
import {
  Award,
  Calendar,
  Calculator,
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  Layers,
  Lock,
  Plus,
  Printer,
  Sparkles,
  Table2,
  Trash2,
  Trophy,
  Unlock,
} from "lucide-react";
import {
  Student,
  TarbiyahCycle,
  TarbiyahPublishCheckpoint,
  evaluateTarbiyahResultPublished,
  normalizeTarbiyahClassName,
} from "../../types";
import {
  computeBestStudentStandings,
  computeMasterTermSummary,
  computeQuestionChampions,
  stampTarbiyahClassRanksInCycle,
} from "../../utils/tarbiyahEngine";
import {
  computeStudentPeriodMarksBetweenDates,
  computeStudentPublishBreakdown,
  applyDateLockCutoffToCycle,
  formatYmdShortMl,
} from "../../utils/tarbiyahCadence";
import {
  computeTarbiyahTeamStandings,
  getStoredMadrasaTeams,
  getStoredTeamSpiritConfig,
} from "../../utils/meeladTeamEngine";
import TeamSpiritScoreboard from "../TeamSpiritScoreboard";
import TarbiyahPrintSheetModal from "./TarbiyahPrintSheetModal";
import TarbiyahDailyLedgerModal from "./TarbiyahDailyLedgerModal";
import {
  PublishConfirmModal,
  CheckpointCreateModal,
  CheckpointDetailModal,
  CalculationAuditModal,
} from "./TarbiyahPublishModals";

interface SadarRanksPublishTabProps {
  cycle: TarbiyahCycle;
  allCycles: TarbiyahCycle[];
  students: Student[];
  madrasaKey: string;
  madrasaName: string;
  madrasaRegNo?: string;
  madrasaPlace?: string;
  initialViewMode?: "cycle_ranks" | "master_summary";
  onUpdateCycle: (updater: (prev: TarbiyahCycle) => TarbiyahCycle) => void;
  themeDark?: boolean;
}

export default function SadarRanksPublishTab({
  cycle,
  allCycles,
  students,
  madrasaKey,
  madrasaName,
  madrasaRegNo,
  madrasaPlace,
  initialViewMode = "cycle_ranks",
  onUpdateCycle,
  themeDark = false,
}: SadarRanksPublishTabProps) {
  const [viewMode, setViewMode] = useState<"cycle_ranks" | "master_summary">(initialViewMode);
  const [classFilter, setClassFilter] = useState<string>("ALL");
  const [checkpointSavedMsg, setCheckpointSavedMsg] = useState(false);
  const [printSheetOpen, setPrintSheetOpen] = useState(false);
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);

  // Modals state
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [checkpointModalOpen, setCheckpointModalOpen] = useState(false);
  const [selectedCheckpointForDetail, setSelectedCheckpointForDetail] =
    useState<TarbiyahPublishCheckpoint | null>(null);
  const [calcAuditOpen, setCalcAuditOpen] = useState(false);

  const classesList = useMemo(() => {
    const set = new Set<string>();
    students
      .filter((s) => s.isActive !== false)
      .forEach((s) => set.add(normalizeTarbiyahClassName(s.classLevel)));
    return Array.from(set).sort(
      (a, b) => (parseInt(a.replace(/\D/g, ""), 10) || 999) - (parseInt(b.replace(/\D/g, ""), 10) || 999)
    );
  }, [students]);

  const pubEval = evaluateTarbiyahResultPublished(cycle);
  const standings = useMemo(
    () =>
      computeBestStudentStandings({
        cycle,
        students,
        madrasaKey,
        classFilter,
      }),
    [cycle, students, madrasaKey, classFilter]
  );

  const champions = useMemo(
    () => computeQuestionChampions(cycle, students, classFilter),
    [cycle, students, classFilter]
  );

  const masterRows = useMemo(
    () => computeMasterTermSummary(allCycles, students),
    [allCycles, students]
  );

  const teamConfig = getStoredTeamSpiritConfig();
  const teamStandings = useMemo(() => {
    if (!cycle.teamSpiritEnabled && !teamConfig.enableInTarbiyah) return [];
    const teams = getStoredMadrasaTeams();
    return computeTarbiyahTeamStandings(
      students.filter((s) => s.isActive !== false),
      cycle.records || {},
      teams,
      teamConfig.separateGenderTeams,
      cycle.questions || [],
      cycle
    );
  }, [cycle, students, teamConfig.enableInTarbiyah, teamConfig.separateGenderTeams]);

  // Date Lock Info in cycle
  const dailySched = cycle.cadenceSchedules?.daily;
  const lockedDatesMap = dailySched?.lockedDates || {};
  const lockedCount = Object.keys(lockedDatesMap).length;
  const cutoffInfo = dailySched?.dateLockCutoff;

  const handleConfirmPublish = (options: {
    lockDates: boolean;
    cutoffYmd: string;
    role: "parent" | "both";
  }) => {
    onUpdateCycle((prev) => {
      let next: TarbiyahCycle = {
        ...prev,
        isPublishedBySadar: true,
        updatedAt: new Date().toISOString(),
      };
      if (options.lockDates && options.cutoffYmd) {
        next = applyDateLockCutoffToCycle(next, options.cutoffYmd, options.role);
      }
      return stampTarbiyahClassRanksInCycle(next, { students, madrasaKey });
    });
  };

  const handleConfirmUnpublish = (options: { clearLocks: boolean }) => {
    onUpdateCycle((prev) => {
      let next: TarbiyahCycle = {
        ...prev,
        isPublishedBySadar: false,
        updatedAt: new Date().toISOString(),
      };
      if (options.clearLocks) {
        const prevDaily = { ...(prev.cadenceSchedules?.daily || {}) };
        delete prevDaily.dateLockCutoff;
        prevDaily.lockedDates = {};
        next.cadenceSchedules = {
          ...(next.cadenceSchedules || {}),
          daily: prevDaily,
        };
      }
      return next;
    });
  };

  const handleCreateCheckpoint = (options: {
    label: string;
    classLevel: string;
    fromDate: string;
    toDate: string;
    lockDates: boolean;
    lockRole: "parent" | "both";
  }) => {
    const existingHistory = (cycle.publishHistory || [])
      .filter((cp) => cp && (cp.classLevel === "ALL" || cp.classLevel === options.classLevel))
      .slice()
      .sort((a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime());
    const prevCp = existingHistory.length > 0 ? existingHistory[existingHistory.length - 1] : null;

    const studentTotals: TarbiyahPublishCheckpoint["studentTotals"] = {};
    const periodTotals: NonNullable<TarbiyahPublishCheckpoint["periodTotals"]> = {};

    const checkpointStandings = computeBestStudentStandings({
      cycle,
      students,
      madrasaKey,
      classFilter: options.classLevel,
    });

    checkpointStandings.forEach((row) => {
      const cumBonus = row.record?.bonusPointsTotal || 0;
      studentTotals[row.studentId] = {
        parentPoints: row.parentPoints,
        teacherPoints: row.teacherPoints,
        bonusPoints: cumBonus,
        totalScore: row.tarbiyahScore,
        maxTotalScore: row.tarbiyahMaxScore,
      };

      const periodCalc = computeStudentPeriodMarksBetweenDates(
        row.record,
        cycle.questions || [],
        cycle,
        options.fromDate,
        options.toDate,
        prevCp?.studentTotals?.[row.studentId]
      );

      periodTotals[row.studentId] = {
        parentPoints: periodCalc.parentPoints,
        teacherPoints: periodCalc.teacherPoints,
        bonusPoints: periodCalc.bonusPoints,
        totalScore: periodCalc.totalScore,
        maxTotalScore: periodCalc.maxTotalScore,
      };
    });

    const nowIso = new Date().toISOString();
    const cp: TarbiyahPublishCheckpoint = {
      id: `cp_${Date.now().toString(36)}`,
      classLevel: options.classLevel === "ALL" ? "ALL" : options.classLevel,
      label: options.label,
      publishedAt: nowIso,
      fromDate: options.fromDate,
      toDate: options.toDate,
      isDateLocked: options.lockDates,
      dateLockRole: options.lockDates ? options.lockRole : undefined,
      studentTotals,
      periodTotals,
    };

    onUpdateCycle((prev) => {
      let next: TarbiyahCycle = {
        ...prev,
        isPublishedBySadar: true,
        publishHistory: [...(prev.publishHistory || []), cp].slice(-30),
        updatedAt: nowIso,
      };
      if (options.lockDates && options.toDate) {
        next = applyDateLockCutoffToCycle(next, options.toDate, options.lockRole);
      }
      return stampTarbiyahClassRanksInCycle(next, { students, madrasaKey });
    });

    setCheckpointSavedMsg(true);
    setTimeout(() => setCheckpointSavedMsg(false), 3000);
  };

  const handleDeleteCheckpoint = (cpId: string) => {
    onUpdateCycle((prev) => ({
      ...prev,
      publishHistory: (prev.publishHistory || []).filter((cp) => cp.id !== cpId),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleApplyDateLockRetroactive = (cp: TarbiyahPublishCheckpoint) => {
    if (!cp.toDate) return;
    onUpdateCycle((prev) => {
      const next = applyDateLockCutoffToCycle(prev, cp.toDate!, cp.dateLockRole || "parent");
      const updatedHistory = (next.publishHistory || []).map((item) =>
        item.id === cp.id ? { ...item, isDateLocked: true, dateLockRole: cp.dateLockRole || "parent" } : item
      );
      return {
        ...next,
        publishHistory: updatedHistory,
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
      {/* Publish Controls & Print Bar */}
      <div className={`p-4 sm:p-5 rounded-2xl border space-y-4 print:hidden ${surfaceCls}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base sm:text-lg font-black">
                {pubEval.isPublished ? "ഫലം രക്ഷിതാക്കൾക്കായി പ്രസിദ്ധീകരിച്ചു" : "ഫലം ഇതുവരെ പ്രസിദ്ധീകരിച്ചിട്ടില്ല"}
              </h3>
              {pubEval.isPublished && (
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Published
                </span>
              )}
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {pubEval.reason === "manual"
                ? "സദർ നേരിട്ട് പബ്ലിഷ് ചെയ്തു"
                : pubEval.reason === "scheduled"
                  ? "ഷെഡ്യൂൾ ചെയ്ത സമയത്ത് പബ്ലിഷ് ആയി"
                  : pubEval.reason === "auto_after_deadline"
                    ? "സമയപരിധിക്ക് ശേഷം സ്വയം പബ്ലിഷ് ആയി"
                    : "പ്രസിദ്ധീകരിക്കുന്നതുവരെ രക്ഷിതാക്കൾക്ക് കുട്ടികളുടെ മാർക്കുകളും റാങ്കും കാണില്ല."}
            </p>

            {/* Date Lock Status Banner */}
            <div className="flex flex-wrap items-center gap-2 mt-2">
              {cutoffInfo?.untilYmd && lockedCount > 0 ? (
                <div className="text-xs text-rose-700 dark:text-rose-400 font-bold flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900/40">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Date Lock സജീവം: {formatYmdShortMl(cutoffInfo.untilYmd)} വരെയുള്ള {lockedCount} ദിവസങ്ങൾ ലോക്ക് ചെയ്തു
                    ({cutoffInfo.role === "both" ? "രക്ഷിതാക്കൾ + അധ്യാപകർ" : "രക്ഷിതാക്കൾ"})
                  </span>
                </div>
              ) : (
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Unlock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Date Lock ബാധകമാക്കിയിട്ടില്ല (മുൻ തീയതികളിൽ മാറ്റം വരുത്താം)</span>
                </div>
              )}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCalcAuditOpen(true)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                themeDark ? "border-slate-700 text-slate-300 hover:bg-slate-800" : "border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
              title="മാർക്ക് കണക്കുകൂട്ടൽ രീതിയും ഓഡിറ്റ് സമവാക്യങ്ങളും പരിശോധിക്കുക"
            >
              <Calculator className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>കണക്കുകൂട്ടൽ ഓഡിറ്റ്</span>
            </button>

            <button
              type="button"
              onClick={() => setPublishConfirmOpen(true)}
              className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition shadow-xs ${
                cycle.isPublishedBySadar
                  ? "bg-amber-600 hover:bg-amber-700 text-white"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
              }`}
            >
              {cycle.isPublishedBySadar ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span>{cycle.isPublishedBySadar ? "ഫലം പിൻവലിക്കുക" : "ഫലം ഇപ്പോൾ പബ്ലിഷ് ചെയ്യുക"}</span>
            </button>

            <button
              type="button"
              onClick={() => setLedgerModalOpen(true)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                themeDark ? "border-emerald-700/60 text-emerald-300 hover:bg-emerald-950/40" : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              }`}
              title="ക്ലാസ്/ഡിവിഷൻ തിരിച്ച് ദൈനംദിന പോയിന്റ് നില (A4 Landscape PDF)"
            >
              <Table2 className="w-4 h-4" />
              <span>പോയിന്റ് നില (A4 PDF)</span>
            </button>

            <button
              type="button"
              onClick={() => setPrintSheetOpen(true)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                themeDark ? "border-slate-700 text-slate-200 hover:bg-slate-800" : "border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Printer className="w-4 h-4" />
              <span>പ്രിന്റ് / PDF</span>
            </button>
          </div>
        </div>

        {/* Checkpoints & Period Results Section */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-xs sm:text-sm font-black flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>ഇടക്കാല ചെക്ക്പോയിന്റുകൾ & തീയതി പരിധി (Date Between)</span>
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                ആഴ്ചവട്ടങ്ങളിലോ നിശ്ചിത തീയതികൾക്കിടയിലോ ഉള്ള പുരോഗതി രക്ഷിതാക്കൾക്കായി രേഖപ്പെടുത്താം.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCheckpointModalOpen(true)}
              className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-xs self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>പുതിയ ചെക്ക്പോയിന്റ് പ്രസിദ്ധീകരിക്കുക</span>
            </button>
          </div>

          {checkpointSavedMsg && (
            <p className="text-xs font-bold text-amber-700 dark:text-amber-400">
              ⏳ ചെക്ക്പോയിന്റ് തയ്യാറായി — മാറ്റങ്ങൾ ക്ലൗഡിലേക്ക് ഉറപ്പിക്കാൻ താഴെയുള്ള &ldquo;ക്ലൗഡിലേക്ക് സേവ് ചെയ്യുക&rdquo; അമർത്തുക.
            </p>
          )}

          {/* Checkpoint Cards List */}
          {(cycle.publishHistory || []).length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
              {cycle.publishHistory!.map((cp) => (
                <div
                  key={cp.id}
                  className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 ${
                    themeDark ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-extrabold text-xs text-slate-900 dark:text-white">{cp.label}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {cp.classLevel}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5 tabular-nums">
                        {cp.fromDate ? formatYmdShortMl(cp.fromDate) : "—"} മുതൽ {cp.toDate ? formatYmdShortMl(cp.toDate) : "—"} വരെ
                      </div>
                    </div>
                    {cp.isDateLocked ? (
                      <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-0.5 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded border border-rose-200 dark:border-rose-900/40">
                        <Lock className="w-3 h-3" />
                        <span>Locked</span>
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-slate-500 flex items-center gap-0.5">
                        <Unlock className="w-3 h-3 text-slate-400" />
                        <span>No Lock</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-slate-800/60 text-xs">
                    <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                      {new Date(cp.publishedAt).toLocaleDateString("ml-IN")}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedCheckpointForDetail(cp)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold cursor-pointer"
                      >
                        വിശദാംശങ്ങൾ
                      </button>
                      {!cp.isDateLocked && cp.toDate && (
                        <button
                          type="button"
                          onClick={() => handleApplyDateLockRetroactive(cp)}
                          title="ഈ ചെക്ക്പോയിന്റിലെ തീയതികൾ Date Lock ചെയ്യുക"
                          className="p-1 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteCheckpoint(cp.id)}
                        title="ചെക്ക്പോയിന്റ് ഒഴിവാക്കുക"
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-1">
              ഇടക്കാല ചെക്ക്പോയിന്റുകൾ ഇതുവരെ പ്രസിദ്ധീകരിച്ചിട്ടില്ല. പ്രത്യേക തീയതികൾ നിശ്ചയിച്ച് ഫലം പ്രസിദ്ധീകരിക്കാൻ മുകളിലെ ബട്ടൺ ഉപയോഗിക്കുക.
            </p>
          )}
        </div>
      </div>

      {/* Mode Switch & Filters */}
      <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden ${surfaceCls}`}>
        <div className={`inline-flex p-1 rounded-xl border ${inputCls}`}>
          <button
            type="button"
            onClick={() => setViewMode("cycle_ranks")}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
              viewMode === "cycle_ranks" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
            }`}
          >
            ഈ ടേമിലെ റാങ്കുകൾ
          </button>
          <button
            type="button"
            onClick={() => setViewMode("master_summary")}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
              viewMode === "master_summary" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
            }`}
          >
            മാസ്റ്റർ സമ്മറി ({allCycles.filter((c) => !c.isArchived).length} ടേമുകൾ)
          </button>
        </div>

        {viewMode === "cycle_ranks" && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold ${inputCls}`}
            >
              <option value="ALL">എല്ലാ ക്ലാസുകളും</option>
              {classesList.map((cls) => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                onUpdateCycle((prev) => ({
                  ...prev,
                  includeExamMarksInBestStudent: !prev.includeExamMarksInBestStudent,
                  updatedAt: new Date().toISOString(),
                }))
              }
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold cursor-pointer transition ${
                cycle.includeExamMarksInBestStudent
                  ? "bg-emerald-600 text-white border-emerald-500"
                  : themeDark
                    ? "border-slate-700 text-slate-300"
                    : "border-slate-200 text-slate-700"
              }`}
            >
              {cycle.includeExamMarksInBestStudent ? "✓ പരീക്ഷാ മാർക്ക് + തർബിയ്യത്ത്" : "പരീക്ഷാ മാർക്ക് കൂടി ചേർക്കുക"}
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateCycle((prev) => ({
                  ...prev,
                  teamSpiritEnabled: !prev.teamSpiritEnabled,
                  updatedAt: new Date().toISOString(),
                }))
              }
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                cycle.teamSpiritEnabled
                  ? "bg-amber-600 text-white border-amber-500"
                  : themeDark
                    ? "border-slate-700 text-slate-300"
                    : "border-slate-200 text-slate-700"
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>ടീം സ്പിരിറ്റ്</span>
            </button>
          </div>
        )}
      </div>

      {/* Team Spirit Standings (Opt-in) */}
      {viewMode === "cycle_ranks" && teamStandings.length > 0 && (
        <div className={printSheetOpen ? "print:hidden" : ""}>
          <TeamSpiritScoreboard mode="tarbiyah" standings={teamStandings} isDark={themeDark} />
        </div>
      )}

      {/* Cycle Ranks OR Master Cross-Term Summary */}
      {viewMode === "cycle_ranks" ? (
        <div className={`space-y-4 ${printSheetOpen ? "print:hidden" : ""}`}>
          <div className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${surfaceCls}`}>
            <div className="flex items-center justify-between">
              <h4 className="text-base font-black flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>മികച്ച വിദ്യാർത്ഥികളുടെ പട്ടിക</span>
              </h4>
              <span className="text-xs font-mono text-slate-500 tabular-nums">{standings.length} കുട്ടികൾ</span>
            </div>

            {standings.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">ഈ ഫിൽറ്ററിൽ കുട്ടികളില്ല.</p>
            ) : (
              <div className="overflow-x-auto -mx-2 px-2 sm:mx-0 sm:px-0">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-xs whitespace-nowrap">
                      <th className="py-2.5 pr-3">റാങ്ക്</th>
                      <th
                        className={`py-2.5 pr-3 sticky left-0 z-10 ${
                          themeDark ? "bg-slate-900" : "bg-white"
                        }`}
                      >
                        വിദ്യാർത്ഥി
                      </th>
                      <th className="py-2.5 pr-3 text-right">രക്ഷിതാവ്</th>
                      <th className="py-2.5 pr-3 text-right">ഉസ്താദ്</th>
                      {(cycle.publishHistory?.length || 0) > 0 && (
                        <th className="py-2.5 pr-3 text-right">ഈ പിരീഡ്</th>
                      )}
                      <th className="py-2.5 pr-3 text-right">ഇതുവരെ ആകെ</th>
                      {cycle.includeExamMarksInBestStudent && <th className="py-2.5 pr-3 text-right">പരീക്ഷ %</th>}
                      <th className="py-2.5 text-right">സ്കോർ %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    {standings.map((row) => {
                      const pubBk = (cycle.publishHistory?.length || 0) > 0
                        ? computeStudentPublishBreakdown(
                            cycle.publishHistory,
                            row.classLevel,
                            row.studentId,
                            row.tarbiyahScore,
                            row.tarbiyahMaxScore
                          )
                        : null;
                      return (
                        <tr key={row.studentId}>
                          <td className="py-2.5 pr-3 font-mono font-black text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            #{row.rank}
                          </td>
                          <td
                            className={`py-2.5 pr-3 sticky left-0 z-10 min-w-[130px] max-w-[180px] ${
                              themeDark ? "bg-slate-900" : "bg-white"
                            }`}
                          >
                            <div className="font-bold truncate">{row.studentName}</div>
                            <div className="text-[11px] text-slate-500 truncate">{row.classLevel} {row.division}</div>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono whitespace-nowrap">
                            {row.parentPoints}/{row.maxParentPoints}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono whitespace-nowrap">
                            {row.teacherPoints}/{row.maxTeacherPoints}
                          </td>
                          {(cycle.publishHistory?.length || 0) > 0 && (
                            <td className="py-2.5 pr-3 text-right font-mono text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {pubBk
                                ? pubBk.unPublishedDeltaScore !== 0 || pubBk.unPublishedDeltaMaxScore !== 0
                                  ? `${pubBk.unPublishedDeltaScore > 0 ? "+" : ""}${pubBk.unPublishedDeltaScore}/${pubBk.unPublishedDeltaMaxScore}`
                                  : `${pubBk.latestDeltaScore}/${pubBk.latestDeltaMaxScore}`
                                : "—"}
                            </td>
                          )}
                          <td className="py-2.5 pr-3 text-right font-mono font-bold whitespace-nowrap">
                            {row.tarbiyahScore}/{row.tarbiyahMaxScore}
                          </td>
                          {cycle.includeExamMarksInBestStudent && (
                            <td className="py-2.5 pr-3 text-right font-mono whitespace-nowrap">
                              {row.examPct !== null ? `${row.examPct}%` : "—"}
                            </td>
                          )}
                          <td className="py-2.5 text-right font-mono font-black whitespace-nowrap">
                            {row.compositeScore}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {champions.length > 0 && (
            <div className={`p-4 sm:p-5 rounded-2xl border space-y-3 print:hidden ${surfaceCls}`}>
              <h4 className="text-base font-black flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span>ചോദ്യവിഭാഗം ചാമ്പ്യൻമാർ</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {champions.map((ch) => (
                  <div
                    key={ch.questionId}
                    className={`p-3 rounded-2xl border ${
                      themeDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div className="text-xs font-extrabold">{ch.questionTitleMl}</div>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-mono font-bold mt-0.5 tabular-nums">
                      ഉയർന്ന പോയിന്റ്: {ch.highestScore} pt
                    </div>
                    <div className="mt-2 space-y-1 text-xs">
                      {ch.topStudents.map((ts) => (
                        <div key={ts.studentId} className="truncate font-medium">
                          ★ {ts.studentName} ({ts.classLevel})
                          {typeof ts.daysLogged === "number" && ts.daysLogged > 1 ? (
                            <span className="text-[11px] font-mono text-slate-500 ml-1 tabular-nums">
                              · {ts.daysLogged} ദി.
                            </span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${surfaceCls} ${printSheetOpen ? "print:hidden" : ""}`}>
          <div className="flex items-center justify-between">
            <h4 className="text-base font-black flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              <span>എല്ലാ ടേമുകളിലെയും ആകെ പ്രകടനം</span>
            </h4>
            <span className="text-xs font-mono text-slate-500 tabular-nums">{masterRows.length} കുട്ടികൾ</span>
          </div>
          <div className="overflow-x-auto -mx-2 px-2 sm:mx-0 sm:px-0">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-xs whitespace-nowrap">
                  <th className="py-2.5 pr-3">റാങ്ക്</th>
                  <th
                    className={`py-2.5 pr-3 sticky left-0 z-10 ${
                      themeDark ? "bg-slate-900" : "bg-white"
                    }`}
                  >
                    വിദ്യാർത്ഥി
                  </th>
                  <th className="py-2.5 pr-3 text-right">ടേമുകൾ</th>
                  <th className="py-2.5 pr-3 text-right">ആകെ പോയിന്റ്</th>
                  <th className="py-2.5 text-right">ശതമാനം</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {masterRows.map((row) => (
                  <tr key={row.studentId}>
                    <td className="py-2.5 pr-3 font-mono font-black text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                      #{row.rank}
                    </td>
                    <td
                      className={`py-2.5 pr-3 sticky left-0 z-10 min-w-[130px] max-w-[180px] ${
                        themeDark ? "bg-slate-900" : "bg-white"
                      }`}
                    >
                      <div className="font-bold truncate">{row.studentName}</div>
                      <div className="text-[11px] text-slate-500 truncate">{row.classLevel} {row.division}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono whitespace-nowrap">{row.termsParticipated}</td>
                    <td className="py-2.5 pr-3 text-right font-mono font-bold whitespace-nowrap">
                      {row.totalScore}/{row.maxScore}
                    </td>
                    <td className="py-2.5 text-right font-mono font-black whitespace-nowrap">{row.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <TarbiyahPrintSheetModal
        isOpen={printSheetOpen}
        onClose={() => setPrintSheetOpen(false)}
        mode={viewMode}
        madrasaName={madrasaName}
        madrasaPlace={madrasaPlace}
        madrasaRegNo={madrasaRegNo}
        cycle={cycle}
        classFilter={classFilter}
        standings={standings}
        masterRows={masterRows}
        allCyclesCount={allCycles.filter((c) => !c.isArchived).length}
      />

      <TarbiyahDailyLedgerModal
        isOpen={ledgerModalOpen}
        onClose={() => setLedgerModalOpen(false)}
        cycle={cycle}
        students={students}
        madrasaName={madrasaName}
        madrasaPlace={madrasaPlace}
        madrasaRegNo={madrasaRegNo}
        defaultClass={classFilter !== "ALL" ? classFilter : undefined}
      />

      <PublishConfirmModal
        isOpen={publishConfirmOpen}
        onClose={() => setPublishConfirmOpen(false)}
        onConfirmPublish={handleConfirmPublish}
        onConfirmUnpublish={handleConfirmUnpublish}
        isCurrentlyPublished={Boolean(cycle.isPublishedBySadar)}
        cycle={cycle}
        standingsCount={standings.length}
        themeDark={themeDark}
      />

      <CheckpointCreateModal
        isOpen={checkpointModalOpen}
        onClose={() => setCheckpointModalOpen(false)}
        onSave={handleCreateCheckpoint}
        cycle={cycle}
        classesList={classesList}
        initialClassFilter={classFilter}
        themeDark={themeDark}
      />

      <CheckpointDetailModal
        checkpoint={selectedCheckpointForDetail}
        onClose={() => setSelectedCheckpointForDetail(null)}
        students={students}
        onApplyDateLock={handleApplyDateLockRetroactive}
        themeDark={themeDark}
      />

      <CalculationAuditModal
        isOpen={calcAuditOpen}
        onClose={() => setCalcAuditOpen(false)}
        cycle={cycle}
        themeDark={themeDark}
      />
    </div>
  );
}

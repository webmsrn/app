import React, { useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  Layers,
  Printer,
  Sparkles,
  Trophy,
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
import { computeStudentPublishBreakdown } from "../../utils/tarbiyahCadence";
import {
  computeTarbiyahTeamStandings,
  getStoredMadrasaTeams,
  getStoredTeamSpiritConfig,
} from "../../utils/meeladTeamEngine";
import TeamSpiritScoreboard from "../TeamSpiritScoreboard";
import TarbiyahPrintSheetModal from "./TarbiyahPrintSheetModal";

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
  const [checkpointLabel, setCheckpointLabel] = useState("");
  const [checkpointSavedMsg, setCheckpointSavedMsg] = useState(false);
  const [printSheetOpen, setPrintSheetOpen] = useState(false);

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
      teamConfig.separateGenderTeams
    );
  }, [cycle, students, teamConfig.enableInTarbiyah, teamConfig.separateGenderTeams]);

  const handleTogglePublish = () => {
    onUpdateCycle((prev) => {
      const nextPub = !prev.isPublishedBySadar;
      const base = {
        ...prev,
        isPublishedBySadar: nextPub,
        updatedAt: new Date().toISOString(),
      };
      return nextPub ? stampTarbiyahClassRanksInCycle(base) : base;
    });
  };

  const handleSaveCheckpoint = () => {
    const label =
      checkpointLabel.trim() ||
      `പിരീഡ് ${(cycle.publishHistory?.length || 0) + 1}`;
    const existingHistory = (cycle.publishHistory || [])
      .filter((cp) => cp && (cp.classLevel === "ALL" || cp.classLevel === classFilter))
      .slice()
      .sort((a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime());
    const prevCp = existingHistory.length > 0 ? existingHistory[existingHistory.length - 1] : null;

    const studentTotals: TarbiyahPublishCheckpoint["studentTotals"] = {};
    const periodTotals: NonNullable<TarbiyahPublishCheckpoint["periodTotals"]> = {};
    standings.forEach((row) => {
      const cumBonus = row.record?.bonusPointsTotal || 0;
      studentTotals[row.studentId] = {
        parentPoints: row.parentPoints,
        teacherPoints: row.teacherPoints,
        bonusPoints: cumBonus,
        totalScore: row.tarbiyahScore,
        maxTotalScore: row.tarbiyahMaxScore,
      };
      const prevSnap = prevCp?.studentTotals?.[row.studentId];
      periodTotals[row.studentId] = {
        parentPoints: Math.max(0, row.parentPoints - (prevSnap?.parentPoints || 0)),
        teacherPoints: Math.max(0, row.teacherPoints - (prevSnap?.teacherPoints || 0)),
        bonusPoints: Math.max(0, cumBonus - (prevSnap?.bonusPoints || 0)),
        totalScore: Math.max(0, row.tarbiyahScore - (prevSnap?.totalScore || 0)),
        maxTotalScore: Math.max(0, row.tarbiyahMaxScore - (prevSnap?.maxTotalScore || 0)),
      };
    });

    const nowIso = new Date().toISOString();
    const cp: TarbiyahPublishCheckpoint = {
      id: `cp_${Date.now().toString(36)}`,
      classLevel: classFilter === "ALL" ? "ALL" : classFilter,
      label,
      publishedAt: nowIso,
      fromDate: prevCp?.toDate || prevCp?.publishedAt || cycle.startDate,
      toDate: nowIso,
      studentTotals,
      periodTotals,
    };

    onUpdateCycle((prev) =>
      stampTarbiyahClassRanksInCycle({
        ...prev,
        isPublishedBySadar: true,
        publishHistory: [...(prev.publishHistory || []), cp].slice(-30),
        updatedAt: nowIso,
      })
    );
    setCheckpointLabel("");
    setCheckpointSavedMsg(true);
    setTimeout(() => setCheckpointSavedMsg(false), 2500);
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
            <h3 className="text-base sm:text-lg font-black">
              {pubEval.isPublished ? "ഫലം രക്ഷിതാക്കൾക്കായി പ്രസിദ്ധീകരിച്ചു" : "ഫലം ഇതുവരെ പ്രസിദ്ധീകരിച്ചിട്ടില്ല"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {pubEval.reason === "manual"
                ? "സദർ നേരിട്ട് പബ്ലിഷ് ചെയ്തു"
                : pubEval.reason === "scheduled"
                  ? "ഷെഡ്യൂൾ ചെയ്ത സമയത്ത് പബ്ലിഷ് ആയി"
                  : pubEval.reason === "auto_after_deadline"
                    ? "സമയപരിധിക്ക് ശേഷം സ്വയം പബ്ലിഷ് ആയി"
                    : "പ്രസിദ്ധീകരിക്കുന്നതുവരെ രക്ഷിതാക്കൾക്ക് ഉസ്താദിന്റെ മാർക്കും റാങ്കും കാണില്ല."}
            </p>
            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mt-1">
              ഈ ടേമിലെ മുഴുവൻ കാലയളവിലെയും (ആരംഭം മുതൽ ഇതുവരെ) ആകെ സ്കോറും റാങ്കുമാണ് താഴെ കാണിക്കുന്നത്.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePublish}
              className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition ${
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

        {/* Cumulative Checkpoint Bar */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="text"
            value={checkpointLabel}
            onChange={(e) => setCheckpointLabel(e.target.value)}
            placeholder="ചെക്ക്പോയിന്റ് പേര് (ഉദാ: ആഴ്ച 1 / പകുതി ടേം)"
            className={`flex-1 min-h-[44px] px-3 rounded-xl border text-xs sm:text-sm outline-none ${inputCls}`}
          />
          <button
            type="button"
            onClick={handleSaveCheckpoint}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>സമ്മിറ്റഡ് ചെക്ക്പോയിന്റ് സേവ് ചെയ്യുക</span>
          </button>
        </div>
        {checkpointSavedMsg && (
          <p className="text-xs font-bold text-amber-700 dark:text-amber-400">
            ⏳ ചെക്ക്പോയിന്റ് തയ്യാറായി — ക്ലൗഡിലേക്ക് ഉറപ്പിക്കാൻ താഴെയുള്ള &ldquo;ക്ലൗഡിലേക്ക് സേവ് ചെയ്യുക&rdquo; അമർത്തുക.
          </p>
        )}
        {(cycle.publishHistory?.length || 0) > 0 && (
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            പ്രസിദ്ധീകരിച്ച ചെക്ക്പോയിന്റുകൾ:{" "}
            {cycle.publishHistory!.map((cp) => `${cp.label} (${new Date(cp.publishedAt).toLocaleDateString("ml-IN")})`).join(" · ")}
          </div>
        )}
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
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-xs">
                      <th className="py-2 pr-3">റാങ്ക്</th>
                      <th className="py-2 pr-3">വിദ്യാർത്ഥി</th>
                      <th className="py-2 pr-3 text-right">രക്ഷിതാവ്</th>
                      <th className="py-2 pr-3 text-right">ഉസ്താദ്</th>
                      {(cycle.publishHistory?.length || 0) > 0 && (
                        <th className="py-2 pr-3 text-right">ഈ പിരീഡ്</th>
                      )}
                      <th className="py-2 pr-3 text-right">ഇതുവരെ ആകെ</th>
                      {cycle.includeExamMarksInBestStudent && <th className="py-2 pr-3 text-right">പരീക്ഷ %</th>}
                      <th className="py-2 text-right">സ്കോർ %</th>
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
                          <td className="py-2.5 pr-3 font-mono font-black text-emerald-600 dark:text-emerald-400">
                            #{row.rank}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-bold">{row.studentName}</div>
                            <div className="text-[11px] text-slate-500">{row.classLevel} {row.division}</div>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono">
                            {row.parentPoints}/{row.maxParentPoints}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono">
                            {row.teacherPoints}/{row.maxTeacherPoints}
                          </td>
                          {(cycle.publishHistory?.length || 0) > 0 && (
                            <td className="py-2.5 pr-3 text-right font-mono text-emerald-700 dark:text-emerald-400">
                              {pubBk
                                ? pubBk.unPublishedDeltaScore > 0 || pubBk.unPublishedDeltaMaxScore > 0
                                  ? `${pubBk.unPublishedDeltaScore}/${pubBk.unPublishedDeltaMaxScore}`
                                  : `${pubBk.latestDeltaScore}/${pubBk.latestDeltaMaxScore}`
                                : "—"}
                            </td>
                          )}
                          <td className="py-2.5 pr-3 text-right font-mono font-bold">
                            {row.tarbiyahScore}/{row.tarbiyahMaxScore}
                          </td>
                          {cycle.includeExamMarksInBestStudent && (
                            <td className="py-2.5 pr-3 text-right font-mono">
                              {row.examPct !== null ? `${row.examPct}%` : "—"}
                            </td>
                          )}
                          <td className="py-2.5 text-right font-mono font-black">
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
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-xs">
                  <th className="py-2 pr-3">റാങ്ക്</th>
                  <th className="py-2 pr-3">വിദ്യാർത്ഥി</th>
                  <th className="py-2 pr-3 text-right">ടേമുകൾ</th>
                  <th className="py-2 pr-3 text-right">ആകെ പോയിന്റ്</th>
                  <th className="py-2 text-right">ശതമാനം</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {masterRows.map((row) => (
                  <tr key={row.studentId}>
                    <td className="py-2.5 pr-3 font-mono font-black text-emerald-600 dark:text-emerald-400">
                      #{row.rank}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-bold">{row.studentName}</div>
                      <div className="text-[11px] text-slate-500">{row.classLevel} {row.division}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono">{row.termsParticipated}</td>
                    <td className="py-2.5 pr-3 text-right font-mono font-bold">
                      {row.totalScore}/{row.maxScore}
                    </td>
                    <td className="py-2.5 text-right font-mono font-black">{row.percentage}%</td>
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
    </div>
  );
}

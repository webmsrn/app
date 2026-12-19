import React, { useEffect, useState } from "react";
import { Check, Download, Loader2, Printer, Share2, X } from "lucide-react";
import { TarbiyahCycle } from "../../types";
import {
  MasterTermSummaryRow,
  RankedTarbiyahStudent,
} from "../../utils/tarbiyahEngine";
import { computeStudentPublishBreakdown } from "../../utils/tarbiyahCadence";
import {
  downloadElementAsPng,
  shareElementPngToWhatsApp,
} from "../../utils/pngExportShare";

interface TarbiyahPrintSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: "cycle_ranks" | "master_summary";
  madrasaName: string;
  madrasaPlace?: string;
  madrasaRegNo?: string;
  cycle: TarbiyahCycle;
  classFilter: string;
  standings: RankedTarbiyahStudent[];
  masterRows: MasterTermSummaryRow[];
  allCyclesCount: number;
}

export default function TarbiyahPrintSheetModal({
  isOpen,
  onClose,
  mode,
  madrasaName,
  madrasaPlace,
  madrasaRegNo,
  cycle,
  classFilter,
  standings,
  masterRows,
  allCyclesCount,
}: TarbiyahPrintSheetModalProps) {
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [showSideColumns, setShowSideColumns] = useState(true);
  const [showCheckpointDelta, setShowCheckpointDelta] = useState(
    (cycle.publishHistory?.length || 0) > 0
  );
  const [compactRows, setCompactRows] = useState(false);
  const [pngBusy, setPngBusy] = useState<"download" | "whatsapp" | null>(null);
  const [pngNotice, setPngNotice] = useState<string | null>(null);

  const hasCheckpoints = (cycle.publishHistory?.length || 0) > 0;

  useEffect(() => {
    if (!isOpen) {
      document.body.classList.remove("print-landscape");
      return;
    }
    document.body.classList.toggle("print-landscape", orientation === "landscape");
    return () => {
      document.body.classList.remove("print-landscape");
    };
  }, [isOpen, orientation]);

  useEffect(() => {
    setShowCheckpointDelta((cycle.publishHistory?.length || 0) > 0);
  }, [cycle.id, cycle.publishHistory?.length]);

  if (!isOpen) return null;

  const printedDate = new Date().toLocaleDateString("ml-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const evaluatedStandings = standings.filter(
    (r) => r.parentVerified || r.teacherEvaluated || r.tarbiyahScore > 0
  );
  const cycleTotalScore = evaluatedStandings.reduce((acc, r) => acc + r.tarbiyahScore, 0);
  const cycleTotalMax = evaluatedStandings.reduce((acc, r) => acc + r.tarbiyahMaxScore, 0);
  const cycleAvgPct =
    cycleTotalMax > 0 ? Math.min(100, Math.round((cycleTotalScore / cycleTotalMax) * 100)) : 0;

  const participatedMasterRows = masterRows.filter((r) => r.termsParticipated > 0);
  const masterTotalScore = participatedMasterRows.reduce((acc, r) => acc + r.totalScore, 0);
  const masterTotalMax = participatedMasterRows.reduce((acc, r) => acc + r.maxScore, 0);
  const masterAvgPct =
    masterTotalMax > 0 ? Math.min(100, Math.round((masterTotalScore / masterTotalMax) * 100)) : 0;

  const cellPadCls = compactRows ? "px-2 py-1" : "px-2.5 py-1.5";

  const showPngFeedback = (msg: string) => {
    setPngNotice(msg);
    window.setTimeout(() => {
      setPngNotice((cur) => (cur === msg ? null : cur));
    }, 3500);
  };

  const buildRankFileSlug = () => {
    const cleanMadrasa = (madrasaName || "Madrasa").trim().replace(/\s+/g, "_");
    const clsSlug =
      mode === "cycle_ranks"
        ? classFilter === "ALL"
          ? "All_Classes"
          : classFilter.replace(/\s+/g, "_")
        : "Master_Summary";
    return `${cleanMadrasa}_Tarbiyah_${clsSlug}_Rank_List.png`;
  };

  const handleDownloadRankPng = async () => {
    const el = document.getElementById("real-print-content");
    if (!el || pngBusy) return;
    setPngBusy("download");
    try {
      await downloadElementAsPng(el, buildRankFileSlug());
      showPngFeedback("റാങ്ക് പട്ടിക ചിത്രമായി (PNG) ഡൗൺലോഡ് ചെയ്തു!");
    } catch {
      showPngFeedback("ചിത്രം തയ്യാറാക്കുന്നതിൽ തടസ്സമുണ്ടായി.");
    } finally {
      setPngBusy(null);
    }
  };

  const handleShareRankWhatsApp = async () => {
    const el = document.getElementById("real-print-content");
    if (!el || pngBusy) return;
    setPngBusy("whatsapp");
    try {
      const scopeLabel =
        mode === "cycle_ranks"
          ? classFilter === "ALL"
            ? "എല്ലാ ക്ലാസുകളും"
            : classFilter
          : "വാർഷിക മാസ്റ്റർ സമ്മറി";
      const summaryText = `*${madrasaName}* — തർബിയ്യത്ത് റാങ്ക് പട്ടിക (${scopeLabel})`;
      const shareMode = await shareElementPngToWhatsApp(el, {
        fileName: buildRankFileSlug(),
        title: `${madrasaName} - തർബിയ്യത്ത് റാങ്ക് പട്ടിക`,
        text: summaryText,
      });
      showPngFeedback(
        shareMode === "web_share"
          ? "വാട്സ്ആപ്പ് ഷെയർ തുറന്നു!"
          : "PNG ചിത്രം സേവ് ചെയ്തു — വാട്സ്ആപ്പിൽ അയക്കാം."
      );
    } catch {
      showPngFeedback("വാട്സ്ആപ്പ് ഷെയർ തയ്യാറാക്കാൻ കഴിഞ്ഞില്ല.");
    } finally {
      setPngBusy(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[130] bg-slate-950/75 backdrop-blur-sm overflow-y-auto p-3 sm:p-6 print:p-0 print:bg-white print:overflow-visible"
    >
      {/* Screen-only A4 Toolbar */}
      <div className="no-print max-w-5xl mx-auto mb-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              {mode === "cycle_ranks"
                ? "തർബിയ്യത്ത് ടേം റാങ്ക് ഷീറ്റ് പ്രിവ്യൂ"
                : "മാസ്റ്റർ സമ്മറി പ്രിന്റ് പ്രിവ്യൂ"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              A4 പ്രിന്റ് / PDF എടുക്കാനോ PNG ചിത്രമായി വാട്സ്ആപ്പിൽ അയക്കാനോ കഴിയും.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pngBusy !== null}
              onClick={handleDownloadRankPng}
              className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition"
            >
              {pngBusy === "download" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>ചിത്രമായി (PNG)</span>
            </button>
            <button
              type="button"
              disabled={pngBusy !== null}
              onClick={handleShareRankWhatsApp}
              className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition"
            >
              {pngBusy === "whatsapp" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              <span>വാട്സ്ആപ്പ് (PNG)</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition"
            >
              <Printer className="w-4 h-4" />
              <span>പ്രിന്റ് / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="അടയ്ക്കുക"
              className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        {pngNotice && (
          <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300">
            {pngNotice}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setOrientation("portrait")}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
                orientation === "portrait"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              പോർട്രെയ്റ്റ്
            </button>
            <button
              type="button"
              onClick={() => setOrientation("landscape")}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
                orientation === "landscape"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              ലാൻഡ്‌സ്കേപ്പ്
            </button>
          </div>

          {mode === "cycle_ranks" && (
            <>
              <button
                type="button"
                onClick={() => setShowSideColumns((v) => !v)}
                className={`min-h-[34px] px-3 rounded-xl border font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  showSideColumns
                    ? "bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300"
                    : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {showSideColumns && <Check className="w-3.5 h-3.5" />}
                <span>രക്ഷിതാവ് / ഉസ്താദ് കോളങ്ങൾ</span>
              </button>

              {hasCheckpoints && (
                <button
                  type="button"
                  onClick={() => setShowCheckpointDelta((v) => !v)}
                  className={`min-h-[34px] px-3 rounded-xl border font-bold flex items-center gap-1.5 cursor-pointer transition ${
                    showCheckpointDelta
                      ? "bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {showCheckpointDelta && <Check className="w-3.5 h-3.5" />}
                  <span>ഈ പിരീഡ് മാറ്റം</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => setCompactRows((v) => !v)}
            className={`min-h-[34px] px-3 rounded-xl border font-bold flex items-center gap-1.5 cursor-pointer transition ${
              compactRows
                ? "bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300"
                : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            }`}
          >
            {compactRows && <Check className="w-3.5 h-3.5" />}
            <span>കോംപാക്റ്റ് വരികൾ</span>
          </button>
        </div>
      </div>

      {/* Printable A4 Sheet */}
      <div
        id="real-print-content"
        className={`printable-paper-sheet mx-auto bg-white text-slate-900 border border-slate-300 rounded-2xl shadow-2xl p-5 sm:p-8 print:shadow-none print:border-none print:rounded-none print:p-4 space-y-5 ${
          orientation === "landscape" ? "max-w-[297mm]" : "max-w-[210mm]"
        }`}
      >
        {/* Madrasa Official Header */}
        <div className="text-center border-b-2 border-slate-800 pb-4 space-y-1">
          <p className="text-[10px] font-black text-emerald-800 tracking-wider">
            {mode === "cycle_ranks"
              ? "തർബിയ്യത്ത് മൂല്യനിർണ്ണയ റാങ്ക് പട്ടിക"
              : "തർബിയ്യത്ത് വാർഷിക മാസ്റ്റർ സമ്മറി"}
          </p>
          <h2 className="text-xl sm:text-2xl font-black text-slate-950 font-display">
            {madrasaName}
          </h2>
          <p className="text-xs font-bold text-slate-700">
            {madrasaPlace ? `${madrasaPlace} • ` : ""}
            {madrasaRegNo ? `Reg: ${madrasaRegNo} • ` : ""}
            {mode === "cycle_ranks"
              ? cycle.title
              : `ആകെ സജീവ ടേമുകൾ: ${allCyclesCount}`}
            {cycle.academicYear ? ` • ${cycle.academicYear}` : ""}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-extrabold text-slate-800 pt-1 tabular-nums">
            <span>
              വിഭാഗം: {mode === "cycle_ranks" ? (classFilter === "ALL" ? "എല്ലാ ക്ലാസുകളും" : classFilter) : "എല്ലാ ക്ലാസുകളും"}
            </span>
            <span>
              വിദ്യാർത്ഥികൾ:{" "}
              {mode === "cycle_ranks" ? standings.length : masterRows.length}
            </span>
            <span>തീയതി: {printedDate}</span>
          </div>
        </div>

        {/* Table Content */}
        {mode === "cycle_ranks" ? (
          standings.length === 0 ? (
            <p className="text-center text-xs text-slate-500 py-8">
              ഈ ഫിൽറ്ററിൽ വിദ്യാർത്ഥികളില്ല.
            </p>
          ) : (
            <table className="w-full text-left border-collapse text-xs border border-slate-400">
              <thead>
                <tr className="bg-slate-100 text-slate-900 font-extrabold border-b border-slate-400">
                  <th className={`${cellPadCls} border border-slate-300 text-center w-14`}>
                    റാങ്ക്
                  </th>
                  <th className={`${cellPadCls} border border-slate-300`}>വിദ്യാർത്ഥി</th>
                  <th className={`${cellPadCls} border border-slate-300 text-center`}>
                    ക്ലാസ്
                  </th>
                  {showSideColumns && (
                    <>
                      <th className={`${cellPadCls} border border-slate-300 text-right`}>
                        രക്ഷിതാവ്
                      </th>
                      <th className={`${cellPadCls} border border-slate-300 text-right`}>
                        ഉസ്താദ്
                      </th>
                    </>
                  )}
                  {hasCheckpoints && showCheckpointDelta && (
                    <th className={`${cellPadCls} border border-slate-300 text-right`}>
                      ഈ പിരീഡ്
                    </th>
                  )}
                  <th className={`${cellPadCls} border border-slate-300 text-right`}>
                    ആകെ സ്കോർ
                  </th>
                  {cycle.includeExamMarksInBestStudent && (
                    <th className={`${cellPadCls} border border-slate-300 text-right`}>
                      പരീക്ഷ %
                    </th>
                  )}
                  <th className={`${cellPadCls} border border-slate-300 text-right`}>
                    ശതമാനം
                  </th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {standings.map((row, idx) => {
                  const pubBk =
                    hasCheckpoints && showCheckpointDelta
                      ? computeStudentPublishBreakdown(
                          cycle.publishHistory,
                          row.classLevel,
                          row.studentId,
                          row.tarbiyahScore,
                          row.tarbiyahMaxScore
                        )
                      : null;
                  return (
                    <tr
                      key={row.studentId}
                      style={{ "--stagger-i": idx } as React.CSSProperties}
                      className="border-b border-slate-300 print:animate-none animate-stagger-item hover:bg-slate-50/70 transition-colors"
                    >
                      <td
                        className={`${cellPadCls} border border-slate-300 text-center font-mono font-black text-emerald-800`}
                      >
                        #{row.rank}
                      </td>
                      <td className={`${cellPadCls} border border-slate-300 font-bold text-slate-900`}>
                        {row.studentName}
                      </td>
                      <td className={`${cellPadCls} border border-slate-300 text-center text-slate-700`}>
                        {row.classLevel} {row.division}
                      </td>
                      {showSideColumns && (
                        <>
                          <td className={`${cellPadCls} border border-slate-300 text-right font-mono`}>
                            {row.parentPoints}/{row.maxParentPoints}
                          </td>
                          <td className={`${cellPadCls} border border-slate-300 text-right font-mono`}>
                            {row.teacherPoints}/{row.maxTeacherPoints}
                          </td>
                        </>
                      )}
                      {hasCheckpoints && showCheckpointDelta && (
                        <td className={`${cellPadCls} border border-slate-300 text-right font-mono font-bold text-emerald-700`}>
                          {pubBk
                            ? pubBk.unPublishedDeltaScore > 0 || pubBk.unPublishedDeltaMaxScore > 0
                              ? `${pubBk.unPublishedDeltaScore}/${pubBk.unPublishedDeltaMaxScore}`
                              : `${pubBk.latestDeltaScore}/${pubBk.latestDeltaMaxScore}`
                            : "—"}
                        </td>
                      )}
                      <td className={`${cellPadCls} border border-slate-300 text-right font-mono font-bold`}>
                        {row.tarbiyahScore}/{row.tarbiyahMaxScore}
                      </td>
                      {cycle.includeExamMarksInBestStudent && (
                        <td className={`${cellPadCls} border border-slate-300 text-right font-mono`}>
                          {row.examPct !== null ? `${row.examPct}%` : "—"}
                        </td>
                      )}
                      <td className={`${cellPadCls} border border-slate-300 text-right font-mono font-black`}>
                        {row.compositeScore}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-extrabold text-slate-900 tabular-nums border-t-2 border-slate-400">
                  <td
                    colSpan={
                      3 +
                      (showSideColumns ? 2 : 0) +
                      (hasCheckpoints && showCheckpointDelta ? 1 : 0)
                    }
                    className={`${cellPadCls} border border-slate-300 text-right`}
                  >
                    ആകെ സംഗ്രഹം ({standings.length} കുട്ടികൾ):
                  </td>
                  <td className={`${cellPadCls} border border-slate-300 text-right font-mono`}>
                    {cycleTotalScore}/{cycleTotalMax}
                  </td>
                  {cycle.includeExamMarksInBestStudent && (
                    <td className={`${cellPadCls} border border-slate-300 text-right font-mono`}>
                      —
                    </td>
                  )}
                  <td className={`${cellPadCls} border border-slate-300 text-right font-mono`}>
                    {cycleAvgPct}%
                  </td>
                </tr>
              </tfoot>
            </table>
          )
        ) : masterRows.length === 0 ? (
          <p className="text-center text-xs text-slate-500 py-8">
            പ്രസിദ്ധീകരിച്ച ടേം വിവരങ്ങൾ ലഭ്യമല്ല.
          </p>
        ) : (
          <table className="w-full text-left border-collapse text-xs border border-slate-400">
            <thead>
              <tr className="bg-slate-100 text-slate-900 font-extrabold border-b border-slate-400">
                <th className={`${cellPadCls} border border-slate-300 text-center w-14`}>
                  റാങ്ക്
                </th>
                <th className={`${cellPadCls} border border-slate-300`}>വിദ്യാർത്ഥി</th>
                <th className={`${cellPadCls} border border-slate-300 text-center`}>
                  ക്ലാസ്
                </th>
                <th className={`${cellPadCls} border border-slate-300 text-right`}>
                  ടേമുകൾ
                </th>
                <th className={`${cellPadCls} border border-slate-300 text-right`}>
                  ആകെ പോയിന്റ്
                </th>
                <th className={`${cellPadCls} border border-slate-300 text-right`}>
                  ശതമാനം
                </th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {masterRows.map((row, idx) => (
                <tr
                  key={row.studentId}
                  style={{ "--stagger-i": idx } as React.CSSProperties}
                  className="border-b border-slate-300 print:animate-none animate-stagger-item hover:bg-slate-50/70 transition-colors"
                >
                  <td
                    className={`${cellPadCls} border border-slate-300 text-center font-mono font-black text-emerald-800`}
                  >
                    #{row.rank}
                  </td>
                  <td className={`${cellPadCls} border border-slate-300 font-bold text-slate-900`}>
                    {row.studentName}
                  </td>
                  <td className={`${cellPadCls} border border-slate-300 text-center text-slate-700`}>
                    {row.classLevel} {row.division}
                  </td>
                  <td className={`${cellPadCls} border border-slate-300 text-right font-mono`}>
                    {row.termsParticipated}
                  </td>
                  <td className={`${cellPadCls} border border-slate-300 text-right font-mono font-bold`}>
                    {row.totalScore}/{row.maxScore}
                  </td>
                  <td className={`${cellPadCls} border border-slate-300 text-right font-mono font-black`}>
                    {row.percentage}%
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-extrabold text-slate-900 tabular-nums border-t-2 border-slate-400">
                <td colSpan={4} className={`${cellPadCls} border border-slate-300 text-right`}>
                  ആകെ സംഗ്രഹം ({masterRows.length} കുട്ടികൾ):
                </td>
                <td className={`${cellPadCls} border border-slate-300 text-right font-mono`}>
                  {masterTotalScore}/{masterTotalMax}
                </td>
                <td className={`${cellPadCls} border border-slate-300 text-right font-mono`}>
                  {masterAvgPct}%
                </td>
              </tr>
            </tfoot>
          </table>
        )}

        {/* Signature Footer */}
        <div className="pt-8 grid grid-cols-3 gap-4 text-xs text-slate-800 page-break-avoid">
          <div className="text-center pt-6">
            <div className="border-t-2 border-slate-700 pt-1 font-bold">ക്ലാസ് ഉസ്താദ്</div>
          </div>
          <div className="text-center pt-6">
            <div className="border-t-2 border-slate-700 pt-1 font-bold">സദർ മുഅല്ലിം</div>
          </div>
          <div className="text-center pt-6">
            <div className="border-t-2 border-slate-700 pt-1 font-bold">മദ്റസ സെക്രട്ടറി</div>
          </div>
        </div>
      </div>
    </div>
  );
}

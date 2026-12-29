import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Loader2, Printer, X } from "lucide-react";
import { Student, TarbiyahCycle, normalizeTarbiyahClassName } from "../../types";
import {
  DailyLedgerScoreMode,
  DailyLedgerStudentRow,
  buildDailyPointsLedger,
  formatLedgerScore,
} from "../../utils/tarbiyahDailyLedger";
import { downloadElementAsPng } from "../../utils/pngExportShare";

interface TarbiyahDailyLedgerModalProps {
  isOpen: boolean;
  onClose: () => void;
  cycle: TarbiyahCycle;
  students: Student[];
  madrasaName: string;
  madrasaPlace?: string;
  madrasaRegNo?: string;
  defaultClass?: string;
  defaultDivision?: string;
  lockedClass?: string;
  lockedDivision?: string;
  usthadName?: string;
}

const SCORE_MODE_LABELS: Record<DailyLedgerScoreMode, string> = {
  combined: "ആകെ (രണ്ടും)",
  parent: "രക്ഷിതാവ്",
  teacher: "ഉസ്താദ്",
};

const SCORE_MODE_PRINT_LABELS: Record<DailyLedgerScoreMode, string> = {
  combined: "ആകെ പോയിന്റ് (രക്ഷിതാവ് + ഉസ്താദ്)",
  parent: "രക്ഷിതാവ് പോയിന്റ് മാത്രം",
  teacher: "ഉസ്താദ് പോയിന്റ് മാത്രം",
};

export default function TarbiyahDailyLedgerModal({
  isOpen,
  onClose,
  cycle,
  students,
  madrasaName,
  madrasaPlace,
  madrasaRegNo,
  defaultClass,
  defaultDivision,
  lockedClass,
  lockedDivision,
  usthadName,
}: TarbiyahDailyLedgerModalProps) {
  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    (students || [])
      .filter((s) => s && s.isActive !== false)
      .forEach((s) => {
        const cls = normalizeTarbiyahClassName(s.classLevel);
        if (cls) set.add(cls);
      });
    return Array.from(set).sort(
      (a, b) =>
        (parseInt(a.replace(/\D/g, ""), 10) || 999) -
        (parseInt(b.replace(/\D/g, ""), 10) || 999)
    );
  }, [students]);

  const [selectedClass, setSelectedClass] = useState<string>(() => {
    if (lockedClass) return normalizeTarbiyahClassName(lockedClass);
    if (defaultClass && defaultClass !== "ALL") return normalizeTarbiyahClassName(defaultClass);
    return availableClasses[0] || "ALL";
  });

  const [selectedDivision, setSelectedDivision] = useState<string>(() => {
    if (lockedDivision && lockedDivision !== "All") return lockedDivision.trim().toUpperCase();
    if (defaultDivision && defaultDivision !== "ALL" && defaultDivision !== "All") {
      return defaultDivision.trim().toUpperCase();
    }
    return "ALL";
  });

  const [scoreMode, setScoreMode] = useState<DailyLedgerScoreMode>("combined");
  const [prefillPoints, setPrefillPoints] = useState<boolean>(true);
  const [pngBusy, setPngBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (lockedClass) {
      setSelectedClass(normalizeTarbiyahClassName(lockedClass));
    } else if (defaultClass && defaultClass !== "ALL") {
      setSelectedClass(normalizeTarbiyahClassName(defaultClass));
    } else if (availableClasses.length > 0 && selectedClass === "ALL") {
      setSelectedClass(availableClasses[0]);
    }
    if (lockedDivision && lockedDivision !== "All") {
      setSelectedDivision(lockedDivision.trim().toUpperCase());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, lockedClass, lockedDivision, defaultClass]);

  const availableDivisions = useMemo(() => {
    const set = new Set<string>();
    const targetCls = selectedClass && selectedClass !== "ALL" ? normalizeTarbiyahClassName(selectedClass) : "";
    (students || [])
      .filter((s) => s && s.isActive !== false)
      .forEach((s) => {
        if (targetCls && normalizeTarbiyahClassName(s.classLevel) !== targetCls) return;
        const div = String(s.division || "A").trim().toUpperCase() || "A";
        set.add(div);
      });
    return Array.from(set).sort();
  }, [students, selectedClass]);

  useEffect(() => {
    if (lockedDivision && lockedDivision !== "All") return;
    if (selectedDivision !== "ALL" && !availableDivisions.includes(selectedDivision)) {
      setSelectedDivision("ALL");
    }
  }, [availableDivisions, selectedDivision, lockedDivision]);

  useEffect(() => {
    if (!isOpen) {
      document.body.classList.remove("print-landscape");
      document.body.classList.remove("print-ledger-active");
      return;
    }
    document.body.classList.add("print-landscape");
    document.body.classList.add("print-ledger-active");
    return () => {
      document.body.classList.remove("print-landscape");
      document.body.classList.remove("print-ledger-active");
    };
  }, [isOpen]);

  const ledger = useMemo(
    () =>
      buildDailyPointsLedger({
        cycle,
        students,
        classLevel: selectedClass,
        division: selectedDivision,
        scoreMode,
      }),
    [cycle, students, selectedClass, selectedDivision, scoreMode]
  );

  if (!isOpen) return null;

  const dayCount = ledger.days.length;
  const densityTier =
    dayCount > 24 ? "ultra" : dayCount > 16 ? "tight" : dayCount > 10 ? "compact" : "normal";

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  const buildFileSlug = () => {
    const cleanMadrasa = (madrasaName || "Madrasa").trim().replace(/\s+/g, "_");
    const clsPart = (selectedClass || "Class").replace(/\s+/g, "_");
    const divPart = selectedDivision && selectedDivision !== "ALL" ? `_${selectedDivision}` : "";
    const blankPart = prefillPoints ? "" : "_Blank";
    return `${cleanMadrasa}_Point_Ledger_${clsPart}${divPart}${blankPart}.png`;
  };

  const handleDownloadPng = async () => {
    const el = document.getElementById("ledger-print-sheet");
    if (!el || pngBusy) return;
    setPngBusy(true);
    const prevWidth = el.style.width;
    const prevMaxWidth = el.style.maxWidth;
    try {
      const tables = Array.from(el.querySelectorAll("table"));
      const maxTableWidth = tables.reduce(
        (acc, t) => Math.max(acc, t.scrollWidth || 0),
        el.scrollWidth || 0
      );
      const targetWidth = Math.max(el.offsetWidth || 1000, maxTableWidth + 44);
      el.classList.add("ledger-png-capture");
      el.style.width = `${targetWidth}px`;
      el.style.maxWidth = "none";
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      await downloadElementAsPng(el, buildFileSlug());
      showNotice("പോയിന്റ് നില പട്ടിക PNG ആയി ഡൗൺലോഡ് ചെയ്തു!");
    } catch {
      showNotice("ചിത്രം തയ്യാറാക്കുന്നതിൽ തടസ്സമുണ്ടായി.");
    } finally {
      el.classList.remove("ledger-png-capture");
      el.style.width = prevWidth;
      el.style.maxWidth = prevMaxWidth;
      setPngBusy(false);
    }
  };

  const printedDate = new Date().toLocaleDateString("ml-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const classLabel =
    selectedClass === "ALL"
      ? "എല്ലാ ക്ലാസുകളും"
      : `${selectedClass}${selectedDivision !== "ALL" ? ` · ഡിവിഷൻ ${selectedDivision}` : " (എല്ലാ ഡിവിഷനുകളും)"}`;

  // Columns after No | Adm | Name:
  // Day 1 (D1)
  // Day 2 (D2), Total (T)
  // Day 3 (D3), Total (T) ... up to Day N (DN), Total (T)
  // Optional "മറ്റു." column ONLY when non-daily points exist and prefillPoints is active
  const showOtherCol = prefillPoints && ledger.hasOtherPointsColumn;
  const totalColsCount =
    3 +
    ledger.days.reduce((acc, _d, idx) => acc + (idx === 0 ? 1 : 2), 0) +
    (ledger.days.length === 1 ? 1 : 0) +
    (showOtherCol ? 1 : 0);

  const renderSectionTable = (title: string, rows: DailyLedgerStudentRow[]) => {
    if (rows.length === 0) return null;
    return (
      <section className="ledger-section space-y-1.5 break-inside-auto">
        <div className="flex items-baseline justify-between border-b border-slate-400 pb-0.5">
          <h4 className="ledger-section-title text-xs font-extrabold text-slate-900">
            {title}
            <span className="ml-2 font-semibold text-slate-600 tabular-nums">
              ({rows.length} പേർ)
            </span>
          </h4>
        </div>

        <div className="ledger-scroll-wrap overflow-x-auto print:overflow-visible">
          <table
            className={`ledger-table ledger-density-${densityTier} w-full border-collapse text-slate-900`}
          >
            <thead>
              <tr className="bg-slate-100">
                <th
                  rowSpan={2}
                  className="ledger-col-no ledger-sticky-1 border border-slate-400 text-center font-extrabold bg-slate-100"
                >
                  No
                </th>
                <th
                  rowSpan={2}
                  className="ledger-col-adm ledger-sticky-2 border border-slate-400 text-center font-extrabold bg-slate-100"
                >
                  Adm
                </th>
                <th
                  rowSpan={2}
                  className="ledger-col-name ledger-sticky-3 border border-slate-400 text-left font-extrabold bg-slate-100"
                >
                  പേര്
                </th>
                {ledger.days.map((d, idx) => {
                  const showTotalAfter = idx >= 1 || ledger.days.length === 1;
                  return (
                    <React.Fragment key={d.ymd}>
                      <th
                        className={`ledger-col-day border border-slate-400 text-center font-extrabold ${
                          d.isSkipped ? "bg-slate-200 text-slate-500" : "bg-slate-100"
                        }`}
                        title={`${d.shortDateMl}${d.isSkipped ? " (ഒഴിവാക്കി)" : ""}`}
                      >
                        <div className="leading-tight">D{d.dayNumber}</div>
                      </th>
                      {showTotalAfter && (
                        <th
                          rowSpan={2}
                          className="ledger-col-total border border-slate-500 bg-emerald-50 text-emerald-950 text-center font-black"
                          title={`Day ${d.dayNumber} വരെയുള്ള ആകെ പോയിന്റ്`}
                        >
                          T
                        </th>
                      )}
                    </React.Fragment>
                  );
                })}
                {showOtherCol && (
                  <>
                    <th
                      rowSpan={2}
                      className="ledger-col-total border border-slate-500 bg-amber-50 text-amber-950 text-center font-extrabold"
                      title="ആഴ്ച/ടേം ചോദ്യങ്ങളുടെ പോയിന്റുകൾ"
                    >
                      മറ്റു
                    </th>
                    <th
                      rowSpan={2}
                      className="ledger-col-total border border-slate-500 bg-emerald-100 text-emerald-950 text-center font-black"
                      title="എല്ലാ ചോദ്യങ്ങളുടെയും അന്തിമ ആകെ പോയിന്റ്"
                    >
                      ആകെ
                    </th>
                  </>
                )}
              </tr>
              <tr className="bg-slate-50">
                {ledger.days.map((d) => (
                  <th
                    key={`${d.ymd}_dt`}
                    className={`ledger-col-subdate border border-slate-400 text-center font-semibold text-slate-600 whitespace-nowrap ${
                      d.isSkipped ? "bg-slate-200/80" : ""
                    }`}
                  >
                    {d.isSkipped ? "×" : d.shortDateMl.replace(/\s+/g, " ")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.student.id} className="even:bg-slate-50/40">
                  <td className="ledger-col-no ledger-sticky-1 border border-slate-300 text-center tabular-nums bg-white">
                    {row.serialNo}
                  </td>
                  <td className="ledger-col-adm ledger-sticky-2 border border-slate-300 text-center tabular-nums font-semibold bg-white">
                    {row.admissionNumber || "—"}
                  </td>
                  <td className="ledger-col-name ledger-sticky-3 border border-slate-300 text-left font-bold bg-white">
                    <span className="ledger-name-text">{row.name}</span>
                  </td>
                  {row.dayCells.map((cell, idx) => {
                    const showTotalAfter = idx >= 1 || row.dayCells.length === 1;
                    const displayDay = cell.isSkipped
                      ? "—"
                      : !prefillPoints || cell.isFuture
                        ? ""
                        : formatLedgerScore(cell.dayScore);
                    const displayTotal =
                      !prefillPoints || cell.isFuture ? "" : formatLedgerScore(cell.runningTotal);

                    return (
                      <React.Fragment key={cell.ymd}>
                        <td
                          className={`ledger-col-day border border-slate-300 text-center tabular-nums ${
                            cell.isSkipped ? "bg-slate-100 text-slate-400" : ""
                          }`}
                        >
                          {displayDay}
                        </td>
                        {showTotalAfter && (
                          <td className="ledger-col-total border border-slate-400 bg-emerald-50/60 text-emerald-950 text-center font-extrabold tabular-nums">
                            {displayTotal}
                          </td>
                        )}
                      </React.Fragment>
                    );
                  })}
                  {showOtherCol && (
                    <>
                      <td className="ledger-col-total border border-slate-400 bg-amber-50/60 text-amber-950 text-center font-bold tabular-nums">
                        {row.otherPoints > 0 ? formatLedgerScore(row.otherPoints) : ""}
                      </td>
                      <td className="ledger-col-total border border-slate-500 bg-emerald-100/70 text-emerald-950 text-center font-black tabular-nums">
                        {formatLedgerScore(row.finalTotal)}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  };

  const modalContent = (
    <div
      className="ledger-print-portal-root fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="പോയിന്റ് നില പട്ടിക (A4 PDF)"
    >
      {/* Top Action & Filter Toolbar (hidden in print) */}
      <div className="no-print bg-white border-b border-slate-200 px-3 sm:px-5 py-3 space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-black text-slate-900 truncate">
              പോയിന്റ് നില പട്ടിക (A4 PDF)
            </h3>
            <p className="text-[11px] text-slate-500">
              {cycle.title}
              <span aria-hidden="true"> · </span>
              {ledger.days.length} ദിവസം
              <span aria-hidden="true"> · </span>
              ആൺ: {ledger.boys.length} / പെൺ: {ledger.girls.length}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={pngBusy || ledger.totalStudents === 0}
              className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {pngBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>PNG</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={ledger.totalStudents === 0}
              className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>PDF / പ്രിന്റ് (A4)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="അടയ്ക്കുക"
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {!lockedClass ? (
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-600">ക്ലാസ്:</label>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
              >
                <option value="ALL">എല്ലാം</option>
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="text-xs font-bold text-slate-700">
              ക്ലാസ്: <span className="text-slate-900">{normalizeTarbiyahClassName(lockedClass)}</span>
            </div>
          )}

          {(!lockedDivision || lockedDivision === "All") && availableDivisions.length > 0 ? (
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-600">ഡിവിഷൻ:</label>
              <select
                value={selectedDivision}
                onChange={(e) => setSelectedDivision(e.target.value)}
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
              >
                <option value="ALL">എല്ലാം</option>
                {availableDivisions.map((d) => (
                  <option key={d} value={d}>
                    ഡിവിഷൻ {d}
                  </option>
                ))}
              </select>
            </div>
          ) : lockedDivision && lockedDivision !== "All" ? (
            <div className="text-xs font-bold text-slate-700">
              ഡിവിഷൻ: <span className="text-slate-900">{lockedDivision}</span>
            </div>
          ) : null}

          {/* Score source segmented control */}
          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            role="group"
            aria-label="പോയിന്റ് ഉറവിടം"
          >
            {(["combined", "parent", "teacher"] as DailyLedgerScoreMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setScoreMode(m)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  scoreMode === m
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {SCORE_MODE_LABELS[m]}
              </button>
            ))}
          </div>

          {/* Pre-fill checkbox toggle (default checked) */}
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={prefillPoints}
              onChange={(e) => setPrefillPoints(e.target.checked)}
              className="w-4 h-4 accent-emerald-600 cursor-pointer"
            />
            <span>ഇതുവരെയുള്ള പോയിന്റുകൾ നിറയ്ക്കുക</span>
          </label>
        </div>

        {notice && (
          <p className="text-xs font-bold text-emerald-700">{notice}</p>
        )}
      </div>

      {/* Scrollable Preview & Printable Sheet */}
      <div className="ledger-preview-viewport flex-1 overflow-auto bg-slate-200/80 p-3 sm:p-5 print:p-0 print:bg-white">
        <div
          id="ledger-print-sheet"
          className="ledger-landscape-sheet bg-white text-slate-900 mx-auto max-w-[297mm] w-full shadow-sm border border-slate-300 rounded-lg p-4 sm:p-5 space-y-3 print:shadow-none print:border-none print:rounded-none"
        >
          {/* Official Print Header */}
          <div className="border-b-2 border-slate-800 pb-2 text-center space-y-0.5">
            <h2 className="ledger-title text-base sm:text-lg font-black text-slate-950">
              {madrasaName || "സമസ്ത മദ്റസ"}
            </h2>
            <p className="ledger-subtitle text-[11px] font-semibold text-slate-700">
              {[
                madrasaPlace,
                madrasaRegNo ? `Reg: ${madrasaRegNo}` : "",
                cycle.title,
                cycle.academicYear,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="ledger-meta flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11px] font-bold text-slate-800 pt-0.5">
              <span>{classLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{SCORE_MODE_PRINT_LABELS[scoreMode]}</span>
              <span aria-hidden="true">·</span>
              <span>
                {cycle.startDate} മുതൽ {cycle.endDate} വരെ
              </span>
              {!prefillPoints && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>ശൂന്യമായ എൻട്രി ഷീറ്റ്</span>
                </>
              )}
            </div>
          </div>

          {ledger.totalStudents === 0 ? (
            <div className="py-12 text-center text-sm font-bold text-slate-500">
              തിരഞ്ഞെടുത്ത ക്ലാസിൽ/ഡിവിഷനിൽ വിദ്യാർത്ഥികളെ കണ്ടെത്തിയില്ല.
            </div>
          ) : (
            <div className="space-y-4 print:space-y-2.5">
              {renderSectionTable("ആൺകുട്ടികൾ (Boys)", ledger.boys)}
              {renderSectionTable("പെൺകുട്ടികൾ (Girls)", ledger.girls)}
              {renderSectionTable("മറ്റുള്ളവർ (Gender രേഖപ്പെടുത്താത്തവ)", ledger.other)}
            </div>
          )}

          {/* Subtle legend + Signature row */}
          <div className="ledger-footer pt-3 border-t border-slate-300 flex flex-wrap items-end justify-between gap-4 text-[10px] font-semibold text-slate-700">
            <div className="space-y-0.5">
              <div>
                D1–D{ledger.days.length}: ദൈനംദിന പോയിന്റ്
                <span aria-hidden="true"> · </span>
                T: ഇതുവരെയുള്ള ആകെ പോയിന്റ്
                {showOtherCol ? " · മറ്റു: ആഴ്ച/ടേം ചോദ്യ പോയിന്റ്" : ""}
              </div>
              <div className="text-slate-500">
                പ്രിന്റ് തീയതി: {printedDate}
                <span aria-hidden="true"> · </span>
                ആകെ കോളങ്ങൾ: {totalColsCount}
                <span aria-hidden="true"> · </span>
                ആകെ വിദ്യാർത്ഥികൾ: {ledger.totalStudents} (ആൺ {ledger.boys.length}, പെൺ {ledger.girls.length})
              </div>
            </div>

            <div className="flex items-end gap-8 pt-4">
              <div className="text-center min-w-[110px]">
                <div className="border-t border-slate-500 pt-1 font-bold">
                  {usthadName ? `ക്ലാസ് ഉസ്താദ് (${usthadName})` : "ക്ലാസ് ഉസ്താദ്"}
                </div>
              </div>
              <div className="text-center min-w-[110px]">
                <div className="border-t border-slate-500 pt-1 font-bold">സദർ ഉസ്താദ്</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : null;
}

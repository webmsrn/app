import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Calculator,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  X,
  Info,
} from "lucide-react";
import {
  Student,
  TarbiyahCycle,
  TarbiyahPublishCheckpoint,
  getLocalTodayYmd,
} from "../../types";
import {
  enumerateProgramDays,
  formatYmdShortMl,
} from "../../utils/tarbiyahCadence";

// ============================================================================
// 1. PUBLISH CONFIRM MODAL (Date Lock Confirmation)
// ============================================================================

interface PublishConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmPublish: (options: {
    lockDates: boolean;
    cutoffYmd: string;
    role: "parent" | "both";
  }) => void;
  onConfirmUnpublish: (options: { clearLocks: boolean }) => void;
  isCurrentlyPublished: boolean;
  cycle: TarbiyahCycle;
  standingsCount: number;
  themeDark?: boolean;
}

export function PublishConfirmModal({
  isOpen,
  onClose,
  onConfirmPublish,
  onConfirmUnpublish,
  isCurrentlyPublished,
  cycle,
  standingsCount,
  themeDark = false,
}: PublishConfirmModalProps) {
  const todayYmd = getLocalTodayYmd();
  const programDays = useMemo(
    () => enumerateProgramDays(cycle.startDate, cycle.endDate),
    [cycle.startDate, cycle.endDate]
  );
  const minProgramYmd = programDays[0]?.ymd || cycle.startDate || todayYmd;
  const maxProgramYmd = programDays[programDays.length - 1]?.ymd || cycle.endDate || todayYmd;

  const defaultCutoff = todayYmd > maxProgramYmd ? maxProgramYmd : todayYmd < minProgramYmd ? minProgramYmd : todayYmd;

  const [lockDates, setLockDates] = useState(true);
  const [cutoffYmd, setCutoffYmd] = useState(defaultCutoff);
  const [lockRole, setLockRole] = useState<"parent" | "both">("parent");
  const [clearLocksOnUnpublish, setClearLocksOnUnpublish] = useState(false);

  if (!isOpen) return null;

  const surfaceCls = themeDark
    ? "bg-slate-900 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";
  const inputCls = themeDark
    ? "bg-slate-950 border-slate-800 text-white"
    : "bg-slate-50 border-slate-200 text-slate-900";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150 ${surfaceCls}`}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isCurrentlyPublished
                  ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400"
                  : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
              }`}
            >
              {isCurrentlyPublished ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black">
                {isCurrentlyPublished ? "ഫലം പിൻവലിക്കുക" : "തർബിയ്യത്ത് ഫലപ്രഖ്യാപനം"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isCurrentlyPublished
                  ? "രക്ഷിതാക്കൾക്ക് ഫലം കാണുന്നത് താൽക്കാലികമായി മറയ്ക്കുന്നു"
                  : "ഫലം രക്ഷിതാക്കൾക്കായി പ്രസിദ്ധീകരിക്കുന്നു"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
          {!isCurrentlyPublished ? (
            <>
              {/* Overview summary */}
              <div
                className={`p-3.5 rounded-xl border space-y-2 ${
                  themeDark ? "bg-slate-950/60 border-slate-800" : "bg-emerald-50/50 border-emerald-100"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-600 dark:text-slate-400">വിലയിരുത്തപ്പെട്ട കുട്ടികൾ</span>
                  <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {standingsCount} കുട്ടികൾ
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-600 dark:text-slate-400">ടേം കാലാവധി</span>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatYmdShortMl(cycle.startDate || todayYmd)} – {formatYmdShortMl(cycle.endDate || todayYmd)}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                ഫലം പ്രസിദ്ധീകരിച്ചാൽ രക്ഷിതാക്കൾക്ക് കുട്ടിയുടെ തർബിയ്യത്ത് മാർക്കുകളും ക്ലാസ് റാങ്കും അവരുടെ പോർട്ടലിൽ
                തത്സമയം കാണാൻ സാധിക്കും.
              </p>

              {/* Date Lock Section */}
              <div
                className={`p-4 rounded-xl border space-y-3 ${
                  themeDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"
                }`}
              >
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={lockDates}
                    onChange={(e) => setLockDates(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <div>
                    <div className="font-extrabold text-xs sm:text-sm flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                      <span>മുൻ ദിവസങ്ങൾ Date Lock ചെയ്യുക (ശുപാർശ ചെയ്യുന്നു)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      ഫലം പ്രഖ്യാപിച്ച ശേഷം രക്ഷിതാക്കൾ മുൻ ദിവസങ്ങളിലെ ഉത്തരങ്ങൾ മാറ്റി മാർക്ക് തിരുത്തുന്നത് തടയുന്നു.
                    </p>
                  </div>
                </label>

                {lockDates && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        ഏത് തീയതി വരെയുള്ള ദിവസങ്ങൾ ലോക്ക് ചെയ്യണം?
                      </label>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                        <input
                          type="date"
                          value={cutoffYmd}
                          min={minProgramYmd}
                          max={maxProgramYmd}
                          onChange={(e) => setCutoffYmd(e.target.value)}
                          className={`flex-1 min-h-[44px] px-3 rounded-lg border text-xs font-mono tabular-nums ${inputCls}`}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {cutoffYmd ? `${formatYmdShortMl(cutoffYmd)} വരെയുള്ള എല്ലാ ദിവസങ്ങളും ലോക്ക് ചെയ്യപ്പെടും.` : ""}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        ആർക്കൊക്കെ തിരുത്തൽ തടയണം?
                      </label>
                      <select
                        value={lockRole}
                        onChange={(e) => setLockRole(e.target.value as "parent" | "both")}
                        className={`w-full min-h-[44px] px-3 rounded-lg border text-xs font-bold ${inputCls}`}
                      >
                        <option value="parent">രക്ഷിതാക്കൾക്ക് മാത്രം (Parents only - ശുപാർശ)</option>
                        <option value="both">രക്ഷിതാക്കൾക്കും അധ്യാപകർക്കും (Parents & Teachers)</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div
                className={`p-3.5 rounded-xl border flex items-start gap-2.5 ${
                  themeDark ? "bg-amber-950/40 border-amber-800/60" : "bg-amber-50 border-amber-200"
                }`}
              >
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  ഫലം പിൻവലിച്ചാൽ രക്ഷിതാക്കളുടെ പോർട്ടലിൽ കുട്ടിയുടെ റാങ്കും അധ്യാപകൻ നൽകിയ മാർക്കുകളും കാണില്ല.
                </p>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer select-none p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={clearLocksOnUnpublish}
                  onChange={(e) => setClearLocksOnUnpublish(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
                <div>
                  <span className="font-bold text-xs">നിലവിലുള്ള Date Lock ഒഴിവാക്കുക</span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    ഇത് തിരഞ്ഞെടുത്താൽ മുൻ തീയതികളിലെ ലോക്ക് ഒഴിവാക്കപ്പെടുകയും രക്ഷിതാക്കൾക്ക് വീണ്ടും എൻട്രി നടത്താൻ സാധിക്കുകയും ചെയ്യും.
                  </p>
                </div>
              </label>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold cursor-pointer ${
              themeDark ? "border-slate-700 text-slate-300 hover:bg-slate-800" : "border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            റദ്ദാക്കുക
          </button>
          {!isCurrentlyPublished ? (
            <button
              type="button"
              onClick={() => {
                onConfirmPublish({
                  lockDates,
                  cutoffYmd: cutoffYmd || defaultCutoff,
                  role: lockRole,
                });
                onClose();
              }}
              className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>ഫലം പബ്ലിഷ് ചെയ്യുക</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onConfirmUnpublish({ clearLocks: clearLocksOnUnpublish });
                onClose();
              }}
              className="min-h-[44px] px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <EyeOff className="w-4 h-4" />
              <span>ഫലം പിൻവലിക്കുക</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. CHECKPOINT CREATE MODAL (Date Between & Period Score)
// ============================================================================

interface CheckpointCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (options: {
    label: string;
    classLevel: string;
    fromDate: string;
    toDate: string;
    lockDates: boolean;
    lockRole: "parent" | "both";
  }) => void;
  cycle: TarbiyahCycle;
  classesList: string[];
  initialClassFilter: string;
  themeDark?: boolean;
}

export function CheckpointCreateModal({
  isOpen,
  onClose,
  onSave,
  cycle,
  classesList,
  initialClassFilter,
  themeDark = false,
}: CheckpointCreateModalProps) {
  const todayYmd = getLocalTodayYmd();
  const programDays = useMemo(
    () => enumerateProgramDays(cycle.startDate, cycle.endDate),
    [cycle.startDate, cycle.endDate]
  );
  const minProgramYmd = programDays[0]?.ymd || cycle.startDate || todayYmd;
  const maxProgramYmd = programDays[programDays.length - 1]?.ymd || cycle.endDate || todayYmd;

  const existingHistory = useMemo(
    () =>
      (cycle.publishHistory || [])
        .slice()
        .sort((a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime()),
    [cycle.publishHistory]
  );
  const lastCp = existingHistory.length > 0 ? existingHistory[existingHistory.length - 1] : null;

  const defaultFrom = lastCp?.toDate ? lastCp.toDate : minProgramYmd;
  const defaultTo = todayYmd > maxProgramYmd ? maxProgramYmd : todayYmd < minProgramYmd ? minProgramYmd : todayYmd;

  const [label, setLabel] = useState(
    `പിരീഡ് ${(cycle.publishHistory?.length || 0) + 1} (${formatYmdShortMl(defaultFrom)} – ${formatYmdShortMl(defaultTo)})`
  );
  const [classLevel, setClassLevel] = useState(initialClassFilter || "ALL");
  const [fromDate, setFromDate] = useState(defaultFrom);
  const [toDate, setToDate] = useState(defaultTo);
  const [lockDates, setLockDates] = useState(true);
  const [lockRole, setLockRole] = useState<"parent" | "both">("parent");

  if (!isOpen) return null;

  const surfaceCls = themeDark
    ? "bg-slate-900 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";
  const inputCls = themeDark
    ? "bg-slate-950 border-slate-800 text-white"
    : "bg-slate-50 border-slate-200 text-slate-900";

  const daysInPeriod = programDays.filter((d) => d.ymd >= fromDate && d.ymd <= toDate).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150 ${surfaceCls}`}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black">ഇടക്കാല ചെക്ക്പോയിന്റ് പ്രസിദ്ധീകരിക്കുക</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                നിശ്ചിത തീയതികൾക്കിടയിലെ (Date Between) മാർക്കുകൾ രേഖപ്പെടുത്തുന്നു
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
          {/* Checkpoint Name */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              ചെക്ക്പോയിന്റ് പേര് / വിവരണം
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="ഉദാ: ഒന്നാം ആഴ്ച ഫലം, പകുതി ടേം മൂല്യനിർണ്ണയം"
              className={`w-full min-h-[42px] px-3 rounded-xl border text-xs sm:text-sm ${inputCls}`}
            />
          </div>

          {/* Class Filter */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">ബാധകമായ ക്ലാസ്</label>
            <select
              value={classLevel}
              onChange={(e) => setClassLevel(e.target.value)}
              className={`w-full min-h-[42px] px-3 rounded-xl border text-xs font-bold ${inputCls}`}
            >
              <option value="ALL">എല്ലാ ക്ലാസുകളും (ALL Classes)</option>
              {classesList.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          {/* Date Range: From Date & To Date */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                തീയതി പരിധി (Date Between)
              </label>
              <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold tabular-nums">
                {daysInPeriod} ദിവസങ്ങൾ
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">ആരംഭ തീയതി (From Date)</span>
                <input
                  type="date"
                  value={fromDate}
                  min={minProgramYmd}
                  max={maxProgramYmd}
                  onChange={(e) => {
                    const nextF = e.target.value;
                    setFromDate(nextF);
                    if (nextF > toDate) setToDate(nextF);
                  }}
                  className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">അവസാന തീയതി (To Date)</span>
                <input
                  type="date"
                  value={toDate}
                  min={fromDate || minProgramYmd}
                  max={maxProgramYmd}
                  onChange={(e) => setToDate(e.target.value)}
                  className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                />
              </div>
            </div>
          </div>

          {/* Date Lock Checkbox */}
          <div
            className={`p-3.5 rounded-xl border space-y-3 ${
              themeDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"
            }`}
          >
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={lockDates}
                onChange={(e) => setLockDates(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
              />
              <div>
                <div className="font-bold text-xs flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  <span>അവസാന തീയതി ({formatYmdShortMl(toDate)}) വരെയുള്ള ദിവസങ്ങൾ Date Lock ചെയ്യുക</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  ചെക്ക്പോയിന്റ് പ്രസിദ്ധീകരിച്ചാൽ ഈ തീയതി വരെയുള്ള ദിവസങ്ങളിലെ മാർക്കുകൾ സുരക്ഷിതമായി സൂക്ഷിക്കപ്പെടും.
                </p>
              </div>
            </label>

            {lockDates && (
              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800">
                <select
                  value={lockRole}
                  onChange={(e) => setLockRole(e.target.value as "parent" | "both")}
                  className={`w-full min-h-[38px] px-3 rounded-lg border text-xs font-bold ${inputCls}`}
                >
                  <option value="parent">രക്ഷിതാക്കൾക്ക് മാത്രം ലോക്ക് ചെയ്യുക (Parent Lock)</option>
                  <option value="both">രക്ഷിതാക്കൾക്കും അധ്യാപകർക്കും ലോക്ക് ചെയ്യുക (Both Lock)</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold cursor-pointer ${
              themeDark ? "border-slate-700 text-slate-300 hover:bg-slate-800" : "border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            റദ്ദാക്കുക
          </button>
          <button
            type="button"
            onClick={() => {
              if (!label.trim()) return;
              onSave({
                label: label.trim(),
                classLevel,
                fromDate,
                toDate,
                lockDates,
                lockRole,
              });
              onClose();
            }}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>ചെക്ക്പോയിന്റ് സേവ് ചെയ്യുക</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. CHECKPOINT DETAIL MODAL (Score Breakdown Inspector)
// ============================================================================

interface CheckpointDetailModalProps {
  checkpoint: TarbiyahPublishCheckpoint | null;
  onClose: () => void;
  students: Student[];
  onApplyDateLock?: (cp: TarbiyahPublishCheckpoint) => void;
  themeDark?: boolean;
}

export function CheckpointDetailModal({
  checkpoint,
  onClose,
  students,
  onApplyDateLock,
  themeDark = false,
}: CheckpointDetailModalProps) {
  if (!checkpoint) return null;

  const surfaceCls = themeDark
    ? "bg-slate-900 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";

  const studentMap = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach((s) => map.set(s.id, s));
    return map;
  }, [students]);

  const rows = useMemo(() => {
    const list: Array<{
      studentId: string;
      studentName: string;
      classLevel: string;
      periodScore: number;
      periodMax: number;
      periodPct: number;
      totalScore: number;
      totalMax: number;
      totalPct: number;
    }> = [];

    const periodMap = checkpoint.periodTotals || {};
    const totalMap = checkpoint.studentTotals || {};

    Object.entries(totalMap).forEach(([sid, totals]) => {
      const st = studentMap.get(sid);
      const pSnap = periodMap[sid];
      const periodScore = pSnap ? pSnap.totalScore : totals.totalScore;
      const periodMax = pSnap ? Math.max(1, pSnap.maxTotalScore) : Math.max(1, totals.maxTotalScore);
      const periodPct = Math.min(100, Math.max(0, Math.round((periodScore / periodMax) * 100)));

      const totalScore = totals.totalScore;
      const totalMax = Math.max(1, totals.maxTotalScore);
      const totalPct = Math.min(100, Math.max(0, Math.round((totalScore / totalMax) * 100)));

      list.push({
        studentId: sid,
        studentName: st?.name || "വിദ്യാർത്ഥി",
        classLevel: st?.classLevel || checkpoint.classLevel,
        periodScore,
        periodMax,
        periodPct,
        totalScore,
        totalMax,
        totalPct,
      });
    });

    list.sort((a, b) => {
      if (b.totalPct !== a.totalPct) return b.totalPct - a.totalPct;
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return a.studentName.localeCompare(b.studentName);
    });
    return list;
  }, [checkpoint, studentMap]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div
        className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150 ${surfaceCls}`}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base sm:text-lg font-black">{checkpoint.label}</h3>
              {checkpoint.isDateLocked && (
                <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  <span>Date Lock</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              കാലയളവ്: {checkpoint.fromDate ? formatYmdShortMl(checkpoint.fromDate) : "—"} മുതൽ{" "}
              {checkpoint.toDate ? formatYmdShortMl(checkpoint.toDate) : "—"} വരെ · ക്ലാസ്: {checkpoint.classLevel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action bar if date lock not yet applied */}
        {!checkpoint.isDateLocked && onApplyDateLock && checkpoint.toDate && (
          <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/60 flex items-center justify-between gap-2 text-xs">
            <span className="text-amber-800 dark:text-amber-300">
              ഈ ചെക്ക്പോയിന്റിലെ ദിവസങ്ങൾ ഇതുവരെ Date Lock ചെയ്തിട്ടില്ല.
            </span>
            <button
              type="button"
              onClick={() => onApplyDateLock(checkpoint)}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>ഇപ്പോൾ Lock ചെയ്യുക</span>
            </button>
          </div>
        )}

        {/* Content Table */}
        <div className="p-4 sm:p-5 overflow-y-auto">
          {rows.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">ഈ ചെക്ക്പോയിന്റിൽ വിവരങ്ങൾ ലഭ്യമല്ല.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-xs">
                    <th className="py-2 pr-3">ക്രമം</th>
                    <th className="py-2 pr-3">വിദ്യാർത്ഥി</th>
                    <th className="py-2 pr-3 text-right">ഈ പിരീഡ് സ്കോർ</th>
                    <th className="py-2 pr-3 text-right">ഈ പിരീഡ് %</th>
                    <th className="py-2 pr-3 text-right">ആകെ സ്കോർ</th>
                    <th className="py-2 text-right">ആകെ %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                  {rows.map((row, idx) => (
                    <tr key={row.studentId}>
                      <td className="py-2.5 pr-3 font-mono text-slate-400">#{idx + 1}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold">{row.studentName}</div>
                        <div className="text-[11px] text-slate-500">{row.classLevel}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {row.periodScore}/{row.periodMax}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {row.periodPct}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-bold">
                        {row.totalScore}/{row.totalMax}
                      </td>
                      <td className="py-2.5 text-right font-mono font-black">{row.totalPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[40px] px-4 rounded-xl border text-xs font-bold cursor-pointer ${
              themeDark ? "border-slate-700 text-slate-300 hover:bg-slate-800" : "border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            അടയ്ക്കുക
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. CALCULATION AUDIT & FORMULA GUIDE MODAL
// ============================================================================

interface CalculationAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  cycle: TarbiyahCycle;
  themeDark?: boolean;
}

export function CalculationAuditModal({
  isOpen,
  onClose,
  cycle,
  themeDark = false,
}: CalculationAuditModalProps) {
  if (!isOpen) return null;

  const surfaceCls = themeDark
    ? "bg-slate-900 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";
  const cardCls = themeDark
    ? "bg-slate-950 border-slate-800 text-slate-200"
    : "bg-slate-50 border-slate-200 text-slate-800";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div
        className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150 ${surfaceCls}`}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black">മാർക്ക് കണക്കുകൂട്ടൽ ഓഡിറ്റ് ഗൈഡ്</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                തർബിയ്യത്ത് സ്കോർ, ശതമാനം, പിരീഡ് പോയിന്റ്, റാങ്ക് എന്നിവയുടെ സമവാക്യങ്ങൾ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
          {/* Section 1: Total score formula */}
          <div className={`p-4 rounded-xl border space-y-2 ${cardCls}`}>
            <h4 className="font-black text-sm flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>1. ആകെ തർബിയ്യത്ത് സ്കോറും ശതമാനവും (Total Score & Percentage)</span>
            </h4>
            <div className="font-mono bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
              ആകെ സ്കോർ = രക്ഷിതാവിന്റെ പോയിന്റ് + ഉസ്താദിന്റെ പോയിന്റ് + ബോണസ്
            </div>
            <div className="font-mono bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
              ശതമാനം (%) = Math.round((ആകെ സ്കോർ / പരമാവധി സാധ്യമായ സ്കോർ) × 100)
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <strong>കുട്ടിയുടെ സ്വന്തം കാർഡിൽ</strong> അവൻ സമർപ്പിച്ച (അവധിയില്ലാത്ത) ദിവസങ്ങളുടെ പരമാവധി മാർക്കാണ് കാണിക്കുന്നത്.
              എന്നാൽ <strong>റാങ്ക് പട്ടികയിലും ടീം സ്പിരിറ്റിലും</strong> എല്ലാവർക്കും പൊതുവായ <strong>Fair Cycle Max (Max Parent + Max Teacher)</strong> ആണ് ഉപയോഗിക്കുന്നത് —
              അതിനാൽ ക്ലാസ് ഫിൽട്ടർ മാറ്റുമ്പോഴോ കുറച്ച് ദിവസം മാത്രം എൻട്രി ചെയ്യുമ്പോഴോ അന്യായമായ മാറ്റം വരില്ല. അവധി ദിവസങ്ങളിലെ (Skipped Holidays)
              മാർക്കുകളും ഓഫ് ചെയ്ത ബോണസും ആകെ തുകയിൽ നിന്നും ഒഴിവാക്കപ്പെടും.
            </p>
          </div>

          {/* Section 2: Date Between Checkpoint */}
          <div className={`p-4 rounded-xl border space-y-2 ${cardCls}`}>
            <h4 className="font-black text-sm flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <Calendar className="w-4 h-4" />
              <span>2. തീയതി പരിധിയിലെ സ്കോർ (Date Between Period Score)</span>
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              സദർ ഉസ്താദ് നിശ്ചയിക്കുന്ന ആരംഭ തീയതിക്കും (From Date) അവസാന തീയതിക്കും (To Date, ഇന്നത്തെ തീയതിയിൽ പരിമിതപ്പെടുത്തിയത്) ഇടയിലുള്ള
              എല്ലാ ചോദ്യങ്ങളും ചെക്ക്പോയിന്റിൽ ഉൾപ്പെടുത്തുന്നു.
            </p>
            <ul className="list-disc list-inside space-y-1 text-xs text-slate-600 dark:text-slate-400">
              <li>ദൈനംദിന, ആഴ്ച, കസ്റ്റം ഇന്റർവൽ, മാസ, ടേം ചോദ്യങ്ങൾ എല്ലാം ഒരേപോലെ കണക്കാക്കുന്നു (വരാത്ത ഭാവി ദിവസങ്ങൾക്ക് പെനാൽറ്റി ഇല്ല).</li>
              <li>രക്ഷിതാവിന്റെയും അധ്യാപകന്റെയും പോയിന്റുകളും ഓണായ ബോണസും ഒന്നിച്ച് ചേർക്കുന്നു.</li>
              <li>പബ്ലിഷ് ചെയ്ത ശേഷം മാർക്ക് തിരുത്തിയാൽ (കൂട്ടിയാലും കുറച്ചാലും) ഏറ്റവും പുതിയ തത്സമയ സ്കോർ ഡെൽറ്റ കാണാം.</li>
            </ul>
          </div>

          {/* Section 3: Rank Stamping */}
          <div className={`p-4 rounded-xl border space-y-2 ${cardCls}`}>
            <h4 className="font-black text-sm flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>3. റാങ്ക് നിർണ്ണയവും ടൈ-ബ്രേക്കിംഗും (Ranks & Ties)</span>
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Fair Cycle Max അടിസ്ഥാനമാക്കി എല്ലാവരെയും ഒരേ അളവുകോലിലാണ് റാങ്ക് ചെയ്യുന്നത്:
            </p>
            <div className="font-mono bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
              മുൻഗണന 1: സ്കോർ ശതമാനം (Fair %) → മുൻഗണന 2: ആകെ മാർക്ക് → മുൻഗണന 3: പേരിന്റെ അക്ഷരമാലാക്രമം
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              തുല്യ മാർക്കുകൾ നേടുന്ന കുട്ടികൾക്ക് ഒരേ റാങ്ക് (#1, #1) ലഭിക്കുകയും, തുടർന്ന് അടുത്ത റാങ്കിലേക്ക് (#3)
              ക്രമമായി നീങ്ങുകയും ചെയ്യുന്ന സുതാര്യമായ രീതിയാണ് പിന്തുടരുന്നത്.
            </p>
          </div>

          {/* Section 4: Date Lock Protection */}
          <div className={`p-4 rounded-xl border space-y-2 ${cardCls}`}>
            <h4 className="font-black text-sm flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
              <Lock className="w-4 h-4" />
              <span>4. Date Lock സുരക്ഷാ പ്രവർത്തനം</span>
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              ഫലപ്രഖ്യാപനം നടത്തുമ്പോഴോ ചെക്ക്പോയിന്റ് പ്രസിദ്ധീകരിക്കുമ്പോഴോ Date Lock ഓൺ ചെയ്താൽ:
            </p>
            <ul className="list-disc list-inside space-y-1 text-xs text-slate-600 dark:text-slate-400">
              <li>ആ തീയതി വരെയുള്ള ദിവസങ്ങൾ രക്ഷിതാക്കളുടെ പോർട്ടലിൽ പൂർണ്ണമായി ലോക്ക് ആകും.</li>
              <li>രക്ഷിതാക്കൾക്ക് ചോദ്യങ്ങൾ വായിച്ചുനോക്കാമെങ്കിലും ഉത്തരം മാറ്റാനോ സബ്മിറ്റ് ചെയ്യാനോ സാധിക്കില്ല.</li>
              <li>ഇത് ഫലപ്രഖ്യാപനത്തിന് ശേഷമുള്ള മാർക്ക് മാറ്റങ്ങൾ തടയുകയും ഡാറ്റാ കൃത്യത ഉറപ്പാക്കുകയും ചെയ്യുന്നു.</li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            മനസ്സിലായി (Close)
          </button>
        </div>
      </div>
    </div>
  );
}

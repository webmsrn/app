import React, { useMemo, useState } from "react";
import { AlertTriangle, Archive, ArchiveRestore, Lock, RotateCcw, Trash2, Unlock, Wrench } from "lucide-react";
import {
  StudentPinSourceType,
  TarbiyahCadenceBucketKey,
  TarbiyahCadenceSchedule,
  TarbiyahCycle,
  TarbiyahDateLockScope,
  TarbiyahWeeklyRoleWindow,
  TarbiyahWeeklyWeekOverride,
  buildDefaultClasses1To12,
  getLocalTodayYmd,
} from "../../types";
import {
  computeDefaultWeekDatesForSlot,
  enumerateProgramDays,
  enumerateProgramWeeks,
  formatWeeklyWindowSummaryMl,
  getProgramDayDisplayLabel,
  getProgramWeekDisplayLabel,
  getQuestionCadence,
  getRoleWeeklyDefaultWindow,
  resolveWeekEffectiveWindow,
} from "../../utils/tarbiyahCadence";
import DateTimeDeadlineInput from "../DateTimeDeadlineInput";
import { validateTarbiyahCycleDeadlines } from "../../utils/tarbiyahValidation";
import CustomIntervalSlotsPanel, { SlotPrefixBar } from "./CustomIntervalSlotsPanel";
import { TarbiyahUiStyleSelector } from "./TarbiyahUiStyleSelector";

interface SadarSettingsTabProps {
  cycle: TarbiyahCycle;
  availableClasses: string[];
  onUpdateCycle: (updater: (prev: TarbiyahCycle) => TarbiyahCycle) => void;
  onArchiveToggle: (cycle: TarbiyahCycle) => void;
  onRequestDelete: (cycle: TarbiyahCycle) => void;
  onSyncStudentPinSource?: (src: StudentPinSourceType) => void | Promise<void>;
  focusedFieldId?: string | null;
  themeDark?: boolean;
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

export default function SadarSettingsTab({
  cycle,
  availableClasses,
  onUpdateCycle,
  onArchiveToggle,
  onRequestDelete,
  onSyncStudentPinSource,
  focusedFieldId = null,
  themeDark = false,
}: SadarSettingsTabProps) {
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteTyped, setDeleteTyped] = useState("");
  const [dayMonthFilter, setDayMonthFilter] = useState("ALL");
  const [lockCutoffYmdDraft, setLockCutoffYmdDraft] = useState<string>(
    () => cycle.cadenceSchedules?.daily?.dateLockCutoff?.untilYmd || ""
  );
  const [lockCutoffRole, setLockCutoffRole] = useState<TarbiyahDateLockScope>(
    () => cycle.cadenceSchedules?.daily?.dateLockCutoff?.role || "both"
  );

  const liveValidation = useMemo(() => validateTarbiyahCycleDeadlines(cycle), [cycle]);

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

  const focusCls = (id: string) =>
    focusedFieldId === id ? "ring-2 ring-rose-500 border-rose-500" : "";

  const normClasses = useMemo(
    () => buildDefaultClasses1To12(availableClasses),
    [availableClasses]
  );

  const weeklySched = cycle.cadenceSchedules?.weekly || {};
  const programDays = useMemo(
    () => enumerateProgramDays(cycle.startDate, cycle.endDate),
    [cycle.startDate, cycle.endDate]
  );
  const programMonths = useMemo(() => {
    const map = new Map<string, string>();
    programDays.forEach((d) => {
      if (!map.has(d.monthKey)) map.set(d.monthKey, d.monthLabelMl);
    });
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [programDays]);
  const programWeeks = useMemo(
    () => enumerateProgramWeeks(cycle.startDate, cycle.endDate),
    [cycle.startDate, cycle.endDate]
  );

  const cadenceFlags = useMemo(() => {
    const activeQs = (cycle.questions || []).filter((q) => q && q.enabled !== false);
    let hasDailyParent = false;
    let hasDailyTeacher = false;
    let hasWeeklyParent = false;
    let hasWeeklyTeacher = false;
    activeQs.forEach((q) => {
      const cad = getQuestionCadence(q);
      if (cad === "daily") {
        if (q.target === "parent" || q.target === "both") hasDailyParent = true;
        if (q.target === "teacher" || q.target === "both") hasDailyTeacher = true;
      } else if (cad === "weekly") {
        if (q.target === "parent" || q.target === "both") hasWeeklyParent = true;
        if (q.target === "teacher" || q.target === "both") hasWeeklyTeacher = true;
      }
    });
    return {
      hasDailyParent,
      hasDailyTeacher,
      hasAnyDaily: hasDailyParent || hasDailyTeacher,
      hasWeeklyParent,
      hasWeeklyTeacher,
      hasWeekly: hasWeeklyParent || hasWeeklyTeacher,
    };
  }, [cycle.questions]);

  const isAllClasses = !cycle.applicableClasses || cycle.applicableClasses === "ALL" || cycle.applicableClasses.length === 0;

  const toggleApplicableClass = (cls: string) => {
    onUpdateCycle((prev) => {
      const current = Array.isArray(prev.applicableClasses) ? prev.applicableClasses : [];
      const next = current.includes(cls) ? current.filter((c) => c !== cls) : [...current, cls];
      return {
        ...prev,
        applicableClasses: next.length === 0 ? "ALL" : next,
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const updateCadenceSched = (
    cadence: TarbiyahCadenceBucketKey,
    patch: Partial<TarbiyahCadenceSchedule>
  ) => {
    onUpdateCycle((prev) => {
      const nextDaily: TarbiyahCadenceSchedule = {
        ...(prev.cadenceSchedules?.daily || {}),
        ...(cadence === "daily" ? patch : {}),
      };
      const nextSched = {
        ...(prev.cadenceSchedules || {}),
        [cadence]: {
          ...(prev.cadenceSchedules?.[cadence] || {}),
          ...patch,
        },
      };
      const effParentStart =
        nextDaily.parentDailyStartTime !== undefined
          ? nextDaily.parentDailyStartTime
          : nextDaily.dailyStartTime ?? prev.dailyTimeWindow?.startTime ?? "";
      const effParentEnd =
        nextDaily.parentDailyEndTime !== undefined
          ? nextDaily.parentDailyEndTime
          : nextDaily.dailyEndTime ?? prev.dailyTimeWindow?.endTime ?? "";
      return {
        ...prev,
        cadenceSchedules: nextSched,
        ...(cadence === "daily"
          ? {
              dailyTimeWindow: {
                enabled: Boolean(effParentStart && effParentEnd),
                startTime: effParentStart,
                endTime: effParentEnd,
              },
            }
          : {}),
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

  const dailySched = cycle.cadenceSchedules?.daily || {};
  const termSched = cycle.cadenceSchedules?.term || {};
  const lockedDatesMap = dailySched.lockedDates || {};
  const lockedDateCount = Object.keys(lockedDatesMap).length;
  const programStartYmd = programDays[0]?.ymd || "";
  const programEndYmd = programDays[programDays.length - 1]?.ymd || "";
  const todayYmd = getLocalTodayYmd();
  const effectiveCutoffYmd = useMemo(() => {
    const raw = lockCutoffYmdDraft || dailySched.dateLockCutoff?.untilYmd || todayYmd;
    if (!programStartYmd || !programEndYmd) return raw;
    if (raw < programStartYmd) return programStartYmd;
    if (raw > programEndYmd) return programEndYmd;
    return raw;
  }, [lockCutoffYmdDraft, dailySched.dateLockCutoff?.untilYmd, todayYmd, programStartYmd, programEndYmd]);

  const setDateLockScope = (ymd: string, scope: TarbiyahDateLockScope | "") => {
    onUpdateCycle((prev) => {
      const prevDaily = prev.cadenceSchedules?.daily || {};
      const nextLocked: Record<string, TarbiyahDateLockScope> = { ...(prevDaily.lockedDates || {}) };
      if (!scope) {
        delete nextLocked[ymd];
      } else {
        nextLocked[ymd] = scope;
      }
      return {
        ...prev,
        cadenceSchedules: {
          ...(prev.cadenceSchedules || {}),
          daily: {
            ...prevDaily,
            lockedDates: nextLocked,
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const applyDateLockCutoff = (untilYmd: string, role: TarbiyahDateLockScope) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(untilYmd)) return;
    onUpdateCycle((prev) => {
      const prevDaily = prev.cadenceSchedules?.daily || {};
      const nextLocked: Record<string, TarbiyahDateLockScope> = { ...(prevDaily.lockedDates || {}) };
      programDays.forEach((d) => {
        if (d.ymd <= untilYmd) {
          nextLocked[d.ymd] = role;
        }
      });
      return {
        ...prev,
        cadenceSchedules: {
          ...(prev.cadenceSchedules || {}),
          daily: {
            ...prevDaily,
            lockedDates: nextLocked,
            dateLockCutoff: { untilYmd, role },
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const clearAllDateLocks = () => {
    onUpdateCycle((prev) => {
      const prevDaily = { ...(prev.cadenceSchedules?.daily || {}) };
      delete prevDaily.dateLockCutoff;
      prevDaily.lockedDates = {};
      return {
        ...prev,
        cadenceSchedules: {
          ...(prev.cadenceSchedules || {}),
          daily: prevDaily,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const renderDateLockCutoffBar = () => {
    if (programDays.length === 0) return null;
    return (
      <div className={`p-3 rounded-xl border space-y-2.5 ${surfaceCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-black">
            <Lock className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>തീയതി ലോക്ക് നിയന്ത്രണം (എൻട്രി തടയാൻ)</span>
          </div>
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
            {lockedDateCount > 0 ? `ലോക്ക് ചെയ്തത്: ${lockedDateCount} ദിവസം` : "നിലവിൽ തീയതികളൊന്നും ലോക്ക് ചെയ്തിട്ടില്ല"}
          </span>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          അവധി പോലെ മാർക്ക്/ടോട്ടൽ ഒഴിവാക്കില്ല; ലോക്ക് ചെയ്ത തീയതികളിൽ പഴയതോ പുതിയതോ ആയ എൻട്രിയും തിരുത്തലും മാത്രം തടയും.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <div className="sm:col-span-4 space-y-1">
            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400">
              ഈ തീയതി വരെയുള്ള ദിവസങ്ങൾ
            </label>
            <input
              type="date"
              value={effectiveCutoffYmd}
              min={programStartYmd}
              max={programEndYmd}
              onChange={(e) => setLockCutoffYmdDraft(e.target.value)}
              className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-mono font-bold tabular-nums ${inputCls}`}
            />
          </div>
          <div className="sm:col-span-3 space-y-1">
            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400">
              ആർക്ക് ലോക്ക്?
            </label>
            <select
              value={lockCutoffRole}
              onChange={(e) => setLockCutoffRole(e.target.value as TarbiyahDateLockScope)}
              className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
            >
              <option value="both">രക്ഷിതാവും ഉസ്താദും</option>
              <option value="parent">രക്ഷിതാവ് മാത്രം</option>
              <option value="teacher">ഉസ്താദ് മാത്രം</option>
            </select>
          </div>
          <div className="sm:col-span-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyDateLockCutoff(effectiveCutoffYmd, lockCutoffRole)}
              className="flex-1 min-h-[40px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>ഈ തീയതി വരെ ലോക്ക് ചെയ്യുക</span>
            </button>
            {lockedDateCount > 0 && (
              <button
                type="button"
                onClick={clearAllDateLocks}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Unlock className="w-3.5 h-3.5 shrink-0" />
                <span>എല്ലാം തുറക്കുക</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. Basic Info, Applicable Classes & Parent Portal Visibility */}
      <div className={`p-5 rounded-2xl border space-y-4 ${surfaceCls}`}>
        <h3 className="text-base font-black">1. ടേം വിവരങ്ങൾ, ക്ലാസുകൾ & പാരന്റ് പോർട്ടൽ ദൃശ്യത</h3>

        <div id="tarbiyah-field-title" className={`grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl p-1 -m-1 transition ${focusCls("tarbiyah-field-title")}`}>
          <div className="space-y-1">
            <label className="block text-xs font-bold">ടേമിന്റെ പേര്</label>
            <input
              type="text"
              value={cycle.title}
              onChange={(e) =>
                onUpdateCycle((prev) => ({ ...prev, title: e.target.value, updatedAt: new Date().toISOString() }))
              }
              className={`w-full min-h-[44px] px-3 rounded-xl border text-sm font-bold ${inputCls}`}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-bold">അധ്യയന വർഷം</label>
            <input
              type="text"
              value={cycle.academicYear}
              onChange={(e) =>
                onUpdateCycle((prev) => ({ ...prev, academicYear: e.target.value, updatedAt: new Date().toISOString() }))
              }
              className={`w-full min-h-[44px] px-3 rounded-xl border text-sm font-mono font-bold ${inputCls}`}
            />
          </div>
        </div>
        {renderInlineFieldErrors(["title"], "tarbiyah-field-title")}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold">ബാധകമായ ക്ലാസുകൾ</label>
            <button
              type="button"
              onClick={() =>
                onUpdateCycle((prev) => ({
                  ...prev,
                  applicableClasses: isAllClasses ? [normClasses[0] || "Class 1"] : "ALL",
                  updatedAt: new Date().toISOString(),
                }))
              }
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                isAllClasses ? "bg-emerald-600 text-white border-emerald-500" : "border-slate-300 dark:border-slate-700"
              }`}
            >
              {isAllClasses ? "✓ എല്ലാ ക്ലാസുകളും" : "തിരഞ്ഞെടുത്ത ക്ലാസുകൾ"}
            </button>
          </div>
          {!isAllClasses && (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {normClasses.map((cls) => {
                const active = Array.isArray(cycle.applicableClasses) && cycle.applicableClasses.includes(cls);
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => toggleApplicableClass(cls)}
                    className={`min-h-[44px] px-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      active
                        ? "bg-emerald-600 text-white border-emerald-500"
                        : themeDark
                          ? "bg-slate-950 border-slate-800 text-slate-300"
                          : "bg-slate-50 border-slate-200 text-slate-700"
                    }`}
                  >
                    {cls}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div
          id="tarbiyah-field-portalVisibility"
          className={`space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 rounded-xl transition ${focusCls("tarbiyah-field-portalVisibility")}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-bold">രക്ഷിതാക്കളുടെ പോർട്ടലിൽ ദൃശ്യമാകുന്നത്</label>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              പ്രോഗ്രാം തീയതികൾ അനുസരിച്ച് സ്വയം നിയന്ത്രിക്കും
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
                onClick={() =>
                  onUpdateCycle((prev) => ({
                    ...prev,
                    portalVisibility: {
                      mode: m.id as "immediate" | "hidden",
                    },
                    updatedAt: new Date().toISOString(),
                  }))
                }
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                  (cycle.portalVisibility?.mode || "immediate") === m.id
                    ? "bg-emerald-600 text-white border-emerald-500"
                    : themeDark
                      ? "bg-slate-950 border-slate-800 text-slate-300"
                      : "bg-slate-50 border-slate-200 text-slate-700"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            താഴെ നൽകിയ പ്രോഗ്രാം ആരംഭ തീയതി ഭാവിയിലാണെങ്കിൽ, ആ സമയം എത്തുന്നത് വരെ രക്ഷിതാക്കൾക്ക് സ്വയം കൗണ്ട്ഡൗൺ കാണിക്കും.
          </p>

          {cycle.portalVisibility?.mode === "scheduled" && (
            <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-900 dark:text-amber-300">
                ഈ ടേമിൽ പഴയ പ്രത്യേക പോർട്ടൽ സമയം നൽകിയിട്ടുണ്ട്. പ്രോഗ്രാം തീയതിയിലേക്ക് ഏകീകരിക്കാം.
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateCycle((prev) => ({
                    ...prev,
                    portalVisibility: { mode: "immediate" },
                    updatedAt: new Date().toISOString(),
                  }))
                }
                className="min-h-[36px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer"
              >
                പ്രോഗ്രാം തീയതിയിലേക്ക് ഏകീകരിക്കുക
              </button>
            </div>
          )}

          {renderInlineFieldErrors(["portalVisibility"], "tarbiyah-field-portalVisibility")}
        </div>

        <TarbiyahUiStyleSelector
          value={cycle.uiStyle === "gamified" ? "gamified" : "classic"}
          onChange={(nextStyle) =>
            onUpdateCycle((prev) => ({
              ...prev,
              uiStyle: nextStyle,
              updatedAt: new Date().toISOString(),
            }))
          }
          themeDark={themeDark}
        />
      </div>

      {/* 2. Program Dates, Role Daily Defaults & Skip Dates/Weeks */}
      <div className={`p-5 rounded-2xl border space-y-4 ${surfaceCls}`}>
        <h3 className="text-base font-black">2. സമയക്രമവും അവധി / ആഴ്ച ഒഴിവാക്കലും</h3>

        <div
          id="tarbiyah-field-programDates"
          className={`space-y-3 rounded-xl transition ${focusCls("tarbiyah-field-programDates")}`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DateTimeDeadlineInput
              label="പ്രോഗ്രാം ആരംഭ തീയതി"
              value={cycle.startDate}
              onChange={(v) =>
                onUpdateCycle((prev) => {
                  const { startDate: _dStart, ...restDaily } = prev.cadenceSchedules?.daily || {};
                  const { startDate: _wStart, ...restWeekly } = prev.cadenceSchedules?.weekly || {};
                  return {
                    ...prev,
                    startDate: v,
                    parentStartDate: v,
                    teacherStartDate: v,
                    cadenceSchedules: {
                      ...(prev.cadenceSchedules || {}),
                      ...(prev.cadenceSchedules?.daily ? { daily: restDaily } : {}),
                      ...(prev.cadenceSchedules?.weekly ? { weekly: restWeekly } : {}),
                      term: { ...(prev.cadenceSchedules?.term || {}), startDate: v },
                    },
                    updatedAt: new Date().toISOString(),
                  };
                })
              }
              defaultTime="00:00"
              isDark={themeDark}
            />
            <DateTimeDeadlineInput
              label="പ്രോഗ്രാം അവസാന തീയതി"
              value={cycle.endDate}
              onChange={(v) =>
                onUpdateCycle((prev) => {
                  const { endDate: _dEnd, ...restDaily } = prev.cadenceSchedules?.daily || {};
                  const { endDate: _wEnd, ...restWeekly } = prev.cadenceSchedules?.weekly || {};
                  return {
                    ...prev,
                    endDate: v,
                    parentDeadline: v,
                    teacherDeadline: v,
                    cadenceSchedules: {
                      ...(prev.cadenceSchedules || {}),
                      ...(prev.cadenceSchedules?.daily ? { daily: restDaily } : {}),
                      ...(prev.cadenceSchedules?.weekly ? { weekly: restWeekly } : {}),
                      term: { ...(prev.cadenceSchedules?.term || {}), endDate: v },
                    },
                    updatedAt: new Date().toISOString(),
                  };
                })
              }
              defaultTime="23:59"
              isDark={themeDark}
            />
          </div>
          {renderInlineFieldErrors(["programDates"], "tarbiyah-field-programDates")}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              onUpdateCycle((prev) => ({
                ...prev,
                isParentWindowOpen: !prev.isParentWindowOpen,
                updatedAt: new Date().toISOString(),
              }))
            }
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-extrabold cursor-pointer ${
              cycle.isParentWindowOpen
                ? "bg-emerald-600 text-white border-emerald-500"
                : "bg-rose-600 text-white border-rose-500"
            }`}
          >
            {cycle.isParentWindowOpen ? "രക്ഷിതാക്കളുടെ വിൻഡോ: തുറന്നത്" : "രക്ഷിതാക്കളുടെ വിൻഡോ: ക്ലോസ്ഡ്"}
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateCycle((prev) => ({
                ...prev,
                isTeacherWindowOpen: !prev.isTeacherWindowOpen,
                updatedAt: new Date().toISOString(),
              }))
            }
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-extrabold cursor-pointer ${
              cycle.isTeacherWindowOpen
                ? "bg-emerald-600 text-white border-emerald-500"
                : "bg-rose-600 text-white border-rose-500"
            }`}
          >
            {cycle.isTeacherWindowOpen ? "ഉസ്താദുമാരുടെ വിൻഡോ: തുറന്നത്" : "ഉസ്താദുമാരുടെ വിൻഡോ: ക്ലോസ്ഡ്"}
          </button>
        </div>

        {/* Daily Role Default Timing & Dated Day Cards (only if Daily questions exist) */}
        {cadenceFlags.hasAnyDaily && (
          <div className={`p-3.5 rounded-2xl border space-y-3 ${inputCls}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-black">പ്രതിദിന സമയവും ദിവസ കാർഡുകളും</span>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={dailySched.enabled !== false}
                  onChange={(e) => updateCadenceSched("daily", { enabled: e.target.checked })}
                  className="w-4 h-4 accent-emerald-600"
                />
                <span>സജീവം</span>
              </label>
            </div>

            <div
              className={`grid grid-cols-1 ${
                cadenceFlags.hasDailyParent && cadenceFlags.hasDailyTeacher ? "sm:grid-cols-2" : ""
              } gap-3`}
            >
              {cadenceFlags.hasDailyParent && (
                <div
                  id="tarbiyah-field-parentDailyTime"
                  className={`space-y-1.5 rounded-xl p-2 border border-transparent transition ${focusCls("tarbiyah-field-parentDailyTime")}`}
                >
                  <label className="block text-[11px] font-bold">രക്ഷിതാവിന്റെ പ്രതിദിന ഡിഫോൾട്ട് സമയം</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="time"
                      value={dailySched.parentDailyStartTime ?? dailySched.dailyStartTime ?? ""}
                      onChange={(e) =>
                        updateCadenceSched("daily", {
                          parentDailyStartTime: e.target.value,
                          dailyStartTime: e.target.value,
                        })
                      }
                      className={`w-full min-h-[44px] px-2.5 rounded-xl border text-xs font-mono font-bold ${surfaceCls}`}
                    />
                    <input
                      type="time"
                      value={dailySched.parentDailyEndTime ?? dailySched.dailyEndTime ?? ""}
                      onChange={(e) =>
                        updateCadenceSched("daily", {
                          parentDailyEndTime: e.target.value,
                          dailyEndTime: e.target.value,
                        })
                      }
                      className={`w-full min-h-[44px] px-2.5 rounded-xl border text-xs font-mono font-bold ${surfaceCls}`}
                    />
                  </div>
                  {renderInlineFieldErrors(["parentDailyTime"], "tarbiyah-field-parentDailyTime")}
                </div>
              )}

              {cadenceFlags.hasDailyTeacher && (
                <div
                  id="tarbiyah-field-teacherDailyTime"
                  className={`space-y-1.5 rounded-xl p-2 border border-transparent transition ${focusCls("tarbiyah-field-teacherDailyTime")}`}
                >
                  <label className="block text-[11px] font-bold">ഉസ്താദിന്റെ പ്രതിദിന ഡിഫോൾട്ട് സമയം</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="time"
                      value={dailySched.teacherDailyStartTime ?? dailySched.dailyStartTime ?? ""}
                      onChange={(e) =>
                        updateCadenceSched("daily", {
                          teacherDailyStartTime: e.target.value,
                        })
                      }
                      className={`w-full min-h-[44px] px-2.5 rounded-xl border text-xs font-mono font-bold ${surfaceCls}`}
                    />
                    <input
                      type="time"
                      value={dailySched.teacherDailyEndTime ?? dailySched.dailyEndTime ?? ""}
                      onChange={(e) =>
                        updateCadenceSched("daily", {
                          teacherDailyEndTime: e.target.value,
                        })
                      }
                      className={`w-full min-h-[44px] px-2.5 rounded-xl border text-xs font-mono font-bold ${surfaceCls}`}
                    />
                  </div>
                  {renderInlineFieldErrors(["teacherDailyTime"], "tarbiyah-field-teacherDailyTime")}
                </div>
              )}
            </div>

            {programDays.length > 0 && (() => {
              const skippedDays = dailySched.skippedDates || [];
              const activeDays = programDays.filter((d) => !skippedDays.includes(d.ymd));
              const visibleDays =
                dayMonthFilter === "ALL"
                  ? activeDays
                  : activeDays.filter((d) => d.monthKey === dayMonthFilter);
              const removedDays = programDays.filter((d) => skippedDays.includes(d.ymd));
              return (
                <div
                  id="tarbiyah-field-dailySkippedDates"
                  className={`space-y-2 pt-1 rounded-xl transition ${focusCls("tarbiyah-field-dailySkippedDates")}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-bold tabular-nums">
                      സജീവ ദിവസ കാർഡുകൾ ({activeDays.length} / {programDays.length})
                      <span className="text-slate-500 dark:text-slate-400 font-medium ml-2">
                        · അവധി ദിവസങ്ങൾ Delete ചെയ്യാം
                      </span>
                    </div>
                    {programMonths.length > 1 && (
                      <select
                        value={dayMonthFilter}
                        onChange={(e) => setDayMonthFilter(e.target.value)}
                        aria-label="മാസം തിരഞ്ഞെടുക്കുക"
                        className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-bold ${surfaceCls}`}
                      >
                        <option value="ALL">എല്ലാ മാസങ്ങളും ({activeDays.length})</option>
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
                    currentPrefix={dailySched.slotPrefixMl || ""}
                    defaultPrefix="ദിവസം"
                    presets={["ദിവസം", "Task", "Day"]}
                    onChangePrefix={(val) => updateCadenceSched("daily", { slotPrefixMl: val })}
                    surfaceCls={surfaceCls}
                    inputCls={surfaceCls}
                  />

                  {renderDateLockCutoffBar()}

                  {activeDays.length === 0 ? (
                    <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                      എല്ലാ ദിവസങ്ങളും ഒഴിവാക്കിയിരിക്കുന്നു. താഴെ നിന്ന് ആവശ്യമുള്ള ദിവസങ്ങൾ തിരിച്ചെടുക്കാം.
                    </div>
                  ) : visibleDays.length === 0 ? (
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500">
                      ഈ മാസത്തിൽ സജീവ ദിവസങ്ങളൊന്നും ബാക്കിയില്ല.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-72 overflow-y-auto pr-1">
                      {visibleDays.map((d) => {
                        const dispLbl = getProgramDayDisplayLabel(cycle, d);
                        const dayLockScope = lockedDatesMap[d.ymd] || "";
                        return (
                        <div
                          key={d.ymd}
                          className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                            dayLockScope
                              ? themeDark
                                ? "bg-rose-950/25 border-rose-800/80 text-white"
                                : "bg-rose-50/50 border-rose-200 text-slate-900"
                              : surfaceCls
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-black truncate tabular-nums flex items-center gap-1">
                              {dayLockScope && <Lock className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />}
                              <span className="truncate">{dispLbl}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                              {d.dateLabel} · {d.weekdayMl}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <select
                              value={dayLockScope}
                              onChange={(e) => setDateLockScope(d.ymd, e.target.value as TarbiyahDateLockScope | "")}
                              aria-label={`${dispLbl} (${d.dateLabel}) തീയതി ലോക്ക്`}
                              className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                                dayLockScope
                                  ? "border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300"
                                  : inputCls
                              }`}
                            >
                              <option value="">തുറന്നു</option>
                              <option value="both">ഇരുവരും ലോക്ക്</option>
                              <option value="parent">രക്ഷിതാവ് ലോക്ക്</option>
                              <option value="teacher">ഉസ്താദ് ലോക്ക്</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                updateCadenceSched("daily", {
                                  skippedDates: [...skippedDays, d.ymd].sort(),
                                })
                              }
                              title={`${d.labelMl} (${d.dateLabel}) അവധിയായി ഒഴിവാക്കുക`}
                              aria-label={`${d.labelMl} (${d.dateLabel}) നീക്കം ചെയ്യുക`}
                              className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer shrink-0 transition"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  )}

                  {removedDays.length > 0 && (
                    <div className="pt-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                          ഒഴിവാക്കിയ ദിവസങ്ങൾ ({removedDays.length}) · ടാപ്പ് ചെയ്ത് തിരിച്ചെടുക്കാം:
                        </span>
                        {removedDays.length > 1 && (
                          <button
                            type="button"
                            onClick={() => updateCadenceSched("daily", { skippedDates: [] })}
                            className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 underline cursor-pointer"
                          >
                            എല്ലാം തിരിച്ചെടുക്കുക
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                        {removedDays.map((d) => (
                          <button
                            key={d.ymd}
                            type="button"
                            onClick={() =>
                              updateCadenceSched("daily", {
                                skippedDates: skippedDays.filter((x) => x !== d.ymd),
                              })
                            }
                            className="min-h-[36px] px-2.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5 cursor-pointer tabular-nums"
                          >
                            <RotateCcw className="w-3 h-3 shrink-0" />
                            <span>{d.labelMl} ({d.dateLabel})</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {renderInlineFieldErrors(["dailySkippedDates"], "tarbiyah-field-dailySkippedDates")}
                </div>
              );
            })()}
          </div>
        )}

        {/* Standalone Date Lock Cutoff Controls when term has no Daily questions */}
        {!cadenceFlags.hasAnyDaily && programDays.length > 0 && (
          <div className={`p-3.5 rounded-2xl border ${inputCls}`}>
            {renderDateLockCutoffBar()}
          </div>
        )}

        {/* Weekly Cadence + Role Defaults + Dated Week Cards (only if Weekly questions exist) */}
        {cadenceFlags.hasWeekly && (() => {
          const parentDef = getRoleWeeklyDefaultWindow(cycle, "parent");
          const teacherDef = getRoleWeeklyDefaultWindow(cycle, "teacher");

          const patchRoleDefault = (
            role: "parent" | "teacher",
            patch: Partial<TarbiyahWeeklyRoleWindow>
          ) => {
            const cur = role === "parent" ? parentDef : teacherDef;
            const merged: TarbiyahWeeklyRoleWindow = {
              startDay: patch.startDay !== undefined ? patch.startDay : cur.startDay,
              endDay: patch.endDay !== undefined ? patch.endDay : cur.endDay,
              ...(patch.startTime !== undefined
                ? patch.startTime
                  ? { startTime: patch.startTime }
                  : {}
                : cur.startTime
                  ? { startTime: cur.startTime }
                  : {}),
              ...(patch.endTime !== undefined
                ? patch.endTime
                  ? { endTime: patch.endTime }
                  : {}
                : cur.endTime
                  ? { endTime: cur.endTime }
                  : {}),
            };
            updateCadenceSched("weekly", {
              ...(role === "parent" ? { parentWeeklyWindow: merged } : { teacherWeeklyWindow: merged }),
              weeklyStartDay: role === "parent" ? merged.startDay : weeklySched.weeklyStartDay ?? merged.startDay,
              weeklyEndDay: role === "parent" ? merged.endDay : weeklySched.weeklyEndDay ?? merged.endDay,
            });
          };

          const updateWeekRoleOv = (
            weekKey: string,
            role: "parent" | "teacher",
            patch: Partial<TarbiyahWeeklyWeekOverride>
          ) => {
            const curOverrides = { ...(weeklySched.weekOverrides || {}) };
            const curWk = curOverrides[weekKey] || {};
            const curRole = curWk[role] || {};
            const rawNext = { ...curRole, ...patch };
            const cleanNext: TarbiyahWeeklyWeekOverride = {};
            if (rawNext.startYmd) cleanNext.startYmd = rawNext.startYmd;
            if (rawNext.endYmd) cleanNext.endYmd = rawNext.endYmd;
            if (rawNext.startDay !== undefined) cleanNext.startDay = rawNext.startDay;
            if (rawNext.endDay !== undefined) cleanNext.endDay = rawNext.endDay;
            if (rawNext.startTime !== undefined) cleanNext.startTime = rawNext.startTime;
            if (rawNext.endTime !== undefined) cleanNext.endTime = rawNext.endTime;
            curOverrides[weekKey] = {
              ...curWk,
              [role]: cleanNext,
            };
            updateCadenceSched("weekly", { weekOverrides: curOverrides });
          };

          const resetWeekOv = (weekKey: string) => {
            const curOverrides = { ...(weeklySched.weekOverrides || {}) };
            delete curOverrides[weekKey];
            updateCadenceSched("weekly", { weekOverrides: curOverrides });
          };

          return (
            <div className={`p-3.5 rounded-2xl border space-y-3 ${inputCls}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-black">ആഴ്ചതോറുമുള്ള സമയക്രമവും ആഴ്ച കാർഡുകളും</span>
                <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={weeklySched.enabled !== false}
                    onChange={(e) => updateCadenceSched("weekly", { enabled: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>സജീവം</span>
                </label>
              </div>

              <div
                className={`grid grid-cols-1 ${
                  cadenceFlags.hasWeeklyParent && cadenceFlags.hasWeeklyTeacher ? "sm:grid-cols-2" : ""
                } gap-3`}
              >
                {cadenceFlags.hasWeeklyParent && (
                  <div
                    id="tarbiyah-field-parentWeeklyDefault"
                    className={`p-3 rounded-2xl border space-y-2 transition ${surfaceCls} ${focusCls("tarbiyah-field-parentWeeklyDefault")}`}
                  >
                    <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-400">
                      രക്ഷിതാവിന്റെ ആഴ്ച ഡിഫോൾട്ട്
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold mb-1">തുടങ്ങുന്ന ദിവസം</label>
                        <select
                          value={parentDef.startDay}
                          onChange={(e) => patchRoleDefault("parent", { startDay: Number(e.target.value) })}
                          className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
                        >
                          {WEEKDAYS.map((d) => (
                            <option key={d.val} value={d.val}>{d.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold mb-1">അവസാനിക്കുന്ന ദിവസം</label>
                        <select
                          value={parentDef.endDay}
                          onChange={(e) => patchRoleDefault("parent", { endDay: Number(e.target.value) })}
                          className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
                        >
                          {WEEKDAYS.map((d) => (
                            <option key={d.val} value={d.val}>{d.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold mb-1">സമയം മുതൽ (ഓപ്ഷണൽ)</label>
                        <input
                          type="time"
                          value={parentDef.startTime || ""}
                          onChange={(e) => patchRoleDefault("parent", { startTime: e.target.value })}
                          className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold mb-1">സമയം വരെ (ഓപ്ഷണൽ)</label>
                        <input
                          type="time"
                          value={parentDef.endTime || ""}
                          onChange={(e) => patchRoleDefault("parent", { endTime: e.target.value })}
                          className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                        />
                      </div>
                    </div>
                    {renderInlineFieldErrors(["parentWeeklyDefault"], "tarbiyah-field-parentWeeklyDefault")}
                  </div>
                )}

                {cadenceFlags.hasWeeklyTeacher && (
                  <div
                    id="tarbiyah-field-teacherWeeklyDefault"
                    className={`p-3 rounded-2xl border space-y-2 transition ${surfaceCls} ${focusCls("tarbiyah-field-teacherWeeklyDefault")}`}
                  >
                    <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-400">
                      ഉസ്താദിന്റെ ആഴ്ച ഡിഫോൾട്ട്
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold mb-1">തുടങ്ങുന്ന ദിവസം</label>
                        <select
                          value={teacherDef.startDay}
                          onChange={(e) => patchRoleDefault("teacher", { startDay: Number(e.target.value) })}
                          className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
                        >
                          {WEEKDAYS.map((d) => (
                            <option key={d.val} value={d.val}>{d.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold mb-1">അവസാനിക്കുന്ന ദിവസം</label>
                        <select
                          value={teacherDef.endDay}
                          onChange={(e) => patchRoleDefault("teacher", { endDay: Number(e.target.value) })}
                          className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-bold ${inputCls}`}
                        >
                          {WEEKDAYS.map((d) => (
                            <option key={d.val} value={d.val}>{d.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold mb-1">സമയം മുതൽ (ഓപ്ഷണൽ)</label>
                        <input
                          type="time"
                          value={teacherDef.startTime || ""}
                          onChange={(e) => patchRoleDefault("teacher", { startTime: e.target.value })}
                          className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold mb-1">സമയം വരെ (ഓപ്ഷണൽ)</label>
                        <input
                          type="time"
                          value={teacherDef.endTime || ""}
                          onChange={(e) => patchRoleDefault("teacher", { endTime: e.target.value })}
                          className={`w-full min-h-[40px] px-2.5 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                        />
                      </div>
                    </div>
                    {renderInlineFieldErrors(["teacherWeeklyDefault"], "tarbiyah-field-teacherWeeklyDefault")}
                  </div>
                )}
              </div>

              {programWeeks.length > 0 && (() => {
                const skipped = weeklySched.skippedWeeks || [];
                const activeWks = programWeeks.filter((wk) => !skipped.includes(wk.weekKey));
                const removedWks = programWeeks.filter((wk) => skipped.includes(wk.weekKey));
                return (
                  <div
                    id="tarbiyah-field-weeklySkippedWeeks"
                    className={`space-y-2 pt-1 rounded-xl transition ${focusCls("tarbiyah-field-weeklySkippedWeeks")}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
                      <span>ആഴ്ച കാർഡുകൾ ({activeWks.length} / {programWeeks.length})</span>
                      <span className="text-slate-500 dark:text-slate-400 font-medium">
                        ഓരോ കാർഡിലും പേരും തീയതിയും സമയവും നേരിട്ട് മാറ്റാം
                      </span>
                    </div>

                    <SlotPrefixBar
                      labelMl="ആഴ്ച കാർഡ് പേര്"
                      currentPrefix={weeklySched.slotPrefixMl || ""}
                      defaultPrefix="ആഴ്ച"
                      presets={["ആഴ്ച", "Task", "ഘട്ടം", "Week"]}
                      onChangePrefix={(val) => updateCadenceSched("weekly", { slotPrefixMl: val })}
                      surfaceCls={surfaceCls}
                      inputCls={surfaceCls}
                    />

                    {renderInlineFieldErrors(["weeklySkippedWeeks"], "tarbiyah-field-weeklySkippedWeeks")}

                    {activeWks.length === 0 ? (
                      <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                        എല്ലാ ആഴ്ചകളും നീക്കം ചെയ്തിരിക്കുന്നു. താഴെ നിന്ന് ആവശ്യമുള്ള ആഴ്ച തിരിച്ചെടുക്കാം.
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                        {activeWks.map((wk) => {
                          const parentEff = cadenceFlags.hasWeeklyParent
                            ? resolveWeekEffectiveWindow(cycle, wk.weekKey, "parent")
                            : null;
                          const teacherEff = cadenceFlags.hasWeeklyTeacher
                            ? resolveWeekEffectiveWindow(cycle, wk.weekKey, "teacher")
                            : null;
                          const hasCustom = Boolean(parentEff?.isCustom || teacherEff?.isCustom);
                          const wkOv = weeklySched.weekOverrides?.[wk.weekKey] || {};
                          const bothRoles =
                            cadenceFlags.hasWeeklyParent && cadenceFlags.hasWeeklyTeacher;

                          const parentDefaultDates = computeDefaultWeekDatesForSlot(
                            wk,
                            parentDef.startDay,
                            parentDef.endDay
                          );
                          const teacherDefaultDates = computeDefaultWeekDatesForSlot(
                            wk,
                            teacherDef.startDay,
                            teacherDef.endDay
                          );

                          const pStartVal = wkOv.parent?.startYmd || parentDefaultDates.startYmd;
                          const pEndVal = wkOv.parent?.endYmd || parentDefaultDates.endYmd;
                          const pStartTimeVal = wkOv.parent?.startTime ?? parentDef.startTime ?? "";
                          const pEndTimeVal = wkOv.parent?.endTime ?? parentDef.endTime ?? "";

                          const tStartVal = wkOv.teacher?.startYmd || teacherDefaultDates.startYmd;
                          const tEndVal = wkOv.teacher?.endYmd || teacherDefaultDates.endYmd;
                          const tStartTimeVal = wkOv.teacher?.startTime ?? teacherDef.startTime ?? "";
                          const tEndTimeVal = wkOv.teacher?.endTime ?? teacherDef.endTime ?? "";
                          const cardId = `tarbiyah-field-weeklyCard-${wk.weekKey}`;

                          return (
                            <div
                              key={wk.weekKey}
                              id={cardId}
                              className={`p-3.5 rounded-2xl border space-y-3 transition ${
                                focusCls(cardId)
                              } ${
                                hasCustom
                                  ? themeDark
                                    ? "bg-slate-900 border-amber-700/70"
                                    : "bg-white border-amber-300"
                                  : surfaceCls
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <input
                                      type="text"
                                      value={weeklySched.slotLabels?.[wk.weekKey] ?? getProgramWeekDisplayLabel(cycle, wk)}
                                      onChange={(e) => {
                                        const cur = { ...(weeklySched.slotLabels || {}) };
                                        const nextVal = e.target.value;
                                        if (!nextVal.trim()) delete cur[wk.weekKey];
                                        else cur[wk.weekKey] = nextVal;
                                        updateCadenceSched("weekly", { slotLabels: cur });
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
                                      onClick={() => resetWeekOv(wk.weekKey)}
                                      className="min-h-[38px] px-2.5 rounded-xl border border-amber-300 dark:border-amber-800 text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>ഡിഫോൾട്ടാക്കുക</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateCadenceSched("weekly", {
                                        skippedWeeks: [...skipped, wk.weekKey],
                                      })
                                    }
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
                                {cadenceFlags.hasWeeklyParent && (
                                  <div className={`p-3 rounded-xl border space-y-2 ${inputCls}`}>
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
                                            updateWeekRoleOv(wk.weekKey, "parent", {
                                              startYmd: v,
                                              endYmd: pEndVal >= v ? pEndVal : v,
                                            });
                                          }}
                                          className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${surfaceCls}`}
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
                                            updateWeekRoleOv(wk.weekKey, "parent", {
                                              startYmd: pStartVal <= v ? pStartVal : v,
                                              endYmd: v,
                                            });
                                          }}
                                          className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${surfaceCls}`}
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
                                            updateWeekRoleOv(wk.weekKey, "parent", {
                                              startTime: e.target.value,
                                            })
                                          }
                                          className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${surfaceCls}`}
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
                                            updateWeekRoleOv(wk.weekKey, "parent", {
                                              endTime: e.target.value,
                                            })
                                          }
                                          className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${surfaceCls}`}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {cadenceFlags.hasWeeklyTeacher && (
                                  <div className={`p-3 rounded-xl border space-y-2 ${inputCls}`}>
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
                                            updateWeekRoleOv(wk.weekKey, "teacher", {
                                              startYmd: v,
                                              endYmd: tEndVal >= v ? tEndVal : v,
                                            });
                                          }}
                                          className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${surfaceCls}`}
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
                                            updateWeekRoleOv(wk.weekKey, "teacher", {
                                              startYmd: tStartVal <= v ? tStartVal : v,
                                              endYmd: v,
                                            });
                                          }}
                                          className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${surfaceCls}`}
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
                                            updateWeekRoleOv(wk.weekKey, "teacher", {
                                              startTime: e.target.value,
                                            })
                                          }
                                          className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${surfaceCls}`}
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
                                            updateWeekRoleOv(wk.weekKey, "teacher", {
                                              endTime: e.target.value,
                                            })
                                          }
                                          className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${surfaceCls}`}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                              {renderInlineFieldErrors(["weeklyCard"], cardId)}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {removedWks.length > 0 && (
                      <div className="pt-1 space-y-1.5">
                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                          നീക്കം ചെയ്ത ആഴ്ചകൾ ({removedWks.length}) · ടാപ്പ് ചെയ്ത് തിരിച്ചെടുക്കാം:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {removedWks.map((wk) => (
                            <button
                              key={wk.weekKey}
                              type="button"
                              onClick={() =>
                                updateCadenceSched("weekly", {
                                  skippedWeeks: skipped.filter((w) => w !== wk.weekKey),
                                })
                              }
                              className="min-h-[36px] px-2.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5 cursor-pointer tabular-nums"
                            >
                              <RotateCcw className="w-3 h-3 shrink-0" />
                              <span>{wk.labelMl} ({wk.rangeLabel}) · തിരിച്ചെടുക്കുക</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          );
        })()}

        {/* Custom Interval Cadence Slots (2-6 Days, Biweekly, Monthly) */}
        <CustomIntervalSlotsPanel
          cycle={cycle}
          onPatchBucketSched={updateCadenceSched}
          focusedFieldId={focusedFieldId}
          validationErrors={liveValidation.errors}
          themeDark={themeDark}
        />

        {/* Term Cadence Toggle */}
        <div className={`p-3.5 rounded-2xl border flex items-center justify-between ${inputCls}`}>
          <span className="text-xs font-black">ടേം ചോദ്യങ്ങൾ സജീവം (മുകളിലെ പ്രോഗ്രാം തീയതി ബാധകം)</span>
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={termSched.enabled !== false}
              onChange={(e) => updateCadenceSched("term", { enabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-600"
            />
            <span>സജീവം</span>
          </label>
        </div>

        {/* Standalone Date Lock Panel for Non-Daily Cycles (Term / Weekly / Custom Interval only) */}
        {!cadenceFlags.hasAnyDaily && programDays.length > 0 && (() => {
          const visibleLockDays =
            dayMonthFilter === "ALL"
              ? programDays
              : programDays.filter((d) => d.monthKey === dayMonthFilter);
          return (
            <div className={`p-3.5 rounded-2xl border space-y-3 ${inputCls}`}>
              {renderDateLockCutoffBar()}
              {programMonths.length > 1 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    ഓരോ ദിവസവും പ്രത്യേകം ലോക്ക് ചെയ്യാൻ:
                  </span>
                  <select
                    value={dayMonthFilter}
                    onChange={(e) => setDayMonthFilter(e.target.value)}
                    aria-label="മാസം തിരഞ്ഞെടുക്കുക"
                    className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-bold ${surfaceCls}`}
                  >
                    <option value="ALL">എല്ലാ മാസങ്ങളും ({programDays.length})</option>
                    {programMonths.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
                {visibleLockDays.map((d) => {
                  const dispLbl = getProgramDayDisplayLabel(cycle, d);
                  const dayLockScope = lockedDatesMap[d.ymd] || "";
                  return (
                    <div
                      key={d.ymd}
                      className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                        dayLockScope
                          ? themeDark
                            ? "bg-rose-950/25 border-rose-800/80 text-white"
                            : "bg-rose-50/50 border-rose-200 text-slate-900"
                          : surfaceCls
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-black truncate tabular-nums flex items-center gap-1">
                          {dayLockScope && <Lock className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />}
                          <span className="truncate">{dispLbl}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          {d.dateLabel} · {d.weekdayMl}
                        </div>
                      </div>
                      <select
                        value={dayLockScope}
                        onChange={(e) => setDateLockScope(d.ymd, e.target.value as TarbiyahDateLockScope | "")}
                        aria-label={`${dispLbl} (${d.dateLabel}) തീയതി ലോക്ക്`}
                        className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold cursor-pointer shrink-0 ${
                          dayLockScope
                            ? "border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300"
                            : inputCls
                        }`}
                      >
                        <option value="">തുറന്നു</option>
                        <option value="both">ഇരുവരും ലോക്ക്</option>
                        <option value="parent">രക്ഷിതാവ് ലോക്ക്</option>
                        <option value="teacher">ഉസ്താദ് ലോക്ക്</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>

      {/* 3. Parent Security & Edit Permissions */}
      <div className={`p-5 rounded-2xl border space-y-3 ${surfaceCls}`}>
        <h3 className="text-base font-black">3. രക്ഷിതാക്കളുടെ PIN സുരക്ഷയും എഡിറ്റ് അനുമതിയും</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-bold">പാരന്റ് ലോഗിൻ PIN രീതി</label>
            <select
              value={cycle.parentPinSource || "dob"}
              onChange={(e) => {
                const src = e.target.value as StudentPinSourceType;
                onUpdateCycle((prev) => ({
                  ...prev,
                  parentPinSource: src,
                  parentSecurityEnabled: src !== "open_access",
                  updatedAt: new Date().toISOString(),
                }));
              }}
              className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-bold ${inputCls}`}
            >
              <option value="dob">ജനനത്തീയതി (DOB · DDMMYYYY)</option>
              <option value="aadhaar_last6">ആധാർ അവസാന 6 അക്കം</option>
              <option value="aadhaar_last4">ആധാർ അവസാന 4 അക്കം</option>
              <option value="adm_no">അഡ്മിഷൻ നമ്പർ</option>
              <option value="custom_pin">വ്യക്തിഗത കസ്റ്റം PIN</option>
              <option value="open_access">PIN ഇല്ലാതെ തുറക്കുക</option>
            </select>
            {onSyncStudentPinSource && (
              <button
                type="button"
                onClick={() => {
                  const src = (cycle.parentPinSource || "dob") as StudentPinSourceType;
                  void onSyncStudentPinSource(src);
                }}
                className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline text-left pt-0.5 cursor-pointer"
              >
                പ്രധാന മദ്റസ PIN സെറ്റിംഗിലും ഇതേ രീതി പ്രയോഗിക്കുക
              </button>
            )}
          </div>
          <div className="flex flex-col justify-end gap-2.5">
            <label className="flex items-start gap-2.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(cycle.allowParentEditBeforeDeadline)}
                onChange={(e) =>
                  onUpdateCycle((prev) => ({
                    ...prev,
                    allowParentEditBeforeDeadline: e.target.checked,
                    updatedAt: new Date().toISOString(),
                  }))
                }
                className="w-4 h-4 mt-0.5 accent-emerald-600 shrink-0"
              />
              <div>
                <span>അവസാന തീയതിക്ക് മുമ്പ് രക്ഷിതാക്കൾക്ക് തിരുത്താൻ അനുവദിക്കുക</span>
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  ഓഫ് ആണെങ്കിൽ (ഡിഫോൾട്ട്) രക്ഷിതാവ് സമർപ്പിച്ച ഉടൻ ലോക്കാവും.
                </span>
              </div>
            </label>
            <label className="flex items-start gap-2.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={cycle.allowUsthadParentUnlock === true}
                onChange={(e) =>
                  onUpdateCycle((prev) => ({
                    ...prev,
                    allowUsthadParentUnlock: e.target.checked,
                    updatedAt: new Date().toISOString(),
                  }))
                }
                className="w-4 h-4 mt-0.5 accent-emerald-600 shrink-0"
              />
              <div>
                <span>ലോക്കായ രക്ഷിതാക്കളെ അൺലോക്ക് ചെയ്യാൻ ക്ലാസ് ഉസ്താദിന് അനുമതി നൽകുക</span>
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  ഇത് ഓൺ ചെയ്താൽ മാത്രമേ ക്ലാസ് ഉസ്താദുമാർക്ക് ലോക്കായ രക്ഷിതാക്കളെ അൺലോക്ക് ചെയ്യാൻ കഴിയൂ.
                </span>
              </div>
            </label>
          </div>
        </div>
      </div>

      {/* 4. Result Publish & Privacy */}
      <div
        id="tarbiyah-field-resultPublish"
        className={`p-5 rounded-2xl border space-y-3 transition ${surfaceCls} ${focusCls("tarbiyah-field-resultPublish")}`}
      >
        <h3 className="text-base font-black">4. ഫലം പ്രസിദ്ധീകരിക്കലും സ്വകാര്യതയും</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-bold">പബ്ലിഷ് ചെയ്യുന്ന രീതി</label>
            <select
              value={cycle.resultPublishConfig?.mode || "manual"}
              onChange={(e) =>
                onUpdateCycle((prev) => ({
                  ...prev,
                  resultPublishConfig: {
                    ...(prev.resultPublishConfig || {}),
                    mode: e.target.value as "manual" | "scheduled" | "auto_after_deadline",
                  },
                  updatedAt: new Date().toISOString(),
                }))
              }
              className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-bold ${inputCls}`}
            >
              <option value="manual">സദർ നേരിട്ട്</option>
              <option value="auto_after_deadline">സമയപരിധിക്ക് ശേഷം സ്വയം</option>
              <option value="scheduled">നിശ്ചിത സമയത്ത്</option>
            </select>
          </div>
          {(cycle.resultPublishConfig?.mode || "manual") === "scheduled" && (
            <DateTimeDeadlineInput
              label="ഫലം പബ്ലിഷ് ആകുന്ന സമയം"
              value={cycle.resultPublishConfig?.scheduledAt}
              onChange={(v) =>
                onUpdateCycle((prev) => ({
                  ...prev,
                  resultPublishConfig: {
                    ...(prev.resultPublishConfig || { mode: "scheduled" }),
                    scheduledAt: v,
                  },
                  updatedAt: new Date().toISOString(),
                }))
              }
              defaultTime="10:00"
              isDark={themeDark}
            />
          )}
        </div>

        {renderInlineFieldErrors(["resultPublish"], "tarbiyah-field-resultPublish")}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {[
            {
              key: "showParentPoints",
              label: "രക്ഷിതാവിന് പോയിന്റുകൾ കാണിക്കുക (ഓഫ് ചെയ്താൽ രക്ഷിതാക്കളുടെ പോർട്ടലിൽ എവിടെയും പോയിന്റ് കാണിക്കില്ല)",
              spanFull: true,
            },
            { key: "showTeacherMarks", label: "ഉസ്താദിന്റെ പോയിന്റുകൾ രക്ഷിതാവിന് കാണിക്കുക" },
            { key: "showRank", label: "റാങ്ക് രക്ഷിതാവിന് കാണിക്കുക" },
            { key: "showRemarks", label: "അധ്യാപക കുറിപ്പ് കാണിക്കുക" },
            { key: "showQuestionBreakdown", label: "ഓരോ ചോദ്യത്തിന്റെയും മാർക്ക് കാണിക്കുക" },
          ].map((opt) => {
            const cfg = cycle.resultPublishConfig || { mode: "manual" };
            const checked = (cfg as Record<string, any>)[opt.key] !== false;
            const pointsDisabledByGlobal = opt.key !== "showParentPoints" && opt.key !== "showRank" && opt.key !== "showRemarks" && cfg.showParentPoints === false;
            return (
              <label
                key={opt.key}
                className={`flex items-start gap-2 text-xs font-bold cursor-pointer min-h-[36px] ${
                  opt.spanFull ? "sm:col-span-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/40" : ""
                } ${pointsDisabledByGlobal ? "opacity-50" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={pointsDisabledByGlobal}
                  onChange={(e) =>
                    onUpdateCycle((prev) => ({
                      ...prev,
                      resultPublishConfig: {
                        ...(prev.resultPublishConfig || { mode: "manual" }),
                        [opt.key]: e.target.checked,
                      },
                      updatedAt: new Date().toISOString(),
                    }))
                  }
                  className="w-4 h-4 mt-0.5 accent-emerald-600 shrink-0"
                />
                <span>{opt.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* 5. Danger Zone (Archive / Permanent Delete with DELETE Guard) */}
      <div className={`p-5 rounded-2xl border space-y-3 ${surfaceCls}`}>
        <h3 className="text-base font-black text-rose-600 dark:text-rose-400">5. ആർക്കൈവും നീക്കം ചെയ്യലും</h3>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onArchiveToggle(cycle)}
            className="min-h-[44px] px-4 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-400 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {cycle.isArchived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
            <span>{cycle.isArchived ? "ആർക്കൈവിൽ നിന്ന് പുനഃസ്ഥാപിക്കുക" : "ഈ ടേം ആർക്കൈവ് ചെയ്യുക"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDeleteTyped("");
              setDeleteConfirmOpen(true);
            }}
            className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>സ്ഥിരമായി ഡിലീറ്റ് ചെയ്യുക</span>
          </button>
        </div>

        {deleteConfirmOpen && (
          <div className="p-4 rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 space-y-2.5">
            <p className="text-xs font-bold text-rose-800 dark:text-rose-200">
              മുന്നറിയിപ്പ്: ഈ ടേമിലെ എല്ലാ മാർക്കുകളും രേഖകളും ശാശ്വതമായി നഷ്ടപ്പെടും! തുടരാൻ താഴെ <span className="font-mono font-black">DELETE</span> എന്ന് ടൈപ്പ് ചെയ്യുക.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={deleteTyped}
                onChange={(e) => setDeleteTyped(e.target.value)}
                placeholder="DELETE"
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-mono font-bold ${surfaceCls}`}
              />
              <button
                type="button"
                disabled={deleteTyped.trim().toUpperCase() !== "DELETE"}
                onClick={() => {
                  setDeleteConfirmOpen(false);
                  onRequestDelete(cycle);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
              >
                ഉറപ്പാക്കി ഡിലീറ്റ് ചെയ്യുക
              </button>
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                റദ്ദാക്കുക
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

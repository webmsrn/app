import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Eye,
  Lock,
  Sparkles,
  X,
} from "lucide-react";
import type { StudentTarbiyahRecord, TarbiyahCycle, TarbiyahQuestion } from "../../types";
import {
  buildParentDayInactivePreviewQuestions,
  type ParentProgramCalendarSummary,
  type ParentProgramDayCell,
} from "../../utils/tarbiyahCadence";
import { renderQuestionInputWidget, TarbiyahBonusToggle } from "./TarbiyahWidgets";

interface ParentProgramCalendarPanelProps {
  cycle: Partial<TarbiyahCycle>;
  parentQuestions: TarbiyahQuestion[];
  allQuestions?: TarbiyahQuestion[];
  record: Partial<StudentTarbiyahRecord> | null | undefined;
  days: ParentProgramDayCell[];
  upcomingDays: ParentProgramDayCell[];
  summary: ParentProgramCalendarSummary;
  todayYmd: string;
  isPublishedBySadar: boolean;
  showTeacherMarks: boolean;
  showQuestionBreakdown: boolean;
  isTodayStillOpen: boolean;
  allowMissedPastEntry?: boolean;
  unlockedTargetPeriodKey?: string;
  hidePoints?: boolean;
  onJumpToTodayEntry?: () => void;
  onEditUnlockedDay?: (ymd: string) => void;
  onEnterMissedDay?: (ymd: string) => void;
}

const WEEKDAY_HEADER_ML = ["ഞാ", "തി", "ചൊ", "ബു", "വ്യാ", "വെ", "ശ"];

export const ParentProgramCalendarPanel: React.FC<ParentProgramCalendarPanelProps> = ({
  cycle,
  parentQuestions,
  allQuestions,
  record,
  days,
  upcomingDays,
  isPublishedBySadar,
  showTeacherMarks,
  showQuestionBreakdown,
  summary,
  isTodayStillOpen,
  allowMissedPastEntry = false,
  unlockedTargetPeriodKey,
  hidePoints = false,
  onJumpToTodayEntry,
  onEditUnlockedDay,
  onEnterMissedDay,
}) => {
  const [selectedDay, setSelectedDay] = useState<ParentProgramDayCell | null>(null);
  const [showAllUpcoming, setShowAllUpcoming] = useState<boolean>(false);

  // Group days by monthKey with leading empty cells aligned to Sun..Sat
  const monthSections = useMemo(() => {
    const groups: Array<{
      monthKey: string;
      monthLabelMl: string;
      cells: Array<ParentProgramDayCell | null>;
    }> = [];
    const byMonth = new Map<string, { monthLabelMl: string; list: ParentProgramDayCell[] }>();

    days.forEach((d) => {
      const ex = byMonth.get(d.monthKey);
      if (ex) {
        ex.list.push(d);
      } else {
        byMonth.set(d.monthKey, { monthLabelMl: d.monthLabelMl, list: [d] });
      }
    });

    byMonth.forEach((val, monthKey) => {
      const first = val.list[0];
      const padStart = first ? first.dayOfWeek : 0;
      const cells: Array<ParentProgramDayCell | null> = [];
      for (let i = 0; i < padStart; i++) cells.push(null);
      val.list.forEach((item) => cells.push(item));
      groups.push({
        monthKey,
        monthLabelMl: val.monthLabelMl,
        cells,
      });
    });
    return groups;
  }, [days]);

  const visibleUpcoming = showAllUpcoming ? upcomingDays : upcomingDays.slice(0, 6);

  const selectedDayQuestions = useMemo(() => {
    if (!selectedDay) return [];
    return buildParentDayInactivePreviewQuestions(cycle, parentQuestions, record, selectedDay.ymd, {
      isPublishedBySadar,
      showTeacherMarks,
      showQuestionBreakdown,
      allQuestions,
    });
  }, [
    selectedDay,
    cycle,
    parentQuestions,
    record,
    isPublishedBySadar,
    showTeacherMarks,
    showQuestionBreakdown,
    allQuestions,
  ]);

  if (days.length === 0) return null;

  return (
    <div className="space-y-4">
      {/* 30-Day Program Calendar Card */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>പ്രോഗ്രാം കലണ്ടർ ({summary.totalDays} ദിവസം)</span>
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              പങ്കെടുത്തത് {summary.attendedDays}/{summary.totalDays}
              {!hidePoints && (
                <>
                  {` · രക്ഷിതാവ്: ${summary.totalParentPointsSoFar} pt`}
                  {summary.totalTeacherPointsSoFar !== null
                    ? ` · ഉസ്താദ്: ${summary.totalTeacherPointsSoFar} pt · ആകെ: ${summary.totalCombinedPointsSoFar} pt`
                    : ""}
                </>
              )}
            </p>
          </div>
          <span className="text-[11px] font-bold text-slate-500">
            {allowMissedPastEntry
              ? "വിട്ടുപോയ ദിവസങ്ങളിൽ തൊട്ട് എൻട്രി ചെയ്യാം"
              : "ഏത് ദിവസവും തൊട്ട് ചോദ്യങ്ങൾ കാണാം"}
          </span>
        </div>

        {/* Clean inline legend (no pill clutter) */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-bold text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
            <span>ചെയ്തത്</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
            <span>ഇന്ന്</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 border border-slate-300 inline-block" />
            <span>വരാനിരിക്കുന്നത്</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-200 inline-block" />
            <span>വിട്ടുപോയത്</span>
          </span>
          {summary.holidayDays > 0 && (
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-indigo-200 inline-block" />
              <span>അവധി</span>
            </span>
          )}
          {(summary.lockedDays ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-300 border border-rose-400 inline-block" />
              <span>ലോക്ക്</span>
            </span>
          )}
        </div>

        <div className="space-y-4">
          {monthSections.map((sec) => (
            <div key={sec.monthKey} className="space-y-1.5">
              {monthSections.length > 1 && (
                <p className="text-[11px] font-extrabold text-slate-700 px-0.5">{sec.monthLabelMl}</p>
              )}
              <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAY_HEADER_ML.map((wd) => (
                  <div key={wd} className="text-[10px] font-bold text-slate-500 py-1">
                    {wd}
                  </div>
                ))}
                {sec.cells.map((cell, cIdx) => {
                  if (!cell) {
                    return <div key={`empty_${sec.monthKey}_${cIdx}`} className="min-h-[58px]" />;
                  }
                  const isSel = selectedDay?.ymd === cell.ymd;
                  const isUnlockedDay = Boolean(
                    !cell.isLockedBySadar && unlockedTargetPeriodKey && cell.ymd === unlockedTargetPeriodKey
                  );
                  const cellTone = isUnlockedDay
                    ? "bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/70 hover:bg-emerald-100"
                    : cell.status === "completed" || cell.status === "today_completed"
                    ? "bg-emerald-50 border-emerald-300 text-emerald-950 hover:bg-emerald-100/75"
                    : cell.status === "locked"
                    ? "bg-rose-50/90 border-rose-300 text-rose-900 hover:bg-rose-100/70"
                    : cell.status === "today_pending"
                    ? "bg-amber-50 border-amber-400 text-amber-950 ring-1 ring-amber-400/60 hover:bg-amber-100/70"
                    : cell.status === "holiday"
                    ? "bg-indigo-50/70 border-indigo-200 text-indigo-800 hover:bg-indigo-100/60"
                    : cell.status === "missed"
                    ? "bg-rose-50/70 border-rose-200 text-rose-900 hover:bg-rose-100/60"
                    : "bg-slate-50/80 border-slate-200 text-slate-700 hover:bg-slate-100";

                  const hasAttendedPts = cell.hasParentSubmission;
                  const cumShown =
                    cell.cumulativeCombinedPoints !== null
                      ? cell.cumulativeCombinedPoints
                      : cell.cumulativeParentPoints;

                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      onClick={() => setSelectedDay(cell)}
                      title={`${cell.labelMl} · ${cell.dateLabel} (${cell.weekdayMl})${
                        cell.isLockedBySadar
                          ? " · സദർ ഉസ്താദ് ലോക്ക് ചെയ്തു"
                          : isUnlockedDay
                          ? " · തിരുത്താൻ അൺലോക്ക് ചെയ്തു"
                          : allowMissedPastEntry && cell.status === "missed"
                          ? " · വിട്ടുപോയ ദിനം — തൊട്ട് എൻട്രി ചെയ്യാം"
                          : ""
                      }`}
                      className={`min-h-[60px] p-1 sm:p-1.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between tabular-nums ${cellTone} ${
                        isSel ? "ring-2 ring-slate-900 border-slate-900" : ""
                      }`}
                    >
                      <div className="w-full flex items-center justify-between gap-0.5">
                        <span className="text-[11px] font-extrabold leading-none">{cell.dayNum}</span>
                        {cell.status === "completed" || cell.status === "today_completed" ? (
                          <Check className="w-3 h-3 text-emerald-700 shrink-0" />
                        ) : cell.status === "locked" || cell.isLockedBySadar ? (
                          <Lock className="w-3 h-3 text-rose-700 shrink-0" />
                        ) : cell.status === "today_pending" ? (
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0" />
                        ) : cell.status === "holiday" ? (
                          <span className="text-[8px] font-bold text-indigo-700 leading-none">അ</span>
                        ) : null}
                      </div>

                      {hasAttendedPts ? (
                        hidePoints ? (
                          <div className="w-full mt-1 leading-none">
                            <span className="text-[8.5px] font-bold text-emerald-800 truncate block">
                              ചെയ്തു ✓
                            </span>
                          </div>
                        ) : (
                          <div className="w-full space-y-0.5 mt-1 leading-none">
                            <div className="text-[9px] font-mono font-extrabold text-emerald-800 truncate">
                              ര:{cell.parentPoints}
                              {cell.teacherPoints !== null ? ` ഉ:${cell.teacherPoints}` : ""}
                            </div>
                            <div className="text-[8.5px] font-mono font-bold text-slate-600 truncate">
                              ആ:{cumShown}
                            </div>
                          </div>
                        )
                      ) : (
                        <div className="w-full mt-1 leading-none">
                          <span className="text-[8.5px] font-semibold opacity-75 truncate block">
                            {cell.status === "locked"
                              ? "ലോക്ക്"
                              : cell.isToday
                              ? "ഇന്ന്"
                              : cell.status === "holiday"
                              ? "അവധി"
                              : cell.status === "missed"
                              ? allowMissedPastEntry
                                ? "എൻട്രി"
                                : "ചെയ്തില്ല"
                              : `ദി.${cell.index}`}
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Upcoming Days Timeline List */}
      {upcomingDays.length > 0 && (
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-slate-600 shrink-0" />
              <span>വരാനിരിക്കുന്ന ദിവസങ്ങൾ ({upcomingDays.length})</span>
            </h4>
            <span className="text-[11px] font-semibold text-slate-500">
              ചോദ്യങ്ങൾ കാണാൻ തൊടുക
            </span>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {visibleUpcoming.map((uDay) => (
              <button
                key={uDay.ymd}
                type="button"
                onClick={() => setSelectedDay(uDay)}
                className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 truncate">
                    {uDay.labelMl} · {uDay.dateLabel}
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium truncate">
                    {uDay.weekdayMl}
                    {uDay.isHoliday ? " · അവധി / ഒഴിവാക്കിയ ദിനം" : " · വരാനിരിക്കുന്ന പ്രവൃത്തി ദിനം"}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-xs font-bold text-emerald-700">
                  <Eye className="w-3.5 h-3.5" />
                  <span>കാണുക</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            ))}
          </div>

          {upcomingDays.length > 6 && (
            <button
              type="button"
              onClick={() => setShowAllUpcoming((p) => !p)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              {showAllUpcoming ? (
                <>
                  <ChevronUp className="w-4 h-4" />
                  <span>ചുരുക്കി കാണിക്കുക</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-4 h-4" />
                  <span>ബാക്കിയുള്ള {upcomingDays.length - 6} ദിവസങ്ങൾ കൂടി കാണുക</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Selected Day Read-Only / Inactive Preview Modal (Bottom Sheet on Mobile) */}
      {selectedDay && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedDay(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-slate-900 truncate">
                  {selectedDay.labelMl} · {selectedDay.dateLabel} ({selectedDay.weekdayMl})
                </h3>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5 flex items-center gap-1">
                  <Lock className="w-3 h-3 shrink-0 text-slate-400" />
                  <span>
                    {selectedDay.isLockedBySadar
                      ? "സദർ ഉസ്താദ് ഈ തീയതി ലോക്ക് ചെയ്തിരിക്കുന്നു · എൻട്രി അനുവദനീയമല്ല"
                      : unlockedTargetPeriodKey && selectedDay.ymd === unlockedTargetPeriodKey
                      ? "തിരുത്താൻ അൺലോക്ക് ചെയ്ത ദിനം"
                      : allowMissedPastEntry &&
                        selectedDay.isPast &&
                        !selectedDay.isHoliday &&
                        (!selectedDay.hasParentSubmission || (selectedDay as any).hasMissingDailyQuestions)
                      ? "വിട്ടുപോയ ദിനം / അപൂർണ്ണമായ ദിനം · ഇപ്പോൾ എൻട്രി ചെയ്യാം"
                      : selectedDay.isFuture
                      ? "വരാനിരിക്കുന്ന ദിനം · വായിക്കാൻ മാത്രം"
                      : selectedDay.isToday
                      ? "ഇന്നത്തെ ദിനം · പ്രിവ്യൂ"
                      : selectedDay.hasParentSubmission && !(selectedDay as any).hasMissingDailyQuestions
                      ? "സമർപ്പിച്ചത് ✓ · തിരുത്താൻ കഴിയില്ല"
                      : "കഴിഞ്ഞ ദിനം · വായിക്കാൻ മാത്രം"}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-slate-100 cursor-pointer shrink-0"
                aria-label="അടയ്ക്കുക"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-xs">
              {/* Day Points & Cumulative Summary */}
              {!hidePoints && (selectedDay.hasParentSubmission || selectedDay.teacherPoints !== null) && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-2xl bg-emerald-50/80 border border-emerald-200 tabular-nums">
                  <div>
                    <span className="text-[10px] font-bold text-emerald-900 block">അന്നത്തെ രക്ഷിതാവ്</span>
                    <span className="font-mono text-sm font-black text-emerald-700">
                      {selectedDay.parentPoints} / {selectedDay.parentMaxPoints} pt
                    </span>
                  </div>
                  {selectedDay.teacherPoints !== null && (
                    <div>
                      <span className="text-[10px] font-bold text-indigo-900 block">അന്നത്തെ ഉസ്താദ്</span>
                      <span className="font-mono text-sm font-black text-indigo-700">
                        {selectedDay.teacherPoints}
                        {selectedDay.teacherMaxPoints ? ` / ${selectedDay.teacherMaxPoints}` : ""} pt
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-[10px] font-bold text-slate-600 block">അതുവരെ ആകെ</span>
                    <span className="font-mono text-sm font-black text-slate-900">
                      {selectedDay.cumulativeCombinedPoints !== null
                        ? selectedDay.cumulativeCombinedPoints
                        : selectedDay.cumulativeParentPoints}{" "}
                      pt
                    </span>
                  </div>
                </div>
              )}

              {selectedDay.isHoliday && (
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 font-bold text-xs">
                  ഈ ദിവസം പ്രോഗ്രാമിൽ അവധി / ഒഴിവാക്കിയ ദിനമായി രേഖപ്പെടുത്തിയിരിക്കുന്നു.
                </div>
              )}

              {selectedDay.isLockedBySadar && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 font-bold text-xs flex items-center gap-2">
                  <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>സദർ ഉസ്താദ് ഈ തീയതി ലോക്ക് ചെയ്തിരിക്കുന്നതിനാൽ എൻട്രിയോ തിരുത്തലോ അനുവദനീയമല്ല.</span>
                </div>
              )}

              {!selectedDay.isLockedBySadar &&
                unlockedTargetPeriodKey &&
                selectedDay.ymd === unlockedTargetPeriodKey &&
                onEditUnlockedDay && (
                <button
                  type="button"
                  onClick={() => {
                    const ymd = selectedDay.ymd;
                    setSelectedDay(null);
                    onEditUnlockedDay(ymd);
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition shadow-2xs"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>ഈ ദിവസത്തെ തർബിയ്യത്ത് തിരുത്തുക / സമർപ്പിക്കുക</span>
                </button>
              )}

              {allowMissedPastEntry &&
                selectedDay.isPast &&
                !selectedDay.isHoliday &&
                !selectedDay.isLockedBySadar &&
                (!selectedDay.hasParentSubmission || (selectedDay as any).hasMissingDailyQuestions) &&
                !(unlockedTargetPeriodKey && selectedDay.ymd === unlockedTargetPeriodKey) &&
                (onEnterMissedDay || onEditUnlockedDay) && (
                  <button
                    type="button"
                    onClick={() => {
                      const ymd = selectedDay.ymd;
                      setSelectedDay(null);
                      if (onEnterMissedDay) {
                        onEnterMissedDay(ymd);
                      } else if (onEditUnlockedDay) {
                        onEditUnlockedDay(ymd);
                      }
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition shadow-2xs"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>ഈ വിട്ടുപോയ ദിവസത്തെ തർബിയ്യത്ത് സമർപ്പിക്കുക</span>
                  </button>
                )}

              {selectedDay.isToday &&
                !selectedDay.isLockedBySadar &&
                isTodayStillOpen &&
                onJumpToTodayEntry &&
                !(unlockedTargetPeriodKey && selectedDay.ymd === unlockedTargetPeriodKey) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDay(null);
                    onJumpToTodayEntry();
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition shadow-2xs"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>ഇന്നത്തെ ചോദ്യങ്ങൾ പൂരിപ്പിക്കാൻ പോവുക</span>
                </button>
              )}

              {selectedDayQuestions.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-slate-500 font-semibold">
                  ഈ ദിവസത്തേക്ക് ചോദ്യങ്ങളൊന്നും ഷെഡ്യൂൾ ചെയ്തിട്ടില്ല.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 px-0.5">
                    <span>അന്നത്തെ ചോദ്യങ്ങൾ ({selectedDayQuestions.length})</span>
                    <span>Inactive Preview</span>
                  </div>
                  {selectedDayQuestions.map((item, idx) => (
                    <div
                      key={`${selectedDay.ymd}_${item.question.id}`}
                      className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/75 space-y-2.5 opacity-80"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold text-slate-500 block">
                            ചോദ്യം {String(idx + 1).padStart(2, "0")}
                            {item.isHolidayOrSkipped
                              ? " · അവധി"
                              : item.parentSubmitted
                              ? " · രേഖപ്പെടുത്തിയത് ✓"
                              : selectedDay.isFuture
                              ? " · വരാനിരിക്കുന്നത്"
                              : " · രേഖപ്പെടുത്തിയില്ല"}
                          </span>
                          <h5 className="text-xs font-extrabold text-slate-900 mt-0.5">
                            {item.question.titleMl}
                          </h5>
                          {item.question.descriptionMl && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {item.question.descriptionMl}
                            </p>
                          )}
                        </div>
                        {!hidePoints ? (
                          <div className="text-right shrink-0 font-mono tabular-nums">
                            <span className="text-xs font-extrabold text-emerald-700 block">
                              {item.parentSubmitted ? `${item.parentScore ?? 0}` : "—"}/{item.parentMax} pt
                            </span>
                            {item.teacherScore !== null && (
                              <span className="text-[10px] font-bold text-indigo-700 block">
                                ഉസ്താദ്: {item.teacherScore}
                                {item.teacherMax ? `/${item.teacherMax}` : ""}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] font-bold text-emerald-700 shrink-0">
                            {item.parentSubmitted ? "രേഖപ്പെടുത്തി ✓" : "—"}
                          </span>
                        )}
                      </div>

                      {/* Inactive Read-Only Question Widget */}
                      <div className="pointer-events-none select-none opacity-75" aria-disabled="true">
                        {renderQuestionInputWidget(
                          item.question,
                          item.parentSubmitted && item.parentScore !== null
                            ? item.parentScore
                            : undefined,
                          () => {},
                          false,
                          {
                            widgetKey: `preview_${selectedDay.ymd}_${item.question.id}`,
                            hidePoints,
                            initialCompleted: item.parentSubmitted,
                            selectedChecklist: item.parentSelectedChecklist,
                            initialNamazDetail: item.parentNamazDetail,
                          }
                        )}
                        {item.question.answerType !== "namaz_options" && (
                          <TarbiyahBonusToggle
                            question={item.question}
                            checked={item.bonusChecked}
                            hidePoints={hidePoints}
                            disabled
                            onToggle={() => {}}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

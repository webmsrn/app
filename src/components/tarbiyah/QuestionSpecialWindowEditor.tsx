import React from "react";
import { CalendarClock, EyeOff, RotateCcw } from "lucide-react";
import type {
  TarbiyahCadenceBucketKey,
  TarbiyahQuestion,
  TarbiyahQuestionSpecialWindow,
  TarbiyahQuestionTarget,
} from "../../types";
import { parseDeadlineTimestampMs } from "../../utils/deadlineTime";
import { format12HourTime, getCadenceLabelMl } from "../../utils/tarbiyahCadence";

export interface QuestionSpecialFormState {
  enabled: boolean;
  labelMl: string;
  useRoleSpecificDates: boolean;
  sharedStartAt: string;
  sharedEndAt: string;
  parentStartAt: string;
  parentEndAt: string;
  teacherStartAt: string;
  teacherEndAt: string;
  parentDailyStartTime: string;
  parentDailyEndTime: string;
  teacherDailyStartTime: string;
  teacherDailyEndTime: string;
}

export interface DailyDefaultTimesHint {
  parentStart?: string;
  parentEnd?: string;
  teacherStart?: string;
  teacherEnd?: string;
}

export function createEmptyQuestionSpecialFormState(
  defaults?: DailyDefaultTimesHint
): QuestionSpecialFormState {
  return {
    enabled: false,
    labelMl: "",
    useRoleSpecificDates: false,
    sharedStartAt: "",
    sharedEndAt: "",
    parentStartAt: "",
    parentEndAt: "",
    teacherStartAt: "",
    teacherEndAt: "",
    parentDailyStartTime: defaults?.parentStart || "",
    parentDailyEndTime: defaults?.parentEnd || "",
    teacherDailyStartTime: defaults?.teacherStart || "",
    teacherDailyEndTime: defaults?.teacherEnd || "",
  };
}

export function questionToSpecialFormState(
  q: Partial<TarbiyahQuestion>,
  defaults?: DailyDefaultTimesHint
): QuestionSpecialFormState {
  const sw = q.specialWindow;
  const hasDailyOverride = Boolean(q.dailyTimeBySide?.parent || q.dailyTimeBySide?.teacher);
  const hasSideDates = Boolean(
    sw?.bySide?.parent?.startAt ||
      sw?.bySide?.parent?.endAt ||
      sw?.bySide?.teacher?.startAt ||
      sw?.bySide?.teacher?.endAt
  );
  const hasSpecial = Boolean(
    sw &&
      sw.enabled !== false &&
      (sw.enabled || sw.labelMl || sw.startAt || sw.endAt || hasSideDates)
  );
  return {
    enabled: hasDailyOverride || hasSpecial,
    labelMl: sw?.labelMl || "",
    useRoleSpecificDates: hasSideDates && q.target === "both",
    sharedStartAt: sw?.startAt || "",
    sharedEndAt: sw?.endAt || "",
    parentStartAt: sw?.bySide?.parent?.startAt || sw?.startAt || "",
    parentEndAt: sw?.bySide?.parent?.endAt || sw?.endAt || "",
    teacherStartAt: sw?.bySide?.teacher?.startAt || sw?.startAt || "",
    teacherEndAt: sw?.bySide?.teacher?.endAt || sw?.endAt || "",
    parentDailyStartTime: q.dailyTimeBySide?.parent?.startTime || defaults?.parentStart || "",
    parentDailyEndTime: q.dailyTimeBySide?.parent?.endTime || defaults?.parentEnd || "",
    teacherDailyStartTime: q.dailyTimeBySide?.teacher?.startTime || defaults?.teacherStart || "",
    teacherDailyEndTime: q.dailyTimeBySide?.teacher?.endTime || defaults?.teacherEnd || "",
  };
}

export function validateAndBuildQuestionSpecialPayloads(
  form: QuestionSpecialFormState,
  target: TarbiyahQuestionTarget,
  cadenceBucket: TarbiyahCadenceBucketKey
): {
  error?: string;
  dailyTimeBySide?: TarbiyahQuestion["dailyTimeBySide"];
  specialWindow?: TarbiyahQuestionSpecialWindow;
} {
  if (!form.enabled) {
    return {};
  }

  let dailyTimeBySide: TarbiyahQuestion["dailyTimeBySide"] | undefined;
  if (cadenceBucket === "daily") {
    const nextDaily: NonNullable<TarbiyahQuestion["dailyTimeBySide"]> = {};
    if (target === "parent" || target === "both") {
      const ps = form.parentDailyStartTime.trim();
      const pe = form.parentDailyEndTime.trim();
      if ((ps && !pe) || (!ps && pe)) {
        return { error: "രക്ഷിതാവിന്റെ പ്രതിദിന സമയത്തിൽ തുടക്കവും അവസാനവും രണ്ടും നൽകുക." };
      }
      if (ps && pe && ps === pe) {
        return { error: "രക്ഷിതാവിന്റെ ആരംഭ സമയവും അവസാന സമയവും ഒന്നാകാൻ പാടില്ല." };
      }
      if (ps && pe) nextDaily.parent = { startTime: ps, endTime: pe };
    }
    if (target === "teacher" || target === "both") {
      const ts = form.teacherDailyStartTime.trim();
      const te = form.teacherDailyEndTime.trim();
      if ((ts && !te) || (!ts && te)) {
        return { error: "ഉസ്താദിന്റെ പ്രതിദിന സമയത്തിൽ തുടക്കവും അവസാനവും രണ്ടും നൽകുക." };
      }
      if (ts && te && ts === te) {
        return { error: "ഉസ്താദിന്റെ ആരംഭ സമയവും അവസാന സമയവും ഒന്നാകാൻ പാടില്ല." };
      }
      if (ts && te) nextDaily.teacher = { startTime: ts, endTime: te };
    }
    if (nextDaily.parent || nextDaily.teacher) {
      dailyTimeBySide = nextDaily;
    }
  }

  const labelMl = form.labelMl.trim();
  const useRoleSpecific = target === "both" && form.useRoleSpecificDates;
  let specialWindow: TarbiyahQuestionSpecialWindow | undefined;

  if (useRoleSpecific) {
    const ps = form.parentStartAt.trim();
    const pe = form.parentEndAt.trim();
    const ts = form.teacherStartAt.trim();
    const te = form.teacherEndAt.trim();

    if (ps && pe) {
      const sMs = parseDeadlineTimestampMs(ps);
      const eMs = parseDeadlineTimestampMs(pe);
      if (sMs !== null && eMs !== null && eMs <= sMs) {
        return { error: "രക്ഷിതാവിന്റെ അവസാന തീയതിയും സമയവും തുടങ്ങുന്നതിനേക്കാൾ ശേഷമായിരിക്കണം." };
      }
    }
    if (ts && te) {
      const sMs = parseDeadlineTimestampMs(ts);
      const eMs = parseDeadlineTimestampMs(te);
      if (sMs !== null && eMs !== null && eMs <= sMs) {
        return { error: "ഉസ്താദിന്റെ അവസാന തീയതിയും സമയവും തുടങ്ങുന്നതിനേക്കാൾ ശേഷമായിരിക്കണം." };
      }
    }

    const bySide: NonNullable<TarbiyahQuestionSpecialWindow["bySide"]> = {};
    if (ps || pe) bySide.parent = { ...(ps ? { startAt: ps } : {}), ...(pe ? { endAt: pe } : {}) };
    if (ts || te) bySide.teacher = { ...(ts ? { startAt: ts } : {}), ...(te ? { endAt: te } : {}) };

    if (bySide.parent || bySide.teacher || labelMl) {
      specialWindow = {
        enabled: true,
        ...(labelMl ? { labelMl } : {}),
        ...(bySide.parent || bySide.teacher ? { bySide } : {}),
      };
    }
  } else {
    const ss = form.sharedStartAt.trim();
    const se = form.sharedEndAt.trim();
    if (ss && se) {
      const sMs = parseDeadlineTimestampMs(ss);
      const eMs = parseDeadlineTimestampMs(se);
      if (sMs !== null && eMs !== null && eMs <= sMs) {
        return { error: "പ്രത്യേക സമയത്തിൽ അവസാനിക്കുന്ന തീയതിയും സമയവും തുടങ്ങുന്നതിനേക്കാൾ ശേഷമായിരിക്കണം." };
      }
    }
    if (ss || se || labelMl) {
      specialWindow = {
        enabled: true,
        ...(labelMl ? { labelMl } : {}),
        ...(ss ? { startAt: ss } : {}),
        ...(se ? { endAt: se } : {}),
      };
    }
  }

  const hasAnyDateBounds = Boolean(
    specialWindow?.startAt ||
      specialWindow?.endAt ||
      specialWindow?.bySide?.parent ||
      specialWindow?.bySide?.teacher
  );

  if (!hasAnyDateBounds && !dailyTimeBySide) {
    return {
      error:
        cadenceBucket === "daily"
          ? "പ്രത്യേക തീയതിയും സമയവും അല്ലെങ്കിൽ പ്രതിദിന സമയം നൽകുക."
          : "ദയവായി തുടങ്ങുന്നതോ അവസാനിക്കുന്നതോ ആയ തീയതിയും സമയവും നൽകുക.",
    };
  }

  return { dailyTimeBySide, specialWindow };
}

interface QuestionSpecialWindowEditorProps {
  cadenceBucket: TarbiyahCadenceBucketKey;
  target: TarbiyahQuestionTarget;
  value: QuestionSpecialFormState;
  onChange: (next: QuestionSpecialFormState) => void;
  defaultDailyTimes?: DailyDefaultTimesHint;
  errorMsg?: string | null;
  onClearError?: () => void;
  themeDark?: boolean;
}

export const QuestionSpecialWindowEditor: React.FC<QuestionSpecialWindowEditorProps> = ({
  cadenceBucket,
  target,
  value,
  onChange,
  defaultDailyTimes,
  errorMsg,
  onClearError,
  themeDark = false,
}) => {
  const inputCls = themeDark
    ? "bg-slate-950 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";
  const boxCls = themeDark
    ? "bg-slate-950/70 border-slate-800 text-slate-100"
    : "bg-slate-50/70 border-slate-200 text-slate-900";

  const patch = (partial: Partial<QuestionSpecialFormState>) => {
    onClearError?.();
    onChange({ ...value, ...partial });
  };

  const cadenceDesc =
    cadenceBucket === "term"
      ? "ടേമിന്റെ മുഴുവൻ സമയപരിധിയും ബാധകമാകും. ഈ ചോദ്യത്തിന് പ്രത്യേക തുടക്ക/അവസാന തീയതിയും പേരും വേണമെങ്കിൽ മുകളിൽ ടിക്ക് ചെയ്യുക."
      : cadenceBucket === "daily"
        ? "പ്രതിദിന ഡിഫോൾട്ട് സമയം ബാധകമാകും. പ്രത്യേക തീയതി/സമയമോ പേരോ വേണമെങ്കിൽ മുകളിൽ ടിക്ക് ചെയ്യുക."
        : `${getCadenceLabelMl(cadenceBucket)} ഡിഫോൾട്ട് സമയക്രമം ബാധകമാകും. ഈ ചോദ്യത്തിന് മാത്രം പ്രത്യേക തീയതിയും സമയവും പേരും വേണമെങ്കിൽ മുകളിൽ ടിക്ക് ചെയ്യുക.`;

  const formatRangeHint = (start?: string, end?: string) => {
    if (start && end) return `${format12HourTime(start)} – ${format12HourTime(end)}`;
    if (start) return format12HourTime(start);
    return "";
  };

  return (
    <div className={`p-3 sm:p-3.5 rounded-xl border space-y-2.5 ${boxCls}`}>
      <label className="flex items-start gap-2.5 min-h-[44px] cursor-pointer">
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={(e) => {
            const next = e.target.checked;
            onClearError?.();
            if (next && cadenceBucket === "daily") {
              onChange({
                ...value,
                enabled: true,
                parentDailyStartTime: value.parentDailyStartTime || defaultDailyTimes?.parentStart || "",
                parentDailyEndTime: value.parentDailyEndTime || defaultDailyTimes?.parentEnd || "",
                teacherDailyStartTime: value.teacherDailyStartTime || defaultDailyTimes?.teacherStart || "",
                teacherDailyEndTime: value.teacherDailyEndTime || defaultDailyTimes?.teacherEnd || "",
              });
            } else {
              onChange({ ...value, enabled: next });
            }
          }}
          className="w-5 h-5 accent-emerald-600 shrink-0 mt-0.5"
        />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold leading-snug">
            <CalendarClock className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>ഈ ചോദ്യത്തിന് മാത്രം പ്രത്യേക സമയം നൽകണോ? (ഓപ്ഷണൽ)</span>
          </div>
          <span className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {value.enabled ? "പ്രത്യേക സമയം സജീവം" : "നിലവിൽ: ഡിഫോൾട്ട് ക്രമം"}
          </span>
        </div>
      </label>

      {!value.enabled ? (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-7 leading-relaxed">{cadenceDesc}</p>
      ) : (
        <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
          {/* Sadar-only Custom Schedule Label */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold flex flex-wrap items-center gap-1.5">
                <span>പ്രത്യേക സമയത്തിന്റെ പേര് / ലേബൽ</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold inline-flex items-center gap-1">
                  <EyeOff className="w-3 h-3" />
                  <span>(സദറിന് മാത്രം)</span>
                </span>
              </label>
              {value.labelMl && (
                <button
                  type="button"
                  onClick={() => patch({ labelMl: "" })}
                  className="min-h-[36px] px-2 text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  മായ്ക്കുക
                </button>
              )}
            </div>
            <input
              type="text"
              value={value.labelMl}
              onChange={(e) => patch({ labelMl: e.target.value })}
              placeholder="ഉദാ: റമളാൻ സ്പെഷ്യൽ, അവധി ടാസ്ക്, ഘട്ടം 1"
              className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-xs font-bold ${inputCls}`}
            />
          </div>

          {/* Start & End Date-Time Window */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-bold">
                പ്രത്യേക തീയതിയും സമയവും
              </span>
              {target === "both" && (
                <label className="flex items-center gap-2 min-h-[40px] text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={value.useRoleSpecificDates}
                    onChange={(e) => {
                      const useRole = e.target.checked;
                      patch({
                        useRoleSpecificDates: useRole,
                        ...(useRole
                          ? {
                              parentStartAt: value.parentStartAt || value.sharedStartAt,
                              parentEndAt: value.parentEndAt || value.sharedEndAt,
                              teacherStartAt: value.teacherStartAt || value.sharedStartAt,
                              teacherEndAt: value.teacherEndAt || value.sharedEndAt,
                            }
                          : {
                              sharedStartAt: value.sharedStartAt || value.parentStartAt || value.teacherStartAt,
                              sharedEndAt: value.sharedEndAt || value.parentEndAt || value.teacherEndAt,
                            }),
                      });
                    }}
                    className="w-4 h-4 accent-emerald-600 shrink-0"
                  />
                  <span>രക്ഷിതാവിനും ഉസ്താദിനും വെവ്വേറെ നൽകുക</span>
                </label>
              )}
            </div>

            {!(target === "both" && value.useRoleSpecificDates) ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      തുടങ്ങുന്ന തീയതിയും സമയവും
                    </label>
                    {value.sharedStartAt && (
                      <button
                        type="button"
                        onClick={() => patch({ sharedStartAt: "" })}
                        className="min-h-[32px] px-2 text-[11px] font-bold text-slate-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>നീക്കുക</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="datetime-local"
                    value={value.sharedStartAt}
                    onChange={(e) => patch({ sharedStartAt: e.target.value })}
                    aria-label="ചോദ്യം തുടങ്ങുന്ന തീയതിയും സമയവും"
                    className={`w-full min-h-[44px] px-2.5 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      അവസാനിക്കുന്ന തീയതിയും സമയവും
                    </label>
                    {value.sharedEndAt && (
                      <button
                        type="button"
                        onClick={() => patch({ sharedEndAt: "" })}
                        className="min-h-[32px] px-2 text-[11px] font-bold text-slate-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>നീക്കുക</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="datetime-local"
                    value={value.sharedEndAt}
                    onChange={(e) => patch({ sharedEndAt: e.target.value })}
                    aria-label="ചോദ്യം അവസാനിക്കുന്ന തീയതിയും സമയവും"
                    className={`w-full min-h-[44px] px-2.5 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-2">
                  <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 block">
                    രക്ഷിതാവിന്റെ തീയതിയും സമയവും
                  </span>
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        തുടക്കം (Start)
                      </label>
                      <input
                        type="datetime-local"
                        value={value.parentStartAt}
                        onChange={(e) => patch({ parentStartAt: e.target.value })}
                        aria-label="രക്ഷിതാവ് തുടങ്ങുന്ന തീയതിയും സമയവും"
                        className={`w-full min-h-[44px] px-2.5 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        അവസാനം (End)
                      </label>
                      <input
                        type="datetime-local"
                        value={value.parentEndAt}
                        onChange={(e) => patch({ parentEndAt: e.target.value })}
                        aria-label="രക്ഷിതാവ് അവസാനിക്കുന്ന തീയതിയും സമയവും"
                        className={`w-full min-h-[44px] px-2.5 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
                      />
                    </div>
                  </div>
                </div>
                <div className="space-y-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/70 dark:border-slate-800/70">
                  <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 block">
                    ഉസ്താദിന്റെ തീയതിയും സമയവും
                  </span>
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        തുടക്കം (Start)
                      </label>
                      <input
                        type="datetime-local"
                        value={value.teacherStartAt}
                        onChange={(e) => patch({ teacherStartAt: e.target.value })}
                        aria-label="ഉസ്താദ് തുടങ്ങുന്ന തീയതിയും സമയവും"
                        className={`w-full min-h-[44px] px-2.5 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        അവസാനം (End)
                      </label>
                      <input
                        type="datetime-local"
                        value={value.teacherEndAt}
                        onChange={(e) => patch({ teacherEndAt: e.target.value })}
                        aria-label="ഉസ്താദ് അവസാനിക്കുന്ന തീയതിയും സമയവും"
                        className={`w-full min-h-[44px] px-2.5 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Daily Recurring Hours (Daily cadence only) */}
          {cadenceBucket === "daily" && (
            <div className="space-y-2.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-800/80">
              <span className="text-xs font-bold block">
                ദിവസേനയുള്ള ആവർത്തന സമയം (ഓപ്ഷണൽ)
              </span>
              <div className={`grid grid-cols-1 ${target === "both" ? "sm:grid-cols-2" : ""} gap-3.5`}>
                {(target === "parent" || target === "both") && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <label className="text-xs font-bold">രക്ഷിതാവിന്റെ സമയം</label>
                      {formatRangeHint(defaultDailyTimes?.parentStart, defaultDailyTimes?.parentEnd) && (
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                          ഡിഫോൾട്ട്: {formatRangeHint(defaultDailyTimes?.parentStart, defaultDailyTimes?.parentEnd)}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          തുടക്കം
                        </label>
                        <input
                          type="time"
                          value={value.parentDailyStartTime}
                          onChange={(e) => patch({ parentDailyStartTime: e.target.value })}
                          aria-label="രക്ഷിതാവിന്റെ ആരംഭ സമയം"
                          className={`w-full min-h-[44px] px-2.5 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          അവസാനം
                        </label>
                        <input
                          type="time"
                          value={value.parentDailyEndTime}
                          onChange={(e) => patch({ parentDailyEndTime: e.target.value })}
                          aria-label="രക്ഷിതാവിന്റെ അവസാന സമയം"
                          className={`w-full min-h-[44px] px-2.5 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
                        />
                      </div>
                    </div>
                  </div>
                )}
                {(target === "teacher" || target === "both") && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <label className="text-xs font-bold">ഉസ്താദിന്റെ സമയം</label>
                      {formatRangeHint(defaultDailyTimes?.teacherStart, defaultDailyTimes?.teacherEnd) && (
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                          ഡിഫോൾട്ട്: {formatRangeHint(defaultDailyTimes?.teacherStart, defaultDailyTimes?.teacherEnd)}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          തുടക്കം
                        </label>
                        <input
                          type="time"
                          value={value.teacherDailyStartTime}
                          onChange={(e) => patch({ teacherDailyStartTime: e.target.value })}
                          aria-label="ഉസ്താദിന്റെ ആരംഭ സമയം"
                          className={`w-full min-h-[44px] px-2.5 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          അവസാനം
                        </label>
                        <input
                          type="time"
                          value={value.teacherDailyEndTime}
                          onChange={(e) => patch({ teacherDailyEndTime: e.target.value })}
                          aria-label="ഉസ്താദിന്റെ അവസാന സമയം"
                          className={`w-full min-h-[44px] px-2.5 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/40 text-xs font-bold text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default QuestionSpecialWindowEditor;

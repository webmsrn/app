import React from "react";
import { Check, Sparkles, Star } from "lucide-react";
import {
  TarbiyahMcqOption,
  TarbiyahNamazDetailRecord,
  TarbiyahQuestion,
  TarbiyahUiStyle,
} from "../../types";

export interface TarbiyahWidgetFeedbackMeta {
  x?: number;
  y?: number;
  delta?: number;
  isMilestone?: boolean;
}

export interface TarbiyahWidgetOptions {
  uiStyle?: TarbiyahUiStyle;
  onFeedback?: (meta: TarbiyahWidgetFeedbackMeta) => void;
  widgetKey?: string;
  hidePoints?: boolean;
  initialCompleted?: boolean;
  selectedChecklist?: string[];
  initialNamazDetail?: TarbiyahNamazDetailRecord;
  onNamazDetailChange?: (detail: TarbiyahNamazDetailRecord) => void;
  onChecklistChange?: (selectedKeys: string[], totalScore: number) => void;
  onCompletionChange?: (isComplete: boolean) => void;
  onAutoAdvanceReady?: (delayMs?: number) => void;
  onCancelAutoAdvance?: () => void;
}

function extractEventCoords(
  e?:
    | React.SyntheticEvent
    | { clientX?: number; clientY?: number; currentTarget?: EventTarget | null }
): { x: number; y: number } {
  if (
    e &&
    "clientX" in e &&
    typeof e.clientX === "number" &&
    e.clientX > 0 &&
    "clientY" in e &&
    typeof e.clientY === "number" &&
    e.clientY > 0
  ) {
    return { x: e.clientX, y: e.clientY };
  }
  const target = (e && "currentTarget" in e ? e.currentTarget : null) as HTMLElement | null;
  if (target && typeof target.getBoundingClientRect === "function") {
    const r = target.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) {
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
  }
  return {
    x: typeof window !== "undefined" ? window.innerWidth / 2 : 180,
    y: typeof window !== "undefined" ? window.innerHeight * 0.45 : 240,
  };
}

export const PointRewardChip: React.FC<{
  points: number;
  selected?: boolean;
  tone?: "emerald" | "amber" | "rose";
  compact?: boolean;
  themeDark?: boolean;
}> = ({ points, selected = false, tone = "emerald", compact = false, themeDark = false }) => {
  const num = Number(points);
  const display = Number.isFinite(num) ? Number(num.toFixed(2)) : 0;
  const isPositive = display > 0;

  if (!isPositive) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-lg font-mono font-extrabold tabular-nums shrink-0 border ${
          compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
        } ${
          selected && tone === "rose"
            ? "bg-white/20 text-white border-white/30"
            : selected
              ? "bg-white/20 text-white border-white/25"
              : themeDark
                ? "bg-slate-800 text-slate-400 border-slate-700"
                : "bg-slate-100 text-slate-500 border-slate-200"
        }`}
      >
        0
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-lg font-mono font-black tabular-nums shrink-0 border transition-transform ${
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
      } ${
        selected
          ? "bg-amber-400 text-slate-950 border-amber-200 shadow-2xs animate-tarbiyah-token-pop"
          : themeDark
            ? "bg-amber-950/70 text-amber-300 border-amber-700/60"
            : "bg-amber-50 text-amber-800 border-amber-300"
      }`}
    >
      <Star
        className={`${compact ? "w-2.5 h-2.5" : "w-3 h-3"} shrink-0 ${
          selected ? "fill-slate-950 text-slate-950" : "fill-amber-400 text-amber-500"
        }`}
      />
      <span>+{display}</span>
    </span>
  );
};

export const renderQuestionInputWidget = (
  q: TarbiyahQuestion,
  currentVal: number | undefined,
  onChange: (val: number) => void,
  themeDark: boolean,
  options?: TarbiyahWidgetOptions
) => {
  const isGamified = options?.uiStyle === "gamified";
  const hidePoints = Boolean(options?.hidePoints);
  const emitFeedback = options?.onFeedback;
  const hasVal = typeof currentVal === "number" && !Number.isNaN(currentVal);
  const numVal = hasVal ? currentVal : 0;

  const firePointTap = (
    e: React.SyntheticEvent | undefined,
    nextVal: number,
    explicitDelta?: number,
    isMilestone?: boolean
  ) => {
    if (!emitFeedback) return;
    const coords = extractEventCoords(e);
    const delta =
      explicitDelta !== undefined
        ? explicitDelta
        : nextVal > numVal
          ? Number((nextVal - numVal).toFixed(2))
          : 0;
    emitFeedback({ ...coords, delta, isMilestone });
  };

  // 1. STARS (1..10 stars mapped proportionally to maxPoints, 44px touch target)
  if (q.answerType === "stars") {
    const legacyPps = q.pointsPerStar != null ? Math.max(1, Number(q.pointsPerStar) || 1) : null;
    const starCount = Math.min(
      10,
      Math.max(
        1,
        Number(q.starCount) ||
          (legacyPps ? Math.min(Math.max(1, Math.round((Number(q.maxPoints) || 5) / legacyPps)), 10) : 5)
      )
    );
    const effMax =
      legacyPps !== null && !(Number(q.maxPoints) > 0)
        ? starCount * legacyPps
        : Math.max(1, Number(q.maxPoints) || (legacyPps ? starCount * legacyPps : starCount));

    const pointsForStar = (starNum: number): number => {
      if (starNum === starCount) return effMax;
      if (legacyPps !== null && effMax === starCount * legacyPps) {
        return starNum * legacyPps;
      }
      if (effMax < starCount) {
        return Number(((starNum / starCount) * effMax).toFixed(1));
      }
      return Math.round((starNum / starCount) * effMax);
    };

    return (
      <div className="space-y-1.5 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {Array.from({ length: starCount }, (_, i) => i + 1).map((starNum) => {
            const starPts = pointsForStar(starNum);
            const active = hasVal && numVal >= starPts;
            return (
              <button
                key={starNum}
                type="button"
                onClick={(e) => {
                  onChange(starPts);
                  options?.onCompletionChange?.(true);
                  options?.onAutoAdvanceReady?.(360);
                  firePointTap(e, starPts, undefined, starNum === starCount && starPts > numVal);
                }}
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition cursor-pointer ${
                  isGamified ? "active:scale-[0.93]" : ""
                } ${
                  active
                    ? isGamified
                      ? "bg-amber-400 border-amber-300 text-slate-950 shadow-xs"
                      : themeDark
                        ? "bg-amber-950/50 border-amber-600/60 text-amber-400"
                        : "bg-amber-50 border-amber-300 text-amber-500"
                    : themeDark
                      ? "bg-slate-900 border-slate-800 text-slate-600 hover:text-slate-400"
                      : "bg-white border-slate-200 text-slate-300 hover:text-amber-400"
                }`}
                title={hidePoints ? `${starNum} ⭐` : `${starNum} ⭐ (${starPts} pt)`}
              >
                <Star className={`w-5 h-5 ${active ? "fill-current animate-tarbiyah-token-pop" : ""}`} />
              </button>
            );
          })}
          {!hidePoints && isGamified && (
            <div className="ml-auto">
              <PointRewardChip points={numVal} selected={numVal > 0} themeDark={themeDark} />
            </div>
          )}
        </div>
        {!hidePoints && !isGamified && effMax !== starCount && (
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            ആകെ {starCount} ⭐ · പരമാവധി {effMax} pt
          </div>
        )}
      </div>
    );
  }

  // 2. NAMAZ OPTIONS (Mode 1 Simple, Mode 2 5-Waqt, Mode 3 5-Waqt + Rawatib)
  if (q.answerType === "namaz_options") {
    const config = q.namazConfig || { mode: "five_waqt" };
    const mode = config.mode || "five_waqt";

    if (mode === "simple") {
      const yesFallback = q.options?.find((o) => o.label === "yes" || o.labelMl?.includes("നിസ്കരിച്ചു"));
      const noFallback = q.options?.find((o) => o.label === "no" || o.labelMl?.trim() === "ഇല്ല");
      const yesPt =
        config.simplePoints?.yes !== undefined
          ? Number(config.simplePoints.yes)
          : Number(yesFallback?.points ?? 10);
      const noPt =
        config.simplePoints?.no !== undefined
          ? Number(config.simplePoints.no)
          : Number(noFallback?.points ?? 0);
      const opts = [
        { label: "yes", labelMl: "നിസ്കരിച്ചു", points: Number.isFinite(yesPt) ? yesPt : 10 },
        { label: "no", labelMl: "ഇല്ല", points: Number.isFinite(noPt) ? noPt : 0 },
      ];
      return (
        <div className="grid grid-cols-2 gap-2 pt-1">
          {opts.map((opt, idx) => {
            const isSelected = hasVal && currentVal === opt.points;
            return (
              <button
                key={idx}
                type="button"
                onClick={(e) => {
                  onChange(opt.points);
                  options?.onCompletionChange?.(true);
                  options?.onAutoAdvanceReady?.(360);
                  firePointTap(e, opt.points, !isSelected && opt.points > 0 ? opt.points : 0);
                }}
                className={`min-h-[48px] px-3 py-2 rounded-xl text-xs font-bold transition border cursor-pointer flex items-center justify-between gap-2 ${
                  isGamified ? "active:scale-[0.97]" : ""
                } ${
                  isSelected
                    ? opt.points === 0 && isGamified
                      ? "bg-rose-600 text-white border-rose-500"
                      : "bg-emerald-600 text-white border-emerald-500 shadow-xs"
                    : themeDark
                      ? "bg-slate-900 text-slate-200 border-slate-800"
                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {(isGamified || hidePoints) && isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  <span>{opt.labelMl}</span>
                </span>
                {!hidePoints && (
                  isGamified ? (
                    <PointRewardChip
                      points={opt.points}
                      selected={isSelected}
                      tone={opt.points === 0 ? "rose" : "emerald"}
                      themeDark={themeDark}
                    />
                  ) : (
                    <span className="font-mono text-[11px] tabular-nums">{opt.points} pt</span>
                  )
                )}
              </button>
            );
          })}
        </div>
      );
    }

    return (
      <NamazMultiWaqtWidget
        key={options?.widgetKey || q.id}
        question={q}
        currentVal={currentVal}
        onChange={onChange}
        themeDark={themeDark}
        uiStyle={options?.uiStyle}
        hidePoints={hidePoints}
        initialCompleted={options?.initialCompleted}
        initialNamazDetail={options?.initialNamazDetail}
        onNamazDetailChange={options?.onNamazDetailChange}
        onCompletionChange={options?.onCompletionChange}
        onAutoAdvanceReady={options?.onAutoAdvanceReady}
        onCancelAutoAdvance={options?.onCancelAutoAdvance}
        onFeedback={emitFeedback}
      />
    );
  }

  // 3B. MULTI-TICK WEIGHTED CHECKLIST POINTS (NO AUTO-ADVANCE)
  if (q.answerType === "checklist_points" && q.options && q.options.length > 0) {
    return (
      <ChecklistMultiWidget
        key={options?.widgetKey || q.id}
        question={q}
        currentVal={currentVal}
        selectedChecklist={options?.selectedChecklist}
        onChange={onChange}
        onChecklistChange={options?.onChecklistChange}
        onCompletionChange={options?.onCompletionChange}
        themeDark={themeDark}
        uiStyle={options?.uiStyle}
        hidePoints={hidePoints}
        initialCompleted={options?.initialCompleted}
        onFeedback={emitFeedback}
      />
    );
  }

  // 3. MCQ POINTS
  if (q.answerType === "mcq_points" && q.options && q.options.length > 0) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
        {q.options.map((opt, oIdx) => {
          const isSelected = hasVal && currentVal === opt.points;
          return (
            <button
              key={`${opt.label || opt.labelMl}_${oIdx}`}
              type="button"
              onClick={(e) => {
                onChange(opt.points);
                options?.onCompletionChange?.(true);
                options?.onAutoAdvanceReady?.(360);
                firePointTap(e, opt.points, !isSelected && opt.points > 0 ? opt.points : 0);
              }}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-left transition border cursor-pointer flex items-center justify-between gap-2 ${
                isGamified ? "active:scale-[0.97]" : ""
              } ${
                isSelected
                  ? "bg-emerald-600 text-white border-emerald-500 shadow-xs"
                  : themeDark
                    ? "bg-slate-900 text-slate-200 border-slate-800 hover:border-slate-700"
                    : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                {hidePoints && isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span className="leading-snug break-words">{opt.labelMl || opt.label}</span>
              </span>
              {!hidePoints && (
                isGamified ? (
                  <PointRewardChip points={opt.points} selected={isSelected} themeDark={themeDark} />
                ) : (
                  <span className={`text-[11px] font-mono font-bold shrink-0 tabular-nums ${isSelected ? "text-emerald-50" : "text-emerald-700 dark:text-emerald-400"}`}>
                    {opt.points} pt
                  </span>
                )
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // 4. EMOJI SLIDER
  if (q.answerType === "slider") {
    const max = q.maxPoints || 10;
    const step = Math.max(1, Number(q.stepSize) || 1);
    const ratio = max > 0 ? numVal / max : 0;
    const defaultTiers = ["ശ്രദ്ധിക്കണം", "ശരാശരി", "നല്ലത്", "വളരെ നല്ലത്", "അത്യുത്തമം"];
    const tiers = Array.isArray(q.tierLabels) && q.tierLabels.length >= 5 ? q.tierLabels : defaultTiers;
    const emoji = ratio >= 0.9 ? "🌟" : ratio >= 0.75 ? "😃" : ratio >= 0.5 ? "🙂" : ratio >= 0.25 ? "😐" : "😟";
    const labelText =
      ratio >= 0.9 ? tiers[4] :
      ratio >= 0.75 ? tiers[3] :
      ratio >= 0.5 ? tiers[2] :
      ratio >= 0.25 ? tiers[1] :
      tiers[0];
    const midSnap = Math.min(max, Math.round((max * 0.5) / step) * step);

    return (
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-bold">
            <span className="text-base">{emoji}</span>
            <span className={themeDark ? "text-slate-200" : "text-slate-700"}>{labelText}</span>
          </span>
          {!hidePoints && (
            isGamified ? (
              <PointRewardChip points={numVal} selected={numVal > 0} themeDark={themeDark} />
            ) : (
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {numVal} / {max} pt
              </span>
            )
          )}
        </div>
        <input
          type="range"
          min="0"
          max={max}
          step={step}
          value={numVal}
          onChange={(e) => {
            const v = Number(e.target.value);
            onChange(v);
            options?.onCompletionChange?.(true);
            options?.onCancelAutoAdvance?.();
            firePointTap(e, v);
          }}
          onMouseUp={() => {
            options?.onCompletionChange?.(true);
            options?.onAutoAdvanceReady?.(480);
          }}
          onTouchEnd={() => {
            options?.onCompletionChange?.(true);
            options?.onAutoAdvanceReady?.(480);
          }}
          onKeyUp={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Enter") {
              options?.onCompletionChange?.(true);
              options?.onAutoAdvanceReady?.(520);
            }
          }}
          className="w-full accent-emerald-600 cursor-pointer h-3 bg-slate-200 dark:bg-slate-800 rounded-lg"
        />
        <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
          <button
            type="button"
            onClick={(e) => {
              onChange(0);
              options?.onCompletionChange?.(true);
              options?.onAutoAdvanceReady?.(360);
              firePointTap(e, 0, 0);
            }}
            className="min-h-[40px] px-2 hover:text-emerald-600 cursor-pointer"
          >
            {hidePoints ? "0%" : isGamified ? "0" : "0 pt"}
          </button>
          <button
            type="button"
            onClick={(e) => {
              onChange(midSnap);
              options?.onCompletionChange?.(true);
              options?.onAutoAdvanceReady?.(360);
              firePointTap(e, midSnap);
            }}
            className="min-h-[40px] px-2 hover:text-emerald-600 cursor-pointer"
          >
            {hidePoints ? "50%" : `50% (${midSnap})`}
          </button>
          <button
            type="button"
            onClick={(e) => {
              onChange(max);
              options?.onCompletionChange?.(true);
              options?.onAutoAdvanceReady?.(360);
              firePointTap(e, max, max > numVal ? max - numVal : 0, max > numVal);
            }}
            className="min-h-[40px] px-2 hover:text-emerald-600 cursor-pointer font-bold text-emerald-700 dark:text-emerald-400"
          >
            {hidePoints ? "100%" : `100% (${max})`}
          </button>
        </div>
      </div>
    );
  }

  // 5. YES / NO / PARTIAL
  if (q.answerType === "yes_no") {
    const fullPts = q.maxPoints || 5;
    const halfPts = Math.round(fullPts / 2);
    const defaultYesNo: TarbiyahMcqOption[] = [
      { label: "yes", labelMl: "✓ ഉണ്ട്", points: fullPts },
      { label: "partial", labelMl: "ഭാഗികം", points: halfPts },
      { label: "no", labelMl: "✕ ഇല്ല", points: 0 },
    ];
    const opts = q.options && q.options.length > 0 ? q.options : defaultYesNo;
    const maxOptLen = opts.reduce(
      (maxLen, o) => Math.max(maxLen, String(o.labelMl || o.label || "").trim().length),
      0
    );
    const useWideOptionRows = opts.length > 3 || maxOptLen > 8;
    return (
      <div
        className={`grid gap-2 pt-1 ${
          useWideOptionRows
            ? "grid-cols-1 sm:grid-cols-2"
            : opts.length === 2
              ? "grid-cols-2"
              : "grid-cols-3"
        }`}
      >
        {opts.map((opt, idx) => {
          const isSelected = hasVal && currentVal === opt.points;
          const activeColor =
            opt.points === 0
              ? "bg-rose-600 text-white border-rose-500"
              : idx === 0
                ? "bg-emerald-600 text-white border-emerald-500"
                : "bg-amber-600 text-white border-amber-500";
          const compactStacked = !useWideOptionRows && opts.length === 3 && isGamified && !hidePoints;
          return (
            <button
              key={`${opt.label || opt.labelMl}_${idx}`}
              type="button"
              onClick={(e) => {
                onChange(opt.points);
                options?.onCompletionChange?.(true);
                options?.onAutoAdvanceReady?.(360);
                firePointTap(e, opt.points, !isSelected && opt.points > 0 ? opt.points : 0);
              }}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold transition border cursor-pointer tabular-nums active:scale-[0.97] flex gap-1.5 ${
                compactStacked
                  ? "flex-col sm:flex-row items-center justify-center sm:justify-between text-center sm:text-left"
                  : isGamified && !hidePoints
                    ? "items-center justify-between text-left"
                    : "items-center justify-center text-center"
              } ${
                isSelected
                  ? activeColor
                  : themeDark
                    ? "bg-slate-900 text-slate-200 border-slate-800"
                    : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
              }`}
            >
              {hidePoints ? (
                <span className="leading-snug break-words">{opt.labelMl || opt.label}</span>
              ) : isGamified ? (
                <>
                  <span className="leading-snug break-words min-w-0">{opt.labelMl || opt.label}</span>
                  <PointRewardChip
                    points={opt.points}
                    selected={isSelected}
                    tone={opt.points === 0 ? "rose" : "emerald"}
                    compact
                    themeDark={themeDark}
                  />
                </>
              ) : (
                <span className="leading-snug break-words">
                  {opt.labelMl || opt.label} ({opt.points})
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // 6. GRADE PILLS
  if (q.answerType === "grade_pills") {
    const max = q.maxPoints || 10;
    const defaultGrades: TarbiyahMcqOption[] = [
      { label: "A+", labelMl: "A+", points: max },
      { label: "A", labelMl: "A", points: Math.round(max * 0.8) },
      { label: "B", labelMl: "B", points: Math.round(max * 0.65) },
      { label: "C", labelMl: "C", points: Math.round(max * 0.5) },
      { label: "D", labelMl: "D", points: Math.round(max * 0.35) },
    ];
    const grades = q.options && q.options.length > 0 ? q.options : defaultGrades;
    return (
      <div className="flex items-center gap-1.5 pt-1 flex-wrap">
        {grades.map((g, gIdx) => {
          const isSelected = hasVal && currentVal === g.points;
          return (
            <button
              key={`${g.label || g.labelMl}_${gIdx}`}
              type="button"
              onClick={(e) => {
                onChange(g.points);
                options?.onCompletionChange?.(true);
                options?.onAutoAdvanceReady?.(360);
                firePointTap(e, g.points, !isSelected && g.points > 0 ? g.points : 0, gIdx === 0 && !isSelected);
              }}
              className={`flex-1 min-w-[54px] min-h-[44px] px-2 py-1 rounded-xl text-xs font-bold transition border cursor-pointer text-center flex flex-col items-center justify-center gap-0.5 ${
                isGamified ? "active:scale-[0.96]" : ""
              } ${
                isSelected
                  ? "bg-emerald-600 text-white border-emerald-500 shadow-xs"
                  : themeDark
                    ? "bg-slate-900 text-slate-200 border-slate-800"
                    : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="leading-tight break-words max-w-full font-black">{g.labelMl || g.label}</div>
              {!hidePoints && (
                isGamified ? (
                  <PointRewardChip points={g.points} selected={isSelected} compact themeDark={themeDark} />
                ) : (
                  <div className="text-[10px] opacity-80 font-mono tabular-nums">{g.points}p</div>
                )
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // 7. NUMERIC STEPPER + QUICK PRESETS
  const max = q.maxPoints || 10;
  const step = Math.max(1, Number(q.stepSize) || 1);
  const presets = Array.isArray(q.quickPresets) && q.quickPresets.length > 0 ? q.quickPresets : [];
  return (
    <div className="space-y-2 pt-1">
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={(e) => {
            const v = Math.max(0, numVal - step);
            onChange(v);
            options?.onCompletionChange?.(true);
            options?.onCancelAutoAdvance?.();
            firePointTap(e, v, 0);
          }}
          className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm font-black transition cursor-pointer flex items-center justify-center"
        >
          -{step > 1 ? step : ""}
        </button>
        <input
          type="number"
          inputMode="numeric"
          min="0"
          max={max}
          step={step}
          value={hasVal ? currentVal : ""}
          placeholder="0"
          onChange={(e) => {
            const v = Math.min(max, Math.max(0, parseInt(e.target.value, 10) || 0));
            onChange(v);
            options?.onCompletionChange?.(e.target.value.trim().length > 0);
            options?.onCancelAutoAdvance?.();
            firePointTap(e, v);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && hasVal) {
              options?.onCompletionChange?.(true);
              options?.onAutoAdvanceReady?.(280);
            }
          }}
          className={`w-20 min-h-[44px] text-center font-mono font-bold text-sm rounded-xl border tabular-nums ${
            themeDark ? "bg-slate-950 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
          }`}
        />
        <button
          type="button"
          onClick={(e) => {
            const v = Math.min(max, numVal + step);
            onChange(v);
            options?.onCompletionChange?.(true);
            options?.onCancelAutoAdvance?.();
            firePointTap(e, v, v > numVal ? v - numVal : 0);
          }}
          className={`min-w-[44px] min-h-[44px] rounded-xl text-sm font-black transition cursor-pointer flex items-center justify-center ${
            isGamified
              ? "bg-emerald-600 hover:bg-emerald-700 text-white active:scale-[0.95]"
              : "bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
          }`}
        >
          +{step > 1 ? step : ""}
        </button>
        {!hidePoints && (
          isGamified ? (
            <PointRewardChip points={numVal} selected={numVal > 0} themeDark={themeDark} />
          ) : (
            <span className="text-xs text-slate-500 font-mono tabular-nums">/ {max} pt</span>
          )
        )}
      </div>
      {presets.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((pVal, pIdx) => {
            const clamped = Math.min(max, Math.max(0, pVal));
            const active = hasVal && currentVal === clamped;
            return (
              <button
                key={`${clamped}_${pIdx}`}
                type="button"
                onClick={(e) => {
                  onChange(clamped);
                  options?.onCompletionChange?.(true);
                  options?.onAutoAdvanceReady?.(360);
                  firePointTap(e, clamped, !active && clamped > 0 ? clamped : 0);
                }}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-mono font-bold border transition cursor-pointer tabular-nums flex items-center gap-1.5 ${
                  isGamified ? "active:scale-[0.96]" : ""
                } ${
                  active
                    ? "bg-emerald-600 text-white border-emerald-500"
                    : themeDark
                      ? "bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700"
                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
                }`}
              >
                {hidePoints ? (
                  <span>{clamped}</span>
                ) : isGamified ? (
                  <PointRewardChip points={clamped} selected={active} compact themeDark={themeDark} />
                ) : (
                  <span>{clamped} pt</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface NamazMultiWaqtWidgetProps {
  question: TarbiyahQuestion;
  currentVal: number | undefined;
  onChange: (val: number) => void;
  themeDark: boolean;
  uiStyle?: TarbiyahUiStyle;
  hidePoints?: boolean;
  initialCompleted?: boolean;
  initialNamazDetail?: TarbiyahNamazDetailRecord;
  onNamazDetailChange?: (detail: TarbiyahNamazDetailRecord) => void;
  onCompletionChange?: (isComplete: boolean) => void;
  onAutoAdvanceReady?: (delayMs?: number) => void;
  onCancelAutoAdvance?: () => void;
  onFeedback?: (meta: TarbiyahWidgetFeedbackMeta) => void;
}

const NamazMultiWaqtWidget: React.FC<NamazMultiWaqtWidgetProps> = ({
  question,
  currentVal,
  onChange,
  themeDark,
  uiStyle = "classic",
  hidePoints = false,
  initialCompleted = false,
  initialNamazDetail,
  onNamazDetailChange,
  onCompletionChange,
  onAutoAdvanceReady,
  onCancelAutoAdvance,
  onFeedback,
}) => {
  const isGamified = uiStyle === "gamified";
  const config = question.namazConfig || { mode: "five_waqt" };
  const isRawatib = config.mode === "five_waqt_rawatib";
  const isSimpleSunnath = isRawatib && config.rawatibStyle === "simple_binary";
  const fardPts = config.fardPoints || { jamaath: 2, adaa: 1.5, qaza: 1, missed: 0 };
  const rawPtNum = Number(config.rawatibPoints);
  const rawPt = Number.isFinite(rawPtNum) && rawPtNum >= 0 ? rawPtNum : 1;
  const simpleRwWaqts = config.simpleRawatibWaqts || {
    subh: true,
    dhuhr: true,
    asr: true,
    maghrib: true,
    isha: true,
  };
  const rwCfg = config.rawatibWaqtConfig || {
    subh: true,
    dhuhrBefore: true,
    dhuhrAfter: true,
    asr: false,
    maghrib: true,
    isha: true,
  };
  const extraItems = React.useMemo(
    () =>
      isRawatib && Array.isArray(config.extraWaqtItems)
        ? config.extraWaqtItems.filter(
            (it) =>
              it &&
              String(it.labelMl || "").trim().length > 0 &&
              Number(it.points) > 0 &&
              Array.isArray(it.waqts) &&
              it.waqts.length > 0
          )
        : [],
    [isRawatib, config.extraWaqtItems]
  );

  const prayers: Array<{
    id: "subh" | "dhuhr" | "asr" | "maghrib" | "isha";
    name: string;
    simpleSunnathEnabled: boolean;
    rawatib: Array<{ id: string; label: string }>;
  }> = [
    {
      id: "subh",
      name: "സുബ്ഹ്",
      simpleSunnathEnabled: isSimpleSunnath && simpleRwWaqts.subh !== false,
      rawatib: isRawatib && !isSimpleSunnath && rwCfg.subh !== false ? [{ id: "subh_before", label: "മുമ്പ് 2 സുന്നത്ത്" }] : [],
    },
    {
      id: "dhuhr",
      name: "ളുഹർ",
      simpleSunnathEnabled: isSimpleSunnath && simpleRwWaqts.dhuhr !== false,
      rawatib: isRawatib && !isSimpleSunnath
        ? [
            ...(rwCfg.dhuhrBefore !== false
              ? config.dhuhrBeforeDouble
                ? [
                    { id: "dhuhr_before1", label: "മുമ്പ് 2" },
                    { id: "dhuhr_before2", label: "മുമ്പ് 2 കൂടി" },
                  ]
                : [{ id: "dhuhr_before", label: "മുമ്പ് 2" }]
              : []),
            ...(rwCfg.dhuhrAfter !== false ? [{ id: "dhuhr_after", label: "ശേഷം 2" }] : []),
          ]
        : [],
    },
    {
      id: "asr",
      name: "അസർ",
      simpleSunnathEnabled: isSimpleSunnath && simpleRwWaqts.asr !== false,
      rawatib: isRawatib && !isSimpleSunnath && rwCfg.asr === true ? [{ id: "asr_before", label: "മുമ്പ് 2" }] : [],
    },
    {
      id: "maghrib",
      name: "മഗ്രിബ്",
      simpleSunnathEnabled: isSimpleSunnath && simpleRwWaqts.maghrib !== false,
      rawatib: isRawatib && !isSimpleSunnath && rwCfg.maghrib !== false ? [{ id: "maghrib_after", label: "ശേഷം 2" }] : [],
    },
    {
      id: "isha",
      name: "ഇശാ",
      simpleSunnathEnabled: isSimpleSunnath && simpleRwWaqts.isha !== false,
      rawatib: isRawatib && !isSimpleSunnath && rwCfg.isha !== false ? [{ id: "isha_after", label: "ശേഷം 2" }] : [],
    },
  ];

  const [statuses, setStatuses] = React.useState<Record<string, string>>(initialNamazDetail?.statuses || {});
  const [simpleSunnathChoice, setSimpleSunnathChoice] = React.useState<Record<string, "yes" | "no" | undefined>>(
    initialNamazDetail?.simpleSunnathChoice || {}
  );
  const [rawatibMap, setRawatibMap] = React.useState<Record<string, boolean>>(initialNamazDetail?.rawatibMap || {});
  const [extraMap, setExtraMap] = React.useState<Record<string, boolean>>(initialNamazDetail?.extraMap || {});

  const initialDetailJson = React.useMemo(
    () => (initialNamazDetail ? JSON.stringify(initialNamazDetail) : ""),
    [initialNamazDetail]
  );

  React.useEffect(() => {
    if (initialNamazDetail) {
      setStatuses(initialNamazDetail.statuses || {});
      setSimpleSunnathChoice(initialNamazDetail.simpleSunnathChoice || {});
      setRawatibMap(initialNamazDetail.rawatibMap || {});
      setExtraMap(initialNamazDetail.extraMap || {});
    } else if (currentVal === undefined) {
      setStatuses({});
      setSimpleSunnathChoice({});
      setRawatibMap({});
      setExtraMap({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDetailJson, currentVal]);

  const computeIsComplete = (
    stMap: Record<string, string>,
    simpleChoiceMap: Record<string, "yes" | "no" | undefined>
  ) => {
    const allFardSelected = prayers.every((p) => Boolean(stMap[p.id]));
    const allSimpleSunnathSelected =
      !isSimpleSunnath ||
      prayers.every((p) => !p.simpleSunnathEnabled || Boolean(simpleChoiceMap[p.id]));
    return allFardSelected && allSimpleSunnathSelected;
  };

  const hasOptionalCheckboxes = (isRawatib && !isSimpleSunnath) || extraItems.length > 0;
  const fardDoneCount = prayers.filter((p) => Boolean(statuses[p.id])).length;
  const simpleSunnathRequiredCount = isSimpleSunnath
    ? prayers.filter((p) => p.simpleSunnathEnabled).length
    : 0;
  const simpleSunnathDoneCount = isSimpleSunnath
    ? prayers.filter((p) => p.simpleSunnathEnabled && Boolean(simpleSunnathChoice[p.id])).length
    : 0;
  const isNowCompleteLocally = computeIsComplete(statuses, simpleSunnathChoice);
  const showAllDoneBadge = isNowCompleteLocally || (initialCompleted && currentVal !== undefined && fardDoneCount === 0);

  const computeAndEmit = (
    stMap: Record<string, string>,
    simpleChoiceMap: Record<string, "yes" | "no" | undefined>,
    rwMap: Record<string, boolean>,
    exMap: Record<string, boolean>,
    wasCheckboxClick: boolean = false
  ) => {
    let sum = 0;
    const validWaqtIds = new Set(["subh", "dhuhr", "asr", "maghrib", "isha"]);
    Object.entries(stMap).forEach(([wId, st]) => {
      if (!validWaqtIds.has(wId) || !st) return;
      if (st === "jamaath") sum += Math.max(0, Number(fardPts.jamaath) || 0);
      else if (st === "adaa") sum += Math.max(0, Number(fardPts.adaa) || 0);
      else if (st === "qaza") sum += Math.max(0, Number(fardPts.qaza) || 0);
      else sum += Math.max(0, Number(fardPts.missed) || 0);
    });
    if (isRawatib) {
      if (isSimpleSunnath) {
        (["subh", "dhuhr", "asr", "maghrib", "isha"] as const).forEach((wId) => {
          if (simpleRwWaqts[wId] !== false && simpleChoiceMap[wId] === "yes") {
            sum += rawPt;
          }
        });
      } else {
        const enabledRawatibIds = new Set<string>();
        prayers.forEach((p) => p.rawatib.forEach((rw) => enabledRawatibIds.add(rw.id)));
        Object.entries(rwMap).forEach(([rwId, checked]) => {
          if (checked && enabledRawatibIds.has(rwId)) sum += rawPt;
        });
      }
      extraItems.forEach((item) => {
        const pt = Number(item.points) || 0;
        if (pt <= 0) return;
        item.waqts.forEach((waqtId) => {
          const key = `${waqtId}__${item.id}`;
          if (exMap[key]) sum += pt;
        });
      });
    }
    const completeNow = computeIsComplete(stMap, simpleChoiceMap);
    onNamazDetailChange?.({
      statuses: stMap,
      simpleSunnathChoice: simpleChoiceMap,
      rawatibMap: rwMap,
      extraMap: exMap,
    });
    onCompletionChange?.(completeNow);
    onChange(Number(sum.toFixed(2)));
    if (completeNow) {
      // Wait slightly longer when optional checkbox rawatib/extras are present so user can finish checking them
      onAutoAdvanceReady?.(hasOptionalCheckboxes ? (wasCheckboxClick ? 900 : 1400) : 420);
    } else {
      onCancelAutoAdvance?.();
    }
  };

  const handleStatusChange = (
    prayerId: string,
    status: string,
    btnPt: number,
    e?: React.SyntheticEvent
  ) => {
    const prevSt = statuses[prayerId];
    const nextSt = { ...statuses, [prayerId]: status };
    setStatuses(nextSt);
    computeAndEmit(nextSt, simpleSunnathChoice, rawatibMap, extraMap, false);
    if (onFeedback) {
      const coords = extractEventCoords(e);
      const earned = prevSt !== status && btnPt > 0 ? btnPt : 0;
      onFeedback({ ...coords, delta: earned });
    }
  };

  const handleSimpleSunnathSelect = (
    prayerId: string,
    choice: "yes" | "no",
    e?: React.SyntheticEvent
  ) => {
    const prevChoice = simpleSunnathChoice[prayerId];
    const nextChoice = { ...simpleSunnathChoice, [prayerId]: choice };
    setSimpleSunnathChoice(nextChoice);
    computeAndEmit(statuses, nextChoice, rawatibMap, extraMap, false);
    if (onFeedback) {
      const coords = extractEventCoords(e);
      const earned = choice === "yes" && prevChoice !== "yes" && rawPt > 0 ? rawPt : 0;
      onFeedback({ ...coords, delta: earned });
    }
  };

  const handleRawatibToggle = (slotId: string, e?: React.SyntheticEvent) => {
    const turningOn = !rawatibMap[slotId];
    const nextRw = { ...rawatibMap, [slotId]: turningOn };
    setRawatibMap(nextRw);
    computeAndEmit(statuses, simpleSunnathChoice, nextRw, extraMap, true);
    if (onFeedback) {
      const coords = extractEventCoords(e);
      onFeedback({ ...coords, delta: turningOn && rawPt > 0 ? rawPt : 0 });
    }
  };

  const handleExtraToggle = (
    waqtId: string,
    itemId: string,
    itemPts: number,
    e?: React.SyntheticEvent
  ) => {
    const key = `${waqtId}__${itemId}`;
    const turningOn = !extraMap[key];
    const nextEx = { ...extraMap, [key]: turningOn };
    setExtraMap(nextEx);
    computeAndEmit(statuses, simpleSunnathChoice, rawatibMap, nextEx, true);
    if (onFeedback) {
      const coords = extractEventCoords(e);
      onFeedback({ ...coords, delta: turningOn && itemPts > 0 ? itemPts : 0 });
    }
  };

  const waqtCardRefs = React.useRef<Record<string, HTMLDivElement | null>>({});

  const waqtStates = prayers.map((p) => {
    const fardDone = Boolean(statuses[p.id]);
    const sunnathNeeded = p.simpleSunnathEnabled;
    const sunnathDone = !sunnathNeeded || Boolean(simpleSunnathChoice[p.id]);
    const isComplete = fardDone && sunnathDone;
    const isPartial = fardDone && !sunnathDone;
    return {
      prayer: p,
      fardDone,
      sunnathNeeded,
      sunnathDone,
      isComplete,
      isPartial,
    };
  });

  const incompleteStates = waqtStates.filter((w) => !w.isComplete);
  const firstIncompleteWaqt = incompleteStates[0]?.prayer;
  const scrollToWaqt = (waqtId: string) => {
    const el = waqtCardRefs.current[waqtId];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  return (
    <div className="space-y-3 pt-1">
      {/* Header + 5-Waqt Quick-Status Jump Bar */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <span className={themeDark ? "text-slate-300" : "text-slate-600"}>
            {isSimpleSunnath
              ? "5 വക്ത് ഫർളും സുന്നത്തും രേഖപ്പെടുത്തുക:"
              : "5 വക്ത് നിസ്കാരവും രേഖപ്പെടുത്തുക:"}
          </span>
          <span
            className={`font-mono tabular-nums text-[11px] font-extrabold px-2 py-0.5 rounded-lg border ${
              showAllDoneBadge
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-800 border-amber-200"
            }`}
          >
            {showAllDoneBadge
              ? "5/5 പൂർത്തി ✓"
              : `${incompleteStates.length} വക്ത് ബാക്കി`}
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {waqtStates.map(({ prayer: p, isComplete, isPartial }, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => scrollToWaqt(p.id)}
              className={`min-h-[40px] px-0.5 py-1.5 rounded-xl border text-[10px] font-extrabold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition active:scale-[0.96] ${
                isComplete
                  ? "bg-emerald-600 text-white border-emerald-500 shadow-2xs"
                  : isPartial
                    ? "bg-amber-100 text-amber-900 border-amber-400"
                    : themeDark
                      ? "bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500"
                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
              }`}
              title={`${p.name} - ${isComplete ? "പൂർത്തി" : isPartial ? "സുന്നത്ത് ബാക്കി" : "ബാക്കി"}`}
            >
              <span className="leading-tight text-center break-words max-w-full">{p.name}</span>
              <span className="text-[10px] font-mono leading-none opacity-90">
                {isComplete ? "✓" : isPartial ? "!" : idx + 1}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Individual Waqt Cards */}
      <div className="space-y-2.5">
        {waqtStates.map(({ prayer: p, fardDone, sunnathNeeded, sunnathDone, isComplete, isPartial }, idx) => {
          const curSt = statuses[p.id];
          const waqtExtras = extraItems.filter((it) => it.waqts.includes(p.id));
          const hasOptionalItems = (isRawatib && !isSimpleSunnath && p.rawatib.length > 0) || waqtExtras.length > 0;
          const cardClass = isComplete
            ? themeDark
              ? "bg-emerald-950/30 border-emerald-700/70"
              : "bg-emerald-50/45 border-emerald-300"
            : isPartial
              ? themeDark
                ? "bg-amber-950/30 border-amber-500/80"
                : "bg-amber-50/45 border-amber-400"
              : themeDark
                ? "bg-slate-900 border-slate-700"
                : "bg-white border-slate-200";

          return (
            <div
              key={p.id}
              ref={(el) => {
                waqtCardRefs.current[p.id] = el;
              }}
              className={`p-3 rounded-2xl border space-y-2.5 transition scroll-mt-24 ${cardClass}`}
            >
              {/* Waqt Header + Mandatory Fard Status */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg text-[11px] font-mono font-black flex items-center justify-center shrink-0 ${
                        isComplete
                          ? "bg-emerald-600 text-white"
                          : isPartial
                            ? "bg-amber-500 text-white"
                            : themeDark
                              ? "bg-slate-800 text-slate-300"
                              : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {isComplete ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                    </span>
                    <span className={`text-sm font-black ${themeDark ? "text-slate-100" : "text-slate-900"}`}>
                      {p.name}
                    </span>
                  </div>

                  {isComplete ? (
                    <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100/90 border border-emerald-200 px-2 py-0.5 rounded-md flex items-center gap-1 shrink-0">
                      <Check className="w-3 h-3" />
                      <span>പൂർത്തി</span>
                    </span>
                  ) : isPartial ? (
                    <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md shrink-0">
                      സുന്നത്ത് ബാക്കി!
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md shrink-0">
                      നിർബന്ധം · ബാക്കി
                    </span>
                  )}
                </div>

                {/* Fard Section */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold px-0.5">
                    <span className={themeDark ? "text-slate-400" : "text-slate-500"}>
                      ഫർള് നിസ്കാരം
                    </span>
                    {!fardDone && (
                      <span className="text-amber-700 font-extrabold">തിരഞ്ഞെടുക്കുക *</span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {[
                      { id: "jamaath", label: "ജമാഅത്ത്", pt: fardPts.jamaath },
                      { id: "adaa", label: "അദാഅ്", pt: fardPts.adaa },
                      { id: "qaza", label: "ഖളാഅ്", pt: fardPts.qaza },
                      { id: "missed", label: "ഇല്ല", pt: fardPts.missed },
                    ].map((btn) => {
                      const active = curSt === btn.id;
                      return (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={(e) => handleStatusChange(p.id, btn.id, Number(btn.pt) || 0, e)}
                          className={`min-h-[42px] px-2.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                            hidePoints ? "justify-center" : "justify-between"
                          } ${
                            isGamified ? "active:scale-[0.96]" : ""
                          } ${
                            active
                              ? btn.id === "missed" && isGamified
                                ? "bg-rose-600 text-white shadow-2xs"
                                : "bg-emerald-600 text-white shadow-2xs"
                              : themeDark
                                ? "bg-slate-950 text-slate-300 border border-slate-700"
                                : "bg-slate-50 text-slate-800 border border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <span className="leading-tight break-words text-left">{btn.label}</span>
                          {!hidePoints && (
                            isGamified ? (
                              <PointRewardChip
                                points={btn.pt}
                                selected={active}
                                tone={btn.id === "missed" ? "rose" : "emerald"}
                                compact
                                themeDark={themeDark}
                              />
                            ) : (
                              <span className="font-mono tabular-nums">({btn.pt}pt)</span>
                            )
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Mandatory Simple Sunnath Sub-Question (Visually Distinct Strip) */}
              {sunnathNeeded && (
                <div
                  className={`p-2.5 rounded-xl border space-y-1.5 transition ${
                    sunnathDone
                      ? themeDark
                        ? "bg-emerald-950/30 border-emerald-800"
                        : "bg-white/90 border-emerald-200"
                      : themeDark
                        ? "bg-amber-950/35 border-amber-600/70"
                        : "bg-amber-50/90 border-amber-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className={sunnathDone ? "text-emerald-800" : "text-amber-950"}>
                      സുന്നത്ത് നിസ്കാരം
                    </span>
                    <span
                      className={`text-[10px] font-extrabold ${
                        sunnathDone ? "text-emerald-700" : "text-amber-700"
                      }`}
                    >
                      {sunnathDone ? "രേഖപ്പെടുത്തി ✓" : "തിരഞ്ഞെടുക്കുക *"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => handleSimpleSunnathSelect(p.id, "yes", e)}
                      className={`min-h-[40px] px-2.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                        hidePoints ? "justify-center" : "justify-between"
                      } ${
                        isGamified ? "active:scale-[0.96]" : ""
                      } ${
                        simpleSunnathChoice[p.id] === "yes"
                          ? "bg-emerald-600 text-white shadow-2xs"
                          : themeDark
                            ? "bg-slate-950 text-slate-300 border border-slate-700"
                            : "bg-white text-slate-800 border border-slate-200 hover:border-emerald-300"
                      }`}
                    >
                      <span>നിസ്കരിച്ചു</span>
                      {!hidePoints && (
                        isGamified ? (
                          <PointRewardChip
                            points={rawPt}
                            selected={simpleSunnathChoice[p.id] === "yes"}
                            compact
                            themeDark={themeDark}
                          />
                        ) : (
                          <span className="font-mono tabular-nums">(+{rawPt}pt)</span>
                        )
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleSimpleSunnathSelect(p.id, "no", e)}
                      className={`min-h-[40px] px-2.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                        hidePoints ? "justify-center" : "justify-between"
                      } ${
                        isGamified ? "active:scale-[0.96]" : ""
                      } ${
                        simpleSunnathChoice[p.id] === "no"
                          ? "bg-rose-600 text-white shadow-2xs"
                          : themeDark
                            ? "bg-slate-950 text-slate-300 border border-slate-700"
                            : "bg-white text-slate-800 border border-slate-200 hover:border-rose-300"
                      }`}
                    >
                      <span>ഇല്ല</span>
                      {!hidePoints && (
                        isGamified ? (
                          <PointRewardChip
                            points={0}
                            selected={simpleSunnathChoice[p.id] === "no"}
                            tone="rose"
                            compact
                            themeDark={themeDark}
                          />
                        ) : (
                          <span className="font-mono tabular-nums">(0pt)</span>
                        )
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Optional Bonus Section (Rawatib Checkboxes & Extra Items like Dhikr & Dua) */}
              {hasOptionalItems && (
                <div className="pt-2 border-t border-dashed border-slate-300/80 dark:border-slate-700 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
                    <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300">
                      <Sparkles className="w-3 h-3 shrink-0" />
                      <span>അധിക ബോണസ് · ചെയ്‌തെങ്കിൽ മാത്രം ടിക്ക് ചെയ്യുക</span>
                    </span>
                    <span className="text-slate-500 font-semibold shrink-0">ഐച്ഛികം</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {isRawatib && !isSimpleSunnath && p.rawatib.map((rw) => {
                      const checked = Boolean(rawatibMap[rw.id]);
                      if (isGamified) {
                        return (
                          <button
                            key={rw.id}
                            type="button"
                            onClick={(e) => handleRawatibToggle(rw.id, e)}
                            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition active:scale-[0.96] ${
                              checked
                                ? "bg-amber-600 text-white border-amber-500 shadow-2xs"
                                : themeDark
                                  ? "bg-slate-950 text-amber-200 border-dashed border-amber-700"
                                  : "bg-amber-50/55 text-amber-950 border-dashed border-amber-300 hover:border-amber-400"
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                checked
                                  ? "bg-white/25 border-white/50 text-white"
                                  : themeDark
                                    ? "border-amber-600"
                                    : "border-amber-400 bg-white"
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <span className="leading-tight break-words text-left">{rw.label}</span>
                            {!hidePoints && (
                              <PointRewardChip points={rawPt} selected={checked} compact themeDark={themeDark} />
                            )}
                          </button>
                        );
                      }
                      return (
                        <label
                          key={rw.id}
                          className={`min-h-[36px] px-2.5 py-1 rounded-xl border flex items-center gap-1.5 cursor-pointer font-bold transition ${
                            checked
                              ? "bg-amber-50 border-amber-400 text-amber-950"
                              : "bg-slate-50 border-dashed border-slate-300 text-slate-700"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => handleRawatibToggle(rw.id, e)}
                            className="w-3.5 h-3.5 accent-amber-600"
                          />
                          <span>{hidePoints ? rw.label : `${rw.label} (+${rawPt}pt)`}</span>
                        </label>
                      );
                    })}

                    {waqtExtras.map((it) => {
                      const key = `${p.id}__${it.id}`;
                      const checked = Boolean(extraMap[key]);
                      if (isGamified) {
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={(e) => handleExtraToggle(p.id, it.id, Number(it.points) || 0, e)}
                            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition active:scale-[0.96] ${
                              checked
                                ? "bg-amber-600 text-white border-amber-500 shadow-2xs"
                                : themeDark
                                  ? "bg-slate-950 text-amber-200 border-dashed border-amber-700"
                                  : "bg-amber-50/55 text-amber-950 border-dashed border-amber-300 hover:border-amber-400"
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                checked
                                  ? "bg-white/25 border-white/50 text-white"
                                  : themeDark
                                    ? "border-amber-600"
                                    : "border-amber-400 bg-white"
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <span className="leading-tight break-words text-left">{it.labelMl}</span>
                            {!hidePoints && (
                              <PointRewardChip
                                points={Number(it.points) || 0}
                                selected={checked}
                                compact
                                themeDark={themeDark}
                              />
                            )}
                          </button>
                        );
                      }
                      return (
                        <label
                          key={key}
                          className={`min-h-[36px] px-2.5 py-1 rounded-xl border flex items-center gap-1.5 cursor-pointer font-bold transition ${
                            checked
                              ? "bg-amber-50 border-amber-400 text-amber-950"
                              : "bg-slate-50 border-dashed border-slate-300 text-slate-700"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => handleExtraToggle(p.id, it.id, Number(it.points) || 0, e)}
                            className="w-3.5 h-3.5 accent-amber-600"
                          />
                          <span>{hidePoints ? it.labelMl : `${it.labelMl} (+${it.points}pt)`}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Clear Bottom Completion / Missing-Waqt Status Footer */}
      {showAllDoneBadge ? (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-900 flex items-center gap-2 font-bold">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            5/5 വക്തുകളും പൂർത്തിയായി ✓
            {hasOptionalCheckboxes ? " (അധിക ബോണസ് ഐച്ഛികമാണ്)" : ""}
          </span>
        </div>
      ) : (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1 leading-snug">
            <span className="font-extrabold">ബാക്കിയുള്ളത്: </span>
            <span className="font-semibold">
              {incompleteStates
                .map((w) => (w.isPartial ? `${w.prayer.name} (സുന്നത്ത്)` : w.prayer.name))
                .join(", ")}
            </span>
          </div>
          {firstIncompleteWaqt && (
            <button
              type="button"
              onClick={() => scrollToWaqt(firstIncompleteWaqt.id)}
              className="min-h-[34px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold cursor-pointer shrink-0 transition"
            >
              {firstIncompleteWaqt.name} കാണുക
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface ChecklistMultiWidgetProps {
  question: TarbiyahQuestion;
  currentVal: number | undefined;
  selectedChecklist?: string[];
  onChange: (val: number) => void;
  onChecklistChange?: (selectedKeys: string[], totalScore: number) => void;
  onCompletionChange?: (isComplete: boolean) => void;
  themeDark: boolean;
  uiStyle?: TarbiyahUiStyle;
  hidePoints?: boolean;
  initialCompleted?: boolean;
  onFeedback?: (meta: TarbiyahWidgetFeedbackMeta) => void;
}

const ChecklistMultiWidget: React.FC<ChecklistMultiWidgetProps> = ({
  question,
  currentVal,
  selectedChecklist,
  onChange,
  onChecklistChange,
  onCompletionChange,
  themeDark,
  uiStyle = "classic",
  hidePoints = false,
  initialCompleted = false,
  onFeedback,
}) => {
  const isGamified = uiStyle === "gamified";
  const opts = question.options || [];

  const deriveInitialKeys = React.useCallback((): string[] => {
    if (Array.isArray(selectedChecklist) && selectedChecklist.length > 0) {
      return selectedChecklist;
    }
    if (typeof currentVal === "number" && currentVal === 0 && initialCompleted) {
      return ["__none__"];
    }
    return [];
  }, [selectedChecklist, currentVal, initialCompleted]);

  const [pickedKeys, setPickedKeys] = React.useState<string[]>(deriveInitialKeys);

  React.useEffect(() => {
    if (Array.isArray(selectedChecklist)) {
      setPickedKeys(selectedChecklist);
    } else if (typeof currentVal === "number" && currentVal === 0 && initialCompleted) {
      setPickedKeys(["__none__"]);
    } else if (currentVal === undefined) {
      setPickedKeys([]);
    }
  }, [selectedChecklist, currentVal, initialCompleted]);

  const maxTotal = opts.reduce((s, o) => s + Math.max(0, Number(o.points) || 0), 0);
  const pickedSet = new Set(pickedKeys);
  const noneSelected = pickedSet.has("__none__");
  const currentCheckedTotal = noneSelected
    ? 0
    : Number(
        opts
          .reduce(
            (sum, o, idx) => (pickedSet.has(String(idx)) ? sum + Math.max(0, Number(o.points) || 0) : sum),
            0
          )
          .toFixed(2)
      );

  const commitKeys = (nextKeys: string[], delta: number, e?: React.SyntheticEvent) => {
    setPickedKeys(nextKeys);
    const nextSet = new Set(nextKeys);
    const nextScore = nextSet.has("__none__")
      ? 0
      : Number(
          opts
            .reduce(
              (sum, o, idx) => (nextSet.has(String(idx)) ? sum + Math.max(0, Number(o.points) || 0) : sum),
              0
            )
            .toFixed(2)
        );
    onChecklistChange?.(nextKeys, nextScore);
    onChange(nextScore);
    onCompletionChange?.(nextKeys.length > 0);
    if (onFeedback && delta > 0) {
      const coords = extractEventCoords(e);
      onFeedback({ ...coords, delta, isMilestone: maxTotal > 0 && nextScore >= maxTotal });
    }
  };

  const handleToggleOption = (idx: number, optPts: number, e: React.SyntheticEvent) => {
    const k = String(idx);
    const clean = pickedKeys.filter((x) => x !== "__none__");
    const wasSelected = clean.includes(k);
    const nextKeys = wasSelected ? clean.filter((x) => x !== k) : [...clean, k];
    commitKeys(nextKeys, !wasSelected ? Math.max(0, Number(optPts) || 0) : 0, e);
  };

  const handleToggleNone = (e: React.SyntheticEvent) => {
    if (noneSelected) {
      commitKeys([], 0, e);
    } else {
      commitKeys(["__none__"], 0, e);
    }
  };

  const selectedCount = noneSelected ? 0 : pickedKeys.filter((k) => k !== "__none__").length;

  return (
    <div className="space-y-2 pt-1">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-400">
        <span>ബാധകമായവ ഒന്നിലധികം ടിക്ക് ചെയ്യാം:</span>
        {!hidePoints && (
          <span className="font-mono font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
            തിരഞ്ഞെടുത്തത്: {currentCheckedTotal} / {maxTotal} pt
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {opts.map((opt, oIdx) => {
          const isSelected = !noneSelected && pickedSet.has(String(oIdx));
          const pt = Math.max(0, Number(opt.points) || 0);
          return (
            <button
              key={`${opt.label || opt.labelMl}_${oIdx}`}
              type="button"
              aria-pressed={isSelected}
              onClick={(e) => handleToggleOption(oIdx, pt, e)}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-left transition border cursor-pointer flex items-center justify-between gap-2 ${
                isGamified ? "active:scale-[0.97]" : ""
              } ${
                isSelected
                  ? "bg-emerald-600 text-white border-emerald-500 shadow-xs"
                  : themeDark
                    ? "bg-slate-900 text-slate-200 border-slate-800 hover:border-slate-700"
                    : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                    isSelected
                      ? "bg-white/20 border-white/40 text-white"
                      : themeDark
                        ? "border-slate-700"
                        : "border-slate-300"
                  }`}
                >
                  {isSelected && <Check className="w-3 h-3" />}
                </span>
                <span className="leading-snug break-words">{opt.labelMl || opt.label}</span>
              </span>
              {!hidePoints && (
                isGamified ? (
                  <PointRewardChip points={pt} selected={isSelected} compact themeDark={themeDark} />
                ) : (
                  <span
                    className={`text-[11px] font-mono font-bold shrink-0 tabular-nums ${
                      isSelected ? "text-emerald-50" : "text-emerald-700 dark:text-emerald-400"
                    }`}
                  >
                    +{pt} pt
                  </span>
                )
              )}
            </button>
          );
        })}

        <button
          type="button"
          aria-pressed={noneSelected}
          onClick={handleToggleNone}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-left transition border cursor-pointer flex items-center justify-between gap-2 ${
            isGamified ? "active:scale-[0.97]" : ""
          } ${
            noneSelected
              ? isGamified
                ? "bg-rose-600 text-white border-rose-500 shadow-xs"
                : "bg-slate-800 text-white border-slate-700 shadow-xs"
              : themeDark
                ? "bg-slate-900/70 text-slate-300 border-slate-800 hover:border-slate-700"
                : "bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300"
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <span
              className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                noneSelected
                  ? "bg-white/20 border-white/40 text-white"
                  : themeDark
                    ? "border-slate-700"
                    : "border-slate-300"
              }`}
            >
              {noneSelected && <Check className="w-3 h-3" />}
            </span>
            <span>ഇതിലൊന്നുമില്ല</span>
          </span>
          {!hidePoints && (
            <span
              className={`text-[11px] font-mono font-bold shrink-0 tabular-nums ${
                noneSelected ? "text-white/90" : "text-slate-400"
              }`}
            >
              0 pt
            </span>
          )}
        </button>
      </div>

      {pickedKeys.length > 0 && (
        <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
          {noneSelected
            ? "ഇതിലൊന്നുമില്ല എന്ന് രേഖപ്പെടുത്തി ✓"
            : `${selectedCount} എണ്ണം തിരഞ്ഞെടുത്തു ✓`}
        </p>
      )}
    </div>
  );
};

interface TarbiyahBonusToggleProps {
  question: TarbiyahQuestion;
  checked: boolean;
  onToggle: (next: boolean) => void;
  disabled?: boolean;
  themeDark?: boolean;
  uiStyle?: TarbiyahUiStyle;
  hidePoints?: boolean;
  onFeedback?: (meta: TarbiyahWidgetFeedbackMeta) => void;
}

export const TarbiyahBonusToggle: React.FC<TarbiyahBonusToggleProps> = ({
  question,
  checked,
  onToggle,
  disabled,
  themeDark = false,
  uiStyle = "classic",
  hidePoints = false,
  onFeedback,
}) => {
  if (!question.bonusConfig?.enabled || !(Number(question.bonusConfig.points) > 0)) return null;
  const isGamified = uiStyle === "gamified";
  const bonusPts = Number(question.bonusConfig.points) || 0;
  return (
    <div className="mt-2.5 pt-2.5 border-t border-dashed border-amber-200/90 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[10px] font-bold px-0.5">
        <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300">
          <Sparkles className="w-3 h-3 shrink-0" />
          <span>അധിക ബോണസ് · ചെയ്‌തെങ്കിൽ മാത്രം ടിക്ക് ചെയ്യുക</span>
        </span>
        <span className="text-slate-500 font-semibold shrink-0">ഐച്ഛികം</span>
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          const next = !checked;
          onToggle(next);
          if (onFeedback) {
            const coords = extractEventCoords(e);
            onFeedback({ ...coords, delta: next ? bonusPts : 0 });
          }
        }}
        className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 transition cursor-pointer disabled:opacity-50 ${
          isGamified ? "active:scale-[0.98]" : ""
        } ${
          checked
            ? "bg-amber-600 text-white border-amber-500 shadow-xs"
            : themeDark
              ? "bg-slate-900/70 text-amber-300 border-dashed border-amber-700 hover:border-amber-500"
              : "bg-amber-50/70 text-amber-900 border-dashed border-amber-300 hover:border-amber-400"
        }`}
      >
        <span className="flex items-center gap-2 text-left min-w-0">
          <span
            className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
              checked
                ? "bg-white/25 border-white/50 text-white"
                : themeDark
                  ? "border-amber-600"
                  : "border-amber-400 bg-white"
            }`}
          >
            {checked && <Check className="w-3 h-3" />}
          </span>
          <span className="leading-snug break-words">{question.bonusConfig.labelMl || "ബോണസ് പ്രവർത്തനം"}</span>
        </span>
        {hidePoints ? (
          <span
            className={`text-[10px] font-bold shrink-0 ${
              checked ? "text-white/95" : "text-amber-700"
            }`}
          >
            {checked ? "ചെയ്തു ✓" : "ടിക്ക് ചെയ്യുക"}
          </span>
        ) : isGamified ? (
          <PointRewardChip points={bonusPts} selected={checked} themeDark={themeDark} />
        ) : (
          <span className="font-mono tabular-nums shrink-0">+{bonusPts} pt</span>
        )}
      </button>
    </div>
  );
};

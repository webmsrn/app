import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import type {
  StudentTarbiyahRecord,
  TarbiyahCadenceBucketKey,
  TarbiyahCycle,
  TarbiyahQuestion,
} from "../../types";
import {
  computeQuestionBaseMaxPoints,
  computeQuestionBonusMaxPoints,
  getCadenceShortMl,
  getLoggedPeriodCountForQuestion,
  type PartitionedQuestionItem,
} from "../../utils/tarbiyahCadence";
import {
  renderQuestionInputWidget,
  TarbiyahBonusToggle,
  type TarbiyahWidgetFeedbackMeta,
} from "./TarbiyahWidgets";
import { SavingButtonContent } from "../SavingProgressLabel";

interface ParentTarbiyahSwipeDeckProps {
  resetKey: string;
  studentId: string;
  studentName?: string;
  cycle: Partial<TarbiyahCycle>;
  record: Partial<StudentTarbiyahRecord> | null | undefined;
  curCad: TarbiyahCadenceBucketKey;
  catLabelMl: string;
  fixedOpen: PartitionedQuestionItem[];
  tarScores: Record<string, number>;
  tarBonusChecked: Record<string, boolean>;
  tarParentName: string;
  setTarParentName: (val: string) => void;
  defaultParentNameFallback: string;
  tarDeclaration: boolean;
  setTarDeclaration: (val: boolean) => void;
  isGamifiedTerm: boolean;
  catEarnedPts: number;
  catMaxPts: number;
  tarSubmitting: boolean;
  activeSlotLabelMl?: string;
  onChangeScore: (q: TarbiyahQuestion, val: number) => void;
  onToggleBonus: (q: TarbiyahQuestion, next: boolean) => void;
  onSubmitCategory: () => void;
  fireGamifiedWidgetFeedback?: (meta: TarbiyahWidgetFeedbackMeta) => void;
  variant?: "inline" | "focus";
  onCloseFocus?: () => void;
  focusCountdownNode?: React.ReactNode;
  sfxMuted?: boolean;
  onToggleMute?: () => void;
  hudBumpKey?: number;
}

function shouldAutoAdvanceQuestion(q: TarbiyahQuestion): boolean {
  if (!q) return false;
  if (q.bonusConfig?.enabled && Number(q.bonusConfig.points) > 0) return false;
  if (
    q.answerType === "yes_no" ||
    q.answerType === "mcq_points" ||
    q.answerType === "grade_pills" ||
    q.answerType === "stars"
  ) {
    return true;
  }
  if (q.answerType === "namaz_options" && q.namazConfig?.mode === "simple") {
    return true;
  }
  return false;
}

export const ParentTarbiyahSwipeDeck: React.FC<ParentTarbiyahSwipeDeckProps> = ({
  resetKey,
  studentId,
  studentName,
  cycle,
  record,
  curCad,
  catLabelMl,
  fixedOpen,
  tarScores,
  tarBonusChecked,
  tarParentName,
  setTarParentName,
  defaultParentNameFallback,
  tarDeclaration,
  setTarDeclaration,
  isGamifiedTerm,
  catEarnedPts,
  catMaxPts,
  tarSubmitting,
  activeSlotLabelMl,
  onChangeScore,
  onToggleBonus,
  onSubmitCategory,
  fireGamifiedWidgetFeedback,
  variant = "inline",
  onCloseFocus,
  focusCountdownNode,
  sfxMuted,
  onToggleMute,
  hudBumpKey = 0,
}) => {
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [autoNextEnabled, setAutoNextEnabled] = useState<boolean>(true);
  const [dragOffsetX, setDragOffsetX] = useState<number>(0);

  const autoNextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; ignored: boolean } | null>(null);
  const lastResetKeyRef = useRef<string>("");

  const clearPendingAutoNext = () => {
    if (autoNextTimerRef.current) {
      clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearPendingAutoNext();
  }, []);

  // Reset starting card cleanly when child/cycle/cadence changes
  useEffect(() => {
    if (lastResetKeyRef.current === resetKey) return;
    lastResetKeyRef.current = resetKey;
    clearPendingAutoNext();
    const firstUnanswered = fixedOpen.findIndex((item) => typeof tarScores[item.q.id] !== "number");
    setCurrentIndex(firstUnanswered >= 0 ? firstUnanswered : 0);
    setDragOffsetX(0);
  }, [resetKey, fixedOpen]);

  // Clamp index if open list shrinks
  useEffect(() => {
    if (currentIndex > fixedOpen.length) {
      setCurrentIndex(fixedOpen.length);
    }
  }, [currentIndex, fixedOpen.length]);

  if (fixedOpen.length === 0) return null;

  const totalSteps = fixedOpen.length + 1; // +1 for Final Summary & Submit card
  const isSummaryCard = currentIndex >= fixedOpen.length;
  const answeredCount = fixedOpen.filter((item) => typeof tarScores[item.q.id] === "number").length;
  const progressPct = Math.round(((Math.min(currentIndex + 1, totalSteps)) / totalSteps) * 100);

  const goToIndex = (nextIdx: number) => {
    clearPendingAutoNext();
    const clamped = Math.max(0, Math.min(fixedOpen.length, nextIdx));
    setCurrentIndex(clamped);
    setDragOffsetX(0);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const isRangeInput = Boolean(target && target.closest('input[type="range"], input[type="number"], input[type="text"]'));
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY, ignored: isRangeInput };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || touchStartRef.current.ignored) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      const clampedDx = Math.max(-85, Math.min(85, dx * 0.65));
      setDragOffsetX(clampedDx);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || touchStartRef.current.ignored) {
      touchStartRef.current = null;
      setDragOffsetX(0);
      return;
    }
    const t = e.changedTouches[0];
    const start = touchStartRef.current;
    touchStartRef.current = null;
    setDragOffsetX(0);
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      if (dx < 0 && currentIndex < fixedOpen.length) {
        goToIndex(currentIndex + 1);
      } else if (dx > 0 && currentIndex > 0) {
        goToIndex(currentIndex - 1);
      }
    }
  };

  const activeItem = !isSummaryCard ? fixedOpen[currentIndex] : null;
  const isFocus = variant === "focus";

  const stepJumpStripNode = (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
      {fixedOpen.map((item, idx) => {
        const isCur = currentIndex === idx;
        const isAnswered = typeof tarScores[item.q.id] === "number";
        return (
          <button
            key={item.q.id}
            type="button"
            onClick={() => goToIndex(idx)}
            className={`min-h-[36px] min-w-[36px] px-2 rounded-lg text-[11px] font-mono font-extrabold border transition cursor-pointer flex items-center justify-center gap-1 shrink-0 ${
              isCur
                ? "bg-slate-900 text-white border-slate-900 shadow-2xs"
                : isAnswered
                ? "bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
            }`}
            title={item.q.titleMl}
          >
            {isAnswered && !isCur ? <Check className="w-3 h-3 text-emerald-700" /> : null}
            <span>{idx + 1}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => goToIndex(fixedOpen.length)}
        className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-extrabold border transition cursor-pointer flex items-center gap-1 shrink-0 ${
          isSummaryCard
            ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
            : "bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50"
        }`}
      >
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>സമ്മറി</span>
      </button>
    </div>
  );

  const autoNextButtonNode = (
    <button
      type="button"
      onClick={() => {
        clearPendingAutoNext();
        setAutoNextEnabled((prev) => !prev);
      }}
      className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition shrink-0 whitespace-nowrap ${
        autoNextEnabled
          ? "bg-emerald-50 border-emerald-300 text-emerald-800"
          : "bg-white border-slate-300 text-slate-600"
      }`}
      title="ഒറ്റ-ടാപ്പ് ചോദ്യങ്ങളിൽ സ്വയം അടുത്ത കാർഡിലേക്ക് മാറുക"
    >
      <Zap className="w-3 h-3 shrink-0" />
      <span>ഓട്ടോ-നെക്സ്റ്റ്: {autoNextEnabled ? "ഓൺ" : "ഓഫ്"}</span>
    </button>
  );

  const swipeViewportNode = (
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          transform: dragOffsetX !== 0 ? `translateX(${dragOffsetX}px)` : undefined,
          transition: dragOffsetX === 0 ? "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)" : "none",
        }}
        className="touch-pan-y"
      >
        {activeItem ? (() => {
          const { q, bucket, avail, submittedCurrent } = activeItem;
          const rawVal = tarScores[q.id];
          const curBaseVal = rawVal ?? 0;
          const bonusMax = computeQuestionBonusMaxPoints(q);
          const bonusEarnedNow = bonusMax > 0 && tarBonusChecked[q.id] ? bonusMax : 0;
          const loggedCount = getLoggedPeriodCountForQuestion(record, "parent", q.id, bucket);
          const accumulatedPts = (record?.parentScores?.[q.id] || 0) + (record?.parentBonusScores?.[q.id] || 0);
          const qTotalNow = curBaseVal + bonusEarnedNow;
          const qMaxNow = computeQuestionBaseMaxPoints(q) + bonusMax;
          const canAutoAdvance = autoNextEnabled && shouldAutoAdvanceQuestion(q);

          return (
            <div
              key={`${resetKey}_${q.id}`}
              className={`p-4 sm:p-5 rounded-2xl border space-y-3.5 shadow-2xs transition ${
                !submittedCurrent
                  ? isGamifiedTerm
                    ? "bg-gradient-to-br from-emerald-50/75 via-white to-amber-50/45 border-emerald-300"
                    : "bg-white border-emerald-300"
                  : isGamifiedTerm
                  ? "bg-gradient-to-br from-emerald-50/60 via-white to-amber-50/30 border-emerald-300"
                  : "bg-emerald-50/35 border-emerald-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <span className="text-[11px] font-bold text-emerald-700 font-mono tabular-nums block">
                    {q.pinned ? "📌 പ്രധാനം · " : ""}
                    ചോദ്യം {String(currentIndex + 1).padStart(2, "0")} · {getCadenceShortMl(bucket)}
                    {avail.activeSlot?.labelMl ? ` · ${avail.activeSlot.labelMl}` : ""}
                    {submittedCurrent ? " · രേഖപ്പെടുത്തി" : ""}
                    {bucket !== "term" && loggedCount > 0 ? ` · ആകെ ${loggedCount} രേഖ (${accumulatedPts} pt)` : ""}
                  </span>
                  <h4 className="text-sm sm:text-base font-extrabold text-slate-900 mt-1 leading-snug">
                    {q.titleMl}
                  </h4>
                  {q.descriptionMl && (
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">{q.descriptionMl}</p>
                  )}
                </div>

                {isGamifiedTerm ? (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-xs font-black shrink-0 tabular-nums border ${
                      qTotalNow >= qMaxNow && qMaxNow > 0
                        ? "bg-amber-400 text-slate-950 border-amber-300"
                        : qTotalNow > 0
                        ? "bg-emerald-600 text-white border-emerald-500"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}
                  >
                    <span>
                      {qTotalNow}/{qMaxNow}
                    </span>
                  </span>
                ) : (
                  <span className="text-xs font-mono font-extrabold text-emerald-700 shrink-0 tabular-nums">
                    {qTotalNow}/{qMaxNow} pt
                  </span>
                )}
              </div>

              <div>
                {renderQuestionInputWidget(
                  q,
                  rawVal,
                  (val) => {
                    onChangeScore(q, val);
                    if (canAutoAdvance) {
                      clearPendingAutoNext();
                      autoNextTimerRef.current = setTimeout(() => {
                        setCurrentIndex((prev) => Math.min(fixedOpen.length, prev + 1));
                      }, 360);
                    }
                  },
                  false,
                  {
                    widgetKey: `${studentId}_${curCad}_${q.id}`,
                    ...(isGamifiedTerm
                      ? { uiStyle: "gamified", onFeedback: fireGamifiedWidgetFeedback }
                      : {}),
                  }
                )}
              </div>

              {q.answerType !== "namaz_options" && (
                <TarbiyahBonusToggle
                  question={q}
                  checked={Boolean(tarBonusChecked[q.id])}
                  uiStyle={isGamifiedTerm ? "gamified" : "classic"}
                  onFeedback={isGamifiedTerm ? fireGamifiedWidgetFeedback : undefined}
                  onToggle={(next) => onToggleBonus(q, next)}
                />
              )}

              <div className="pt-1 text-[11px] text-slate-500 font-medium flex items-center justify-between gap-2">
                <span>
                  {canAutoAdvance
                    ? "ഉത്തരം തൊട്ടാൽ തനിയെ അടുത്ത കാർഡിലേക്ക് പോകും"
                    : "അടയാളപ്പെടുത്തിയ ശേഷം 'അടുത്തത്' അമർത്തുക അല്ലെങ്കിൽ ഇടത്തോട്ട് സ്വൈപ്പ് ചെയ്യുക"}
                </span>
              </div>
            </div>
          );
        })() : (
          /* FINAL SUMMARY & SUBMIT CARD */
          <div className="p-4 sm:p-5 rounded-2xl border border-emerald-300 bg-white space-y-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="min-w-0">
                <h4 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{catLabelMl} · സമ്മറിയും സമർപ്പണവും</span>
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  ഉത്തരങ്ങൾ പരിശോധിച്ച് മാറ്റം വേണമെങ്കിൽ ആ ചോദ്യത്തിൽ തൊട്ട് തിരുത്താം.
                </p>
              </div>
              <div className="text-right tabular-nums">
                <span className="text-lg font-mono font-black text-emerald-700 block leading-none">
                  {catEarnedPts} / {catMaxPts} pt
                </span>
                <span className="text-[11px] font-bold text-slate-500">
                  {answeredCount}/{fixedOpen.length} പൂർത്തിയായി
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                വിലയിരുത്തുന്ന രക്ഷിതാവിന്റെ പേര്
              </label>
              <input
                type="text"
                value={tarParentName}
                onChange={(e) => setTarParentName(e.target.value)}
                placeholder={defaultParentNameFallback || "ഉദാ: അബ്ദുല്ല (പിതാവ് / മാതാവ്)"}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:border-emerald-600"
              />
            </div>

            {/* Interactive Summary Rows (tap to jump back and edit) */}
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {fixedOpen.map(({ q }, idx) => {
                const isAnswered = typeof tarScores[q.id] === "number";
                const baseVal = tarScores[q.id] ?? 0;
                const bonusMax = computeQuestionBonusMaxPoints(q);
                const bonusVal = q.bonusConfig?.enabled && tarBonusChecked[q.id] ? bonusMax : 0;
                const qMax = computeQuestionBaseMaxPoints(q) + bonusMax;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => goToIndex(idx)}
                    style={{ "--stagger-i": idx } as React.CSSProperties}
                    className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition cursor-pointer animate-stagger-item interactive-card"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-800 block truncate">
                        {idx + 1}. {q.titleMl}
                      </span>
                      {bonusVal > 0 && (
                        <span className="text-[10px] font-bold text-amber-700 block">
                          + {q.bonusConfig?.labelMl} (+{bonusVal})
                        </span>
                      )}
                      {!isAnswered && (
                        <span className="text-[10px] font-bold text-amber-700 block">
                          രേഖപ്പെടുത്തിയില്ല · തൊട്ട് ഉത്തരം നൽകുക
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                      <span
                        className={`text-xs font-extrabold ${
                          isAnswered ? "text-emerald-700" : "text-slate-400"
                        }`}
                      >
                        {baseVal + bonusVal}/{qMax}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                {cycle.allowParentEditBeforeDeadline
                  ? "അവസാന സമയം വരെ തിരുത്താൻ സദർ അനുമതി നൽകിയിട്ടുണ്ട്."
                  : curCad === "daily"
                  ? "സമർപ്പിച്ച ഉടൻ ഇന്നത്തെ ദൈനംദിന എൻട്രി ലോക്കാവും. പിന്നെ തിരുത്താൻ സദർ/ഉസ്താദ് അൺലോക്ക് ആവശ്യമാണ്."
                  : curCad === "weekly"
                  ? "സമർപ്പിച്ച ഉടൻ ഈ ആഴ്ചയിലെ എൻട്രി ലോക്കാവും."
                  : activeSlotLabelMl
                  ? `സമർപ്പിച്ച ഉടൻ ഈ ${activeSlotLabelMl} എൻട്രി ലോക്കാവും.`
                  : "സമർപ്പിച്ച ഉടൻ ഈ വിഭാഗം ലോക്കാവും."}
              </span>
            </div>

            <label className="min-h-[44px] p-3.5 rounded-xl bg-emerald-50/75 border border-emerald-200 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={tarDeclaration}
                onChange={(e) => setTarDeclaration(e.target.checked)}
                className="w-5 h-5 mt-0.5 accent-emerald-600 shrink-0 cursor-pointer"
              />
              <span className="text-xs font-bold text-emerald-950 leading-relaxed">
                ഞാൻ കുട്ടിയുടെ രക്ഷിതാവാണ്. മുകളിൽ നൽകിയ എല്ലാ വിവരങ്ങളും എന്റെ സത്യസന്ധമായ വിലയിരുത്തലാണെന്നും സമർപ്പിച്ച ശേഷം ലോക്ക് ആകുമെന്നും ഉറപ്പ് നൽകുന്നു.
              </span>
            </label>

            <button
              type="button"
              disabled={!tarDeclaration || tarSubmitting}
              onClick={() => {
                const firstUnansweredIdx = fixedOpen.findIndex((item) => typeof tarScores[item.q.id] !== "number");
                if (firstUnansweredIdx >= 0) {
                  setCurrentIndex(firstUnansweredIdx);
                  alert("എല്ലാ ചോദ്യങ്ങൾക്കും (നിസ്കാര സമയങ്ങൾ ഉൾപ്പെടെ) ഉത്തരം നൽകിയാൽ മാത്രമേ സബ്മിറ്റ് ചെയ്യാൻ സാധിക്കൂ. ദയവായി എല്ലാ ചോദ്യങ്ങളും പൂർത്തിയാക്കുക.");
                  return;
                }
                onSubmitCategory();
              }}
              className={`w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 disabled:opacity-65 text-white font-extrabold rounded-2xl text-sm flex items-center justify-center gap-2 cursor-pointer transition shadow-2xs ${
                tarSubmitting ? "btn-saving-active" : ""
              }`}
            >
              <SavingButtonContent
                isSaving={tarSubmitting}
                savingLabel="സേവ് ചെയ്ത് സമർപ്പിക്കുന്നു..."
                idleLabel={`${getCadenceShortMl(curCad)} · ഉറപ്പാണ്, Submit & Lock ചെയ്യുക`}
                icon={<Send className="w-4 h-4 shrink-0" />}
              />
            </button>
          </div>
        )}
      {/* Bottom Thumb-Zone Prev / Next Deck Controls */}
      </div>
  );

  const thumbControlsNode = (
    <div className="flex items-center justify-between gap-2">
      <button
        type="button"
        disabled={currentIndex === 0}
        onClick={() => goToIndex(currentIndex - 1)}
        className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-extrabold text-slate-800 flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
      >
        <ChevronLeft className="w-4 h-4 shrink-0" />
        <span>മുമ്പത്തേത്</span>
      </button>

      <span className="text-[11px] font-bold text-slate-400 hidden sm:inline">
        കാർഡ് ഇടത്തോട്ടോ വലത്തോട്ടോ സ്വൈപ്പ് ചെയ്യാം
      </span>

      {!isSummaryCard ? (
        <button
          type="button"
          onClick={() => goToIndex(currentIndex + 1)}
          className="min-h-[46px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition shadow-2xs whitespace-nowrap"
        >
          <span>{currentIndex === fixedOpen.length - 1 ? "സമ്മറി കാണുക" : "അടുത്തത്"}</span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => goToIndex(0)}
          className="min-h-[46px] px-4 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
        >
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>ആദ്യ ചോദ്യത്തിലേക്ക്</span>
        </button>
      )}
    </div>
  );

  if (isFocus) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="തർബിയ്യത്ത് ചോദ്യങ്ങൾ"
        className="fixed inset-0 z-[45] bg-slate-50 flex flex-col overflow-hidden"
      >
        {/* Minimal Focus Header: Close, Student/Cadence, Live Countdown, Score, Mute & Progress */}
        <header className="shrink-0 bg-white border-b border-slate-200">
          <div className="max-w-2xl mx-auto px-3 sm:px-5 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {onCloseFocus && (
                <button
                  type="button"
                  onClick={onCloseFocus}
                  aria-label="ഫോക്കസ് മോഡ് അടയ്ക്കുക"
                  title="അടയ്ക്കുക"
                  className="min-h-[44px] min-w-[44px] -ml-1 rounded-xl flex items-center justify-center text-slate-700 hover:bg-slate-100 active:bg-slate-200 cursor-pointer shrink-0 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                  {studentName || catLabelMl}
                </div>
                <div className="text-[11px] font-semibold text-slate-500 truncate tabular-nums">
                  {studentName ? `${catLabelMl} · ` : ""}
                  {isSummaryCard
                    ? "അവസാന സമ്മറി"
                    : `ചോദ്യം ${currentIndex + 1}/${fixedOpen.length}`}
                  {` · ${answeredCount} പൂർത്തി`}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
              {focusCountdownNode}
              <span
                key={hudBumpKey}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-mono font-black whitespace-nowrap ${
                  isGamifiedTerm && hudBumpKey > 0 ? "animate-tarbiyah-hud-bump " : ""
                }${
                  isGamifiedTerm
                    ? "bg-emerald-600 text-white border-emerald-500 shadow-2xs"
                    : "bg-emerald-50 text-emerald-800 border-emerald-200"
                }`}
              >
                {catEarnedPts}/{catMaxPts} pt
              </span>
              {isGamifiedTerm && onToggleMute && (
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={sfxMuted ? "ശബ്ദം ഓൺ ചെയ്യുക" : "മ്യൂട്ട് ചെയ്യുക"}
                  title={sfxMuted ? "ശബ്ദം ഓൺ ചെയ്യുക" : "മ്യൂട്ട് ചെയ്യുക"}
                  className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center cursor-pointer transition shrink-0 ${
                    sfxMuted
                      ? "bg-slate-100 border-slate-200 text-slate-500 hover:bg-slate-200"
                      : "bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100"
                  }`}
                >
                  {sfxMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              )}
            </div>
          </div>

          <div className="h-1.5 w-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300 rounded-r-full"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </header>

        {/* Centered Zero-Scroll Card Stage */}
        <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-3 flex flex-col">
          <div className="max-w-lg mx-auto w-full my-auto space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">{stepJumpStripNode}</div>
              {autoNextButtonNode}
            </div>
            {swipeViewportNode}
          </div>
        </main>

        {/* Fixed Thumb-Zone Navigation Footer */}
        <footer className="shrink-0 bg-white/95 backdrop-blur-xs border-t border-slate-200 px-3 sm:px-6 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <div className="max-w-lg mx-auto w-full">{thumbControlsNode}</div>
        </footer>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Compact Deck Progress & Step Controls */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
          <div className="min-w-0">
            <span className="text-xs font-extrabold text-slate-900">
              {isSummaryCard
                ? `${catLabelMl} · അവസാന സമ്മറി`
                : `ചോദ്യം ${currentIndex + 1} / ${fixedOpen.length}`}
            </span>
            <span className="text-[11px] text-slate-500 font-semibold ml-2">
              {answeredCount}/{fixedOpen.length} രേഖപ്പെടുത്തി
            </span>
          </div>

          <div className="flex items-center gap-2">
            {autoNextButtonNode}
            <span className="text-xs font-mono font-extrabold text-emerald-700">
              {catEarnedPts}/{catMaxPts} pt
            </span>
          </div>
        </div>

        {/* Thin Smooth Progress Bar */}
        <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full bg-emerald-600 transition-all duration-300 rounded-full"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Quick Step Jump Strip */}
        {stepJumpStripNode}
      </div>

      {/* Swipeable Single-Card Viewport */}
      {swipeViewportNode}

      <div className="pt-0.5">{thumbControlsNode}</div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  StudentTarbiyahRecord,
  TarbiyahCadenceBucketKey,
  TarbiyahCycle,
  TarbiyahQuestion,
  TarbiyahNamazDetailRecord,
} from "../../types";
import {
  computeQuestionBaseMaxPoints,
  computeQuestionBonusMaxPoints,
  formatQuestionRemainingReminderMl,
  getLoggedPeriodCountForQuestion,
  isTarbiyahQuestionMultiDayFlexible,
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
  editableByQId?: Record<string, boolean>;
  tarScores: Record<string, number>;
  tarBonusChecked: Record<string, boolean>;
  tarChecklistSelections?: Record<string, string[]>;
  tarNamazDetails?: Record<string, TarbiyahNamazDetailRecord>;
  questionCompletion?: Record<string, boolean>;
  onQuestionCompletionChange?: (qId: string, isComplete: boolean) => void;
  tarParentName: string;
  setTarParentName: (val: string) => void;
  defaultParentNameFallback: string;
  tarDeclaration: boolean;
  setTarDeclaration: (val: boolean) => void;
  isGamifiedTerm: boolean;
  hidePoints?: boolean;
  catEarnedPts: number;
  catMaxPts: number;
  tarSubmitting: boolean;
  activeSlotLabelMl?: string;
  backdatedDateLabel?: string;
  todayDateLabel?: string;
  onChangeScore: (q: TarbiyahQuestion, val: number) => void;
  onChecklistChange?: (q: TarbiyahQuestion, selectedKeys: string[], totalScore: number) => void;
  onNamazDetailChange?: (q: TarbiyahQuestion, detail: TarbiyahNamazDetailRecord) => void;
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

function isMultiPartNamazQuestion(q: TarbiyahQuestion): boolean {
  if (q.answerType !== "namaz_options") return false;
  const mode = q.namazConfig?.mode || "five_waqt";
  return mode !== "simple";
}

function isExplicitCompleteQuestion(q: TarbiyahQuestion): boolean {
  return isMultiPartNamazQuestion(q) || q.answerType === "checklist_points";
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
  editableByQId,
  tarScores,
  tarBonusChecked,
  tarChecklistSelections,
  tarNamazDetails,
  questionCompletion,
  onQuestionCompletionChange,
  tarParentName,
  setTarParentName,
  defaultParentNameFallback,
  tarDeclaration,
  setTarDeclaration,
  isGamifiedTerm,
  hidePoints = false,
  catEarnedPts,
  catMaxPts,
  tarSubmitting,
  activeSlotLabelMl,
  backdatedDateLabel,
  todayDateLabel,
  onChangeScore,
  onChecklistChange,
  onNamazDetailChange,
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
  const [dragOffsetX, setDragOffsetX] = useState<number>(0);
  const [localCompletion, setLocalCompletion] = useState<Record<string, boolean>>({});
  const [showSubmitValidation, setShowSubmitValidation] = useState<boolean>(false);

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

  const isItemEditable = (item: PartitionedQuestionItem): boolean =>
    item.avail.isOpen && (editableByQId ? editableByQId[item.q.id] !== false : true);

  const isOptionalMultiDay = (item: PartitionedQuestionItem): boolean =>
    isTarbiyahQuestionMultiDayFlexible(item.bucket);

  const isQuestionComplete = (item: PartitionedQuestionItem): boolean => {
    if (!item.avail.isOpen) return false;
    const { q, submittedCurrent } = item;
    if (typeof tarScores[q.id] !== "number") return false;
    if (isExplicitCompleteQuestion(q)) {
      const extVal = questionCompletion?.[q.id];
      if (typeof extVal === "boolean") return extVal;
      const locVal = localCompletion[q.id];
      if (typeof locVal === "boolean") return locVal;
      if (q.answerType === "checklist_points" && (tarChecklistSelections?.[q.id]?.length || 0) > 0) {
        return true;
      }
      return Boolean(submittedCurrent);
    }
    return true;
  };

  // Reset starting card cleanly when child/cycle/period changes
  useEffect(() => {
    if (lastResetKeyRef.current === resetKey) return;
    lastResetKeyRef.current = resetKey;
    clearPendingAutoNext();
    setLocalCompletion({});
    setShowSubmitValidation(false);
    const firstEditableIncomplete = fixedOpen.findIndex(
      (item) =>
        isItemEditable(item) &&
        (typeof tarScores[item.q.id] !== "number" ||
          (isExplicitCompleteQuestion(item.q) &&
            !item.submittedCurrent &&
            questionCompletion?.[item.q.id] !== true &&
            !(item.q.answerType === "checklist_points" && (tarChecklistSelections?.[item.q.id]?.length || 0) > 0)))
    );
    const firstEditable = fixedOpen.findIndex((item) => isItemEditable(item));
    const firstOpen = fixedOpen.findIndex((item) => item.avail.isOpen);
    setCurrentIndex(
      firstEditableIncomplete >= 0
        ? firstEditableIncomplete
        : firstEditable >= 0
        ? firstEditable
        : firstOpen >= 0
        ? firstOpen
        : 0
    );
    setDragOffsetX(0);
  }, [resetKey, fixedOpen, editableByQId, tarScores, questionCompletion, tarChecklistSelections]);

  // Clamp index if open list shrinks
  useEffect(() => {
    if (currentIndex > fixedOpen.length) {
      setCurrentIndex(fixedOpen.length);
    }
  }, [currentIndex, fixedOpen.length]);

  if (fixedOpen.length === 0) return null;

  const totalSteps = fixedOpen.length + 1; // +1 for Final Summary & Submit card
  const isSummaryCard = currentIndex >= fixedOpen.length;
  const openItems = fixedOpen.filter((item) => item.avail.isOpen);
  const editableItems = fixedOpen.filter((item) => isItemEditable(item));
  const editableCount = editableItems.length;
  const openCount = openItems.length;
  const answeredCount = openItems.filter((item) => isQuestionComplete(item)).length;
  const noAnswerAtAll =
    editableCount > 0 && editableItems.every((item) => typeof tarScores[item.q.id] !== "number");
  const progressPct = Math.round((Math.min(currentIndex + 1, totalSteps) / totalSteps) * 100);

  const missingQuestions = fixedOpen
    .map((item, idx) => ({
      item,
      idx,
      hasAnyScore: typeof tarScores[item.q.id] === "number",
      isComplete: isQuestionComplete(item),
    }))
    .filter((x) => {
      if (!isItemEditable(x.item)) return false;
      if (isOptionalMultiDay(x.item) && !x.hasAnyScore) return false;
      return !x.isComplete;
    });

  const goToIndex = (nextIdx: number) => {
    clearPendingAutoNext();
    const clamped = Math.max(0, Math.min(fixedOpen.length, nextIdx));
    setCurrentIndex(clamped);
    setDragOffsetX(0);
  };

  const scheduleAutoAdvance = (_delayMs: number = 360) => {
    // Disabled: Answer auto-advance is disabled per user request
    clearPendingAutoNext();
  };

  const handleCompletionUpdate = (qId: string, complete: boolean) => {
    setLocalCompletion((prev) => ({ ...prev, [qId]: complete }));
    onQuestionCompletionChange?.(qId, complete);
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
        const isClosed = !item.avail.isOpen;
        const isClosedSubmittedInFocus = isFocus && isClosed && item.submittedCurrent;
        const isSubmittedLocked =
          isClosedSubmittedInFocus || (item.avail.isOpen && !isItemEditable(item));
        const isDone = !isClosed && isQuestionComplete(item);
        const isPartial = !isClosed && !isDone && typeof tarScores[item.q.id] === "number";
        return (
          <button
            key={item.q.id}
            type="button"
            onClick={() => goToIndex(idx)}
            className={`min-h-[36px] min-w-[36px] px-2 rounded-lg text-[11px] font-mono font-extrabold border transition cursor-pointer flex items-center justify-center gap-1 shrink-0 ${
              isCur
                ? "bg-slate-900 text-white border-slate-900 shadow-2xs"
                : isClosed && !isClosedSubmittedInFocus
                ? "bg-amber-50/80 text-amber-700 border-amber-200 hover:bg-amber-100"
                : isSubmittedLocked || isDone
                ? "bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100"
                : isPartial
                ? "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
            }`}
            title={item.q.titleMl}
          >
            {isClosed && !isClosedSubmittedInFocus && !isCur ? (
              <Lock className="w-3 h-3 text-amber-600" />
            ) : (isSubmittedLocked || isDone) && !isCur ? (
              <Check className="w-3 h-3 text-emerald-700" />
            ) : null}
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

  const swipeViewportNode = (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        transform: dragOffsetX !== 0 ? `translateX(${dragOffsetX}px)` : undefined,
        transition: dragOffsetX === 0 ? "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)" : "none",
      }}
      className="touch-pan-y space-y-2.5"
    >
      {backdatedDateLabel && (
        <div className="px-3.5 py-2.5 rounded-2xl bg-amber-50 border border-amber-300 flex items-start gap-2 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="min-w-0 leading-snug">
            <span className="font-extrabold">പഴയ തീയതിയാണ്: {backdatedDateLabel}</span>
            {todayDateLabel ? (
              <span className="block text-[11px] font-semibold text-amber-800 mt-0.5">
                ഇന്നത്തെ ({todayDateLabel}) എൻട്രിയല്ല. സമർപ്പിക്കുമ്പോൾ 2 തവണ ഉറപ്പാക്കും.
              </span>
            ) : null}
          </div>
        </div>
      )}
      {activeItem ? (() => {
        const { q, bucket, avail, submittedCurrent } = activeItem;
        const isEditable = isItemEditable(activeItem);
        const isLockedOrClosed = !isEditable;
        const reminder = isEditable
          ? formatQuestionRemainingReminderMl(cycle, q, avail, "parent", submittedCurrent)
          : null;
        const rawVal = tarScores[q.id];
        const curBaseVal = rawVal ?? 0;
        const bonusMax = computeQuestionBonusMaxPoints(q);
        const bonusEarnedNow = bonusMax > 0 && tarBonusChecked[q.id] ? bonusMax : 0;
        const loggedCount = getLoggedPeriodCountForQuestion(record, "parent", q.id, bucket);
        const accumulatedBonus =
          bonusMax > 0
            ? Math.max(0, Number(record?.parentBonusScores?.[q.id] || 0))
            : 0;
        const accumulatedPts =
          Math.max(0, Number(record?.parentScores?.[q.id] || 0)) + accumulatedBonus;
        const qTotalNow = curBaseVal + bonusEarnedNow;
        const qMaxNow = computeQuestionBaseMaxPoints(q) + bonusMax;
        const activeDone = isQuestionComplete(activeItem);

        return (
          <div
            key={`${resetKey}_${q.id}`}
            className={`p-4 sm:p-5 rounded-2xl border space-y-3.5 shadow-2xs transition ${
              isLockedOrClosed
                ? "bg-slate-50 border-slate-200"
                : !submittedCurrent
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
                  ചോദ്യം {String(currentIndex + 1).padStart(2, "0")}
                  {submittedCurrent ? " · രേഖപ്പെടുത്തി" : ""}
                  {bucket !== "term" && loggedCount > 0
                    ? hidePoints
                      ? ` · ആകെ ${loggedCount} രേഖ`
                      : ` · ആകെ ${loggedCount} രേഖ (${accumulatedPts} pt)`
                    : ""}
                </span>
                <h4 className="text-sm sm:text-base font-extrabold text-slate-900 mt-1 leading-snug">
                  {q.titleMl}
                </h4>
                {q.descriptionMl && (
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{q.descriptionMl}</p>
                )}
              </div>

              {!hidePoints && (
                isGamifiedTerm ? (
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
                )
              )}
            </div>

            {!avail.isOpen && !(isFocus && submittedCurrent) ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 flex items-start gap-2">
                <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{avail.reasonMl || "ഈ ചോദ്യം ഇപ്പോൾ തുറന്നിട്ടില്ല."}</span>
              </div>
            ) : !isEditable ? (
              <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 flex items-start gap-2">
                <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>ഇതിനകം സമർപ്പിച്ചു ✓</span>
              </div>
            ) : reminder ? (
              <div
                className={`p-3 rounded-xl border text-xs font-bold flex items-start gap-2 ${
                  reminder.isUrgentLastDay
                    ? "bg-amber-50 border-amber-200 text-amber-900"
                    : "bg-sky-50 border-sky-200 text-sky-900"
                }`}
              >
                <Clock
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    reminder.isUrgentLastDay ? "text-amber-600" : "text-sky-600"
                  }`}
                />
                <span>{reminder.textMl}</span>
              </div>
            ) : null}

            <div className={isLockedOrClosed ? "pointer-events-none opacity-55" : ""}>
              {renderQuestionInputWidget(
                q,
                rawVal,
                (val) => {
                  if (isLockedOrClosed) return;
                  onChangeScore(q, val);
                },
                false,
                {
                  widgetKey: `${studentId}_${curCad}_${resetKey}_${q.id}`,
                  hidePoints,
                  initialCompleted: activeDone,
                  selectedChecklist: tarChecklistSelections?.[q.id],
                  initialNamazDetail: tarNamazDetails?.[q.id],
                  onNamazDetailChange: (detail) => {
                    if (isLockedOrClosed) return;
                    onNamazDetailChange?.(q, detail);
                  },
                  onChecklistChange: (keys, total) => {
                    if (isLockedOrClosed) return;
                    onChecklistChange?.(q, keys, total);
                  },
                  onCompletionChange: (complete) => {
                    if (isLockedOrClosed) return;
                    handleCompletionUpdate(q.id, complete);
                  },
                  onAutoAdvanceReady: undefined,
                  onCancelAutoAdvance: clearPendingAutoNext,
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
                disabled={isLockedOrClosed}
                uiStyle={isGamifiedTerm ? "gamified" : "classic"}
                hidePoints={hidePoints}
                onFeedback={isGamifiedTerm ? fireGamifiedWidgetFeedback : undefined}
                onToggle={(next) => {
                  if (isLockedOrClosed) return;
                  onToggleBonus(q, next);
                }}
              />
            )}

            {!isLockedOrClosed && (
              <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 min-w-0">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => goToIndex(currentIndex - 1)}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center gap-1 cursor-pointer transition whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                  <span>മുമ്പത്തേത്</span>
                </button>

                <button
                  type="button"
                  onClick={() => goToIndex(currentIndex + 1)}
                  className={`flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition shadow-2xs leading-tight text-center ${
                    activeDone
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                  }`}
                >
                  <span className="min-w-0 break-words">
                    {currentIndex === fixedOpen.length - 1
                      ? "പൂർത്തിയാക്കി · സമ്മറി"
                      : activeDone
                        ? "അടുത്ത ചോദ്യം"
                        : "അടുത്തതിലേക്ക്"}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            )}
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
              {!hidePoints && (
                <span className="text-lg font-mono font-black text-emerald-700 block leading-none">
                  {catEarnedPts} / {catMaxPts} pt
                </span>
              )}
              <span className="text-[11px] font-bold text-slate-500">
                {answeredCount}/{openCount} പൂർത്തിയായി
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
            {fixedOpen.map((item, idx) => {
              const { q, avail, submittedCurrent } = item;
              const isClosed = !avail.isOpen;
              const isEditable = isItemEditable(item);
              const isSubmittedLocked = avail.isOpen && !isEditable;
              const isDone = !isClosed && isQuestionComplete(item);
              const isOptMulti = isEditable && isOptionalMultiDay(item);
              const isOptSkipped = isOptMulti && typeof tarScores[q.id] !== "number";
              const isPartial = !isClosed && isEditable && !isDone && typeof tarScores[q.id] === "number";
              const rowReminder = isOptMulti
                ? formatQuestionRemainingReminderMl(cycle, q, avail, "parent", submittedCurrent)
                : null;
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
                  className={`w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition cursor-pointer animate-stagger-item interactive-card ${
                    isClosed || isSubmittedLocked || isOptSkipped
                      ? "bg-slate-50 hover:bg-slate-100"
                      : !isDone
                      ? "bg-rose-50/55 hover:bg-rose-50"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-slate-800 block truncate">
                      {idx + 1}. {q.titleMl}
                    </span>
                    {isClosed && !(isFocus && submittedCurrent) ? (
                      <span className="text-[10px] font-bold text-amber-700 flex items-center gap-1 mt-0.5">
                        <Lock className="w-3 h-3 shrink-0" />
                        <span className="truncate">{avail.reasonMl || "ഇപ്പോൾ തുറന്നിട്ടില്ല"}</span>
                      </span>
                    ) : isSubmittedLocked || (isFocus && isClosed && submittedCurrent) ? (
                      <span className="text-[10px] font-bold text-slate-600 flex items-center gap-1 mt-0.5">
                        <Lock className="w-3 h-3 shrink-0 text-slate-500" />
                        <span>ഇതിനകം സമർപ്പിച്ചു ✓</span>
                      </span>
                    ) : (
                      <>
                        {bonusVal > 0 && (
                          <span className="text-[10px] font-bold text-amber-700 block">
                            + {q.bonusConfig?.labelMl}
                            {!hidePoints ? ` (+${bonusVal})` : ""}
                          </span>
                        )}
                        {isOptSkipped ? (
                          <span
                            className={`text-[10px] font-bold block ${
                              rowReminder?.isUrgentLastDay ? "text-amber-700" : "text-sky-700"
                            }`}
                          >
                            {rowReminder?.textMl || "ഓപ്ഷണൽ · പിന്നീട് ചെയ്യാം"}
                          </span>
                        ) : !isDone ? (
                          <span className="text-[10px] font-extrabold text-rose-700 block">
                            {isPartial
                              ? "ഭാഗികം (എല്ലാ വക്തുകളും പൂർത്തിയാക്കുക) · തിരുത്താൻ തൊടുക →"
                              : "രേഖപ്പെടുത്തിയില്ല · ഉത്തരം നൽകാൻ തൊടുക →"}
                          </span>
                        ) : rowReminder ? (
                          <span
                            className={`text-[10px] font-bold block ${
                              rowReminder.isUrgentLastDay ? "text-amber-700" : "text-emerald-700"
                            }`}
                          >
                            {rowReminder.textMl}
                          </span>
                        ) : null}
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                    {isClosed ? (
                      <span className="text-[11px] font-sans font-extrabold text-amber-700">
                        {avail.windowLabelMl || "അടച്ചത്"}
                      </span>
                    ) : isSubmittedLocked ? (
                      <span className="text-[11px] font-sans font-extrabold text-emerald-700">
                        {!hidePoints ? `${baseVal + bonusVal}/${qMax}` : "സമർപ്പിച്ചു ✓"}
                      </span>
                    ) : isOptSkipped ? (
                      <span className="text-[11px] font-sans font-extrabold text-sky-700">
                        ഓപ്ഷണൽ
                      </span>
                    ) : !hidePoints ? (
                      <span
                        className={`text-xs font-extrabold ${
                          isDone ? "text-emerald-700" : isPartial ? "text-amber-700" : "text-rose-600"
                        }`}
                      >
                        {baseVal + bonusVal}/{qMax}
                      </span>
                    ) : (
                      <span
                        className={`text-[11px] font-sans font-extrabold ${
                          isDone ? "text-emerald-700" : isPartial ? "text-amber-700" : "text-rose-600"
                        }`}
                      >
                        {isDone ? "പൂർത്തി ✓" : isPartial ? "അപൂർണ്ണം" : "ബാക്കി"}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              );
            })}
          </div>

          <label className="min-h-[44px] p-3.5 rounded-xl bg-emerald-50/75 border border-emerald-200 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={tarDeclaration}
              onChange={(e) => {
                setTarDeclaration(e.target.checked);
                if (e.target.checked && missingQuestions.length === 0 && !noAnswerAtAll) {
                  setShowSubmitValidation(false);
                }
              }}
              className="w-5 h-5 mt-0.5 accent-emerald-600 shrink-0 cursor-pointer"
            />
            <span className="text-xs font-bold text-emerald-950 leading-relaxed">
              ഞാൻ കുട്ടിയുടെ രക്ഷിതാവാണ്. മുകളിൽ നൽകിയ എല്ലാ വിവരങ്ങളും എന്റെ സത്യസന്ധമായ വിലയിരുത്തലാണെന്നും സമർപ്പിച്ച ശേഷം ലോക്ക് ആകുമെന്നും ഉറപ്പ് നൽകുന്നു.
            </span>
          </label>

          {/* Clear Inline Missing-Question Alert with Direct Jump Links */}
          {showSubmitValidation && (missingQuestions.length > 0 || !tarDeclaration || noAnswerAtAll) && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 space-y-2.5 text-xs"
            >
              <div className="flex items-start gap-2 font-extrabold text-rose-900">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <p>
                    {missingQuestions.length > 0
                      ? `സബ്മിറ്റ് ചെയ്യുന്നതിന് മുമ്പ് താഴെ പറയുന്ന ${missingQuestions.length} ചോദ്യങ്ങൾ കൂടി പൂർത്തിയാക്കുക:`
                      : noAnswerAtAll
                      ? "സമർപ്പിക്കാൻ കുറഞ്ഞത് ഒരു ചോദ്യത്തിനെങ്കിലും ഉത്തരം നൽകുക."
                      : "ദയവായി സത്യപ്രതിജ്ഞ ചെക്ക്‌ബോക്സ് ടിക്ക് ചെയ്യുക."}
                  </p>
                </div>
              </div>

              {missingQuestions.length > 0 && (
                <div className="space-y-1.5">
                  {missingQuestions.map(({ item, idx, hasAnyScore }) => (
                    <div
                      key={item.q.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-rose-200"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900 truncate">
                          ചോദ്യം {idx + 1}: {item.q.titleMl}
                        </p>
                        <p className="text-[11px] font-semibold text-rose-700">
                          {hasAnyScore
                            ? "എല്ലാ വക്തുകളും / ഉപ-ചോദ്യങ്ങളും പൂർത്തിയാക്കിയിട്ടില്ല"
                            : "ഈ ചോദ്യത്തിന് ഉത്തരം നൽകിയിട്ടില്ല"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => goToIndex(idx)}
                        className="min-h-[36px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <span>ചോദ്യത്തിലേക്ക് പോവുക</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {!tarDeclaration && (
                <p className="text-[11px] font-bold text-rose-800">
                  • മുകളിലെ സത്യപ്രതിജ്ഞ ബോക്സ് ടിക്ക് ചെയ്യാൻ മറക്കരുത്.
                </p>
              )}
            </div>
          )}

          {editableCount === 0 ? (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>നിലവിൽ സമർപ്പിക്കാൻ തുറന്ന ചോദ്യങ്ങളൊന്നുമില്ല.</span>
            </div>
          ) : (
            <button
              type="button"
              disabled={tarSubmitting}
              onClick={() => {
                if (missingQuestions.length > 0 || !tarDeclaration || noAnswerAtAll) {
                  setShowSubmitValidation(true);
                  return;
                }
                setShowSubmitValidation(false);
                onSubmitCategory();
              }}
              className={`w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 disabled:opacity-65 text-white font-extrabold rounded-2xl text-sm flex items-center justify-center gap-2 cursor-pointer transition shadow-2xs ${
                tarSubmitting ? "btn-saving-active" : ""
              }`}
            >
              <SavingButtonContent
                isSaving={tarSubmitting}
                savingLabel="സേവ് ചെയ്ത് സമർപ്പിക്കുന്നു..."
                idleLabel="Submit & Lock"
                icon={<Lock className="w-4 h-4 shrink-0" />}
              />
            </button>
          )}
        </div>
      )}
    </div>
  );

  const thumbControlsNode = (
    <div className="flex items-center justify-between gap-2">
      <button
        type="button"
        disabled={currentIndex === 0}
        onClick={() => goToIndex(currentIndex - 1)}
        className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-extrabold text-slate-800 flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
      >
        <ChevronLeft className="w-4 h-4 shrink-0" />
        <span>മുമ്പത്തേത്</span>
      </button>

      <span className="text-[11px] font-bold text-slate-400 tabular-nums">
        {isSummaryCard ? "സമ്മറി" : `${currentIndex + 1} / ${fixedOpen.length}`}
      </span>

      {isSummaryCard ? (
        <button
          type="button"
          onClick={() => goToIndex(0)}
          className="min-h-[44px] px-3.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
        >
          <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
          <span>ആദ്യ ചോദ്യം</span>
        </button>
      ) : (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => goToIndex(fixedOpen.length)}
            title="നേരിട്ട് സമ്മറിയിലേക്ക് പോകുക"
            className="min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="hidden sm:inline">സമ്മറി</span>
          </button>
          <button
            type="button"
            onClick={() => goToIndex(currentIndex + 1)}
            className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shadow-2xs"
          >
            <span>{currentIndex === fixedOpen.length - 1 ? "സമ്മറി" : "അടുത്തത്"}</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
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
        {/* Minimal Focus Header: Close, Student/Cadence, Live Countdown, Optional Score, Mute & Progress */}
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
                <div
                  className={`text-[11px] font-semibold truncate tabular-nums ${
                    backdatedDateLabel ? "text-amber-700 font-bold" : "text-slate-500"
                  }`}
                >
                  {backdatedDateLabel
                    ? `പഴയ തീയതി: ${backdatedDateLabel} · `
                    : activeSlotLabelMl
                      ? `${activeSlotLabelMl} · `
                      : ""}
                  {isSummaryCard
                    ? "അവസാന സമ്മറി"
                    : `ചോദ്യം ${currentIndex + 1}/${fixedOpen.length}`}
                  {` · ${answeredCount} പൂർത്തി`}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
              {focusCountdownNode}
              {!hidePoints && (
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
              )}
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
            {stepJumpStripNode}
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
              {answeredCount}/{openCount} പൂർത്തി
            </span>
          </div>

          {!hidePoints && (
            <span className="text-xs font-mono font-extrabold text-emerald-700">
              {catEarnedPts}/{catMaxPts} pt
            </span>
          )}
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

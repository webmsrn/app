import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  CalendarDays,
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  Pencil,
  RotateCcw,
  Star,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { StudentTarbiyahRecord, TarbiyahCycle } from "../../types";
import {
  VictoryClassStats,
  VictoryReceiptSnapshot,
  computeTarbiyahVictoryInsights,
} from "../../utils/tarbiyahVictoryInsights";
import {
  playTarbiyahVictoryFanfare,
  prefersReducedMotion,
} from "../../utils/tarbiyahGamifiedFeedback";
import { triggerVictoryConfetti } from "../../utils/tarbiyahCelebration";
import LiveCountdownTimer from "../LiveCountdownTimer";

interface ParentVictoryDashboardProps {
  cycle: Partial<TarbiyahCycle>;
  record: StudentTarbiyahRecord | null;
  studentName: string;
  hidePoints: boolean;
  lastReceipt?: VictoryReceiptSnapshot | null;
  classStats?: VictoryClassStats | null;
  sfxMuted: boolean;
  onToggleMute: () => void;
  /** Increment whenever receipt is closed to trigger one-shot confetti/fanfare/count-up reveal */
  celebrateNonce: number;
  nextOpeningSlot?: {
    targetIso: string;
    titleMl: string;
    subtitleMl?: string;
    instructionMl?: string;
  } | null;
  timerRefreshTick: number;
  onRefreshPortal: () => void;
  canEditEntry: boolean;
  editButtonLabelMl?: string;
  editLockedReasonMl?: string;
  onEditEntry: () => void;
  missedDaysCount?: number;
  onOpenMissedDay?: () => void;
}

const fmtPt = (n: number): string => {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
};

export const ParentVictoryDashboard: React.FC<ParentVictoryDashboardProps> = ({
  cycle,
  record,
  studentName,
  hidePoints,
  lastReceipt,
  classStats,
  sfxMuted,
  onToggleMute,
  celebrateNonce,
  nextOpeningSlot,
  timerRefreshTick,
  onRefreshPortal,
  canEditEntry,
  editButtonLabelMl = "എൻട്രി തിരുത്തുക",
  editLockedReasonMl,
  onEditEntry,
  missedDaysCount = 0,
  onOpenMissedDay,
}) => {
  const insights = useMemo(
    () =>
      computeTarbiyahVictoryInsights({
        cycle,
        record,
        lastReceipt,
        classStats,
      }),
    [cycle, record, lastReceipt, classStats]
  );

  // Smooth count-up + SVG ring progress animation
  const [animProgress, setAnimProgress] = useState<number>(() =>
    hidePoints || prefersReducedMotion() ? 1 : 0
  );
  const [localReplayCount, setLocalReplayCount] = useState<number>(0);
  const lastCelebratedNonceRef = useRef<number>(0);

  const revealKey = `${celebrateNonce}:${localReplayCount}:${insights.entryPeriodKey}:${insights.earnedPoints}`;

  useEffect(() => {
    if (hidePoints) {
      setAnimProgress(1);
      return;
    }
    if (prefersReducedMotion()) {
      setAnimProgress(1);
      return;
    }
    setAnimProgress(0);
    let rafId = 0;
    const durationMs = 950;
    const startMs = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startMs) / durationMs);
      // Smooth cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      setAnimProgress(eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [hidePoints, revealKey]);

  // Fire confetti + sound once per receipt dismissal (never when points are hidden)
  useEffect(() => {
    if (hidePoints) return;
    if (celebrateNonce <= 0) return;
    if (lastCelebratedNonceRef.current === celebrateNonce) return;
    lastCelebratedNonceRef.current = celebrateNonce;
    triggerVictoryConfetti(insights.isPerfectScore);
    if (!sfxMuted) {
      playTarbiyahVictoryFanfare(false);
    }
  }, [celebrateNonce, hidePoints, insights.isPerfectScore, sfxMuted]);

  const handleReplay = () => {
    if (hidePoints) return;
    setLocalReplayCount((c) => c + 1);
    triggerVictoryConfetti(insights.isPerfectScore);
    if (!sfxMuted) {
      playTarbiyahVictoryFanfare(false);
    }
  };

  // --- CALM POINTS-HIDDEN MODE ---
  if (hidePoints) {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 text-center space-y-4">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
            <CheckCircle2 className="w-9 h-9 text-emerald-600" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
              തർബിയ്യത്ത് വിജയകരമായി സമർപ്പിച്ചു ✓
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              {studentName} · {insights.entryLabelMl}
            </p>
            {insights.totalSubmittedDays > 0 && (
              <p className="text-xs font-semibold text-emerald-700 pt-1 tabular-nums">
                ആകെ രേഖപ്പെടുത്തിയ ദിവസങ്ങൾ: {insights.totalSubmittedDays}
              </p>
            )}
          </div>
        </div>

        {nextOpeningSlot?.targetIso && (
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-emerald-950">
              <Clock className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{nextOpeningSlot.titleMl}</span>
              {nextOpeningSlot.subtitleMl && (
                <span className="text-emerald-700 font-semibold">· {nextOpeningSlot.subtitleMl}</span>
              )}
            </div>
            <LiveCountdownTimer
              refreshNonce={timerRefreshTick}
              target={nextOpeningSlot.targetIso}
              label="അടുത്ത എൻട്രി തുറക്കാൻ ബാക്കി സമയം:"
              variant="cards"
              tone="emerald"
              expiredLabel="ഇപ്പോൾ തുറന്നു"
              refreshLabel="റീഫ്രഷ്"
              onRefresh={onRefreshPortal}
            />
          </div>
        )}

        {missedDaysCount > 0 && onOpenMissedDay && (
          <button
            type="button"
            onClick={onOpenMissedDay}
            className="w-full min-h-[44px] px-4 rounded-2xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <CalendarDays className="w-4 h-4 shrink-0" />
            <span>വിട്ടുപോയ {missedDaysCount} ദിവസങ്ങൾ രേഖപ്പെടുത്താം</span>
          </button>
        )}

        {canEditEntry ? (
          <div className="pt-1 flex justify-center">
            <button
              type="button"
              onClick={onEditEntry}
              className="min-h-[44px] px-5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{editButtonLabelMl}</span>
            </button>
          </div>
        ) : editLockedReasonMl ? (
          <p className="text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>{editLockedReasonMl}</span>
          </p>
        ) : null}
      </div>
    );
  }

  // --- FULL GAMIFIED VICTORY & POINTS DASHBOARD (showParentPoints = ON) ---
  const displayedScore = Math.round(insights.earnedPoints * animProgress * 10) / 10;
  const displayedPct = Math.round(insights.percentage * animProgress);
  const ringRadius = 74;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - (insights.percentage / 100) * animProgress);

  const outerRadius = 88;
  const outerCircumference = 2 * Math.PI * outerRadius;
  const outerOffset = outerCircumference * (1 - (insights.rank.progressPct / 100) * animProgress);

  const headlineMl = insights.isPerfectScore
    ? "അത്യുഗ്രൻ! ഫുൾ സ്കോർ നേടി!"
    : insights.percentage >= 85
    ? "മിന്നുന്ന പ്രകടനം! അല്പം കൂടി മുന്നോട്ട്!"
    : insights.percentage >= 60
    ? "നല്ല മുന്നേറ്റം! ഫുൾ സ്കോർ അരികിലുണ്ട്"
    : "തുടങ്ങാം! അടുത്ത തവണ കൂടുതൽ പോയിന്റ് നേടാം";

  const sublineMl = insights.isPerfectScore
    ? "ഇന്നത്തെ എല്ലാ പോയിന്റുകളും സ്വന്തമാക്കി. ഈ ആവേശം തുടരൂ!"
    : `അടുത്ത എൻട്രിയിൽ +${fmtPt(insights.missedPointsTotal)} pt കൂടി നേടിയാൽ 100% തികയ്ക്കാം`;

  const unlockedBadgeCount = insights.badges.filter((b) => b.unlocked).length;
  const xpBarPct = Math.round(insights.rank.progressPct * animProgress);

  return (
    <div className="space-y-5">
      {/* HERO VICTORY ARENA */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 text-white p-5 sm:p-7 shadow-lg border border-emerald-900/60">
        {/* Soft non-animated ambient radial glow */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[380px] h-[260px] rounded-full blur-3xl opacity-30 ${
            insights.isPerfectScore ? "bg-amber-400" : "bg-emerald-400"
          }`}
        />

        {/* Top Bar inside Arena */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="min-w-0 text-xs text-emerald-200/90 font-medium truncate">
            <span>{insights.entryLabelMl}</span>
            <span aria-hidden="true" className="mx-1.5 opacity-60">·</span>
            <span>{studentName}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleReplay}
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/18 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              title="ആഘോഷം വീണ്ടും കാണുക"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">വീണ്ടും</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/18 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              aria-label={sfxMuted ? "ശബ്ദം ഓൺ ചെയ്യുക" : "ശബ്ദം ഓഫ് ചെയ്യുക"}
            >
              {sfxMuted ? <VolumeX className="w-4 h-4 text-slate-300" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
              <span className="hidden sm:inline">{sfxMuted ? "മ്യൂട്ട്" : "ശബ്ദം"}</span>
            </button>
          </div>
        </div>

        {/* Centerpiece Trophy & Glowing Concentric Rings */}
        <div className="relative z-10 flex flex-col items-center text-center pt-5 pb-2 space-y-4">
          <div className="relative w-52 h-52 sm:w-56 sm:h-56 flex items-center justify-center">
            <svg
              viewBox="0 0 200 200"
              className="w-full h-full -rotate-90"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="tarbiyahVictoryScoreGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={insights.isPerfectScore ? "#fde047" : "#34d399"} />
                  <stop offset="100%" stopColor={insights.isPerfectScore ? "#f59e0b" : "#fbbf24"} />
                </linearGradient>
                <filter id="tarbiyahVictoryGlow" x="-25%" y="-25%" width="150%" height="150%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Outer XP ring track */}
              <circle
                cx="100"
                cy="100"
                r={outerRadius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="5"
              />
              {/* Outer XP ring progress */}
              <circle
                cx="100"
                cy="100"
                r={outerRadius}
                fill="none"
                stroke="rgba(251,191,36,0.65)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={outerCircumference}
                strokeDashoffset={outerOffset}
              />

              {/* Inner main score ring track */}
              <circle
                cx="100"
                cy="100"
                r={ringRadius}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="12"
              />
              {/* Inner main score ring glowing arc */}
              <circle
                cx="100"
                cy="100"
                r={ringRadius}
                fill="none"
                stroke="url(#tarbiyahVictoryScoreGrad)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                filter="url(#tarbiyahVictoryGlow)"
              />
            </svg>

            {/* Inside Rings: Trophy + Animated Count-Up Score */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-1.5 shadow-md ${
                  insights.isPerfectScore
                    ? "bg-amber-400 text-slate-950"
                    : "bg-emerald-500/20 text-amber-300 border border-amber-300/30"
                }`}
              >
                <Trophy className="w-7 h-7" />
              </div>
              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                  {fmtPt(displayedScore)}
                </span>
                <span className="text-sm font-semibold text-emerald-200/80">
                  / {fmtPt(insights.maxPoints)}
                </span>
              </div>
              <span className="text-xs font-bold text-amber-300 tabular-nums mt-0.5">
                {displayedPct}% സ്കോർ
              </span>
            </div>
          </div>

          {/* Headline & Quiet Metadata */}
          <div className="space-y-1.5 max-w-lg">
            <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight text-balance">
              {headlineMl}
            </h3>
            <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
              {sublineMl}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-amber-200/90 pt-1 tabular-nums">
              <span>ലെവൽ {insights.rank.level} · {insights.rank.titleMl}</span>
              {insights.bonusEarnedPoints > 0 && (
                <>
                  <span aria-hidden="true" className="opacity-50">·</span>
                  <span>ബോണസ് +{fmtPt(insights.bonusEarnedPoints)} pt</span>
                </>
              )}
              {insights.isNewPersonalBest && (
                <>
                  <span aria-hidden="true" className="opacity-50">·</span>
                  <span className="text-amber-300 font-bold">പുതിയ പേഴ്സണൽ ബെസ്റ്റ്!</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2-COLUMN MOTIVATION MODULES */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. XP LEVEL & RANK PROGRESSION */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500">XP ലെവൽ & റാങ്ക്</p>
              <h4 className="text-base font-extrabold text-slate-900 mt-0.5">
                ലെവൽ {insights.rank.level} · {insights.rank.titleMl}
              </h4>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="font-bold text-slate-800">{fmtPt(insights.rank.totalXp)} XP</span>
              <span className="text-slate-500">
                അടുത്തത്: {insights.rank.nextTitleMl} ({fmtPt(insights.rank.nextTierXp)} XP)
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-transform duration-300 origin-left"
                style={{ transform: `scaleX(${Math.max(0.03, xpBarPct / 100)})` }}
              />
            </div>
            <p className="text-xs text-slate-600 tabular-nums">
              അടുത്ത റാങ്കിലേക്കെത്താൻ <strong className="text-slate-900">{fmtPt(insights.rank.xpToNext)} XP</strong> കൂടി മതി.
            </p>
          </div>
        </section>

        {/* 2. PERSONAL BEST & LAST ENTRY COMPARISON */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500">പേഴ്സണൽ ബെസ്റ്റും താരതമ്യവും</p>
              <h4 className="text-base font-extrabold text-slate-900 mt-0.5 tabular-nums">
                {insights.isNewPersonalBest
                  ? "പുതിയ റെക്കോർഡ്!"
                  : insights.deltaFromPrevious !== null
                  ? insights.deltaFromPrevious > 0
                    ? `കഴിഞ്ഞ തവണത്തേക്കാൾ +${fmtPt(insights.deltaFromPrevious)} pt`
                    : insights.deltaFromPrevious < 0
                    ? `കഴിഞ്ഞ തവണത്തേക്കാൾ ${fmtPt(insights.deltaFromPrevious)} pt`
                    : "കഴിഞ്ഞ തവണത്തെ അതേ സ്കോർ"
                  : "ആദ്യ എൻട്രി രേഖപ്പെടുത്തി"}
              </h4>
            </div>
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                insights.deltaFromPrevious !== null && insights.deltaFromPrevious < 0
                  ? "bg-amber-50 text-amber-600"
                  : "bg-emerald-50 text-emerald-600"
              }`}
            >
              {insights.deltaFromPrevious !== null && insights.deltaFromPrevious < 0 ? (
                <TrendingDown className="w-5 h-5" />
              ) : (
                <TrendingUp className="w-5 h-5" />
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-100 text-xs tabular-nums">
            <div>
              <p className="text-slate-500">കഴിഞ്ഞ എൻട്രി</p>
              {insights.previousEntry ? (
                <>
                  <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                    {fmtPt(insights.previousEntry.earned)} / {fmtPt(insights.previousEntry.max)}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{insights.previousEntry.percentage}%</p>
                </>
              ) : (
                <p className="text-sm font-bold text-slate-400 mt-0.5">—</p>
              )}
            </div>
            <div>
              <p className="text-slate-500">ഏറ്റവും ഉയർന്ന സ്കോർ</p>
              {insights.personalBest ? (
                <>
                  <p className="text-sm font-extrabold text-emerald-700 mt-0.5">
                    {fmtPt(insights.personalBest.earned)} / {fmtPt(insights.personalBest.max)}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{insights.personalBest.percentage}%</p>
                </>
              ) : (
                <p className="text-sm font-bold text-slate-400 mt-0.5">—</p>
              )}
            </div>
          </div>
        </section>

        {/* 3. DAILY STREAK & MILESTONE BADGES */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500">സ്ട്രീക്കും മൈൽസ്റ്റോൺ ബാഡ്ജുകളും</p>
              <h4 className="text-base font-extrabold text-slate-900 mt-0.5 tabular-nums">
                {insights.streakDays} ദിവസത്തെ സ്ട്രീക്ക്
              </h4>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                മികച്ച സ്ട്രീക്ക്: {insights.bestStreakDays} ദിവസം · {unlockedBadgeCount}/{insights.badges.length} ബാഡ്ജുകൾ
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
            {insights.badges.map((badge) => (
              <div
                key={badge.id}
                className={`p-2.5 rounded-xl border text-left transition-colors ${
                  badge.unlocked
                    ? "bg-amber-50/70 border-amber-200 text-slate-900"
                    : "bg-slate-50 border-slate-100 text-slate-400"
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  {badge.id === "full_score" ? (
                    <Star className={`w-4 h-4 ${badge.unlocked ? "text-amber-500" : "text-slate-300"}`} />
                  ) : badge.id === "bonus_collector" ? (
                    <Award className={`w-4 h-4 ${badge.unlocked ? "text-emerald-600" : "text-slate-300"}`} />
                  ) : (
                    <Flame className={`w-4 h-4 ${badge.unlocked ? "text-orange-500" : "text-slate-300"}`} />
                  )}
                  <span className="text-[10px] font-bold tabular-nums">
                    {badge.progressLabelMl}
                  </span>
                </div>
                <p className="text-[11px] font-extrabold leading-tight truncate">
                  {badge.titleMl}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 4. ANONYMOUS CLASS AVERAGE & TOP TARGET BENCHMARK */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500">ക്ലാസ്സ് താരതമ്യം (സ്വകാര്യത സുരക്ഷിതം)</p>
              <h4 className="text-base font-extrabold text-slate-900 mt-0.5">
                {insights.classBenchmark.hasPeerBenchmark
                  ? insights.classBenchmark.diffFromAvgPct > 0
                    ? `ക്ലാസ്സ് ശരാശരിയേക്കാൾ +${insights.classBenchmark.diffFromAvgPct}% മുന്നിൽ`
                    : insights.classBenchmark.diffFromAvgPct === 0
                    ? "ക്ലാസ്സ് ശരാശരിക്ക് ഒപ്പം"
                    : `ശരാശരിയിലെത്താൻ ${Math.abs(insights.classBenchmark.diffFromAvgPct)}% കൂടി`
                  : "ക്ലാസ്സിലെ ആദ്യ മുന്നേറ്റക്കാരിൽ ഒരാൾ!"}
              </h4>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>

          {insights.classBenchmark.hasPeerBenchmark ? (
            <div className="space-y-3 pt-1">
              <div className="space-y-1">
                <div className="flex justify-between text-xs tabular-nums">
                  <span className="font-semibold text-slate-700">നിങ്ങളുടെ ശതമാനം</span>
                  <span className="font-extrabold text-emerald-700">{insights.classBenchmark.studentCyclePct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-transform duration-300 origin-left"
                    style={{
                      transform: `scaleX(${Math.max(0.02, (insights.classBenchmark.studentCyclePct / 100) * animProgress)})`,
                    }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs tabular-nums">
                  <span className="font-semibold text-slate-600">ക്ലാസ്സ് ശരാശരി</span>
                  <span className="font-bold text-slate-800">{insights.classBenchmark.averagePct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-sky-500 transition-transform duration-300 origin-left"
                    style={{
                      transform: `scaleX(${Math.max(0.02, (insights.classBenchmark.averagePct / 100) * animProgress)})`,
                    }}
                  />
                </div>
              </div>

              <p className="text-xs text-slate-600 pt-1 border-t border-slate-100 tabular-nums">
                {insights.classBenchmark.gapToTopScore > 0 ? (
                  <>
                    ക്ലാസ്സിലെ ഉയർന്ന ടാർഗെറ്റ് (<strong className="text-slate-900">{fmtPt(insights.classBenchmark.highestScore)} pt</strong>) മറികടക്കാൻ{" "}
                    <strong className="text-emerald-700">{fmtPt(insights.classBenchmark.gapToTopScore)} pt</strong> കൂടി നേടൂ!
                  </>
                ) : (
                  <strong className="text-emerald-700">
                    നിങ്ങൾ ക്ലാസ്സിലെ ഉയർന്ന ടാർഗെറ്റ് നിലവാരത്തിലാണ്!
                  </strong>
                )}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-100">
              കൂടുതൽ കുട്ടികൾ എൻട്രി സമർപ്പിക്കുമ്പോൾ നിങ്ങളുടെ ക്ലാസ്സിലെ ശരാശരിയും ഉയർന്ന ടാർഗെറ്റ് സ്കോറും ഇവിടെ താരതമ്യം ചെയ്ത് കാണാം. ആരുടെയും പേര് വിവരങ്ങൾ മറ്റുള്ളവർക്ക് കാണിക്കില്ല.
            </p>
          )}
        </section>
      </div>

      {/* 5. MISSED POINTS BREAKDOWN (FULL-SCORE GAP) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">ഫുൾ സ്കോർ ഗ്യാപ്പ് വിശദാംശങ്ങൾ</p>
            <h4 className="text-base font-extrabold text-slate-900 mt-0.5">
              {insights.missedItems.length === 0
                ? "നഷ്ടപ്പെട്ട പോയിന്റുകൾ ഒന്നുമില്ല — സമ്പൂർണ്ണ വിജയം!"
                : `അടുത്ത തവണ +${fmtPt(insights.missedPointsTotal)} pt കൂടി നേടാൻ കഴിയുന്നവ`}
            </h4>
          </div>
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              insights.missedItems.length === 0
                ? "bg-amber-50 text-amber-600"
                : "bg-rose-50 text-rose-600"
            }`}
          >
            {insights.missedItems.length === 0 ? (
              <Trophy className="w-5 h-5" />
            ) : (
              <Target className="w-5 h-5" />
            )}
          </div>
        </div>

        {insights.missedItems.length === 0 ? (
          <p className="text-xs text-slate-600 leading-relaxed">
            ഈ എൻട്രിയിലെ എല്ലാ ചോദ്യങ്ങളിലും ബോണസ് അടക്കം മുഴുവൻ പോയിന്റുകളും സ്വന്തമാക്കിയിരിക്കുന്നു. അടുത്ത എൻട്രിയിലും ഈ ഫുൾ സ്കോർ നിലനിർത്തൂ!
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {insights.missedItems.map((item) => (
              <div
                key={item.key}
                className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">{item.titleMl}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    നേടിയത്: {fmtPt(item.earned)} / {fmtPt(item.max)} pt
                    {item.bonusGap > 0 && item.baseGap === 0
                      ? " · ബോണസ് പോയിന്റ് ബാക്കി"
                      : item.bonusGap > 0
                      ? " · ബോണസ് ഉൾപ്പെടെ"
                      : ""}
                  </p>
                </div>
                <span className="font-mono font-extrabold text-amber-700 shrink-0 tabular-nums whitespace-nowrap">
                  +{fmtPt(item.totalGap)} pt
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* NEXT ENTRY COUNTDOWN */}
      {nextOpeningSlot?.targetIso && (
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-emerald-950">
            <Clock className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{nextOpeningSlot.titleMl}</span>
            {nextOpeningSlot.subtitleMl && (
              <span className="text-emerald-700 font-semibold">· {nextOpeningSlot.subtitleMl}</span>
            )}
          </div>
          <LiveCountdownTimer
            refreshNonce={timerRefreshTick}
            target={nextOpeningSlot.targetIso}
            label="അടുത്ത ഫുൾ സ്കോർ അവസരത്തിന് ബാക്കി സമയം:"
            variant="cards"
            tone="emerald"
            expiredLabel="ഇപ്പോൾ തുറന്നു"
            refreshLabel="റീഫ്രഷ്"
            onRefresh={onRefreshPortal}
          />
          {nextOpeningSlot.instructionMl && (
            <p className="text-xs text-emerald-800 leading-relaxed">{nextOpeningSlot.instructionMl}</p>
          )}
        </div>
      )}

      {/* MISSED PAST DAYS BRIDGE */}
      {missedDaysCount > 0 && onOpenMissedDay && (
        <button
          type="button"
          onClick={onOpenMissedDay}
          className="w-full min-h-[44px] px-4 rounded-2xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <CalendarDays className="w-4 h-4 shrink-0" />
          <span>വിട്ടുപോയ {missedDaysCount} ദിവസങ്ങൾ രേഖപ്പെടുത്തി XP വർദ്ധിപ്പിക്കാം</span>
        </button>
      )}

      {/* SECONDARY EDIT BUTTON BELOW THE DASHBOARD (GATED BY SADAR PERMISSION) */}
      {canEditEntry ? (
        <div className="pt-1 flex justify-center">
          <button
            type="button"
            onClick={onEditEntry}
            className="min-h-[44px] px-5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{editButtonLabelMl}</span>
          </button>
        </div>
      ) : editLockedReasonMl ? (
        <p className="text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>{editLockedReasonMl}</span>
        </p>
      ) : null}
    </div>
  );
};

export default ParentVictoryDashboard;

import {
  StudentTarbiyahRecord,
  TarbiyahCycle,
  TarbiyahQuestion,
  getLocalTodayYmd,
  isTarbiyahParentQuestion,
} from "../types";
import {
  computeQuestionBaseMaxPoints,
  computeQuestionBonusMaxPoints,
  formatYmdWithWeekdayMl,
  getQuestionCadenceBucket,
  isPeriodicBucket,
} from "./tarbiyahCadence";

export interface VictoryReceiptSnapshot {
  periodKey?: string;
  periodLabelMl: string;
  submittedAtIso: string;
  earnedPoints: number;
  maxPoints: number;
  items: {
    questionId?: string;
    titleMl: string;
    score: number;
    max: number;
    bonusMax?: number;
    bonusEarned: number;
  }[];
}

export interface VictoryClassStats {
  totalStudents: number;
  evaluatedCount: number;
  highestScore: number;
  averagePercentage: number;
  fairMaxScore?: number;
}

export interface VictoryMissedItem {
  key: string;
  titleMl: string;
  earned: number;
  max: number;
  baseGap: number;
  bonusGap: number;
  totalGap: number;
}

export interface VictoryBadge {
  id: string;
  titleMl: string;
  subtitleMl: string;
  unlocked: boolean;
  progressLabelMl: string;
}

export interface VictoryRankInfo {
  level: number;
  titleMl: string;
  nextTitleMl: string | null;
  totalXp: number;
  tierStartXp: number;
  nextTierXp: number;
  progressPct: number;
  xpToNext: number;
}

export interface VictoryPeriodSummary {
  periodKey: string;
  labelMl: string;
  earned: number;
  max: number;
  bonusEarned: number;
  percentage: number;
}

export interface VictoryInsights {
  entryLabelMl: string;
  entryPeriodKey: string;
  earnedPoints: number;
  maxPoints: number;
  bonusEarnedPoints: number;
  percentage: number;
  isPerfectScore: boolean;
  missedPointsTotal: number;
  missedItems: VictoryMissedItem[];
  totalSubmittedDays: number;
  streakDays: number;
  bestStreakDays: number;
  rank: VictoryRankInfo;
  badges: VictoryBadge[];
  previousEntry: VictoryPeriodSummary | null;
  personalBest: VictoryPeriodSummary | null;
  deltaFromPrevious: number | null;
  pctDeltaFromPrevious: number | null;
  isNewPersonalBest: boolean;
  classBenchmark: {
    hasPeerBenchmark: boolean;
    totalStudents: number;
    evaluatedCount: number;
    studentCyclePct: number;
    studentCycleScore: number;
    averagePct: number;
    highestScore: number;
    diffFromAvgPct: number;
    gapToTopScore: number;
  };
}

const round1 = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 10) / 10;

const RANK_TIERS: { level: number; minXp: number; titleMl: string }[] = [
  { level: 1, minXp: 0, titleMl: "തുടക്കക്കാരൻ" },
  { level: 2, minXp: 50, titleMl: "ശ്രമശാലി" },
  { level: 3, minXp: 150, titleMl: "തിളങ്ങുന്ന താരം" },
  { level: 4, minXp: 300, titleMl: "ചാമ്പ്യൻ" },
  { level: 5, minXp: 500, titleMl: "മാസ്റ്റർ" },
  { level: 6, minXp: 800, titleMl: "ഇതിഹാസം" },
];

function computeRankInfo(totalXpRaw: number): VictoryRankInfo {
  const totalXp = Math.max(0, round1(totalXpRaw));
  let idx = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (totalXp >= RANK_TIERS[i].minXp) {
      idx = i;
    }
  }

  const current = RANK_TIERS[idx];
  const next = RANK_TIERS[idx + 1];

  if (!next) {
    // Endless mastery steps every +300 XP above Legend tier
    const stepSize = 300;
    const extraLevels = Math.floor((totalXp - current.minXp) / stepSize);
    const level = current.level + extraLevels;
    const tierStartXp = current.minXp + extraLevels * stepSize;
    const nextTierXp = tierStartXp + stepSize;
    const progressPct = Math.min(100, Math.round(((totalXp - tierStartXp) / stepSize) * 100));
    return {
      level,
      titleMl: `${current.titleMl} ${extraLevels > 0 ? `+${extraLevels}` : ""}`.trim(),
      nextTitleMl: `ലെവൽ ${level + 1}`,
      totalXp,
      tierStartXp,
      nextTierXp,
      progressPct,
      xpToNext: round1(Math.max(0, nextTierXp - totalXp)),
    };
  }

  const span = Math.max(1, next.minXp - current.minXp);
  const progressPct = Math.min(100, Math.round(((totalXp - current.minXp) / span) * 100));
  return {
    level: current.level,
    titleMl: current.titleMl,
    nextTitleMl: next.titleMl,
    totalXp,
    tierStartXp: current.minXp,
    nextTierXp: next.minXp,
    progressPct,
    xpToNext: round1(Math.max(0, next.minXp - totalXp)),
  };
}

function addDaysYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
    dt.getUTCDate()
  ).padStart(2, "0")}`;
}

function isYmd(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function computeStreakMetrics(
  submittedDailyYmds: string[],
  skippedDatesSet: Set<string>,
  todayYmd: string
): { streakDays: number; bestStreakDays: number } {
  const cleanSet = new Set(submittedDailyYmds.filter((d) => isYmd(d) && !skippedDatesSet.has(d)));
  if (cleanSet.size === 0) return { streakDays: 0, bestStreakDays: 0 };

  const sortedAsc = Array.from(cleanSet).sort();

  // Longest run bridging skipped holidays
  let bestStreak = 1;
  let running = 1;
  for (let i = 1; i < sortedAsc.length; i++) {
    let cursor = addDaysYmd(sortedAsc[i - 1], 1);
    let safety = 0;
    while (skippedDatesSet.has(cursor) && cursor < sortedAsc[i] && safety < 60) {
      cursor = addDaysYmd(cursor, 1);
      safety++;
    }
    if (cursor === sortedAsc[i]) {
      running++;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 1;
    }
  }

  // Active streak counting backward from today (bridging skipped holidays & allowing yesterday if today not yet logged)
  const latestYmd = sortedAsc[sortedAsc.length - 1];
  let anchor = todayYmd;
  let guard = 0;
  while (skippedDatesSet.has(anchor) && guard < 30) {
    anchor = addDaysYmd(anchor, -1);
    guard++;
  }

  if (!cleanSet.has(anchor)) {
    const yesterday = addDaysYmd(anchor, -1);
    let yCursor = yesterday;
    let yGuard = 0;
    while (skippedDatesSet.has(yCursor) && yGuard < 30) {
      yCursor = addDaysYmd(yCursor, -1);
      yGuard++;
    }
    if (cleanSet.has(yCursor)) {
      anchor = yCursor;
    } else {
      return { streakDays: 0, bestStreakDays: bestStreak };
    }
  }

  let activeStreak = 0;
  let cursor = anchor;
  let stepGuard = 0;
  while (cursor >= sortedAsc[0] && stepGuard < 400) {
    stepGuard++;
    if (skippedDatesSet.has(cursor)) {
      cursor = addDaysYmd(cursor, -1);
      continue;
    }
    if (cleanSet.has(cursor)) {
      activeStreak++;
      cursor = addDaysYmd(cursor, -1);
    } else {
      break;
    }
  }

  return {
    streakDays: Math.max(activeStreak, latestYmd === anchor ? activeStreak : 0),
    bestStreakDays: Math.max(bestStreak, activeStreak),
  };
}

export function computeTarbiyahVictoryInsights(params: {
  cycle: Partial<TarbiyahCycle>;
  record: StudentTarbiyahRecord | null;
  lastReceipt?: VictoryReceiptSnapshot | null;
  classStats?: VictoryClassStats | null;
  todayYmd?: string;
}): VictoryInsights {
  const { cycle, record, lastReceipt, classStats } = params;
  const todayYmd = params.todayYmd || getLocalTodayYmd();

  const parentQuestions = (cycle.questions || []).filter(isTarbiyahParentQuestion);
  const questionById = new Map<string, TarbiyahQuestion>();
  parentQuestions.forEach((q) => questionById.set(q.id, q));

  const skippedDatesSet = new Set<string>(
    Array.isArray(cycle.cadenceSchedules?.daily?.skippedDates)
      ? cycle.cadenceSchedules!.daily!.skippedDates!
      : []
  );

  const parentLogs = record?.periodLogs?.parent || {};
  const loggedPeriodKeys = Object.keys(parentLogs)
    .filter((pk) => {
      if (isYmd(pk) && skippedDatesSet.has(pk)) return false;
      const entries = parentLogs[pk];
      return entries && Object.keys(entries).length > 0;
    })
    .sort();

  const dailyYmds = loggedPeriodKeys.filter(isYmd);

  // Build period summaries from actual logs
  const periodSummaries: VictoryPeriodSummary[] = loggedPeriodKeys.map((pk) => {
    const entries = parentLogs[pk] || {};
    let earned = 0;
    let max = 0;
    let bonusEarned = 0;
    Object.entries(entries).forEach(([qId, entry]) => {
      const q = questionById.get(qId);
      if (!q && parentQuestions.length > 0) return;
      const baseEarned = Math.max(0, Number(entry?.score ?? 0));
      const bEarned = q
        ? computeQuestionBonusMaxPoints(q) > 0
          ? Math.min(computeQuestionBonusMaxPoints(q), Math.max(0, Number(entry?.bonusScore ?? 0)))
          : 0
        : Math.max(0, Number(entry?.bonusScore ?? 0));
      const baseMax = q ? computeQuestionBaseMaxPoints(q) : baseEarned;
      const bonusMax = q ? computeQuestionBonusMaxPoints(q) : bEarned;
      earned += baseEarned + bEarned;
      bonusEarned += bEarned;
      max += baseMax + bonusMax;
    });
    const pct = max > 0 ? Math.min(100, Math.round((earned / max) * 100)) : 0;
    return {
      periodKey: pk,
      labelMl: isYmd(pk) ? formatYmdWithWeekdayMl(pk) : pk,
      earned: round1(earned),
      max: round1(max),
      bonusEarned: round1(bonusEarned),
      percentage: pct,
    };
  });

  // Track question IDs already summed via periodLogs so non-periodic flat scores never double-count
  const loggedTermQuestionIds = new Set<string>();
  Object.entries(parentLogs).forEach(([, qMap]) => {
    Object.keys(qMap || {}).forEach((qId) => {
      const q = questionById.get(qId);
      if (q && !isPeriodicBucket(getQuestionCadenceBucket(q))) {
        loggedTermQuestionIds.add(qId);
      }
    });
  });

  // Determine cumulative XP and bonus count across all submitted periods + non-periodic term scores
  let totalXp = periodSummaries.reduce((sum, p) => sum + p.earned, 0);
  let totalBonusEarned = periodSummaries.reduce((sum, p) => sum + p.bonusEarned, 0);

  const accountedFlatTermQids = new Set<string>();
  parentQuestions.forEach((q) => {
    if (!isPeriodicBucket(getQuestionCadenceBucket(q)) && !loggedTermQuestionIds.has(q.id)) {
      const base = record?.parentScores?.[q.id];
      const bonusMax = computeQuestionBonusMaxPoints(q);
      const bonus = bonusMax > 0 ? Math.min(bonusMax, Math.max(0, Number(record?.parentBonusScores?.[q.id] || 0))) : 0;
      if (typeof base === "number") {
        totalXp += Math.max(0, base);
        accountedFlatTermQids.add(q.id);
      }
      if (bonus > 0) {
        totalXp += bonus;
        totalBonusEarned += bonus;
      }
    }
  });

  if (totalXp === 0 && typeof record?.totalParentPoints === "number" && record.totalParentPoints > 0) {
    totalXp = record.totalParentPoints;
  }

  // If the receipt snapshot is for a period not yet present in periodLogs, include only uncounted items cleanly
  if (lastReceipt && lastReceipt.items.length > 0) {
    const snapKey = lastReceipt.periodKey || todayYmd;
    const existsInLogs = periodSummaries.some((p) => p.periodKey === snapKey);
    if (!existsInLogs) {
      let extraReceiptXp = 0;
      let extraReceiptBonus = 0;
      lastReceipt.items.forEach((it) => {
        if (it.questionId && (loggedTermQuestionIds.has(it.questionId) || accountedFlatTermQids.has(it.questionId))) {
          return;
        }
        const q = it.questionId ? questionById.get(it.questionId) : undefined;
        if (it.questionId && !q && parentQuestions.length > 0) {
          return;
        }
        const bonusMax = q ? computeQuestionBonusMaxPoints(q) : undefined;
        const s = Math.max(0, Number(it.score || 0));
        const rawB = Math.max(0, Number(it.bonusEarned || 0));
        const b = bonusMax !== undefined ? (bonusMax > 0 ? Math.min(bonusMax, rawB) : 0) : rawB;
        extraReceiptXp += s + b;
        extraReceiptBonus += b;
      });
      totalXp += extraReceiptXp;
      totalBonusEarned += extraReceiptBonus;
      if (isYmd(snapKey) && !dailyYmds.includes(snapKey) && !skippedDatesSet.has(snapKey)) {
        dailyYmds.push(snapKey);
        dailyYmds.sort();
      }
    }
  }
  totalXp = round1(totalXp);
  totalBonusEarned = round1(totalBonusEarned);

  // Determine the focal latest entry to showcase
  let entryLabelMl = "ഇന്നത്തെ ദിനം";
  let entryPeriodKey = todayYmd;
  let earnedPoints = 0;
  let maxPoints = 0;
  let bonusEarnedPoints = 0;
  let missedItems: VictoryMissedItem[] = [];

  if (lastReceipt && lastReceipt.items.length > 0) {
    entryLabelMl = lastReceipt.periodLabelMl || formatYmdWithWeekdayMl(todayYmd);
    entryPeriodKey = lastReceipt.periodKey || todayYmd;
    let calcEarned = 0;
    let calcMax = 0;
    let calcBonus = 0;

    lastReceipt.items.forEach((it, idx) => {
      const q = it.questionId ? questionById.get(it.questionId) : undefined;
      if (it.questionId && !q && parentQuestions.length > 0) return;
      const baseMax = q ? computeQuestionBaseMaxPoints(q) : Math.max(0, Number(it.max || 0));
      const bonusMax = q
        ? computeQuestionBonusMaxPoints(q)
        : typeof it.bonusMax === "number"
        ? Math.max(0, it.bonusMax)
        : Math.max(0, Number(it.bonusEarned || 0));
      const score = Math.max(0, Number(it.score || 0));
      const bEarned = bonusMax > 0 ? Math.min(bonusMax, Math.max(0, Number(it.bonusEarned || 0))) : 0;
      const qMax = baseMax + bonusMax;
      const qEarned = score + bEarned;
      calcEarned += qEarned;
      calcMax += qMax;
      calcBonus += bEarned;

      const baseGap = round1(Math.max(0, baseMax - score));
      const bonusGap = round1(Math.max(0, bonusMax - bEarned));
      const totalGap = round1(baseGap + bonusGap);
      if (totalGap > 0) {
        missedItems.push({
          key: it.questionId || `q-${idx}`,
          titleMl: it.titleMl,
          earned: round1(qEarned),
          max: round1(qMax),
          baseGap,
          bonusGap,
          totalGap,
        });
      }
    });

    earnedPoints = round1(calcEarned);
    maxPoints = round1(calcMax);
    bonusEarnedPoints = round1(calcBonus);
  } else if (periodSummaries.length > 0) {
    const dailySummaries = periodSummaries.filter((p) => isYmd(p.periodKey));
    const chosen =
      dailySummaries.find((p) => p.periodKey === todayYmd) ||
      dailySummaries[dailySummaries.length - 1] ||
      periodSummaries[periodSummaries.length - 1];
    entryPeriodKey = chosen.periodKey;
    entryLabelMl = chosen.labelMl;
    earnedPoints = chosen.earned;
    maxPoints = chosen.max;
    bonusEarnedPoints = chosen.bonusEarned;

    const entries = parentLogs[chosen.periodKey] || {};
    Object.entries(entries).forEach(([qId, entry]) => {
      const q = questionById.get(qId);
      if (!q && parentQuestions.length > 0) return;
      const score = Math.max(0, Number(entry?.score ?? 0));
      const bonusMax = q ? computeQuestionBonusMaxPoints(q) : Math.max(0, Number(entry?.bonusScore ?? 0));
      const bEarned = bonusMax > 0 ? Math.min(bonusMax, Math.max(0, Number(entry?.bonusScore ?? 0))) : 0;
      const baseMax = q ? computeQuestionBaseMaxPoints(q) : score;
      const baseGap = round1(Math.max(0, baseMax - score));
      const bonusGap = round1(Math.max(0, bonusMax - bEarned));
      const totalGap = round1(baseGap + bonusGap);
      if (totalGap > 0) {
        missedItems.push({
          key: qId,
          titleMl: q?.titleMl || q?.title || "ചോദ്യം",
          earned: round1(score + bEarned),
          max: round1(baseMax + bonusMax),
          baseGap,
          bonusGap,
          totalGap,
        });
      }
    });
  } else if (record) {
    // Fallback for term-only non-periodic cycles
    entryLabelMl = cycle.title || "തർബിയ്യത്ത് വിലയിരുത്തൽ";
    entryPeriodKey = "term";
    parentQuestions.forEach((q) => {
      const rawBase = record.parentScores?.[q.id];
      if (typeof rawBase !== "number") return;
      const base = Math.max(0, rawBase);
      const baseMax = computeQuestionBaseMaxPoints(q);
      const bonusMax = computeQuestionBonusMaxPoints(q);
      const bonus = bonusMax > 0 ? Math.min(bonusMax, Math.max(0, Number(record.parentBonusScores?.[q.id] ?? 0))) : 0;
      earnedPoints += base + bonus;
      bonusEarnedPoints += bonus;
      maxPoints += baseMax + bonusMax;

      const baseGap = round1(Math.max(0, baseMax - base));
      const bonusGap = round1(Math.max(0, bonusMax - bonus));
      const totalGap = round1(baseGap + bonusGap);
      if (totalGap > 0) {
        missedItems.push({
          key: q.id,
          titleMl: q.titleMl || q.title,
          earned: round1(base + bonus),
          max: round1(baseMax + bonusMax),
          baseGap,
          bonusGap,
          totalGap,
        });
      }
    });
    earnedPoints = round1(earnedPoints);
    maxPoints = round1(maxPoints);
    bonusEarnedPoints = round1(bonusEarnedPoints);
  }

  missedItems.sort((a, b) => b.totalGap - a.totalGap);
  const missedPointsTotal = round1(Math.max(0, maxPoints - earnedPoints));
  const percentage = maxPoints > 0 ? Math.min(100, Math.round((earnedPoints / maxPoints) * 100)) : 0;
  const isPerfectScore = maxPoints > 0 && missedPointsTotal <= 0;

  // Compare against previous & personal best among daily summaries (or all period summaries if non-daily)
  const comparablePool = isYmd(entryPeriodKey)
    ? periodSummaries.filter((p) => isYmd(p.periodKey) && p.periodKey !== entryPeriodKey)
    : periodSummaries.filter((p) => p.periodKey !== entryPeriodKey);
  comparablePool.sort((a, b) => a.periodKey.localeCompare(b.periodKey));

  const previousEntry = comparablePool.length > 0 ? comparablePool[comparablePool.length - 1] : null;
  let personalBest: VictoryPeriodSummary | null = null;
  const allComparable: VictoryPeriodSummary[] = [
    ...comparablePool,
    ...(maxPoints > 0
      ? [
          {
            periodKey: entryPeriodKey,
            labelMl: entryLabelMl,
            earned: earnedPoints,
            max: maxPoints,
            bonusEarned: bonusEarnedPoints,
            percentage,
          },
        ]
      : []),
  ];

  allComparable.forEach((p) => {
    if (
      !personalBest ||
      p.percentage > personalBest.percentage ||
      (p.percentage === personalBest.percentage && p.earned > personalBest.earned)
    ) {
      personalBest = p;
    }
  });

  const bestPrior = comparablePool.reduce<VictoryPeriodSummary | null>((best, p) => {
    if (!best || p.percentage > best.percentage || (p.percentage === best.percentage && p.earned > best.earned)) {
      return p;
    }
    return best;
  }, null);

  const isNewPersonalBest = Boolean(
    bestPrior &&
      maxPoints > 0 &&
      (percentage > bestPrior.percentage ||
        (percentage === bestPrior.percentage && earnedPoints > bestPrior.earned))
  );

  const deltaFromPrevious = previousEntry ? round1(earnedPoints - previousEntry.earned) : null;
  const pctDeltaFromPrevious = previousEntry ? percentage - previousEntry.percentage : null;

  const { streakDays, bestStreakDays } = computeStreakMetrics(dailyYmds, skippedDatesSet, todayYmd);
  const rank = computeRankInfo(totalXp);

  const badges: VictoryBadge[] = [
    {
      id: "full_score",
      titleMl: "ഫുൾ സ്കോർ",
      subtitleMl: "ഒരു എൻട്രിയിൽ 100% നേടുക",
      unlocked: isPerfectScore || allComparable.some((p) => p.max > 0 && p.percentage >= 100),
      progressLabelMl: isPerfectScore ? "നേടി!" : `${percentage}% / 100%`,
    },
    {
      id: "streak_3",
      titleMl: "3-ദിവസ സ്ട്രീക്ക്",
      subtitleMl: "തുടർച്ചയായി 3 ദിവസം",
      unlocked: bestStreakDays >= 3,
      progressLabelMl: `${Math.min(3, bestStreakDays)}/3`,
    },
    {
      id: "streak_7",
      titleMl: "7-ദിവസ സ്ട്രീക്ക്",
      subtitleMl: "ഒരാഴ്ച മുടങ്ങാതെ",
      unlocked: bestStreakDays >= 7,
      progressLabelMl: `${Math.min(7, bestStreakDays)}/7`,
    },
    {
      id: "streak_14",
      titleMl: "14-ദിവസ സ്ട്രീക്ക്",
      subtitleMl: "രണ്ടാഴ്ച സ്ഥിരത",
      unlocked: bestStreakDays >= 14,
      progressLabelMl: `${Math.min(14, bestStreakDays)}/14`,
    },
    {
      id: "streak_30",
      titleMl: "30-ദിവസ സ്ട്രീക്ക്",
      subtitleMl: "ഒരു മാസത്തെ ചാമ്പ്യൻ",
      unlocked: bestStreakDays >= 30,
      progressLabelMl: `${Math.min(30, bestStreakDays)}/30`,
    },
    {
      id: "bonus_collector",
      titleMl: "ബോണസ് കളക്ടർ",
      subtitleMl: "അധിക ബോണസ് പോയിന്റ് നേടുക",
      unlocked: totalBonusEarned > 0,
      progressLabelMl: totalBonusEarned > 0 ? `+${round1(totalBonusEarned)} pt` : "0 pt",
    },
  ];

  // Anonymous privacy-safe class benchmark
  const evaluatedCount = Math.max(0, Number(classStats?.evaluatedCount || 0));
  const totalStudents = Math.max(0, Number(classStats?.totalStudents || 0));
  const averagePct = Math.min(100, Math.max(0, Math.round(Number(classStats?.averagePercentage || 0))));
  const highestScore = Math.max(0, round1(Number(classStats?.highestScore || 0)));
  const hasAuthoritativeRecordTotal = Boolean(
    record &&
      (record.parentVerified ||
        Number(record.totalScore || 0) > 0 ||
        Number(record.totalParentPoints || 0) > 0)
  );
  const studentCycleScore = round1(
    hasAuthoritativeRecordTotal
      ? Math.max(Number(record?.totalScore || 0), Number(record?.totalParentPoints || 0))
      : totalXp
  );
  const fairMaxScore = Number(classStats?.fairMaxScore || 0);
  const studentCyclePct =
    fairMaxScore > 0
      ? Math.min(100, Math.max(0, Math.round((studentCycleScore / fairMaxScore) * 100)))
      : typeof record?.percentage === "number" && record.percentage > 0
      ? Math.min(100, Math.round(record.percentage))
      : percentage;
  const hasPeerBenchmark = Boolean(classStats && evaluatedCount >= 2 && (averagePct > 0 || highestScore > 0));

  return {
    entryLabelMl,
    entryPeriodKey,
    earnedPoints,
    maxPoints,
    bonusEarnedPoints,
    percentage,
    isPerfectScore,
    missedPointsTotal,
    missedItems,
    totalSubmittedDays: dailyYmds.length || (record?.parentVerified ? 1 : 0),
    streakDays,
    bestStreakDays,
    rank,
    badges,
    previousEntry,
    personalBest,
    deltaFromPrevious,
    pctDeltaFromPrevious,
    isNewPersonalBest,
    classBenchmark: {
      hasPeerBenchmark,
      totalStudents,
      evaluatedCount,
      studentCyclePct,
      studentCycleScore,
      averagePct,
      highestScore,
      diffFromAvgPct: studentCyclePct - averagePct,
      gapToTopScore: round1(Math.max(0, highestScore - studentCycleScore)),
    },
  };
}

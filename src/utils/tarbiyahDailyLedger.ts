import {
  Student,
  StudentTarbiyahRecord,
  TarbiyahCycle,
  TarbiyahPeriodLogEntry,
  TarbiyahQuestion,
  isTarbiyahParentQuestion,
  isTarbiyahTeacherQuestion,
  normalizeTarbiyahClassName,
} from "../types";
import {
  ProgramDaySlot,
  computeQuestionBonusMaxPoints,
  enumerateProgramDays,
  getIstWallDate,
  getLocalPeriodKey,
  getQuestionCadenceBucket,
} from "./tarbiyahCadence";

export type DailyLedgerScoreMode = "combined" | "parent" | "teacher";

export interface DailyLedgerDayCell {
  ymd: string;
  dayNumber: number;
  isSkipped: boolean;
  isFuture: boolean;
  dayScore: number | null;
  runningTotal: number | null;
}

export interface DailyLedgerStudentRow {
  student: Student;
  serialNo: number;
  admissionNumber: string;
  name: string;
  genderBucket: "boys" | "girls" | "other";
  dayCells: DailyLedgerDayCell[];
  otherPoints: number;
  finalTotal: number | null;
  hasAnyEntry: boolean;
}

export interface DailyLedgerResult {
  days: Array<ProgramDaySlot & { dayNumber: number; isSkipped: boolean; isFuture: boolean; shortDateMl: string }>;
  boys: DailyLedgerStudentRow[];
  girls: DailyLedgerStudentRow[];
  other: DailyLedgerStudentRow[];
  totalStudents: number;
  hasOtherPointsColumn: boolean;
  todayYmd: string;
  dayColumnTotals: Record<string, number>;
  grandTotal: number;
}

const SHORT_MONTHS_ML = [
  "ജനു",
  "ഫെബ്രു",
  "മാർ",
  "ഏപ്രി",
  "മേയ്",
  "ജൂൺ",
  "ജൂലൈ",
  "ഓഗ",
  "സെപ്",
  "ഒക്",
  "നവം",
  "ഡിസം",
];

function formatCompactYmd(ymd: string): string {
  const parts = String(ymd || "").split("-");
  if (parts.length !== 3) return ymd;
  const monthIdx = (parseInt(parts[1], 10) || 1) - 1;
  const day = parseInt(parts[2], 10) || 0;
  const mon = SHORT_MONTHS_ML[monthIdx] || parts[1];
  return `${day} ${mon}`;
}

function round2(n: number): number {
  return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
}

export function formatLedgerScore(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "";
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
}

function normalizeDivision(div?: string | null): string {
  const cleaned = String(div || "").trim().toUpperCase();
  return cleaned || "A";
}

function compareAdmissionNo(a: Student, b: Student): number {
  const admA = String(a.admissionNumber || "").trim();
  const admB = String(b.admissionNumber || "").trim();
  if (admA && !admB) return -1;
  if (!admA && admB) return 1;
  if (admA && admB) {
    const cmp = admA.localeCompare(admB, undefined, { numeric: true, sensitivity: "base" });
    if (cmp !== 0) return cmp;
  }
  return String(a.name || "").localeCompare(String(b.name || ""), "ml");
}

function findStudentRecord(cycle: TarbiyahCycle, st: Student): StudentTarbiyahRecord | undefined {
  const normCls = normalizeTarbiyahClassName(st.classLevel);
  const direct = cycle.records?.[normCls]?.[st.id] || cycle.records?.[st.classLevel]?.[st.id];
  if (direct) return direct;
  for (const clsMap of Object.values(cycle.records || {})) {
    if (clsMap && clsMap[st.id]) return clsMap[st.id];
  }
  return undefined;
}

function detectGenderBucket(gender?: string | null): "boys" | "girls" | "other" {
  const g = String(gender || "").trim().toLowerCase();
  if (g === "male" || g === "m" || g === "boy" || g === "boys") return "boys";
  if (g === "female" || g === "f" || g === "girl" || g === "girls") return "girls";
  return "other";
}

function sumDailySideForDate(
  qs: TarbiyahQuestion[],
  logs: Record<string, Record<string, TarbiyahPeriodLogEntry>> | undefined,
  ymd: string
): { sum: number; hasEntry: boolean } {
  if (!logs || !logs[ymd]) return { sum: 0, hasEntry: false };
  const dayMap = logs[ymd];
  let sum = 0;
  let hasEntry = false;

  for (const q of qs) {
    const entry = dayMap[q.id];
    if (!entry) continue;
    hasEntry = true;
    const base = Math.max(0, Number(entry.score) || 0);
    const bonMax = computeQuestionBonusMaxPoints(q);
    const bonus = bonMax > 0 ? Math.min(bonMax, Math.max(0, Number(entry.bonusScore) || 0)) : 0;
    sum += base + bonus;
  }

  return { sum: round2(sum), hasEntry };
}

function sumNonDailySide(
  qs: TarbiyahQuestion[],
  logs: Record<string, Record<string, TarbiyahPeriodLogEntry>> | undefined,
  scoresFallback: Record<string, number> | undefined,
  bonusFallback: Record<string, number> | undefined
): number {
  let total = 0;
  for (const q of qs) {
    const bucket = getQuestionCadenceBucket(q);
    const bonMax = computeQuestionBonusMaxPoints(q);
    if (bucket === "term" || !bucket) {
      if (typeof scoresFallback?.[q.id] === "number") {
        const base = Math.max(0, Number(scoresFallback[q.id]) || 0);
        const bonus = bonMax > 0 ? Math.min(bonMax, Math.max(0, Number(bonusFallback?.[q.id]) || 0)) : 0;
        total += base + bonus;
      }
      continue;
    }
    if (!logs) continue;
    for (const qMap of Object.values(logs)) {
      const entry = qMap?.[q.id];
      if (!entry) continue;
      const base = Math.max(0, Number(entry.score) || 0);
      const bonus = bonMax > 0 ? Math.min(bonMax, Math.max(0, Number(entry.bonusScore) || 0)) : 0;
      total += base + bonus;
    }
  }
  return round2(total);
}

export function buildDailyPointsLedger(params: {
  cycle: TarbiyahCycle;
  students: Student[];
  classLevel: string;
  division: string;
  scoreMode: DailyLedgerScoreMode;
}): DailyLedgerResult {
  const { cycle, students, classLevel, division, scoreMode } = params;
  const todayYmd = getLocalPeriodKey("daily", getIstWallDate());
  const skippedSet = new Set(cycle.cadenceSchedules?.daily?.skippedDates || []);
  const rawDays = enumerateProgramDays(cycle.startDate, cycle.endDate);

  const days = rawDays.map((d, idx) => ({
    ...d,
    dayNumber: idx + 1,
    isSkipped: skippedSet.has(d.ymd),
    isFuture: d.ymd > todayYmd,
    shortDateMl: formatCompactYmd(d.ymd),
  }));

  const targetClassNorm = classLevel && classLevel !== "ALL" ? normalizeTarbiyahClassName(classLevel) : "";
  const targetDivNorm = division && division !== "ALL" ? normalizeDivision(division) : "";

  const filteredStudents = (students || []).filter((st) => {
    if (!st || st.isActive === false) return false;
    if (targetClassNorm && normalizeTarbiyahClassName(st.classLevel) !== targetClassNorm) {
      return false;
    }
    if (targetDivNorm && normalizeDivision(st.division) !== targetDivNorm) {
      return false;
    }
    return true;
  });

  const activeQs = (cycle.questions || []).filter((q) => q && q.enabled !== false);
  const dailyParentQs = activeQs.filter(
    (q) => isTarbiyahParentQuestion(q) && getQuestionCadenceBucket(q) === "daily"
  );
  const dailyTeacherQs = activeQs.filter(
    (q) => isTarbiyahTeacherQuestion(q) && getQuestionCadenceBucket(q) === "daily"
  );
  const nonDailyParentQs = activeQs.filter(
    (q) => isTarbiyahParentQuestion(q) && getQuestionCadenceBucket(q) !== "daily"
  );
  const nonDailyTeacherQs = activeQs.filter(
    (q) => isTarbiyahTeacherQuestion(q) && getQuestionCadenceBucket(q) !== "daily"
  );

  const includeParent = scoreMode === "combined" || scoreMode === "parent";
  const includeTeacher = scoreMode === "combined" || scoreMode === "teacher";

  const dayColumnTotals: Record<string, number> = {};
  let hasOtherPointsColumn = false;
  let grandTotal = 0;

  const buildRowsForBucket = (bucket: "boys" | "girls" | "other"): DailyLedgerStudentRow[] => {
    const group = filteredStudents
      .filter((st) => detectGenderBucket(st.gender) === bucket)
      .sort(compareAdmissionNo);

    return group.map((st, idx) => {
      const rec = findStudentRecord(cycle, st);
      let running = 0;
      let hasAnyDailyEntry = false;

      const dayCells: DailyLedgerDayCell[] = days.map((d) => {
        if (d.isSkipped || d.isFuture) {
          return {
            ymd: d.ymd,
            dayNumber: d.dayNumber,
            isSkipped: d.isSkipped,
            isFuture: d.isFuture,
            dayScore: null,
            runningTotal: null,
          };
        }

        const pRes = includeParent
          ? sumDailySideForDate(dailyParentQs, rec?.periodLogs?.parent, d.ymd)
          : { sum: 0, hasEntry: false };
        const tRes = includeTeacher
          ? sumDailySideForDate(dailyTeacherQs, rec?.periodLogs?.teacher, d.ymd)
          : { sum: 0, hasEntry: false };

        const dayHasEntry = pRes.hasEntry || tRes.hasEntry;
        const daySum = round2(pRes.sum + tRes.sum);

        if (dayHasEntry) {
          hasAnyDailyEntry = true;
          running = round2(running + daySum);
          dayColumnTotals[d.ymd] = round2((dayColumnTotals[d.ymd] || 0) + daySum);
        }

        return {
          ymd: d.ymd,
          dayNumber: d.dayNumber,
          isSkipped: false,
          isFuture: false,
          dayScore: dayHasEntry ? daySum : null,
          runningTotal: hasAnyDailyEntry ? running : null,
        };
      });

      const otherParent = includeParent
        ? sumNonDailySide(
            nonDailyParentQs,
            rec?.periodLogs?.parent,
            rec?.parentScores,
            rec?.parentBonusScores
          )
        : 0;
      const otherTeacher = includeTeacher
        ? sumNonDailySide(
            nonDailyTeacherQs,
            rec?.periodLogs?.teacher,
            rec?.teacherScores,
            rec?.teacherBonusScores
          )
        : 0;
      const otherPoints = round2(otherParent + otherTeacher);
      if (otherPoints > 0) hasOtherPointsColumn = true;

      const hasAnyEntry = hasAnyDailyEntry || otherPoints > 0;
      const finalTotal = hasAnyEntry ? round2(running + otherPoints) : null;
      if (finalTotal !== null) grandTotal = round2(grandTotal + finalTotal);

      return {
        student: st,
        serialNo: idx + 1,
        admissionNumber: String(st.admissionNumber || "").trim(),
        name: String(st.name || "").trim(),
        genderBucket: bucket,
        dayCells,
        otherPoints,
        finalTotal,
        hasAnyEntry,
      };
    });
  };

  const boys = buildRowsForBucket("boys");
  const girls = buildRowsForBucket("girls");
  const other = buildRowsForBucket("other");

  return {
    days,
    boys,
    girls,
    other,
    totalStudents: boys.length + girls.length + other.length,
    hasOtherPointsColumn,
    todayYmd,
    dayColumnTotals,
    grandTotal,
  };
}

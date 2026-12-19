import {
  computeTarbiyahNamazBreakdown,
  computeTarbiyahQuestionMaxPoints,
  isTarbiyahParentQuestion,
  isTarbiyahTeacherQuestion,
  type StudentTarbiyahRecord,
  type TarbiyahCadenceBucketKey,
  type TarbiyahCycle,
  type TarbiyahDateLockScope,
  type TarbiyahPeriodLogEntry,
  type TarbiyahNamazDetailRecord,
  type TarbiyahPublishCheckpoint,
  type TarbiyahQuestion,
  type TarbiyahQuestionCadence,
} from "../types";

export const ALL_TARBIYAH_CADENCE_BUCKETS: TarbiyahCadenceBucketKey[] = [
  "daily",
  "every_2_days",
  "every_3_days",
  "every_4_days",
  "every_5_days",
  "every_6_days",
  "weekly",
  "biweekly",
  "monthly",
  "term",
];

export function clampIntervalDays(days: unknown): number {
  const n = Math.round(Number(days) || 3);
  if (!Number.isFinite(n)) return 3;
  return Math.max(2, Math.min(6, n));
}

export function getQuestionCadence(q: Partial<TarbiyahQuestion> | null | undefined): TarbiyahQuestionCadence {
  if (!q) return "term";
  if (
    q.cadence === "daily" ||
    q.cadence === "every_n_days" ||
    q.cadence === "weekly" ||
    q.cadence === "biweekly" ||
    q.cadence === "monthly" ||
    q.cadence === "term"
  ) {
    return q.cadence;
  }
  if (q.id === "p_namaz" || q.answerType === "namaz_options") {
    return "daily";
  }
  return "term";
}

export function getQuestionCadenceBucket(
  q: Partial<TarbiyahQuestion> | null | undefined
): TarbiyahCadenceBucketKey {
  const cad = getQuestionCadence(q);
  if (cad === "every_n_days") {
    const n = clampIntervalDays(q?.intervalDays);
    return `every_${n}_days` as TarbiyahCadenceBucketKey;
  }
  return cad;
}

export function parseBucketIntervalDays(bucket: TarbiyahCadenceBucketKey | string): number | null {
  const m = /^every_([2-6])_days$/.exec(String(bucket || ""));
  if (m) return Number(m[1]);
  if (bucket === "biweekly") return 14;
  return null;
}

export function bucketToQuestionCadenceFields(
  bucket: TarbiyahCadenceBucketKey
): { cadence: TarbiyahQuestionCadence; intervalDays?: number } {
  const nMatch = /^every_([2-6])_days$/.exec(bucket);
  if (nMatch) {
    return { cadence: "every_n_days", intervalDays: Number(nMatch[1]) };
  }
  return { cadence: bucket as TarbiyahQuestionCadence };
}

export function isCustomIntervalBucket(bucket: TarbiyahCadenceBucketKey | string): boolean {
  return /^every_[2-6]_days$/.test(String(bucket || "")) || bucket === "biweekly" || bucket === "monthly";
}

export function isPeriodicBucket(bucket: TarbiyahCadenceBucketKey | string): boolean {
  return bucket !== "term";
}

export function coerceToBucketKey(
  cadenceOrBucket: TarbiyahQuestionCadence | TarbiyahCadenceBucketKey | string,
  intervalDays?: number
): TarbiyahCadenceBucketKey {
  if (cadenceOrBucket === "every_n_days") {
    return `every_${clampIntervalDays(intervalDays)}_days` as TarbiyahCadenceBucketKey;
  }
  if ((ALL_TARBIYAH_CADENCE_BUCKETS as string[]).includes(cadenceOrBucket)) {
    return cadenceOrBucket as TarbiyahCadenceBucketKey;
  }
  return "term";
}

export function getCadenceLabelMl(
  cadence: TarbiyahQuestionCadence | TarbiyahCadenceBucketKey | string,
  intervalDays?: number
): string {
  const nDays = parseBucketIntervalDays(cadence);
  if (cadence === "daily") return "പ്രതിദിനം";
  if (cadence === "every_n_days") {
    return intervalDays ? `ഓരോ ${clampIntervalDays(intervalDays)} ദിവസത്തിലും` : "നിശ്ചിത ദിവസത്തിലൊരിക്കൽ";
  }
  if (nDays && cadence !== "biweekly") return `ഓരോ ${nDays} ദിവസത്തിലും`;
  if (cadence === "weekly") return "ആഴ്ചതോറും";
  if (cadence === "biweekly") return "2 ആഴ്ച കൂടുമ്പോൾ";
  if (cadence === "monthly") return "മാസത്തിലൊരിക്കൽ";
  return "ടേം അടിസ്ഥാനം";
}

export function getCadenceShortMl(
  cadence: TarbiyahQuestionCadence | TarbiyahCadenceBucketKey | string,
  intervalDays?: number
): string {
  const nDays = parseBucketIntervalDays(cadence);
  if (cadence === "daily") return "പ്രതിദിനം";
  if (cadence === "every_n_days") {
    return intervalDays ? `ഓരോ ${clampIntervalDays(intervalDays)} ദി.` : "നിശ്ചിത ദി.";
  }
  if (nDays && cadence !== "biweekly") return `ഓരോ ${nDays} ദി.`;
  if (cadence === "weekly") return "ആഴ്ചതോറും";
  if (cadence === "biweekly") return "2 ആഴ്ച";
  if (cadence === "monthly") return "മാസത്തിൽ";
  return "ടേം";
}

export function getBucketDefaultPrefixMl(bucket: TarbiyahCadenceBucketKey | string): string {
  if (bucket === "daily") return "ദിവസം";
  if (bucket === "weekly") return "ആഴ്ച";
  if (bucket === "monthly") return "മാസം";
  if (bucket === "term") return "ടേം";
  return "Task";
}

export function getIstWallDate(nowMs: number = Date.now()): Date {
  const ist = new Date(nowMs + 330 * 60 * 1000);
  return new Date(
    ist.getUTCFullYear(),
    ist.getUTCMonth(),
    ist.getUTCDate(),
    ist.getUTCHours(),
    ist.getUTCMinutes(),
    ist.getUTCSeconds(),
    ist.getUTCMilliseconds()
  );
}

export function getLocalIsoWeekKey(dateInput?: Date): string {
  const d = dateInput ? new Date(dateInput.getTime()) : getIstWallDate();
  const localMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayNum = localMidnight.getDay() || 7;
  localMidnight.setDate(localMidnight.getDate() + 4 - dayNum);
  const yearStart = new Date(localMidnight.getFullYear(), 0, 1);
  const weekNo = Math.ceil(((localMidnight.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${localMidnight.getFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function getLocalPeriodKey(
  cadence: TarbiyahQuestionCadence | TarbiyahCadenceBucketKey,
  dateInput?: Date
): string {
  const d = dateInput || getIstWallDate();
  if (cadence === "daily") {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  if (cadence === "weekly") {
    return getLocalIsoWeekKey(d);
  }
  if (cadence === "monthly") {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  }
  return "term";
}

export function doesPeriodKeyMatchBucket(bucket: TarbiyahCadenceBucketKey | string, pk: string): boolean {
  if (!pk) return false;
  if (bucket === "daily") return /^\d{4}-\d{2}-\d{2}$/.test(pk);
  if (bucket === "weekly") return /^\d{4}-W\d{2}$/.test(pk);
  const ndMatch = /^every_([2-6])_days$/.exec(String(bucket));
  if (ndMatch) return new RegExp(`^ND${ndMatch[1]}-\\d{2,}$`).test(pk);
  if (bucket === "biweekly") return /^BW-\d{2,}$/.test(pk);
  if (bucket === "monthly") return /^\d{4}-\d{2}$/.test(pk);
  if (bucket === "term") return pk === "term";
  return false;
}

export function resolvePeriodKeyBucket(pk: string): TarbiyahCadenceBucketKey | null {
  if (!pk) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(pk)) return "daily";
  if (/^\d{4}-W\d{2}$/.test(pk)) return "weekly";
  const ndMatch = /^ND([2-6])-\d{2,}$/.exec(pk);
  if (ndMatch) return `every_${ndMatch[1]}_days` as TarbiyahCadenceBucketKey;
  if (/^BW-\d{2,}$/.test(pk)) return "biweekly";
  if (/^\d{4}-\d{2}$/.test(pk)) return "monthly";
  if (pk === "term") return "term";
  return null;
}

export function resolveSlotDisplayLabel(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  bucket: TarbiyahCadenceBucketKey,
  slotKey: string,
  index: number,
  fallbackLabelMl?: string
): string {
  const sched = cycle?.cadenceSchedules?.[bucket];
  const explicit = sched?.slotLabels?.[slotKey]?.trim();
  if (explicit) return explicit;
  const prefix = sched?.slotPrefixMl?.trim();
  if (prefix) return `${prefix} ${index}`;
  return fallbackLabelMl || `${getBucketDefaultPrefixMl(bucket)} ${index}`;
}

export function formatPeriodKeyMl(
  periodKey: string,
  cycle?: Partial<TarbiyahCycle> | null
): string {
  if (!periodKey || periodKey === "term") return "ഈ ടേം";
  const bucket = resolvePeriodKeyBucket(periodKey);
  if (cycle && bucket) {
    const sched = cycle.cadenceSchedules?.[bucket];
    const explicit = sched?.slotLabels?.[periodKey]?.trim();
    if (explicit) return explicit;
    if (isCustomIntervalBucket(bucket)) {
      const slots = enumerateBucketIntervalSlots(cycle, bucket);
      const found = slots.find((s) => s.slotKey === periodKey);
      if (found) return found.labelMl;
    } else if (bucket === "weekly") {
      const weeks = enumerateProgramWeeks(sched?.startDate || cycle.startDate, sched?.endDate || cycle.endDate);
      const foundWk = weeks.find((w) => w.weekKey === periodKey);
      if (foundWk) return resolveSlotDisplayLabel(cycle, "weekly", periodKey, foundWk.index, foundWk.labelMl);
    } else if (bucket === "daily") {
      const days = enumerateProgramDays(sched?.startDate || cycle.startDate, sched?.endDate || cycle.endDate);
      const foundDay = days.find((d) => d.ymd === periodKey);
      if (foundDay && sched?.slotPrefixMl?.trim()) {
        return `${sched.slotPrefixMl.trim()} ${foundDay.index}`;
      }
    }
  }
  if (/^\d{4}-W\d{2}$/.test(periodKey)) {
    const [yr, wk] = periodKey.split("-W");
    return `${yr} · ആഴ്ച ${Number(wk)}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(periodKey)) {
    const [y, m, d] = periodKey.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    const today = getLocalPeriodKey("daily");
    if (periodKey === today) return "ഇന്ന്";
    return dt.toLocaleDateString("ml-IN", { day: "numeric", month: "short" });
  }
  const ndMatch = /^ND([2-6])-(\d{2,})$/.exec(periodKey);
  if (ndMatch) {
    return `${ndMatch[1]} ദി. Task ${Number(ndMatch[2])}`;
  }
  const bwMatch = /^BW-(\d{2,})$/.exec(periodKey);
  if (bwMatch) {
    return `2 ആഴ്ച Task ${Number(bwMatch[1])}`;
  }
  if (/^\d{4}-\d{2}$/.test(periodKey)) {
    const [y, m] = periodKey.split("-").map(Number);
    const dt = new Date(y, m - 1, 1);
    return dt.toLocaleDateString("ml-IN", { month: "long", year: "numeric" });
  }
  return periodKey;
}

export function computeQuestionBaseMaxPoints(q: TarbiyahQuestion): number {
  if (!q) return 0;
  if (q.answerType === "namaz_options") {
    return computeTarbiyahNamazBreakdown(q.namazConfig, q.options, q.maxPoints).total;
  }
  if (q.answerType === "checklist_points" && Array.isArray(q.options) && q.options.length > 0) {
    return q.options.reduce((s, o) => s + Math.max(0, Number(o.points) || 0), 0);
  }
  if (
    (q.answerType === "mcq_points" || q.answerType === "grade_pills" || q.answerType === "yes_no") &&
    Array.isArray(q.options) &&
    q.options.length > 0
  ) {
    return Math.max(...q.options.map((o) => Number(o.points) || 0), 0);
  }
  if (q.answerType === "stars") {
    if (q.pointsPerStar != null) {
      const sc = Number(q.starCount) || 5;
      const pps = Number(q.pointsPerStar) || 1;
      return Number(q.maxPoints) > 0 ? Number(q.maxPoints) : sc * pps;
    }
    return Number(q.maxPoints) > 0 ? Number(q.maxPoints) : Number(q.starCount) || 5;
  }
  return Number(q.maxPoints) || 5;
}

export function computeQuestionBonusMaxPoints(q: TarbiyahQuestion): number {
  if (q?.bonusConfig?.enabled && Number(q.bonusConfig.points) > 0) {
    return Number(q.bonusConfig.points);
  }
  return 0;
}

export function getLoggedPeriodCountForQuestion(
  rec: Partial<StudentTarbiyahRecord> | null | undefined,
  side: "parent" | "teacher",
  questionId: string,
  cadence: TarbiyahQuestionCadence | TarbiyahCadenceBucketKey,
  intervalDays?: number
): number {
  const bucket = coerceToBucketKey(cadence, intervalDays);
  if (bucket === "term") return 1;
  const sideLogs = rec?.periodLogs?.[side];
  if (!sideLogs) return 0;
  let count = 0;
  Object.entries(sideLogs).forEach(([pk, qMap]) => {
    if (doesPeriodKeyMatchBucket(bucket, pk) && qMap?.[questionId]) {
      count++;
    }
  });
  return count;
}

export function sortQuestionsPinnedFirst<T extends Partial<TarbiyahQuestion>>(list: T[]): T[] {
  return [...(list || [])].sort((a, b) => {
    const pinDiff = (b?.pinned ? 1 : 0) - (a?.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    return (Number(a?.order) || 0) - (Number(b?.order) || 0);
  });
}

export interface ProgramWeekSlot {
  weekKey: string;
  index: number;
  startYmd: string;
  endYmd: string;
  labelMl: string;
  rangeLabel: string;
}

export function formatYmdShortMl(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return ymd;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return dt.toLocaleDateString("ml-IN", { day: "numeric", month: "short" });
}

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseYmdToLocalDate(ymd?: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || "").trim());
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function extractYmdFromBoundary(val?: string | null): string | null {
  const s = String(val || "").trim();
  if (!s) return null;
  const prefixMatch = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  if (prefixMatch && !s.includes("Z") && !/[+-]\d{2}:?\d{2}$/.test(s)) {
    return prefixMatch[1];
  }
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    return getLocalPeriodKey("daily", getIstWallDate(parsed));
  }
  return prefixMatch ? prefixMatch[1] : null;
}

export function ymdToMiddayIstMs(ymd?: string | null, fallbackMs: number = Date.now()): number {
  const clean = extractYmdFromBoundary(ymd);
  if (!clean) return fallbackMs;
  const ms = Date.parse(`${clean}T12:00:00.000+05:30`);
  return Number.isNaN(ms) ? fallbackMs : ms;
}

export function formatYmdWithWeekdayMl(ymd: string): string {
  const dt = parseYmdToLocalDate(ymd);
  if (!dt) return ymd;
  const datePart = dt.toLocaleDateString("ml-IN", { day: "numeric", month: "short" });
  const weekday = WEEKDAY_LABELS_ML[dt.getDay()] || "";
  return weekday ? `${datePart} (${weekday})` : datePart;
}

export function shiftYmd(ymd: string, deltaDays: number): string {
  const dt = parseYmdToLocalDate(ymd);
  if (!dt) return ymd;
  const shifted = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + deltaDays);
  return toYmd(shifted);
}

export interface CycleTermDateBounds {
  startYmd: string;
  endYmd: string;
  maxEditableYmd: string;
  todayYmd: string;
}

export function resolveCycleTermDateBounds(
  cycle: (Partial<TarbiyahCycle> & {
    parentDeadline?: string;
    rawParentDeadline?: string;
    parentStartDate?: string;
  }) | null | undefined,
  side: "parent" | "teacher" = "parent",
  nowMs: number = Date.now()
): CycleTermDateBounds {
  const todayYmd = getLocalPeriodKey("daily", getIstWallDate(nowMs));
  const dailySched = cycle?.cadenceSchedules?.daily;
  const rawStart =
    dailySched?.startDate ||
    (side === "teacher" ? cycle?.teacherStartDate : cycle?.parentStartDate) ||
    cycle?.startDate;
  const rawEnd =
    dailySched?.endDate ||
    cycle?.endDate ||
    (side === "teacher" ? cycle?.teacherDeadline : cycle?.rawParentDeadline || cycle?.parentDeadline);

  const parsedStart = extractYmdFromBoundary(rawStart) || todayYmd;
  const parsedEnd = extractYmdFromBoundary(rawEnd) || todayYmd;
  const startYmd = parsedStart <= parsedEnd ? parsedStart : parsedEnd;
  const endYmd = parsedEnd >= startYmd ? parsedEnd : startYmd;
  const maxEditableYmd = endYmd < todayYmd ? endYmd : todayYmd;

  return {
    startYmd,
    endYmd,
    maxEditableYmd: maxEditableYmd < startYmd ? startYmd : maxEditableYmd,
    todayYmd,
  };
}

export function enumerateProgramWeeks(startDate?: string, endDate?: string): ProgramWeekSlot[] {
  const startDt = parseYmdToLocalDate(startDate) || new Date();
  const endDt = parseYmdToLocalDate(endDate) || new Date(startDt.getTime() + 30 * 86400000);

  if (endDt.getTime() < startDt.getTime()) return [];

  const slots: ProgramWeekSlot[] = [];
  const seen = new Map<string, ProgramWeekSlot>();
  const cursor = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate());
  let guard = 0;

  while (cursor.getTime() <= endDt.getTime() && guard < 420) {
    guard++;
    const wk = getLocalIsoWeekKey(cursor);
    const ymd = toYmd(cursor);
    const existing = seen.get(wk);
    if (existing) {
      existing.endYmd = ymd;
      existing.rangeLabel = `${formatYmdShortMl(existing.startYmd)} – ${formatYmdShortMl(ymd)}`;
    } else if (slots.length < 60) {
      const slot: ProgramWeekSlot = {
        weekKey: wk,
        index: slots.length + 1,
        startYmd: ymd,
        endYmd: ymd,
        labelMl: `ആഴ്ച ${slots.length + 1}`,
        rangeLabel: formatYmdShortMl(ymd),
      };
      seen.set(wk, slot);
      slots.push(slot);
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return slots;
}

export function getProgramWeekDisplayLabel(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  wk: ProgramWeekSlot
): string {
  return resolveSlotDisplayLabel(cycle, "weekly", wk.weekKey, wk.index, wk.labelMl);
}

export interface ProgramDaySlot {
  ymd: string;
  index: number;
  dayOfWeek: number;
  labelMl: string;
  dateLabel: string;
  weekdayMl: string;
  monthKey: string;
  monthLabelMl: string;
}

export function enumerateProgramDays(startDate?: string, endDate?: string): ProgramDaySlot[] {
  const startDt = parseYmdToLocalDate(startDate) || new Date();
  const endDt = parseYmdToLocalDate(endDate) || new Date(startDt.getTime() + 30 * 86400000);

  if (endDt.getTime() < startDt.getTime()) return [];

  const slots: ProgramDaySlot[] = [];
  const cursor = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate());
  let guard = 0;

  while (cursor.getTime() <= endDt.getTime() && guard < 420) {
    guard++;
    const ymd = toYmd(cursor);
    const dayOfWeek = cursor.getDay();
    const monthKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
    const monthLabelMl = cursor.toLocaleDateString("ml-IN", { month: "long", year: "numeric" });
    slots.push({
      ymd,
      index: slots.length + 1,
      dayOfWeek,
      labelMl: `ദിവസം ${slots.length + 1}`,
      dateLabel: formatYmdShortMl(ymd),
      weekdayMl: WEEKDAY_LABELS_ML[dayOfWeek] || "ഞായർ",
      monthKey,
      monthLabelMl,
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return slots;
}

export function getProgramDayDisplayLabel(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  day: ProgramDaySlot
): string {
  return resolveSlotDisplayLabel(cycle, "daily", day.ymd, day.index, day.labelMl);
}

export interface ProgramIntervalSlot {
  slotKey: string;
  bucket: TarbiyahCadenceBucketKey;
  index: number;
  startYmd: string;
  endYmd: string;
  defaultStartYmd: string;
  defaultEndYmd: string;
  startTime?: string;
  endTime?: string;
  defaultLabelMl: string;
  labelMl: string;
  rangeLabel: string;
  isCustomDates: boolean;
  isCustomLabel: boolean;
}

export function enumerateBucketIntervalSlots(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  bucket: TarbiyahCadenceBucketKey
): ProgramIntervalSlot[] {
  if (!isCustomIntervalBucket(bucket)) return [];
  const sched = cycle?.cadenceSchedules?.[bucket];
  const rawStart = sched?.startDate || cycle?.startDate;
  const rawEnd = sched?.endDate || cycle?.endDate;
  const startDt = parseYmdToLocalDate(rawStart) || new Date();
  const endDt = parseYmdToLocalDate(rawEnd) || new Date(startDt.getTime() + 30 * 86400000);
  if (endDt.getTime() < startDt.getTime()) return [];

  const globalStartYmd = toYmd(startDt);
  const globalEndYmd = toYmd(endDt);
  const prefix = getBucketDefaultPrefixMl(bucket);
  const slots: ProgramIntervalSlot[] = [];

  if (bucket === "monthly") {
    let yr = startDt.getFullYear();
    let mo = startDt.getMonth();
    const endYr = endDt.getFullYear();
    const endMo = endDt.getMonth();
    let idx = 0;

    while ((yr < endYr || (yr === endYr && mo <= endMo)) && idx < 24) {
      idx++;
      const slotKey = `${yr}-${String(mo + 1).padStart(2, "0")}`;
      const monthStart = new Date(yr, mo, 1);
      const monthEnd = new Date(yr, mo + 1, 0);
      const defStart = toYmd(monthStart) < globalStartYmd ? globalStartYmd : toYmd(monthStart);
      const defEnd = toYmd(monthEnd) > globalEndYmd ? globalEndYmd : toYmd(monthEnd);

      const ov = sched?.slotOverrides?.[slotKey];
      const startYmd = ov?.startYmd?.trim() || defStart;
      const endYmd = ov?.endYmd?.trim() || defEnd;
      const orderedS = startYmd <= endYmd ? startYmd : endYmd;
      const orderedE = startYmd <= endYmd ? endYmd : startYmd;
      const defaultLabelMl = `${prefix} ${idx}`;
      const labelMl = resolveSlotDisplayLabel(cycle, bucket, slotKey, idx, defaultLabelMl);
      const explicitLabel = Boolean(sched?.slotLabels?.[slotKey]?.trim());

      slots.push({
        slotKey,
        bucket,
        index: idx,
        startYmd: orderedS,
        endYmd: orderedE,
        defaultStartYmd: defStart,
        defaultEndYmd: defEnd,
        ...(ov?.startTime ? { startTime: ov.startTime } : {}),
        ...(ov?.endTime ? { endTime: ov.endTime } : {}),
        defaultLabelMl,
        labelMl,
        rangeLabel:
          orderedS === orderedE
            ? formatYmdShortMl(orderedS)
            : `${formatYmdShortMl(orderedS)} – ${formatYmdShortMl(orderedE)}`,
        isCustomDates: Boolean(ov?.startYmd || ov?.endYmd || ov?.startTime || ov?.endTime),
        isCustomLabel: explicitLabel,
      });

      mo++;
      if (mo > 11) {
        mo = 0;
        yr++;
      }
    }
    return slots;
  }

  // every_N_days (N = 2..6) or biweekly (14 days)
  const stepDays = parseBucketIntervalDays(bucket) || 2;
  const cursor = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate());
  let idx = 0;
  while (cursor.getTime() <= endDt.getTime() && idx < 120) {
    idx++;
    const blockEnd = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + stepDays - 1);
    if (blockEnd.getTime() > endDt.getTime()) {
      blockEnd.setTime(endDt.getTime());
    }
    const defStart = toYmd(cursor);
    const defEnd = toYmd(blockEnd);
    const slotKey =
      bucket === "biweekly"
        ? `BW-${String(idx).padStart(2, "0")}`
        : `ND${stepDays}-${String(idx).padStart(2, "0")}`;

    const ov = sched?.slotOverrides?.[slotKey];
    const startYmd = ov?.startYmd?.trim() || defStart;
    const endYmd = ov?.endYmd?.trim() || defEnd;
    const orderedS = startYmd <= endYmd ? startYmd : endYmd;
    const orderedE = startYmd <= endYmd ? endYmd : startYmd;
    const defaultLabelMl = `${prefix} ${idx}`;
    const labelMl = resolveSlotDisplayLabel(cycle, bucket, slotKey, idx, defaultLabelMl);
    const explicitLabel = Boolean(sched?.slotLabels?.[slotKey]?.trim());

    slots.push({
      slotKey,
      bucket,
      index: idx,
      startYmd: orderedS,
      endYmd: orderedE,
      defaultStartYmd: defStart,
      defaultEndYmd: defEnd,
      ...(ov?.startTime ? { startTime: ov.startTime } : {}),
      ...(ov?.endTime ? { endTime: ov.endTime } : {}),
      defaultLabelMl,
      labelMl,
      rangeLabel:
        orderedS === orderedE
          ? formatYmdShortMl(orderedS)
          : `${formatYmdShortMl(orderedS)} – ${formatYmdShortMl(orderedE)}`,
      isCustomDates: Boolean(ov?.startYmd || ov?.endYmd || ov?.startTime || ov?.endTime),
      isCustomLabel: explicitLabel,
    });

    cursor.setDate(cursor.getDate() + stepDays);
  }

  return slots;
}

export function resolveActiveSlotForBucket(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  bucket: TarbiyahCadenceBucketKey,
  nowMs: number = Date.now()
): { slot: ProgramIntervalSlot | null; isSkipped: boolean; slotKey: string | null } {
  if (!isCustomIntervalBucket(bucket)) {
    return { slot: null, isSkipped: false, slotKey: null };
  }
  const dt = getIstWallDate(nowMs);
  const todayYmd = getLocalPeriodKey("daily", dt);
  const slots = enumerateBucketIntervalSlots(cycle, bucket);
  const skippedSet = new Set(cycle?.cadenceSchedules?.[bucket]?.skippedSlots || []);

  // Prefer non-skipped custom date override match first
  for (const s of slots) {
    if (s.isCustomDates && !skippedSet.has(s.slotKey) && todayYmd >= s.startYmd && todayYmd <= s.endYmd) {
      return { slot: s, isSkipped: false, slotKey: s.slotKey };
    }
  }
  // Then any non-skipped matching slot
  for (const s of slots) {
    if (!skippedSet.has(s.slotKey) && todayYmd >= s.startYmd && todayYmd <= s.endYmd) {
      return { slot: s, isSkipped: false, slotKey: s.slotKey };
    }
  }
  // Check if today matches a skipped slot
  for (const s of slots) {
    if (skippedSet.has(s.slotKey) && todayYmd >= s.startYmd && todayYmd <= s.endYmd) {
      return { slot: s, isSkipped: true, slotKey: s.slotKey };
    }
  }
  return { slot: null, isSkipped: false, slotKey: null };
}

export function resolveActivePeriodKeyForQuestion(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  question: Partial<TarbiyahQuestion> | TarbiyahCadenceBucketKey,
  side: "parent" | "teacher",
  nowMs: number = Date.now()
): string {
  const bucket =
    typeof question === "string"
      ? coerceToBucketKey(question)
      : getQuestionCadenceBucket(question);
  const dt = getIstWallDate(nowMs);
  if (bucket === "daily") return getLocalPeriodKey("daily", dt);
  if (bucket === "weekly") {
    return cycle ? resolveActiveWeeklyPeriodKey(cycle, side, nowMs) : getLocalPeriodKey("weekly", dt);
  }
  if (bucket === "term") return "term";
  const resolved = resolveActiveSlotForBucket(cycle, bucket, nowMs);
  if (resolved.slotKey) return resolved.slotKey;
  if (bucket === "monthly") return getLocalPeriodKey("monthly", dt);
  const slots = enumerateBucketIntervalSlots(cycle, bucket);
  return slots[0]?.slotKey || (bucket === "biweekly" ? "BW-01" : `ND${parseBucketIntervalDays(bucket) || 2}-01`);
}

export interface RolePeriodBreakdown {
  totalQuestions: number;
  dailyQuestions: number;
  weeklyQuestions: number;
  customQuestions: number;
  termQuestions: number;
  expectedEntries: number;
}

export interface ProgramPeriodSummary {
  startYmd: string;
  endYmd: string;
  totalDays: number;
  skippedDaysCount: number;
  activeDays: number;
  totalWeeks: number;
  skippedWeeksCount: number;
  activeWeeks: number;
  parent: RolePeriodBreakdown;
  teacher: RolePeriodBreakdown;
}

export function computeProgramPeriodSummary(params: {
  startDate?: string;
  endDate?: string;
  questions?: TarbiyahQuestion[] | null;
  skippedDates?: string[];
  skippedWeeks?: string[];
  dailyEnabled?: boolean;
  weeklyEnabled?: boolean;
  termEnabled?: boolean;
  cadenceSchedules?: TarbiyahCycle["cadenceSchedules"];
}): ProgramPeriodSummary {
  const startDt = parseYmdToLocalDate(params.startDate) || new Date();
  const endDt = parseYmdToLocalDate(params.endDate) || new Date(startDt.getTime() + 30 * 86400000);

  const skippedDateSet = new Set(params.skippedDates || []);
  let totalDays = 0;
  let skippedDaysCount = 0;

  if (endDt.getTime() >= startDt.getTime()) {
    const cursor = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate());
    let guard = 0;
    while (cursor.getTime() <= endDt.getTime() && guard < 420) {
      guard++;
      totalDays++;
      if (skippedDateSet.has(toYmd(cursor))) {
        skippedDaysCount++;
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  const activeDays = Math.max(0, totalDays - skippedDaysCount);
  const weeks = enumerateProgramWeeks(params.startDate, params.endDate);
  const skippedWeekSet = new Set(params.skippedWeeks || []);
  const totalWeeks = weeks.length;
  const skippedWeeksCount = weeks.filter((w) => skippedWeekSet.has(w.weekKey)).length;
  const activeWeeks = Math.max(0, totalWeeks - skippedWeeksCount);

  const activeQuestions = (Array.isArray(params.questions) ? params.questions : []).filter(
    (q) => q && q.enabled !== false
  );

  const dailyOn = params.dailyEnabled !== false;
  const weeklyOn = params.weeklyEnabled !== false;
  const termOn = params.termEnabled !== false;

  const parent: RolePeriodBreakdown = {
    totalQuestions: 0,
    dailyQuestions: 0,
    weeklyQuestions: 0,
    customQuestions: 0,
    termQuestions: 0,
    expectedEntries: 0,
  };
  const teacher: RolePeriodBreakdown = {
    totalQuestions: 0,
    dailyQuestions: 0,
    weeklyQuestions: 0,
    customQuestions: 0,
    termQuestions: 0,
    expectedEntries: 0,
  };

  const slotCountCache = new Map<TarbiyahCadenceBucketKey, number>();
  const getActiveCustomSlotCount = (bucket: TarbiyahCadenceBucketKey) => {
    if (slotCountCache.has(bucket)) return slotCountCache.get(bucket)!;
    const sched = params.cadenceSchedules?.[bucket];
    if (sched?.enabled === false) {
      slotCountCache.set(bucket, 0);
      return 0;
    }
    const syntheticCycle: Partial<TarbiyahCycle> = {
      startDate: params.startDate,
      endDate: params.endDate,
      cadenceSchedules: params.cadenceSchedules,
    };
    const slots = enumerateBucketIntervalSlots(syntheticCycle, bucket);
    const skip = new Set(sched?.skippedSlots || []);
    const activeCount = slots.filter((s) => !skip.has(s.slotKey)).length;
    slotCountCache.set(bucket, activeCount);
    return activeCount;
  };

  let parentCustomExpected = 0;
  let teacherCustomExpected = 0;

  activeQuestions.forEach((q) => {
    const bucket = getQuestionCadenceBucket(q);
    if (q.target === "parent" || q.target === "both") {
      parent.totalQuestions++;
      if (bucket === "daily") parent.dailyQuestions++;
      else if (bucket === "weekly") parent.weeklyQuestions++;
      else if (bucket === "term") parent.termQuestions++;
      else {
        parent.customQuestions++;
        parentCustomExpected += getActiveCustomSlotCount(bucket);
      }
    }
    if (q.target === "teacher" || q.target === "both") {
      teacher.totalQuestions++;
      if (bucket === "daily") teacher.dailyQuestions++;
      else if (bucket === "weekly") teacher.weeklyQuestions++;
      else if (bucket === "term") teacher.termQuestions++;
      else {
        teacher.customQuestions++;
        teacherCustomExpected += getActiveCustomSlotCount(bucket);
      }
    }
  });

  parent.expectedEntries =
    (dailyOn ? parent.dailyQuestions * activeDays : 0) +
    (weeklyOn ? parent.weeklyQuestions * activeWeeks : 0) +
    parentCustomExpected +
    (termOn ? parent.termQuestions : 0);

  teacher.expectedEntries =
    (dailyOn ? teacher.dailyQuestions * activeDays : 0) +
    (weeklyOn ? teacher.weeklyQuestions * activeWeeks : 0) +
    teacherCustomExpected +
    (termOn ? teacher.termQuestions : 0);

  return {
    startYmd: toYmd(startDt),
    endYmd: toYmd(endDt),
    totalDays,
    skippedDaysCount,
    activeDays,
    totalWeeks,
    skippedWeeksCount,
    activeWeeks,
    parent,
    teacher,
  };
}

export function mergeSidePeriodSubmission(params: {
  questions: TarbiyahQuestion[];
  existingRec?: StudentTarbiyahRecord | null;
  side: "parent" | "teacher";
  periodBaseScores: Record<string, number>;
  periodBonusChecked: Record<string, boolean>;
  periodChecklistSelections?: Record<string, string[]>;
  periodNamazDetails?: Record<string, TarbiyahNamazDetailRecord>;
  studentMeta: {
    studentId: string;
    studentName: string;
    classLevel: string;
    division?: string;
    rollNo?: string;
    admissionNumber?: string;
  };
  evaluatorName?: string;
  nowIso?: string;
  nowMs?: number;
  skippedDates?: string[];
  skippedWeeks?: string[];
  cycle?: Partial<TarbiyahCycle> | null;
  cadenceFilter?: TarbiyahQuestionCadence | TarbiyahCadenceBucketKey;
  targetPeriodKeyOverride?: string;
}): StudentTarbiyahRecord {
  const {
    questions,
    existingRec,
    side,
    periodBaseScores,
    periodBonusChecked,
    periodChecklistSelections,
    periodNamazDetails,
    studentMeta,
    evaluatorName,
    cadenceFilter,
    targetPeriodKeyOverride,
  } = params;

  const safeNowMs = typeof params.nowMs === "number" && !Number.isNaN(params.nowMs)
    ? params.nowMs
    : params.nowIso
    ? (Number.isNaN(Date.parse(params.nowIso)) ? Date.now() : Date.parse(params.nowIso))
    : Date.now();
  const nowIso = params.nowIso || new Date(safeNowMs).toISOString();

  const activeQuestions = (questions || []).filter((q) => q && q.enabled !== false);
  const existingPeriodLogs = existingRec?.periodLogs || {};
  const nextSidePeriodLogs: Record<string, Record<string, TarbiyahPeriodLogEntry>> = {
    ...(existingPeriodLogs[side] || {}),
  };

  const nextScores: Record<string, number> = {
    ...(side === "parent" ? existingRec?.parentScores : existingRec?.teacherScores),
  };
  const nextBonusScores: Record<string, number> = {
    ...(side === "parent" ? existingRec?.parentBonusScores : existingRec?.teacherBonusScores),
  };
  const nextChecklistSelections: Record<string, string[]> = {
    ...(side === "parent" ? existingRec?.parentChecklistSelections : existingRec?.teacherChecklistSelections),
  };
  const nextNamazDetails: Record<string, TarbiyahNamazDetailRecord> = {
    ...(side === "parent" ? existingRec?.parentNamazDetails : existingRec?.teacherNamazDetails),
  };

  const round2 = (n: number): number => (Number.isFinite(n) ? Number(n.toFixed(2)) : 0);
  const skippedDatesSet = new Set(params.skippedDates || params.cycle?.cadenceSchedules?.daily?.skippedDates || []);
  const skippedWeeksSet = new Set(params.skippedWeeks || params.cycle?.cadenceSchedules?.weekly?.skippedWeeks || []);

  const isSlotSkippedForBucket = (bucket: TarbiyahCadenceBucketKey, pk: string): boolean => {
    if (bucket === "daily") return skippedDatesSet.has(pk);
    if (bucket === "weekly") return skippedWeeksSet.has(pk);
    const customSkips = params.cycle?.cadenceSchedules?.[bucket]?.skippedSlots;
    return Array.isArray(customSkips) && customSkips.includes(pk);
  };

  let touchedParentTerm = false;

  activeQuestions.forEach((q) => {
    const appliesToSide =
      q.target === "both" || (side === "parent" ? q.target === "parent" : q.target === "teacher");
    if (!appliesToSide) return;

    const bucket = getQuestionCadenceBucket(q);
    if (cadenceFilter) {
      // Allow filtering by either canonical bucket ("every_3_days") OR generic cadence ("every_n_days")
      const matchesFilter = bucket === cadenceFilter || getQuestionCadence(q) === cadenceFilter;
      if (!matchesFilter) return;
    }

    const qBonusMax = computeQuestionBonusMaxPoints(q);
    const hasIncomingScore = periodBaseScores[q.id] !== undefined;
    const baseScore = Math.max(0, Number(periodBaseScores[q.id] ?? 0) || 0);
    const bonusPts =
      qBonusMax > 0 && periodBonusChecked[q.id] ? qBonusMax : 0;
    const incomingChecklist = periodChecklistSelections?.[q.id];
    const incomingNamazDetail = periodNamazDetails?.[q.id];

    if (isPeriodicBucket(bucket)) {
      const cleanOverridePk = typeof targetPeriodKeyOverride === "string" ? targetPeriodKeyOverride.trim() : "";
      const pk =
        cleanOverridePk && doesPeriodKeyMatchBucket(bucket, cleanOverridePk)
          ? cleanOverridePk
          : resolveActivePeriodKeyForQuestion(params.cycle, q, side, safeNowMs);
      const prevEntry = nextSidePeriodLogs[pk]?.[q.id];
      if (hasIncomingScore || periodBonusChecked[q.id] !== undefined || incomingChecklist !== undefined || incomingNamazDetail !== undefined) {
        const resolvedChecklist = incomingChecklist !== undefined ? incomingChecklist : prevEntry?.selectedChecklist;
        const resolvedNamazDetail = incomingNamazDetail !== undefined ? incomingNamazDetail : prevEntry?.namazDetail;
        const nextBonusVal =
          qBonusMax > 0
            ? periodBonusChecked[q.id] !== undefined
              ? bonusPts
              : Math.min(qBonusMax, Math.max(0, Number(prevEntry?.bonusScore) || 0))
            : 0;
        nextSidePeriodLogs[pk] = {
          ...(nextSidePeriodLogs[pk] || {}),
          [q.id]: {
            score: round2(hasIncomingScore ? baseScore : Math.max(0, Number(prevEntry?.score) || 0)),
            bonusScore: round2(nextBonusVal),
            ...(resolvedChecklist ? { selectedChecklist: resolvedChecklist } : {}),
            ...(resolvedNamazDetail ? { namazDetail: resolvedNamazDetail } : {}),
            updatedAt: nowIso,
          },
        };
      }
      // Sum across all non-skipped matching periods in nextSidePeriodLogs
      let sumBase = 0;
      let sumBonus = 0;
      let foundPeriod = false;
      Object.entries(nextSidePeriodLogs).forEach(([logKey, qMap]) => {
        if (doesPeriodKeyMatchBucket(bucket, logKey) && qMap?.[q.id]) {
          foundPeriod = true;
          if (isSlotSkippedForBucket(bucket, logKey)) return;
          sumBase += Math.max(0, Number(qMap[q.id].score) || 0);
          if (qBonusMax > 0) {
            sumBonus += Math.min(qBonusMax, Math.max(0, Number(qMap[q.id].bonusScore) || 0));
          }
        }
      });
      if (foundPeriod) {
        nextScores[q.id] = round2(sumBase);
        if (qBonusMax > 0) nextBonusScores[q.id] = round2(sumBonus);
        else delete nextBonusScores[q.id];
      } else if (hasIncomingScore) {
        nextScores[q.id] = round2(baseScore);
        if (qBonusMax > 0) nextBonusScores[q.id] = round2(bonusPts);
        else delete nextBonusScores[q.id];
      } else if (qBonusMax === 0) {
        delete nextBonusScores[q.id];
      }
    } else {
      if (side === "parent") touchedParentTerm = true;
      if (hasIncomingScore) {
        nextScores[q.id] = round2(baseScore);
      }
      if (qBonusMax > 0) {
        if (periodBonusChecked[q.id] !== undefined) {
          nextBonusScores[q.id] = round2(bonusPts);
        }
      } else {
        delete nextBonusScores[q.id];
      }
      if (incomingChecklist !== undefined) {
        nextChecklistSelections[q.id] = incomingChecklist;
      }
      if (incomingNamazDetail !== undefined) {
        nextNamazDetails[q.id] = incomingNamazDetail;
      }
    }
  });

  const parentPeriodLogs = side === "parent" ? nextSidePeriodLogs : existingPeriodLogs.parent;
  const teacherPeriodLogs = side === "teacher" ? nextSidePeriodLogs : existingPeriodLogs.teacher;

  const finalParentScores = side === "parent" ? nextScores : { ...(existingRec?.parentScores || {}) };
  const finalTeacherScores = side === "teacher" ? nextScores : { ...(existingRec?.teacherScores || {}) };
  const finalParentBonus = side === "parent" ? nextBonusScores : { ...(existingRec?.parentBonusScores || {}) };
  const finalTeacherBonus = side === "teacher" ? nextBonusScores : { ...(existingRec?.teacherBonusScores || {}) };

  let totalParentPoints = 0;
  let maxParentPoints = 0;
  let totalTeacherPoints = 0;
  let maxTeacherPoints = 0;
  let bonusPointsTotal = 0;

  activeQuestions.forEach((q) => {
    const bucket = getQuestionCadenceBucket(q);
    const qBaseMax = computeQuestionBaseMaxPoints(q);
    const qBonusMax = computeQuestionBonusMaxPoints(q);

    if (q.target === "parent" || q.target === "both") {
      if (isPeriodicBucket(bucket)) {
        let pCount = 0;
        let logBase = 0;
        let logBonus = 0;
        let loggedAny = false;
        Object.entries(parentPeriodLogs || {}).forEach(([pk, qMap]) => {
          if (doesPeriodKeyMatchBucket(bucket, pk) && qMap?.[q.id]) {
            loggedAny = true;
            if (isSlotSkippedForBucket(bucket, pk)) return;
            pCount++;
            logBase += Math.max(0, Number(qMap[q.id].score) || 0);
            if (qBonusMax > 0) {
              logBonus += Math.min(qBonusMax, Math.max(0, Number(qMap[q.id].bonusScore) || 0));
            }
          }
        });
        if (loggedAny) {
          finalParentScores[q.id] = round2(logBase);
          if (qBonusMax > 0) finalParentBonus[q.id] = round2(logBonus);
          else delete finalParentBonus[q.id];
        } else if (qBonusMax === 0) {
          delete finalParentBonus[q.id];
        }
        const earnedBase = loggedAny ? logBase : Math.max(0, Number(finalParentScores[q.id]) || 0);
        const earnedBonus =
          qBonusMax > 0
            ? loggedAny
              ? logBonus
              : Math.min(qBonusMax, Math.max(0, Number(finalParentBonus[q.id]) || 0))
            : 0;
        totalParentPoints += earnedBase + earnedBonus;
        bonusPointsTotal += earnedBonus;
        const effPeriods = Math.max(1, pCount);
        maxParentPoints += qBaseMax * effPeriods + qBonusMax * effPeriods;
      } else {
        if (qBonusMax === 0) delete finalParentBonus[q.id];
        const earnedBase = Math.max(0, Number(finalParentScores[q.id]) || 0);
        const earnedBonus = qBonusMax > 0 ? Math.min(qBonusMax, Math.max(0, Number(finalParentBonus[q.id]) || 0)) : 0;
        totalParentPoints += earnedBase + earnedBonus;
        bonusPointsTotal += earnedBonus;
        maxParentPoints += qBaseMax + qBonusMax;
      }
    }

    if (q.target === "teacher" || q.target === "both") {
      if (isPeriodicBucket(bucket)) {
        let pCount = 0;
        let logBase = 0;
        let logBonus = 0;
        let loggedAny = false;
        Object.entries(teacherPeriodLogs || {}).forEach(([pk, qMap]) => {
          if (doesPeriodKeyMatchBucket(bucket, pk) && qMap?.[q.id]) {
            loggedAny = true;
            if (isSlotSkippedForBucket(bucket, pk)) return;
            pCount++;
            logBase += Math.max(0, Number(qMap[q.id].score) || 0);
            if (qBonusMax > 0) {
              logBonus += Math.min(qBonusMax, Math.max(0, Number(qMap[q.id].bonusScore) || 0));
            }
          }
        });
        if (loggedAny) {
          finalTeacherScores[q.id] = round2(logBase);
          if (qBonusMax > 0) finalTeacherBonus[q.id] = round2(logBonus);
          else delete finalTeacherBonus[q.id];
        } else if (qBonusMax === 0) {
          delete finalTeacherBonus[q.id];
        }
        const earnedBase = loggedAny ? logBase : Math.max(0, Number(finalTeacherScores[q.id]) || 0);
        const earnedBonus =
          qBonusMax > 0
            ? loggedAny
              ? logBonus
              : Math.min(qBonusMax, Math.max(0, Number(finalTeacherBonus[q.id]) || 0))
            : 0;
        totalTeacherPoints += earnedBase + earnedBonus;
        bonusPointsTotal += earnedBonus;
        const effPeriods = Math.max(1, pCount);
        maxTeacherPoints += qBaseMax * effPeriods + qBonusMax * effPeriods;
      } else {
        if (qBonusMax === 0) delete finalTeacherBonus[q.id];
        const earnedBase = Math.max(0, Number(finalTeacherScores[q.id]) || 0);
        const earnedBonus = qBonusMax > 0 ? Math.min(qBonusMax, Math.max(0, Number(finalTeacherBonus[q.id]) || 0)) : 0;
        totalTeacherPoints += earnedBase + earnedBonus;
        bonusPointsTotal += earnedBonus;
        maxTeacherPoints += qBaseMax + qBonusMax;
      }
    }
  });

  const roundedParent = round2(totalParentPoints);
  const roundedMaxParent = round2(maxParentPoints);
  const roundedTeacher = round2(totalTeacherPoints);
  const roundedMaxTeacher = round2(maxTeacherPoints);
  const roundedBonus = round2(bonusPointsTotal);
  const totalScore = round2(roundedParent + roundedTeacher);
  const maxTotalScore = round2(roundedMaxParent + roundedMaxTeacher);
  const percentage =
    maxTotalScore > 0
      ? Math.min(100, Math.max(0, Math.round((totalScore / maxTotalScore) * 100)))
      : 0;

  return {
    ...(existingRec || {
      studentId: studentMeta.studentId,
      studentName: studentMeta.studentName,
      classLevel: studentMeta.classLevel,
      division: studentMeta.division,
      rollNo: studentMeta.rollNo,
      admissionNumber: studentMeta.admissionNumber,
      parentVerified: false,
    }),
    studentId: studentMeta.studentId,
    studentName: studentMeta.studentName || existingRec?.studentName || "",
    classLevel: studentMeta.classLevel || existingRec?.classLevel || "",
    division: studentMeta.division ?? existingRec?.division,
    rollNo: studentMeta.rollNo ?? existingRec?.rollNo,
    admissionNumber: studentMeta.admissionNumber ?? existingRec?.admissionNumber,
    parentScores: finalParentScores,
    parentBonusScores: finalParentBonus,
    teacherScores: finalTeacherScores,
    teacherBonusScores: finalTeacherBonus,
    ...(Object.keys(nextChecklistSelections).length > 0
      ? side === "parent"
        ? { parentChecklistSelections: nextChecklistSelections }
        : { teacherChecklistSelections: nextChecklistSelections }
      : {}),
    ...(Object.keys(nextNamazDetails).length > 0
      ? side === "parent"
        ? { parentNamazDetails: nextNamazDetails }
        : { teacherNamazDetails: nextNamazDetails }
      : {}),
    periodLogs: {
      ...(parentPeriodLogs ? { parent: parentPeriodLogs } : {}),
      ...(teacherPeriodLogs ? { teacher: teacherPeriodLogs } : {}),
    },
    ...(side === "parent"
      ? {
          parentVerified: true,
          parentEvaluatedAt: nowIso,
          termEvaluatedAt:
            cadenceFilter === "term" || (!cadenceFilter && touchedParentTerm)
              ? nowIso
              : existingRec?.termEvaluatedAt,
          parentEvaluatorName: evaluatorName || existingRec?.parentEvaluatorName || "രക്ഷിതാവ്",
        }
      : {
          teacherEvaluatedAt: nowIso,
          teacherEvaluatorName: evaluatorName || existingRec?.teacherEvaluatorName || "ഉസ്താദ്",
        }),
    totalParentPoints: roundedParent,
    maxParentPoints: roundedMaxParent,
    totalTeacherPoints: roundedTeacher,
    maxTeacherPoints: roundedMaxTeacher,
    bonusPointsTotal: roundedBonus,
    totalScore,
    maxTotalScore,
    percentage,
  };
}

export interface StudentCumulativePublishBreakdown {
  hasPublishedHistory: boolean;
  checkpoints: Array<{
    id: string;
    label: string;
    publishedAt: string;
    totalScore: number;
    maxTotalScore: number;
    deltaScore: number;
    deltaMaxScore: number;
    periodScore: number;
    periodMaxScore: number;
    cumulativeScore: number;
    cumulativeMaxScore: number;
  }>;
  previousScore: number;
  previousMaxScore: number;
  latestDeltaScore: number;
  latestDeltaMaxScore: number;
  totalScore: number;
  totalMaxScore: number;
  unPublishedDeltaScore: number;
  unPublishedDeltaMaxScore: number;
  lastPublishedAt?: string;
}

export function computeStudentPublishBreakdown(
  publishHistory: TarbiyahPublishCheckpoint[] | undefined,
  classLevel: string,
  studentId: string,
  liveTotalScore: number,
  liveMaxTotalScore: number
): StudentCumulativePublishBreakdown {
  const relevant = (Array.isArray(publishHistory) ? publishHistory : [])
    .filter((cp) => cp && (cp.classLevel === "ALL" || cp.classLevel === classLevel))
    .slice()
    .sort((a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime());

  if (relevant.length === 0) {
    return {
      hasPublishedHistory: false,
      checkpoints: [],
      previousScore: 0,
      previousMaxScore: 0,
      latestDeltaScore: liveTotalScore,
      latestDeltaMaxScore: liveMaxTotalScore,
      totalScore: liveTotalScore,
      totalMaxScore: liveMaxTotalScore,
      unPublishedDeltaScore: 0,
      unPublishedDeltaMaxScore: 0,
    };
  }

  let runningPrev = 0;
  let runningPrevMax = 0;
  const checkpoints = relevant.map((cp) => {
    const snap = cp.studentTotals?.[studentId];
    const pSnap = cp.periodTotals?.[studentId];
    const snapScore = snap ? Number(snap.totalScore) || 0 : runningPrev;
    const snapMax = snap ? Number(snap.maxTotalScore) || 0 : runningPrevMax;
    const deltaScore = pSnap ? Number(pSnap.totalScore) || 0 : Number((snapScore - runningPrev).toFixed(2));
    const deltaMaxScore = pSnap ? Number(pSnap.maxTotalScore) || 0 : Number((snapMax - runningPrevMax).toFixed(2));
    runningPrev = snapScore;
    runningPrevMax = snapMax;
    return {
      id: cp.id,
      label: cp.label,
      publishedAt: cp.publishedAt,
      totalScore: snapScore,
      maxTotalScore: snapMax,
      deltaScore,
      deltaMaxScore,
      periodScore: deltaScore,
      periodMaxScore: deltaMaxScore,
      cumulativeScore: snapScore,
      cumulativeMaxScore: snapMax,
    };
  });

  const latest = checkpoints[checkpoints.length - 1];
  const prevCheckpoint = checkpoints.length >= 2 ? checkpoints[checkpoints.length - 2] : null;
  const previousScore = prevCheckpoint ? prevCheckpoint.totalScore : 0;
  const previousMaxScore = prevCheckpoint ? prevCheckpoint.maxTotalScore : 0;
  const latestDeltaScore = latest.periodScore;
  const latestDeltaMaxScore = latest.periodMaxScore;

  return {
    hasPublishedHistory: true,
    checkpoints,
    previousScore,
    previousMaxScore,
    latestDeltaScore,
    latestDeltaMaxScore,
    totalScore: liveTotalScore,
    totalMaxScore: liveMaxTotalScore,
    unPublishedDeltaScore: Number((liveTotalScore - latest.totalScore).toFixed(2)),
    unPublishedDeltaMaxScore: Number((liveMaxTotalScore - latest.maxTotalScore).toFixed(2)),
    lastPublishedAt: latest.publishedAt,
  };
}

export interface TarbiyahPeriodScoreBreakdown {
  parentPoints: number;
  teacherPoints: number;
  bonusPoints: number;
  totalScore: number;
  maxTotalScore: number;
  percentage: number;
}

export function computeStudentPeriodMarksBetweenDates(
  rec: StudentTarbiyahRecord | undefined,
  questions: TarbiyahQuestion[],
  cycle: TarbiyahCycle,
  fromYmd: string,
  toYmd: string,
  fallbackPrevSnap?: {
    parentPoints?: number;
    teacherPoints?: number;
    bonusPoints?: number;
    totalScore?: number;
    maxTotalScore?: number;
  }
): TarbiyahPeriodScoreBreakdown {
  if (!rec) {
    return {
      parentPoints: 0,
      teacherPoints: 0,
      bonusPoints: 0,
      totalScore: 0,
      maxTotalScore: 0,
      percentage: 0,
    };
  }

  const round2 = (n: number): number => (Number.isFinite(n) ? Number(n.toFixed(2)) : 0);
  const enabledTeacherQs = questions.filter(isTarbiyahTeacherQuestion);
  const enabledParentQs = questions.filter(isTarbiyahParentQuestion);

  const cleanFrom = String(fromYmd || "").trim();
  const rawCleanTo = String(toYmd || "").trim();
  const todayYmd = getLocalPeriodKey("daily", getIstWallDate());
  const cleanTo = rawCleanTo && rawCleanTo > todayYmd ? todayYmd : rawCleanTo || todayYmd;

  const programDays = enumerateProgramDays(cycle.startDate, cycle.endDate);
  const skippedDatesSet = new Set(cycle.cadenceSchedules?.daily?.skippedDates || []);
  const skippedWeeksSet = new Set(cycle.cadenceSchedules?.weekly?.skippedWeeks || []);
  const activeDaysInWindow = programDays.filter((d) => {
    if (cleanFrom && d.ymd < cleanFrom) return false;
    if (cleanTo && d.ymd > cleanTo) return false;
    if (skippedDatesSet.has(d.ymd)) return false;
    return true;
  });

  const activeWeekKeys = new Set<string>();
  activeDaysInWindow.forEach((d) => {
    const dt = parseYmdToLocalDate(d.ymd);
    if (!dt) return;
    const wk = getLocalIsoWeekKey(dt);
    if (!skippedWeeksSet.has(wk)) activeWeekKeys.add(wk);
  });

  const countActiveBucketSlotsInWindow = (bucket: TarbiyahCadenceBucketKey): number => {
    if (bucket === "weekly") return activeWeekKeys.size;
    if (!isCustomIntervalBucket(bucket)) return 0;
    const customSkips = new Set(cycle.cadenceSchedules?.[bucket]?.skippedSlots || []);
    return enumerateBucketIntervalSlots(cycle, bucket).filter((slot) => {
      if (customSkips.has(slot.slotKey)) return false;
      if (cleanFrom && slot.endYmd < cleanFrom) return false;
      if (cleanTo && slot.startYmd > cleanTo) return false;
      return true;
    }).length;
  };

  const isBucketSlotInWindow = (bucket: TarbiyahCadenceBucketKey, pk: string): boolean => {
    if (bucket === "daily") {
      if (skippedDatesSet.has(pk)) return false;
      if (cleanFrom && pk < cleanFrom) return false;
      if (cleanTo && pk > cleanTo) return false;
      return true;
    }
    if (bucket === "weekly") {
      if (skippedWeeksSet.has(pk)) return false;
      return activeWeekKeys.size === 0 || activeWeekKeys.has(pk);
    }
    const customSkips = cycle.cadenceSchedules?.[bucket]?.skippedSlots;
    if (Array.isArray(customSkips) && customSkips.includes(pk)) return false;
    const slots = enumerateBucketIntervalSlots(cycle, bucket);
    const slot = slots.find((s) => s.slotKey === pk);
    if (!slot) return true;
    if (cleanFrom && slot.endYmd < cleanFrom) return false;
    if (cleanTo && slot.startYmd > cleanTo) return false;
    return true;
  };

  const parentLogs = rec.periodLogs?.parent || {};
  const teacherLogs = rec.periodLogs?.teacher || {};

  let parentBaseSum = 0;
  let parentBonusSum = 0;
  let teacherBaseSum = 0;
  let teacherBonusSum = 0;

  let maxParentPoints = 0;
  let maxTeacherPoints = 0;

  let hasAnyLogsInWindow = false;

  const accumulateSide = (
    qs: TarbiyahQuestion[],
    logs: Record<string, Record<string, TarbiyahPeriodLogEntry>>,
    scoresFallback: Record<string, number> | undefined,
    bonusFallback: Record<string, number> | undefined,
    isParent: boolean
  ) => {
    qs.forEach((q) => {
      const bucket = getQuestionCadenceBucket(q);
      const baseMax = computeTarbiyahQuestionMaxPoints(q);
      const bonMax = computeQuestionBonusMaxPoints(q);

      if (bucket === "daily") {
        activeDaysInWindow.forEach((d) => {
          const entry = logs[d.ymd]?.[q.id];
          if (isParent) maxParentPoints += baseMax + bonMax;
          else maxTeacherPoints += baseMax + bonMax;
          if (entry) {
            hasAnyLogsInWindow = true;
            const b = Math.max(0, Number(entry.score) || 0);
            const bn = bonMax > 0 ? Math.min(bonMax, Math.max(0, Number(entry.bonusScore) || 0)) : 0;
            if (isParent) {
              parentBaseSum += b;
              parentBonusSum += bn;
            } else {
              teacherBaseSum += b;
              teacherBonusSum += bn;
            }
          }
        });
      } else if (isPeriodicBucket(bucket)) {
        let matchedCount = 0;
        Object.entries(logs).forEach(([pk, qMap]) => {
          if (!doesPeriodKeyMatchBucket(bucket, pk) || !qMap?.[q.id]) return;
          if (!isBucketSlotInWindow(bucket, pk)) return;
          hasAnyLogsInWindow = true;
          matchedCount++;
          const b = Math.max(0, Number(qMap[q.id].score) || 0);
          const bn = bonMax > 0 ? Math.min(bonMax, Math.max(0, Number(qMap[q.id].bonusScore) || 0)) : 0;
          if (isParent) {
            parentBaseSum += b;
            parentBonusSum += bn;
          } else {
            teacherBaseSum += b;
            teacherBonusSum += bn;
          }
        });
        const effSlots = Math.max(matchedCount, countActiveBucketSlotsInWindow(bucket));
        if (isParent) maxParentPoints += (baseMax + bonMax) * effSlots;
        else maxTeacherPoints += (baseMax + bonMax) * effSlots;
      } else {
        // Non-periodic term question — include if there is a score or when no previous checkpoint already counted it
        const prevAlreadyCounted = Boolean(fallbackPrevSnap && (fallbackPrevSnap.maxTotalScore || 0) > 0);
        if (!prevAlreadyCounted && typeof scoresFallback?.[q.id] === "number") {
          hasAnyLogsInWindow = true;
          const b = Math.max(0, Number(scoresFallback[q.id]) || 0);
          const bn = bonMax > 0 ? Math.min(bonMax, Math.max(0, Number(bonusFallback?.[q.id]) || 0)) : 0;
          if (isParent) {
            parentBaseSum += b;
            parentBonusSum += bn;
            maxParentPoints += baseMax + bonMax;
          } else {
            teacherBaseSum += b;
            teacherBonusSum += bn;
            maxTeacherPoints += baseMax + bonMax;
          }
        }
      }
    });
  };

  accumulateSide(enabledParentQs, parentLogs, rec.parentScores, rec.parentBonusScores, true);
  accumulateSide(enabledTeacherQs, teacherLogs, rec.teacherScores, rec.teacherBonusScores, false);

  if (hasAnyLogsInWindow) {
    const totalParentPoints = round2(parentBaseSum + parentBonusSum);
    const totalTeacherPoints = round2(teacherBaseSum + teacherBonusSum);
    const bonusPoints = round2(parentBonusSum + teacherBonusSum);
    const totalScore = round2(totalParentPoints + totalTeacherPoints);
    const maxTotalScore = round2(Math.max(1, maxParentPoints + maxTeacherPoints));
    const percentage = Math.min(100, Math.max(0, Math.round((totalScore / maxTotalScore) * 100)));
    return {
      parentPoints: totalParentPoints,
      teacherPoints: totalTeacherPoints,
      bonusPoints,
      totalScore,
      maxTotalScore,
      percentage,
    };
  }

  // Fallback: If sequential checkpoint with delta from previous checkpoint snapshot:
  const cumParent = rec.totalParentPoints || 0;
  const cumTeacher = rec.totalTeacherPoints || 0;
  const cumBonus = rec.bonusPointsTotal || 0;
  const cumTotal = rec.totalScore || 0;
  const cumMaxTotal = rec.maxTotalScore || 1;

  const deltaParent = round2(Math.max(0, cumParent - (fallbackPrevSnap?.parentPoints || 0)));
  const deltaTeacher = round2(Math.max(0, cumTeacher - (fallbackPrevSnap?.teacherPoints || 0)));
  const deltaBonus = round2(Math.max(0, cumBonus - (fallbackPrevSnap?.bonusPoints || 0)));
  const deltaTotal = round2(Math.max(0, cumTotal - (fallbackPrevSnap?.totalScore || 0)));
  const deltaMaxTotal = round2(Math.max(1, cumMaxTotal - (fallbackPrevSnap?.maxTotalScore || 0)));
  const pct = Math.min(100, Math.max(0, Math.round((deltaTotal / deltaMaxTotal) * 100)));

  return {
    parentPoints: deltaParent,
    teacherPoints: deltaTeacher,
    bonusPoints: deltaBonus,
    totalScore: deltaTotal,
    maxTotalScore: deltaMaxTotal,
    percentage: pct,
  };
}

export function applyDateLockCutoffToCycle(
  cycle: TarbiyahCycle,
  untilYmd: string,
  role: TarbiyahDateLockScope = "parent"
): TarbiyahCycle {
  if (!cycle || !/^\d{4}-\d{2}-\d{2}$/.test(untilYmd)) return cycle;
  const prevDaily = cycle.cadenceSchedules?.daily || {};
  const nextLocked: Record<string, TarbiyahDateLockScope> = { ...(prevDaily.lockedDates || {}) };
  const programDays = enumerateProgramDays(cycle.startDate, cycle.endDate);
  programDays.forEach((d) => {
    if (d.ymd <= untilYmd) {
      nextLocked[d.ymd] = role;
    }
  });
  return {
    ...cycle,
    cadenceSchedules: {
      ...(cycle.cadenceSchedules || {}),
      daily: {
        ...prevDaily,
        lockedDates: nextLocked,
        dateLockCutoff: { untilYmd, role },
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

const WEEKDAY_LABELS_ML = ["ഞായർ", "തിങ്കൾ", "ചൊവ്വ", "ബുധൻ", "വ്യാഴം", "വെള്ളി", "ശനി"];

export function formatWeekdayMl(dayIndex: number): string {
  const safe = ((Number(dayIndex) || 0) % 7 + 7) % 7;
  return WEEKDAY_LABELS_ML[safe] || "ഞായർ";
}

function parseHHmmMinutes(hhmm?: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function format12HourTime(hhmm?: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
  if (!m) return String(hhmm || "");
  const hh = Number(m[1]);
  const mm = m[2];
  const suffix = hh >= 12 ? "PM" : "AM";
  const hr12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hr12}:${mm} ${suffix}`;
}

function parseBoundaryMs(val?: string | null, isEnd: boolean = false): number | null {
  const s = String(val || "").trim();
  if (!s) return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    return Date.parse(`${y}-${m}-${d}T${isEnd ? "23:59:59.999" : "00:00:00.000"}+05:30`);
  }
  const naiveDt = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (naiveDt) {
    const [, y, m, d, hh, mm, ss] = naiveDt;
    return Date.parse(
      `${y}-${m}-${d}T${hh}:${mm}:${ss !== undefined ? ss : isEnd ? "59" : "00"}.${isEnd ? "999" : "000"}+05:30`
    );
  }
  const parsed = Date.parse(s);
  return Number.isNaN(parsed) ? null : parsed;
}

export interface TarbiyahCadenceAvailability {
  cadence: TarbiyahQuestionCadence;
  bucket?: TarbiyahCadenceBucketKey;
  activeSlot?: ProgramIntervalSlot | null;
  isOpen: boolean;
  status:
    | "open"
    | "upcoming"
    | "outside_daily_time"
    | "outside_weekly_days"
    | "expired"
    | "disabled"
    | "skipped"
    | "date_locked";
  targetCountdown?: string;
  startDate?: string;
  endDate?: string;
  reasonMl: string;
  windowLabelMl: string;
}

export interface TarbiyahDateLockEval {
  isLocked: boolean;
  scope: TarbiyahDateLockScope | null;
  reasonMl: string;
}

export function evaluateDateLockStatus(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  ymd: string | undefined | null,
  side: "parent" | "teacher"
): TarbiyahDateLockEval {
  const cleanYmd = String(ymd || "").trim();
  if (!cycle || !/^\d{4}-\d{2}-\d{2}$/.test(cleanYmd)) {
    return { isLocked: false, scope: null, reasonMl: "" };
  }
  const scope = cycle.cadenceSchedules?.daily?.lockedDates?.[cleanYmd] || null;
  if (!scope) {
    return { isLocked: false, scope: null, reasonMl: "" };
  }
  const blocksSide = scope === "both" || scope === side;
  if (!blocksSide) {
    return { isLocked: false, scope, reasonMl: "" };
  }
  return {
    isLocked: true,
    scope,
    reasonMl:
      scope === "both"
        ? "സദർ ഉസ്താദ് ഈ തീയതിയിലെ എൻട്രി ലോക്ക് ചെയ്തിരിക്കുന്നു."
        : side === "parent"
          ? "സദർ ഉസ്താദ് ഈ തീയതിയിലെ രക്ഷിതാവിന്റെ എൻട്രി ലോക്ക് ചെയ്തിരിക്കുന്നു."
          : "സദർ ഉസ്താദ് ഈ തീയതിയിലെ ഉസ്താദിന്റെ എൻട്രി ലോക്ക് ചെയ്തിരിക്കുന്നു.",
  };
}

export interface ResolvedQuestionSpecialWindow {
  labelMl: string;
  startAt?: string;
  endAt?: string;
}

export function resolveQuestionSpecialWindow(
  question: Partial<TarbiyahQuestion> | null | undefined,
  side: "parent" | "teacher"
): ResolvedQuestionSpecialWindow | null {
  const sw = question?.specialWindow;
  if (!sw || sw.enabled === false) return null;
  const sideWin = sw.bySide?.[side];
  const startAt = (sideWin?.startAt || sw.startAt || "").trim() || undefined;
  const endAt = (sideWin?.endAt || sw.endAt || "").trim() || undefined;
  const labelMl = (sw.labelMl || "").trim();
  if (!startAt && !endAt && !labelMl) return null;
  return { labelMl, startAt, endAt };
}

export function formatBoundaryDateTimeShortMl(val?: string | null): string {
  const s = String(val || "").trim();
  if (!s) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(s);
  if (!m) return s;
  const dLbl = formatYmdShortMl(`${m[1]}-${m[2]}-${m[3]}`);
  return m[4] ? `${dLbl} ${format12HourTime(m[4])}` : dLbl;
}

export function formatQuestionSpecialSummaryMl(
  question: Partial<TarbiyahQuestion> | null | undefined
): string {
  // Sadar-only schedule label & date/time summary (never render in Parent or Usthad portals)
  const sw = question?.specialWindow;
  if (!sw || sw.enabled === false) return "";
  const label = (sw.labelMl || "").trim();
  const hasParentSide = Boolean(sw.bySide?.parent?.startAt || sw.bySide?.parent?.endAt);
  const hasTeacherSide = Boolean(sw.bySide?.teacher?.startAt || sw.bySide?.teacher?.endAt);
  const rangeParts: string[] = [];

  if (hasParentSide || hasTeacherSide) {
    if (
      (question?.target === "parent" || question?.target === "both") &&
      (sw.bySide?.parent?.startAt || sw.bySide?.parent?.endAt || sw.startAt || sw.endAt)
    ) {
      const ps = formatBoundaryDateTimeShortMl(sw.bySide?.parent?.startAt || sw.startAt);
      const pe = formatBoundaryDateTimeShortMl(sw.bySide?.parent?.endAt || sw.endAt);
      if (ps || pe) rangeParts.push(`രക്ഷിതാവ്: ${ps || "..."} – ${pe || "..."}`);
    }
    if (
      (question?.target === "teacher" || question?.target === "both") &&
      (sw.bySide?.teacher?.startAt || sw.bySide?.teacher?.endAt || sw.startAt || sw.endAt)
    ) {
      const ts = formatBoundaryDateTimeShortMl(sw.bySide?.teacher?.startAt || sw.startAt);
      const te = formatBoundaryDateTimeShortMl(sw.bySide?.teacher?.endAt || sw.endAt);
      if (ts || te) rangeParts.push(`ഉസ്താദ്: ${ts || "..."} – ${te || "..."}`);
    }
  } else if (sw.startAt || sw.endAt) {
    const sLbl = formatBoundaryDateTimeShortMl(sw.startAt);
    const eLbl = formatBoundaryDateTimeShortMl(sw.endAt);
    rangeParts.push(`${sLbl || "..."} – ${eLbl || "..."}`);
  }

  const rangeStr = rangeParts.join(" · ");
  if (label && rangeStr) return `${label} (${rangeStr})`;
  return label || rangeStr;
}

export function getRoleDailyDefaultWindow(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  side: "parent" | "teacher"
): { startTime?: string; endTime?: string } {
  const sched = cycle?.cadenceSchedules?.daily;
  const roleStart = side === "parent" ? sched?.parentDailyStartTime : sched?.teacherDailyStartTime;
  const roleEnd = side === "parent" ? sched?.parentDailyEndTime : sched?.teacherDailyEndTime;
  if (roleStart && roleEnd) {
    return { startTime: roleStart, endTime: roleEnd };
  }
  const sharedStart = sched?.dailyStartTime || (cycle?.dailyTimeWindow?.enabled ? cycle.dailyTimeWindow.startTime : undefined);
  const sharedEnd = sched?.dailyEndTime || (cycle?.dailyTimeWindow?.enabled ? cycle.dailyTimeWindow.endTime : undefined);
  if (sharedStart && sharedEnd) {
    return { startTime: sharedStart, endTime: sharedEnd };
  }
  return {};
}

export function resolveQuestionDailyWindow(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  question: Partial<TarbiyahQuestion> | null | undefined,
  side: "parent" | "teacher"
): { startTime?: string; endTime?: string; isCustom: boolean } {
  const def = getRoleDailyDefaultWindow(cycle, side);
  const qWin = question?.dailyTimeBySide?.[side];
  if (qWin?.startTime && qWin?.endTime) {
    const matchesDef =
      Boolean(def.startTime && def.endTime) &&
      qWin.startTime === def.startTime &&
      qWin.endTime === def.endTime;
    return {
      startTime: qWin.startTime,
      endTime: qWin.endTime,
      isCustom: !matchesDef,
    };
  }
  return {
    startTime: def.startTime,
    endTime: def.endTime,
    isCustom: false,
  };
}

export function formatQuestionDailySummaryMl(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  question: Partial<TarbiyahQuestion> | null | undefined
): string {
  if (!question) return "";
  const parts: string[] = [];
  if (getQuestionCadence(question) === "daily") {
    if (question.target === "parent" || question.target === "both") {
      const pw = resolveQuestionDailyWindow(cycle, question, "parent");
      if (pw.startTime && pw.endTime) {
        parts.push(`രക്ഷിതാവ്: ${format12HourTime(pw.startTime)}–${format12HourTime(pw.endTime)}`);
      }
    }
    if (question.target === "teacher" || question.target === "both") {
      const tw = resolveQuestionDailyWindow(cycle, question, "teacher");
      if (tw.startTime && tw.endTime) {
        parts.push(`ഉസ്താദ്: ${format12HourTime(tw.startTime)}–${format12HourTime(tw.endTime)}`);
      }
    }
  }
  const specialStr = formatQuestionSpecialSummaryMl(question);
  if (specialStr) {
    parts.push(specialStr);
  }
  return parts.join(" · ");
}

export interface ResolvedWeeklyWindow {
  startYmd?: string;
  endYmd?: string;
  startDay: number;
  endDay: number;
  startTime?: string;
  endTime?: string;
  isCustom: boolean;
}

export function getRoleWeeklyDefaultWindow(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  side: "parent" | "teacher"
): { startDay: number; endDay: number; startTime?: string; endTime?: string } {
  const sched = cycle?.cadenceSchedules?.weekly;
  const roleWin = side === "teacher" ? sched?.teacherWeeklyWindow : sched?.parentWeeklyWindow;
  const rawStartDay = roleWin?.startDay ?? sched?.weeklyStartDay ?? 4;
  const rawEndDay = roleWin?.endDay ?? sched?.weeklyEndDay ?? 5;
  return {
    startDay: ((Number(rawStartDay) % 7) + 7) % 7,
    endDay: ((Number(rawEndDay) % 7) + 7) % 7,
    ...(roleWin?.startTime ? { startTime: roleWin.startTime } : {}),
    ...(roleWin?.endTime ? { endTime: roleWin.endTime } : {}),
  };
}

export function resolveWeekEffectiveWindow(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  weekKey: string,
  side: "parent" | "teacher"
): ResolvedWeeklyWindow {
  const def = getRoleWeeklyDefaultWindow(cycle, side);
  const ov = cycle?.cadenceSchedules?.weekly?.weekOverrides?.[weekKey]?.[side];
  if (!ov) {
    return {
      startDay: def.startDay,
      endDay: def.endDay,
      ...(def.startTime ? { startTime: def.startTime } : {}),
      ...(def.endTime ? { endTime: def.endTime } : {}),
      isCustom: false,
    };
  }
  const hasAny = Boolean(
    ov.startYmd ||
      ov.endYmd ||
      ov.startDay !== undefined ||
      ov.endDay !== undefined ||
      ov.startTime ||
      ov.endTime
  );
  const sDay = ov.startDay !== undefined ? ((Number(ov.startDay) % 7) + 7) % 7 : def.startDay;
  const eDay = ov.endDay !== undefined ? ((Number(ov.endDay) % 7) + 7) % 7 : def.endDay;
  const startTime = ov.startTime !== undefined ? ov.startTime : def.startTime;
  const endTime = ov.endTime !== undefined ? ov.endTime : def.endTime;
  return {
    ...(ov.startYmd ? { startYmd: ov.startYmd } : {}),
    ...(ov.endYmd ? { endYmd: ov.endYmd } : {}),
    startDay: sDay,
    endDay: eDay,
    ...(startTime ? { startTime } : {}),
    ...(endTime ? { endTime } : {}),
    isCustom: hasAny,
  };
}

export function computeDefaultWeekDatesForSlot(
  wk: ProgramWeekSlot,
  startDay: number,
  endDay: number
): { startYmd: string; endYmd: string } {
  const sMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(wk.startYmd);
  if (!sMatch) {
    return { startYmd: wk.startYmd, endYmd: wk.endYmd };
  }
  const sDt = new Date(Number(sMatch[1]), Number(sMatch[2]) - 1, Number(sMatch[3]));
  const toIso = (d: number) => {
    const safe = ((Number(d) % 7) + 7) % 7;
    return safe === 0 ? 7 : safe;
  };
  const slotStartIso = toIso(sDt.getDay());
  const mondayDt = new Date(sDt.getFullYear(), sDt.getMonth(), sDt.getDate() - (slotStartIso - 1));

  const targetStartIso = toIso(startDay);
  const targetEndIso = toIso(endDay);
  const startOffset = targetStartIso - 1;
  const endOffset = targetEndIso >= targetStartIso ? targetEndIso - 1 : targetEndIso + 6;

  const candStartDt = new Date(mondayDt.getFullYear(), mondayDt.getMonth(), mondayDt.getDate() + startOffset);
  const candEndDt = new Date(mondayDt.getFullYear(), mondayDt.getMonth(), mondayDt.getDate() + endOffset);

  const clampYmd = (dt: Date) => {
    const ymd = toYmd(dt);
    if (ymd < wk.startYmd) return wk.startYmd;
    if (ymd > wk.endYmd) return wk.endYmd;
    return ymd;
  };

  const startYmd = clampYmd(candStartDt);
  let endYmd = clampYmd(candEndDt);
  if (endYmd < startYmd) endYmd = startYmd;
  return { startYmd, endYmd };
}

export function formatWeeklyWindowSummaryMl(win: ResolvedWeeklyWindow): string {
  const hasStartTime = Boolean(win.startTime);
  const hasEndTime = Boolean(win.endTime);
  const sTimeLbl = hasStartTime ? ` ${format12HourTime(win.startTime)}` : "";
  const eTimeLbl = hasEndTime ? ` ${format12HourTime(win.endTime)}` : "";

  if (win.startYmd && win.endYmd) {
    const sDate = formatYmdShortMl(win.startYmd);
    const eDate = formatYmdShortMl(win.endYmd);
    if (win.startYmd === win.endYmd) {
      return `${sDate}${hasStartTime && hasEndTime ? ` (${format12HourTime(win.startTime)} – ${format12HourTime(win.endTime)})` : ""}`;
    }
    return `${sDate}${sTimeLbl} – ${eDate}${eTimeLbl}`;
  }

  const sDayLbl = formatWeekdayMl(win.startDay);
  const eDayLbl = formatWeekdayMl(win.endDay);
  if (win.startDay === win.endDay) {
    return `${sDayLbl}${hasStartTime && hasEndTime ? ` (${format12HourTime(win.startTime)} – ${format12HourTime(win.endTime)})` : ""}`;
  }
  return `${sDayLbl}${sTimeLbl} – ${eDayLbl}${eTimeLbl}`;
}

function checkWeeklyWindowOpen(
  nowDt: Date,
  todayYmd: string,
  win: ResolvedWeeklyWindow
): boolean {
  const nowMin = nowDt.getHours() * 60 + nowDt.getMinutes();
  const sMin = parseHHmmMinutes(win.startTime);
  const eMin = parseHHmmMinutes(win.endTime);

  if (win.startYmd && win.endYmd) {
    const sYmd = win.startYmd <= win.endYmd ? win.startYmd : win.endYmd;
    const eYmd = win.startYmd <= win.endYmd ? win.endYmd : win.startYmd;
    if (todayYmd < sYmd || todayYmd > eYmd) return false;
    if (sYmd === eYmd) {
      if (sMin !== null && eMin !== null) {
        return sMin <= eMin ? nowMin >= sMin && nowMin <= eMin : nowMin >= sMin || nowMin <= eMin;
      }
      if (sMin !== null) return nowMin >= sMin;
      if (eMin !== null) return nowMin <= eMin;
      return true;
    }
    if (todayYmd === sYmd && sMin !== null && nowMin < sMin) return false;
    if (todayYmd === eYmd && eMin !== null && nowMin > eMin) return false;
    return true;
  }

  const startDay = win.startDay;
  const endDay = win.endDay;
  const todayDay = nowDt.getDay();
  const inDays =
    startDay <= endDay
      ? todayDay >= startDay && todayDay <= endDay
      : todayDay >= startDay || todayDay <= endDay;
  if (!inDays) return false;

  if (startDay === endDay) {
    if (sMin !== null && eMin !== null) {
      return sMin <= eMin ? nowMin >= sMin && nowMin <= eMin : nowMin >= sMin || nowMin <= eMin;
    }
    if (sMin !== null) return nowMin >= sMin;
    if (eMin !== null) return nowMin <= eMin;
    return true;
  }

  if (todayDay === startDay && sMin !== null && nowMin < sMin) return false;
  if (todayDay === endDay && eMin !== null && nowMin > eMin) return false;
  return true;
}

export interface TarbiyahAvailabilityEvalOptions {
  backdatedBypassTimeWindow?: boolean;
  targetPeriodKeyOverride?: string;
  ignoreDateLock?: boolean;
}

export function evaluateTarbiyahCadenceAvailability(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  cadenceOrBucket: TarbiyahQuestionCadence | TarbiyahCadenceBucketKey,
  nowMs: number = Date.now(),
  side?: "parent" | "teacher",
  question?: Partial<TarbiyahQuestion> | null,
  options?: TarbiyahAvailabilityEvalOptions
): TarbiyahCadenceAvailability {
  const bucket = question
    ? getQuestionCadenceBucket(question)
    : coerceToBucketKey(cadenceOrBucket);
  const { cadence } = bucketToQuestionCadenceFields(bucket);
  const sched = cycle?.cadenceSchedules?.[bucket];
  const shortMl = getCadenceShortMl(bucket);
  const isBackdated = Boolean(options?.backdatedBypassTimeWindow);

  if (sched && sched.enabled === false) {
    return {
      cadence,
      bucket,
      isOpen: false,
      status: "disabled",
      reasonMl: `${shortMl} വിഭാഗം താൽക്കാലികമായി നിർത്തിവച്ചിരിക്കുന്നു.`,
      windowLabelMl: "നിർത്തിവച്ചു",
    };
  }

  const nowDt = getIstWallDate(nowMs);
  const todayYmd = getLocalPeriodKey("daily", nowDt);
  const currentWeekKey = getLocalPeriodKey("weekly", nowDt);
  const effSide: "parent" | "teacher" = side || "parent";
  const evalYmd =
    options?.targetPeriodKeyOverride && /^\d{4}-\d{2}-\d{2}$/.test(options.targetPeriodKeyOverride.trim())
      ? options.targetPeriodKeyOverride.trim()
      : todayYmd;

  if (!options?.ignoreDateLock) {
    const dateLock = evaluateDateLockStatus(cycle, evalYmd, effSide);
    if (dateLock.isLocked) {
      return {
        cadence,
        bucket,
        isOpen: false,
        status: "date_locked",
        reasonMl: dateLock.reasonMl,
        windowLabelMl: "സദർ ലോക്ക്",
      };
    }
  }

  if (bucket === "daily" && Array.isArray(sched?.skippedDates) && sched.skippedDates.includes(todayYmd)) {
    return {
      cadence,
      bucket,
      isOpen: false,
      status: "skipped",
      reasonMl: "",
      windowLabelMl: "അവധി (ഒഴിവാക്കിയത്)",
    };
  }

  let shiftedDateOverrideWin: ResolvedWeeklyWindow | null = null;
  if (bucket === "weekly" && sched?.weekOverrides) {
    const skippedSet = new Set(sched.skippedWeeks || []);
    for (const [wkKey, roleMap] of Object.entries(sched.weekOverrides)) {
      if (skippedSet.has(wkKey)) continue;
      const ov = roleMap?.[effSide];
      if (ov?.startYmd && ov?.endYmd) {
        const sYmd = ov.startYmd <= ov.endYmd ? ov.startYmd : ov.endYmd;
        const eYmd = ov.startYmd <= ov.endYmd ? ov.endYmd : ov.startYmd;
        if (todayYmd >= sYmd && todayYmd <= eYmd) {
          shiftedDateOverrideWin = resolveWeekEffectiveWindow(cycle, wkKey, effSide);
          break;
        }
      }
    }
  }

  if (
    bucket === "weekly" &&
    !shiftedDateOverrideWin &&
    Array.isArray(sched?.skippedWeeks) &&
    sched.skippedWeeks.includes(currentWeekKey)
  ) {
    return {
      cadence,
      bucket,
      isOpen: false,
      status: "skipped",
      reasonMl: "ഈ ആഴ്ച പ്രോഗ്രാമിൽ നിന്ന് ഒഴിവാക്കിയിരിക്കുന്നു (Skipped Week).",
      windowLabelMl: "ഒഴിവാക്കിയ ആഴ്ച",
    };
  }

  const effectiveStart =
    sched?.startDate ||
    (side === "teacher" ? cycle?.teacherStartDate : cycle?.parentStartDate) ||
    cycle?.startDate;
  const effectiveEnd =
    sched?.endDate ||
    (isBackdated
      ? cycle?.endDate || (side === "teacher" ? cycle?.teacherDeadline : cycle?.parentDeadline)
      : (side === "teacher" ? cycle?.teacherDeadline : cycle?.parentDeadline) || cycle?.endDate);

  if (isBackdated) {
    const startYmd = extractYmdFromBoundary(effectiveStart);
    const endYmd = extractYmdFromBoundary(effectiveEnd);
    if (startYmd && todayYmd < startYmd) {
      return {
        cadence,
        bucket,
        isOpen: false,
        status: "upcoming",
        targetCountdown: effectiveStart,
        startDate: effectiveStart,
        endDate: effectiveEnd,
        reasonMl:
          effSide === "parent"
            ? "ഈ ചോദ്യം ആരംഭ തീയതിക്ക് മുമ്പാണ്."
            : `${shortMl} എൻട്രി ടേം ആരംഭ തീയതിക്ക് മുമ്പാണ്.`,
        windowLabelMl: effectiveStart || "ഉടൻ തുറക്കും",
      };
    }
    if (endYmd && todayYmd > endYmd) {
      return {
        cadence,
        bucket,
        isOpen: false,
        status: "expired",
        startDate: effectiveStart,
        endDate: effectiveEnd,
        reasonMl:
          effSide === "parent"
            ? "ഈ ചോദ്യത്തിന്റെ സമയപരിധി അവസാനിച്ചു."
            : `${shortMl} എൻട്രി ടേം കാലാവധിക്ക് ശേഷമാണ്.`,
        windowLabelMl: "സമയം അവസാനിച്ചു",
      };
    }
  } else {
    const startMs = parseBoundaryMs(effectiveStart, false);
    if (startMs !== null && nowMs < startMs) {
      return {
        cadence,
        bucket,
        isOpen: false,
        status: "upcoming",
        targetCountdown: effectiveStart,
        startDate: effectiveStart,
        endDate: effectiveEnd,
        reasonMl:
          effSide === "parent"
            ? "ഈ ചോദ്യം നിശ്ചിത സമയത്ത് മാത്രമേ തുറക്കൂ."
            : `${shortMl} എൻട്രി നിശ്ചിത സമയത്ത് മാത്രമേ തുറക്കൂ.`,
        windowLabelMl: effectiveStart || "ഉടൻ തുറക്കും",
      };
    }

    const endMs = parseBoundaryMs(effectiveEnd, true);
    if (endMs !== null && nowMs > endMs) {
      return {
        cadence,
        bucket,
        isOpen: false,
        status: "expired",
        startDate: effectiveStart,
        endDate: effectiveEnd,
        reasonMl:
          effSide === "parent"
            ? "ഈ ചോദ്യത്തിന്റെ സമയപരിധി അവസാനിച്ചു."
            : `${shortMl} എൻട്രി സമയപരിധി അവസാനിച്ചു.`,
        windowLabelMl: "സമയം അവസാനിച്ചു",
      };
    }
  }

  // Question-level special Start/End Date & Time check (all cadences, including Term)
  // NOTE: Never include Sadar-only specialWin.labelMl in user-facing reasonMl / windowLabelMl.
  const specialWin = resolveQuestionSpecialWindow(question, effSide);
  const resolvedStartBoundary = specialWin?.startAt || effectiveStart;
  const resolvedEndBoundary = specialWin?.endAt || effectiveEnd;

  if (specialWin && (specialWin.startAt || specialWin.endAt)) {
    if (isBackdated) {
      const swStartYmd = extractYmdFromBoundary(specialWin.startAt);
      const swEndYmd = extractYmdFromBoundary(specialWin.endAt);
      if (swStartYmd && evalYmd < swStartYmd) {
        const sDisp = formatBoundaryDateTimeShortMl(specialWin.startAt);
        return {
          cadence,
          bucket,
          isOpen: false,
          status: "upcoming",
          targetCountdown: specialWin.startAt,
          startDate: resolvedStartBoundary,
          endDate: resolvedEndBoundary,
          reasonMl: `ഈ ചോദ്യം ${sDisp} മുതൽ മാത്രമേ തുറക്കൂ.`,
          windowLabelMl: sDisp || "ഉടൻ തുറക്കും",
        };
      }
      if (swEndYmd && evalYmd > swEndYmd) {
        const eDisp = formatBoundaryDateTimeShortMl(specialWin.endAt);
        return {
          cadence,
          bucket,
          isOpen: false,
          status: "expired",
          startDate: resolvedStartBoundary,
          endDate: resolvedEndBoundary,
          reasonMl: `ഈ ചോദ്യത്തിന്റെ പ്രത്യേക സമയപരിധി (${eDisp}) അവസാനിച്ചു.`,
          windowLabelMl: "സമയം അവസാനിച്ചു",
        };
      }
    } else {
      const swStartMs = parseBoundaryMs(specialWin.startAt, false);
      if (swStartMs !== null && nowMs < swStartMs) {
        const sDisp = formatBoundaryDateTimeShortMl(specialWin.startAt);
        return {
          cadence,
          bucket,
          isOpen: false,
          status: "upcoming",
          targetCountdown: specialWin.startAt,
          startDate: resolvedStartBoundary,
          endDate: resolvedEndBoundary,
          reasonMl: `ഈ ചോദ്യം ${sDisp} മുതൽ മാത്രമേ തുറക്കൂ.`,
          windowLabelMl: sDisp || "ഉടൻ തുറക്കും",
        };
      }
      const swEndMs = parseBoundaryMs(specialWin.endAt, true);
      if (swEndMs !== null && nowMs > swEndMs) {
        const eDisp = formatBoundaryDateTimeShortMl(specialWin.endAt);
        return {
          cadence,
          bucket,
          isOpen: false,
          status: "expired",
          startDate: resolvedStartBoundary,
          endDate: resolvedEndBoundary,
          reasonMl: `ഈ ചോദ്യത്തിന്റെ പ്രത്യേക സമയപരിധി (${eDisp}) അവസാനിച്ചു.`,
          windowLabelMl: "സമയം അവസാനിച്ചു",
        };
      }
    }
  }

  if (bucket === "daily") {
    const resolvedDaily = resolveQuestionDailyWindow(cycle, question, effSide);
    const dailyStart = resolvedDaily.startTime;
    const dailyEnd = resolvedDaily.endTime;

    if (dailyStart && dailyEnd) {
      const sMin = parseHHmmMinutes(dailyStart);
      const eMin = parseHHmmMinutes(dailyEnd);
      if (sMin !== null && eMin !== null) {
        const rangeLabel = `${format12HourTime(dailyStart)} – ${format12HourTime(dailyEnd)}`;
        if (isBackdated) {
          return {
            cadence,
            bucket,
            isOpen: true,
            status: "open",
            startDate: effectiveStart,
            endDate: effectiveEnd,
            reasonMl: "കഴിഞ്ഞ ദിവസത്തെ എൻട്രി തുറന്നിരിക്കുന്നു",
            windowLabelMl: rangeLabel,
          };
        }
        const nowMin = nowDt.getHours() * 60 + nowDt.getMinutes();
        const inWindow =
          sMin <= eMin
            ? nowMin >= sMin && nowMin <= eMin
            : nowMin >= sMin || nowMin <= eMin;
        if (!inWindow) {
          return {
            cadence,
            bucket,
            isOpen: false,
            status: "outside_daily_time",
            startDate: effectiveStart,
            endDate: effectiveEnd,
            reasonMl: `ദിവസേന ${rangeLabel} സമയത്ത് മാത്രമേ ഈ ചോദ്യം രേഖപ്പെടുത്താൻ കഴിയൂ.`,
            windowLabelMl: rangeLabel,
          };
        }
        return {
          cadence,
          bucket,
          isOpen: true,
          status: "open",
          targetCountdown: resolvedEndBoundary,
          startDate: resolvedStartBoundary,
          endDate: resolvedEndBoundary,
          reasonMl: `ദിവസേന ${rangeLabel} വരെ തുറന്നിരിക്കുന്നു`,
          windowLabelMl: rangeLabel,
        };
      }
    }
  }

  if (bucket === "weekly") {
    const hasConfiguredWeekly = Boolean(
      shiftedDateOverrideWin ||
        sched?.parentWeeklyWindow ||
        sched?.teacherWeeklyWindow ||
        sched?.weeklyStartDay !== undefined ||
        sched?.weeklyEndDay !== undefined ||
        sched?.weekOverrides?.[currentWeekKey]?.[effSide]
    );

    if (hasConfiguredWeekly) {
      const effWin = shiftedDateOverrideWin || resolveWeekEffectiveWindow(cycle, currentWeekKey, effSide);
      const windowLabel = formatWeeklyWindowSummaryMl(effWin);
      if (isBackdated) {
        if (effSide === "teacher") {
          return {
            cadence,
            bucket,
            isOpen: true,
            status: "open",
            startDate: effectiveStart,
            endDate: effectiveEnd,
            reasonMl: `ആഴ്ച എൻട്രി തുറന്നിരിക്കുന്നു (${currentWeekKey})`,
            windowLabelMl: windowLabel,
          };
        }
        const dayOnlyWin: ResolvedWeeklyWindow = {
          ...effWin,
          startTime: undefined,
          endTime: undefined,
        };
        const matchesDayWindow = checkWeeklyWindowOpen(nowDt, todayYmd, dayOnlyWin);
        if (!matchesDayWindow) {
          return {
            cadence,
            bucket,
            isOpen: false,
            status: "outside_weekly_days",
            startDate: effectiveStart,
            endDate: effectiveEnd,
            reasonMl:
              effSide === "parent"
                ? `രക്ഷിതാവിന് ${windowLabel} ദിവസങ്ങളിലാണ് ഈ ചോദ്യം ബാധകം.`
                : `രക്ഷിതാവിന് ആഴ്ചതോറും ${windowLabel} ദിവസങ്ങളിലാണ് Weekly ചോദ്യങ്ങൾ ബാധകം.`,
            windowLabelMl: windowLabel,
          };
        }
        return {
          cadence,
          bucket,
          isOpen: true,
          status: "open",
          startDate: resolvedStartBoundary,
          endDate: resolvedEndBoundary,
          reasonMl: `തുറന്ന സമയം: ${windowLabel}`,
          windowLabelMl: windowLabel,
        };
      }
      const isOpenNow = checkWeeklyWindowOpen(nowDt, todayYmd, effWin);

      if (!isOpenNow) {
        return {
          cadence,
          bucket,
          isOpen: false,
          status: "outside_weekly_days",
          startDate: effectiveStart,
          endDate: effectiveEnd,
          reasonMl:
            effSide === "parent"
              ? `രക്ഷിതാവിന് ${windowLabel} സമയത്ത് മാത്രമേ ഈ ചോദ്യം തുറക്കൂ.`
              : `${effSide === "teacher" ? "ഉസ്താദിന്" : "രക്ഷിതാവിന്"} ആഴ്ചതോറും ${windowLabel} സമയത്ത് മാത്രമേ Weekly ചോദ്യങ്ങൾ തുറക്കൂ.`,
          windowLabelMl: windowLabel,
        };
      }

      return {
        cadence,
        bucket,
        isOpen: true,
        status: "open",
        targetCountdown: resolvedEndBoundary,
        startDate: resolvedStartBoundary,
        endDate: resolvedEndBoundary,
        reasonMl: `തുറന്ന സമയം: ${windowLabel}`,
        windowLabelMl: windowLabel,
      };
    }
  }

  if (isCustomIntervalBucket(bucket)) {
    const resolvedSlot = resolveActiveSlotForBucket(cycle, bucket, nowMs);
    if (resolvedSlot.isSkipped) {
      return {
        cadence,
        bucket,
        activeSlot: resolvedSlot.slot,
        isOpen: false,
        status: "skipped",
        startDate: effectiveStart,
        endDate: effectiveEnd,
        reasonMl: `${resolvedSlot.slot?.labelMl || shortMl} ഒഴിവാക്കിയിരിക്കുന്നു (Skipped Slot).`,
        windowLabelMl: "ഒഴിവാക്കിയ സ്ലോട്ട്",
      };
    }
    if (!resolvedSlot.slot) {
      return {
        cadence,
        bucket,
        activeSlot: null,
        isOpen: false,
        status: "outside_weekly_days",
        startDate: effectiveStart,
        endDate: effectiveEnd,
        reasonMl:
          effSide === "parent"
            ? `${isBackdated ? "ഈ തീയതി" : "ഇന്ന്"} ഈ ചോദ്യത്തിന്റെ സജീവ തീയതികളിൽ പെടുന്നില്ല.`
            : `${isBackdated ? "ഈ തീയതി" : "ഇന്ന്"} ${shortMl} വിഭാഗത്തിന് സജീവ സ്ലോട്ട് തീയതികളിൽ പെടുന്നില്ല.`,
        windowLabelMl: "തീയതിക്ക് പുറത്ത്",
      };
    }
    const slot = resolvedSlot.slot;
    if (slot.startTime && slot.endTime && !isBackdated) {
      const slotWin: ResolvedWeeklyWindow = {
        startYmd: slot.startYmd,
        endYmd: slot.endYmd,
        startDay: 0,
        endDay: 6,
        startTime: slot.startTime,
        endTime: slot.endTime,
        isCustom: true,
      };
      const isOpenNow = checkWeeklyWindowOpen(nowDt, todayYmd, slotWin);
      const timeRange = `${format12HourTime(slot.startTime)} – ${format12HourTime(slot.endTime)}`;
      if (!isOpenNow) {
        return {
          cadence,
          bucket,
          activeSlot: slot,
          isOpen: false,
          status: "outside_weekly_days",
          startDate: slot.startYmd,
          endDate: slot.endYmd,
          reasonMl: `${slot.labelMl} (${slot.rangeLabel}) · ${timeRange} സമയത്ത് മാത്രമേ തുറക്കൂ.`,
          windowLabelMl: `${slot.labelMl} · ${timeRange}`,
        };
      }
      return {
        cadence,
        bucket,
        activeSlot: slot,
        isOpen: true,
        status: "open",
        targetCountdown: slot.endYmd,
        startDate: slot.startYmd,
        endDate: slot.endYmd,
        reasonMl: `${slot.labelMl} (${slot.rangeLabel} · ${timeRange}) തുറന്നിരിക്കുന്നു`,
        windowLabelMl: `${slot.labelMl} · ${slot.rangeLabel}`,
      };
    }
    return {
      cadence,
      bucket,
      activeSlot: slot,
      isOpen: true,
      status: "open",
      targetCountdown: slot.endYmd,
      startDate: slot.startYmd,
      endDate: slot.endYmd,
      reasonMl: `${slot.labelMl} (${slot.rangeLabel}) തുറന്നിരിക്കുന്നു`,
      windowLabelMl: `${slot.labelMl} · ${slot.rangeLabel}`,
    };
  }

  return {
    cadence,
    bucket,
    isOpen: true,
    status: "open",
    targetCountdown: resolvedEndBoundary,
    startDate: resolvedStartBoundary,
    endDate: resolvedEndBoundary,
    reasonMl:
      specialWin?.startAt || specialWin?.endAt
        ? `പ്രത്യേക സമയം (${formatBoundaryDateTimeShortMl(specialWin.startAt) || "തുടക്കം"} – ${formatBoundaryDateTimeShortMl(specialWin.endAt) || "അവസാനം"})`
        : "നിലവിൽ തുറന്നിരിക്കുന്നു",
    windowLabelMl: specialWin?.endAt
      ? `${formatBoundaryDateTimeShortMl(specialWin.endAt)} വരെ`
      : resolvedEndBoundary
        ? "സജീവം"
        : "പരിധിയില്ല",
  };
}

export function resolveActiveWeeklyPeriodKey(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  side: "parent" | "teacher",
  nowMs: number = Date.now()
): string {
  const dt = getIstWallDate(nowMs);
  const todayYmd = getLocalPeriodKey("daily", dt);
  const sched = cycle?.cadenceSchedules?.weekly;
  if (sched?.weekOverrides) {
    const skippedSet = new Set(sched.skippedWeeks || []);
    for (const [wkKey, roleMap] of Object.entries(sched.weekOverrides)) {
      if (skippedSet.has(wkKey)) continue;
      const ov = roleMap?.[side];
      if (ov?.startYmd && ov?.endYmd) {
        const sYmd = ov.startYmd <= ov.endYmd ? ov.startYmd : ov.endYmd;
        const eYmd = ov.startYmd <= ov.endYmd ? ov.endYmd : ov.startYmd;
        if (todayYmd >= sYmd && todayYmd <= eYmd) {
          return wkKey;
        }
      }
    }
  }
  return getLocalPeriodKey("weekly", dt);
}

export function isQuestionSubmittedInActivePeriod(
  rec: Partial<StudentTarbiyahRecord> | null | undefined,
  side: "parent" | "teacher",
  q: TarbiyahQuestion,
  nowMs: number = Date.now(),
  cycle?: Partial<TarbiyahCycle> | null,
  targetPeriodKeyOverride?: string
): boolean {
  if (!rec || !q) return false;
  const bucket = getQuestionCadenceBucket(q);
  if (isPeriodicBucket(bucket)) {
    const cleanOverride = typeof targetPeriodKeyOverride === "string" ? targetPeriodKeyOverride.trim() : "";
    const pk =
      cleanOverride && doesPeriodKeyMatchBucket(bucket, cleanOverride)
        ? cleanOverride
        : resolveActivePeriodKeyForQuestion(cycle, q, side, nowMs);
    return Boolean(rec.periodLogs?.[side]?.[pk]?.[q.id]);
  }
  const scores = side === "parent" ? rec.parentScores : rec.teacherScores;
  return typeof scores?.[q.id] === "number" && !Number.isNaN(scores[q.id]);
}

export interface PartitionedQuestionItem {
  q: TarbiyahQuestion;
  cad: TarbiyahQuestionCadence;
  bucket: TarbiyahCadenceBucketKey;
  avail: TarbiyahCadenceAvailability;
  submittedCurrent: boolean;
}

export function evaluateTarbiyahQuestionAvailability(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  question: Partial<TarbiyahQuestion>,
  side: "parent" | "teacher",
  nowMs: number = Date.now(),
  options?: TarbiyahAvailabilityEvalOptions
): TarbiyahCadenceAvailability {
  const bucket = getQuestionCadenceBucket(question);
  return evaluateTarbiyahCadenceAvailability(cycle, bucket, nowMs, side, question, options);
}

export function partitionQuestionsByPendingPriority(
  questions: TarbiyahQuestion[],
  rec: Partial<StudentTarbiyahRecord> | null | undefined,
  side: "parent" | "teacher",
  cycle: Partial<TarbiyahCycle> | null | undefined,
  nowMs: number = Date.now(),
  options?: TarbiyahAvailabilityEvalOptions
): {
  pendingPriority: PartitionedQuestionItem[];
  completedCurrent: PartitionedQuestionItem[];
  fixedOpen: PartitionedQuestionItem[];
  lockedOrClosed: PartitionedQuestionItem[];
} {
  const ordered = sortQuestionsPinnedFirst(
    (questions || []).filter((q) => {
      if (!q || q.enabled === false) return false;
      return q.target === "both" || q.target === side;
    })
  );

  const pendingPriority: PartitionedQuestionItem[] = [];
  const completedCurrent: PartitionedQuestionItem[] = [];
  const fixedOpen: PartitionedQuestionItem[] = [];
  const lockedOrClosed: PartitionedQuestionItem[] = [];

  ordered.forEach((q) => {
    const cad = getQuestionCadence(q);
    const bucket = getQuestionCadenceBucket(q);
    const avail = evaluateTarbiyahQuestionAvailability(cycle, q, side, nowMs, options);
    const submittedCurrent = isQuestionSubmittedInActivePeriod(
      rec,
      side,
      q,
      nowMs,
      cycle,
      options?.targetPeriodKeyOverride
    );
    const item: PartitionedQuestionItem = { q, cad, bucket, avail, submittedCurrent };

    if (!avail.isOpen) {
      if (avail.status !== "skipped") {
        lockedOrClosed.push(item);
      }
    } else {
      fixedOpen.push(item);
      if (!submittedCurrent) {
        pendingPriority.push(item);
      } else {
        completedCurrent.push(item);
      }
    }
  });

  return { pendingPriority, completedCurrent, fixedOpen, lockedOrClosed };
}

export function hasPendingQuestionsInActivePeriod(
  questions: TarbiyahQuestion[] | undefined | null,
  rec: Partial<StudentTarbiyahRecord> | null | undefined,
  side: "parent" | "teacher",
  cycle: Partial<TarbiyahCycle> | null | undefined,
  nowMs: number = Date.now(),
  options?: TarbiyahAvailabilityEvalOptions
): {
  hasPending: boolean;
  pendingCount: number;
  openQuestionCount: number;
  pendingByCadence: Record<string, number>;
} {
  const { pendingPriority, completedCurrent } = partitionQuestionsByPendingPriority(
    questions || [],
    rec,
    side,
    cycle,
    nowMs,
    options
  );
  const pendingByCadence: Record<string, number> = {
    daily: 0,
    weekly: 0,
    term: 0,
  };
  pendingPriority.forEach((p) => {
    pendingByCadence[p.bucket] = (pendingByCadence[p.bucket] || 0) + 1;
    if (p.cad !== p.bucket) {
      pendingByCadence[p.cad] = (pendingByCadence[p.cad] || 0) + 1;
    }
  });
  return {
    hasPending: pendingPriority.length > 0,
    pendingCount: pendingPriority.length,
    openQuestionCount: pendingPriority.length + completedCurrent.length,
    pendingByCadence,
  };
}

export interface SideActivePeriodCompletionEval {
  isDone: boolean;
  hasAnyProgress: boolean;
  hasPartialOtherPending: boolean;
  openBuckets: TarbiyahCadenceBucketKey[];
  completedBuckets: TarbiyahCadenceBucketKey[];
  pendingBuckets: TarbiyahCadenceBucketKey[];
  pendingCount: number;
  openQuestionCount: number;
}

export function evaluateSideActivePeriodCompletion(
  questions: TarbiyahQuestion[] | undefined | null,
  rec: Partial<StudentTarbiyahRecord> | null | undefined,
  side: "parent" | "teacher",
  cycle: Partial<TarbiyahCycle> | null | undefined,
  nowMs: number = Date.now(),
  options?: TarbiyahAvailabilityEvalOptions
): SideActivePeriodCompletionEval {
  const sideQs = (questions || []).filter(
    (q) => q && q.enabled !== false && (q.target === "both" || q.target === side)
  );
  const openBuckets: TarbiyahCadenceBucketKey[] = [];
  const completedBuckets: TarbiyahCadenceBucketKey[] = [];
  const pendingBuckets: TarbiyahCadenceBucketKey[] = [];
  let pendingCount = 0;
  let openQuestionCount = 0;

  ALL_TARBIYAH_CADENCE_BUCKETS.forEach((bucket) => {
    const bucketQs = sideQs.filter((q) => getQuestionCadenceBucket(q) === bucket);
    if (bucketQs.length === 0) return;
    const part = partitionQuestionsByPendingPriority(bucketQs, rec, side, cycle, nowMs, options);
    if (part.fixedOpen.length === 0) return;
    openBuckets.push(bucket);
    openQuestionCount += part.fixedOpen.length;
    if (part.pendingPriority.length === 0 && part.completedCurrent.length > 0) {
      completedBuckets.push(bucket);
    } else {
      pendingBuckets.push(bucket);
      pendingCount += part.pendingPriority.length;
    }
  });

  const hasLegacyParentDone = Boolean(
    rec?.parentVerified ||
      (rec?.parentScores && Object.keys(rec.parentScores).length > 0) ||
      (rec?.periodLogs?.parent && Object.keys(rec.periodLogs.parent).length > 0)
  );
  const hasLegacyTeacherDone = Boolean(
    rec?.teacherEvaluatedAt ||
      (rec?.teacherScores && Object.keys(rec.teacherScores).length > 0) ||
      (rec?.periodLogs?.teacher && Object.keys(rec.periodLogs.teacher).length > 0)
  );

  let isDone = false;
  if (openBuckets.length === 0) {
    isDone = side === "parent" ? hasLegacyParentDone : hasLegacyTeacherDone;
  } else {
    const periodicOpen = openBuckets.filter((b) => b !== "term");
    if (periodicOpen.length > 0) {
      isDone = periodicOpen.every((b) => completedBuckets.includes(b));
    } else {
      isDone = openBuckets.every((b) => completedBuckets.includes(b));
    }
  }

  const hasAnyProgress =
    completedBuckets.length > 0 ||
    (side === "parent" ? hasLegacyParentDone : hasLegacyTeacherDone);
  const hasPartialOtherPending = isDone && pendingBuckets.length > 0;

  return {
    isDone,
    hasAnyProgress,
    hasPartialOtherPending,
    openBuckets,
    completedBuckets,
    pendingBuckets,
    pendingCount,
    openQuestionCount,
  };
}

export interface ParentCategoryLockEval {
  cadence: TarbiyahQuestionCadence;
  bucket: TarbiyahCadenceBucketKey;
  questions: TarbiyahQuestion[];
  pendingPriority: PartitionedQuestionItem[];
  completedCurrent: PartitionedQuestionItem[];
  fixedOpen: PartitionedQuestionItem[];
  lockedOrClosed: PartitionedQuestionItem[];
  isSubmittedForPeriod: boolean;
  isCategoryLocked: boolean;
  hasPostSubmitUnlock: boolean;
  unlockedTargetPeriodKey?: string;
  allowPreDeadlineEdit: boolean;
  lastSubmittedAt?: string;
}

export function evaluateParentCategorySubmitLock(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  questions: TarbiyahQuestion[] | undefined | null,
  rec: Partial<StudentTarbiyahRecord> | null | undefined,
  studentId: string,
  cadenceOrBucket: TarbiyahQuestionCadence | TarbiyahCadenceBucketKey,
  nowMs: number = Date.now(),
  isWindowLocked: boolean = false,
  targetPeriodKeyOverride?: string
): ParentCategoryLockEval {
  const bucket = coerceToBucketKey(cadenceOrBucket);
  const { cadence } = bucketToQuestionCadenceFields(bucket);
  const catQuestions = sortQuestionsPinnedFirst(
    (questions || []).filter(
      (q) =>
        q &&
        q.enabled !== false &&
        (q.target === "parent" || q.target === "both") &&
        getQuestionCadenceBucket(q) === bucket
    )
  );

  const todayYmd = getLocalPeriodKey("daily", getIstWallDate(nowMs));
  const cleanOverride = typeof targetPeriodKeyOverride === "string" ? targetPeriodKeyOverride.trim() : "";
  const isBackdatedDaily = Boolean(
    cleanOverride &&
      doesPeriodKeyMatchBucket(bucket, cleanOverride) &&
      /^\d{4}-\d{2}-\d{2}$/.test(cleanOverride) &&
      cleanOverride < todayYmd
  );
  const evalMs = isBackdatedDaily ? ymdToMiddayIstMs(cleanOverride, nowMs) : nowMs;
  const evalOptions: TarbiyahAvailabilityEvalOptions | undefined = isBackdatedDaily
    ? { backdatedBypassTimeWindow: true, targetPeriodKeyOverride: cleanOverride }
    : cleanOverride && doesPeriodKeyMatchBucket(bucket, cleanOverride)
    ? { targetPeriodKeyOverride: cleanOverride }
    : undefined;

  const { pendingPriority, completedCurrent, fixedOpen, lockedOrClosed } =
    partitionQuestionsByPendingPriority(catQuestions, rec, "parent", cycle, evalMs, evalOptions);

  let lastSubmittedAt: string | undefined;
  let maxSubMs = NaN;

  if (isPeriodicBucket(bucket)) {
    const pk =
      cleanOverride && doesPeriodKeyMatchBucket(bucket, cleanOverride)
        ? cleanOverride
        : resolveActivePeriodKeyForQuestion(cycle, bucket, "parent", evalMs);
    const periodMap = rec?.periodLogs?.parent?.[pk] || {};
    catQuestions.forEach((q) => {
      const entry = periodMap[q.id];
      if (!entry) return;
      const tsStr = entry.updatedAt || rec?.parentEvaluatedAt;
      const ts = tsStr ? Date.parse(tsStr) : NaN;
      if (!Number.isNaN(ts) && (Number.isNaN(maxSubMs) || ts > maxSubMs)) {
        maxSubMs = ts;
        lastSubmittedAt = tsStr;
      }
    });
    if (!lastSubmittedAt && completedCurrent.length > 0 && rec?.parentEvaluatedAt) {
      lastSubmittedAt = rec.parentEvaluatedAt;
      maxSubMs = Date.parse(rec.parentEvaluatedAt);
    }
  } else {
    const fallbackTermTs =
      rec?.parentVerified && catQuestions.some((q) => typeof rec?.parentScores?.[q.id] === "number")
        ? rec?.parentEvaluatedAt
        : undefined;
    lastSubmittedAt = rec?.termEvaluatedAt || fallbackTermTs;
    maxSubMs = lastSubmittedAt ? Date.parse(lastSubmittedAt) : NaN;
  }

  const isSubmittedForPeriod =
    bucket === "term"
      ? Boolean(
          rec?.termEvaluatedAt ||
            (fixedOpen.length > 0 && pendingPriority.length === 0) ||
            (rec?.parentVerified && catQuestions.some((q) => typeof rec?.parentScores?.[q.id] === "number"))
        )
      : fixedOpen.length > 0 && pendingPriority.length === 0;

  const studentOv = cycle?.unlockedParentStudentIds?.[studentId] as
    | { unlockedAt?: string; unlockedUntil?: string; extendedUntil?: string; targetPeriodKey?: string }
    | undefined;
  const ovUntil = studentOv?.unlockedUntil || studentOv?.extendedUntil;
  const ovUntilMs = ovUntil ? parseBoundaryMs(ovUntil, true) : null;
  const isOvActive = Boolean(studentOv?.unlockedAt && (ovUntilMs === null || nowMs <= ovUntilMs));
  const unlockedAtMs = studentOv?.unlockedAt ? Date.parse(studentOv.unlockedAt) : NaN;
  const rawTargetPk = typeof studentOv?.targetPeriodKey === "string" ? studentOv.targetPeriodKey.trim() : "";
  const matchesBucketTargetPk =
    !rawTargetPk ||
    (bucket === "term" ? rawTargetPk === "term" : doesPeriodKeyMatchBucket(bucket, rawTargetPk));

  let targetSubMs = maxSubMs;
  const inspectPk = cleanOverride && doesPeriodKeyMatchBucket(bucket, cleanOverride) ? cleanOverride : rawTargetPk;
  if (inspectPk && doesPeriodKeyMatchBucket(bucket, inspectPk)) {
    if (inspectPk === "term") {
      targetSubMs = rec?.termEvaluatedAt ? Date.parse(rec.termEvaluatedAt) : NaN;
    } else {
      let latestTargetTs = NaN;
      const targetPeriodMap = rec?.periodLogs?.parent?.[inspectPk] || {};
      catQuestions.forEach((q) => {
        const ent = targetPeriodMap[q.id];
        const ts = ent?.updatedAt ? Date.parse(ent.updatedAt) : NaN;
        if (!Number.isNaN(ts) && (Number.isNaN(latestTargetTs) || ts > latestTargetTs)) {
          latestTargetTs = ts;
        }
      });
      targetSubMs = latestTargetTs;
    }
  }

  const matchesOverrideTarget = !cleanOverride || !rawTargetPk || rawTargetPk === cleanOverride;
  const hasPostSubmitUnlock = Boolean(
    isOvActive &&
      matchesBucketTargetPk &&
      matchesOverrideTarget &&
      !Number.isNaN(unlockedAtMs) &&
      (Number.isNaN(targetSubMs) || unlockedAtMs > targetSubMs)
  );

  // For past daily dates, only allow missed/unsubmitted entry (or explicitly unlocked dates).
  // Multi-day / non-daily questions stay editable until their active window/deadline closes.
  const allowPreDeadlineEdit =
    !isBackdatedDaily &&
    !isWindowLocked &&
    (bucket !== "daily" || Boolean(cycle?.allowParentEditBeforeDeadline));
  const isCategoryLocked = Boolean(
    isSubmittedForPeriod && !hasPostSubmitUnlock && !allowPreDeadlineEdit
  );

  return {
    cadence,
    bucket,
    questions: catQuestions,
    pendingPriority,
    completedCurrent,
    fixedOpen,
    lockedOrClosed,
    isSubmittedForPeriod,
    isCategoryLocked,
    hasPostSubmitUnlock,
    unlockedTargetPeriodKey: hasPostSubmitUnlock && rawTargetPk && matchesBucketTargetPk ? rawTargetPk : undefined,
    allowPreDeadlineEdit,
    lastSubmittedAt,
  };
}

export interface PeriodHistoryEntry {
  periodKey: string;
  labelMl: string;
  cadence: TarbiyahCadenceBucketKey;
  status: "submitted" | "skipped" | "locked_missed";
  earnedPoints: number;
  itemCount: number;
}

export function buildPeriodHistoryTimeline(
  rec: Partial<StudentTarbiyahRecord> | null | undefined,
  side: "parent" | "teacher",
  cycle: Partial<TarbiyahCycle> | null | undefined,
  limit: number = 14,
  nowMs: number = Date.now()
): PeriodHistoryEntry[] {
  const logs = rec?.periodLogs?.[side] || {};
  const skippedDates = new Set(cycle?.cadenceSchedules?.daily?.skippedDates || []);
  const skippedWeeks = new Set(cycle?.cadenceSchedules?.weekly?.skippedWeeks || []);
  const nowDt = getIstWallDate(nowMs);
  const todayKey = getLocalPeriodKey("daily", nowDt);
  const thisWeekKey = cycle ? resolveActiveWeeklyPeriodKey(cycle, side, nowMs) : getLocalPeriodKey("weekly", nowDt);

  const activeCustomKeys = new Set<string>();
  ALL_TARBIYAH_CADENCE_BUCKETS.forEach((b) => {
    if (isCustomIntervalBucket(b)) {
      const res = resolveActiveSlotForBucket(cycle, b, nowMs);
      if (res.slotKey) activeCustomKeys.add(res.slotKey);
    }
  });

  const entries: PeriodHistoryEntry[] = [];
  const seenKeys = new Set<string>();

  Object.entries(logs).forEach(([pk, qMap]) => {
    const bucket = resolvePeriodKeyBucket(pk);
    if (!bucket || bucket === "term") return;
    if (pk === todayKey || pk === thisWeekKey || activeCustomKeys.has(pk)) return;
    seenKeys.add(pk);
    const vals = Object.values(qMap || {});
    const earned = vals.reduce((s, e) => s + (Number(e?.score) || 0) + (Number(e?.bonusScore) || 0), 0);
    const isSkipped =
      bucket === "daily"
        ? skippedDates.has(pk)
        : bucket === "weekly"
        ? skippedWeeks.has(pk)
        : Boolean(cycle?.cadenceSchedules?.[bucket]?.skippedSlots?.includes(pk));

    entries.push({
      periodKey: pk,
      labelMl: formatPeriodKeyMl(pk, cycle),
      cadence: bucket,
      status: isSkipped ? "skipped" : "submitted",
      earnedPoints: earned,
      itemCount: vals.length,
    });
  });

  skippedDates.forEach((dk) => {
    if (dk < todayKey && !seenKeys.has(dk)) {
      seenKeys.add(dk);
      entries.push({
        periodKey: dk,
        labelMl: formatPeriodKeyMl(dk, cycle),
        cadence: "daily",
        status: "skipped",
        earnedPoints: 0,
        itemCount: 0,
      });
    }
  });

  skippedWeeks.forEach((wk) => {
    if (wk < thisWeekKey && !seenKeys.has(wk)) {
      seenKeys.add(wk);
      entries.push({
        periodKey: wk,
        labelMl: formatPeriodKeyMl(wk, cycle),
        cadence: "weekly",
        status: "skipped",
        earnedPoints: 0,
        itemCount: 0,
      });
    }
  });

  ALL_TARBIYAH_CADENCE_BUCKETS.forEach((b) => {
    if (!isCustomIntervalBucket(b)) return;
    const skipped = cycle?.cadenceSchedules?.[b]?.skippedSlots || [];
    if (skipped.length === 0) return;
    const slots = enumerateBucketIntervalSlots(cycle, b);
    slots.forEach((s) => {
      if (skipped.includes(s.slotKey) && s.endYmd < todayKey && !seenKeys.has(s.slotKey)) {
        seenKeys.add(s.slotKey);
        entries.push({
          periodKey: s.slotKey,
          labelMl: s.labelMl,
          cadence: b,
          status: "skipped",
          earnedPoints: 0,
          itemCount: 0,
        });
      }
    });
  });

  return entries
    .sort((a, b) => b.periodKey.localeCompare(a.periodKey))
    .slice(0, limit);
}

export function summarizeCycleQuestionCadences(questions?: TarbiyahQuestion[] | null): {
  daily: number;
  weekly: number;
  custom: number;
  term: number;
  total: number;
  parentCount: number;
  teacherCount: number;
  byBucket: Partial<Record<TarbiyahCadenceBucketKey, number>>;
} {
  const active = (Array.isArray(questions) ? questions : []).filter((q) => q && q.enabled !== false);
  let daily = 0;
  let weekly = 0;
  let custom = 0;
  let term = 0;
  let parentCount = 0;
  let teacherCount = 0;
  const byBucket: Partial<Record<TarbiyahCadenceBucketKey, number>> = {};

  active.forEach((q) => {
    const bucket = getQuestionCadenceBucket(q);
    byBucket[bucket] = (byBucket[bucket] || 0) + 1;
    if (bucket === "daily") daily++;
    else if (bucket === "weekly") weekly++;
    else if (bucket === "term") term++;
    else custom++;
    if (q.target === "parent" || q.target === "both") parentCount++;
    if (q.target === "teacher" || q.target === "both") teacherCount++;
  });
  return {
    daily,
    weekly,
    custom,
    term,
    total: active.length,
    parentCount,
    teacherCount,
    byBucket,
  };
}

export interface TarbiyahUpcomingSlotInfo {
  key: string;
  cadence: TarbiyahQuestionCadence | TarbiyahCadenceBucketKey | "cycle";
  targetIso: string;
  titleMl: string;
  subtitleMl: string;
  instructionMl: string;
  isPostSubmitNext: boolean;
}

export interface TarbiyahHomeCycleEvaluation {
  isOpenNow: boolean;
  openPendingCount: number;
  openCadences: TarbiyahCadenceBucketKey[];
  submittedCadences: TarbiyahCadenceBucketKey[];
  hasUnlockedEdit: boolean;
  upcomingSlots: TarbiyahUpcomingSlotInfo[];
}

export function computeTarbiyahHomePrioritySummary(
  cycle: (Partial<TarbiyahCycle> & {
    parentDeadline?: string;
    rawParentDeadline?: string;
    parentStartDate?: string;
    isParentWindowOpen?: boolean;
    hasPostSubmitUnlock?: boolean;
  }) | null | undefined,
  rec: Partial<StudentTarbiyahRecord> | null | undefined,
  studentId: string,
  nowMs: number = Date.now()
): TarbiyahHomeCycleEvaluation {
  const empty: TarbiyahHomeCycleEvaluation = {
    isOpenNow: false,
    openPendingCount: 0,
    openCadences: [],
    submittedCadences: [],
    hasUnlockedEdit: false,
    upcomingSlots: [],
  };
  if (!cycle) return empty;

  const parentQs = sortQuestionsPinnedFirst(
    (cycle.questions || []).filter(
      (q) => q && q.enabled !== false && (q.target === "parent" || q.target === "both")
    )
  );
  if (parentQs.length === 0) return empty;

  const cycleStartTarget = cycle.parentStartDate || cycle.startDate;
  const cycleEndTarget = cycle.parentDeadline || cycle.rawParentDeadline || cycle.endDate;
  const cycleStartMs = parseBoundaryMs(cycleStartTarget, false);
  const cycleEndMs = parseBoundaryMs(cycleEndTarget, true);

  if (cycleEndMs !== null && nowMs > cycleEndMs) {
    return empty;
  }

  if (cycleStartMs !== null && nowMs < cycleStartMs) {
    return {
      isOpenNow: false,
      openPendingCount: 0,
      openCadences: [],
      submittedCadences: [],
      hasUnlockedEdit: false,
      upcomingSlots: [
        {
          key: `${cycle.id || "cycle"}:upcoming`,
          cadence: "cycle",
          targetIso: new Date(cycleStartMs).toISOString(),
          titleMl: "വരാനിരിക്കുന്ന തർബിയ്യത്ത് പ്രോഗ്രാം",
          subtitleMl: cycle.title || `${cycle.cycleNumber || 1}-ാം ഘട്ടം`,
          instructionMl: "ഈ സമയം തുറന്ന ഉടൻ വീണ്ടും ഈ പേജിൽ വന്ന് തർബിയ്യത്ത് എൻട്രി ചെയ്യുക.",
          isPostSubmitNext: false,
        },
      ],
    };
  }

  const isWindowClosed = cycle.isParentWindowOpen === false;
  const presentBuckets = ALL_TARBIYAH_CADENCE_BUCKETS.filter((b) =>
    parentQs.some((q) => getQuestionCadenceBucket(q) === b)
  );
  const openCadences: TarbiyahCadenceBucketKey[] = [];
  const submittedCadences: TarbiyahCadenceBucketKey[] = [];
  let openPendingCount = 0;
  let hasUnlockedEdit = Boolean(cycle.hasPostSubmitUnlock);
  const upcomingSlots: TarbiyahUpcomingSlotInfo[] = [];

  presentBuckets.forEach((bucket) => {
    const catQs = parentQs.filter((q) => getQuestionCadenceBucket(q) === bucket);
    if (catQs.length === 0) return;

    const catEval = evaluateParentCategorySubmitLock(
      cycle as Partial<TarbiyahCycle>,
      parentQs,
      rec,
      studentId,
      bucket,
      nowMs,
      isWindowClosed
    );

    if (catEval.hasPostSubmitUnlock) hasUnlockedEdit = true;
    const isSubmittedNow = Boolean(catEval.isSubmittedForPeriod && !catEval.hasPostSubmitUnlock);
    if (isSubmittedNow) {
      submittedCadences.push(bucket);
    }

    const isOpenForAction =
      !isWindowClosed &&
      catEval.fixedOpen.length > 0 &&
      (!catEval.isSubmittedForPeriod || catEval.hasPostSubmitUnlock || catEval.allowPreDeadlineEdit);

    if (isOpenForAction && !isSubmittedNow) {
      openCadences.push(bucket);
      openPendingCount += catEval.pendingPriority.length > 0 ? catEval.pendingPriority.length : catEval.fixedOpen.length;
    }

    if (!isOpenForAction || isSubmittedNow) {
      const nextOpen = resolveParentCadenceNextOpening(
        cycle,
        bucket,
        parentQs,
        rec,
        studentId,
        nowMs
      );
      if (nextOpen) {
        upcomingSlots.push(nextOpen);
      }
    }
  });

  return {
    isOpenNow: openCadences.length > 0,
    openPendingCount,
    openCadences,
    submittedCadences,
    hasUnlockedEdit,
    upcomingSlots,
  };
}

export function resolveParentCadenceNextOpening(
  cycle: (Partial<TarbiyahCycle> & {
    parentDeadline?: string;
    rawParentDeadline?: string;
    parentStartDate?: string;
    isParentWindowOpen?: boolean;
    hasPostSubmitUnlock?: boolean;
  }) | null | undefined,
  bucket: TarbiyahCadenceBucketKey,
  parentQuestions: TarbiyahQuestion[],
  rec: Partial<StudentTarbiyahRecord> | null | undefined,
  studentId: string,
  nowMs: number = Date.now()
): TarbiyahUpcomingSlotInfo | null {
  if (!cycle) return null;
  const sched = cycle.cadenceSchedules?.[bucket];
  if (sched && sched.enabled === false) return null;

  const cycleStartTarget = cycle.parentStartDate || cycle.startDate;
  const cycleEndTarget = cycle.parentDeadline || (cycle as any).rawParentDeadline || cycle.endDate;
  const cycleStartMs = parseBoundaryMs(cycleStartTarget, false);
  const cycleEndMs = parseBoundaryMs(cycleEndTarget, true);
  if (cycleEndMs !== null && nowMs > cycleEndMs) return null;

  const isWindowClosed = cycle.isParentWindowOpen === false;
  const catQs = (parentQuestions || []).filter(
    (q) => q && q.enabled !== false && (q.target === "parent" || q.target === "both") && getQuestionCadenceBucket(q) === bucket
  );
  if (catQs.length === 0) return null;

  const catEval = evaluateParentCategorySubmitLock(
    cycle as Partial<TarbiyahCycle>,
    parentQuestions,
    rec,
    studentId,
    bucket,
    nowMs,
    isWindowClosed
  );

  const nowIst = getIstWallDate(nowMs);
  const nowIstMin = nowIst.getHours() * 60 + nowIst.getMinutes();

  if (bucket === "daily") {
    const schedDaily = cycle.cadenceSchedules?.daily;
    const dailyStartMs = parseBoundaryMs(schedDaily?.startDate || cycleStartTarget, false);
    const dailyEndMs = parseBoundaryMs(schedDaily?.endDate || cycleEndTarget, true);
    if (dailyStartMs !== null && nowMs < dailyStartMs) {
      if (cycleEndMs === null || dailyStartMs <= cycleEndMs) {
        return {
          key: `${cycle.id || "cycle"}:daily:start`,
          cadence: "daily",
          targetIso: new Date(dailyStartMs).toISOString(),
          titleMl: "വരാനിരിക്കുന്ന തർബിയ്യത്ത് സമയം",
          subtitleMl: cycle.title || "തർബിയ്യത്ത്",
          instructionMl: "ഈ സമയം തുറന്ന ഉടൻ വീണ്ടും ഈ പേജിൽ വന്ന് തർബിയ്യത്ത് എൻട്രി ചെയ്യുക.",
          isPostSubmitNext: false,
        };
      }
    } else if (dailyEndMs === null || nowMs <= dailyEndMs) {
      const skippedSet = new Set(schedDaily?.skippedDates || []);
      const firstAvail = evaluateTarbiyahQuestionAvailability(cycle, catQs[0], "parent", nowMs);
      const isSubmittedToday = Boolean(catEval.isSubmittedForPeriod && !catEval.hasPostSubmitUnlock);

      let bestNextOpenMs: number | null = null;
      let bestDayOffset = 1;
      let bestWinLabel = "";

      catQs.forEach((q) => {
        const rw = resolveQuestionDailyWindow(cycle, q, "parent");
        const sMin = parseHHmmMinutes(rw.startTime) ?? 0;
        const qAvail = evaluateTarbiyahQuestionAvailability(cycle, q, "parent", nowMs);
        if (qAvail.isOpen && !isSubmittedToday) return;

        const startOffset =
          isSubmittedToday || qAvail.status === "skipped" || nowIstMin >= sMin ? 1 : 0;

        for (let offset = startOffset; offset <= 10; offset++) {
          const candDt = new Date(nowIst.getFullYear(), nowIst.getMonth(), nowIst.getDate() + offset);
          const candYmd = toYmd(candDt);
          if (skippedSet.has(candYmd)) continue;
          const hh = String(Math.floor(sMin / 60)).padStart(2, "0");
          const mm = String(sMin % 60).padStart(2, "0");
          const candMs = Date.parse(`${candYmd}T${hh}:${mm}:00.000+05:30`);
          if (candMs > nowMs && (dailyEndMs === null || candMs <= dailyEndMs)) {
            if (bestNextOpenMs === null || candMs < bestNextOpenMs) {
              bestNextOpenMs = candMs;
              bestDayOffset = offset;
              bestWinLabel =
                rw.startTime && rw.endTime
                  ? `${format12HourTime(rw.startTime)} – ${format12HourTime(rw.endTime)}`
                  : rw.startTime
                  ? format12HourTime(rw.startTime)
                  : "12:00 AM";
            }
            break;
          }
        }
      });

      if (bestNextOpenMs !== null) {
        const dayText =
          bestDayOffset === 0
            ? "ഇന്ന്"
            : bestDayOffset === 1
            ? "നാളെ"
            : formatYmdShortMl(toYmd(new Date(nowIst.getFullYear(), nowIst.getMonth(), nowIst.getDate() + bestDayOffset)));
        return {
          key: `${cycle.id || "cycle"}:daily:next`,
          cadence: "daily",
          targetIso: new Date(bestNextOpenMs).toISOString(),
          titleMl: isSubmittedToday
            ? "ഇന്നത്തെ എൻട്രി സമർപ്പിച്ചു — അടുത്ത സമയം"
            : bestDayOffset === 0
            ? "ഇന്ന് തുറക്കാനിരിക്കുന്ന എൻട്രി"
            : "അടുത്ത തർബിയ്യത്ത് എൻട്രി",
          subtitleMl: `${dayText}${bestWinLabel ? ` · ${bestWinLabel}` : ""}`,
          instructionMl: isSubmittedToday
            ? "ഇന്നത്തെ തർബിയ്യത്ത് വിജയകരമായി സമർപ്പിച്ചു. അടുത്ത എൻട്രി തുറക്കുന്ന ഈ സമയത്ത് വീണ്ടും ഈ പേജിൽ വന്ന് രേഖപ്പെടുത്തുക."
            : firstAvail.status === "skipped"
            ? "ഇന്ന് അവധി ദിവസമാണ്. അടുത്ത പ്രവൃത്തി ദിവസം എൻട്രി തുറക്കുമ്പോൾ വീണ്ടും ഈ പേജിൽ വന്ന് രേഖപ്പെടുത്തുക."
            : "ഈ സമയം തുറന്ന ഉടൻ വീണ്ടും ഈ പേജിൽ വന്ന് തർബിയ്യത്ത് എൻട്രി ചെയ്യുക.",
          isPostSubmitNext: isSubmittedToday,
        };
      }
    }
  }

  if (bucket === "weekly") {
    const schedWeekly = cycle.cadenceSchedules?.weekly;
    const weeklyStartMs = parseBoundaryMs(schedWeekly?.startDate || cycleStartTarget, false);
    const weeklyEndMs = parseBoundaryMs(schedWeekly?.endDate || cycleEndTarget, true);
    if (weeklyStartMs !== null && nowMs < weeklyStartMs) {
      if (cycleEndMs === null || weeklyStartMs <= cycleEndMs) {
        return {
          key: `${cycle.id || "cycle"}:weekly:start`,
          cadence: "weekly",
          targetIso: new Date(weeklyStartMs).toISOString(),
          titleMl: "വരാനിരിക്കുന്ന തർബിയ്യത്ത് എൻട്രി",
          subtitleMl: cycle.title || "തർബിയ്യത്ത്",
          instructionMl: "ഈ സമയം തുറന്ന ഉടൻ വീണ്ടും ഈ പേജിൽ വന്ന് എൻട്രി ചെയ്യുക.",
          isPostSubmitNext: false,
        };
      }
    } else if (weeklyEndMs === null || nowMs <= weeklyEndMs) {
      const skippedWeeks = new Set(schedWeekly?.skippedWeeks || []);
      const currentWeekKey = getLocalPeriodKey("weekly", nowIst);
      const isSubmittedWeek = Boolean(catEval.isSubmittedForPeriod && !catEval.hasPostSubmitUnlock);

      let nextWeeklyOpenMs: number | null = null;
      let nextWeeklyLabel = "";

      for (let dayOffset = isSubmittedWeek ? 1 : 0; dayOffset <= 21; dayOffset++) {
        const candDt = new Date(nowIst.getFullYear(), nowIst.getMonth(), nowIst.getDate() + dayOffset);
        const candYmd = toYmd(candDt);
        const candWeekKey = resolveActiveWeeklyPeriodKey(cycle as Partial<TarbiyahCycle>, "parent", candDt.getTime());
        const candIsoWeekKey = getLocalPeriodKey("weekly", candDt);
        if (isSubmittedWeek && (candWeekKey === currentWeekKey || candIsoWeekKey === currentWeekKey)) {
          continue;
        }
        if (skippedWeeks.has(candIsoWeekKey) || skippedWeeks.has(candWeekKey)) continue;

        const effWin = resolveWeekEffectiveWindow(cycle as Partial<TarbiyahCycle>, candWeekKey, "parent");
        const sMin = parseHHmmMinutes(effWin.startTime) ?? 0;

        let matchesStartDay = false;
        if (effWin.startYmd && effWin.endYmd) {
          const sYmd = effWin.startYmd <= effWin.endYmd ? effWin.startYmd : effWin.endYmd;
          const eYmd = effWin.startYmd <= effWin.endYmd ? effWin.endYmd : effWin.startYmd;
          matchesStartDay = candYmd === sYmd || (dayOffset === 0 && candYmd >= sYmd && candYmd <= eYmd);
        } else {
          const cDay = candDt.getDay();
          const inWindowDays =
            effWin.startDay <= effWin.endDay
              ? cDay >= effWin.startDay && cDay <= effWin.endDay
              : cDay >= effWin.startDay || cDay <= effWin.endDay;
          matchesStartDay = cDay === effWin.startDay || (dayOffset === 0 && inWindowDays);
        }
        if (!matchesStartDay) continue;

        const hh = String(Math.floor(sMin / 60)).padStart(2, "0");
        const mm = String(sMin % 60).padStart(2, "0");
        const candOpenMs = Date.parse(`${candYmd}T${hh}:${mm}:00.000+05:30`);
        if (candOpenMs > nowMs && (weeklyEndMs === null || candOpenMs <= weeklyEndMs)) {
          nextWeeklyOpenMs = candOpenMs;
          nextWeeklyLabel = formatWeeklyWindowSummaryMl(effWin);
          break;
        }
      }

      if (nextWeeklyOpenMs !== null) {
        return {
          key: `${cycle.id || "cycle"}:weekly:next`,
          cadence: "weekly",
          targetIso: new Date(nextWeeklyOpenMs).toISOString(),
          titleMl: isSubmittedWeek
            ? "എൻട്രി സമർപ്പിച്ചു — അടുത്ത സമയം"
            : "വരാനിരിക്കുന്ന തർബിയ്യത്ത് എൻട്രി",
          subtitleMl: nextWeeklyLabel || "നിശ്ചിത സമയം",
          instructionMl: isSubmittedWeek
            ? "എൻട്രി സമർപ്പിച്ചു. അടുത്ത സമയം തുറക്കുമ്പോൾ വീണ്ടും ഈ പേജിൽ വന്ന് രേഖപ്പെടുത്തുക."
            : "നിശ്ചിത സമയം തുറന്ന ഉടൻ വീണ്ടും ഈ പേജിൽ വന്ന് തർബിയ്യത്ത് എൻട്രി ചെയ്യുക.",
          isPostSubmitNext: isSubmittedWeek,
        };
      }
    }
  }

  if (isCustomIntervalBucket(bucket)) {
    const schedB = cycle.cadenceSchedules?.[bucket];
    const bStartMs = parseBoundaryMs(schedB?.startDate || cycleStartTarget, false);
    const bEndMs = parseBoundaryMs(schedB?.endDate || cycleEndTarget, true);
    if (bStartMs !== null && nowMs < bStartMs) {
      if (cycleEndMs === null || bStartMs <= cycleEndMs) {
        return {
          key: `${cycle.id || "cycle"}:${bucket}:start`,
          cadence: bucket,
          targetIso: new Date(bStartMs).toISOString(),
          titleMl: "വരാനിരിക്കുന്ന തർബിയ്യത്ത് എൻട്രി",
          subtitleMl: cycle.title || "തർബിയ്യത്ത്",
          instructionMl: "ഈ സമയം തുറന്ന ഉടൻ വീണ്ടും ഈ പേജിൽ വന്ന് തർബിയ്യത്ത് എൻട്രി ചെയ്യുക.",
          isPostSubmitNext: false,
        };
      }
    } else if (bEndMs === null || nowMs <= bEndMs) {
      const skippedSet = new Set(schedB?.skippedSlots || []);
      const currentSlotRes = resolveActiveSlotForBucket(cycle, bucket, nowMs);
      const isSubmittedCurr = Boolean(catEval.isSubmittedForPeriod && !catEval.hasPostSubmitUnlock);
      const allSlots = enumerateBucketIntervalSlots(cycle, bucket);

      for (const s of allSlots) {
        if (skippedSet.has(s.slotKey)) continue;
        if (isSubmittedCurr && currentSlotRes.slotKey === s.slotKey) continue;
        const sMin = parseHHmmMinutes(s.startTime) ?? 0;
        const hh = String(Math.floor(sMin / 60)).padStart(2, "0");
        const mm = String(Math.floor(sMin % 60)).padStart(2, "0");
        const candOpenMs = Date.parse(`${s.startYmd}T${hh}:${mm}:00.000+05:30`);
        if (candOpenMs > nowMs && (bEndMs === null || candOpenMs <= bEndMs)) {
          return {
            key: `${cycle.id || "cycle"}:${bucket}:${s.slotKey}`,
            cadence: bucket,
            targetIso: new Date(candOpenMs).toISOString(),
            titleMl: isSubmittedCurr
              ? "എൻട്രി സമർപ്പിച്ചു — അടുത്ത സമയം"
              : "വരാനിരിക്കുന്ന തർബിയ്യത്ത് എൻട്രി",
            subtitleMl: s.rangeLabel,
            instructionMl: isSubmittedCurr
              ? "ഈ ഘട്ടം സമർപ്പിച്ചു. അടുത്ത സമയം തുറക്കുമ്പോൾ വീണ്ടും ഈ പേജിൽ വന്ന് എൻട്രി ചെയ്യുക."
              : "ഈ സമയം തുറന്ന ഉടൻ വീണ്ടും ഈ പേജിൽ വന്ന് തർബിയ്യത്ത് എൻട്രി ചെയ്യുക.",
            isPostSubmitNext: isSubmittedCurr,
          };
        }
      }
    }
  }

  return null;
}


export function formatLocalWallIso(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${y}-${m}-${day}T${hh}:${mm}:${ss}`;
}

export interface ParentUrgentCountdownInfo {
  targetIso: string | null;
  labelMl: string;
  windowInfoMl: string;
  overallEndText?: string;
}

export function resolveParentCadenceUrgentCountdown(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  bucket: TarbiyahCadenceBucketKey,
  questionsForBucket: TarbiyahQuestion[],
  activeSlotForCat?: ProgramIntervalSlot | null,
  fallbackDeadlineText?: string,
  nowMs: number = Date.now()
): ParentUrgentCountdownInfo {
  const sched = cycle?.cadenceSchedules?.[bucket];
  const overallEndRaw = sched?.endDate || fallbackDeadlineText || cycle?.endDate;
  const overallEndMs = parseBoundaryMs(overallEndRaw, true);

  if (bucket === "daily") {
    const nowIst = getIstWallDate(nowMs);
    const todayYmd = getLocalPeriodKey("daily", nowIst);
    const tomorrowDt = new Date(nowIst.getFullYear(), nowIst.getMonth(), nowIst.getDate() + 1);
    const tomorrowYmd = toYmd(tomorrowDt);

    let bestEndMs: number | null = null;
    let bestEndLabel = "11:59 PM";

    (questionsForBucket || []).forEach((q) => {
      const rw = resolveQuestionDailyWindow(cycle, q, "parent");
      if (rw.startTime && rw.endTime) {
        const sMin = parseHHmmMinutes(rw.startTime);
        const eMin = parseHHmmMinutes(rw.endTime);
        if (sMin !== null && eMin !== null) {
          const nowMin = nowIst.getHours() * 60 + nowIst.getMinutes();
          const targetYmd = sMin > eMin && nowMin >= sMin ? tomorrowYmd : todayYmd;
          const [hhStr, mmStr] = rw.endTime.split(":");
          const candMs = Date.parse(
            `${targetYmd}T${String(Number(hhStr) || 0).padStart(2, "0")}:${String(Number(mmStr) || 0).padStart(2, "0")}:59.000+05:30`
          );
          if (!Number.isNaN(candMs) && (bestEndMs === null || (candMs > nowMs && candMs < bestEndMs))) {
            bestEndMs = candMs;
            bestEndLabel = format12HourTime(rw.endTime);
          }
        }
      }
    });

    if (bestEndMs === null) {
      const midnightMs = Date.parse(`${todayYmd}T23:59:59.000+05:30`);
      if (!Number.isNaN(midnightMs)) {
        bestEndMs = midnightMs;
        bestEndLabel = "രാത്രി 11:59";
      }
    }

    if (bestEndMs !== null && overallEndMs !== null && overallEndMs < bestEndMs) {
      bestEndMs = overallEndMs;
    }

    return {
      targetIso: bestEndMs !== null ? formatLocalWallIso(bestEndMs) : overallEndRaw || null,
      labelMl: "ഇന്നത്തെ സമയം അവസാനിക്കാൻ:",
      windowInfoMl: `ഇന്ന് ${bestEndLabel} വരെ`,
      overallEndText: overallEndRaw,
    };
  }

  if (bucket === "weekly") {
    const nowIst = getIstWallDate(nowMs);
    const weekKey = resolveActiveWeeklyPeriodKey(cycle, "parent", nowMs);
    const effWin = resolveWeekEffectiveWindow(cycle, weekKey, "parent");
    let targetYmd = effWin.endYmd;
    if (!targetYmd) {
      const weeks = enumerateProgramWeeks(sched?.startDate || cycle?.startDate, sched?.endDate || cycle?.endDate);
      const curSlot = weeks.find((w) => w.weekKey === weekKey) || {
        weekKey,
        index: 1,
        startYmd: getLocalPeriodKey("daily", nowIst),
        endYmd: getLocalPeriodKey("daily", nowIst),
        labelMl: "ആഴ്ച",
        rangeLabel: "",
      };
      targetYmd = computeDefaultWeekDatesForSlot(curSlot, effWin.startDay, effWin.endDay).endYmd;
    }
    const endTime = effWin.endTime || "23:59";
    const [hhStr, mmStr] = endTime.split(":");
    let candMs = Date.parse(
      `${targetYmd}T${String(Number(hhStr) || 23).padStart(2, "0")}:${String(Number(mmStr) || 59).padStart(2, "0")}:59.000+05:30`
    );
    if (!Number.isNaN(candMs) && overallEndMs !== null && overallEndMs < candMs) {
      candMs = overallEndMs;
    }
    return {
      targetIso: !Number.isNaN(candMs) ? formatLocalWallIso(candMs) : overallEndRaw || null,
      labelMl: "സമയം അവസാനിക്കാൻ:",
      windowInfoMl: formatWeeklyWindowSummaryMl(effWin),
      overallEndText: overallEndRaw,
    };
  }

  if (isCustomIntervalBucket(bucket) && activeSlotForCat) {
    const endTime = activeSlotForCat.endTime || "23:59";
    const [hhStr, mmStr] = endTime.split(":");
    let candMs = Date.parse(
      `${activeSlotForCat.endYmd}T${String(Number(hhStr) || 23).padStart(2, "0")}:${String(Number(mmStr) || 59).padStart(2, "0")}:59.000+05:30`
    );
    if (!Number.isNaN(candMs) && overallEndMs !== null && overallEndMs < candMs) {
      candMs = overallEndMs;
    }
    return {
      targetIso: !Number.isNaN(candMs) ? formatLocalWallIso(candMs) : overallEndRaw || null,
      labelMl: "സമയം അവസാനിക്കാൻ:",
      windowInfoMl: activeSlotForCat.rangeLabel,
      overallEndText: overallEndRaw,
    };
  }

  return {
    targetIso: overallEndRaw || null,
    labelMl: "അവസാനിക്കാൻ ബാക്കി:",
    windowInfoMl: overallEndRaw ? "അവസാന സമയം വരെ" : "",
    overallEndText: overallEndRaw,
  };
}

export function isTarbiyahQuestionMultiDayFlexible(
  qOrBucket: Partial<TarbiyahQuestion> | TarbiyahCadenceBucketKey | null | undefined
): boolean {
  if (!qOrBucket) return false;
  const bucket =
    typeof qOrBucket === "string"
      ? (qOrBucket as TarbiyahCadenceBucketKey)
      : getQuestionCadenceBucket(qOrBucket);
  return bucket !== "daily";
}

export function resolveQuestionWindowClosingMs(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  question: Partial<TarbiyahQuestion>,
  avail?: TarbiyahCadenceAvailability | null,
  side: "parent" | "teacher" = "parent",
  nowMs: number = Date.now()
): number | null {
  const bucket = getQuestionCadenceBucket(question);
  const sched = cycle?.cadenceSchedules?.[bucket];
  const overallEndRaw =
    sched?.endDate ||
    (side === "parent" ? (cycle as any)?.parentDeadline : (cycle as any)?.teacherDeadline) ||
    cycle?.endDate;
  const overallEndMs = parseBoundaryMs(overallEndRaw, true);

  let candMs: number | null = null;
  const specialWin = resolveQuestionSpecialWindow(question, side);
  if (specialWin?.endAt) {
    candMs = parseBoundaryMs(specialWin.endAt, true);
  } else if (avail?.activeSlot?.endYmd) {
    const endTime = avail.activeSlot.endTime || "23:59";
    const [hhStr, mmStr] = endTime.split(":");
    const parsed = Date.parse(
      `${avail.activeSlot.endYmd}T${String(Number(hhStr) || 23).padStart(2, "0")}:${String(
        Number(mmStr) || 59
      ).padStart(2, "0")}:59.000+05:30`
    );
    if (!Number.isNaN(parsed)) candMs = parsed;
  } else if (bucket === "weekly") {
    const weekKey = resolveActiveWeeklyPeriodKey(cycle, side, nowMs);
    const effWin = resolveWeekEffectiveWindow(cycle, weekKey, side);
    let targetYmd = effWin.endYmd;
    if (!targetYmd) {
      const weeks = enumerateProgramWeeks(
        sched?.startDate || cycle?.startDate,
        sched?.endDate || cycle?.endDate
      );
      const nowIst = getIstWallDate(nowMs);
      const curSlot = weeks.find((w) => w.weekKey === weekKey) || {
        weekKey,
        index: 1,
        startYmd: getLocalPeriodKey("daily", nowIst),
        endYmd: getLocalPeriodKey("daily", nowIst),
        labelMl: "",
        rangeLabel: "",
      };
      targetYmd = computeDefaultWeekDatesForSlot(curSlot, effWin.startDay, effWin.endDay).endYmd;
    }
    const endTime = effWin.endTime || "23:59";
    const [hhStr, mmStr] = endTime.split(":");
    const parsed = Date.parse(
      `${targetYmd}T${String(Number(hhStr) || 23).padStart(2, "0")}:${String(
        Number(mmStr) || 59
      ).padStart(2, "0")}:59.000+05:30`
    );
    if (!Number.isNaN(parsed)) candMs = parsed;
  } else if (bucket === "daily") {
    const nowIst = getIstWallDate(nowMs);
    const todayYmd = getLocalPeriodKey("daily", nowIst);
    const tomorrowYmd = toYmd(new Date(nowIst.getFullYear(), nowIst.getMonth(), nowIst.getDate() + 1));
    const rw = resolveQuestionDailyWindow(cycle, question, side);
    if (rw.startTime && rw.endTime) {
      const sMin = parseHHmmMinutes(rw.startTime);
      const eMin = parseHHmmMinutes(rw.endTime);
      if (sMin !== null && eMin !== null) {
        const nowMin = nowIst.getHours() * 60 + nowIst.getMinutes();
        const targetYmd = sMin > eMin && nowMin >= sMin ? tomorrowYmd : todayYmd;
        const [hhStr, mmStr] = rw.endTime.split(":");
        const parsed = Date.parse(
          `${targetYmd}T${String(Number(hhStr) || 0).padStart(2, "0")}:${String(
            Number(mmStr) || 0
          ).padStart(2, "0")}:59.000+05:30`
        );
        if (!Number.isNaN(parsed)) candMs = parsed;
      }
    }
    if (candMs === null) {
      const midnightMs = Date.parse(`${todayYmd}T23:59:59.000+05:30`);
      if (!Number.isNaN(midnightMs)) candMs = midnightMs;
    }
  } else if (avail?.endDate) {
    candMs = parseBoundaryMs(avail.endDate, true);
  }

  if (candMs !== null && overallEndMs !== null && overallEndMs < candMs) {
    return overallEndMs;
  }
  return candMs !== null ? candMs : overallEndMs;
}

export function formatQuestionRemainingReminderMl(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  question: Partial<TarbiyahQuestion>,
  avail: TarbiyahCadenceAvailability | null | undefined,
  side: "parent" | "teacher" = "parent",
  submittedCurrent: boolean = false,
  nowMs: number = Date.now()
): { textMl: string; isUrgentLastDay: boolean } | null {
  if (!avail?.isOpen) return null;
  if (!isTarbiyahQuestionMultiDayFlexible(question)) return null;

  const closingMs = resolveQuestionWindowClosingMs(cycle, question, avail, side, nowMs);
  if (closingMs === null) {
    return {
      textMl: submittedCurrent
        ? "രേഖപ്പെടുത്തി ✓ · സമയം കഴിയുംവരെ തിരുത്താം"
        : "ഓപ്ഷണൽ · സമയം കഴിയുംവരെ സമർപ്പിക്കാം",
      isUrgentLastDay: false,
    };
  }
  if (closingMs <= nowMs) return null;

  const todayIst = getIstWallDate(nowMs);
  const closeIst = getIstWallDate(closingMs);
  const todayMidnight = Date.UTC(todayIst.getFullYear(), todayIst.getMonth(), todayIst.getDate());
  const closeMidnight = Date.UTC(closeIst.getFullYear(), closeIst.getMonth(), closeIst.getDate());
  const daysDiff = Math.round((closeMidnight - todayMidnight) / 86400000);

  if (daysDiff >= 2) {
    return {
      textMl: submittedCurrent
        ? `രേഖപ്പെടുത്തി ✓ · ${daysDiff} ദിവസം കൂടി തിരുത്താം`
        : `ഓപ്ഷണൽ · ${daysDiff} ദിവസം കൂടി ബാക്കി`,
      isUrgentLastDay: false,
    };
  }
  if (daysDiff === 1) {
    return {
      textMl: submittedCurrent
        ? "രേഖപ്പെടുത്തി ✓ · നാളെ വരെ തിരുത്താം"
        : "ഓപ്ഷണൽ · നാളെ അവസാന ദിവസം (1 ദിവസം ബാക്കി)",
      isUrgentLastDay: false,
    };
  }

  const hoursLeft = Math.max(1, Math.ceil((closingMs - nowMs) / 3600000));
  return {
    textMl: submittedCurrent
      ? `രേഖപ്പെടുത്തി ✓ · ഇന്ന് ${hoursLeft} മണിക്കൂർ കൂടി തിരുത്താം`
      : `അവസാന ദിവസം · ${hoursLeft} മണിക്കൂർ കൂടി ബാക്കി`,
    isUrgentLastDay: true,
  };
}

export function resolveParentUnifiedUrgentCountdown(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  openItems: PartitionedQuestionItem[],
  fallbackDeadlineText?: string,
  nowMs: number = Date.now()
): ParentUrgentCountdownInfo {
  const overallEndRaw = fallbackDeadlineText || (cycle as any)?.parentDeadline || cycle?.endDate;
  const overallEndMs = parseBoundaryMs(overallEndRaw, true);

  let bestEndMs: number | null = null;
  (openItems || []).forEach((item) => {
    if (!item.avail.isOpen) return;
    const cMs = resolveQuestionWindowClosingMs(cycle, item.q, item.avail, "parent", nowMs);
    if (cMs !== null && cMs > nowMs && (bestEndMs === null || cMs < bestEndMs)) {
      bestEndMs = cMs;
    }
  });

  if (bestEndMs !== null && overallEndMs !== null && overallEndMs < bestEndMs) {
    bestEndMs = overallEndMs;
  }

  return {
    targetIso: bestEndMs !== null ? formatLocalWallIso(bestEndMs) : overallEndRaw || null,
    labelMl: "സമയം അവസാനിക്കാൻ:",
    windowInfoMl: bestEndMs !== null ? formatBoundaryDateTimeShortMl(formatLocalWallIso(bestEndMs)) : "",
    overallEndText: overallEndRaw,
  };
}

export type ParentProgramDayStatus =
  | "today_completed"
  | "today_pending"
  | "completed"
  | "holiday"
  | "locked"
  | "missed"
  | "upcoming";

export interface ParentProgramDayCell extends ProgramDaySlot {
  dayNum: number;
  status: ParentProgramDayStatus;
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  isHoliday: boolean;
  isLockedBySadar?: boolean;
  dateLockScope?: TarbiyahDateLockScope | null;
  hasParentSubmission: boolean;
  dailyAnsweredCount: number;
  dailyTotalCount: number;
  hasMissingDailyQuestions: boolean;
  parentPoints: number;
  parentMaxPoints: number;
  teacherPoints: number | null;
  teacherMaxPoints: number | null;
  cumulativeParentPoints: number;
  cumulativeCombinedPoints: number | null;
}

export interface ParentProgramCalendarSummary {
  totalDays: number;
  attendedDays: number;
  holidayDays: number;
  lockedDays?: number;
  missedDays: number;
  upcomingCount: number;
  totalParentPointsSoFar: number;
  totalTeacherPointsSoFar: number | null;
  totalCombinedPointsSoFar: number;
}

export function buildParentProgramDayCalendar(
  cycle: (Partial<TarbiyahCycle> & {
    parentDeadline?: string;
    rawParentDeadline?: string;
    parentStartDate?: string;
  }) | null | undefined,
  parentQuestions: TarbiyahQuestion[],
  rec: Partial<StudentTarbiyahRecord> | null | undefined,
  options: {
    isPublishedBySadar: boolean;
    showTeacherMarks: boolean;
    showQuestionBreakdown: boolean;
    allQuestions?: TarbiyahQuestion[];
    nowMs?: number;
  }
): {
  days: ParentProgramDayCell[];
  upcomingDays: ParentProgramDayCell[];
  summary: ParentProgramCalendarSummary;
  todayYmd: string;
} {
  const nowMs = options.nowMs ?? Date.now();
  const nowIst = getIstWallDate(nowMs);
  const todayYmd = getLocalPeriodKey("daily", nowIst);

  const sched = cycle?.cadenceSchedules?.daily;
  const rawStart = sched?.startDate || cycle?.parentStartDate || cycle?.startDate || todayYmd;
  const rawEnd = sched?.endDate || cycle?.endDate || cycle?.rawParentDeadline || cycle?.parentDeadline;
  const baseDays = enumerateProgramDays(rawStart, rawEnd);

  const skippedDates = new Set(sched?.skippedDates || []);
  const dailyParentQs = (parentQuestions || []).filter(
    (q) => q && q.enabled !== false && getQuestionCadenceBucket(q) === "daily"
  );
  const dailyTeacherQs = (options.allQuestions || cycle?.questions || []).filter(
    (q) => q && q.enabled !== false && (q.target === "teacher" || q.target === "both") && getQuestionCadenceBucket(q) === "daily"
  );

  const dailyParentMax = dailyParentQs.reduce(
    (s, q) => s + computeQuestionBaseMaxPoints(q) + computeQuestionBonusMaxPoints(q),
    0
  );
  const dailyTeacherMax = dailyTeacherQs.reduce(
    (s, q) => s + computeQuestionBaseMaxPoints(q) + computeQuestionBonusMaxPoints(q),
    0
  );

  const canShowTeacher = Boolean(
    options.isPublishedBySadar && options.showTeacherMarks && options.showQuestionBreakdown
  );

  let runningParent = 0;
  let runningTeacher = 0;
  let attendedDays = 0;
  let holidayDays = 0;
  let lockedDays = 0;
  let missedDays = 0;
  let upcomingCount = 0;

  const days: ParentProgramDayCell[] = baseDays.map((slot) => {
    const [, , ddStr] = slot.ymd.split("-");
    const dayNum = Number(ddStr) || slot.index;
    const isToday = slot.ymd === todayYmd;
    const isPast = slot.ymd < todayYmd;
    const isFuture = slot.ymd > todayYmd;
    const isHoliday = skippedDates.has(slot.ymd);
    const dateLock = evaluateDateLockStatus(cycle, slot.ymd, "parent");
    const isLockedBySadar = dateLock.isLocked;

    const parentDayMap = rec?.periodLogs?.parent?.[slot.ymd];
    const hasParentSubmission = Boolean(parentDayMap && Object.keys(parentDayMap).length > 0);
    const dailyAnsweredCount = parentDayMap && dailyParentQs.length > 0
      ? dailyParentQs.filter((q) => parentDayMap[q.id] && typeof parentDayMap[q.id].score === "number").length
      : (hasParentSubmission ? 1 : 0);
    const hasMissingDailyQuestions = dailyParentQs.length > 0 && dailyAnsweredCount < dailyParentQs.length;

    const parentPoints = parentDayMap
      ? Number(
          Object.values(parentDayMap)
            .reduce((s, e) => s + (Number(e?.score) || 0) + (Number(e?.bonusScore) || 0), 0)
            .toFixed(2)
        )
      : 0;

    const teacherDayMap = canShowTeacher ? rec?.periodLogs?.teacher?.[slot.ymd] : undefined;
    const hasTeacherSubmission = Boolean(canShowTeacher && teacherDayMap && Object.keys(teacherDayMap).length > 0);
    const teacherPoints = canShowTeacher && hasTeacherSubmission && teacherDayMap
      ? Number(
          Object.values(teacherDayMap)
            .reduce((s, e) => s + (Number(e?.score) || 0) + (Number(e?.bonusScore) || 0), 0)
            .toFixed(2)
        )
      : null;

    if (hasParentSubmission) {
      runningParent = Number((runningParent + parentPoints).toFixed(2));
      attendedDays++;
    }
    if (teacherPoints !== null) {
      runningTeacher = Number((runningTeacher + teacherPoints).toFixed(2));
    }

    let status: ParentProgramDayStatus;
    if (isHoliday) {
      status = "holiday";
      holidayDays++;
    } else if (isLockedBySadar) {
      lockedDays++;
      if (hasParentSubmission && !hasMissingDailyQuestions) {
        status = isToday ? "today_completed" : "completed";
      } else {
        status = "locked";
      }
    } else if (isToday) {
      status = hasParentSubmission && !hasMissingDailyQuestions ? "today_completed" : "today_pending";
    } else if (isFuture) {
      status = "upcoming";
      upcomingCount++;
    } else if (hasParentSubmission && !hasMissingDailyQuestions) {
      status = "completed";
    } else {
      status = "missed";
      if (!hasParentSubmission) missedDays++;
    }

    return {
      ...slot,
      labelMl: getProgramDayDisplayLabel(cycle, slot),
      dayNum,
      status,
      isToday,
      isPast,
      isFuture,
      isHoliday,
      isLockedBySadar,
      dateLockScope: dateLock.scope,
      hasParentSubmission,
      dailyAnsweredCount,
      dailyTotalCount: dailyParentQs.length,
      hasMissingDailyQuestions,
      parentPoints,
      parentMaxPoints: dailyParentMax,
      teacherPoints,
      teacherMaxPoints: canShowTeacher && dailyTeacherMax > 0 ? dailyTeacherMax : null,
      cumulativeParentPoints: runningParent,
      cumulativeCombinedPoints: canShowTeacher ? Number((runningParent + runningTeacher).toFixed(2)) : null,
    };
  });

  const upcomingDays = days.filter((d) => d.isFuture);
  const totalParentPointsSoFar =
    typeof rec?.totalParentPoints === "number" ? Number(rec.totalParentPoints.toFixed(2)) : runningParent;
  const totalTeacherPointsSoFar =
    options.isPublishedBySadar && options.showTeacherMarks && typeof rec?.totalTeacherPoints === "number"
      ? Number(rec.totalTeacherPoints.toFixed(2))
      : null;
  const totalCombinedPointsSoFar =
    totalTeacherPointsSoFar !== null
      ? Number((rec?.totalScore ?? totalParentPointsSoFar + totalTeacherPointsSoFar).toFixed(2))
      : totalParentPointsSoFar;

  return {
    days,
    upcomingDays,
    todayYmd,
    summary: {
      totalDays: days.length,
      attendedDays,
      holidayDays,
      lockedDays,
      missedDays,
      upcomingCount,
      totalParentPointsSoFar,
      totalTeacherPointsSoFar,
      totalCombinedPointsSoFar,
    },
  };
}

export function getUsthadMissedDaysForStudentRecord(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  teacherQuestions: TarbiyahQuestion[],
  rec: Partial<StudentTarbiyahRecord> | null | undefined,
  termBounds: CycleTermDateBounds
): string[] {
  if (!cycle || teacherQuestions.length === 0) return [];
  const sched = cycle.cadenceSchedules?.daily;
  const skippedDates = new Set(sched?.skippedDates || []);
  const baseDays = enumerateProgramDays(termBounds.startYmd, termBounds.maxEditableYmd);
  const missedYmds: string[] = [];

  baseDays.forEach((slot) => {
    if (slot.ymd >= termBounds.todayYmd || skippedDates.has(slot.ymd)) return;
    if (evaluateDateLockStatus(cycle, slot.ymd, "teacher").isLocked) return;
    const teacherDayMap = rec?.periodLogs?.teacher?.[slot.ymd];
    const answeredCount = teacherDayMap
      ? teacherQuestions.filter((q) => teacherDayMap[q.id] && typeof teacherDayMap[q.id].score === "number").length
      : 0;
    if (answeredCount < teacherQuestions.length) {
      missedYmds.push(slot.ymd);
    }
  });
  return missedYmds;
}

export interface ParentDayInactiveQuestionItem {
  question: TarbiyahQuestion;
  bucket: TarbiyahCadenceBucketKey;
  cadenceLabelMl: string;
  periodKey: string;
  isHolidayOrSkipped: boolean;
  parentSubmitted: boolean;
  parentScore: number | null;
  parentSelectedChecklist?: string[];
  parentNamazDetail?: TarbiyahNamazDetailRecord;
  parentMax: number;
  bonusChecked: boolean;
  teacherScore: number | null;
  teacherMax: number | null;
}

export function buildParentDayInactivePreviewQuestions(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  parentQuestions: TarbiyahQuestion[],
  rec: Partial<StudentTarbiyahRecord> | null | undefined,
  dayYmd: string,
  options: {
    isPublishedBySadar: boolean;
    showTeacherMarks: boolean;
    showQuestionBreakdown: boolean;
    allQuestions?: TarbiyahQuestion[];
  }
): ParentDayInactiveQuestionItem[] {
  const dayDt = parseYmdToLocalDate(dayYmd);
  if (!dayDt) return [];

  const dailySkipped = Boolean(cycle?.cadenceSchedules?.daily?.skippedDates?.includes(dayYmd));
  const isoWeekKey = getLocalPeriodKey("weekly", dayDt);
  const weeklySched = cycle?.cadenceSchedules?.weekly;
  const skippedWeeks = new Set(weeklySched?.skippedWeeks || []);

  // Resolve matching weekKey for dayYmd (respecting shifted week overrides)
  let resolvedWeekKey = isoWeekKey;
  let shiftedWeekMatch = false;
  if (weeklySched?.weekOverrides) {
    for (const [wkKey, roleMap] of Object.entries(weeklySched.weekOverrides)) {
      if (skippedWeeks.has(wkKey)) continue;
      const ov = roleMap?.parent;
      if (ov?.startYmd && ov?.endYmd) {
        const sYmd = ov.startYmd <= ov.endYmd ? ov.startYmd : ov.endYmd;
        const eYmd = ov.startYmd <= ov.endYmd ? ov.endYmd : ov.startYmd;
        if (dayYmd >= sYmd && dayYmd <= eYmd) {
          resolvedWeekKey = wkKey;
          shiftedWeekMatch = true;
          break;
        }
      }
    }
  }
  const weeklySkipped = !shiftedWeekMatch && skippedWeeks.has(resolvedWeekKey);
  const weeklyWin = resolveWeekEffectiveWindow(cycle, resolvedWeekKey, "parent");
  const weeklyMatchesDay = (() => {
    if (weeklyWin.startYmd && weeklyWin.endYmd) {
      const sYmd = weeklyWin.startYmd <= weeklyWin.endYmd ? weeklyWin.startYmd : weeklyWin.endYmd;
      const eYmd = weeklyWin.startYmd <= weeklyWin.endYmd ? weeklyWin.endYmd : weeklyWin.startYmd;
      return dayYmd >= sYmd && dayYmd <= eYmd;
    }
    const d = dayDt.getDay();
    return weeklyWin.startDay <= weeklyWin.endDay
      ? d >= weeklyWin.startDay && d <= weeklyWin.endDay
      : d >= weeklyWin.startDay || d <= weeklyWin.endDay;
  })();

  const customSlotsByBucket = new Map<TarbiyahCadenceBucketKey, ProgramIntervalSlot | null>();
  ALL_TARBIYAH_CADENCE_BUCKETS.forEach((b) => {
    if (!isCustomIntervalBucket(b)) return;
    const slots = enumerateBucketIntervalSlots(cycle, b);
    const hit = slots.find((s) => dayYmd >= s.startYmd && dayYmd <= s.endYmd) || null;
    customSlotsByBucket.set(b, hit);
  });

  const canShowTeacher = Boolean(
    options.isPublishedBySadar && options.showTeacherMarks && options.showQuestionBreakdown
  );

  const ordered = sortQuestionsPinnedFirst(
    (parentQuestions || []).filter(
      (q) => q && q.enabled !== false && (q.target === "parent" || q.target === "both")
    )
  );

  const items: ParentDayInactiveQuestionItem[] = [];

  ordered.forEach((q) => {
    const bucket = getQuestionCadenceBucket(q);
    if (cycle?.cadenceSchedules?.[bucket]?.enabled === false) return;

    let appliesOnDay = false;
    let periodKey = dayYmd;
    let isHolidayOrSkipped = false;
    let cadenceLabelMl = getCadenceShortMl(bucket);

    if (bucket === "daily") {
      appliesOnDay = true;
      periodKey = dayYmd;
      isHolidayOrSkipped = dailySkipped;
    } else if (bucket === "weekly") {
      appliesOnDay = weeklyMatchesDay || Boolean(rec?.periodLogs?.parent?.[resolvedWeekKey]?.[q.id]);
      periodKey = resolvedWeekKey;
      isHolidayOrSkipped = weeklySkipped;
    } else if (isCustomIntervalBucket(bucket)) {
      const slot = customSlotsByBucket.get(bucket) || null;
      if (slot) {
        appliesOnDay = true;
        periodKey = slot.slotKey;
        cadenceLabelMl = `${getCadenceShortMl(bucket)} · ${slot.labelMl}`;
        isHolidayOrSkipped = Boolean(cycle?.cadenceSchedules?.[bucket]?.skippedSlots?.includes(slot.slotKey));
      }
    } else if (bucket === "term") {
      appliesOnDay = true;
      periodKey = "term";
    }

    if (!appliesOnDay) return;
    if (bucket === "daily" && dailySkipped) return;
    if (bucket === "weekly" && weeklySkipped) return;
    if (isCustomIntervalBucket(bucket) && isHolidayOrSkipped) return;

    const bMax = computeQuestionBonusMaxPoints(q);
    const parentMax = computeQuestionBaseMaxPoints(q) + bMax;

    let parentSubmitted = false;
    let parentScore: number | null = null;
    let parentSelectedChecklist: string[] | undefined = undefined;
    let parentNamazDetail: TarbiyahNamazDetailRecord | undefined = undefined;
    let bonusChecked = false;

    if (isPeriodicBucket(bucket)) {
      const pEntry = rec?.periodLogs?.parent?.[periodKey]?.[q.id];
      if (pEntry) {
        parentSubmitted = true;
        parentScore = Number(((Number(pEntry.score) || 0) + (Number(pEntry.bonusScore) || 0)).toFixed(2));
        parentSelectedChecklist = Array.isArray(pEntry.selectedChecklist) ? pEntry.selectedChecklist : undefined;
        parentNamazDetail = pEntry.namazDetail;
        bonusChecked = (Number(pEntry.bonusScore) || 0) > 0;
      }
    } else if (typeof rec?.parentScores?.[q.id] === "number") {
      parentSubmitted = true;
      const bVal = Number(rec?.parentBonusScores?.[q.id]) || 0;
      parentScore = Number(((Number(rec.parentScores[q.id]) || 0) + bVal).toFixed(2));
      parentSelectedChecklist = Array.isArray(rec?.parentChecklistSelections?.[q.id])
        ? rec.parentChecklistSelections[q.id]
        : undefined;
      parentNamazDetail = rec?.parentNamazDetails?.[q.id];
      bonusChecked = bVal > 0;
    }

    let teacherScore: number | null = null;
    let teacherMax: number | null = null;
    if (canShowTeacher && (q.target === "both" || (options.allQuestions || []).some((tq) => tq.id === q.id && (tq.target === "teacher" || tq.target === "both")))) {
      teacherMax = parentMax;
      if (isPeriodicBucket(bucket)) {
        const tEntry = rec?.periodLogs?.teacher?.[periodKey]?.[q.id];
        if (tEntry) {
          teacherScore = Number(((Number(tEntry.score) || 0) + (Number(tEntry.bonusScore) || 0)).toFixed(2));
        }
      } else if (typeof rec?.teacherScores?.[q.id] === "number") {
        teacherScore = Number(((Number(rec.teacherScores[q.id]) || 0) + (Number(rec?.teacherBonusScores?.[q.id]) || 0)).toFixed(2));
      }
    }

    items.push({
      question: q,
      bucket,
      cadenceLabelMl,
      periodKey,
      isHolidayOrSkipped,
      parentSubmitted,
      parentScore,
      parentSelectedChecklist,
      parentNamazDetail,
      parentMax,
      bonusChecked,
      teacherScore,
      teacherMax,
    });
  });

  return items;
}


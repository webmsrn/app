import { TarbiyahCycle, TarbiyahQuestion } from "../types";
import { formatDeadlineDisplayMl } from "./deadlineTime";
import {
  ALL_TARBIYAH_CADENCE_BUCKETS,
  enumerateProgramWeeks,
  format12HourTime,
  formatWeekdayMl,
  getCadenceLabelMl,
  getQuestionCadence,
  isCustomIntervalBucket,
} from "./tarbiyahCadence";

export interface TarbiyahFieldDiff {
  key: string;
  labelMl: string;
  oldValueMl: string;
  newValueMl: string;
  category: "basic" | "schedule" | "questions" | "publish" | "entries";
}

function formatClassesMl(app?: string[] | "ALL"): string {
  if (!app || app === "ALL" || app.length === 0) return "എല്ലാ ക്ലാസുകളും";
  if (app.length <= 4) return app.join(", ");
  return `${app.length} ക്ലാസുകൾ (${app.slice(0, 3).join(", ")}...)`;
}

function formatPortalVisibilityMl(cycle?: Partial<TarbiyahCycle> | null): string {
  const mode = cycle?.portalVisibility?.mode || "immediate";
  if (mode === "hidden") return "മറച്ചു വച്ചത്";
  if (mode === "scheduled") {
    const f = cycle?.portalVisibility?.visibleFrom
      ? formatDeadlineDisplayMl(cycle.portalVisibility.visibleFrom)
      : "";
    const u = cycle?.portalVisibility?.visibleUntil
      ? formatDeadlineDisplayMl(cycle.portalVisibility.visibleUntil)
      : "";
    if (f || u) return `നിശ്ചിത സമയം (${f || "..."} – ${u || "..."})`;
  }
  return "പ്രോഗ്രാം സമയത്ത് തുറന്നത്";
}

function formatDailyPairMl(start?: string, end?: string): string {
  if (!start || !end) return "സമയ നിയന്ത്രണമില്ല (മുഴുവൻ ദിവസം)";
  return `${format12HourTime(start)} – ${format12HourTime(end)}`;
}

function formatWeeklyWinMl(
  win?: { startDay?: number; endDay?: number; startTime?: string; endTime?: string; startYmd?: string; endYmd?: string }
): string {
  if (!win) return "ഡിഫോൾട്ട്";
  const rangePart =
    win.startYmd && win.endYmd
      ? `${win.startYmd} – ${win.endYmd}`
      : `${formatWeekdayMl(win.startDay ?? 4)} – ${formatWeekdayMl(win.endDay ?? 5)}`;
  const timePart =
    win.startTime && win.endTime
      ? ` (${format12HourTime(win.startTime)} – ${format12HourTime(win.endTime)})`
      : "";
  return `${rangePart}${timePart}`;
}

function formatResultModeMl(cfg?: TarbiyahCycle["resultPublishConfig"]): string {
  const mode = cfg?.mode || "manual";
  if (mode === "manual") return "സദർ നേരിട്ട്";
  if (mode === "auto_after_deadline") return "സമയപരിധിക്ക് ശേഷം സ്വയം";
  const dt = cfg?.scheduledAt ? formatDeadlineDisplayMl(cfg.scheduledAt) : "തീയതി നൽകിയിട്ടില്ല";
  return `നിശ്ചിത സമയം (${dt})`;
}

function summarizeQuestionDiff(
  baseQs: TarbiyahQuestion[] = [],
  nextQs: TarbiyahQuestion[] = []
): TarbiyahFieldDiff | null {
  const baseById = new Map(baseQs.map((q) => [q.id, q]));
  const nextById = new Map(nextQs.map((q) => [q.id, q]));

  const added: string[] = [];
  const updated: string[] = [];
  const removed: string[] = [];

  nextQs.forEach((nq) => {
    const bq = baseById.get(nq.id);
    if (!bq) {
      added.push(nq.titleMl || nq.title);
    } else if (JSON.stringify(bq) !== JSON.stringify(nq)) {
      updated.push(nq.titleMl || nq.title);
    }
  });

  baseQs.forEach((bq) => {
    if (!nextById.has(bq.id)) {
      removed.push(bq.titleMl || bq.title);
    }
  });

  if (added.length === 0 && updated.length === 0 && removed.length === 0) {
    return null;
  }

  const parts: string[] = [];
  if (added.length > 0) parts.push(`+${added.length} പുതിയത് (${added.slice(0, 2).join(", ")}${added.length > 2 ? "..." : ""})`);
  if (updated.length > 0) parts.push(`${updated.length} തിരുത്തിയത് (${updated.slice(0, 2).join(", ")}${updated.length > 2 ? "..." : ""})`);
  if (removed.length > 0) parts.push(`-${removed.length} നീക്കം ചെയ്തത്`);

  return {
    key: "questions",
    labelMl: "ചോദ്യങ്ങൾ",
    oldValueMl: `${baseQs.length} ചോദ്യങ്ങൾ`,
    newValueMl: `${nextQs.length} ചോദ്യങ്ങൾ · ${parts.join(" · ")}`,
    category: "questions",
  };
}

export function computeTarbiyahCycleDiffs(
  baseline?: Partial<TarbiyahCycle> | null,
  next?: Partial<TarbiyahCycle> | null
): TarbiyahFieldDiff[] {
  if (!baseline || !next) return [];
  const diffs: TarbiyahFieldDiff[] = [];

  if ((baseline.title || "") !== (next.title || "")) {
    diffs.push({
      key: "title",
      labelMl: "ടേമിന്റെ പേര്",
      oldValueMl: baseline.title || "—",
      newValueMl: next.title || "—",
      category: "basic",
    });
  }

  if ((baseline.academicYear || "") !== (next.academicYear || "")) {
    diffs.push({
      key: "academicYear",
      labelMl: "അധ്യയന വർഷം",
      oldValueMl: baseline.academicYear || "—",
      newValueMl: next.academicYear || "—",
      category: "basic",
    });
  }

  if (formatClassesMl(baseline.applicableClasses) !== formatClassesMl(next.applicableClasses)) {
    diffs.push({
      key: "applicableClasses",
      labelMl: "ബാധകമായ ക്ലാസുകൾ",
      oldValueMl: formatClassesMl(baseline.applicableClasses),
      newValueMl: formatClassesMl(next.applicableClasses),
      category: "basic",
    });
  }

  if ((baseline.startDate || "") !== (next.startDate || "")) {
    diffs.push({
      key: "startDate",
      labelMl: "പ്രോഗ്രാം ആരംഭ തീയതിയും സമയവും",
      oldValueMl: formatDeadlineDisplayMl(baseline.startDate) || "—",
      newValueMl: formatDeadlineDisplayMl(next.startDate) || "—",
      category: "schedule",
    });
  }

  if ((baseline.endDate || "") !== (next.endDate || "")) {
    diffs.push({
      key: "endDate",
      labelMl: "പ്രോഗ്രാം അവസാന തീയതിയും സമയവും",
      oldValueMl: formatDeadlineDisplayMl(baseline.endDate) || "—",
      newValueMl: formatDeadlineDisplayMl(next.endDate) || "—",
      category: "schedule",
    });
  }

  const oldVis = formatPortalVisibilityMl(baseline);
  const newVis = formatPortalVisibilityMl(next);
  if (oldVis !== newVis) {
    diffs.push({
      key: "portalVisibility",
      labelMl: "പാരന്റ് പോർട്ടൽ ദൃശ്യത",
      oldValueMl: oldVis,
      newValueMl: newVis,
      category: "basic",
    });
  }

  if (Boolean(baseline.isParentWindowOpen) !== Boolean(next.isParentWindowOpen)) {
    diffs.push({
      key: "isParentWindowOpen",
      labelMl: "രക്ഷിതാക്കളുടെ വിൻഡോ",
      oldValueMl: baseline.isParentWindowOpen ? "തുറന്നത്" : "ക്ലോസ്ഡ്",
      newValueMl: next.isParentWindowOpen ? "തുറന്നത്" : "ക്ലോസ്ഡ്",
      category: "schedule",
    });
  }

  if (Boolean(baseline.isTeacherWindowOpen) !== Boolean(next.isTeacherWindowOpen)) {
    diffs.push({
      key: "isTeacherWindowOpen",
      labelMl: "ഉസ്താദുമാരുടെ വിൻഡോ",
      oldValueMl: baseline.isTeacherWindowOpen ? "തുറന്നത്" : "ക്ലോസ്ഡ്",
      newValueMl: next.isTeacherWindowOpen ? "തുറന്നത്" : "ക്ലോസ്ഡ്",
      category: "schedule",
    });
  }

  const nextQs = (next.questions || []).filter((q) => q && q.enabled !== false);
  const hasDaily = nextQs.some((q) => getQuestionCadence(q) === "daily");
  const hasWeekly = nextQs.some((q) => getQuestionCadence(q) === "weekly");

  const bDaily = baseline.cadenceSchedules?.daily;
  const nDaily = next.cadenceSchedules?.daily;

  if (hasDaily || bDaily?.enabled !== nDaily?.enabled) {
    if ((bDaily?.enabled ?? true) !== (nDaily?.enabled ?? true)) {
      diffs.push({
        key: "dailyEnabled",
        labelMl: "പ്രതിദിന വിഭാഗം",
        oldValueMl: bDaily?.enabled === false ? "നിർത്തിവച്ചത്" : "സജീവം",
        newValueMl: nDaily?.enabled === false ? "നിർത്തിവച്ചത്" : "സജീവം",
        category: "schedule",
      });
    }

    const bPStart = bDaily?.parentDailyStartTime ?? bDaily?.dailyStartTime ?? baseline.dailyTimeWindow?.startTime ?? "";
    const bPEnd = bDaily?.parentDailyEndTime ?? bDaily?.dailyEndTime ?? baseline.dailyTimeWindow?.endTime ?? "";
    const nPStart = nDaily?.parentDailyStartTime ?? nDaily?.dailyStartTime ?? next.dailyTimeWindow?.startTime ?? "";
    const nPEnd = nDaily?.parentDailyEndTime ?? nDaily?.dailyEndTime ?? next.dailyTimeWindow?.endTime ?? "";
    if (bPStart !== nPStart || bPEnd !== nPEnd) {
      diffs.push({
        key: "parentDailyTime",
        labelMl: "രക്ഷിതാവിന്റെ പ്രതിദിന സമയം",
        oldValueMl: formatDailyPairMl(bPStart, bPEnd),
        newValueMl: formatDailyPairMl(nPStart, nPEnd),
        category: "schedule",
      });
    }

    const bTStart = bDaily?.teacherDailyStartTime ?? bDaily?.dailyStartTime ?? "";
    const bTEnd = bDaily?.teacherDailyEndTime ?? bDaily?.dailyEndTime ?? "";
    const nTStart = nDaily?.teacherDailyStartTime ?? nDaily?.dailyStartTime ?? "";
    const nTEnd = nDaily?.teacherDailyEndTime ?? nDaily?.dailyEndTime ?? "";
    if (bTStart !== nTStart || bTEnd !== nTEnd) {
      diffs.push({
        key: "teacherDailyTime",
        labelMl: "ഉസ്താദിന്റെ പ്രതിദിന സമയം",
        oldValueMl: formatDailyPairMl(bTStart, bTEnd),
        newValueMl: formatDailyPairMl(nTStart, nTEnd),
        category: "schedule",
      });
    }

    const bSkipped = bDaily?.skippedDates || [];
    const nSkipped = nDaily?.skippedDates || [];
    if (JSON.stringify([...bSkipped].sort()) !== JSON.stringify([...nSkipped].sort())) {
      diffs.push({
        key: "skippedDates",
        labelMl: "അവധി ദിവസങ്ങൾ",
        oldValueMl: `${bSkipped.length} ദിവസം ഒഴിവാക്കി`,
        newValueMl: `${nSkipped.length} ദിവസം ഒഴിവാക്കി`,
        category: "schedule",
      });
    }
  }

  const bLockedMap = bDaily?.lockedDates || {};
  const nLockedMap = nDaily?.lockedDates || {};
  const bLockedKeys = Object.keys(bLockedMap).filter((k) => Boolean(bLockedMap[k])).sort();
  const nLockedKeys = Object.keys(nLockedMap).filter((k) => Boolean(nLockedMap[k])).sort();
  const lockedChanged =
    bLockedKeys.length !== nLockedKeys.length ||
    nLockedKeys.some((k, i) => k !== bLockedKeys[i] || bLockedMap[k] !== nLockedMap[k]) ||
    JSON.stringify(bDaily?.dateLockCutoff || null) !== JSON.stringify(nDaily?.dateLockCutoff || null);
  if (lockedChanged) {
    diffs.push({
      key: "lockedDates",
      labelMl: "തീയതി ലോക്ക് നിയന്ത്രണം",
      oldValueMl: bLockedKeys.length > 0 ? `${bLockedKeys.length} ദിവസം ലോക്ക്` : "ലോക്ക് ഇല്ല",
      newValueMl: nLockedKeys.length > 0 ? `${nLockedKeys.length} ദിവസം ലോക്ക്` : "എല്ലാം തുറന്നത്",
      category: "schedule",
    });
  }

  const bWeekly = baseline.cadenceSchedules?.weekly;
  const nWeekly = next.cadenceSchedules?.weekly;
  if (hasWeekly || bWeekly?.enabled !== nWeekly?.enabled) {
    if ((bWeekly?.enabled ?? true) !== (nWeekly?.enabled ?? true)) {
      diffs.push({
        key: "weeklyEnabled",
        labelMl: "ആഴ്ചതോറുമുള്ള വിഭാഗം",
        oldValueMl: bWeekly?.enabled === false ? "നിർത്തിവച്ചത്" : "സജീവം",
        newValueMl: nWeekly?.enabled === false ? "നിർത്തിവച്ചത്" : "സജീവം",
        category: "schedule",
      });
    }

    const bPWin = formatWeeklyWinMl(bWeekly?.parentWeeklyWindow || { startDay: bWeekly?.weeklyStartDay ?? 4, endDay: bWeekly?.weeklyEndDay ?? 5 });
    const nPWin = formatWeeklyWinMl(nWeekly?.parentWeeklyWindow || { startDay: nWeekly?.weeklyStartDay ?? 4, endDay: nWeekly?.weeklyEndDay ?? 5 });
    if (bPWin !== nPWin) {
      diffs.push({
        key: "parentWeeklyWindow",
        labelMl: "രക്ഷിതാവിന്റെ ആഴ്ച ഡിഫോൾട്ട്",
        oldValueMl: bPWin,
        newValueMl: nPWin,
        category: "schedule",
      });
    }

    const bTWin = formatWeeklyWinMl(bWeekly?.teacherWeeklyWindow || { startDay: bWeekly?.weeklyStartDay ?? 4, endDay: bWeekly?.weeklyEndDay ?? 5 });
    const nTWin = formatWeeklyWinMl(nWeekly?.teacherWeeklyWindow || { startDay: nWeekly?.weeklyStartDay ?? 4, endDay: nWeekly?.weeklyEndDay ?? 5 });
    if (bTWin !== nTWin) {
      diffs.push({
        key: "teacherWeeklyWindow",
        labelMl: "ഉസ്താദിന്റെ ആഴ്ച ഡിഫോൾട്ട്",
        oldValueMl: bTWin,
        newValueMl: nTWin,
        category: "schedule",
      });
    }

    const weekSlots = enumerateProgramWeeks(next.startDate || baseline.startDate, next.endDate || baseline.endDate);
    const weekLabelByKey = new Map(weekSlots.map((w) => [w.weekKey, w.labelMl]));
    const allWeekKeys = Array.from(
      new Set([
        ...Object.keys(bWeekly?.weekOverrides || {}),
        ...Object.keys(nWeekly?.weekOverrides || {}),
      ])
    );
    allWeekKeys.forEach((wkKey) => {
      const bWk = bWeekly?.weekOverrides?.[wkKey] || {};
      const nWk = nWeekly?.weekOverrides?.[wkKey] || {};
      (["parent", "teacher"] as const).forEach((role) => {
        const bRole = bWk[role];
        const nRole = nWk[role];
        if (JSON.stringify(bRole || {}) !== JSON.stringify(nRole || {})) {
          const wkLbl = weekLabelByKey.get(wkKey) || wkKey;
          const roleLbl = role === "parent" ? "രക്ഷിതാവ്" : "ഉസ്താദ്";
          diffs.push({
            key: `weekOv_${wkKey}_${role}`,
            labelMl: `${wkLbl} (${roleLbl})`,
            oldValueMl: bRole ? formatWeeklyWinMl(bRole) : "ഡിഫോൾട്ട് സമയം",
            newValueMl: nRole ? formatWeeklyWinMl(nRole) : "ഡിഫോൾട്ട് സമയം",
            category: "schedule",
          });
        }
      });
    });

    const bWSkipped = bWeekly?.skippedWeeks || [];
    const nWSkipped = nWeekly?.skippedWeeks || [];
    if (JSON.stringify([...bWSkipped].sort()) !== JSON.stringify([...nWSkipped].sort())) {
      diffs.push({
        key: "skippedWeeks",
        labelMl: "നീക്കം ചെയ്ത ആഴ്ചകൾ",
        oldValueMl: `${bWSkipped.length} ആഴ്ച`,
        newValueMl: `${nWSkipped.length} ആഴ്ച`,
        category: "schedule",
      });
    }
  }

  ALL_TARBIYAH_CADENCE_BUCKETS.filter((b) => isCustomIntervalBucket(b)).forEach((bucket) => {
    const bSched = baseline.cadenceSchedules?.[bucket];
    const nSched = next.cadenceSchedules?.[bucket];
    const label = getCadenceLabelMl(bucket);
    if ((bSched?.enabled ?? true) !== (nSched?.enabled ?? true)) {
      diffs.push({
        key: `${bucket}_enabled`,
        labelMl: `${label} വിഭാഗം`,
        oldValueMl: bSched?.enabled === false ? "നിർത്തിവച്ചത്" : "സജീവം",
        newValueMl: nSched?.enabled === false ? "നിർത്തിവച്ചത്" : "സജീവം",
        category: "schedule",
      });
    }
    if ((bSched?.slotPrefixMl || "") !== (nSched?.slotPrefixMl || "")) {
      diffs.push({
        key: `${bucket}_prefix`,
        labelMl: `${label} സ്ലോട്ട് പ്രിഫിക്സ്`,
        oldValueMl: bSched?.slotPrefixMl || "ഡിഫോൾട്ട്",
        newValueMl: nSched?.slotPrefixMl || "ഡിഫോൾട്ട്",
        category: "schedule",
      });
    }
    if (JSON.stringify(bSched?.slotLabels || {}) !== JSON.stringify(nSched?.slotLabels || {})) {
      diffs.push({
        key: `${bucket}_labels`,
        labelMl: `${label} സ്ലോട്ട് പേരുകൾ`,
        oldValueMl: "മുൻ പേരുകൾ",
        newValueMl: "പുതിയ സ്ലോട്ട് പേരുകൾ",
        category: "schedule",
      });
    }
    if (JSON.stringify(bSched?.slotOverrides || {}) !== JSON.stringify(nSched?.slotOverrides || {})) {
      diffs.push({
        key: `${bucket}_overrides`,
        labelMl: `${label} തീയതി മാറ്റങ്ങൾ`,
        oldValueMl: "മുൻ ക്രമീകരണം",
        newValueMl: "സ്ലോട്ട് തീയതി/സമയം തിരുത്തി",
        category: "schedule",
      });
    }
    const bSk = bSched?.skippedSlots || [];
    const nSk = nSched?.skippedSlots || [];
    if (JSON.stringify([...bSk].sort()) !== JSON.stringify([...nSk].sort())) {
      diffs.push({
        key: `${bucket}_skipped`,
        labelMl: `${label} ഒഴിവാക്കിയ സ്ലോട്ടുകൾ`,
        oldValueMl: `${bSk.length} സ്ലോട്ട്`,
        newValueMl: `${nSk.length} സ്ലോട്ട്`,
        category: "schedule",
      });
    }
  });

  if (
    (bDaily?.slotPrefixMl || "") !== (nDaily?.slotPrefixMl || "") ||
    (bWeekly?.slotPrefixMl || "") !== (nWeekly?.slotPrefixMl || "") ||
    JSON.stringify(bWeekly?.slotLabels || {}) !== JSON.stringify(nWeekly?.slotLabels || {})
  ) {
    diffs.push({
      key: "dailyWeeklySlotNames",
      labelMl: "ആഴ്ച/ദിന സ്ലോട്ട് പേരുകൾ",
      oldValueMl: "മുൻ പേരുകൾ",
      newValueMl: "പുതുക്കിയ സ്ലോട്ട് പേരുകൾ",
      category: "schedule",
    });
  }

  const oldRes = formatResultModeMl(baseline.resultPublishConfig);
  const newRes = formatResultModeMl(next.resultPublishConfig);
  if (oldRes !== newRes) {
    diffs.push({
      key: "resultPublishConfig",
      labelMl: "ഫലം പ്രസിദ്ധീകരിക്കുന്ന സമയം/രീതി",
      oldValueMl: oldRes,
      newValueMl: newRes,
      category: "publish",
    });
  }

  if ((baseline.parentPinSource || "dob") !== (next.parentPinSource || "dob")) {
    diffs.push({
      key: "parentPinSource",
      labelMl: "രക്ഷിതാവിന്റെ PIN രീതി",
      oldValueMl: String(baseline.parentPinSource || "dob"),
      newValueMl: String(next.parentPinSource || "dob"),
      category: "basic",
    });
  }

  const qDiff = summarizeQuestionDiff(baseline.questions || [], next.questions || []);
  if (qDiff) {
    diffs.push(qDiff);
  }

  if (JSON.stringify(baseline.records || {}) !== JSON.stringify(next.records || {})) {
    diffs.push({
      key: "records",
      labelMl: "മാർക്ക് എൻട്രികൾ / അൺലോക്കുകൾ",
      oldValueMl: "മുൻ രേഖകൾ",
      newValueMl: "പുതുക്കിയ മാർക്കുകൾ",
      category: "entries",
    });
  }

  return diffs;
}

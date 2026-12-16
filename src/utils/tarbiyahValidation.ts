import { TarbiyahCycle, TarbiyahWeeklyRoleWindow } from "../types";
import { parseDeadlineTimestampMs, splitDateAndTime } from "./deadlineTime";
import {
  enumerateBucketIntervalSlots,
  enumerateProgramDays,
  enumerateProgramWeeks,
  format12HourTime,
  getCadenceLabelMl,
  getQuestionCadence,
  getQuestionCadenceBucket,
  isCustomIntervalBucket,
} from "./tarbiyahCadence";

export interface TarbiyahValidationError {
  field: string;
  targetId: string;
  wizardStep: 1 | 2 | 3;
  workspaceTab: "settings" | "questions";
  fieldLabelMl: string;
  messageMl: string;
  resolutionMl: string;
}

export interface ValidateTarbiyahOptions {
  requireQuestions?: boolean;
}

function getEffectiveRoleDailyPair(
  daily: NonNullable<TarbiyahCycle["cadenceSchedules"]>["daily"] | undefined,
  legacyWin: TarbiyahCycle["dailyTimeWindow"] | undefined,
  role: "parent" | "teacher"
): { startTime: string; endTime: string } {
  if (!daily) {
    return {
      startTime: legacyWin?.enabled ? legacyWin.startTime || "" : "",
      endTime: legacyWin?.enabled ? legacyWin.endTime || "" : "",
    };
  }
  const hasExplicitRole =
    role === "parent"
      ? daily.parentDailyStartTime !== undefined || daily.parentDailyEndTime !== undefined
      : daily.teacherDailyStartTime !== undefined || daily.teacherDailyEndTime !== undefined;
  if (hasExplicitRole) {
    return {
      startTime:
        (role === "parent" ? daily.parentDailyStartTime : daily.teacherDailyStartTime) || "",
      endTime: (role === "parent" ? daily.parentDailyEndTime : daily.teacherDailyEndTime) || "",
    };
  }
  return {
    startTime: daily.dailyStartTime || (legacyWin?.enabled ? legacyWin.startTime || "" : ""),
    endTime: daily.dailyEndTime || (legacyWin?.enabled ? legacyWin.endTime || "" : ""),
  };
}

function validateWeeklyRoleWindow(
  win: TarbiyahWeeklyRoleWindow | undefined,
  roleLabel: string,
  field: string,
  targetId: string,
  errors: TarbiyahValidationError[]
) {
  if (!win) return;
  const sTime = (win.startTime || "").trim();
  const eTime = (win.endTime || "").trim();

  if ((sTime && !eTime) || (!sTime && eTime)) {
    errors.push({
      field,
      targetId,
      wizardStep: 3,
      workspaceTab: "settings",
      fieldLabelMl: `${roleLabel} ആഴ്ച ഡിഫോൾട്ട് സമയം`,
      messageMl: `${roleLabel} ആഴ്ച സമയത്തിൽ 'സമയം മുതൽ' അല്ലെങ്കിൽ 'സമയം വരെ' പൂരിപ്പിക്കാൻ വിട്ടുപോയിട്ടുണ്ട്.`,
      resolutionMl: "തുടങ്ങുന്ന സമയവും അവസാന സമയവും രണ്ടും നൽകുക, അല്ലെങ്കിൽ രണ്ടും ഒഴിച്ചിടുക.",
    });
    return;
  }

  if (sTime && eTime && win.startDay !== undefined && win.endDay !== undefined && win.startDay === win.endDay) {
    if (sTime >= eTime) {
      errors.push({
        field,
        targetId,
        wizardStep: 3,
        workspaceTab: "settings",
        fieldLabelMl: `${roleLabel} ആഴ്ച ഡിഫോൾട്ട് സമയം`,
        messageMl: `തുടങ്ങുന്ന ദിവസവും അവസാനിക്കുന്ന ദിവസവും ഒന്നായിരിക്കുമ്പോൾ (${format12HourTime(sTime)} – ${format12HourTime(eTime)}) അവസാന സമയം ശേഷമായിരിക്കണം.`,
        resolutionMl: "അവസാന ദിവസം മാറ്റുകയോ 'സമയം വരെ' ആരംഭ സമയത്തേക്കാൾ ശേഷമുള്ളതാക്കുകയോ ചെയ്യുക.",
      });
    }
  }
}

export function validateTarbiyahCycleDeadlines(
  cycle?: Partial<TarbiyahCycle> | null,
  options: ValidateTarbiyahOptions = {}
): { isValid: boolean; errors: TarbiyahValidationError[] } {
  const errors: TarbiyahValidationError[] = [];
  if (!cycle) return { isValid: true, errors: [] };

  const activeQs = (cycle.questions || []).filter((q) => q && q.enabled !== false);
  const {
    hasDailyParent,
    hasDailyTeacher,
    hasAnyDaily,
    hasWeeklyParent,
    hasWeeklyTeacher,
    hasWeekly,
  } = activeQs.reduce(
    (acc, q) => {
      const cad = getQuestionCadence(q);
      if (cad === "daily") {
        if (q.target === "parent" || q.target === "both") acc.hasDailyParent = true;
        if (q.target === "teacher" || q.target === "both") acc.hasDailyTeacher = true;
        acc.hasAnyDaily = true;
      } else if (cad === "weekly") {
        if (q.target === "parent" || q.target === "both") acc.hasWeeklyParent = true;
        if (q.target === "teacher" || q.target === "both") acc.hasWeeklyTeacher = true;
        acc.hasWeekly = true;
      }
      return acc;
    },
    {
      hasDailyParent: false,
      hasDailyTeacher: false,
      hasAnyDaily: false,
      hasWeeklyParent: false,
      hasWeeklyTeacher: false,
      hasWeekly: false,
    }
  );

  // 0. Title & Schema Limits
  const cleanTitle = String(cycle.title || "").trim();
  if (!cleanTitle) {
    errors.push({
      field: "title",
      targetId: "tarbiyah-field-title",
      wizardStep: 1,
      workspaceTab: "settings",
      fieldLabelMl: "പ്രോഗ്രാമിന്റെ പേര്",
      messageMl: "തർബിയ്യത്ത് പ്രോഗ്രാമിന്റെ പേര് നൽകിയിട്ടില്ല.",
      resolutionMl: "വ്യക്തമായ ഒരു പേര് നൽകുക (ഉദാ: റമളാൻ തർബിയ്യത്ത് 2026).",
    });
  } else if (cleanTitle.length > 200) {
    errors.push({
      field: "title",
      targetId: "tarbiyah-field-title",
      wizardStep: 1,
      workspaceTab: "settings",
      fieldLabelMl: "പ്രോഗ്രാമിന്റെ പേര്",
      messageMl: "പ്രോഗ്രാമിന്റെ പേര് 200 അക്ഷരങ്ങളിൽ കൂടുതലാണ് (ക്ലൗഡ് പരിധി).",
      resolutionMl: "പേര് 200 അക്ഷരത്തിനുള്ളിൽ ചുരുക്കുക.",
    });
  }

  if (options.requireQuestions && activeQs.length === 0) {
    errors.push({
      field: "questions",
      targetId: "tarbiyah-field-questions",
      wizardStep: 2,
      workspaceTab: "questions",
      fieldLabelMl: "ചോദ്യങ്ങൾ",
      messageMl: "ചുരുങ്ങിയത് ഒരു സജീവ ചോദ്യമെങ്കിലും ഉൾപ്പെടുത്തേണ്ടതുണ്ട്.",
      resolutionMl: "ചോദ്യങ്ങൾ ടാബിലോ ഘട്ടം 2-ലോ കുറഞ്ഞത് ഒരു ചോദ്യം ചേർക്കുക.",
    });
  } else if ((cycle.questions || []).length > 100) {
    errors.push({
      field: "questions",
      targetId: "tarbiyah-field-questions",
      wizardStep: 2,
      workspaceTab: "questions",
      fieldLabelMl: "ചോദ്യങ്ങളുടെ എണ്ണം",
      messageMl: "ഒരു ടേമിൽ പരമാവധി 100 ചോദ്യങ്ങളേ ക്ലൗഡിൽ സേവ് ചെയ്യാനാകൂ.",
      resolutionMl: "ഉപയോഗിക്കാത്ത ചോദ്യങ്ങൾ നീക്കം ചെയ്ത് 100-ൽ താഴെയാക്കുക.",
    });
  }

  // 1. Master Program Start & End Dates
  const startTs = parseDeadlineTimestampMs(cycle.startDate);
  const endTs = parseDeadlineTimestampMs(cycle.endDate);
  if (!cycle.startDate || !cycle.endDate || startTs === null || endTs === null) {
    errors.push({
      field: "programDates",
      targetId: "tarbiyah-field-programDates",
      wizardStep: 1,
      workspaceTab: "settings",
      fieldLabelMl: "പ്രോഗ്രാം തീയതികൾ",
      messageMl: "പ്രോഗ്രാം ആരംഭ തീയതിയും അവസാന തീയതിയും നിർബന്ധമാണ്.",
      resolutionMl: "ആരംഭ തീയതിയും അവസാന തീയതിയും തിരഞ്ഞെടുക്കുക.",
    });
  } else if (startTs >= endTs) {
    errors.push({
      field: "programDates",
      targetId: "tarbiyah-field-programDates",
      wizardStep: 1,
      workspaceTab: "settings",
      fieldLabelMl: "പ്രോഗ്രാം തീയതികളും സമയവും",
      messageMl:
        startTs > endTs
          ? "പ്രോഗ്രാം ആരംഭ തീയതി/സമയം അവസാന തീയതി/സമയത്തേക്കാൾ ശേഷമാണ്."
          : "പ്രോഗ്രാം ആരംഭ സമയവും അവസാന സമയവും ഒന്നുതന്നെയാണ്.",
      resolutionMl: "'പ്രോഗ്രാം അവസാന തീയതി/സമയം' ആരംഭ സമയത്തിന് ശേഷമുള്ളതായി ക്രമീകരിക്കുക.",
    });
  }

  // 2. Legacy Portal Visibility Compatibility (if an old term still has mode: "scheduled")
  if (cycle.portalVisibility?.mode === "scheduled") {
    const fromTs = parseDeadlineTimestampMs(cycle.portalVisibility.visibleFrom);
    const untilTs = parseDeadlineTimestampMs(cycle.portalVisibility.visibleUntil);
    if (!cycle.portalVisibility.visibleFrom && !cycle.portalVisibility.visibleUntil) {
      errors.push({
        field: "portalVisibility",
        targetId: "tarbiyah-field-portalVisibility",
        wizardStep: 3,
        workspaceTab: "settings",
        fieldLabelMl: "പാരന്റ് പോർട്ടൽ ദൃശ്യത",
        messageMl: "പഴയ 'സമയം നിശ്ചയിക്കുക' രീതിയിൽ തീയതി നൽകിയിട്ടില്ല.",
        resolutionMl: "'പ്രോഗ്രാം സമയത്ത് തുറക്കുക' തിരഞ്ഞെടുക്കുക (പ്രോഗ്രാം തീയതികൾ തനിയെ ബാധകമാകും).",
      });
    } else if (fromTs !== null && untilTs !== null && fromTs >= untilTs) {
      errors.push({
        field: "portalVisibility",
        targetId: "tarbiyah-field-portalVisibility",
        wizardStep: 3,
        workspaceTab: "settings",
        fieldLabelMl: "പോർട്ടൽ ദൃശ്യത സമയപരിധി",
        messageMl: "പോർട്ടൽ ആരംഭിക്കുന്ന സമയം അവസാനിക്കുന്ന സമയത്തേക്കാൾ ശേഷമോ തുല്യമോ ആണ്.",
        resolutionMl: "'പ്രോഗ്രാം സമയത്ത് തുറക്കുക' എന്നതിലേക്ക് മാറ്റുക (അനാവശ്യ ഇരട്ട തീയതി ഒഴിവാക്കാം).",
      });
    }
  }

  const programDays = enumerateProgramDays(cycle.startDate, cycle.endDate);
  const programWeeks = enumerateProgramWeeks(cycle.startDate, cycle.endDate);
  const programStartYmd = splitDateAndTime(cycle.startDate, "00:00").datePart;
  const programEndYmd = splitDateAndTime(cycle.endDate, "23:59").datePart;

  // 3. Context-Aware Daily Schedules (ONLY checked when active Daily questions exist)
  const daily = cycle.cadenceSchedules?.daily;
  if (hasAnyDaily && (!daily || daily.enabled !== false)) {
    if (hasDailyParent) {
      const { startTime: pStart, endTime: pEnd } = getEffectiveRoleDailyPair(
        daily,
        cycle.dailyTimeWindow,
        "parent"
      );
      if ((pStart && !pEnd) || (!pStart && pEnd)) {
        errors.push({
          field: "parentDailyTime",
          targetId: "tarbiyah-field-parentDailyTime",
          wizardStep: 3,
          workspaceTab: "settings",
          fieldLabelMl: "രക്ഷിതാവിന്റെ പ്രതിദിന സമയം",
          messageMl: "രക്ഷിതാവിന്റെ പ്രതിദിന സമയത്തിൽ ആരംഭ സമയമോ അവസാന സമയമോ വിട്ടുപോയിട്ടുണ്ട്.",
          resolutionMl: "തുടങ്ങുന്ന സമയവും അവസാന സമയവും രണ്ടും നൽകുക, അല്ലെങ്കിൽ സമയ നിയന്ത്രണമില്ലെങ്കിൽ രണ്ടും ഒഴിച്ചിടുക.",
        });
      } else if (pStart && pEnd && pStart === pEnd) {
        errors.push({
          field: "parentDailyTime",
          targetId: "tarbiyah-field-parentDailyTime",
          wizardStep: 3,
          workspaceTab: "settings",
          fieldLabelMl: "രക്ഷിതാവിന്റെ പ്രതിദിന സമയം",
          messageMl: `രക്ഷിതാവിന്റെ പ്രതിദിന ആരംഭ സമയവും അവസാന സമയവും ഒന്നുതന്നെയാണ് (${format12HourTime(pStart)}).`,
          resolutionMl: "ആരംഭ സമയത്തേക്കാൾ ശേഷമുള്ള അവസാന സമയം നൽകുക (ഉദാ: 07:00 PM മുതൽ 10:00 PM വരെ).",
        });
      }
    }

    if (hasDailyTeacher) {
      const { startTime: tStart, endTime: tEnd } = getEffectiveRoleDailyPair(
        daily,
        cycle.dailyTimeWindow,
        "teacher"
      );
      if ((tStart && !tEnd) || (!tStart && tEnd)) {
        errors.push({
          field: "teacherDailyTime",
          targetId: "tarbiyah-field-teacherDailyTime",
          wizardStep: 3,
          workspaceTab: "settings",
          fieldLabelMl: "ഉസ്താദിന്റെ പ്രതിദിന സമയം",
          messageMl: "ഉസ്താദിന്റെ പ്രതിദിന സമയത്തിൽ ആരംഭ സമയമോ അവസാന സമയമോ വിട്ടുപോയിട്ടുണ്ട്.",
          resolutionMl: "തുടങ്ങുന്ന സമയവും അവസാന സമയവും രണ്ടും നൽകുക, അല്ലെങ്കിൽ രണ്ടും ഒഴിച്ചിടുക.",
        });
      } else if (tStart && tEnd && tStart === tEnd) {
        errors.push({
          field: "teacherDailyTime",
          targetId: "tarbiyah-field-teacherDailyTime",
          wizardStep: 3,
          workspaceTab: "settings",
          fieldLabelMl: "ഉസ്താദിന്റെ പ്രതിദിന സമയം",
          messageMl: `ഉസ്താദിന്റെ പ്രതിദിന ആരംഭ സമയവും അവസാന സമയവും ഒന്നുതന്നെയാണ് (${format12HourTime(tStart)}).`,
          resolutionMl: "ആരംഭ സമയത്തേക്കാൾ ശേഷമുള്ള അവസാന സമയം നൽകുക (ഉദാ: 08:00 AM മുതൽ 11:00 AM വരെ).",
        });
      }
    }

    // Per-question custom daily overrides (only when enabled)
    activeQs.forEach((q) => {
      if (getQuestionCadence(q) !== "daily" || !q.dailyTimeBySide) return;
      (["parent", "teacher"] as const).forEach((side) => {
        if (side === "parent" && q.target === "teacher") return;
        if (side === "teacher" && q.target === "parent") return;
        const win = q.dailyTimeBySide?.[side];
        if (!win) return;
        const sT = (win.startTime || "").trim();
        const eT = (win.endTime || "").trim();
        const roleLabel = side === "parent" ? "രക്ഷിതാവ്" : "ഉസ്താദ്";
        if ((sT && !eT) || (!sT && eT)) {
          errors.push({
            field: "questionDailyTime",
            targetId: `tarbiyah-field-question-${q.id}`,
            wizardStep: 2,
            workspaceTab: "questions",
            fieldLabelMl: `"${q.titleMl}" (${roleLabel} പ്രത്യേക സമയം)`,
            messageMl: "ചോദ്യത്തിന്റെ പ്രത്യേക സമയത്തിൽ ആരംഭ സമയമോ അവസാന സമയമോ വിട്ടുപോയിട്ടുണ്ട്.",
            resolutionMl: "ചോദ്യം തിരുത്തി രണ്ടു സമയവും നൽകുകയോ പ്രത്യേക സമയം ഒഴിവാക്കുകയോ ചെയ്യുക.",
          });
        } else if (sT && eT && sT === eT) {
          errors.push({
            field: "questionDailyTime",
            targetId: `tarbiyah-field-question-${q.id}`,
            wizardStep: 2,
            workspaceTab: "questions",
            fieldLabelMl: `"${q.titleMl}" (${roleLabel} പ്രത്യേക സമയം)`,
            messageMl: `ചോദ്യത്തിന്റെ ആരംഭ സമയവും അവസാന സമയവും ഒന്നാണ് (${format12HourTime(sT)}).`,
            resolutionMl: "വ്യത്യസ്തമായ ആരംഭ/അവസാന സമയം നൽകുക അല്ലെങ്കിൽ ഡിഫോൾട്ട് സമയം ഉപയോഗിക്കുക.",
          });
        }
      });
    });

    if (programDays.length > 0 && Array.isArray(daily?.skippedDates)) {
      const skippedSet = new Set(daily.skippedDates);
      const remainingDays = programDays.filter((d) => !skippedSet.has(d.ymd));
      if (remainingDays.length === 0) {
        errors.push({
          field: "dailySkippedDates",
          targetId: "tarbiyah-field-dailySkippedDates",
          wizardStep: 3,
          workspaceTab: "settings",
          fieldLabelMl: "പ്രതിദിന ദിവസ കാർഡുകൾ",
          messageMl: "പ്രോഗ്രാമിലെ മുഴുവൻ ദിവസങ്ങളും അവധിയായി ഒഴിവാക്കിയിരിക്കുകയാണ്.",
          resolutionMl: "കുറഞ്ഞത് ഒരു ദിവസമെങ്കിലും 'തിരിച്ചെടുക്കുക' അമർത്തി സജീവമാക്കുക.",
        });
      }
    }
  }

  // 3b. Per-question special date/time window validation across ALL cadences (Daily, Weekly, Monthly, Term, Custom)
  activeQs.forEach((q) => {
    const sw = q.specialWindow;
    if (!sw || sw.enabled === false) return;
    const pairs: Array<{ label: string; startAt?: string; endAt?: string }> = [];
    const hasSideOverride = Boolean(sw.bySide?.parent || sw.bySide?.teacher);
    if (hasSideOverride) {
      if (q.target === "parent" || q.target === "both") {
        const ps = sw.bySide?.parent?.startAt || sw.startAt;
        const pe = sw.bySide?.parent?.endAt || sw.endAt;
        if (ps || pe) pairs.push({ label: "രക്ഷിതാവ്", startAt: ps, endAt: pe });
      }
      if (q.target === "teacher" || q.target === "both") {
        const ts = sw.bySide?.teacher?.startAt || sw.startAt;
        const te = sw.bySide?.teacher?.endAt || sw.endAt;
        if (ts || te) pairs.push({ label: "ഉസ്താദ്", startAt: ts, endAt: te });
      }
    } else if (sw.startAt || sw.endAt) {
      pairs.push({ label: "പ്രത്യേക സമയം", startAt: sw.startAt, endAt: sw.endAt });
    }

    pairs.forEach((p) => {
      if (!p.startAt || !p.endAt) return;
      const sMs = parseDeadlineTimestampMs(p.startAt);
      const eMs = parseDeadlineTimestampMs(p.endAt);
      if (sMs !== null && eMs !== null && eMs <= sMs) {
        errors.push({
          field: "questionDailyTime",
          targetId: `tarbiyah-field-question-${q.id}`,
          wizardStep: 2,
          workspaceTab: "questions",
          fieldLabelMl: `"${q.titleMl}" (${p.label})`,
          messageMl: "ചോദ്യത്തിന്റെ പ്രത്യേക സമയത്തിൽ അവസാനിക്കുന്ന തീയതി/സമയം തുടങ്ങുന്നതിനേക്കാൾ ശേഷമായിരിക്കണം.",
          resolutionMl: "ചോദ്യം തിരുത്തി ശരിയായ ആരംഭ/അവസാന തീയതിയും സമയവും നൽകുക.",
        });
      }
    });
  });

  // 4. Context-Aware Weekly Schedule & Per-Week Cards (ONLY when active Weekly questions exist)
  const weekly = cycle.cadenceSchedules?.weekly;
  if (hasWeekly && (!weekly || weekly.enabled !== false)) {
    if (hasWeeklyParent) {
      validateWeeklyRoleWindow(
        weekly?.parentWeeklyWindow,
        "രക്ഷിതാവിന്റെ",
        "parentWeeklyDefault",
        "tarbiyah-field-parentWeeklyDefault",
        errors
      );
    }
    if (hasWeeklyTeacher) {
      validateWeeklyRoleWindow(
        weekly?.teacherWeeklyWindow,
        "ഉസ്താദിന്റെ",
        "teacherWeeklyDefault",
        "tarbiyah-field-teacherWeeklyDefault",
        errors
      );
    }

    const skippedWeekSet = new Set(weekly?.skippedWeeks || []);
    if (programWeeks.length > 0) {
      const activeWeeks = programWeeks.filter((wk) => !skippedWeekSet.has(wk.weekKey));
      if (activeWeeks.length === 0) {
        errors.push({
          field: "weeklySkippedWeeks",
          targetId: "tarbiyah-field-weeklySkippedWeeks",
          wizardStep: 3,
          workspaceTab: "settings",
          fieldLabelMl: "ആഴ്ച കാർഡുകൾ",
          messageMl: "പ്രോഗ്രാമിലെ മുഴുവൻ ആഴ്ചകളും നീക്കം ചെയ്തിരിക്കുകയാണ്.",
          resolutionMl: "കുറഞ്ഞത് ഒരു ആഴ്ചയെങ്കിലും തിരിച്ചെടുക്കുക.",
        });
      }

      if (weekly?.weekOverrides) {
        activeWeeks.forEach((wk) => {
          const wkOv = weekly.weekOverrides?.[wk.weekKey];
          if (!wkOv) return;
          (["parent", "teacher"] as const).forEach((side) => {
            if (side === "parent" && !hasWeeklyParent) return;
            if (side === "teacher" && !hasWeeklyTeacher) return;
            const ov = wkOv[side];
            if (!ov) return;
            const roleLabel = side === "parent" ? "രക്ഷിതാവ്" : "ഉസ്താദ്";
            const roleDef = side === "parent" ? weekly.parentWeeklyWindow : weekly.teacherWeeklyWindow;
            const targetId = `tarbiyah-field-weeklyCard-${wk.weekKey}`;

            if (ov.startYmd && ov.endYmd && ov.startYmd > ov.endYmd) {
              errors.push({
                field: "weeklyCard",
                targetId,
                wizardStep: 3,
                workspaceTab: "settings",
                fieldLabelMl: `${wk.labelMl} (${roleLabel})`,
                messageMl: "ആഴ്ച തുടങ്ങുന്ന തീയതി അവസാന തീയതിയേക്കാൾ ശേഷമാണ്.",
                resolutionMl: `${wk.labelMl} കാർഡിൽ അവസാന തീയതി ആരംഭ തീയതിക്ക് ശേഷമാക്കുക അല്ലെങ്കിൽ 'ഡിഫോൾട്ടാക്കുക' അമർത്തുക.`,
              });
            }

            if (
              programStartYmd &&
              programEndYmd &&
              ((ov.startYmd && (ov.startYmd < programStartYmd || ov.startYmd > programEndYmd)) ||
                (ov.endYmd && (ov.endYmd < programStartYmd || ov.endYmd > programEndYmd)))
            ) {
              errors.push({
                field: "weeklyCard",
                targetId,
                wizardStep: 3,
                workspaceTab: "settings",
                fieldLabelMl: `${wk.labelMl} (${roleLabel})`,
                messageMl: `ആഴ്ചയ്ക്കായി നൽകിയ തീയതി പ്രോഗ്രാം കാലാവധിക്ക് (${programStartYmd} – ${programEndYmd}) പുറത്താണ്.`,
                resolutionMl: "ആഴ്ച തീയതി പ്രോഗ്രാം കാലാവധിക്കുള്ളിലാക്കുക അല്ലെങ്കിൽ മുകളിലെ പ്രോഗ്രാം തീയതി നീട്ടുക.",
              });
            }

            const effStart = ov.startTime !== undefined ? ov.startTime : roleDef?.startTime || "";
            const effEnd = ov.endTime !== undefined ? ov.endTime : roleDef?.endTime || "";
            if ((effStart && !effEnd) || (!effStart && effEnd)) {
              errors.push({
                field: "weeklyCard",
                targetId,
                wizardStep: 3,
                workspaceTab: "settings",
                fieldLabelMl: `${wk.labelMl} (${roleLabel} സമയം)`,
                messageMl: "ഈ ആഴ്ചയിൽ 'സമയം മുതൽ' അല്ലെങ്കിൽ 'സമയം വരെ' വിട്ടുപോയിട്ടുണ്ട്.",
                resolutionMl: "രണ്ടു സമയവും നൽകുക അല്ലെങ്കിൽ സമയ കളങ്ങൾ ശൂന്യമാക്കുക.",
              });
            } else if (effStart && effEnd) {
              const effStartYmd = ov.startYmd || "";
              const effEndYmd = ov.endYmd || "";
              const sameDateOrDay =
                effStartYmd && effEndYmd
                  ? effStartYmd === effEndYmd
                  : (ov.startDay ?? roleDef?.startDay) === (ov.endDay ?? roleDef?.endDay);
              if (sameDateOrDay && effStart >= effEnd) {
                errors.push({
                  field: "weeklyCard",
                  targetId,
                  wizardStep: 3,
                  workspaceTab: "settings",
                  fieldLabelMl: `${wk.labelMl} (${roleLabel} സമയം)`,
                  messageMl: `ഒരേ ദിവസത്തിൽ അവസാന സമയം (${format12HourTime(effEnd)}) ആരംഭ സമയത്തിന് (${format12HourTime(effStart)}) ശേഷമായിരിക്കണം.`,
                  resolutionMl: `${wk.labelMl} കാർഡിൽ 'സമയം വരെ' നീട്ടുക അല്ലെങ്കിൽ അവസാന തീയതി അടുത്ത ദിവസമാക്കുക.`,
                });
              }
            }
          });
        });
      }
    }
  }

  // 5. Custom Interval Buckets (every_2_days..every_6_days, biweekly, monthly)
  const customBuckets = Array.from(
    new Set(
      activeQs
        .map((q) => getQuestionCadenceBucket(q))
        .filter((b) => isCustomIntervalBucket(b))
    )
  );
  customBuckets.forEach((bucket) => {
    const sched = cycle.cadenceSchedules?.[bucket];
    if (sched?.enabled === false) return;
    const bucketLabel = getCadenceLabelMl(bucket);
    const slots = enumerateBucketIntervalSlots(cycle, bucket);
    const skippedSet = new Set(sched?.skippedSlots || []);
    const activeSlots = slots.filter((s) => !skippedSet.has(s.slotKey));

    if (slots.length > 0 && activeSlots.length === 0) {
      errors.push({
        field: `customBucket_${bucket}`,
        targetId: `tarbiyah-field-customBucket-${bucket}`,
        wizardStep: 3,
        workspaceTab: "settings",
        fieldLabelMl: `${bucketLabel} സ്ലോട്ടുകൾ`,
        messageMl: `${bucketLabel} വിഭാഗത്തിലെ മുഴുവൻ സ്ലോട്ടുകളും ഒഴിവാക്കിയിരിക്കുകയാണ്.`,
        resolutionMl: "കുറഞ്ഞത് ഒരു സ്ലോട്ടെങ്കിലും 'തിരിച്ചെടുക്കുക' അമർത്തി സജീവമാക്കുക.",
      });
    }

    activeSlots.forEach((s) => {
      const ov = sched?.slotOverrides?.[s.slotKey];
      if (!ov) return;
      const targetId = `tarbiyah-field-customSlot-${bucket}-${s.slotKey}`;
      if (ov.startYmd && ov.endYmd && ov.startYmd > ov.endYmd) {
        errors.push({
          field: `customSlot_${bucket}`,
          targetId,
          wizardStep: 3,
          workspaceTab: "settings",
          fieldLabelMl: `${s.labelMl} (${bucketLabel})`,
          messageMl: "സ്ലോട്ട് ആരംഭ തീയതി അവസാന തീയതിയേക്കാൾ ശേഷമാണ്.",
          resolutionMl: `${s.labelMl} കാർഡിൽ അവസാന തീയതി ആരംഭ തീയതിക്ക് ശേഷമാക്കുക.`,
        });
      }
      if (
        programStartYmd &&
        programEndYmd &&
        ((ov.startYmd && (ov.startYmd < programStartYmd || ov.startYmd > programEndYmd)) ||
          (ov.endYmd && (ov.endYmd < programStartYmd || ov.endYmd > programEndYmd)))
      ) {
        errors.push({
          field: `customSlot_${bucket}`,
          targetId,
          wizardStep: 3,
          workspaceTab: "settings",
          fieldLabelMl: `${s.labelMl} (${bucketLabel})`,
          messageMl: `സ്ലോട്ട് തീയതി പ്രോഗ്രാം കാലാവധിക്ക് (${programStartYmd} – ${programEndYmd}) പുറത്താണ്.`,
          resolutionMl: "സ്ലോട്ട് തീയതി പ്രോഗ്രാം കാലാവധിക്കുള്ളിലാക്കുക.",
        });
      }
      const effStart = (ov.startTime || "").trim();
      const effEnd = (ov.endTime || "").trim();
      if ((effStart && !effEnd) || (!effStart && effEnd)) {
        errors.push({
          field: `customSlot_${bucket}`,
          targetId,
          wizardStep: 3,
          workspaceTab: "settings",
          fieldLabelMl: `${s.labelMl} സമയം`,
          messageMl: "സ്ലോട്ട് സമയത്തിൽ 'സമയം മുതൽ' അല്ലെങ്കിൽ 'സമയം വരെ' വിട്ടുപോയിട്ടുണ്ട്.",
          resolutionMl: "രണ്ടു സമയവും നൽകുക അല്ലെങ്കിൽ ഒഴിച്ചിടുക.",
        });
      } else if (effStart && effEnd && s.startYmd === s.endYmd && effStart >= effEnd) {
        errors.push({
          field: `customSlot_${bucket}`,
          targetId,
          wizardStep: 3,
          workspaceTab: "settings",
          fieldLabelMl: `${s.labelMl} സമയം`,
          messageMl: `ഒരേ ദിവസത്തിൽ അവസാന സമയം (${format12HourTime(effEnd)}) ആരംഭ സമയത്തിന് (${format12HourTime(effStart)}) ശേഷമായിരിക്കണം.`,
          resolutionMl: "'സമയം വരെ' ആരംഭ സമയത്തേക്കാൾ ശേഷമാക്കുക.",
        });
      }
    });
  });

  // 6. Result Publish Config
  const pubCfg = cycle.resultPublishConfig;
  if (pubCfg?.mode === "scheduled") {
    const pubTs = parseDeadlineTimestampMs(pubCfg.scheduledAt);
    if (!pubCfg.scheduledAt || pubTs === null) {
      errors.push({
        field: "resultPublish",
        targetId: "tarbiyah-field-resultPublish",
        wizardStep: 3,
        workspaceTab: "settings",
        fieldLabelMl: "ഫലം പ്രസിദ്ധീകരിക്കുന്ന സമയം",
        messageMl: "'നിശ്ചിത സമയത്ത്' തിരഞ്ഞെടുത്തുവെങ്കിലും ഫലം പബ്ലിഷ് ആകുന്ന തീയതിയും സമയവും നൽകിയിട്ടില്ല.",
        resolutionMl: "ഫലം പബ്ലിഷ് ആകുന്ന തീയതി നൽകുക, അല്ലെങ്കിൽ 'സദർ നേരിട്ട്' തിരഞ്ഞെടുക്കുക.",
      });
    } else if (startTs !== null && pubTs < startTs) {
      errors.push({
        field: "resultPublish",
        targetId: "tarbiyah-field-resultPublish",
        wizardStep: 3,
        workspaceTab: "settings",
        fieldLabelMl: "ഫലം പ്രസിദ്ധീകരിക്കുന്ന സമയം",
        messageMl: "ഫലം പബ്ലിഷ് ആകുന്ന സമയം പ്രോഗ്രാം ആരംഭിക്കുന്നതിന് മുമ്പാണ് നൽകിയിരിക്കുന്നത്.",
        resolutionMl: "ഫലപ്രഖ്യാപന സമയം പ്രോഗ്രാം ആരംഭ തീയതിക്ക് ശേഷമുള്ളതായി തിരുത്തുക.",
      });
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

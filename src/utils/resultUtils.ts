import {
  StudentResultEntry,
  MadrasaExamResult,
  ExamResultSettings,
  SubjectRule,
  SubjectMarkSplitConfig,
  SubjectAssessmentComponent,
  TermBlueprintKey,
  ExamTermType,
  GradeRuleItem,
  ResultDisplayMode,
} from "../types";
import { getSubjectsForClass, normalizeClassKey } from "../data/subjectDirectory";

/**
 * Official Madrasa Board (Samastha) Grade Rules
 * As per official circular:
 * - 45 to 50: A+ (മുമ്താസ്)
 * - 40 to 44: A (ജയ്യിദ് ജിദ്ദൻ)
 * - 35 to 39: B+ (ജയ്യിദ് പ്ലസ്)
 * - 30 to 34: B (ജയ്യിദ്)
 * - 25 to 29: C+ (മഖ്ബൂൽ പ്ലസ്)
 * - 20 to 24: C (മഖ്ബൂൽ)
 * - 18 to 19: D+ (പാസ്സ്) -> Minimum Pass Grade
 * - 01 to 17: D (പരാജയം / തോറ്റു) -> Failed
 */
export const OFFICIAL_BOARD_GRADE_RULES: GradeRuleItem[] = [
  {
    id: "g_aplus",
    grade: "A+",
    label: "മുമ്താസ് (A+ Distinction)",
    minMark: 45,
    maxMark: 50,
    minPercentage: 90,
    maxPercentage: 100,
    isPass: true
  },
  {
    id: "g_a",
    grade: "A",
    label: "ജയ്യിദ് ജിദ്ദൻ (A First Class)",
    minMark: 40,
    maxMark: 44,
    minPercentage: 80,
    maxPercentage: 89,
    isPass: true
  },
  {
    id: "g_bplus",
    grade: "B+",
    label: "ജയ്യിദ് പ്ലസ് (B+ High Second)",
    minMark: 35,
    maxMark: 39,
    minPercentage: 70,
    maxPercentage: 79,
    isPass: true
  },
  {
    id: "g_b",
    grade: "B",
    label: "ജയ്യിദ് (B Second Class)",
    minMark: 30,
    maxMark: 34,
    minPercentage: 60,
    maxPercentage: 69,
    isPass: true
  },
  {
    id: "g_cplus",
    grade: "C+",
    label: "മഖ്ബൂൽ പ്ലസ് (C+ High Third)",
    minMark: 25,
    maxMark: 29,
    minPercentage: 50,
    maxPercentage: 59,
    isPass: true
  },
  {
    id: "g_c",
    grade: "C",
    label: "മഖ്ബൂൽ (C Third Class)",
    minMark: 20,
    maxMark: 24,
    minPercentage: 40,
    maxPercentage: 49,
    isPass: true
  },
  {
    id: "g_dplus",
    grade: "D+",
    label: "പാസ്സ് (D+ Pass)",
    minMark: 18,
    maxMark: 19,
    minPercentage: 36,
    maxPercentage: 39,
    isPass: true
  },
  {
    id: "g_d",
    grade: "D",
    label: "പരാജയം (D Not Passed / തോറ്റു)",
    minMark: 0,
    maxMark: 17,
    minPercentage: 0,
    maxPercentage: 35,
    isPass: false
  }
];

/**
 * Official Special Subject Rules (Rule 2 from Official Board circular):
 * ഖുർആൻ (ക്ലാസ് 2-7), തഫ്ഹീമുത്തിലാവ (ക്ലാസ് 1), ദുറൂസ് അറബി മലയാളം, കേട്ടെഴുത്ത്
 * എന്നിവയിൽ D+ ഗ്രേഡ് ലഭിച്ച് വിജയിക്കാൻ 20 മാർക്ക് നിർബന്ധമാണ്.
 */
export const OFFICIAL_SPECIAL_SUBJECT_RULES: Record<string, SubjectRule> = {
  "ഖുർആൻ": { subject: "ഖുർആൻ", maxMark: 50, passMark: 20 },
  "തഫ്ഹീമുത്തിലാവ": { subject: "തഫ്ഹീമുത്തിലാവ", maxMark: 50, passMark: 20 },
  "ദുറൂസ് അറബി മലയാളം": { subject: "ദുറൂസ് അറബി മലയാളം", maxMark: 50, passMark: 20 },
  "കേട്ടെഴുത്ത്": { subject: "കേട്ടെഴുത്ത്", maxMark: 50, passMark: 20 }
};

export const DEFAULT_EXAM_SETTINGS: ExamResultSettings = {
  defaultMaxMark: 50,
  defaultPassMark: 18,
  defaultWorkingDays: 180,
  classWorkingDays: {},
  subjectRules: { ...OFFICIAL_SPECIAL_SUBJECT_RULES }, // Default special 20-mark rules pre-configured
  gradeRules: [...OFFICIAL_BOARD_GRADE_RULES],
  displayMode: "marks_and_grades",
  showRank: false,
  showPercentage: true,
  showTotalMarks: true,
  showAttendance: true,
  showSubjectMarks: true,
  enableAnnualSplitMarks: false,
  ignoreCePracticalSplits: false,
  collapseAllSplitsToTe: false,
  useLocalMaxOverride: false,
  showSubMarksInReport: true,
  showSubColumnsInPrintMarklist: true,
  passCriteria: "all_subjects",
  publicSearchMethod: "dropdown",
  publicAccessMode: "direct",
  securityMode: "direct",
  accessPassword: "",
  requireCaptcha: true,
  scheduleEnabled: false,
  scheduledPublishTime: "",
  countdownTitle: "പരീക്ഷാ ഫലപ്രഖ്യാപനം ഉടൻ",
  publishedClasses: {},
  absentFail: true
};

export interface ResolvedSubjectAssessment {
  maxMark: number;
  passMark: number;
  components: SubjectAssessmentComponent[];
  hasSplit: boolean;
  source: "sadar_custom" | "superadmin_term" | "superadmin_default" | "board_default";
  rawBlueprintComponents: SubjectAssessmentComponent[];
  isCollapsedToFullTe: boolean;
}

function splitConfigToComponents(split: SubjectMarkSplitConfig): SubjectAssessmentComponent[] {
  const subKind = /ce|continuous|നിരന്തര/i.test(split.subLabelMl)
    ? "ce"
    : /prac|പ്രാക്ടിക്കൽ|oral/i.test(split.subLabelMl)
    ? "practical"
    : "sub_paper";
  return [
    { id: "te", kind: "te", labelMl: split.mainLabelMl || "എഴുത്ത് (TE)", max: split.mainMax },
    { id: "sub", kind: subKind, labelMl: split.subLabelMl || "ഉപപാഠം", max: split.subMax },
  ];
}

function collapseComponentsBySettings(
  components: SubjectAssessmentComponent[],
  maxMark: number,
  examSettings?: ExamResultSettings | null
): { components: SubjectAssessmentComponent[]; isCollapsed: boolean } {
  if (!components || components.length <= 1) {
    return {
      components:
        components && components.length === 1
          ? [{ ...components[0], max: maxMark }]
          : [{ id: "te", kind: "te", labelMl: "എഴുത്ത് (TE)", max: maxMark }],
      isCollapsed: false,
    };
  }

  if (examSettings?.ignoreCePracticalSplits) {
    if (examSettings?.collapseAllSplitsToTe) {
      return {
        components: [{ id: "te", kind: "te", labelMl: "എഴുത്ത് (TE)", max: maxMark }],
        isCollapsed: true,
      };
    }
    const kept = components.filter((c) => c.kind !== "ce" && c.kind !== "practical");
    const collapsedSum = components
      .filter((c) => c.kind === "ce" || c.kind === "practical")
      .reduce((sum, c) => sum + (c.max || 0), 0);

    if (collapsedSum > 0) {
      if (kept.length <= 1) {
        return {
          components: [{ id: "te", kind: "te", labelMl: kept[0]?.labelMl || "എഴുത്ത് (TE)", max: maxMark }],
          isCollapsed: true,
        };
      }
      const next = kept.map((c, idx) =>
        idx === 0 || c.kind === "te" ? { ...c, max: (c.max || 0) + collapsedSum } : { ...c }
      );
      return { components: next, isCollapsed: true };
    }
  }

  return { components: components.map((c) => ({ ...c })), isCollapsed: false };
}

export function resolveSubjectAssessment(
  subjectName: string,
  classLevel?: string,
  examTerm?: ExamTermType | string,
  examSettings?: ExamResultSettings | null
): ResolvedSubjectAssessment {
  const defaultMax = examSettings?.defaultMaxMark || 50;
  const defaultPass = examSettings?.defaultPassMark || 18;
  const fallbackComponents: SubjectAssessmentComponent[] = [
    { id: "te", kind: "te", labelMl: "എഴുത്ത് (TE)", max: defaultMax },
  ];

  if (!subjectName) {
    return {
      maxMark: defaultMax,
      passMark: defaultPass,
      components: fallbackComponents,
      hasSplit: false,
      source: "board_default",
      rawBlueprintComponents: fallbackComponents,
      isCollapsedToFullTe: false,
    };
  }

  const cleanTarget = subjectName.trim().toLowerCase();

  // 1. Find Madrasa-level SubjectRule
  let rule: SubjectRule | undefined = examSettings?.subjectRules?.[subjectName];
  if (!rule && examSettings?.subjectRules) {
    const matchedKey = Object.keys(examSettings.subjectRules).find(
      (k) => k.trim().toLowerCase() === cleanTarget
    );
    if (matchedKey) rule = examSettings.subjectRules[matchedKey];
  }

  // 2. Find SuperAdmin Syllabus SubjectItem & Blueprint for active term
  let matchedSub = classLevel
    ? getSubjectsForClass(normalizeClassKey(classLevel)).find(
        (s) =>
          s.nameMl.trim().toLowerCase() === cleanTarget ||
          s.nameEn.trim().toLowerCase() === cleanTarget
      )
    : undefined;

  if (!matchedSub && !classLevel) {
    for (let i = 1; i <= 12; i++) {
      const candidate = getSubjectsForClass(`Class ${i}`).find(
        (s) =>
          s.nameMl.trim().toLowerCase() === cleanTarget ||
          s.nameEn.trim().toLowerCase() === cleanTarget
      );
      if (candidate) {
        matchedSub = candidate;
        break;
      }
    }
  }

  const termKey: TermBlueprintKey =
    examTerm === "quarterly" || examTerm === "half_yearly" || examTerm === "annual" || examTerm === "model"
      ? examTerm
      : "default";

  const termBlueprint = matchedSub?.termBlueprints?.[termKey];
  const defaultBlueprint = matchedSub?.termBlueprints?.default;
  const activeSuperBlueprint = termBlueprint || defaultBlueprint;

  let resolvedMax = defaultMax;
  let resolvedPass = defaultPass;
  let rawComponents: SubjectAssessmentComponent[] = [];
  let source: ResolvedSubjectAssessment["source"] = "board_default";

  // Precedence Resolution:
  // A. Explicit Sadar per-subject custom override
  if (rule?.isCustomOverride) {
    resolvedMax = rule.maxMark || defaultMax;
    resolvedPass = rule.passMark || defaultPass;
    if (rule.components && rule.components.length > 0) {
      rawComponents = rule.components.map((c) => ({ ...c }));
    } else if (rule.markSplit?.enabled) {
      rawComponents = splitConfigToComponents(rule.markSplit);
      resolvedMax = rule.maxMark || rule.markSplit.mainMax + rule.markSplit.subMax;
    } else {
      rawComponents = [{ id: "te", kind: "te", labelMl: "എഴുത്ത് (TE)", max: resolvedMax }];
    }
    source = "sadar_custom";
  } else if (examSettings?.useLocalMaxOverride) {
    // B. Sadar applied global exam override / preset (e.g. Model Exam 25/30/100)
    resolvedMax = rule?.maxMark || defaultMax;
    resolvedPass = rule?.passMark || defaultPass;
    if (rule?.components && rule.components.length > 0) {
      rawComponents = rule.components.map((c) => ({ ...c }));
    } else if (rule?.markSplit?.enabled) {
      rawComponents = splitConfigToComponents(rule.markSplit);
    } else {
      rawComponents = [{ id: "te", kind: "te", labelMl: "എഴുത്ത് (TE)", max: resolvedMax }];
    }
    source = "sadar_custom";
  } else if (activeSuperBlueprint) {
    // C. SuperAdmin Term Blueprint or Default Blueprint
    resolvedMax = activeSuperBlueprint.maxMark || 50;
    resolvedPass = rule?.passMark || activeSuperBlueprint.passMark || defaultPass;
    rawComponents =
      activeSuperBlueprint.components && activeSuperBlueprint.components.length > 0
        ? activeSuperBlueprint.components.map((c) => ({ ...c }))
        : [{ id: "te", kind: "te", labelMl: "എഴുത്ത് (TE)", max: resolvedMax }];
    source = termBlueprint ? "superadmin_term" : "superadmin_default";
  } else if (rule?.components && rule.components.length > 0) {
    resolvedMax = rule.maxMark || defaultMax;
    resolvedPass = rule.passMark || defaultPass;
    rawComponents = rule.components.map((c) => ({ ...c }));
    source = "sadar_custom";
  } else if (rule?.markSplit?.enabled) {
    const legacyAllowed = rule.markSplit.examScope !== "annual_only" || Boolean(examSettings?.enableAnnualSplitMarks);
    resolvedMax = legacyAllowed ? rule.markSplit.mainMax + rule.markSplit.subMax : rule.maxMark || defaultMax;
    resolvedPass = rule.passMark || defaultPass;
    rawComponents = legacyAllowed
      ? splitConfigToComponents(rule.markSplit)
      : [{ id: "te", kind: "te", labelMl: "എഴുത്ത് (TE)", max: resolvedMax }];
    source = "sadar_custom";
  } else if (matchedSub?.markSplit?.enabled) {
    const legacyAllowed =
      matchedSub.markSplit.examScope !== "annual_only" || Boolean(examSettings?.enableAnnualSplitMarks);
    resolvedMax = legacyAllowed ? matchedSub.markSplit.mainMax + matchedSub.markSplit.subMax : rule?.maxMark || defaultMax;
    resolvedPass = rule?.passMark || defaultPass;
    rawComponents = legacyAllowed
      ? splitConfigToComponents(matchedSub.markSplit)
      : [{ id: "te", kind: "te", labelMl: "എഴുത്ത് (TE)", max: resolvedMax }];
    source = "superadmin_default";
  } else {
    resolvedMax = rule?.maxMark || defaultMax;
    resolvedPass = rule?.passMark || defaultPass;
    rawComponents = [{ id: "te", kind: "te", labelMl: "എഴുത്ത് (TE)", max: resolvedMax }];
    source = "board_default";
  }

  const collapsed = collapseComponentsBySettings(rawComponents, resolvedMax, examSettings);

  return {
    maxMark: resolvedMax,
    passMark: resolvedPass,
    components: collapsed.components,
    hasSplit: collapsed.components.length > 1,
    source,
    rawBlueprintComponents: rawComponents,
    isCollapsedToFullTe: collapsed.isCollapsed,
  };
}

/**
 * Helper to extract component score from either subjectComponentMarks or legacy subjectSubMarks
 */
export function getStudentComponentMarkValue(
  student: Pick<StudentResultEntry, "subjectComponentMarks" | "subjectSubMarks">,
  subject: string,
  component: SubjectAssessmentComponent,
  componentIndex: number
): number | null {
  const compMap = student.subjectComponentMarks?.[subject];
  if (compMap && compMap[component.id] !== undefined) {
    return compMap[component.id] ?? null;
  }
  const legacySub = student.subjectSubMarks?.[subject];
  if (legacySub) {
    if (componentIndex === 0 && legacySub.main !== undefined) return legacySub.main ?? null;
    if (componentIndex === 1 && legacySub.sub !== undefined) return legacySub.sub ?? null;
  }
  return null;
}

/**
 * Resolves the active manual SubjectMarkSplitConfig for legacy 2-part callers
 */
export function getActiveSubjectMarkSplit(
  subjectName: string,
  classLevel: string,
  examSettings?: ExamResultSettings | null,
  examTerm?: ExamTermType | string
): SubjectMarkSplitConfig | null {
  const resolved = resolveSubjectAssessment(subjectName, classLevel, examTerm, examSettings);
  if (!resolved.hasSplit || resolved.components.length !== 2) return null;
  return {
    enabled: true,
    mainLabelMl: resolved.components[0].labelMl,
    mainMax: resolved.components[0].max,
    subLabelMl: resolved.components[1].labelMl,
    subMax: resolved.components[1].max,
    examScope: "all",
  };
}

/**
 * Helper to determine grade and Malayalam label for a given score & max mark
 */
export function determineGradeFromScore(
  mark: number,
  maxMark: number,
  passMark: number,
  customRules?: GradeRuleItem[]
): {
  grade: string;
  gradeMalayalam: string;
  isPassed: boolean;
} {
  const rules = customRules && customRules.length > 0 ? customRules : OFFICIAL_BOARD_GRADE_RULES;
  const isPassed = mark >= passMark;
  const pct = maxMark > 0 ? Math.round((mark / maxMark) * 100) : 0;

  // If score failed the minimum pass mark (e.g. less than 18 or less than special 20 in Quran)
  if (!isPassed) {
    const failRule = rules.find(r => !r.isPass) || {
      grade: "D",
      label: "പരാജയം (D Not Passed)"
    };
    return {
      grade: failRule.grade,
      gradeMalayalam: failRule.label,
      isPassed: false
    };
  }

  // If passed: match against rules in order
  for (const rule of rules) {
    if (!rule.isPass) continue;

    let matches = false;
    if (maxMark === 50) {
      matches = mark >= rule.minMark && mark <= rule.maxMark;
    } else {
      matches = pct >= rule.minPercentage && pct <= rule.maxPercentage;
    }

    if (matches) {
      return {
        grade: rule.grade,
        gradeMalayalam: rule.label,
        isPassed: true
      };
    }
  }

  // Fallback if mark passed but fell between thresholds: lowest passing grade
  const lowestPassRule = [...rules].reverse().find(r => r.isPass);
  return {
    grade: lowestPassRule ? lowestPassRule.grade : "D+",
    gradeMalayalam: lowestPassRule ? lowestPassRule.label : "പാസ്സ് (D+ Pass)",
    isPassed: true
  };
}

/**
 * Helper to determine overall student grade from overall percentage
 */
export function determineOverallGradeFromPercentage(
  percentage: number,
  hasFailedAny: boolean,
  customRules?: GradeRuleItem[]
): {
  grade: string;
  gradeMalayalam: string;
} {
  const rules = customRules && customRules.length > 0 ? customRules : OFFICIAL_BOARD_GRADE_RULES;

  if (hasFailedAny) {
    const failRule = rules.find(r => !r.isPass) || {
      grade: "D",
      label: "പരാജയം (D Not Passed)"
    };
    return {
      grade: failRule.grade,
      gradeMalayalam: failRule.label
    };
  }

  for (const rule of rules) {
    if (!rule.isPass) continue;
    if (percentage >= rule.minPercentage && percentage <= rule.maxPercentage) {
      return {
        grade: rule.grade,
        gradeMalayalam: rule.label
      };
    }
  }

  const lowestPassRule = [...rules].reverse().find(r => r.isPass);
  return {
    grade: lowestPassRule ? lowestPassRule.grade : "D+",
    gradeMalayalam: lowestPassRule ? lowestPassRule.label : "പാസ്സ് (D+ Pass)"
  };
}

/**
 * Get subject-specific max mark and pass mark
 */
export function getSubjectMarkRules(
  subjectName: string, 
  settings?: ExamResultSettings,
  studentCustomMaxMarks?: Record<string, number>,
  classLevel?: string,
  examTerm?: ExamTermType | string
): { maxMark: number; passMark: number } {
  const normSub = subjectName.trim();
  const resolved = resolveSubjectAssessment(normSub, classLevel, examTerm, settings);
  const maxMark = studentCustomMaxMarks?.[normSub] || resolved.maxMark;
  return { maxMark, passMark: resolved.passMark };
}

/**
 * Check if a single subject score is passed
 */
export function evaluateSubjectScore(
  mark: number | null | undefined, 
  subjectName: string, 
  settings?: ExamResultSettings,
  studentCustomMaxMarks?: Record<string, number>,
  isExplicitAbsent?: boolean,
  classLevel?: string,
  examTerm?: ExamTermType | string
): {
  isPassed: boolean;
  isAbsent: boolean;
  isPending: boolean;
  maxMark: number;
  passMark: number;
  grade: string;
  gradeMalayalam: string;
} {
  const { maxMark, passMark } = getSubjectMarkRules(subjectName, settings, studentCustomMaxMarks, classLevel, examTerm);

  // If explicitly marked as absent
  if (isExplicitAbsent) {
    const isAbsentFail = settings?.absentFail !== false;
    return {
      isPassed: !isAbsentFail,
      isAbsent: true,
      isPending: false,
      maxMark,
      passMark,
      grade: "-",
      gradeMalayalam: isAbsentFail ? "ഹാജരായില്ല (Fail)" : "ഹാജരായില്ല (Abs)"
    };
  }

  // If mark is unentered (pending entry)
  if (mark === null || mark === undefined) {
    return {
      isPassed: false,
      isAbsent: false,
      isPending: true,
      maxMark,
      passMark,
      grade: "-",
      gradeMalayalam: "-"
    };
  }

  const gradeResult = determineGradeFromScore(mark, maxMark, passMark, settings?.gradeRules);

  return {
    isPassed: gradeResult.isPassed,
    isAbsent: false,
    isPending: false,
    maxMark,
    passMark,
    grade: gradeResult.grade,
    gradeMalayalam: gradeResult.gradeMalayalam
  };
}

/**
 * Calculate full student stats (totals, percentage, pass/fail, failed subjects, grade)
 */
export function calculateStudentOverallResult(
  subjectMarks: Record<string, number | null>,
  settings?: ExamResultSettings,
  studentCustomMaxMarks?: Record<string, number>,
  absentSubjects?: string[],
  classLevel?: string,
  examTerm?: ExamTermType | string
): {
  totalMarks: number;
  maxTotalMarks: number;
  percentage: number;
  overallResult: "passed" | "failed";
  failedSubjects: string[];
  grade: string;
  gradeMalayalam: string;
  scoredSubjectsCount: number;
  hasAnyAbsent: boolean;
  isPending: boolean;
} {
  const subjects = Object.keys(subjectMarks);
  let totalMarks = 0;
  let maxTotalMarks = 0;
  let scoredSubjectsCount = 0;
  const failedSubjects: string[] = [];
  let hasAnyAbsent = false;

  subjects.forEach(sub => {
    const mark = subjectMarks[sub];
    const isExplicitAbsent = Boolean(absentSubjects?.includes(sub));
    const { isPassed, isAbsent, maxMark } = evaluateSubjectScore(mark, sub, settings, studentCustomMaxMarks, isExplicitAbsent, classLevel, examTerm);

    maxTotalMarks += maxMark;

    if (typeof mark === "number" && !isNaN(mark) && !isExplicitAbsent) {
      totalMarks += mark;
      scoredSubjectsCount++;
      if (!isPassed) {
        failedSubjects.push(sub);
      }
    } else if (isAbsent) {
      hasAnyAbsent = true;
      // If absent, considered failed in that subject only if absentFail is enabled
      if (settings?.absentFail !== false) {
        failedSubjects.push(sub);
      }
    }
  });

  if (scoredSubjectsCount === 0) {
    const isAbsentFail = settings?.absentFail !== false;
    return {
      totalMarks: 0,
      maxTotalMarks: maxTotalMarks || subjects.length * (settings?.defaultMaxMark || 50),
      percentage: 0,
      overallResult: hasAnyAbsent ? (isAbsentFail ? "failed" : "passed") : "failed",
      failedSubjects,
      grade: hasAnyAbsent ? (isAbsentFail ? "ഹാജരായില്ല" : "Abs") : "-",
      gradeMalayalam: hasAnyAbsent ? (isAbsentFail ? "ഹാജരായില്ല (തോറ്റു)" : "ഹാജരായില്ല") : "മാർക്ക് നൽകിയിട്ടില്ല",
      scoredSubjectsCount: 0,
      hasAnyAbsent,
      isPending: !hasAnyAbsent
    };
  }

  const percentage = maxTotalMarks > 0 ? Math.round((totalMarks / maxTotalMarks) * 100) : 0;
  const hasFailedAny = failedSubjects.length > 0;
  const overallResult: "passed" | "failed" = hasFailedAny ? "failed" : "passed";

  const gradeEval = determineOverallGradeFromPercentage(percentage, hasFailedAny, settings?.gradeRules);

  return {
    totalMarks,
    maxTotalMarks,
    percentage,
    overallResult,
    failedSubjects,
    grade: gradeEval.grade,
    gradeMalayalam: gradeEval.gradeMalayalam,
    scoredSubjectsCount,
    hasAnyAbsent,
    isPending: false
  };
}

/**
 * Sort students strictly by canonical register order (Roll No / Admission No).
 * Guarantees that student order is stable, deterministic and never jumps around during mark entry.
 */
export function sortStudentsByRegisterOrder<T extends { rollNo?: string | number; admissionNumber?: string | number }>(
  students: T[]
): T[] {
  if (!Array.isArray(students) || students.length <= 1) return students;
  return [...students].sort((a, b) => {
    // 1. Compare rollNo if both have non-empty roll numbers
    const rawRollA = String(a.rollNo || "").trim();
    const rawRollB = String(b.rollNo || "").trim();
    if (rawRollA && rawRollB) {
      const numRollA = parseInt(rawRollA.replace(/\D/g, ""), 10);
      const numRollB = parseInt(rawRollB.replace(/\D/g, ""), 10);
      if (!isNaN(numRollA) && !isNaN(numRollB) && numRollA !== numRollB) {
        return numRollA - numRollB;
      }
      const strCmp = rawRollA.localeCompare(rawRollB, undefined, { numeric: true });
      if (strCmp !== 0) return strCmp;
    }

    // 2. Compare admissionNumber (numeric first, fallback natural string)
    const rawAdmA = String(a.admissionNumber || "").trim();
    const rawAdmB = String(b.admissionNumber || "").trim();
    if (rawAdmA && rawAdmB) {
      const numAdmA = parseInt(rawAdmA.replace(/\D/g, ""), 10);
      const numAdmB = parseInt(rawAdmB.replace(/\D/g, ""), 10);
      if (!isNaN(numAdmA) && !isNaN(numAdmB) && numAdmA !== numAdmB) {
        return numAdmA - numAdmB;
      }
      return rawAdmA.localeCompare(rawAdmB, undefined, { numeric: true });
    }

    return 0;
  });
}

/**
 * Assign ranks to students in a class WITHOUT altering the original student array order.
 * Ranks are calculated for published, passed students based on total marks descending.
 * The returned array maintains the exact same index and order as the input array,
 * completely preventing students from jumping or moving down when marks/absents are edited.
 */
export function assignClassRanks(students: StudentResultEntry[]): StudentResultEntry[] {
  if (!Array.isArray(students) || students.length === 0) return students;

  // Filter and sort a separate copy of passed/published students to compute ranks
  const eligiblePassed = [...students]
    .filter(st => st.status === "published" && st.overallResult === "passed")
    .sort((a, b) => (b.totalMarks || 0) - (a.totalMarks || 0));

  const rankMap = new Map<string, number>();
  let currentRank = 1;
  eligiblePassed.forEach((st, index) => {
    // If equal total marks, share the same rank
    if (index > 0 && (st.totalMarks || 0) === (eligiblePassed[index - 1].totalMarks || 0)) {
      const prevRank = rankMap.get(eligiblePassed[index - 1].studentId);
      rankMap.set(st.studentId, prevRank !== undefined ? prevRank : currentRank);
    } else {
      currentRank = index + 1;
      rankMap.set(st.studentId, currentRank);
    }
  });

  // Return the students in their EXACT ORIGINAL ARRAY ORDER with their rank property assigned
  return students.map(st => ({
    ...st,
    rank: rankMap.get(st.studentId)
  }));
}

const LOCAL_RESULTS_KEY = "madrasa_exam_results_store";

export function getExamTermLabelMl(term: ExamTermType): string {
  switch (term) {
    case "quarterly": return "പാദവാർഷിക പരീക്ഷ";
    case "half_yearly": return "അർദ്ധവാർഷിക പരീക്ഷ";
    case "annual": return "വാർഷിക പൊതുപരീക്ഷ";
    case "model": return "മോഡൽ പരീക്ഷ";
    default: return "പരീക്ഷ";
  }
}

export function getLocalMadrasaResults(madrasaId: string, timetableId?: string, requestedTerm?: ExamTermType): MadrasaExamResult {
  try {
    const storageKey = timetableId ? `${LOCAL_RESULTS_KEY}_${madrasaId}_${timetableId}` : `${LOCAL_RESULTS_KEY}_${madrasaId}`;
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed: MadrasaExamResult = JSON.parse(saved);
      if (!parsed.settings) {
        parsed.settings = DEFAULT_EXAM_SETTINGS;
      }
      if (!parsed.resultsByTerm) {
        parsed.resultsByTerm = {};
      }
      // Migrate legacy results to resultsByTerm
      const currentStoredTerm = parsed.term || "quarterly";
      if (!parsed.resultsByTerm[currentStoredTerm] && parsed.classes && Object.keys(parsed.classes).length > 0) {
        parsed.resultsByTerm[currentStoredTerm] = {
          examTitle: parsed.examTitle,
          classes: parsed.classes,
          classSubmissions: parsed.classSubmissions,
          updatedAt: parsed.updatedAt || new Date().toISOString()
        };
      }
      if (requestedTerm && requestedTerm !== parsed.term) {
        parsed.term = requestedTerm;
        const snapshot = parsed.resultsByTerm[requestedTerm];
        parsed.classes = snapshot?.classes || {};
        parsed.classSubmissions = snapshot?.classSubmissions || {};
        if (snapshot?.examTitle) {
          parsed.examTitle = snapshot.examTitle;
        } else {
          parsed.examTitle = `${getExamTermLabelMl(requestedTerm)} ഫലം ${parsed.academicYear ? parsed.academicYear.split("-")[1] || "" : "2026"}`.trim();
        }
      }
      return parsed;
    }
  } catch (e) {}

  const initialTerm = requestedTerm || "quarterly";
  const defaultTitle = `${getExamTermLabelMl(initialTerm)} ഫലം 2026`;

  return {
    id: `${madrasaId}_${timetableId || 'default'}_2026`,
    madrasaId: madrasaId || "my_madrasa",
    madrasaName: "മദ്റസ പരീക്ഷാ റിസൾട്ട്",
    examTitle: defaultTitle,
    academicYear: "2025-2026",
    term: initialTerm,
    timetableId: timetableId,
    settings: DEFAULT_EXAM_SETTINGS,
    classes: {},
    classSubmissions: {},
    resultsByTerm: {
      [initialTerm]: {
        examTitle: defaultTitle,
        classes: {},
        classSubmissions: {},
        isPublishedToParents: false,
        updatedAt: new Date().toISOString()
      }
    },
    isPubliclyPublished: false,
    updatedAt: new Date().toISOString()
  };
}

export function saveLocalMadrasaResults(data: MadrasaExamResult): void {
  try {
    const term = data.term || "quarterly";
    if (!data.resultsByTerm) {
      data.resultsByTerm = {};
    }
    const prevSnap = data.resultsByTerm[term];
    const isTermPub =
      prevSnap?.isPublishedToParents ??
      data.settings?.publishedTerms?.[term] ??
      data.isPubliclyPublished ??
      false;
    // Update isolated snapshot for current active term
    data.resultsByTerm[term] = {
      examTitle: data.examTitle,
      classes: data.classes,
      classSubmissions: data.classSubmissions,
      isPublishedToParents: Boolean(isTermPub),
      publishedAt: prevSnap?.publishedAt || (isTermPub ? data.publishedAt : undefined),
      updatedAt: new Date().toISOString()
    };

    const storageKey = data.timetableId ? `${LOCAL_RESULTS_KEY}_${data.madrasaId}_${data.timetableId}` : `${LOCAL_RESULTS_KEY}_${data.madrasaId}`;
    localStorage.setItem(storageKey, JSON.stringify(data));
    localStorage.setItem(LOCAL_RESULTS_KEY, JSON.stringify(data));
  } catch (e) {}
}



import {
  Student,
  StudentTarbiyahRecord,
  TarbiyahCycle,
  TarbiyahQuestion,
  computeTarbiyahQuestionMaxPoints,
  parseDobParts,
  recalculateStudentTarbiyahRecord,
} from "../types";
import { dispatchHubSyncEvent } from "./centralHubSync";

export type MeeladRuleMode = "class_and_dob" | "class_only" | "dob_only" | "manual";
export type MeeladGenderTrack = "male" | "female";
export type KiddiesSplitMode = "combined" | "split_1_2";
export type TeamGenderScope = "all" | "male" | "female";

export interface MeeladCategoryRule {
  id: string;
  name: string;        // Canonical stored name e.g. "കിഡ്ഡീസ് (Kiddies)"
  nameMl: string;      // Malayalam display name
  nameEn: string;      // English label
  genderScope: MeeladGenderTrack; // Strict Boys ("male") or Girls ("female") track
  classes: string[];   // e.g. ["Class 1", "Class 2"]
  maxAge?: number;     // Optional reference age e.g. 9, 12, 14
  cutoffDate?: string; // ISO YYYY-MM-DD — born ON or AFTER this date qualifies
  isManualOnly?: boolean; // e.g. General, Alumni
  notesMl?: string;
  order: number;
}

export interface MeeladRuleConfig {
  mode: MeeladRuleMode;
  kiddiesSplitMode: KiddiesSplitMode;
  rules: MeeladCategoryRule[];
  updatedAt: string;
}

export interface MadrasaTeam {
  id: string;        // Immutable stable key e.g. "team_1", "boys_team_1", "girls_team_1"
  name: string;      // Editable display name e.g. "ടീം A" -> "ഇമാം ഗസ്സാലി"
  shortCode: string; // e.g. "A", "B", "C"
  flagColor: string; // Hex color e.g. "#059669"
  genderScope?: TeamGenderScope; // "all" (shared) | "male" (Boys) | "female" (Girls)
}

export interface TeamSpiritConfig {
  enableInResults: boolean;
  enableInTarbiyah: boolean;
  separateGenderTeams: boolean; // false = shared teams, true = separate Boys & Girls team names
  hasAnsweredPrompt?: boolean;
}

export interface MeeladEvaluationResult {
  resolvedCategory: string;
  classCategory: string;
  dobCategory: string;
  isCutoffException: boolean;
  exceptionReasonMl: string;
  suggestedNextCategory: string;
  cutoffDateUsed?: string;
}

export interface TeamStandingRow {
  teamId: string;
  teamName: string;
  flagColor: string;
  genderScope: TeamGenderScope;
  studentCount: number;
  evaluatedCount: number;
  passedCount?: number;
  passPercent?: number;
  totalPoints: number;
  maxPoints: number;
  averagePercent: number;
}

export const MEELAD_STORAGE_KEYS = {
  RULES: "madrasa_meelad_rule_config_v1",
  TEAMS: "madrasa_teams_config_v1",
  TEAM_SPIRIT: "madrasa_team_spirit_config_v1",
} as const;

export const TEAM_FLAG_PALETTE: { nameMl: string; hex: string }[] = [
  { nameMl: "പച്ച (Emerald)", hex: "#059669" },
  { nameMl: "നീല (Blue)", hex: "#2563eb" },
  { nameMl: "മഞ്ഞ / ഓറഞ്ച് (Amber)", hex: "#d97706" },
  { nameMl: "ചുവപ്പ് (Rose)", hex: "#e11d48" },
  { nameMl: "വയലറ്റ് (Violet)", hex: "#7c3aed" },
  { nameMl: "ടീൽ (Teal)", hex: "#0d9488" },
  { nameMl: "ഇൻഡിഗോ (Indigo)", hex: "#4f46e5" },
  { nameMl: "കടുംചുവപ്പ് (Crimson)", hex: "#b91c1c" },
];

export const ALL_CLASSES_1_TO_12: string[] = Array.from(
  { length: 12 },
  (_, i) => `Class ${i + 1}`
);

export const DEFAULT_BOYS_MEELAD_RULES: MeeladCategoryRule[] = [
  {
    id: "boys_kiddies",
    name: "കിഡ്ഡീസ് (Kiddies)",
    nameMl: "കിഡ്ഡീസ്",
    nameEn: "Kiddies",
    genderScope: "male",
    classes: ["Class 1", "Class 2"],
    maxAge: 9,
    cutoffDate: "2017-08-01",
    order: 1,
  },
  {
    id: "boys_sub_junior",
    name: "സബ് ജൂനിയർ (Sub-Junior)",
    nameMl: "സബ് ജൂനിയർ",
    nameEn: "Sub-Junior",
    genderScope: "male",
    classes: ["Class 3", "Class 4"],
    maxAge: 12,
    cutoffDate: "2014-08-01",
    order: 2,
  },
  {
    id: "boys_junior",
    name: "ജൂനിയർ (Junior)",
    nameMl: "ജൂനിയർ",
    nameEn: "Junior",
    genderScope: "male",
    classes: ["Class 5", "Class 6"],
    maxAge: 14,
    cutoffDate: "2012-08-01",
    order: 3,
  },
  {
    id: "boys_senior",
    name: "സീനിയർ (Senior)",
    nameMl: "സീനിയർ",
    nameEn: "Senior",
    genderScope: "male",
    classes: ["Class 7", "Class 8"],
    maxAge: 16,
    cutoffDate: "2010-08-01",
    order: 4,
  },
  {
    id: "boys_super_senior",
    name: "സൂപ്പർ സീനിയർ (Super Senior)",
    nameMl: "സൂപ്പർ സീനിയർ",
    nameEn: "Super Senior",
    genderScope: "male",
    classes: ["Class 9", "Class 10", "Class 11", "Class 12"],
    maxAge: 20,
    cutoffDate: "2006-08-01",
    order: 5,
  },
  {
    id: "boys_general",
    name: "ജനറൽ (General)",
    nameMl: "ജനറൽ",
    nameEn: "General",
    genderScope: "male",
    classes: ["Class 5", "Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12"],
    isManualOnly: true,
    notesMl: "ആൺകുട്ടികളുടെ എല്ലാ ക്ലാസ്സുകളും (5 മുതൽ +2 വരെ, പ്രായപരിധി ഇല്ല)",
    order: 6,
  },
  {
    id: "boys_alumni",
    name: "അലുംനി (Alumni)",
    nameMl: "അലുംനി",
    nameEn: "Alumni",
    genderScope: "male",
    classes: [],
    maxAge: 25,
    cutoffDate: "2001-08-01",
    isManualOnly: true,
    notesMl: "SKIMVB പത്താംതരം പാസായവർ, മദ്റസ പരിധിയിൽ താമസിക്കുന്നവർ (മുഅല്ലിംകൾ ഒഴികെ)",
    order: 7,
  },
];

export const DEFAULT_GIRLS_MEELAD_RULES: MeeladCategoryRule[] = [
  {
    id: "girls_sub_junior",
    name: "സബ് ജൂനിയർ (Sub-Junior)",
    nameMl: "സബ് ജൂനിയർ",
    nameEn: "Sub-Junior",
    genderScope: "female",
    classes: ["Class 3", "Class 4"],
    order: 1,
  },
  {
    id: "girls_junior",
    name: "ജൂനിയർ (Junior)",
    nameMl: "ജൂനിയർ",
    nameEn: "Junior",
    genderScope: "female",
    classes: ["Class 5", "Class 6", "Class 7"],
    order: 2,
  },
  {
    id: "girls_senior",
    name: "സീനിയർ (Senior)",
    nameMl: "സീനിയർ",
    nameEn: "Senior",
    genderScope: "female",
    classes: ["Class 8", "Class 9", "Class 10", "Class 11", "Class 12"],
    maxAge: 18,
    cutoffDate: "2008-08-01",
    order: 3,
  },
  {
    id: "girls_general",
    name: "ജനറൽ (General)",
    nameMl: "ജനറൽ",
    nameEn: "General",
    genderScope: "female",
    classes: ["Class 5", "Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12"],
    isManualOnly: true,
    notesMl: "പെൺകുട്ടികളുടെ എല്ലാ ക്ലാസ്സുകളും (പ്രായപരിധി ഇല്ല)",
    order: 4,
  },
];

export const DEFAULT_MEELAD_RULES: MeeladCategoryRule[] = [
  ...DEFAULT_BOYS_MEELAD_RULES,
  ...DEFAULT_GIRLS_MEELAD_RULES,
];

export const DEFAULT_MEELAD_RULE_CONFIG: MeeladRuleConfig = {
  mode: "class_and_dob",
  kiddiesSplitMode: "combined",
  rules: DEFAULT_MEELAD_RULES,
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_MADRASA_TEAMS: MadrasaTeam[] = [
  { id: "team_1", name: "ടീം A", shortCode: "A", flagColor: "#059669", genderScope: "all" },
  { id: "team_2", name: "ടീം B", shortCode: "B", flagColor: "#2563eb", genderScope: "all" },
  { id: "team_3", name: "ടീം C", shortCode: "C", flagColor: "#d97706", genderScope: "all" },
];

export const DEFAULT_BOYS_TEAMS: MadrasaTeam[] = [
  { id: "boys_team_1", name: "ടീം A (ആൺ)", shortCode: "A", flagColor: "#059669", genderScope: "male" },
  { id: "boys_team_2", name: "ടീം B (ആൺ)", shortCode: "B", flagColor: "#2563eb", genderScope: "male" },
  { id: "boys_team_3", name: "ടീം C (ആൺ)", shortCode: "C", flagColor: "#d97706", genderScope: "male" },
];

export const DEFAULT_GIRLS_TEAMS: MadrasaTeam[] = [
  { id: "girls_team_1", name: "ടീം A (പെൺ)", shortCode: "A", flagColor: "#e11d48", genderScope: "female" },
  { id: "girls_team_2", name: "ടീം B (പെൺ)", shortCode: "B", flagColor: "#7c3aed", genderScope: "female" },
  { id: "girls_team_3", name: "ടീം C (പെൺ)", shortCode: "C", flagColor: "#0d9488", genderScope: "female" },
];

export const DEFAULT_TEAM_SPIRIT_CONFIG: TeamSpiritConfig = {
  enableInResults: false,
  enableInTarbiyah: false,
  separateGenderTeams: false,
  hasAnsweredPrompt: false,
};

/**
 * Convert any student DOB string into comparable ISO YYYY-MM-DD (or null).
 */
export function normalizeDobToIso(dob?: string): string | null {
  if (!dob) return null;
  const parts = parseDobParts(dob);
  if (!parts) return null;
  const y = parts.year.padStart(4, "0");
  const m = parts.month.padStart(2, "0");
  const d = parts.day.padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatIsoDateDDMMYYYY(iso?: string): string {
  if (!iso) return "";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function normalizeClassKey(raw?: string): string {
  const num = parseInt(String(raw || "").replace(/\D/g, ""), 10);
  if (!isNaN(num) && num >= 1 && num <= 12) return `Class ${num}`;
  return String(raw || "").trim();
}

/**
 * Toggle Kiddies cleanly between:
 * - "combined": Single Kiddies category (Class 1 & Class 2)
 * - "split_1_2": Kiddies 1 (Class 1) & Kiddies 2 (Class 2)
 */
export function applyKiddiesSplitMode(
  config: MeeladRuleConfig,
  targetMode: KiddiesSplitMode
): MeeladRuleConfig {
  const otherRules = config.rules.filter(
    (r) =>
      !(
        r.genderScope === "male" &&
        (r.id === "boys_kiddies" ||
          r.id === "boys_kiddies_1" ||
          r.id === "boys_kiddies_2" ||
          r.id === "kiddies" ||
          r.id === "kiddies_1" ||
          r.id === "kiddies_2")
      )
  );

  const existingKiddies = config.rules.find(
    (r) =>
      r.genderScope === "male" &&
      (r.id === "boys_kiddies" || r.id === "kiddies" || r.id === "boys_kiddies_2" || r.id === "kiddies_2")
  );
  const baseCutoff = existingKiddies?.cutoffDate || "2017-08-01";
  const m = baseCutoff.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const kids1Cutoff = m ? `${parseInt(m[1], 10) + 1}-${m[2]}-${m[3]}` : baseCutoff;

  const maleOthers = otherRules
    .filter((r) => r.genderScope === "male")
    .sort((a, b) => a.order - b.order);
  const femaleRules = otherRules
    .filter((r) => r.genderScope === "female")
    .sort((a, b) => a.order - b.order);

  let nextMaleRules: MeeladCategoryRule[];
  if (targetMode === "split_1_2") {
    const kids1: MeeladCategoryRule = {
      id: "boys_kiddies_1",
      name: "കിഡ്ഡീസ് 1 (Kids 1)",
      nameMl: "കിഡ്ഡീസ് 1",
      nameEn: "Kids 1",
      genderScope: "male",
      classes: ["Class 1"],
      maxAge: 8,
      cutoffDate: kids1Cutoff,
      order: 1,
    };
    const kids2: MeeladCategoryRule = {
      id: "boys_kiddies_2",
      name: "കിഡ്ഡീസ് 2 (Kids 2)",
      nameMl: "കിഡ്ഡീസ് 2",
      nameEn: "Kids 2",
      genderScope: "male",
      classes: ["Class 2"],
      maxAge: 9,
      cutoffDate: baseCutoff,
      order: 2,
    };
    nextMaleRules = [
      kids1,
      kids2,
      ...maleOthers.map((r, idx) => ({ ...r, order: idx + 3 })),
    ];
  } else {
    const combined: MeeladCategoryRule = {
      id: "boys_kiddies",
      name: "കിഡ്ഡീസ് (Kiddies)",
      nameMl: "കിഡ്ഡീസ്",
      nameEn: "Kiddies",
      genderScope: "male",
      classes: ["Class 1", "Class 2"],
      maxAge: 9,
      cutoffDate: baseCutoff,
      order: 1,
    };
    nextMaleRules = [
      combined,
      ...maleOthers.map((r, idx) => ({ ...r, order: idx + 2 })),
    ];
  }

  return {
    ...config,
    kiddiesSplitMode: targetMode,
    rules: [
      ...nextMaleRules,
      ...femaleRules.map((r, idx) => ({ ...r, order: idx + 1 })),
    ],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Migrate any legacy v1 rules (genderScope: "general" | "girls" | "all") into strict "male" | "female" tracks.
 */
export function migrateMeeladRuleConfig(raw: unknown): MeeladRuleConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_MEELAD_RULE_CONFIG;
  const obj = raw as Record<string, unknown>;
  const rawRules = Array.isArray(obj.rules) ? (obj.rules as Record<string, unknown>[]) : [];
  if (rawRules.length === 0) return DEFAULT_MEELAD_RULE_CONFIG;

  const migrated: MeeladCategoryRule[] = rawRules.map((r, idx) => {
    const legacyScope = String(r.genderScope || "male");
    const genderScope: MeeladGenderTrack =
      legacyScope === "female" || legacyScope === "girls" ? "female" : "male";

    // Clean legacy "ഗേൾസ് " prefix on girls category names so Girls tab looks clean
    const rawNameMl = String(r.nameMl || r.name || "");
    const cleanNameMl =
      genderScope === "female" ? rawNameMl.replace(/^ഗേൾസ്\s+/i, "").trim() : rawNameMl;
    const rawNameEn = String(r.nameEn || "");
    const cleanNameEn =
      genderScope === "female" ? rawNameEn.replace(/^Girls\s+/i, "").trim() : rawNameEn;
    const rawName = String(r.name || cleanNameMl);
    const cleanName =
      genderScope === "female"
        ? rawName.replace(/^ഗേൾസ്\s+/i, "").replace(/\(Girls\s+/i, "(").trim()
        : rawName;

    return {
      id: String(r.id || `rule_${idx + 1}`),
      name: cleanName || cleanNameMl,
      nameMl: cleanNameMl || cleanName,
      nameEn: cleanNameEn,
      genderScope,
      classes: Array.isArray(r.classes) ? r.classes.map(String) : [],
      maxAge: typeof r.maxAge === "number" ? r.maxAge : undefined,
      cutoffDate: typeof r.cutoffDate === "string" ? r.cutoffDate : undefined,
      isManualOnly: Boolean(r.isManualOnly),
      notesMl: typeof r.notesMl === "string" ? r.notesMl : undefined,
      order: typeof r.order === "number" ? r.order : idx + 1,
    };
  });

  // Ensure Girls track has at least a General category if migrated from older config
  const hasGirls = migrated.some((r) => r.genderScope === "female");
  const hasGirlsGeneral = migrated.some(
    (r) =>
      r.genderScope === "female" &&
      (r.id.includes("general") || r.nameMl.includes("ജനറൽ"))
  );
  if (!hasGirls) {
    migrated.push(...DEFAULT_GIRLS_MEELAD_RULES);
  } else if (!hasGirlsGeneral) {
    migrated.push({
      id: "girls_general",
      name: "ജനറൽ (General)",
      nameMl: "ജനറൽ",
      nameEn: "General",
      genderScope: "female",
      classes: ["Class 5", "Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12"],
      isManualOnly: true,
      notesMl: "പെൺകുട്ടികളുടെ എല്ലാ ക്ലാസ്സുകളും (പ്രായപരിധി ഇല്ല)",
      order: migrated.filter((r) => r.genderScope === "female").length + 1,
    });
  }

  const inferredSplit: KiddiesSplitMode =
    obj.kiddiesSplitMode === "split_1_2" ||
    migrated.some((r) => r.id === "boys_kiddies_1" || r.id === "kiddies_1")
      ? "split_1_2"
      : "combined";

  const mode = (["class_and_dob", "class_only", "dob_only", "manual"].includes(
    String(obj.mode)
  )
    ? obj.mode
    : "class_and_dob") as MeeladRuleMode;

  return {
    mode,
    kiddiesSplitMode: inferredSplit,
    rules: migrated,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
  };
}

/**
 * Pure Meelad Category Rule Evaluator — strict Boys ("male") vs Girls ("female") track.
 */
export function evaluateStudentMeeladCategory(
  student: Pick<Student, "dob" | "classLevel" | "gender" | "festivalCategory" | "festivalCategoryManual">,
  config: MeeladRuleConfig
): MeeladEvaluationResult {
  if (config.mode === "manual") {
    return {
      resolvedCategory: student.festivalCategory || "",
      classCategory: "",
      dobCategory: "",
      isCutoffException: false,
      exceptionReasonMl: "",
      suggestedNextCategory: "",
    };
  }

  const clsKey = normalizeClassKey(student.classLevel);
  const isoDob = normalizeDobToIso(student.dob);
  const track: MeeladGenderTrack = student.gender === "Female" ? "female" : "male";

  const trackAllRules = config.rules
    .filter((r) => r.genderScope === track)
    .sort((a, b) => a.order - b.order);

  const trackAutoRules = trackAllRules.filter((r) => !r.isManualOnly);
  const trackGeneralRule =
    trackAllRules.find((r) => r.id.includes("general") || r.nameMl.includes("ജനറൽ")) ||
    trackAllRules[trackAllRules.length - 1];

  // 1. Class-matching rule inside the student's own gender track
  const classRule = trackAutoRules.find((r) => r.classes.includes(clsKey));

  // 2. DOB-qualifying rule inside the student's own gender track
  const dobPool = trackAutoRules.filter((r) => r.cutoffDate);
  const sortedDobPool = [...dobPool].sort((a, b) =>
    String(b.cutoffDate || "").localeCompare(String(a.cutoffDate || ""))
  );

  let dobRule: MeeladCategoryRule | undefined;
  if (isoDob) {
    dobRule = sortedDobPool.find((r) => r.cutoffDate && isoDob >= r.cutoffDate);
    if (!dobRule && sortedDobPool.length > 0) {
      dobRule = trackGeneralRule || sortedDobPool[sortedDobPool.length - 1];
    }
  }

  const classCat = classRule?.name || "";
  const dobCat = dobRule?.name || "";

  if (config.mode === "class_only") {
    return {
      resolvedCategory: classCat,
      classCategory: classCat,
      dobCategory: dobCat,
      isCutoffException: false,
      exceptionReasonMl: "",
      suggestedNextCategory: classCat,
    };
  }

  if (config.mode === "dob_only") {
    const resolved = dobCat || classCat;
    return {
      resolvedCategory: resolved,
      classCategory: classCat,
      dobCategory: dobCat,
      isCutoffException: false,
      exceptionReasonMl: "",
      suggestedNextCategory: resolved,
    };
  }

  // Mode: "class_and_dob" (SKIMVB Standard)
  if (classRule && classRule.cutoffDate && isoDob && isoDob < classRule.cutoffDate) {
    const candidates = [
      ...trackAutoRules,
      ...(trackGeneralRule ? [trackGeneralRule] : []),
    ];
    const qualifyingNext =
      candidates.find(
        (r) =>
          r.order > classRule.order &&
          (!r.cutoffDate || isoDob >= r.cutoffDate)
      ) ||
      dobRule ||
      trackGeneralRule;

    const nextName = qualifyingNext?.name || dobCat || "ജനറൽ (General)";
    return {
      resolvedCategory: nextName,
      classCategory: classCat,
      dobCategory: nextName,
      isCutoffException: true,
      exceptionReasonMl: `ജനനത്തീയതി (${formatIsoDateDDMMYYYY(isoDob)}) ${classRule.nameMl} കട്ട്-ഓഫ് (${formatIsoDateDDMMYYYY(classRule.cutoffDate)}) ന് മുമ്പാണ്`,
      suggestedNextCategory: nextName,
      cutoffDateUsed: classRule.cutoffDate,
    };
  }

  return {
    resolvedCategory: classCat || dobCat,
    classCategory: classCat,
    dobCategory: dobCat,
    isCutoffException: false,
    exceptionReasonMl: "",
    suggestedNextCategory: classCat || dobCat,
    cutoffDateUsed: classRule?.cutoffDate,
  };
}

export function getCategoryOptionsForGender(
  config: MeeladRuleConfig,
  gender?: string
): string[] {
  const track: MeeladGenderTrack = gender === "Female" ? "female" : "male";
  return config.rules
    .filter((r) => r.genderScope === track)
    .sort((a, b) => a.order - b.order)
    .map((r) => r.name);
}

export function getAllCategoryOptions(config: MeeladRuleConfig): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  config.rules
    .slice()
    .sort((a, b) => a.order - b.order)
    .forEach((r) => {
      if (!seen.has(r.name)) {
        seen.add(r.name);
        out.push(r.name);
      }
    });
  return out;
}

/**
 * Ensure teams array contains proper teams for either shared ("all") or separate ("male" & "female") mode.
 */
export function ensureTeamsForGenderMode(
  current: MadrasaTeam[],
  separateGenderTeams: boolean
): MadrasaTeam[] {
  const normalized = current.map((t) => ({
    ...t,
    genderScope: (t.genderScope || "all") as TeamGenderScope,
  }));

  if (!separateGenderTeams) {
    const shared = normalized.filter((t) => t.genderScope === "all");
    if (shared.length >= 2) return normalized;
    return [...DEFAULT_MADRASA_TEAMS, ...normalized.filter((t) => t.genderScope !== "all")];
  }

  const male = normalized.filter((t) => t.genderScope === "male");
  const female = normalized.filter((t) => t.genderScope === "female");
  const shared = normalized.filter((t) => t.genderScope === "all");

  return [
    ...shared,
    ...(male.length >= 2 ? male : DEFAULT_BOYS_TEAMS),
    ...(female.length >= 2 ? female : DEFAULT_GIRLS_TEAMS),
  ];
}

/**
 * Get the active teams for a given scope ("all", "male", or "female").
 */
export function getTeamsByScope(
  teams: MadrasaTeam[],
  scope: TeamGenderScope
): MadrasaTeam[] {
  return teams.filter((t) => (t.genderScope || "all") === scope);
}

/**
 * Get the team list applicable to a specific student gender based on separateGenderTeams config.
 */
export function getTeamsForStudentGender(
  teams: MadrasaTeam[],
  separateGenderTeams: boolean,
  gender?: string
): MadrasaTeam[] {
  if (!separateGenderTeams) {
    const shared = getTeamsByScope(teams, "all");
    return shared.length > 0 ? shared : DEFAULT_MADRASA_TEAMS;
  }
  const targetScope: TeamGenderScope = gender === "Female" ? "female" : "male";
  const scoped = getTeamsByScope(teams, targetScope);
  if (scoped.length > 0) return scoped;
  return targetScope === "female" ? DEFAULT_GIRLS_TEAMS : DEFAULT_BOYS_TEAMS;
}

/**
 * Resize teams for a specific scope ("all" | "male" | "female") between 2 and 8,
 * preserving other scopes intact.
 */
export function resizeMadrasaTeamsByScope(
  allTeams: MadrasaTeam[],
  scope: TeamGenderScope,
  targetCount: number
): MadrasaTeam[] {
  const safeCount = Math.min(8, Math.max(2, targetCount));
  const letters = ["A", "B", "C", "D", "E", "F", "G", "H"];
  const currentInScope = getTeamsByScope(allTeams, scope);
  const others = allTeams.filter((t) => (t.genderScope || "all") !== scope);

  const prefix = scope === "male" ? "boys_team_" : scope === "female" ? "girls_team_" : "team_";
  const suffix = scope === "male" ? " (ആൺ)" : scope === "female" ? " (പെൺ)" : "";
  const colorOffset = scope === "female" ? 3 : 0;

  const nextScope: MadrasaTeam[] = [];
  for (let i = 0; i < safeCount; i++) {
    if (currentInScope[i]) {
      nextScope.push({ ...currentInScope[i], genderScope: scope });
    } else {
      const code = letters[i] || String(i + 1);
      const palette = TEAM_FLAG_PALETTE[(i + colorOffset) % TEAM_FLAG_PALETTE.length];
      nextScope.push({
        id: `${prefix}${i + 1}`,
        name: `ടീം ${code}${suffix}`,
        shortCode: code,
        flagColor: palette.hex,
        genderScope: scope,
      });
    }
  }
  return [...others, ...nextScope];
}

/**
 * Propagate team rename across all students matching team ID or old team name (respecting gender scope).
 */
export function propagateTeamRenameToStudents(
  students: Student[],
  teamId: string,
  oldName: string,
  newName: string,
  genderScope?: TeamGenderScope
): { updatedStudents: Student[]; changedCount: number } {
  const oldNorm = oldName.trim().toLowerCase();
  const nextName = newName.trim();
  let changedCount = 0;
  const updatedStudents = students.map((st) => {
    const matchesById = st.houseTeamId && st.houseTeamId === teamId;
    const genderMatches =
      !genderScope ||
      genderScope === "all" ||
      (genderScope === "female" ? st.gender === "Female" : st.gender !== "Female");
    const matchesByName =
      genderMatches &&
      st.houseTeam &&
      st.houseTeam.trim().toLowerCase() === oldNorm;
    if (matchesById || matchesByName) {
      if (st.houseTeam !== nextName || st.houseTeamId !== teamId) {
        changedCount++;
        return {
          ...st,
          houseTeam: nextName,
          houseTeamId: teamId,
          updatedAt: new Date().toISOString(),
        };
      }
    }
    return st;
  });
  return { updatedStudents, changedCount };
}

/**
 * Recalculate Meelad categories across all students.
 * Preserves manual overrides unless `overrideManual` is true.
 */
export function recalculateStudentsMeeladCategories(
  students: Student[],
  config: MeeladRuleConfig,
  options?: { overrideManual?: boolean }
): { updatedStudents: Student[]; changedCount: number } {
  const overrideManual = options?.overrideManual === true;
  let changedCount = 0;
  const updatedStudents = students.map((st) => {
    if (!overrideManual && st.festivalCategoryManual) return st;
    const evalRes = evaluateStudentMeeladCategory(st, config);
    if (evalRes.resolvedCategory !== (st.festivalCategory || "")) {
      changedCount++;
      return {
        ...st,
        festivalCategory: evalRes.resolvedCategory,
        festivalCategoryManual: overrideManual ? false : st.festivalCategoryManual,
        updatedAt: new Date().toISOString(),
      };
    }
    return st;
  });
  return { updatedStudents, changedCount };
}

// =========================================================================
// CANONICAL LOCAL STORAGE GETTERS / SETTERS + HUB SYNC BROADCAST
// =========================================================================

export function getStoredMeeladRuleConfig(): MeeladRuleConfig {
  try {
    const raw = localStorage.getItem(MEELAD_STORAGE_KEYS.RULES);
    if (raw) {
      return migrateMeeladRuleConfig(JSON.parse(raw));
    }
  } catch {}
  return DEFAULT_MEELAD_RULE_CONFIG;
}

export function saveStoredMeeladRuleConfig(config: MeeladRuleConfig, options?: { skipDispatch?: boolean }): void {
  try {
    localStorage.setItem(MEELAD_STORAGE_KEYS.RULES, JSON.stringify(config));
    localStorage.setItem(
      "madrasa_auto_meelad_category",
      config.mode === "manual" ? "false" : "true"
    );
    if (!options?.skipDispatch) {
      dispatchHubSyncEvent("central_hub", "profile_updated", { field: "meeladRuleConfig" });
    }
  } catch {}
}

export function getStoredMadrasaTeams(): MadrasaTeam[] {
  try {
    const raw = localStorage.getItem(MEELAD_STORAGE_KEYS.TEAMS);
    if (raw) {
      const parsed = JSON.parse(raw) as MadrasaTeam[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((t) => ({
          ...t,
          genderScope: (t.genderScope || "all") as TeamGenderScope,
        }));
      }
    }
  } catch {}
  return DEFAULT_MADRASA_TEAMS;
}

export function saveStoredMadrasaTeams(teams: MadrasaTeam[], options?: { skipDispatch?: boolean }): void {
  try {
    localStorage.setItem(MEELAD_STORAGE_KEYS.TEAMS, JSON.stringify(teams));
    if (!options?.skipDispatch) {
      dispatchHubSyncEvent("central_hub", "profile_updated", { field: "madrasaTeams" });
    }
  } catch {}
}

export function getStoredTeamSpiritConfig(): TeamSpiritConfig {
  try {
    const raw = localStorage.getItem(MEELAD_STORAGE_KEYS.TEAM_SPIRIT);
    if (raw) {
      const parsed = JSON.parse(raw) as TeamSpiritConfig;
      if (parsed && typeof parsed === "object") {
        return {
          enableInResults: Boolean(parsed.enableInResults),
          enableInTarbiyah: Boolean(parsed.enableInTarbiyah),
          separateGenderTeams: Boolean(parsed.separateGenderTeams),
          hasAnsweredPrompt: Boolean(parsed.hasAnsweredPrompt),
        };
      }
    }
  } catch {}
  return DEFAULT_TEAM_SPIRIT_CONFIG;
}

export function saveStoredTeamSpiritConfig(config: TeamSpiritConfig, options?: { skipDispatch?: boolean }): void {
  try {
    localStorage.setItem(MEELAD_STORAGE_KEYS.TEAM_SPIRIT, JSON.stringify(config));
    if (!options?.skipDispatch) {
      dispatchHubSyncEvent("central_hub", "profile_updated", { field: "teamSpiritConfig" });
    }
  } catch {}
}

export function findTeamForStudent(
  student: Pick<Student, "houseTeam" | "houseTeamId" | "gender"> | undefined,
  teams: MadrasaTeam[]
): MadrasaTeam | undefined {
  if (!student) return undefined;
  if (student.houseTeamId) {
    const byId = teams.find((t) => t.id === student.houseTeamId);
    if (byId) return byId;
  }
  const nameNorm = (student.houseTeam || "").trim().toLowerCase();
  if (!nameNorm) return undefined;
  const studentScope: TeamGenderScope = student.gender === "Female" ? "female" : "male";
  return (
    teams.find(
      (t) =>
        (t.genderScope === studentScope || !t.genderScope || t.genderScope === "all") &&
        (t.name.trim().toLowerCase() === nameNorm ||
          t.shortCode.trim().toLowerCase() === nameNorm)
    ) ||
    teams.find(
      (t) =>
        t.name.trim().toLowerCase() === nameNorm ||
        t.shortCode.trim().toLowerCase() === nameNorm
    )
  );
}

function getActiveTeamsForScoreboard(
  allTeams: MadrasaTeam[],
  separateGenderTeams: boolean
): MadrasaTeam[] {
  if (!separateGenderTeams) {
    const shared = getTeamsByScope(allTeams, "all");
    return shared.length > 0 ? shared : DEFAULT_MADRASA_TEAMS;
  }
  const male = getTeamsByScope(allTeams, "male");
  const female = getTeamsByScope(allTeams, "female");
  return [
    ...(male.length > 0 ? male : DEFAULT_BOYS_TEAMS),
    ...(female.length > 0 ? female : DEFAULT_GIRLS_TEAMS),
  ];
}

/**
 * Aggregate Exam Results by Madrasa Team for the opt-in Team Spirit Scoreboard.
 */
export function computeResultTeamStandings(
  workspaceStudents: Student[],
  resultRows: Array<{
    studentId: string;
    name: string;
    totalMarks: number;
    maxMarks: number;
    isPassed: boolean;
    isEvaluated: boolean;
  }>,
  teams: MadrasaTeam[],
  separateGenderTeams = getStoredTeamSpiritConfig().separateGenderTeams
): TeamStandingRow[] {
  const activeTeams = getActiveTeamsForScoreboard(teams, separateGenderTeams);
  const studentMap = new Map<string, Student>();
  workspaceStudents.forEach((s) => studentMap.set(s.id, s));

  const bucket = new Map<string, TeamStandingRow>();
  activeTeams.forEach((t) => {
    bucket.set(t.id, {
      teamId: t.id,
      teamName: t.name,
      flagColor: t.flagColor,
      genderScope: (t.genderScope || "all") as TeamGenderScope,
      studentCount: 0,
      evaluatedCount: 0,
      passedCount: 0,
      passPercent: 0,
      totalPoints: 0,
      maxPoints: 0,
      averagePercent: 0,
    });
  });

  resultRows.forEach((row) => {
    const st = studentMap.get(row.studentId);
    const team = findTeamForStudent(st, activeTeams);
    if (!team) return;
    const entry = bucket.get(team.id);
    if (!entry) return;
    entry.studentCount++;
    if (row.isEvaluated && row.maxMarks > 0) {
      entry.evaluatedCount++;
      entry.totalPoints += row.totalMarks;
      entry.maxPoints += row.maxMarks;
      if (row.isPassed) entry.passedCount = (entry.passedCount || 0) + 1;
    }
  });

  return Array.from(bucket.values())
    .map((entry) => ({
      ...entry,
      averagePercent:
        entry.maxPoints > 0
          ? Math.round((entry.totalPoints / entry.maxPoints) * 1000) / 10
          : 0,
      passPercent:
        entry.evaluatedCount > 0
          ? Math.round(((entry.passedCount || 0) / entry.evaluatedCount) * 100)
          : 0,
    }))
    .sort((a, b) => b.averagePercent - a.averagePercent || b.totalPoints - a.totalPoints);
}

/**
 * Aggregate Tarbiyah Evaluations by Madrasa Team for the opt-in Tarbiyah Team Leaderboard.
 */
export function computeTarbiyahTeamStandings(
  workspaceStudents: Student[],
  tarbiyahRecords: Record<
    string,
    Record<
      string,
      Partial<StudentTarbiyahRecord> & {
        totalScore: number;
        maxTotalScore: number;
        parentVerified?: boolean;
        teacherEvaluatedAt?: string;
      }
    >
  >,
  teams: MadrasaTeam[],
  separateGenderTeams = getStoredTeamSpiritConfig().separateGenderTeams,
  questions?: TarbiyahQuestion[] | null,
  cycle?: Partial<TarbiyahCycle> | null
): TeamStandingRow[] {
  const round2 = (n: number): number => (Number.isFinite(n) ? Number(n.toFixed(2)) : 0);
  const activeTeams = getActiveTeamsForScoreboard(teams, separateGenderTeams);
  const studentMap = new Map<string, Student>();
  workspaceStudents.forEach((s) => studentMap.set(s.id, s));

  const bucket = new Map<string, TeamStandingRow>();
  activeTeams.forEach((t) => {
    bucket.set(t.id, {
      teamId: t.id,
      teamName: t.name,
      flagColor: t.flagColor,
      genderScope: (t.genderScope || "all") as TeamGenderScope,
      studentCount: 0,
      evaluatedCount: 0,
      totalPoints: 0,
      maxPoints: 0,
      averagePercent: 0,
    });
  });

  // Count all active students belonging to each team (not only those with a record row)
  workspaceStudents.forEach((st) => {
    if (!st || st.isActive === false) return;
    const team = findTeamForStudent(st, activeTeams);
    if (!team) return;
    const entry = bucket.get(team.id);
    if (entry) entry.studentCount++;
  });

  const canRecalc = Array.isArray(questions) && questions.length > 0;
  const evaluatedRows: Array<{
    teamId: string;
    totalScore: number;
    maxTotalScore: number;
  }> = [];

  Object.values(tarbiyahRecords || {}).forEach((clsMap) => {
    Object.entries(clsMap || {}).forEach(([studentId, rawRec]) => {
      const st = studentMap.get(studentId);
      if (!st || st.isActive === false) return;
      const team = findTeamForStudent(st, activeTeams);
      if (!team || !rawRec) return;
      const rec = canRecalc
        ? recalculateStudentTarbiyahRecord(rawRec as StudentTarbiyahRecord, questions!, cycle)
        : rawRec;
      if (
        rec &&
        rec.maxTotalScore > 0 &&
        (rec.parentVerified || rec.teacherEvaluatedAt || rec.totalScore > 0)
      ) {
        evaluatedRows.push({
          teamId: team.id,
          totalScore: Number(rec.totalScore) || 0,
          maxTotalScore: Number(rec.maxTotalScore) || 0,
        });
      }
    });
  });

  // Fair cycle-wide denominator per evaluated student (seeded with cycle base max so
  // partial/zero-bonus rows cannot shrink the denominator below the cycle's enabled questions).
  const baseTeamMax = canRecalc
    ? round2(
        questions!
          .filter((q) => q && q.enabled !== false)
          .reduce((sum, q) => {
            const base = computeTarbiyahQuestionMaxPoints(q);
            const bonus =
              q.bonusConfig?.enabled && Number(q.bonusConfig.points) > 0
                ? Number(q.bonusConfig.points)
                : 0;
            const mult = q.target === "both" ? 2 : 1;
            return sum + (base + bonus) * mult;
          }, 0)
      )
    : 0;
  const fairTeamMax = evaluatedRows.reduce((max, r) => Math.max(max, r.maxTotalScore), baseTeamMax);

  evaluatedRows.forEach((row) => {
    const entry = bucket.get(row.teamId);
    if (!entry) return;
    entry.evaluatedCount++;
    entry.totalPoints = round2(entry.totalPoints + row.totalScore);
    entry.maxPoints = round2(entry.maxPoints + (fairTeamMax > 0 ? fairTeamMax : row.maxTotalScore));
  });

  return Array.from(bucket.values())
    .map((entry) => ({
      ...entry,
      averagePercent:
        entry.maxPoints > 0
          ? Math.min(100, Math.round((entry.totalPoints / entry.maxPoints) * 1000) / 10)
          : 0,
    }))
    .sort((a, b) => b.averagePercent - a.averagePercent || b.totalPoints - a.totalPoints);
}

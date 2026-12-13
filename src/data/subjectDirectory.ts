import { SubjectMarkSplitConfig, SubjectCategoryItem, SubjectTermBlueprint, TermBlueprintKey } from "../types";

export const DEFAULT_SUBJECT_CATEGORIES: SubjectCategoryItem[] = [
  { id: "quran", nameMl: "ഖുർആൻ / തജ്‌വീദ്", nameEn: "Quran", colorKey: "emerald", order: 1 },
  { id: "fiqh", nameMl: "ഫിഖ്ഹ്", nameEn: "Islamic Jurisprudence", colorKey: "sky", order: 2 },
  { id: "aqeeda", nameMl: "അഖീദ", nameEn: "Faith / Theology", colorKey: "amber", order: 3 },
  { id: "thareekh", nameMl: "താരീഖ്", nameEn: "Islamic History", colorKey: "purple", order: 4 },
  { id: "lisan", nameMl: "ലിസാൻ & അറബിക്", nameEn: "Arabic", colorKey: "indigo", order: 5 },
  { id: "akhlaq", nameMl: "അഖ്‌ലാഖ് & ദുആ", nameEn: "Morals", colorKey: "rose", order: 6 },
  { id: "general", nameMl: "ജനറൽ / സ്കൂൾ വിഷയങ്ങൾ", nameEn: "General", colorKey: "slate", order: 7 },
];

export interface SubjectItem {
  id: string;
  nameMl: string;
  nameEn: string;
  category: string;
  defaultOrder: number;
  isCustom?: boolean;
  markSplit?: SubjectMarkSplitConfig;
  termBlueprints?: Partial<Record<TermBlueprintKey, SubjectTermBlueprint>>;
}

export function normalizeClassKey(classStr: unknown): string {
  if (!classStr) return "Class 1";
  const str = String(classStr).trim();
  const cleaned = str.toLowerCase();

  if (cleaned.includes("+2") || cleaned.includes("plus two") || cleaned.includes("plus 2") || cleaned === "12" || cleaned.includes("class 12") || cleaned.includes("std 12")) {
    return "Class 12";
  }
  if (cleaned.includes("+1") || cleaned.includes("plus one") || cleaned.includes("plus 1") || cleaned === "11" || cleaned.includes("class 11") || cleaned.includes("std 11")) {
    return "Class 11";
  }

  const match = cleaned.match(/\d+/);
  if (match) {
    const num = parseInt(match[0], 10);
    if (num >= 1 && num <= 12) {
      return `Class ${num}`;
    }
  }

  return str;
}

export const DEFAULT_MASTER_SUBJECTS_DIRECTORY: Record<string, SubjectItem[]> = {
  "Class 1": [],
  "Class 2": [],
  "Class 3": [],
  "Class 4": [],
  "Class 5": [],
  "Class 6": [],
  "Class 7": [],
  "Class 8": [],
  "Class 9": [],
  "Class 10": [],
  "Class 11": [],
  "Class 12": [],
};

for (let i = 1; i <= 12; i++) {
  DEFAULT_MASTER_SUBJECTS_DIRECTORY[`${i}`] = DEFAULT_MASTER_SUBJECTS_DIRECTORY[`Class ${i}`];
}
DEFAULT_MASTER_SUBJECTS_DIRECTORY["+1"] = DEFAULT_MASTER_SUBJECTS_DIRECTORY["Class 11"];
DEFAULT_MASTER_SUBJECTS_DIRECTORY["+2"] = DEFAULT_MASTER_SUBJECTS_DIRECTORY["Class 12"];

export const MASTER_SUBJECTS_DIRECTORY = DEFAULT_MASTER_SUBJECTS_DIRECTORY;

const DIRECTORY_STORAGE_KEY = "madrasa_master_subjects_directory_custom";
const CATEGORIES_STORAGE_KEY = "madrasa_master_subject_categories_custom";

export function getSubjectCategories(): SubjectCategoryItem[] {
  try {
    const saved = localStorage.getItem(CATEGORIES_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return DEFAULT_SUBJECT_CATEGORIES;
}

export function getMasterSubjectsDirectory(): Record<string, SubjectItem[]> {
  try {
    const saved = localStorage.getItem(DIRECTORY_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === "object") {
        const result: Record<string, SubjectItem[]> = {};
        for (let i = 1; i <= 12; i++) {
          const cName = `Class ${i}`;
          const savedList = parsed[cName] || parsed[`${i}`];
          if (Array.isArray(savedList)) {
            result[cName] = savedList.map((s: SubjectItem, idx: number) => ({
              ...s,
              defaultOrder: s.defaultOrder || idx + 1,
              isCustom: true,
            }));
          } else {
            result[cName] = [];
          }
          result[`${i}`] = result[cName];
        }
        result["+1"] = result["Class 11"];
        result["+2"] = result["Class 12"];
        return result;
      }
    }
  } catch {}
  return DEFAULT_MASTER_SUBJECTS_DIRECTORY;
}

export function getSubjectsForClass(classLevel: string): SubjectItem[] {
  const currentDir = getMasterSubjectsDirectory();
  if (!classLevel) return [];
  const norm = normalizeClassKey(classLevel);
  if (currentDir[norm] && currentDir[norm].length > 0) return currentDir[norm];
  if (currentDir[classLevel] && currentDir[classLevel].length > 0) return currentDir[classLevel];
  return [];
}

export function getSeparatedSubjectsForClass(classLevel: string): {
  defaultSubjects: SubjectItem[];
  customSubjects: SubjectItem[];
  allSubjects: SubjectItem[];
} {
  const allSubjects = getSubjectsForClass(classLevel);
  return { defaultSubjects: [], customSubjects: allSubjects, allSubjects };
}

export const EXAM_TERMS = [
  { id: "quarterly", labelMl: "പാദവാർഷിക പരീക്ഷ (Quarterly)", labelEn: "Quarterly Exam", shortMl: "പാദവാർഷികം" },
  { id: "half_yearly", labelMl: "അർദ്ധവാർഷിക പരീക്ഷ (Half-Yearly)", labelEn: "Half-Yearly Exam", shortMl: "അർദ്ധവാർഷികം" },
  { id: "annual", labelMl: "കൊല്ലപ്പരീക്ഷ / വാർഷിക പരീക്ഷ (Annual)", labelEn: "Annual Exam", shortMl: "കൊല്ലപ്പരീക്ഷ" },
  { id: "model", labelMl: "മോഡൽ പരീക്ഷ (Model Exam)", labelEn: "Model Exam", shortMl: "മോഡൽ" },
] as const;

export function getDynamicAcademicYear(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  return month >= 4 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}

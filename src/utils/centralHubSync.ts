import {
  Student,
  CentralUsthad,
  UsthadCohortAssignment,
  UsthadPermissions,
  TombstoneEntry,
  UsthadTombstoneEntry,
  MadrasaExamResult,
  StudentResultEntry,
  ExamResultSettings,
  StudentTarbiyahRecord,
  StudentPinSourceType,
  SiblingSecurityMode,
  StudentSeatingSummary,
  SeatingResult,
  FeeRule,
  FeePaymentRecord,
  FeeRefundRecord,
  ClassSubmissionLock,
  ExamTermType,
  sanitizeAadhaarLast6,
  calculateMeeladCategory,
  deriveStudentPin,
  formatDobReadable,
  parseDobParts,
  getAllDobPartCandidates,
} from "../types";
import {
  loadSheetsConfig,
  pushFullWorkspaceToSheet,
  pullFullWorkspaceFromSheet,
  ackPatchesViaBridge,
} from "../services/googleSheetsDb";
import { collectStoredTarbiyahCycles as collectTarbiyahV2Cycles } from "./tarbiyahStore";

// =========================================================================
// CANONICAL LOCAL STORAGE KEYS (SINGLE SOURCE OF TRUTH)
// =========================================================================
export const HUB_KEYS = {
  STUDENTS: "madrasa_students",
  LEGACY_STUDENTS_V2: "madrasa_students_v2",
  DELETED_TOMBSTONES: "madrasa_deleted_students",
  CENTRAL_USTHADS: "madrasa_central_usthads",
  DELETED_USTHAD_TOMBSTONES: "madrasa_deleted_usthads",
  ACTIVE_USTHAD_SESSION: "madrasa_active_usthad_session",
  MADRASA_NAME: "madrasa_name",
  MADRASA_REG_NO: "madrasa_reg_no",
  MADRASA_PLACE: "madrasa_place",
  MADRASA_PHONE: "madrasa_whatsapp",
  ACADEMIC_YEAR: "madrasa_academic_year",
  AUTO_MEELAD_CATEGORY: "madrasa_auto_meelad_category",
  CLASS_DIVISIONS_MAP: "madrasa_class_divisions_map",
} as const;

export const DEFAULT_USTHAD_PERMISSIONS: UsthadPermissions = {
  canEditStudents: true,
  canResetParentPin: true,
  canEnterMarks: true,
  canManageTarbiyah: true,
  canCollectFees: true,
  canManageMeelad: false,
  canManageWithheld: true,
  canCreateFees: false,
  canEditWorkingDays: true,
  canUnlockParentEntry: false,
  canPrintClassReports: true,
};

export interface ClassDivisionEntry {
  id: string;
  division: string;
  boys: number;
  girls: number;
}

// =========================================================================
// NORMALIZATION & DETERMINISTIC IDENTITY ENGINE
// =========================================================================
export function normalizeHubClass(raw?: string | number | null): string {
  if (raw === undefined || raw === null) return "Class 1";
  const str = String(raw).trim();
  if (!str) return "Class 1";
  const digits = str.match(/\d+/);
  if (digits) return `Class ${parseInt(digits[0], 10)}`;
  const romanMap: Record<string, number> = {
    i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6,
    vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12,
  };
  const lower = str.toLowerCase().replace(/[^a-z]/g, "");
  if (romanMap[lower]) return `Class ${romanMap[lower]}`;
  return str.startsWith("Class ") ? str : `Class ${str}`;
}

export function normalizeUsthadDivisionScope(raw?: string | null): string {
  const clean = String(raw || "").trim();
  if (!clean || clean.toLowerCase() === "all") return "All";
  return clean.toUpperCase();
}

export function getUsthadAssignedCohorts(
  usthad?: Partial<CentralUsthad> | null
): UsthadCohortAssignment[] {
  if (!usthad) return [{ classLevel: "Class 1", division: "All" }];
  if (Array.isArray(usthad.assignedCohorts) && usthad.assignedCohorts.length > 0) {
    const seen = new Set<string>();
    const out: UsthadCohortAssignment[] = [];
    usthad.assignedCohorts.forEach((item) => {
      if (!item || !item.classLevel) return;
      const cls = normalizeHubClass(item.classLevel);
      const div = normalizeUsthadDivisionScope(item.division);
      const key = `${cls}::${div}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ classLevel: cls, division: div });
      }
    });
    // If a class already has "All", collapse individual divisions for that class
    const hasAllForClass = new Set(out.filter((c) => c.division === "All").map((c) => c.classLevel));
    const collapsed = out.filter((c) => c.division === "All" || !hasAllForClass.has(c.classLevel));
    if (collapsed.length > 0) return collapsed;
  }

  const fallbackDiv = normalizeUsthadDivisionScope(usthad.division || "All");
  const fallbackClasses =
    Array.isArray(usthad.assignedClasses) && usthad.assignedClasses.length > 0
      ? usthad.assignedClasses
          .filter((c): c is string => typeof c === "string" && Boolean(c.trim()))
          .map((c) => normalizeHubClass(c))
      : usthad.classLevel
      ? [normalizeHubClass(usthad.classLevel)]
      : ["Class 1"];
  const uniqueCls = Array.from(new Set(fallbackClasses));
  return uniqueCls.map((cls) => ({ classLevel: cls, division: fallbackDiv }));
}

export function getUsthadAssignedClasses(usthad?: Partial<CentralUsthad> | null): string[] {
  if (!usthad) return ["Class 1"];
  const cohorts = getUsthadAssignedCohorts(usthad);
  const clsList = cohorts.map((c) => c.classLevel);
  return clsList.length > 0 ? Array.from(new Set(clsList)) : ["Class 1"];
}

export function getUsthadDivisionsForClass(
  usthad: Partial<CentralUsthad> | null | undefined,
  classLevel: string
): string[] {
  const normCls = normalizeHubClass(classLevel);
  const cohorts = getUsthadAssignedCohorts(usthad).filter((c) => c.classLevel === normCls);
  if (cohorts.length === 0) return [];
  if (cohorts.some((c) => c.division === "All")) return ["All"];
  return Array.from(new Set(cohorts.map((c) => c.division)));
}

export function normalizeHubDivision(raw?: string | null): string {
  const clean = (raw || "").trim().toUpperCase();
  return clean || "A";
}

export function doesStudentMatchCohort(
  student: Partial<Student> | null | undefined,
  cohort: UsthadCohortAssignment
): boolean {
  if (!student || student.isActive === false) return false;
  if (normalizeHubClass(student.classLevel) !== normalizeHubClass(cohort.classLevel)) return false;
  const targetDiv = normalizeUsthadDivisionScope(cohort.division);
  if (targetDiv !== "All" && normalizeHubDivision(student.division) !== targetDiv) return false;
  return true;
}

export function doesStudentBelongToUsthad(
  student: Partial<Student> | null | undefined,
  usthad?: Partial<CentralUsthad> | null
): boolean {
  if (!student || student.isActive === false) return false;
  return getUsthadAssignedCohorts(usthad).some((cohort) => doesStudentMatchCohort(student, cohort));
}

export function isCohortInUsthadScope(
  usthad: Partial<CentralUsthad> | null | undefined,
  classLevel: string,
  division?: string | null
): boolean {
  const normCls = normalizeHubClass(classLevel);
  const normDiv = normalizeUsthadDivisionScope(division || "All");
  const cohorts = getUsthadAssignedCohorts(usthad);
  if (normDiv === "All") {
    return cohorts.some((c) => c.classLevel === normCls && c.division === "All");
  }
  return cohorts.some(
    (c) => c.classLevel === normCls && (c.division === "All" || c.division === normDiv)
  );
}

export function formatCohortShortLabel(cohort: UsthadCohortAssignment): string {
  const normCls = normalizeHubClass(cohort.classLevel);
  const num = normCls.replace(/\D/g, "");
  const div = normalizeUsthadDivisionScope(cohort.division);
  if (num) {
    return div === "All" ? `${num} (All)` : `${num}${div}`;
  }
  return div === "All" ? `${normCls} (All)` : `${normCls} ${div}`;
}

export function formatCohortFullLabel(cohort: UsthadCohortAssignment): string {
  const normCls = normalizeHubClass(cohort.classLevel);
  const mlCls = normCls.replace(/^Class\s+/i, "ക്ലാസ് ");
  const div = normalizeUsthadDivisionScope(cohort.division);
  return div === "All" ? `${mlCls} · എല്ലാ ഡിവിഷനുകളും` : `${mlCls} · ഡിവിഷൻ ${div}`;
}

export function formatUsthadAssignmentsSummary(
  usthad?: Partial<CentralUsthad> | null
): string {
  const cohorts = getUsthadAssignedCohorts(usthad);
  if (cohorts.length === 0) return "ക്ലാസ് 1";
  if (cohorts.length === 1) {
    return formatCohortFullLabel(cohorts[0]);
  }
  return cohorts.map(formatCohortShortLabel).join(" · ");
}

export function normalizeHubGender(raw?: string | null): "Male" | "Female" {
  const val = (raw || "").trim().toLowerCase();
  if (
    val === "female" ||
    val === "f" ||
    val === "girl" ||
    val === "girls" ||
    val === "പെൺ" ||
    val.includes("fem") ||
    val.includes("girl")
  ) {
    return "Female";
  }
  return "Male";
}

export function isPlaceholderStudent(s: Partial<Student>): boolean {
  if (!s) return false;
  if (s.isPlaceholder === true) return true;
  if (s.id && (s.id.startsWith("gen-b-") || s.id.startsWith("gen-g-") || s.id.startsWith("gen-"))) {
    return true;
  }
  const n = (s.name || "").trim();
  if (!n) return false;
  if (
    n.startsWith("റോൾ ") ||
    n.startsWith("Roll ") ||
    /^റോൾ\s*\d+/i.test(n) ||
    /^Roll #\d+/i.test(n) ||
    /^Class \d+[A-Z]? - (Boy|Girl) #\d+/i.test(n)
  ) {
    return true;
  }
  return false;
}

function slugToken(input: string): string {
  return (input || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_\u0D00-\u0D7F]/g, "");
}

/**
 * Generates a deterministic canonical ID so re-imports never create duplicate rows
 * even when Admission Number is left blank.
 */
export function buildDeterministicStudentId(s: {
  id?: string;
  samasthaId?: string;
  admissionNumber?: string;
  classLevel?: string;
  division?: string;
  name?: string;
  rollNo?: string | number;
}): string {
  if (s.id && !s.id.startsWith("tmp-") && !s.id.includes("undefined")) {
    return s.id;
  }
  const samId = (s.samasthaId || "").trim();
  if (samId) return `stu-sam-${slugToken(samId)}`;
  const adm = (s.admissionNumber || "").trim();
  if (adm && !adm.startsWith("ADM-")) return `stu-adm-${slugToken(adm)}`;

  const cls = normalizeHubClass(s.classLevel);
  const div = normalizeHubDivision(s.division);
  const nameKey = slugToken(s.name || "student") || "student";
  const rollKey = slugToken(String(s.rollNo || ""));
  return `stu-${slugToken(cls)}-${slugToken(div)}-${nameKey}${rollKey ? `-${rollKey}` : ""}`;
}

export function sanitizeStudentRecord(
  s: Partial<Student>,
  options?: { autoCalculateMeeladCategory?: boolean }
): Student {
  const autoCat = options?.autoCalculateMeeladCategory ?? getAutoMeeladCategorySetting();
  const classLevel = normalizeHubClass(s.classLevel || (s as any).class);
  const division = normalizeHubDivision(s.division);
  const gender = normalizeHubGender(s.gender);
  const cleanAadhaar = sanitizeAadhaarLast6(s.aadhaar);
  const admissionNumber = String(s.admissionNumber || "").trim();
  const rollVal = s.rollNo ?? s.rollNumber;
  const dob = (s.dob || "").trim();
  const customPin = (s.customPin || "").trim();

  const existingCat = (s.festivalCategory || "").trim();
  const festivalCategory =
    existingCat || (autoCat ? calculateMeeladCategory(dob, classLevel, true) : "");

  const derivedPin = deriveStudentPin(
    {
      aadhaar: cleanAadhaar,
      dob,
      admissionNumber,
      rollNo: rollVal,
      accessPin: s.accessPin,
      customPin,
    },
    "aadhaar_last6"
  );

  const resolvedId = buildDeterministicStudentId({
    id: s.id,
    samasthaId: s.samasthaId,
    admissionNumber,
    classLevel,
    division,
    name: s.name,
    rollNo: rollVal,
  });

  return {
    ...s,
    id: resolvedId,
    admissionNumber,
    rollNo: rollVal,
    rollNumber: rollVal,
    name: (s.name || "").trim(),
    gender,
    classLevel,
    division,
    shift: (s.shift || "Shift 1").trim() || "Shift 1",
    dob,
    fatherName: (s.fatherName || "").trim(),
    phone: (s.phone || "").trim(),
    address: (s.address || "").trim(),
    aadhaar: cleanAadhaar,
    samasthaId: (s.samasthaId || "").trim() || undefined,
    customPin: customPin || undefined,
    accessPin: customPin || (s.accessPin || "").trim() || derivedPin,
    familyId: (s.familyId || "").trim() || undefined,
    isActive: s.isActive !== false,
    isPlaceholder: s.isPlaceholder === true ? isPlaceholderStudent(s) : false,
    festivalCategory,
    houseTeam: (s.houseTeam || "").trim() || undefined,
    updatedAt: s.updatedAt || new Date().toISOString(),
  };
}

// =========================================================================
// CANONICAL MERGE & ZERO-GHOST IDENTITY RESOLUTION
// =========================================================================
function findMatchingIndex(list: Student[], candidate: Student): number {
  const cSam = (candidate.samasthaId || "").trim().toLowerCase();
  if (cSam) {
    const idx = list.findIndex((x) => (x.samasthaId || "").trim().toLowerCase() === cSam);
    if (idx !== -1) return idx;
  }

  const cAdm = (candidate.admissionNumber || "").trim().toLowerCase();
  if (cAdm && !cAdm.startsWith("adm-")) {
    const idx = list.findIndex((x) => (x.admissionNumber || "").trim().toLowerCase() === cAdm);
    if (idx !== -1) return idx;
  }

  if (candidate.id) {
    const idx = list.findIndex((x) => x.id === candidate.id);
    if (idx !== -1) return idx;
  }

  const cCls = normalizeHubClass(candidate.classLevel);
  const cDiv = normalizeHubDivision(candidate.division);
  const cName = (candidate.name || "").trim().toLowerCase();
  const cRoll = String(candidate.rollNo ?? candidate.rollNumber ?? "").trim().toLowerCase();

  if (cName) {
    const idx = list.findIndex((x) => {
      const sameCohort =
        normalizeHubClass(x.classLevel) === cCls &&
        normalizeHubDivision(x.division) === cDiv &&
        (x.name || "").trim().toLowerCase() === cName;
      if (!sameCohort) return false;
      const xRoll = String(x.rollNo ?? x.rollNumber ?? "").trim().toLowerCase();
      if (cRoll && xRoll) return cRoll === xRoll;
      return true;
    });
    if (idx !== -1) return idx;
  }

  return -1;
}

function pickNewerPinReset(
  a?: Student["pinResetRequest"],
  b?: Student["pinResetRequest"]
): Student["pinResetRequest"] | undefined {
  if (!a) return b;
  if (!b) return a;
  const tsA = Math.max(
    a.reviewedAt ? Date.parse(a.reviewedAt) || 0 : 0,
    a.requestedAt ? Date.parse(a.requestedAt) || 0 : 0
  );
  const tsB = Math.max(
    b.reviewedAt ? Date.parse(b.reviewedAt) || 0 : 0,
    b.requestedAt ? Date.parse(b.requestedAt) || 0 : 0
  );
  return tsB >= tsA ? b : a;
}

export function mergeMasterStudents(
  existing: Student[],
  incoming: Partial<Student>[],
  tombstones: TombstoneEntry[] = [],
  options?: { autoCalculateMeeladCategory?: boolean; allowTombstoneRevive?: boolean }
): Student[] {
  const deletedIds = new Set(tombstones.map((t) => t.studentId));
  const result: Student[] = [];

  // 1. Normalize existing first (and drop tombstoned entries)
  (existing || []).forEach((raw) => {
    if (!raw || (!raw.name && !raw.id)) return;
    if (deletedIds.has(raw.id) && !options?.allowTombstoneRevive) return;
    const clean = sanitizeStudentRecord(raw, options);
    const matchIdx = findMatchingIndex(result, clean);
    if (matchIdx !== -1) {
      const prev = result[matchIdx];
      result[matchIdx] = sanitizeStudentRecord(
        {
          ...prev,
          ...clean,
          id: prev.id,
          customPin: clean.customPin || prev.customPin,
          pinResetRequest: pickNewerPinReset(prev.pinResetRequest, clean.pinResetRequest),
          familyId: clean.familyId || prev.familyId,
          aadhaar: clean.aadhaar || prev.aadhaar,
          dob: clean.dob || prev.dob,
          fatherName: clean.fatherName || prev.fatherName,
          phone: clean.phone || prev.phone,
          address: clean.address || prev.address,
          samasthaId: clean.samasthaId || prev.samasthaId,
        },
        options
      );
    } else {
      result.push(clean);
    }
  });

  // 2. Merge incoming records in-place
  (incoming || []).forEach((raw) => {
    if (!raw || (!raw.name && !raw.id)) return;
    const clean = sanitizeStudentRecord(raw, options);
    if (deletedIds.has(clean.id) && !options?.allowTombstoneRevive) return;

    const matchIdx = findMatchingIndex(result, clean);
    if (matchIdx !== -1) {
      const prev = result[matchIdx];
      const newestPinReq = pickNewerPinReset(prev.pinResetRequest, clean.pinResetRequest);
      const keepPrevApprovedPin =
        prev.pinResetRequest?.status === "approved" &&
        newestPinReq === prev.pinResetRequest &&
        prev.customPin;
      result[matchIdx] = sanitizeStudentRecord(
        {
          ...prev,
          ...clean,
          id: prev.id, // Preserve original canonical studentId so marks/tarbiyah links never break!
          admissionNumber: clean.admissionNumber || prev.admissionNumber,
          rollNo: clean.rollNo ?? prev.rollNo,
          rollNumber: clean.rollNumber ?? prev.rollNumber,
          dob: clean.dob || prev.dob,
          aadhaar: clean.aadhaar || prev.aadhaar,
          fatherName: clean.fatherName || prev.fatherName,
          phone: clean.phone || prev.phone,
          address: clean.address || prev.address,
          samasthaId: clean.samasthaId || prev.samasthaId,
          customPin: keepPrevApprovedPin
            ? prev.customPin
            : clean.customPin !== undefined
            ? clean.customPin
            : prev.customPin,
          pinResetRequest: newestPinReq,
          familyId: clean.familyId !== undefined ? clean.familyId : prev.familyId,
          houseTeam: clean.houseTeam || prev.houseTeam,
          festivalCategory: clean.festivalCategory || prev.festivalCategory,
          isPlaceholder: false,
          updatedAt: new Date().toISOString(),
        },
        options
      );
    } else {
      result.push(clean);
    }
  });

  return result;
}

export function cleanDuplicateAndPlaceholderStudents(
  students: Student[],
  removePlaceholders: boolean = true
): { cleaned: Student[]; removedPlaceholders: number; mergedDuplicates: number } {
  let removedPlaceholders = 0;
  const nonPlaceholders = removePlaceholders
    ? students.filter((s) => {
        if (isPlaceholderStudent(s)) {
          removedPlaceholders++;
          return false;
        }
        return true;
      })
    : students;

  const merged = mergeMasterStudents(nonPlaceholders, []);
  const mergedDuplicates = Math.max(0, nonPlaceholders.length - merged.length);
  return { cleaned: merged, removedPlaceholders, mergedDuplicates };
}

// =========================================================================
// CASCADING RECONCILE FOR RESULT SUITE & TARBIYAH SUITE (ATOMIC MOVE + DELETE)
// =========================================================================
function matchesMasterRecord(
  entry: { studentId?: string; admissionNumber?: string; samasthaId?: string; name?: string },
  master: Student
): boolean {
  if (entry.studentId && master.id && entry.studentId === master.id) return true;
  const eSam = (entry.samasthaId || "").trim().toLowerCase();
  const mSam = (master.samasthaId || "").trim().toLowerCase();
  if (eSam && mSam && eSam === mSam) return true;
  const eAdm = (entry.admissionNumber || "").trim().toLowerCase();
  const mAdm = (master.admissionNumber || "").trim().toLowerCase();
  if (eAdm && mAdm && !eAdm.startsWith("adm-") && eAdm === mAdm) return true;
  return false;
}

export function reconcileResultsWithMasterStudents(
  currentClasses: Record<string, StudentResultEntry[]>,
  masterStudents: Student[],
  tombstones: TombstoneEntry[],
  settings: ExamResultSettings,
  getClassSubjectNames: (cls: string) => string[],
  calculateOverall: (
    subjectMarks: Record<string, number | null>,
    settings: ExamResultSettings,
    maxMarks?: Record<string, number>,
    absentSubjects?: string[]
  ) => any
): { nextClasses: Record<string, StudentResultEntry[]>; changed: boolean } {
  const deletedSet = new Set(tombstones.map((t) => t.studentId));
  const pinSource = settings.studentPinSource || "dob";

  // Gather all existing result entries across ALL classes so class moves carry marks cleanly
  const existingEntries: StudentResultEntry[] = [];
  Object.values(currentClasses || {}).forEach((arr) => {
    if (Array.isArray(arr)) existingEntries.push(...arr);
  });

  const masterIdSet = new Set(masterStudents.map((m) => m.id));
  const nextClasses: Record<string, StudentResultEntry[]> = {};
  const consumedEntryRefs = new Set<StudentResultEntry>();
  let changed = false;

  // 1. Place every active master student in their authoritative class & division
  masterStudents.forEach((ws) => {
    if (deletedSet.has(ws.id) || ws.isActive === false) return;
    const cls = normalizeHubClass(ws.classLevel);
    if (!nextClasses[cls]) nextClasses[cls] = [];

    // Find any previous entry for this student (even if it lived in a different class!)
    const prevEntry = existingEntries.find(
      (e) =>
        matchesMasterRecord(e, ws) ||
        (!e.admissionNumber &&
          !ws.admissionNumber &&
          (e.name || "").trim().toLowerCase() === ws.name.trim().toLowerCase() &&
          normalizeHubClass(e.classLevel) === cls)
    );

    if (prevEntry) {
      consumedEntryRefs.add(prevEntry);
      if (normalizeHubClass(prevEntry.classLevel) !== cls) {
        changed = true; // Atomic class move!
      }
    } else {
      changed = true;
    }

    const defaultSubs = getClassSubjectNames(cls);
    const marksMap: Record<string, number | null> = prevEntry?.subjectMarks
      ? { ...prevEntry.subjectMarks }
      : {};
    defaultSubs.forEach((sub) => {
      if (!(sub in marksMap)) marksMap[sub] = null;
    });

    const evalStats = calculateOverall(
      marksMap,
      settings,
      prevEntry?.maxMarks,
      prevEntry?.absentSubjects
    );

    const nextAadhaar = sanitizeAadhaarLast6(ws.aadhaar || prevEntry?.aadhaar);
    const nextDob = ws.dob || prevEntry?.dob || "";
    const nextCustomPin = ws.customPin !== undefined ? ws.customPin : prevEntry?.customPin || "";
    const nextPin = deriveStudentPin(
      {
        aadhaar: nextAadhaar,
        dob: nextDob,
        admissionNumber: ws.admissionNumber || prevEntry?.admissionNumber || "",
        rollNo: ws.rollNo ?? ws.rollNumber ?? prevEntry?.rollNo,
        accessPin: ws.accessPin || prevEntry?.accessPin,
        customPin: nextCustomPin,
      },
      pinSource
    );

    const hydrated: StudentResultEntry = {
      ...(prevEntry || {
        status: "published" as const,
      }),
      studentId: ws.id,
      admissionNumber: ws.admissionNumber || prevEntry?.admissionNumber || "",
      rollNo: ws.rollNo ?? ws.rollNumber ?? prevEntry?.rollNo ?? "",
      name: ws.name || prevEntry?.name || "",
      classLevel: cls,
      division: normalizeHubDivision(ws.division || prevEntry?.division),
      gender: ws.gender || prevEntry?.gender,
      dob: nextDob,
      fatherName: ws.fatherName || prevEntry?.fatherName || "",
      phone: ws.phone || prevEntry?.phone || "",
      aadhaar: nextAadhaar,
      samasthaId: ws.samasthaId || prevEntry?.samasthaId || "",
      customPin: nextCustomPin || undefined,
      accessPin: nextPin,
      subjectMarks: marksMap,
      totalMarks: evalStats.totalMarks,
      maxTotalMarks: evalStats.maxTotalMarks,
      percentage: evalStats.percentage,
      overallResult: evalStats.overallResult,
      failedSubjects: evalStats.failedSubjects,
      grade: evalStats.gradeMalayalam,
      status: prevEntry?.status || "published",
      updatedAt: prevEntry?.updatedAt || new Date().toISOString(),
    };

    if (
      prevEntry &&
      (prevEntry.name !== hydrated.name ||
        normalizeHubDivision(prevEntry.division) !== hydrated.division ||
        prevEntry.gender !== hydrated.gender ||
        (prevEntry.dob || "") !== (hydrated.dob || "") ||
        (prevEntry.aadhaar || "") !== (hydrated.aadhaar || "") ||
        (prevEntry.customPin || "") !== (hydrated.customPin || "") ||
        (prevEntry.accessPin || "") !== (hydrated.accessPin || "") ||
        (prevEntry.admissionNumber || "") !== (hydrated.admissionNumber || "") ||
        String(prevEntry.rollNo ?? "") !== String(hydrated.rollNo ?? "") ||
        prevEntry.studentId !== hydrated.studentId)
    ) {
      changed = true;
    }

    nextClasses[cls].push(hydrated);
  });

  // 2. Preserve legacy manual entries ONLY if they are NOT tombstoned and didn't come from a deleted master student
  if (masterStudents.length === 0) {
    Object.entries(currentClasses || {}).forEach(([cls, arr]) => {
      const filtered = (arr || []).filter((e) => !deletedSet.has(e.studentId));
      if (filtered.length !== (arr || []).length) changed = true;
      if (filtered.length > 0) nextClasses[cls] = filtered;
    });
  } else {
    // Check if any leftover entries in old classes were removed/tombstoned -> mark changed
    Object.values(currentClasses || {}).forEach((arr) => {
      (arr || []).forEach((e) => {
        if (!consumedEntryRefs.has(e)) {
          if (deletedSet.has(e.studentId) || masterIdSet.has(e.studentId)) {
            changed = true;
          } else {
            // Keep purely ad-hoc entries created directly in ResultManager only if not deleted
            changed = true;
          }
        }
      });
    });
  }

  // Also check if class keys count changed
  const prevKeys = Object.keys(currentClasses || {}).filter((k) => (currentClasses[k] || []).length > 0);
  const nextKeys = Object.keys(nextClasses).filter((k) => (nextClasses[k] || []).length > 0);
  if (prevKeys.length !== nextKeys.length) changed = true;

  return { nextClasses, changed };
}

export function reconcileTarbiyahWithMasterStudents(
  currentRecords: Record<string, Record<string, StudentTarbiyahRecord>>,
  masterStudents: Student[],
  tombstones: TombstoneEntry[],
  pinSource: StudentPinSourceType
): { nextRecords: Record<string, Record<string, StudentTarbiyahRecord>>; changed: boolean } {
  const deletedSet = new Set(tombstones.map((t) => t.studentId));
  const flatOld: StudentTarbiyahRecord[] = [];
  Object.values(currentRecords || {}).forEach((clsMap) => {
    if (clsMap && typeof clsMap === "object") {
      Object.values(clsMap).forEach((rec) => flatOld.push(rec));
    }
  });

  const nextRecords: Record<string, Record<string, StudentTarbiyahRecord>> = {};
  const consumedIds = new Set<string>();
  let changed = false;

  masterStudents.forEach((st) => {
    if (deletedSet.has(st.id) || st.isActive === false) return;
    const cls = normalizeHubClass(st.classLevel);
    if (!nextRecords[cls]) nextRecords[cls] = {};

    const prev =
      currentRecords?.[cls]?.[st.id] ||
      flatOld.find(
        (r) =>
          r.studentId === st.id ||
          (st.admissionNumber &&
            r.admissionNumber &&
            r.admissionNumber.trim() === st.admissionNumber.trim())
      );

    if (prev) {
      consumedIds.add(prev.studentId);
      if (normalizeHubClass(prev.classLevel) !== cls) changed = true;
    } else {
      changed = true;
    }

    const nextAadhaar = sanitizeAadhaarLast6(st.aadhaar || prev?.aadhaar);
    const nextCustomPin = st.customPin !== undefined ? st.customPin : prev?.customPin || "";
    const computedPin = deriveStudentPin(
      {
        aadhaar: nextAadhaar,
        dob: st.dob || prev?.dob,
        admissionNumber: st.admissionNumber || prev?.admissionNumber,
        rollNo: st.rollNo ?? st.rollNumber ?? prev?.rollNo,
        accessPin: st.accessPin || prev?.accessPin,
        customPin: nextCustomPin,
      },
      pinSource
    );

    const hydrated: StudentTarbiyahRecord = {
      ...(prev || {
        parentScores: {},
        parentVerified: false,
        teacherScores: {},
        totalParentPoints: 0,
        maxParentPoints: 0,
        totalTeacherPoints: 0,
        maxTeacherPoints: 0,
        totalScore: 0,
        maxTotalScore: 0,
        percentage: 0,
      }),
      studentId: st.id,
      studentName: st.name,
      classLevel: cls,
      division: normalizeHubDivision(st.division || prev?.division),
      rollNo: String(st.rollNo ?? st.rollNumber ?? prev?.rollNo ?? ""),
      admissionNumber: String(st.admissionNumber || prev?.admissionNumber || ""),
      dob: st.dob || prev?.dob || "",
      aadhaar: nextAadhaar,
      customPin: nextCustomPin || undefined,
      accessPin: nextCustomPin || computedPin,
      parentPhone: st.phone || prev?.parentPhone || "",
    };

    if (
      prev &&
      (prev.studentName !== hydrated.studentName ||
        normalizeHubDivision(prev.division) !== hydrated.division ||
        (prev.dob || "") !== (hydrated.dob || "") ||
        (prev.aadhaar || "") !== (hydrated.aadhaar || "") ||
        (prev.customPin || "") !== (hydrated.customPin || "") ||
        (prev.accessPin || "") !== (hydrated.accessPin || "") ||
        (prev.admissionNumber || "") !== (hydrated.admissionNumber || ""))
    ) {
      changed = true;
    }

    nextRecords[cls][st.id] = hydrated;
  });

  if (masterStudents.length === 0) {
    Object.entries(currentRecords || {}).forEach(([cls, clsMap]) => {
      const kept: Record<string, StudentTarbiyahRecord> = {};
      Object.entries(clsMap || {}).forEach(([id, rec]) => {
        if (!deletedSet.has(id)) kept[id] = rec;
        else changed = true;
      });
      if (Object.keys(kept).length > 0) nextRecords[cls] = kept;
    });
  } else {
    flatOld.forEach((r) => {
      if (!consumedIds.has(r.studentId)) changed = true;
    });
  }

  return { nextRecords, changed };
}

// =========================================================================
// UNIFIED STORAGE, MIGRATION, USTHAD DIRECTORY & EVENT BUS
// =========================================================================
export function dispatchHubSyncEvent(
  source: string,
  type: string = "hub_updated",
  meta?: Record<string, any>
): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(
      new CustomEvent("madrasa_hub_sync", {
        detail: { source, type, ts: Date.now(), ...(meta || {}) },
      })
    );
  } catch {}
}

export function getAutoMeeladCategorySetting(): boolean {
  try {
    const val = localStorage.getItem(HUB_KEYS.AUTO_MEELAD_CATEGORY);
    if (val === "false") return false;
    return true;
  } catch {
    return true;
  }
}

export function setAutoMeeladCategorySetting(enabled: boolean): void {
  try {
    localStorage.setItem(HUB_KEYS.AUTO_MEELAD_CATEGORY, enabled ? "true" : "false");
    dispatchHubSyncEvent("hub", "settings_updated");
  } catch {}
}

export function getDeletedTombstones(): TombstoneEntry[] {
  try {
    const raw = localStorage.getItem(HUB_KEYS.DELETED_TOMBSTONES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function saveDeletedTombstones(list: TombstoneEntry[]): void {
  try {
    // Keep only last 1000 tombstones to stay lean
    const trimmed = list.slice(-1000);
    localStorage.setItem(HUB_KEYS.DELETED_TOMBSTONES, JSON.stringify(trimmed));
  } catch {}
}

export function appendTombstones(entries: TombstoneEntry[]): TombstoneEntry[] {
  const existing = getDeletedTombstones();
  const map = new Map(existing.map((e) => [e.studentId, e]));
  entries.forEach((e) => map.set(e.studentId, e));
  const next = Array.from(map.values());
  saveDeletedTombstones(next);
  return next;
}

export function removeTombstoneForStudent(studentId: string): void {
  const existing = getDeletedTombstones();
  const next = existing.filter((t) => t.studentId !== studentId);
  if (next.length !== existing.length) {
    saveDeletedTombstones(next);
  }
}

export function getDeletedUsthadTombstones(): UsthadTombstoneEntry[] {
  try {
    const raw = localStorage.getItem(HUB_KEYS.DELETED_USTHAD_TOMBSTONES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function saveDeletedUsthadTombstones(list: UsthadTombstoneEntry[]): void {
  try {
    const trimmed = list.slice(-500);
    localStorage.setItem(HUB_KEYS.DELETED_USTHAD_TOMBSTONES, JSON.stringify(trimmed));
  } catch {}
}

export function appendUsthadTombstones(entries: UsthadTombstoneEntry[]): UsthadTombstoneEntry[] {
  const existing = getDeletedUsthadTombstones();
  const map = new Map(existing.map((e) => [e.usthadId, e]));
  entries.forEach((e) => {
    const prev = map.get(e.usthadId);
    if (!prev || (Date.parse(e.deletedAt || "") || 0) >= (Date.parse(prev.deletedAt || "") || 0)) {
      map.set(e.usthadId, e);
    }
  });
  const next = Array.from(map.values());
  saveDeletedUsthadTombstones(next);
  return next;
}

export function removeUsthadTombstone(usthadId: string): void {
  const existing = getDeletedUsthadTombstones();
  const next = existing.filter((t) => t.usthadId !== usthadId);
  if (next.length !== existing.length) {
    saveDeletedUsthadTombstones(next);
  }
}

export function mergeStudentTombstones(
  local: TombstoneEntry[] = [],
  remote: TombstoneEntry[] = [],
  activeStudents: Student[] = []
): TombstoneEntry[] {
  const map = new Map<string, TombstoneEntry>();
  [...local, ...remote].forEach((t) => {
    if (!t?.studentId) return;
    const prev = map.get(t.studentId);
    if (!prev || (Date.parse(t.deletedAt || "") || 0) >= (Date.parse(prev.deletedAt || "") || 0)) {
      map.set(t.studentId, t);
    }
  });
  const activeUpdatedMap = new Map<string, number>();
  activeStudents.forEach((s) => {
    if (s?.id) {
      activeUpdatedMap.set(s.id, Date.parse(s.updatedAt || "") || 0);
    }
  });
  return Array.from(map.values()).filter((t) => {
    const activeTs = activeUpdatedMap.get(t.studentId);
    if (activeTs === undefined) return true;
    const delTs = Date.parse(t.deletedAt || "") || 0;
    return delTs >= activeTs;
  });
}

export function mergeUsthadTombstones(
  local: UsthadTombstoneEntry[] = [],
  remote: UsthadTombstoneEntry[] = [],
  activeUsthads: CentralUsthad[] = []
): UsthadTombstoneEntry[] {
  const map = new Map<string, UsthadTombstoneEntry>();
  [...local, ...remote].forEach((t) => {
    if (!t?.usthadId) return;
    const prev = map.get(t.usthadId);
    if (!prev || (Date.parse(t.deletedAt || "") || 0) >= (Date.parse(prev.deletedAt || "") || 0)) {
      map.set(t.usthadId, t);
    }
  });
  const activeUpdatedMap = new Map<string, number>();
  activeUsthads.forEach((u) => {
    if (u?.id) {
      activeUpdatedMap.set(u.id, Date.parse(u.updatedAt || "") || 0);
    }
  });
  return Array.from(map.values()).filter((t) => {
    const activeTs = activeUpdatedMap.get(t.usthadId);
    if (activeTs === undefined) return true;
    const delTs = Date.parse(t.deletedAt || "") || 0;
    return delTs >= activeTs;
  });
}

export function mergeWorkspaceStudentsForSync(
  localList: Student[] = [],
  remoteList: Student[] = [],
  tombstones: TombstoneEntry[] = [],
  options?: { autoCalculateMeeladCategory?: boolean }
): Student[] {
  const tombMap = new Map<string, number>();
  tombstones.forEach((t) => {
    if (!t?.studentId) return;
    const ts = Date.parse(t.deletedAt || "") || 0;
    const prev = tombMap.get(t.studentId) ?? -1;
    if (ts >= prev) tombMap.set(t.studentId, ts);
  });

  const localMap = new Map<string, Student>();
  localList.forEach((s) => {
    if (s?.id) localMap.set(s.id, s);
  });
  const remoteMap = new Map<string, Student>();
  remoteList.forEach((s) => {
    if (s?.id) remoteMap.set(s.id, s);
  });

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  localList.forEach((s) => {
    if (s?.id && !seen.has(s.id)) {
      seen.add(s.id);
      orderedIds.push(s.id);
    }
  });
  remoteList.forEach((s) => {
    if (s?.id && !seen.has(s.id)) {
      seen.add(s.id);
      orderedIds.push(s.id);
    }
  });

  const merged: Student[] = [];
  orderedIds.forEach((id) => {
    const loc = localMap.get(id);
    const rem = remoteMap.get(id);
    const locTs = Date.parse(loc?.updatedAt || "") || 0;
    const remTs = Date.parse(rem?.updatedAt || "") || 0;
    const maxTs = Math.max(locTs, remTs);
    const tombTs = tombMap.get(id);
    if (tombTs !== undefined && tombTs >= maxTs) {
      return;
    }

    if (loc && !rem) {
      merged.push(sanitizeStudentRecord(loc, options));
      return;
    }
    if (rem && !loc) {
      merged.push(sanitizeStudentRecord(rem, options));
      return;
    }
    if (!loc || !rem) return;

    const localNewer = locTs > remTs;
    const primary = localNewer ? loc : rem;
    const secondary = localNewer ? rem : loc;
    const newestPinReq = pickNewerPinReset(loc.pinResetRequest, rem.pinResetRequest);
    const keepApprovedPin =
      newestPinReq?.status === "approved" && newestPinReq.newPin
        ? newestPinReq.newPin
        : undefined;

    merged.push(
      sanitizeStudentRecord(
        {
          ...secondary,
          ...primary,
          id,
          admissionNumber: primary.admissionNumber || secondary.admissionNumber,
          rollNo: primary.rollNo ?? secondary.rollNo,
          rollNumber: primary.rollNumber ?? secondary.rollNumber,
          dob: primary.dob || secondary.dob,
          aadhaar: primary.aadhaar || secondary.aadhaar,
          fatherName: primary.fatherName || secondary.fatherName,
          phone: primary.phone || secondary.phone,
          address: primary.address || secondary.address,
          samasthaId: primary.samasthaId || secondary.samasthaId,
          houseTeam: primary.houseTeam || secondary.houseTeam,
          festivalCategory: primary.festivalCategory || secondary.festivalCategory,
          customPin: keepApprovedPin || primary.customPin || secondary.customPin,
          pinResetRequest: newestPinReq,
          updatedAt:
            maxTs > 0
              ? new Date(maxTs).toISOString()
              : primary.updatedAt || secondary.updatedAt || "",
        },
        options
      )
    );
  });

  return merged;
}

export function mergeMasterUsthads(
  localList: CentralUsthad[] = [],
  remoteList: CentralUsthad[] = [],
  tombstones: UsthadTombstoneEntry[] = []
): CentralUsthad[] {
  const tombMap = new Map<string, number>();
  tombstones.forEach((t) => {
    if (!t?.usthadId) return;
    const ts = Date.parse(t.deletedAt || "") || 0;
    const prev = tombMap.get(t.usthadId) ?? -1;
    if (ts >= prev) tombMap.set(t.usthadId, ts);
  });

  const localMap = new Map<string, CentralUsthad>();
  localList.forEach((u) => {
    if (u?.id) localMap.set(u.id, u);
  });
  const remoteMap = new Map<string, CentralUsthad>();
  remoteList.forEach((u) => {
    if (u?.id) remoteMap.set(u.id, u);
  });

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  localList.forEach((u) => {
    if (u?.id && !seen.has(u.id)) {
      seen.add(u.id);
      orderedIds.push(u.id);
    }
  });
  remoteList.forEach((u) => {
    if (u?.id && !seen.has(u.id)) {
      seen.add(u.id);
      orderedIds.push(u.id);
    }
  });

  const result: CentralUsthad[] = [];
  orderedIds.forEach((id) => {
    const loc = localMap.get(id);
    const rem = remoteMap.get(id);
    const locTs = Date.parse(loc?.updatedAt || "") || 0;
    const remTs = Date.parse(rem?.updatedAt || "") || 0;
    const maxTs = Math.max(locTs, remTs);
    const tombTs = tombMap.get(id);
    if (tombTs !== undefined && tombTs >= maxTs) {
      return;
    }

    if (loc && !rem) {
      result.push(loc);
      return;
    }
    if (rem && !loc) {
      result.push(rem);
      return;
    }
    if (!loc || !rem) return;

    const localNewer = locTs > remTs;
    const primary = localNewer ? loc : rem;
    const secondary = localNewer ? rem : loc;

    // Preserve newer PIN lock vs PIN reset timestamps across devices
    const locResetTs = Date.parse(loc.lastPinResetAt || "") || 0;
    const remResetTs = Date.parse(rem.lastPinResetAt || "") || 0;
    const locLockTs = Date.parse(loc.pinLockedAt || "") || 0;
    const remLockTs = Date.parse(rem.pinLockedAt || "") || 0;
    const latestResetTs = Math.max(locResetTs, remResetTs);
    const latestLockTs = Math.max(locLockTs, remLockTs);

    let pinStatePatch: Partial<CentralUsthad> = {};
    if (latestLockTs > latestResetTs && (loc.isPinLocked || rem.isPinLocked)) {
      const lockedSource = remLockTs >= locLockTs ? rem : loc;
      pinStatePatch = {
        isPinLocked: true,
        pinLockedAt: lockedSource.pinLockedAt || new Date(latestLockTs).toISOString(),
        failedPinAttempts: lockedSource.failedPinAttempts || 5,
        pinLockUntil: lockedSource.pinLockUntil || null,
      };
    } else if (latestResetTs > 0 && latestResetTs >= latestLockTs) {
      const resetSource = remResetTs > locResetTs ? rem : loc;
      pinStatePatch = {
        pin: resetSource.pin || primary.pin,
        isPinLocked: false,
        pinLockedAt: null,
        failedPinAttempts: 0,
        pinLockUntil: null,
        lastPinResetAt: resetSource.lastPinResetAt,
      };
    }

    result.push({
      ...secondary,
      ...primary,
      ...pinStatePatch,
      id,
      phone: primary.phone !== undefined ? primary.phone : (secondary.phone || ""),
      permissions: {
        ...DEFAULT_USTHAD_PERMISSIONS,
        ...(secondary.permissions || {}),
        ...(primary.permissions || {}),
      },
      updatedAt:
        maxTs > 0
          ? new Date(maxTs).toISOString()
          : primary.updatedAt || secondary.updatedAt || new Date().toISOString(),
    });
  });

  return result;
}

export function loadCentralUsthads(madrasaId?: string): CentralUsthad[] {
  try {
    const centralRaw = localStorage.getItem(HUB_KEYS.CENTRAL_USTHADS);
    if (centralRaw) {
      const parsed = JSON.parse(centralRaw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    if (madrasaId) {
      const legacyRaw = localStorage.getItem(`madrasa_usthads_${madrasaId}`);
      if (legacyRaw) {
        const parsedLegacy = JSON.parse(legacyRaw);
        if (Array.isArray(parsedLegacy)) {
          const normalized = parsedLegacy.map((u: any) => ({
            ...u,
            role: u.role || "class_usthad",
            permissions: { ...DEFAULT_USTHAD_PERMISSIONS, ...(u.permissions || {}) },
            isActive: u.isActive !== false,
          }));
          localStorage.setItem(HUB_KEYS.CENTRAL_USTHADS, JSON.stringify(normalized));
          return normalized;
        }
      }
    }
  } catch {}
  return [];
}

export function saveCentralUsthads(usthads: CentralUsthad[], madrasaId?: string): CentralUsthad[] {
  const cleanList: CentralUsthad[] = usthads.map((u) => ({
    ...u,
    classLevel: normalizeHubClass(u.classLevel),
    division: u.division && u.division !== "All" ? normalizeHubDivision(u.division) : "All",
    pin: String(u.pin || "").trim(),
    role: u.role === "sadar" || u.role === "staff" ? u.role : "class_usthad",
    permissions: { ...DEFAULT_USTHAD_PERMISSIONS, ...(u.permissions || {}) },
    isActive: u.isActive !== false,
    updatedAt: u.updatedAt || new Date().toISOString(),
  }));
  try {
    localStorage.setItem(HUB_KEYS.CENTRAL_USTHADS, JSON.stringify(cleanList));
    if (madrasaId) {
      localStorage.setItem(`madrasa_usthads_${madrasaId}`, JSON.stringify(cleanList));
    }
    dispatchHubSyncEvent("hub", "usthads_updated");
  } catch {}
  return cleanList;
}

/**
 * One-time & safe startup migration:
 * - Merges legacy `madrasa_students_v2` into canonical `madrasa_students`
 * - Deletes `madrasa_students_v2` so zero shadow copy exists
 * - Strips all Aadhaar fields to last 6 digits
 * - Filters out tombstoned deleted students
 */
export function runZeroGhostStartupMigration(): Student[] {
  const autoCat = getAutoMeeladCategorySetting();
  const tombstones = getDeletedTombstones();
  let mainList: Student[] = [];
  let v2List: Student[] = [];

  try {
    const rawMain = localStorage.getItem(HUB_KEYS.STUDENTS);
    if (rawMain) {
      const parsed = JSON.parse(rawMain);
      if (Array.isArray(parsed)) mainList = parsed;
    }
  } catch {}

  try {
    const rawV2 = localStorage.getItem(HUB_KEYS.LEGACY_STUDENTS_V2);
    if (rawV2) {
      const parsedV2 = JSON.parse(rawV2);
      if (Array.isArray(parsedV2)) v2List = parsedV2;
    }
  } catch {}

  const merged = mergeMasterStudents(mainList, v2List, tombstones, {
    autoCalculateMeeladCategory: autoCat,
  });

  try {
    localStorage.setItem(HUB_KEYS.STUDENTS, JSON.stringify(merged));
    if (localStorage.getItem(HUB_KEYS.LEGACY_STUDENTS_V2) !== null) {
      localStorage.removeItem(HUB_KEYS.LEGACY_STUDENTS_V2);
    }
  } catch {}

  return merged;
}

// =========================================================================
// 17-FIELD MASTER EXCEL (.XLSX) SAMPLE GENERATOR & ROUND-TRIP EXPORT
// =========================================================================
export const MASTER_EXCEL_HEADERS = [
  "Student Name *",
  "Class *",
  "Division",
  "Gender *",
  "Roll No",
  "Admission No (Optional)",
  "Samastha ID",
  "DOB (Any Format)",
  "Aadhaar (Last 6 Digits Only)",
  "Father / Guardian Name",
  "Parent Phone / WhatsApp",
  "Address / Place",
  "Shift",
  "Custom Parent PIN",
  "House / Team",
  "Meelad Category",
  "Status",
] as const;

export function studentToMasterExcelRow(s: Student): (string | number)[] {
  return [
    s.name || "",
    normalizeHubClass(s.classLevel),
    normalizeHubDivision(s.division),
    s.gender === "Female" ? "Female" : "Male",
    s.rollNo ?? s.rollNumber ?? "",
    s.admissionNumber || "",
    s.samasthaId || "",
    formatDobReadable(s.dob) || s.dob || "",
    sanitizeAadhaarLast6(s.aadhaar),
    s.fatherName || "",
    s.phone || "",
    s.address || "",
    s.shift || "Shift 1",
    s.customPin || "",
    s.houseTeam || "",
    s.festivalCategory || "",
    s.isActive === false ? "Inactive" : "Active",
  ];
}

export async function downloadMasterStudentExcel(
  mode: "sample" | "export",
  currentStudents: Student[] = [],
  madrasaName: string = "Madrasa"
): Promise<void> {
  const XLSX = await import("xlsx");
  const sampleRows: (string | number)[][] = [
    [
      "Muhammed Shafi",
      "Class 5",
      "A",
      "Male",
      "1",
      "1045",
      "F01664003",
      "14/05/2015",
      "482910",
      "Abdul Rahman",
      "9847012345",
      "Mowanchery, Kannur",
      "Shift 1",
      "2026",
      "Green House",
      "Junior",
      "Active",
    ],
    [
      "Fathima Sana",
      "Class 2",
      "B",
      "Female",
      "2",
      "",
      "",
      "2018-09-21",
      "774120",
      "Musthafa",
      "9847098765",
      "Mowanchery, Kannur",
      "Shift 1",
      "",
      "Blue House",
      "",
      "Active",
    ],
  ];

  const dataRows =
    mode === "export" && currentStudents.length > 0
      ? currentStudents.map(studentToMasterExcelRow)
      : sampleRows;

  const sheet1AoA = [Array.from(MASTER_EXCEL_HEADERS), ...dataRows];
  const wsData = XLSX.utils.aoa_to_sheet(sheet1AoA);
  wsData["!cols"] = [
    { wch: 24 }, // Name
    { wch: 11 }, // Class
    { wch: 10 }, // Division
    { wch: 10 }, // Gender
    { wch: 10 }, // Roll No
    { wch: 20 }, // Admission No
    { wch: 15 }, // Samastha ID
    { wch: 18 }, // DOB
    { wch: 24 }, // Aadhaar Last 6
    { wch: 22 }, // Father Name
    { wch: 20 }, // Phone
    { wch: 22 }, // Address
    { wch: 11 }, // Shift
    { wch: 16 }, // Custom PIN
    { wch: 15 }, // House / Team
    { wch: 16 }, // Meelad Category
    { wch: 10 }, // Status
  ];

  const guideAoA = [
    ["Field Name (Column)", "Required?", "Accepted Format & Privacy Notes (മലയാളം / English)"],
    ["Student Name *", "YES (നിർബന്ധം)", "വിദ്യാർത്ഥിയുടെ മുഴുവൻ പേര്. Example: Muhammed Shafi"],
    ["Class *", "YES (നിർബന്ധം)", "Class 1 മുതൽ Class 12 വരെ. Example: Class 5 or 5"],
    ["Division", "Optional", "A, B, C, D... (ഒന്നിലധികം ഡിവിഷനുകൾ ഉണ്ടെങ്കിൽ നൽകുക; ഇല്ലെങ്കിൽ A)"],
    ["Gender *", "YES (നിർബന്ധം)", "Male / Female (അല്ലെങ്കിൽ Boy / Girl / M / F)"],
    ["Roll No", "Optional", "ക്ലാസ്സ് റോൾ നമ്പർ. Example: 1, 2, 3"],
    ["Admission No (Optional)", "Optional (നിർബന്ധമില്ല)", "അഡ്മിഷൻ നമ്പർ നിർബന്ധമല്ല. ഇല്ലെങ്കിൽ ഒഴിച്ചിടാം."],
    ["Samastha ID", "Optional", "സമസ്ത രജിസ്റ്റർ നമ്പർ. Example: F01664003"],
    [
      "DOB (Any Format)",
      "Optional",
      "ഏത് രീതിയിലും എഴുതാം: DD/MM/YYYY, YYYY-MM-DD, DD-MMM-YYYY, Excel Date, Birth Year (2015)",
    ],
    [
      "Aadhaar (Last 6 Digits Only)",
      "Optional (Privacy Safe)",
      "സുരക്ഷയ്ക്കായി അവസാന 6 അക്കങ്ങൾ മാത്രം നൽകുക (ഉദാ: 482910). മുഴുവൻ 12 അക്കങ്ങൾ നൽകേണ്ടതില്ല!",
    ],
    ["Father / Guardian Name", "Optional", "വാപ്പയുടെ / രക്ഷിതാവിന്റെ പേര്"],
    ["Parent Phone / WhatsApp", "Optional", "വാട്സ്ആപ്പ് / ഫോൺ നമ്പർ (10 digits)"],
    ["Address / Place", "Optional", "വീട്ടുപേര് / സ്ഥലം"],
    ["Shift", "Optional", "Shift 1, Shift 2, Shift 3 (Default: Shift 1)"],
    ["Custom Parent PIN", "Optional", "രക്ഷിതാക്കൾക്ക് ഫലം തുറക്കാൻ പ്രത്യേക കസ്റ്റം PIN വേണമെങ്കിൽ"],
    ["House / Team", "Optional", "മീലാദ് / കലാപരിപാടി ഹൗസ് ടീം (ഉദാ: Green House)"],
    ["Meelad Category", "Optional", "Sub-Junior, Junior, Senior, General (ആവശ്യമുണ്ടെങ്കിൽ മാത്രം)"],
    ["Status", "Optional", "Active or Inactive"],
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideAoA);
  wsGuide["!cols"] = [{ wch: 28 }, { wch: 22 }, { wch: 76 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsData, "Students_Data");
  XLSX.utils.book_append_sheet(wb, wsGuide, "Instructions_Guide");

  const safeName = (madrasaName || "Madrasa").replace(/[^a-zA-Z0-9\u0D00-\u0D7F]/g, "_");
  const stamp = new Date().toISOString().slice(0, 10);
  const fileName =
    mode === "export"
      ? `${safeName}_All_Students_Master_${stamp}.xlsx`
      : `Madrasa_17Field_Master_Sample.xlsx`;

  XLSX.writeFile(wb, fileName);
}

// =========================================================================
// DEDICATED USTHAD & PARENT PORTAL LINK & TWO-WAY CLOUD SYNC HELPERS
// =========================================================================
export interface UsthadSyncPatch {
  id: string;
  usthadId: string;
  usthadName: string;
  classLevel: string;
  division: string;
  kind:
    | "students_upsert"
    | "result_class_save"
    | "result_withhold_update"
    | "tarbiyah_class_save"
    | "parent_pin_reset"
    | "parent_tarbiyah_submit"
    | "fee_payment_record"
    | "fee_payment_update"
    | "fee_payment_delete"
    | "fee_refund_return"
    | "fee_rule_upsert"
    | "fee_rule_delete"
    | "working_days_update"
    | "class_submit_lock"
    | "parent_window_override"
    | "pin_lock_alert"
    | "result_term_transfer";
  classKey?: string;
  payload: any;
  createdAt: string;
  appliedBySadar?: boolean;
}

export interface UsthadPortalPublicMeta {
  exists: boolean;
  madrasaName: string;
  madrasaPlace: string;
  madrasaRegNo: string;
  academicYear: string;
  sadarWhatsapp?: string;
  usthadList: Array<{
    id: string;
    name: string;
    classLevel: string;
    assignedClasses?: string[];
    division: string;
    assignedCohorts?: UsthadCohortAssignment[];
    role: string;
    isPinLocked?: boolean;
    pinLockedAt?: string | null;
  }>;
  updatedAt?: string;
}

export interface UsthadPortalScopedState {
  updatedAt: string;
  madrasaProfile: {
    madrasaName?: string;
    madrasaRegNo?: string;
    madrasaPlace?: string;
    madrasaWhatsapp?: string;
    academicYear?: string;
    autoCalculateMeeladCategory?: boolean;
    siblingSecurityMode?: SiblingSecurityMode;
    studentPinSource?: StudentPinSourceType;
    activeExamTerm?: ExamTermType;
    seatingPublished?: boolean;
    timetablePublished?: boolean;
    seatingMode?: "fixed" | "daily_shuffle";
  };
  classDivisionsMap: Record<string, ClassDivisionEntry[]>;
  classTimetables: Record<string, any[]>;
  examTitle: string;
  examTerm: string;
  examSettings: ExamResultSettings | null;
  students: Student[];
  resultsClasses: Record<string, StudentResultEntry[]>;
  classSubmissions?: Record<string, ClassSubmissionLock>;
  resultsByTerm?: Partial<Record<string, { examTitle?: string; classes: Record<string, StudentResultEntry[]>; classSubmissions?: Record<string, ClassSubmissionLock>; isPublishedToParents?: boolean; publishedAt?: string; updatedAt?: string }>>;
  tarbiyahCycle: any | null;
  tarbiyahCyclesList?: any[];
  seatingSummary?: Record<string, StudentSeatingSummary>;
  dailySeatingSummary?: Record<string, Record<number, StudentSeatingSummary>>;
  feeRules?: FeeRule[];
  feePayments?: FeePaymentRecord[];
  feeRefunds?: FeeRefundRecord[];
}

export function buildUsthadPortalUrl(instId: string, usthadId?: string): string {
  if (typeof window === "undefined") return "";
  const base = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  params.set("view", "usthad");
  params.set("inst", instId);
  if (usthadId) params.set("usthad", usthadId);
  return `${base}?${params.toString()}`;
}

export function buildParentPortalUrl(
  instId: string,
  options?: {
    madrasa?: string;
    classLevel?: string;
    division?: string;
    studentId?: string;
    cycle?: string;
    year?: string;
    tab?: "results" | "tarbiyah" | "meelad" | "exam_seat" | "attendance";
  }
): string {
  if (typeof window === "undefined") return "";
  const base = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  params.set("view", "parent-portal");
  if (instId) params.set("inst", instId);
  if (options?.madrasa) params.set("madrasa", options.madrasa);
  if (options?.year) params.set("year", options.year);
  if (options?.cycle) params.set("cycle", options.cycle);
  if (options?.classLevel && options.classLevel !== "All") {
    params.set("class", options.classLevel);
  }
  if (options?.division && options.division !== "All") {
    params.set("division", options.division);
  }
  if (options?.studentId) {
    params.set("student", options.studentId);
  }
  if (options?.tab) {
    params.set("tab", options.tab);
  }
  return `${base}?${params.toString()}`;
}

export function buildSeatingSummaryMap(
  seatingResults?: Record<string, SeatingResult> | SeatingResult[] | null
): Record<string, StudentSeatingSummary> {
  const map: Record<string, StudentSeatingSummary> = {};
  if (!seatingResults) return map;
  const list: SeatingResult[] = Array.isArray(seatingResults)
    ? seatingResults
    : Object.values(seatingResults || {});

  list.forEach((shiftRes) => {
    if (!shiftRes || !Array.isArray(shiftRes.allocations)) return;
    shiftRes.allocations.forEach((alloc) => {
      if (!alloc || !Array.isArray(alloc.benches)) return;
      alloc.benches.forEach((bench, bIdx) => {
        if (!Array.isArray(bench)) return;
        bench.forEach((seat, sIdx) => {
          if (seat && seat.studentId) {
            map[seat.studentId] = {
              hallId: alloc.hallId,
              hallName: alloc.hallName,
              benchNumber: (seat.benchIndex ?? bIdx) + 1,
              seatNumber: (seat.seatIndexOnBench ?? sIdx) + 1,
              shift: shiftRes.shift || alloc.shift || "Shift 1",
            };
          }
        });
      });
    });
  });
  return map;
}

export function buildDailySeatingSummaryMap(
  batchResults?: Record<number, SeatingResult> | null
): Record<string, Record<number, StudentSeatingSummary>> {
  const dailyMap: Record<string, Record<number, StudentSeatingSummary>> = {};
  if (!batchResults || typeof batchResults !== "object") return dailyMap;

  Object.entries(batchResults).forEach(([dayKey, dayRes]) => {
    const dayNum = Number(dayKey);
    if (!dayNum || !dayRes || !Array.isArray(dayRes.allocations)) return;
    dayRes.allocations.forEach((alloc) => {
      if (!alloc || !Array.isArray(alloc.benches)) return;
      alloc.benches.forEach((bench, bIdx) => {
        if (!Array.isArray(bench)) return;
        bench.forEach((seat, sIdx) => {
          if (seat && seat.studentId) {
            if (!dailyMap[seat.studentId]) dailyMap[seat.studentId] = {};
            dailyMap[seat.studentId][dayNum] = {
              dayNum,
              hallId: alloc.hallId,
              hallName: alloc.hallName,
              benchNumber: (seat.benchIndex ?? bIdx) + 1,
              seatNumber: (seat.seatIndexOnBench ?? sIdx) + 1,
              shift: dayRes.shift || alloc.shift || "Shift 1",
            };
          }
        });
      });
    });
  });
  return dailyMap;
}

export function collectStoredTarbiyahCycles(madrasaId?: string | null): any[] {
  return collectTarbiyahV2Cycles(madrasaId);
}

export function collectStoredMeeladSnapshot(): {
  eventInfo: any;
  teams: any[];
  categories: any[];
  students: any[];
  programs: any[];
  stages: any[];
  pointSettings: any;
  classAwards: any[];
} | null {
  if (typeof window === "undefined") return null;
  try {
    const parse = (k: string) => {
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : null;
    };
    const eventInfo = parse("melad_fest_event_info_v1");
    const teams = parse("melad_fest_teams_v1");
    const categories = parse("melad_fest_categories_v1");
    const students = parse("melad_fest_students_v1");
    const programs = parse("melad_fest_programs_v1");
    const stages = parse("melad_fest_stages_v1");
    const pointSettings = parse("melad_fest_points_v1");
    const classAwards = parse("melad_fest_awards_v1");
    if (!students && !programs && !teams) return null;
    return {
      eventInfo: eventInfo || null,
      teams: Array.isArray(teams) ? teams : [],
      categories: Array.isArray(categories) ? categories : [],
      students: Array.isArray(students) ? students : [],
      programs: Array.isArray(programs) ? programs : [],
      stages: Array.isArray(stages) ? stages : [],
      pointSettings: pointSettings || null,
      classAwards: Array.isArray(classAwards) ? classAwards : [],
    };
  } catch {
    return null;
  }
}

export interface DetectedSiblingGroup {
  familyKey: string;
  phoneNormalized: string;
  fatherNames: string[];
  students: Student[];
}

export function normalizePhoneLast10(phone?: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 7) return "";
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function detectAutoSiblingGroups(students: Student[]): DetectedSiblingGroup[] {
  const groups = new Map<string, Student[]>();
  (students || []).forEach((s) => {
    if (!s || s.isActive === false) return;
    const phone10 = normalizePhoneLast10(s.phone);
    if (!phone10) return;
    const arr = groups.get(phone10) || [];
    arr.push(s);
    groups.set(phone10, arr);
  });

  const out: DetectedSiblingGroup[] = [];
  groups.forEach((arr, phone10) => {
    if (arr.length >= 2) {
      const fatherSet = Array.from(
        new Set(arr.map((x) => (x.fatherName || "").trim()).filter(Boolean))
      );
      out.push({
        familyKey: `fam_${phone10}`,
        phoneNormalized: phone10,
        fatherNames: fatherSet,
        students: arr,
      });
    }
  });
  return out.sort((a, b) => b.students.length - a.students.length);
}

function stripUndefinedDeep<T>(val: T): T {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof val === "object") {
    const out: Record<string, any> = {};
    Object.entries(val as Record<string, any>).forEach(([k, v]) => {
      if (v === undefined) return;
      out[k] = stripUndefinedDeep(v);
    });
    return out as T;
  }
  return val;
}

export async function sha256Hex(text: string): Promise<string> {
  try {
    if (typeof window !== "undefined" && window.crypto?.subtle) {
      const data = new TextEncoder().encode(text);
      const hashBuf = await window.crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {}
  return "";
}

export function parseDobPartsClient(dob?: string): { day: string; month: string; year: string } | null {
  if (!dob) return null;
  const p = parseDobParts(dob);
  if (!p) return null;
  return { day: p.day, month: p.month, year: p.year };
}

export function sanitizeAliasDocKey(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, "_")
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, "")
    .slice(0, 140);
}

function scrubResultEntryForSnapshot(entry: any): any {
  if (!entry || typeof entry !== "object") return entry;
  const { dob: _d, aadhaar: _a, phone: _p, customPin: _cp, accessPin: _ap, ...safe } = entry;
  return safe;
}

function scrubTarbiyahCycleForSnapshot(cycle: any): any {
  if (!cycle || typeof cycle !== "object") return null;
  const safeRecords: Record<string, Record<string, any>> = {};
  if (cycle.records && typeof cycle.records === "object") {
    Object.entries(cycle.records).forEach(([cls, clsMap]: [string, any]) => {
      if (!clsMap || typeof clsMap !== "object") return;
      const cleanClsMap: Record<string, any> = {};
      Object.entries(clsMap).forEach(([sid, rec]: [string, any]) => {
        if (!rec || typeof rec !== "object") return;
        const {
          dob: _d,
          aadhaar: _a,
          customPin: _cp,
          accessPin: _ap,
          parentPhone: _pp,
          ...safeRec
        } = rec;
        cleanClsMap[sid] = safeRec;
      });
      if (Object.keys(cleanClsMap).length > 0) {
        safeRecords[cls] = cleanClsMap;
      }
    });
  }
  return {
    id: cycle.id,
    schemaVersion: cycle.schemaVersion || 2,
    madrasaId: cycle.madrasaId,
    madrasaName: cycle.madrasaName,
    academicYear: cycle.academicYear,
    cycleNumber: cycle.cycleNumber,
    sortOrder: cycle.sortOrder,
    status: cycle.status,
    title: cycle.title,
    frequency: cycle.frequency,
    repeatRule: cycle.repeatRule,
    startDate: cycle.startDate,
    endDate: cycle.endDate,
    teacherStartDate: cycle.teacherStartDate,
    parentStartDate: cycle.parentStartDate,
    teacherDeadline: cycle.teacherDeadline,
    parentDeadline: cycle.parentDeadline,
    isParentWindowOpen: cycle.isParentWindowOpen,
    isTeacherWindowOpen: cycle.isTeacherWindowOpen,
    isPublishedBySadar: cycle.isPublishedBySadar,
    isArchived: Boolean(cycle.isArchived),
    allowParentEditBeforeDeadline: Boolean(cycle.allowParentEditBeforeDeadline),
    portalVisibility: cycle.portalVisibility,
    cadenceSchedules: cycle.cadenceSchedules,
    resultPublishConfig: cycle.resultPublishConfig,
    publishHistory: Array.isArray(cycle.publishHistory) ? cycle.publishHistory : undefined,
    applicableClasses: cycle.applicableClasses,
    dailyTimeWindow: cycle.dailyTimeWindow,
    allowUsthadParentUnlock: Boolean(cycle.allowUsthadParentUnlock),
    classParentOverrides: cycle.classParentOverrides,
    unlockedParentStudentIds: cycle.unlockedParentStudentIds,
    includeExamMarksInBestStudent: cycle.includeExamMarksInBestStudent,
    teamSpiritEnabled: cycle.teamSpiritEnabled,
    parentSecurityEnabled: cycle.parentSecurityEnabled,
    parentPinSource: cycle.parentPinSource,
    uiStyle: cycle.uiStyle === "gamified" ? "gamified" : "classic",
    questions: Array.isArray(cycle.questions) ? cycle.questions.slice(0, 100) : [],
    records: safeRecords,
    updatedAt: cycle.updatedAt,
  };
}

export async function buildSanitizedPortalSnapshot(
  instId: string,
  ownerUid: string,
  snapshot: {
    madrasaProfile: any;
    usthads: CentralUsthad[];
    students: Student[];
    classDivisionsMap: Record<string, ClassDivisionEntry[]>;
    classTimetables?: Record<string, any[]>;
    examTitle?: string;
    examTerm?: string;
    examSettings?: ExamResultSettings | null;
    resultsClasses?: Record<string, StudentResultEntry[]>;
    classSubmissions?: Record<string, ClassSubmissionLock>;
    resultsByTerm?: Partial<Record<string, any>>;
    tarbiyahCycle?: any;
    tarbiyahCyclesList?: any[];
    seatingSummary?: Record<string, StudentSeatingSummary>;
    dailySeatingSummary?: Record<string, Record<number, StudentSeatingSummary>>;
    meeladData?: any;
    feeRules?: FeeRule[];
  }
): Promise<Record<string, any>> {
  const activeStudents = (Array.isArray(snapshot.students) ? snapshot.students : [])
    .filter((s) => s && s.isActive !== false && s.name)
    .slice(0, 3000);

  const sanitizedStudents = await Promise.all(
    activeStudents.map(async (s) => {
      const sid = String(s.id || "").trim();
      const pinHashes: Record<string, string> = {};

      const snapPinSource = snapshot.examSettings?.studentPinSource || "dob";
      const customPinStr = String(s.customPin || "").trim();
      const approvedResetPin =
        s.pinResetRequest?.status === "approved" && s.pinResetRequest?.newPin
          ? String(s.pinResetRequest.newPin).trim()
          : "";
      const isCustomDobValue = snapPinSource === "dob" && !approvedResetPin && Boolean(parseDobPartsClient(customPinStr));
      const effectiveCustom =
        approvedResetPin ||
        (customPinStr && customPinStr !== "1234" && !isCustomDobValue ? customPinStr : "");
      if (effectiveCustom) {
        const h = await sha256Hex(`pin:${instId}:${sid}:custom:${effectiveCustom.toLowerCase()}`);
        if (h) pinHashes.custom = h;
        const cDigits = effectiveCustom.replace(/\D/g, "");
        if (cDigits) {
          const hd = await sha256Hex(`pin:${instId}:${sid}:customd:${cDigits}`);
          if (hd) pinHashes.customDigits = hd;
        }
      }

      const dobCandidates = getAllDobPartCandidates(s.dob);
      if (dobCandidates.length > 0) {
        for (const cand of dobCandidates) {
          const canonicalDob = `${cand.day}/${cand.month}/${cand.year}`;
          const hd = await sha256Hex(`pin:${instId}:${sid}:dob:${canonicalDob}`);
          if (hd && !pinHashes.dobCanonical) pinHashes.dobCanonical = hd;
          const ymdDob = `${cand.year}-${cand.month}-${cand.day}`;
          const hyd = await sha256Hex(`pin:${instId}:${sid}:dob:${ymdDob}`);
          if (hyd && !pinHashes.dobCanonical) pinHashes.dobCanonical = hyd;
        }
      } else {
        const dobDigits = String(s.dob || "").replace(/\D/g, "");
        if (dobDigits.length >= 6) {
          const hdd = await sha256Hex(`pin:${instId}:${sid}:dobd:${dobDigits}`);
          if (hdd) pinHashes.dobDigits = hdd;
        }
      }

      const aadhaarDigits = String(s.aadhaar || "").replace(/\D/g, "");
      if (aadhaarDigits.length >= 4) {
        const ha4 = await sha256Hex(`pin:${instId}:${sid}:a4:${aadhaarDigits.slice(-4)}`);
        if (ha4) pinHashes.aadhaar4 = ha4;
      }
      if (aadhaarDigits.length >= 6) {
        const ha6 = await sha256Hex(`pin:${instId}:${sid}:a6:${aadhaarDigits.slice(-6)}`);
        if (ha6) pinHashes.aadhaar6 = ha6;
      }

      const admRaw = String(s.admissionNumber || s.rollNo || s.rollNumber || "").trim();
      if (admRaw) {
        const hadm = await sha256Hex(`pin:${instId}:${sid}:adm:${admRaw.toLowerCase()}`);
        if (hadm) pinHashes.adm = hadm;
        const admDigits = admRaw.replace(/\D/g, "");
        if (admDigits) {
          const hadmd = await sha256Hex(`pin:${instId}:${sid}:admd:${admDigits}`);
          if (hadmd) pinHashes.admDigits = hadmd;
        }
      }

      const phoneDigits = String(s.phone || "").replace(/\D/g, "");
      const phone10 = normalizePhoneLast10(s.phone);
      const familyPhoneHash = phone10 ? await sha256Hex(`phone:${instId}:${phone10}`) : undefined;
      if (phoneDigits.length >= 4) {
        const hp4 = await sha256Hex(`phone4:${instId}:${sid}:${phoneDigits.slice(-4)}`);
        if (hp4) pinHashes.phoneLast4 = hp4;
      }

      const cleanPinReset = s.pinResetRequest
        ? {
            status: s.pinResetRequest.status,
            requestedAt: s.pinResetRequest.requestedAt,
            reviewedAt: s.pinResetRequest.reviewedAt,
          }
        : undefined;

      return {
        id: sid,
        name: s.name,
        classLevel: normalizeHubClass(s.classLevel),
        division: normalizeHubDivision(s.division),
        gender: s.gender || "Male",
        rollNo: s.rollNo ?? s.rollNumber ?? "",
        admissionNumber: s.admissionNumber || "",
        fatherName: s.fatherName || "",
        festivalCategory: s.festivalCategory || "",
        houseTeam: s.houseTeam || "",
        familyId: s.familyId || undefined,
        isActive: true,
        hasCustomPin: Boolean(effectiveCustom),
        phoneMasked: phoneDigits.length >= 4 ? `******${phoneDigits.slice(-4)}` : "",
        familyPhoneHash,
        pinHashes,
        pinResetRequest: cleanPinReset,
      };
    })
  );

  const activeUsthads = (Array.isArray(snapshot.usthads) ? snapshot.usthads : [])
    .filter((u) => u && u.isActive !== false)
    .slice(0, 300);

  const sanitizedUsthads = await Promise.all(
    activeUsthads.map(async (u) => {
      const cleanPin = String(u.pin || "").trim();
      const pinHash = cleanPin ? await sha256Hex(`usthad:${instId}:${u.id}:${cleanPin}`) : "";
      const pinGlobalHash = cleanPin ? await sha256Hex(`usthad:${instId}::${cleanPin}`) : "";
      const cohorts = getUsthadAssignedCohorts(u);
      const uniqueClasses = Array.from(new Set(cohorts.map((c) => c.classLevel)));
      return {
        id: u.id,
        name: u.name,
        classLevel: cohorts[0]?.classLevel || normalizeHubClass(u.classLevel),
        assignedClasses: uniqueClasses,
        division: cohorts[0]?.division || u.division || "All",
        assignedCohorts: cohorts,
        role: u.role === "sadar" || u.role === "staff" ? u.role : "class_usthad",
        permissions: u.permissions || DEFAULT_USTHAD_PERMISSIONS,
        isActive: true,
        isPinLocked: Boolean(u.isPinLocked),
        pinLockedAt: u.pinLockedAt || null,
        pinHash,
        pinGlobalHash,
      };
    })
  );

  const scrubClassesMap = (clsMap?: Record<string, any[]>) => {
    const out: Record<string, any[]> = {};
    Object.entries(clsMap || {}).forEach(([cls, arr]) => {
      if (Array.isArray(arr)) {
        out[cls] = arr.map(scrubResultEntryForSnapshot);
      }
    });
    return out;
  };

  const sanitizedResultsByTerm: Record<string, any> = {};
  Object.entries(snapshot.resultsByTerm || {}).forEach(([tKey, tSnap]: [string, any]) => {
    if (!tSnap || typeof tSnap !== "object") return;
    sanitizedResultsByTerm[tKey] = {
      examTitle: tSnap.examTitle,
      classes: scrubClassesMap(tSnap.classes),
      classSubmissions: tSnap.classSubmissions || {},
      isPublishedToParents: Boolean(tSnap.isPublishedToParents),
      publishedAt: tSnap.publishedAt,
      updatedAt: tSnap.updatedAt,
    };
  });

  const unifiedSnapPinSource: StudentPinSourceType =
    snapshot.madrasaProfile?.studentPinSource ||
    snapshot.examSettings?.studentPinSource ||
    snapshot.tarbiyahCycle?.parentPinSource ||
    "dob";

  const normalizedExamSettings = snapshot.examSettings
    ? { ...snapshot.examSettings, studentPinSource: unifiedSnapPinSource }
    : undefined;

  const normalizeCyclePin = (c: any) =>
    c && typeof c === "object"
      ? {
          ...c,
          parentPinSource: unifiedSnapPinSource,
          parentSecurityEnabled: unifiedSnapPinSource !== "open_access",
        }
      : c;

  const safePrimaryRaw = snapshot.tarbiyahCycle
    ? scrubTarbiyahCycleForSnapshot(normalizeCyclePin(snapshot.tarbiyahCycle))
    : undefined;

  const prioritizedRawCycles = Array.isArray(snapshot.tarbiyahCyclesList) && snapshot.tarbiyahCyclesList.length > 0
    ? [...snapshot.tarbiyahCyclesList]
        .sort((a: any, b: any) => {
          const rank = (c: any) => {
            let score = 0;
            if (safePrimaryRaw && c?.id === safePrimaryRaw.id) score += 1000;
            if (!c?.isArchived && c?.status !== "archived") score += 100;
            if (c?.status === "active") score += 40;
            else if (c?.status === "scheduled") score += 20;
            if (c?.portalVisibility?.parentPortal !== false) score += 10;
            return score;
          };
          const diff = rank(b) - rank(a);
          if (diff !== 0) return diff;
          return String(b?.updatedAt || "").localeCompare(String(a?.updatedAt || ""));
        })
        .slice(0, 15)
        .map((c: any) => scrubTarbiyahCycleForSnapshot(normalizeCyclePin(c)))
        .filter(Boolean)
    : safePrimaryRaw
    ? [safePrimaryRaw]
    : undefined;

  const safePrimaryCycle = safePrimaryRaw || prioritizedRawCycles?.[0];
  const safeCyclesList = prioritizedRawCycles;

  const safeMeelad = snapshot.meeladData
    ? {
        eventInfo: snapshot.meeladData.eventInfo || null,
        teams: Array.isArray(snapshot.meeladData.teams) ? snapshot.meeladData.teams : [],
        categories: Array.isArray(snapshot.meeladData.categories) ? snapshot.meeladData.categories : [],
        stages: Array.isArray(snapshot.meeladData.stages) ? snapshot.meeladData.stages : [],
        students: Array.isArray(snapshot.meeladData.students)
          ? snapshot.meeladData.students.map((ms: any) => ({
              id: ms.id,
              hubStudentId: ms.hubStudentId,
              name: ms.name,
              classNumber: ms.classNumber,
              chestNo: ms.chestNo,
              teamId: ms.teamId,
              categoryId: ms.categoryId,
              assignedProgramIds: ms.assignedProgramIds,
            }))
          : [],
        programs: Array.isArray(snapshot.meeladData.programs) ? snapshot.meeladData.programs : [],
      }
    : undefined;

  const docObj: Record<string, any> = stripUndefinedDeep({
    id: instId,
    ownerUid,
    targetInstId: instId,
    isAlias: false,
    madrasaProfile: {
      ...(snapshot.madrasaProfile || {}),
      studentPinSource: unifiedSnapPinSource,
      snapshotPinSchemaVersion: 3,
    },
    students: sanitizedStudents,
    usthads: sanitizedUsthads,
    classDivisionsMap: snapshot.classDivisionsMap || {},
    classTimetables: snapshot.classTimetables || {},
    examTitle: snapshot.examTitle ? String(snapshot.examTitle).slice(0, 240) : undefined,
    examTerm: snapshot.examTerm ? String(snapshot.examTerm).slice(0, 40) : undefined,
    examSettings: normalizedExamSettings,
    resultsClasses: scrubClassesMap(snapshot.resultsClasses),
    classSubmissions: snapshot.classSubmissions || {},
    resultsByTerm: sanitizedResultsByTerm,
    tarbiyahCycle: safePrimaryCycle,
    tarbiyahCyclesList: safeCyclesList,
    seatingSummary: snapshot.seatingSummary || {},
    dailySeatingSummary:
      snapshot.dailySeatingSummary && Object.keys(snapshot.dailySeatingSummary).length > 0
        ? snapshot.dailySeatingSummary
        : undefined,
    meeladData: safeMeelad,
    feeRules: Array.isArray(snapshot.feeRules) ? snapshot.feeRules.slice(0, 100) : [],
    updatedAt: new Date().toISOString(),
  });

  // Stay safely under Firestore 1 MiB document size ceiling (prioritized active cycles first)
  let serializedLen = JSON.stringify(docObj).length;
  if (serializedLen > 880_000) {
    delete docObj.dailySeatingSummary;
    serializedLen = JSON.stringify(docObj).length;
  }
  if (serializedLen > 880_000) {
    delete docObj.meeladData;
    serializedLen = JSON.stringify(docObj).length;
  }
  if (serializedLen > 880_000 && Array.isArray(docObj.tarbiyahCyclesList) && docObj.tarbiyahCyclesList.length > 3) {
    docObj.tarbiyahCyclesList = docObj.tarbiyahCyclesList.slice(0, 3);
  }

  return docObj;
}

export async function publishSanitizedPortalSnapshotToFirestore(
  _instId: string,
  _ownerUid: string,
  _snapshot: any,
  _forceWrite: boolean = false
): Promise<{ ok: boolean; error?: string }> {
  return { ok: true };
}

export async function pushSadarSnapshotToServer(
  instId: string,
  snapshot: {
    madrasaProfile: any;
    usthads: CentralUsthad[];
    students: Student[];
    deletedStudentIds: TombstoneEntry[];
    classDivisionsMap: Record<string, ClassDivisionEntry[]>;
    tarbiyahCycle?: any;
    tarbiyahCyclesList?: any[];
    [key: string]: any;
  },
  _options?: { forceFirestore?: boolean }
): Promise<{ success: boolean; firestoreOk?: boolean; serverOk?: boolean; firestoreError?: string; pendingPatches?: UsthadSyncPatch[] }> {
  if (!instId) return { success: false };
  const cfg = loadSheetsConfig();
  if (!cfg?.spreadsheetId || !cfg?.bridgeUrl) {
    return { success: true, serverOk: false, firestoreOk: true };
  }
  try {
    const cycles =
      Array.isArray(snapshot.tarbiyahCyclesList) && snapshot.tarbiyahCyclesList.length > 0
        ? snapshot.tarbiyahCyclesList
        : collectTarbiyahV2Cycles(instId);

    await pushFullWorkspaceToSheet(
      cfg.spreadsheetId,
      {
        meta: {
          madrasaName: snapshot.madrasaProfile?.madrasaName || "",
          madrasaRegNo: snapshot.madrasaProfile?.madrasaRegNo || "",
          madrasaPlace: snapshot.madrasaProfile?.madrasaPlace || "",
          madrasaWhatsapp: snapshot.madrasaProfile?.madrasaWhatsapp || "",
          academicYear: snapshot.madrasaProfile?.academicYear || "",
          studentPinSource: snapshot.madrasaProfile?.studentPinSource || "dob",
          siblingSecurityMode: snapshot.madrasaProfile?.siblingSecurityMode || "pin_only",
          autoCalculateMeeladCategory: snapshot.madrasaProfile?.autoCalculateMeeladCategory !== false,
          classDivisionsMap: snapshot.classDivisionsMap || {},
          deletedStudentIds: snapshot.deletedStudentIds || [],
          appsScriptBridgeUrl: cfg.bridgeUrl || "",
        },
        students: snapshot.students || [],
        usthads: snapshot.usthads || [],
        cycles,
      },
      null,
      { madrasaId: instId, bridgeUrl: cfg.bridgeUrl }
    );
    return { success: true, serverOk: true, firestoreOk: true };
  } catch (err: any) {
    return { success: false, serverOk: false, firestoreError: err?.message };
  }
}

export async function pullSadarPendingPatches(instId: string): Promise<UsthadSyncPatch[]> {
  const cfg = loadSheetsConfig();
  if (!cfg?.spreadsheetId || !cfg?.bridgeUrl) return [];
  try {
    const snap = await pullFullWorkspaceFromSheet(cfg.spreadsheetId, {
      bridgeUrl: cfg.bridgeUrl,
      madrasaId: instId,
    });
    return snap.patches
      .filter((p) => p.type === "usthad_patch" && p.status === "pending")
      .map((p) => ({
        patchId: p.id,
        usthadId: p.targetId,
        usthadName: p.payload?.usthadName || "Usthad",
        createdAt: p.createdAt,
        ...(p.payload || {}),
      })) as UsthadSyncPatch[];
  } catch {
    return [];
  }
}

export async function ackSadarPatches(instId: string, patchIds: string[]): Promise<void> {
  const cfg = loadSheetsConfig();
  if (!cfg?.spreadsheetId || !cfg?.bridgeUrl || !patchIds?.length) return;
  try {
    await ackPatchesViaBridge(cfg.spreadsheetId, patchIds, instId, { bridgeUrl: cfg.bridgeUrl });
  } catch {}
}




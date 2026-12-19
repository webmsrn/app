import { isDeadlineExpired, parseDeadlineTimestampMs } from "./utils/deadlineTime";

export interface Student {
  id: string;
  admissionNumber: string; // Optional — can be "" if madrasa has no admission number
  name: string;
  gender: "Male" | "Female";
  dob?: string;
  fatherName?: string;
  phone?: string;
  address?: string;
  classLevel: string; // e.g. "Class 5", "Class 6"
  division: string; // e.g. "A", "B"
  shift: string; // e.g. "Shift 1", "Shift 2"
  isPlaceholder?: boolean; // true if legacy auto-generated placeholder
  rollNumber?: number | string;
  rollNo?: number | string;
  aadhaar?: string;        // Strictly last 6 digits only (for privacy)
  samasthaId?: string;     // Samastha student ID e.g. F01664003
  accessPin?: string;      // Auto-generated or fallback student PIN
  customPin?: string;      // Admin/Usthad manually assigned custom PIN for parent portal
  familyId?: string;       // Optional Family Group ID linking verified siblings
  // Universal Central Hub & Future Suite Fields (Meelad Festival, Fees, etc.)
  academicYear?: string;
  isActive?: boolean;      // false if archived rather than purged
  festivalCategory?: string; // e.g. "കിഡ്ഡീസ് (Kiddies)", "സബ് ജൂനിയർ (Sub-Junior)" or ""
  festivalCategoryManual?: boolean; // true when Sadar manually locked/overrode category
  houseTeam?: string;      // Optional House / Team display name
  houseTeamId?: string;    // Stable team ID (e.g. "team_1") for zero-loss renames
  festivalTags?: string[]; // Optional Meelad / competition tags
  updatedAt?: string;
  sourceModule?: "hub" | "seating" | "result" | "tarbiyah" | "import";
  pinResetRequest?: {
    newPin: string;
    requestedAt: string;
    status: "pending" | "approved" | "rejected";
    reviewedAt?: string;
    reviewedBy?: string;
  };
}

export type SiblingSecurityMode = "strict_family_phone" | "admin_linked_only" | "dual_factor";

export interface StudentSeatingSummary {
  hallId: string;
  hallName: string;
  benchNumber: number;
  seatNumber: number;
  shift: string;
  dayNum?: number;
}

export interface UsthadPermissions {
  canEditStudents: boolean;
  canResetParentPin: boolean;
  canEnterMarks: boolean;
  canManageTarbiyah: boolean;
  canCollectFees: boolean;
  canManageMeelad: boolean;
  canManageWithheld?: boolean;
  canCreateFees?: boolean;
  canEditWorkingDays?: boolean;   // Default true: edit class totalWorkingDays
  canUnlockParentEntry?: boolean; // Default false: unlock expired parent Tarbiyah window
  canPrintClassReports?: boolean; // Default true: Marklist, Hall Ticket & Report Print/PDF
}

export interface UsthadCohortAssignment {
  classLevel: string;
  division: string; // "All" or "A", "B", etc.
}

export interface CentralUsthad {
  id: string;
  name: string;
  phone?: string;
  classLevel: string;
  assignedClasses?: string[]; // Multiple assigned classes (e.g. ["Class 1", "Class 5"])
  division?: string; // "All" or "A", "B", etc. (primary/legacy division)
  assignedCohorts?: UsthadCohortAssignment[]; // Granular class-division assignments (e.g. 1A, 5B)
  pin: string;
  role?: "sadar" | "class_usthad" | "staff";
  permissions?: Partial<UsthadPermissions>;
  isActive?: boolean;
  isPinLocked?: boolean;
  failedPinAttempts?: number;
  pinLockUntil?: string | null;
  pinLockedAt?: string | null;
  lastPinResetAt?: string | null;
  updatedAt?: string;
}

export interface MadrasaCentralProfile {
  madrasaName: string;
  madrasaRegNo: string;
  madrasaPlace: string;
  madrasaPhone: string;
  academicYear?: string;
  activeExamTerm?: ExamTermType;
  autoCalculateMeeladCategory?: boolean;
  siblingSecurityMode?: SiblingSecurityMode;
  seatingPublished?: boolean;
  timetablePublished?: boolean;
  seatingMode?: "fixed" | "daily_shuffle";
  classSignatureLabel?: string;
  headSignatureLabel?: string;
  hallTicketBoardLabel?: string;
  signatureLabelsCustomized?: boolean;
}

export function isSchoolInstitutionName(name?: string | null): boolean {
  const trimmed = (name || "").trim();
  if (!trimmed) return false;
  return /(\bschool\b|\bpublic\s+school\b|\bhigh\s+school\b|\bhss\b|\bh\.?s\.?s\.?\b|\blps\b|\bups\b|\bvidyalaya\b|\bacademy\b|\bcollege\b|\bconvent\b|\bmontessori\b|\bkindergarten\b|\bcbse\b|\bicse\b|\benglish\s+medium\b|സ്കൂൾ|വിദ്യാലയം)/i.test(
    trimmed
  );
}

export function getDefaultSignatureLabels(institutionName?: string | null): {
  isSchool: boolean;
  classSignatureLabel: string;
  headSignatureLabel: string;
} {
  if (isSchoolInstitutionName(institutionName)) {
    return {
      isSchool: true,
      classSignatureLabel: "Class Teacher Signature",
      headSignatureLabel: "Principal / Headmaster (Seal)",
    };
  }
  return {
    isSchool: false,
    classSignatureLabel: "Class Usthad Signature",
    headSignatureLabel: "Sadar Muallim (Seal)",
  };
}

export interface TombstoneEntry {
  studentId: string;
  admissionNumber?: string;
  name?: string;
  classLevel?: string;
  deletedAt: string;
  deletedBy?: string;
}

export interface UsthadTombstoneEntry {
  usthadId: string;
  name?: string;
  deletedAt: string;
}

/**
 * Privacy guard: never store full 12-digit Aadhaar. Always retain at most the last 6 digits.
 */
export function sanitizeAadhaarLast6(raw?: string | number | null): string {
  if (raw === undefined || raw === null) return "";
  const digits = String(raw).replace(/\D/g, "");
  if (!digits) return "";
  return digits.slice(-6);
}

/**
 * Optional Meelad category derivation from DOB or Class Level.
 * Returns "" if auto-calculation is disabled by the madrasa.
 */
export function calculateMeeladCategory(
  dob?: string,
  classLevel?: string,
  autoCalculate: boolean = true
): string {
  if (!autoCalculate) return "";
  const parts = parseDobParts(dob);
  if (parts) {
    const yearNum = parseInt(parts.year, 10);
    const currentYear = new Date().getFullYear();
    const age = currentYear - yearNum;
    if (!isNaN(age) && age > 2 && age < 25) {
      if (age <= 8) return "Sub-Junior";
      if (age <= 12) return "Junior";
      if (age <= 15) return "Senior";
      return "General";
    }
  }
  const clsNum = parseInt(String(classLevel || "").replace(/\D/g, ""), 10);
  if (!isNaN(clsNum) && clsNum > 0) {
    if (clsNum <= 3) return "Sub-Junior";
    if (clsNum <= 6) return "Junior";
    if (clsNum <= 9) return "Senior";
    return "General";
  }
  return "";
}

export interface ExamHall {
  id: string;
  name: string;
  benchesCount: number; // e.g. 15 benches
  benchCapacity: number; // e.g. 2 students per bench, or 3
  isAutomaticCapacity?: boolean; // whether capacity should be dynamic based on assigned students
  reservedGender: "Male" | "Female" | "None";
  reservedClasses: string[]; // empty array means no class reservation
  reservedDivisions?: string[]; // e.g. ["A", "B"] - empty or missing means no division reservation
  reservedShift?: "Shift 1" | "Shift 2" | "Shift 3" | "None";
  boysBenchesCount?: number; // Optional user-specified benches for Boys Zone
  girlsBenchesCount?: number; // Optional user-specified benches for Girls Zone
  zoneSideAssignment?: "BoysLeft_GirlsRight" | "BoysRight_GirlsLeft"; // Side orientation for Boys & Girls zones (Left vs Right)
  isSmallBenchMode?: boolean; // Small bench mode (e.g. 1 or 2 seater compact desks)
  availableDayNums?: number[]; // Specific exam day numbers this hall is available (e.g. [1, 2, 3, 4, 5]). Empty/undefined means all days.
}

export interface SeatingSeat {
  benchIndex: number;
  seatIndexOnBench: number;
  studentId: string | null;
  studentName?: string;
  studentClass?: string;
  studentGender?: "Male" | "Female";
  studentDivision?: string;
  studentAdmissionNo?: string;
  studentRollNo?: string | number;
}

export interface HallAllocation {
  hallId: string;
  hallName: string;
  shift: string;
  benches: SeatingSeat[][]; // Matrix [benchIndex][seatIndex]
  totalStudents: number;
}

export interface SeatingResult {
  shift: string;
  allocations: HallAllocation[];
  unallocatedStudents: Student[];
  warnings: string[];
}

export interface PricingItem {
  id: string;
  name: string;
  nameMl: string;
  description: string;
  descriptionMl: string;
  paperType?: string; // e.g. "250 GSM Self-Adhesive Glossy Sticker Paper (Waterproof)"
  paperTypeMl?: string; // e.g. "250 GSM ലാമിനേറ്റഡ് വാട്ടർപ്രൂഫ് ഗ്ലോസി സ്റ്റിക്കർ ഷീറ്റ്"
  itemsPerPage?: number; // e.g. 4 for desk stickers, 2 for hall tickets, 1 for door register
  pricePerPage?: number; // Rate per A4 sheet / page
  pricingType: "per_page" | "fixed" | "per_student" | "per_hall";
  price: number;
  unitPrice: number;
  defaultQtyLabel?: string;
  enabled: boolean;
  isMandatory?: boolean;
  icon?: string;
}

export interface PricingConfig {
  packageTitle: string;
  packageTitleMl: string;
  packageSubtitle: string;
  packageSubtitleMl: string;
  whatsappSupportPhone: string;
  freeDeliveryThreshold?: number;
  courierFee: number;
  courierTitle: string;
  courierTitleMl: string;
  courierDesc: string;
  courierDescMl: string;
  futureMonthlyPlan?: number;
  futureYearlyPlan?: number;
  items: PricingItem[];
}

export interface OfficialTimetableEntry {
  dayNum: number;
  dateStr: string;
  subject: string;
  timeStr?: string;
  code?: string;
}

export type TimetableSource = "superadmin_verified" | "board_official" | "crowdsourced" | "custom_local";
export type ExamTermType = "quarterly" | "half_yearly" | "annual" | "model" | "general";

export interface TimetableMetadata {
  source: TimetableSource;
  isVerified: boolean;
  lastUpdated: string;
  updatedBy?: string;
  boardName?: string;
  term?: ExamTermType;
  academicYear?: string;
  warningNotice?: string;
}

export interface OfficialBoardTimetable {
  id: string;
  boardGroupId?: string;
  boardName: string;
  boardNameMl: string;
  academicYear: string;
  description: string;
  category?: "general" | "school";
  categoryMl?: string;
  term?: ExamTermType;
  termMl?: string;
  isDefault?: boolean;
  isVerified?: boolean;
  publishedAt?: string;
  lastUpdated?: string;
  updatedBy?: string;
  source?: TimetableSource;
  timing?: string;
  classes: Record<string, OfficialTimetableEntry[]>;
}

export interface SuperAdminUser {
  email: string;
  name?: string;
  addedAt?: string;
  addedBy?: string;
  isRoot?: boolean;
}


export type ResultDisplayMode = "marks_and_grades" | "pass_fail_only" | "grades_only";

export type SubjectCategoryColorKey = "emerald" | "sky" | "amber" | "purple" | "indigo" | "rose" | "slate";

export interface SubjectCategoryItem {
  id: string;
  nameMl: string;
  nameEn: string;
  colorKey: SubjectCategoryColorKey;
  order: number;
}

export type AssessmentComponentKind = "te" | "ce" | "practical" | "sub_paper";

export interface SubjectAssessmentComponent {
  id: string;
  kind: AssessmentComponentKind;
  labelMl: string;
  max: number;
}

export type TermBlueprintKey = "default" | "quarterly" | "half_yearly" | "annual" | "model";

export interface SubjectTermBlueprint {
  maxMark: number;
  passMark: number;
  components: SubjectAssessmentComponent[];
}

export interface SubjectMarkSplitConfig {
  enabled: boolean;
  mainLabelMl: string;              // e.g. "ദുറൂസ്" or "ഫിഖ്ഹ്" or "എഴുത്ത്"
  mainMax: number;                  // e.g. 40
  subLabelMl: string;               // e.g. "ഉപപാഠം" or "CE"
  subMax: number;                   // e.g. 10
  examScope: "all" | "annual_only"; // "all" = every exam, "annual_only" = only when Sadar enables Annual Split
}

export interface SubjectRule {
  subject: string;
  maxMark: number;                  // Default 50
  passMark: number;                 // Default 18 (or 20 for Quran etc.)
  markSplit?: SubjectMarkSplitConfig;
  components?: SubjectAssessmentComponent[];
  isCustomOverride?: boolean;
}

export interface GradeRuleItem {
  id: string;                 // e.g. "g_aplus"
  grade: string;              // "A+", "A", "B+", "B", "C+", "C", "D+", "D"
  label: string;              // e.g. "മുമ്താസ് (A+)", "ജയ്യിദ് ജിദ്ദൻ (A)", etc.
  minMark: number;            // e.g. 45
  maxMark: number;            // e.g. 50
  minPercentage: number;      // e.g. 90
  maxPercentage: number;      // e.g. 100
  isPass: boolean;            // true if this is considered a passing grade (D+ and above)
}

export type PublicAccessSecurity = "direct" | "password" | "dob" | "password_or_dob" | "student_pin";
export type StudentPinSourceType = "aadhaar_last4" | "aadhaar_last6" | "dob" | "adm_no" | "custom_pin" | "open_access";

export interface ParsedDobParts {
  day: string;   // 2-digit "01".."31"
  month: string; // 2-digit "01".."12"
  year: string;  // 4-digit "2015"
}

const MONTH_NAME_MAP: Record<string, string> = {
  jan: "01", january: "01",
  feb: "02", february: "02",
  mar: "03", march: "03",
  apr: "04", april: "04",
  may: "05",
  jun: "06", june: "06",
  jul: "07", july: "07",
  aug: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  oct: "10", october: "10",
  nov: "11", november: "11",
  dec: "12", december: "12"
};

/**
 * Parses any DOB string or Excel serial number (e.g. "2015-05-05", "05/05/2015", "05-05-2015",
 * "5/5/2015", "05-May-2015", "05052015", "20150505", "05/05/15", or Excel serial "42129")
 * into normalized { day, month, year }.
 */
export function parseDobParts(rawDob?: string | number | null): ParsedDobParts | null {
  if (rawDob === undefined || rawDob === null) return null;
  const str = String(rawDob).trim().replace(/^['"]|['"]$/g, "");
  if (!str) return null;

  // 0. Excel serial date number (e.g. 42129 -> 2015-05-05)
  if (/^\d{4,5}(\.\d+)?$/.test(str)) {
    const serial = Math.floor(Number(str));
    if (serial >= 18000 && serial <= 65000) {
      const utcMs = Date.UTC(1899, 11, 30) + serial * 86400000;
      const dt = new Date(utcMs);
      if (!isNaN(dt.getTime())) {
        const y = dt.getUTCFullYear();
        const m = dt.getUTCMonth() + 1;
        const d = dt.getUTCDate();
        if (y >= 1950 && y <= 2035) {
          return {
            day: String(d).padStart(2, "0"),
            month: String(m).padStart(2, "0"),
            year: String(y),
          };
        }
      }
    }
  }

  // 0.5. ISO timestamp or date string with time/timezone (e.g. "2015-05-09T18:30:00.000Z", "2015-05-10T00:00:00.000Z")
  // In Google Apps Script with Indian / Kerala madrasas, midnight IST is stored as previous day 18:30:00 UTC.
  if (
    str.includes("T") ||
    str.includes(":") ||
    str.includes("Z") ||
    str.includes("GMT") ||
    str.includes("+")
  ) {
    const dt = new Date(str);
    if (!isNaN(dt.getTime())) {
      // In IST (UTC+5:30):
      const istMs = dt.getTime() + 5.5 * 3600000;
      const istDate = new Date(istMs);
      const iy = istDate.getUTCFullYear();
      const im = istDate.getUTCMonth() + 1;
      const id = istDate.getUTCDate();
      if (iy >= 1950 && iy <= 2035) {
        return {
          day: String(id).padStart(2, "0"),
          month: String(im).padStart(2, "0"),
          year: String(iy),
        };
      }
    }
  }

  // 1. YYYY-MM-DD or YYYY/MM/DD (HTML <input type="date" /> format)
  const isoMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    const year = isoMatch[1];
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { day: String(d).padStart(2, "0"), month: String(m).padStart(2, "0"), year };
    }
  }

  // 2. DD-MM-YYYY or DD/MM/YYYY or D/M/YYYY (Indian / Samastha CSV standard)
  const dmyMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmyMatch) {
    const p1 = parseInt(dmyMatch[1], 10);
    const p2 = parseInt(dmyMatch[2], 10);
    const year = dmyMatch[3];
    if (p1 > 12 && p2 >= 1 && p2 <= 12) {
      return { day: String(p1).padStart(2, "0"), month: String(p2).padStart(2, "0"), year };
    }
    if (p2 > 12 && p1 >= 1 && p1 <= 12) {
      return { day: String(p2).padStart(2, "0"), month: String(p1).padStart(2, "0"), year };
    }
    if (p1 >= 1 && p1 <= 31 && p2 >= 1 && p2 <= 12) {
      return { day: String(p1).padStart(2, "0"), month: String(p2).padStart(2, "0"), year };
    }
  }

  // 3. DD-MMM-YYYY or DD MMM YYYY (e.g. "05-May-2015", "5 May 2015")
  const namedMonthMatch = str.match(/^(\d{1,2})[-/\s.,]+([a-zA-Z]+)[-/\s.,]+(\d{2,4})$/);
  if (namedMonthMatch) {
    const d = parseInt(namedMonthMatch[1], 10);
    const mStr = namedMonthMatch[2].toLowerCase();
    let yStr = namedMonthMatch[3];
    if (yStr.length === 2) {
      const yNum = parseInt(yStr, 10);
      yStr = yNum <= 40 ? `20${yStr}` : `19${yStr}`;
    }
    const month = MONTH_NAME_MAP[mStr] || MONTH_NAME_MAP[mStr.slice(0, 3)];
    if (month && d >= 1 && d <= 31) {
      return { day: String(d).padStart(2, "0"), month, year: yStr };
    }
  }

  // 4. DD-MM-YY or DD/MM/YY (2-digit year at end)
  const dmyShortMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})$/);
  if (dmyShortMatch) {
    const p1 = parseInt(dmyShortMatch[1], 10);
    const p2 = parseInt(dmyShortMatch[2], 10);
    const yShort = parseInt(dmyShortMatch[3], 10);
    const year =
      yShort <= 40 ? `20${String(yShort).padStart(2, "0")}` : `19${String(yShort).padStart(2, "0")}`;
    if (p1 >= 1 && p1 <= 31 && p2 >= 1 && p2 <= 12) {
      return { day: String(p1).padStart(2, "0"), month: String(p2).padStart(2, "0"), year };
    }
  }

  // 5. Pure 8-digit string: either YYYYMMDD ("20150505") or DDMMYYYY ("05052015")
  const digits = str.replace(/\D/g, "");
  if (digits.length === 8) {
    const first4 = parseInt(digits.slice(0, 4), 10);
    const last4 = parseInt(digits.slice(4, 8), 10);
    if (first4 >= 1950 && first4 <= 2035) {
      const m = parseInt(digits.slice(4, 6), 10);
      const d = parseInt(digits.slice(6, 8), 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return {
          day: String(d).padStart(2, "0"),
          month: String(m).padStart(2, "0"),
          year: String(first4),
        };
      }
    }
    if (last4 >= 1950 && last4 <= 2035) {
      const d = parseInt(digits.slice(0, 2), 10);
      const m = parseInt(digits.slice(2, 4), 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return {
          day: String(d).padStart(2, "0"),
          month: String(m).padStart(2, "0"),
          year: String(last4),
        };
      }
    }
  }

  return null;
}

/**
 * Returns all plausible { day, month, year } candidate interpretations for a given date input,
 * accounting for timezone shifts (IST, Gulf, UTC, Local), literal string matches, and month/day inversions.
 */
export function getAllDobPartCandidates(rawDob?: string | number | null): ParsedDobParts[] {
  if (rawDob === undefined || rawDob === null) return [];
  const str = String(rawDob).trim().replace(/^['"]|['"]$/g, "");
  if (!str) return [];

  const candidates: ParsedDobParts[] = [];
  const seen = new Set<string>();
  const add = (p: ParsedDobParts | null) => {
    if (!p) return;
    const k = `${p.year}-${p.month}-${p.day}`;
    if (!seen.has(k)) {
      seen.add(k);
      candidates.push(p);
    }
  };

  // Primary parsed candidate
  add(parseDobParts(str));

  // If timestamp, add IST (+5:30), Gulf (+4:00), UTC, and Local
  if (
    str.includes("T") ||
    str.includes(":") ||
    str.includes("Z") ||
    str.includes("GMT") ||
    str.includes("+")
  ) {
    const dt = new Date(str);
    if (!isNaN(dt.getTime())) {
      // 1. IST (UTC+5:30)
      const ist = new Date(dt.getTime() + 5.5 * 3600000);
      add({
        day: String(ist.getUTCDate()).padStart(2, "0"),
        month: String(ist.getUTCMonth() + 1).padStart(2, "0"),
        year: String(ist.getUTCFullYear()),
      });
      // 2. Gulf (UTC+4:00)
      const gst = new Date(dt.getTime() + 4 * 3600000);
      add({
        day: String(gst.getUTCDate()).padStart(2, "0"),
        month: String(gst.getUTCMonth() + 1).padStart(2, "0"),
        year: String(gst.getUTCFullYear()),
      });
      // 3. UTC
      add({
        day: String(dt.getUTCDate()).padStart(2, "0"),
        month: String(dt.getUTCMonth() + 1).padStart(2, "0"),
        year: String(dt.getUTCFullYear()),
      });
      // 4. Local
      add({
        day: String(dt.getDate()).padStart(2, "0"),
        month: String(dt.getMonth() + 1).padStart(2, "0"),
        year: String(dt.getFullYear()),
      });
    }
  }

  // Also check raw string regex matches without timezone
  const isoMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      add({
        day: String(d).padStart(2, "0"),
        month: String(m).padStart(2, "0"),
        year: y,
      });
    }
  }

  const dmyMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmyMatch) {
    const p1 = parseInt(dmyMatch[1], 10);
    const p2 = parseInt(dmyMatch[2], 10);
    let y = dmyMatch[3];
    if (y.length === 2) {
      const yn = parseInt(y, 10);
      y = yn <= 40 ? `20${y}` : `19${y}`;
    }
    // Case 1: p1 is day, p2 is month
    if (p1 >= 1 && p1 <= 31 && p2 >= 1 && p2 <= 12) {
      add({
        day: String(p1).padStart(2, "0"),
        month: String(p2).padStart(2, "0"),
        year: y,
      });
    }
    // Case 2: p2 is day, p1 is month (swapped)
    if (p2 >= 1 && p2 <= 31 && p1 >= 1 && p1 <= 12) {
      add({
        day: String(p2).padStart(2, "0"),
        month: String(p1).padStart(2, "0"),
        year: y,
      });
    }
  }

  const digits = str.replace(/\D/g, "");
  if (digits.length === 8) {
    // YYYYMMDD
    const y1 = parseInt(digits.slice(0, 4), 10);
    const m1 = parseInt(digits.slice(4, 6), 10);
    const d1 = parseInt(digits.slice(6, 8), 10);
    if (y1 >= 1950 && y1 <= 2035 && m1 >= 1 && m1 <= 12 && d1 >= 1 && d1 <= 31) {
      add({
        day: String(d1).padStart(2, "0"),
        month: String(m1).padStart(2, "0"),
        year: String(y1),
      });
    }
    // DDMMYYYY
    const d2 = parseInt(digits.slice(0, 2), 10);
    const m2 = parseInt(digits.slice(2, 4), 10);
    const y2 = parseInt(digits.slice(4, 8), 10);
    if (y2 >= 1950 && y2 <= 2035 && m2 >= 1 && m2 <= 12 && d2 >= 1 && d2 <= 31) {
      add({
        day: String(d2).padStart(2, "0"),
        month: String(m2).padStart(2, "0"),
        year: String(y2),
      });
    }
  }

  return candidates;
}

/**
 * Formats any DOB into DD/MM/YYYY for clear display (or returns trimmed original if unparseable)
 */
export function formatDobReadable(rawDob?: string): string {
  const parts = parseDobParts(rawDob);
  if (parts) return `${parts.day}/${parts.month}/${parts.year}`;
  return (rawDob || "").trim();
}

/**
 * Converts any DOB string into YYYY-MM-DD for HTML <input type="date" />
 */
export function toDobDateInputValue(rawDob?: string): string {
  const parts = parseDobParts(rawDob);
  if (parts) return `${parts.year}-${parts.month}-${parts.day}`;
  return "";
}

/**
 * Universal DOB matcher that compares student DOB and user-entered DOB across full date formats
 * (YYYY-MM-DD from calendar picker, DD/MM/YYYY, DD-MM-YYYY, DDMMYYYY, YYYYMMDD, and ISO timestamps).
 */
export function doesDobMatch(studentDob?: string, enteredInput?: string): boolean {
  const sRaw = (studentDob || "").trim().replace(/^['"]|['"]$/g, "");
  const eRaw = (enteredInput || "").trim().replace(/^['"]|['"]$/g, "");
  if (!sRaw || !eRaw) return false;

  if (sRaw.toLowerCase() === eRaw.toLowerCase()) return true;

  const sCandidates = getAllDobPartCandidates(sRaw);
  const eCandidates = getAllDobPartCandidates(eRaw);

  for (const sc of sCandidates) {
    for (const ec of eCandidates) {
      if (
        sc.year === ec.year &&
        ((sc.month === ec.month && sc.day === ec.day) ||
          (sc.month === ec.day && sc.day === ec.month))
      ) {
        return true;
      }
    }
  }

  const sDigits = sRaw.replace(/\D/g, "");
  const eDigits = eRaw.replace(/\D/g, "");
  if (sDigits && eDigits && sDigits === eDigits) return true;

  for (const sc of sCandidates) {
    const scDmy = `${sc.day}${sc.month}${sc.year}`;
    const scYmd = `${sc.year}${sc.month}${sc.day}`;
    if (eDigits === scDmy || eDigits === scYmd) return true;
  }
  for (const ec of eCandidates) {
    const ecDmy = `${ec.day}${ec.month}${ec.year}`;
    const ecYmd = `${ec.year}${ec.month}${ec.day}`;
    if (sDigits === ecDmy || sDigits === ecYmd) return true;
  }

  const getDobVariations = (digits: string): string[] => {
    const vars: string[] = [digits];
    if (digits.length === 8) {
      const y1 = digits.slice(0, 4);
      const m1 = digits.slice(4, 6);
      const d1 = digits.slice(6, 8);
      vars.push(`${y1}${m1}${d1}`);
      vars.push(`${d1}${m1}${y1}`);
      const d2 = digits.slice(0, 2);
      const m2 = digits.slice(2, 4);
      const y2 = digits.slice(4, 8);
      vars.push(`${y2}${m2}${d2}`);
      vars.push(`${d2}${m2}${y2}`);
    }
    return vars;
  };

  const sVars = getDobVariations(sDigits);
  const eVars = getDobVariations(eDigits);
  for (const sv of sVars) {
    for (const ev of eVars) {
      if (sv === ev && sv.length >= 6) return true;
    }
  }

  return false;
}

export interface EffectivePinInfo {
  pinValue: string;
  pin: string;
  isCustom: boolean;
  isFallback: boolean;
  missingPrimaryField: boolean;
  sourceLabelMl: string;
  effectiveSource: string;
  fallbackHintMl: string;
  fallbackReasonMalayalam: string;
}

export function getPasswordFieldMetaMl(
  pinSource: StudentPinSourceType = "dob"
): {
  fieldNameMl: string;
  shortFieldMl: string;
  exampleMl: string;
} {
  if (pinSource === "open_access") {
    return {
      fieldNameMl: "ഓപ്പൺ ആക്സസ് (പാസ്‌വേഡ് ഇല്ല)",
      shortFieldMl: "ഓപ്പൺ",
      exampleMl: "പാസ്‌വേഡ് ആവശ്യമില്ല",
    };
  }
  if (pinSource === "custom_pin") {
    return {
      fieldNameMl: "കസ്റ്റം PIN (Custom PIN)",
      shortFieldMl: "കസ്റ്റം PIN",
      exampleMl: "ഉദാ: 2468",
    };
  }
  if (pinSource === "aadhaar_last4") {
    return {
      fieldNameMl: "ആധാർ നമ്പർ (അവസാന 4 അക്കം)",
      shortFieldMl: "ആധാർ നമ്പർ",
      exampleMl: "ആധാറിന്റെ അവസാന 4 അക്കം",
    };
  }
  if (pinSource === "aadhaar_last6") {
    return {
      fieldNameMl: "ആധാർ നമ്പർ (അവസാന 6 അക്കം)",
      shortFieldMl: "ആധാർ നമ്പർ",
      exampleMl: "ആധാറിന്റെ അവസാന 6 അക്കം",
    };
  }
  if (pinSource === "adm_no") {
    return {
      fieldNameMl: "അഡ്മിഷൻ നമ്പർ",
      shortFieldMl: "അഡ്മിഷൻ നമ്പർ",
      exampleMl: "കുട്ടിയുടെ അഡ്മിഷൻ നമ്പർ",
    };
  }
  return {
    fieldNameMl: "ജനനത്തീയതി (DOB)",
    shortFieldMl: "DOB (ജനനത്തീയതി)",
    exampleMl: "കലണ്ടറിൽ നിന്ന് ജനനത്തീയതി തിരഞ്ഞെടുക്കുക",
  };
}

export function isStudentPasswordMissing(
  student: {
    aadhaar?: string;
    dob?: string;
    admissionNumber?: string;
    rollNo?: string | number;
    accessPin?: string;
    customPin?: string;
    pinResetRequest?: {
      newPin?: string;
      status?: "pending" | "approved" | "rejected";
    };
  },
  pinSource: StudentPinSourceType = "dob"
): boolean {
  if (pinSource === "open_access") return false;
  const cleanCustom = (student.customPin || "").trim();
  if (pinSource === "custom_pin") {
    return !(cleanCustom && cleanCustom !== "1234");
  }
  if (
    cleanCustom &&
    cleanCustom !== "1234" &&
    student.pinResetRequest?.status === "approved"
  ) {
    return false;
  }
  if (pinSource === "aadhaar_last4") {
    return (student.aadhaar || "").replace(/\D/g, "").length < 4;
  }
  if (pinSource === "aadhaar_last6") {
    return (student.aadhaar || "").replace(/\D/g, "").length < 6;
  }
  if (pinSource === "adm_no") {
    return !String(student.admissionNumber || student.rollNo || "").trim();
  }
  // pinSource === "dob" (requires a full parseable DOB date)
  const sDob = (
    student.dob ||
    (student as any).DOB ||
    (student as any).dateOfBirth ||
    (student as any).birthDate ||
    (student as any).date_of_birth ||
    (student as any).DateOfBirth ||
    (student as any)["Date of Birth"] ||
    ""
  ).trim();
  return !sDob || !parseDobParts(sDob);
}

/**
 * Returns strict PIN details strictly for the configured `pinSource` (defaults to "dob").
 * Never falls back across fields, never allows "1234" default, and never lets customPin override non-custom modes.
 */
export function getEffectiveStudentPinInfo(
  student: {
    aadhaar?: string;
    dob?: string;
    admissionNumber?: string;
    rollNo?: string | number;
    accessPin?: string;
    customPin?: string;
    pinResetRequest?: {
      newPin?: string;
      status?: "pending" | "approved" | "rejected";
    };
  },
  pinSource: StudentPinSourceType = "dob"
): EffectivePinInfo {
  const effectiveDob = (
    student.dob ||
    (student as any).DOB ||
    (student as any).dateOfBirth ||
    (student as any).birthDate ||
    (student as any).date_of_birth ||
    (student as any).DateOfBirth ||
    (student as any)["Date of Birth"] ||
    ""
  ).trim();
  const cleanAadhaar = (
    student.aadhaar ||
    (student as any).Aadhaar ||
    (student as any).uid ||
    ""
  ).replace(/\D/g, "");
  const dobFormatted = formatDobReadable(effectiveDob);
  const cleanAdm = String(
    student.admissionNumber ||
      student.rollNo ||
      (student as any).admNo ||
      (student as any).admissionNo ||
      ""
  ).trim();

  if (pinSource === "open_access") {
    return {
      pinValue: "",
      pin: "",
      isCustom: false,
      isFallback: false,
      missingPrimaryField: false,
      sourceLabelMl: "പാസ്‌വേഡ് ആവശ്യമില്ല (ഓപ്പൺ ആക്സസ്)",
      effectiveSource: "പാസ്‌വേഡ് ആവശ്യമില്ല (ഓപ്പൺ ആക്സസ്)",
      fallbackHintMl: "പാസ്‌വേഡ് ഇല്ലാതെ നേരിട്ട് പ്രവേശിക്കാം",
      fallbackReasonMalayalam: "പാസ്‌വേഡ് ഇല്ലാതെ നേരിട്ട് പ്രവേശിക്കാം",
    };
  }

  const studentCustomPin = (student.customPin || "").trim();
  if (
    studentCustomPin &&
    studentCustomPin !== "1234" &&
    student.pinResetRequest?.status === "approved"
  ) {
    return {
      pinValue: studentCustomPin,
      pin: studentCustomPin,
      isCustom: true,
      isFallback: false,
      missingPrimaryField: false,
      sourceLabelMl: "വ്യക്തിഗത കസ്റ്റം PIN (പിൻ റീസെറ്റ് ചെയ്തത്)",
      effectiveSource: "വ്യക്തിഗത കസ്റ്റം PIN",
      fallbackHintMl: "റീസെറ്റ് ചെയ്ത പുതിയ PIN നൽകുക",
      fallbackReasonMalayalam: "റീസെറ്റ് ചെയ്ത പുതിയ PIN നൽകുക",
    };
  }

  if (pinSource === "custom_pin") {
    if (studentCustomPin && studentCustomPin !== "1234") {
      return {
        pinValue: studentCustomPin,
        pin: studentCustomPin,
        isCustom: true,
        isFallback: false,
        missingPrimaryField: false,
        sourceLabelMl: "വ്യക്തിഗത കസ്റ്റം PIN",
        effectiveSource: "വ്യക്തിഗത കസ്റ്റം PIN",
        fallbackHintMl: "മദ്റസ നൽകിയ വ്യക്തിഗത കസ്റ്റം PIN നൽകുക",
        fallbackReasonMalayalam: "മദ്റസ നൽകിയ വ്യക്തിഗത കസ്റ്റം PIN നൽകുക",
      };
    }
    const missingHint =
      "ഈ കുട്ടിക്ക് കസ്റ്റം PIN ചേർത്തിട്ടില്ല (ബ്ലാങ്കാണ്). ക്ലാസ് ഉസ്താദ് അല്ലെങ്കിൽ സദർ ഉസ്താദ് മുഖേന കസ്റ്റം PIN ചേർത്താൽ മാത്രമേ പ്രവേശിക്കാനാകൂ.";
    return {
      pinValue: "",
      pin: "",
      isCustom: true,
      isFallback: false,
      missingPrimaryField: true,
      sourceLabelMl: "കസ്റ്റം PIN (ബ്ലാങ്കാണ്)",
      effectiveSource: "കസ്റ്റം PIN (ബ്ലാങ്കാണ്)",
      fallbackHintMl: missingHint,
      fallbackReasonMalayalam: missingHint,
    };
  }

  if (pinSource === "aadhaar_last4") {
    if (cleanAadhaar.length >= 4) {
      const val = cleanAadhaar.slice(-4);
      return {
        pinValue: val,
        pin: val,
        isCustom: false,
        isFallback: false,
        missingPrimaryField: false,
        sourceLabelMl: "ആധാർ അവസാന 4 അക്കം",
        effectiveSource: "ആധാർ അവസാന 4 അക്കം",
        fallbackHintMl: "കുട്ടിയുടെ ആധാർ നമ്പറിന്റെ അവസാന 4 അക്കം നൽകുക",
        fallbackReasonMalayalam: "കുട്ടിയുടെ ആധാർ നമ്പറിന്റെ അവസാന 4 അക്കം നൽകുക",
      };
    }
    const missingHint =
      "ഈ കുട്ടിയുടെ ആധാർ നമ്പർ (അവസാന 4 അക്കം) ഡാറ്റയിൽ ബ്ലാങ്കാണ്. ക്ലാസ് ഉസ്താദ് / മദ്റസ മുഖേന ആധാർ നമ്പർ ചേർത്താൽ മാത്രമേ ലോഗിൻ ചെയ്യാനാകൂ.";
    return {
      pinValue: "",
      pin: "",
      isCustom: false,
      isFallback: false,
      missingPrimaryField: true,
      sourceLabelMl: "ആധാർ അവസാന 4 അക്കം (ബ്ലാങ്കാണ്)",
      effectiveSource: "ആധാർ അവസാന 4 അക്കം (ബ്ലാങ്കാണ്)",
      fallbackHintMl: missingHint,
      fallbackReasonMalayalam: missingHint,
    };
  }

  if (pinSource === "aadhaar_last6") {
    if (cleanAadhaar.length >= 6) {
      const val = cleanAadhaar.slice(-6);
      return {
        pinValue: val,
        pin: val,
        isCustom: false,
        isFallback: false,
        missingPrimaryField: false,
        sourceLabelMl: "ആധാർ അവസാന 6 അക്കം",
        effectiveSource: "ആധാർ അവസാന 6 അക്കം",
        fallbackHintMl: "കുട്ടിയുടെ ആധാർ നമ്പറിന്റെ അവസാന 6 അക്കം നൽകുക",
        fallbackReasonMalayalam: "കുട്ടിയുടെ ആധാർ നമ്പറിന്റെ അവസാന 6 അക്കം നൽകുക",
      };
    }
    const missingHint =
      "ഈ കുട്ടിയുടെ ആധാർ നമ്പർ (അവസാന 6 അക്കം) ഡാറ്റയിൽ ബ്ലാങ്കാണ് / പൂർണ്ണമല്ല. ക്ലാസ് ഉസ്താദ് / മദ്റസ മുഖേന ആധാർ നമ്പർ ചേർത്താൽ മാത്രമേ ലോഗിൻ ചെയ്യാനാകൂ.";
    return {
      pinValue: "",
      pin: "",
      isCustom: false,
      isFallback: false,
      missingPrimaryField: true,
      sourceLabelMl: "ആധാർ അവസാന 6 അക്കം (ബ്ലാങ്കാണ്)",
      effectiveSource: "ആധാർ അവസാന 6 അക്കം (ബ്ലാങ്കാണ്)",
      fallbackHintMl: missingHint,
      fallbackReasonMalayalam: missingHint,
    };
  }

  if (pinSource === "adm_no") {
    if (cleanAdm) {
      return {
        pinValue: cleanAdm,
        pin: cleanAdm,
        isCustom: false,
        isFallback: false,
        missingPrimaryField: false,
        sourceLabelMl: "അഡ്മിഷൻ നമ്പർ",
        effectiveSource: "അഡ്മിഷൻ നമ്പർ",
        fallbackHintMl: "കുട്ടിയുടെ മദ്റസ അഡ്മിഷൻ നമ്പർ നൽകുക",
        fallbackReasonMalayalam: "കുട്ടിയുടെ മദ്റസ അഡ്മിഷൻ നമ്പർ നൽകുക",
      };
    }
    const missingHint =
      "ഈ കുട്ടിയുടെ അഡ്മിഷൻ നമ്പർ ഡാറ്റയിൽ ബ്ലാങ്കാണ്. ക്ലാസ് ഉസ്താദ് / മദ്റസ മുഖേന അഡ്മിഷൻ നമ്പർ ചേർത്താൽ മാത്രമേ ലോഗിൻ ചെയ്യാനാകൂ.";
    return {
      pinValue: "",
      pin: "",
      isCustom: false,
      isFallback: false,
      missingPrimaryField: true,
      sourceLabelMl: "അഡ്മിഷൻ നമ്പർ (ബ്ലാങ്കാണ്)",
      effectiveSource: "അഡ്മിഷൻ നമ്പർ (ബ്ലാങ്കാണ്)",
      fallbackHintMl: missingHint,
      fallbackReasonMalayalam: missingHint,
    };
  }

  // pinSource === "dob" (default)
  const sDob = effectiveDob;
  if (sDob) {
    const dobParsed = parseDobParts(sDob);
    const val = dobParsed && dobFormatted ? dobFormatted : sDob;
    return {
      pinValue: val,
      pin: val,
      isCustom: false,
      isFallback: false,
      missingPrimaryField: false,
      sourceLabelMl: "ജനനത്തീയതി (DOB)",
      effectiveSource: "ജനനത്തീയതി (DOB)",
      fallbackHintMl: "കലണ്ടറിൽ നിന്ന് കുട്ടിയുടെ ജനനത്തീയതി (DOB) തിരഞ്ഞെടുക്കുക",
      fallbackReasonMalayalam: "കലണ്ടറിൽ നിന്ന് കുട്ടിയുടെ ജനനത്തീയതി (DOB) തിരഞ്ഞെടുക്കുക",
    };
  }
  const missingDobHint =
    "ഈ കുട്ടിയുടെ പൂർണ്ണ ജനനത്തീയതി (DD/MM/YYYY) ഡാറ്റയിൽ നൽകിയിട്ടില്ല. ക്ലാസ് ഉസ്താദ് / സദർ ഉസ്താദ് മുഖേന പൂർണ്ണ DOB ചേർത്താൽ മാത്രമേ Date Picker വഴി ലോഗിൻ ചെയ്യാനാകൂ.";
  return {
    pinValue: "",
    pin: "",
    isCustom: false,
    isFallback: false,
    missingPrimaryField: true,
    sourceLabelMl: "ജനനത്തീയതി (പൂർണ്ണ DOB ഇല്ല)",
    effectiveSource: "ജനനത്തീയതി (പൂർണ്ണ DOB ഇല്ല)",
    fallbackHintMl: missingDobHint,
    fallbackReasonMalayalam: missingDobHint,
  };
}

export function deriveStudentPin(
  student: {
    aadhaar?: string;
    dob?: string;
    admissionNumber?: string;
    rollNo?: string | number;
    accessPin?: string;
    customPin?: string;
    pinResetRequest?: {
      newPin?: string;
      status?: "pending" | "approved" | "rejected";
    };
  },
  pinSource: StudentPinSourceType = "dob"
): string {
  return getEffectiveStudentPinInfo(student, pinSource).pinValue;
}

/**
 * Strictly verifies ONLY the active configured `pinSource` (defaults to "dob").
 * Rejects any cross-field values, auto-generated accessPin leaks, and default "1234" backdoors.
 */
export function verifyStrictStudentPin(
  student: {
    aadhaar?: string;
    dob?: string;
    admissionNumber?: string;
    rollNo?: string | number;
    accessPin?: string;
    customPin?: string;
    pinResetRequest?: {
      newPin?: string;
      status?: "pending" | "approved" | "rejected";
    };
  },
  enteredValue: string,
  pinSource: StudentPinSourceType = "dob"
): boolean {
  if (pinSource === "open_access") return true;

  const rawEntered = (enteredValue || "").trim();
  if (!rawEntered) return false;
  const cleanEnteredDigits = rawEntered.replace(/\D/g, "");

  const studentCustomPin = (student.customPin || "").trim();
  if (
    studentCustomPin &&
    studentCustomPin !== "1234" &&
    student.pinResetRequest?.status === "approved"
  ) {
    // Once a new PIN is approved by Usthad, ONLY this approved custom PIN is valid.
    // The previous password (DOB) is strictly and permanently disabled for security.
    return (
      rawEntered.toLowerCase() === studentCustomPin.toLowerCase() ||
      Boolean(cleanEnteredDigits && cleanEnteredDigits === studentCustomPin.replace(/\D/g, "")) ||
      doesDobMatch(studentCustomPin, rawEntered)
    );
  }

  if (pinSource === "custom_pin") {
    if (studentCustomPin && studentCustomPin !== "1234") {
      return (
        rawEntered.toLowerCase() === studentCustomPin.toLowerCase() ||
        Boolean(cleanEnteredDigits && cleanEnteredDigits === studentCustomPin.replace(/\D/g, ""))
      );
    }
    return false;
  }

  if (pinSource === "dob") {
    const effectiveDob = (
      student.dob ||
      (student as any).DOB ||
      (student as any).dateOfBirth ||
      (student as any).birthDate ||
      (student as any).date_of_birth ||
      (student as any).DateOfBirth ||
      (student as any)["Date of Birth"] ||
      ""
    ).trim();
    return Boolean(effectiveDob && doesDobMatch(effectiveDob, rawEntered));
  }

  if (pinSource === "aadhaar_last4") {
    const cleanAadhaar = (student.aadhaar || "").replace(/\D/g, "");
    return Boolean(
      cleanAadhaar.length >= 4 &&
        cleanEnteredDigits &&
        cleanEnteredDigits === cleanAadhaar.slice(-4)
    );
  }

  if (pinSource === "aadhaar_last6") {
    const cleanAadhaar = (student.aadhaar || "").replace(/\D/g, "");
    return Boolean(
      cleanAadhaar.length >= 6 &&
        cleanEnteredDigits &&
        cleanEnteredDigits === cleanAadhaar.slice(-6)
    );
  }

  if (pinSource === "adm_no") {
    const admRaw = String(student.admissionNumber || student.rollNo || "").trim();
    const admDigits = admRaw.replace(/\D/g, "");
    if (!admRaw) return false;
    return (
      rawEntered.toLowerCase() === admRaw.toLowerCase() ||
      Boolean(admDigits && cleanEnteredDigits === admDigits)
    );
  }

  return false;
}

export function verifyStudentPin(
  student: {
    aadhaar?: string;
    dob?: string;
    admissionNumber?: string;
    rollNo?: string | number;
    accessPin?: string;
    customPin?: string;
    pinResetRequest?: {
      newPin?: string;
      status?: "pending" | "approved" | "rejected";
    };
  },
  enteredValue: string,
  pinSource: StudentPinSourceType = "dob"
): boolean {
  return verifyStrictStudentPin(student, enteredValue, pinSource);
}

export interface ExamResultSettings {
  defaultMaxMark: number;       // Standard madrasa exam default is 50
  defaultPassMark: number;      // Standard pass mark is 18 (out of 50)
  subjectRules: Record<string, SubjectRule>; // e.g. "ഖുർആൻ": { subject: "ഖുർആൻ", maxMark: 50, passMark: 20 }
  gradeRules?: GradeRuleItem[]; // Customizable grading scale rules
  displayMode: ResultDisplayMode; // "marks_and_grades" | "pass_fail_only" | "grades_only"
  
  // Attendance & Working Days
  defaultWorkingDays?: number;              // e.g. 180 or 200 days
  classWorkingDays?: Record<string, number>; // classLevel -> total working days (e.g. {"ക്ലാസ്സ് 5": 190})

  // Public Visibility Toggles
  showRank: boolean;            // Rank calculation
  showPercentage: boolean;      // Show percentage on public report
  showTotalMarks: boolean;      // Show grand total on public report
  showAttendance: boolean;      // Show attendance (ഹാജർ) on public report
  showSubjectMarks: boolean;    // Show subject-wise breakdown table (if false, shows overall pass/fail only)
  enableAnnualSplitMarks?: boolean;      // Legacy manual Sadar toggle for annual_only split marks
  ignoreCePracticalSplits?: boolean;     // Sadar 1-switch override: ignore CE/Practical & treat as full TE
  collapseAllSplitsToTe?: boolean;       // Optional companion toggle: also collapse sub_paper (e.g. ഉപപാഠം) into single TE
  useLocalMaxOverride?: boolean;         // Sadar switched exam max marks locally (e.g. Model Exam 25/30/100)
  showSubMarksInReport?: boolean;        // Teacher/Sadar toggle: show component breakdown vs total only in final reports
  showSubColumnsInPrintMarklist?: boolean; // Toggle for showing component columns in printable marklist

  passCriteria: "all_subjects" | "overall_percentage"; // All subjects must pass

  // Security & Authentication Settings for Parents
  publicSearchMethod?: "dropdown" | "live_search" | "all"; // Student selection method in public portal
  publicAccessMode: PublicAccessSecurity; // "direct" | "password" | "dob" | "password_or_dob" | "student_pin"
  securityMode?: PublicAccessSecurity;    // Synchronized alias for publicAccessMode
  studentPinSource?: StudentPinSourceType; // Sub-question choice: "aadhaar_last4" | "aadhaar_last6" | "dob" | "adm_no"
  siblingSecurityMode?: SiblingSecurityMode; // Admin security policy for Parent Portal Sibling Switcher
  accessPassword?: string;                // General access password / PIN
  requireCaptcha: boolean;                // Simple verification captcha before viewing

  // Scheduling & Countdown Timer
  scheduleEnabled: boolean;
  scheduledPublishTime?: string;          // ISO string e.g. "2026-09-25T10:00"
  countdownTitle?: string;                // Custom title for countdown
  publishedClasses?: Record<string, boolean>; // Class-wise publish toggles (defaults to true if omitted)
  publishedTerms?: Partial<Record<ExamTermType, boolean>>; // Per-term parent portal publish toggles
  absentFail: boolean;                    // Whether "Absent" should count as a Fail
}

export interface StudentResultEntry {
  studentId: string;
  admissionNumber: string;
  rollNo?: string | number;
  name: string;
  classLevel: string;
  division?: string;
  gender?: "Male" | "Female";
  dob?: string;                                // Date of birth (YYYY-MM-DD or DD/MM/YYYY)
  fatherName?: string;
  phone?: string;
  aadhaar?: string;
  samasthaId?: string;
  accessPin?: string;
  customPin?: string;                          // Admin/Usthad manually assigned custom PIN for this student
  daysPresent?: number;                        // Number of days attended (e.g. 182)
  totalWorkingDays?: number;                   // Total working days for this class (e.g. 190)
  attendance?: string;                         // Attendance string: e.g. "182 / 190", "94%", "A"
  subjectMarks: Record<string, number | null>; // subject name -> mark
  subjectSubMarks?: Record<string, { main?: number | null; sub?: number | null }>; // legacy 2-part split marks
  subjectComponentMarks?: Record<string, Record<string, number | null>>; // flexible N-component marks (TE, CE, Practical, SubPaper)
  absentSubjects?: string[];                   // list of subjects where student was explicitly marked absent
  subjectGrades?: Record<string, string>;      // direct grade entry: A+, A, B, C, D, F
  subjectPassStatus?: Record<string, "pass" | "fail" | "absent">; // direct pass/fail entry
  maxMarks?: Record<string, number>;           // default per-subject max marks
  totalMarks?: number;
  maxTotalMarks?: number;
  percentage?: number;
  grade?: string;                              // A+, A, B, C, D / മുമ്താസ്, ജയ്യിദ് ജിദ്ദൻ etc.
  overallResult?: "passed" | "failed" | "withheld";
  failedSubjects?: string[];
  rank?: number;
  status: "published" | "withheld" | "excluded";
  withheldReason?: string;
  remarks?: string;
  updatedAt?: string;
}

export interface ClassSubmissionLock {
  classLevel: string;
  status: "open" | "submitted_locked" | "unlocked_by_sadar";
  submittedAt?: string;
  submittedBy?: string;
  submittedByUsthadId?: string;
  submittedByName?: string;
  note?: string;
  unlockedAt?: string;
  unlockedBy?: string;
}

export interface MadrasaExamResult {
  id: string; // madrasaId_examTerm
  madrasaId: string;
  madrasaName: string;
  regNo?: string;
  place?: string;
  phone?: string;
  examTitle: string;
  academicYear: string;
  term: ExamTermType;
  timetableId?: string;    // Associated timetable instance ID
  timetableName?: string;  // Associated timetable instance name
  settings?: ExamResultSettings;
  classes: Record<string, StudentResultEntry[]>;
  classSubmissions?: Record<string, ClassSubmissionLock>;
  isPubliclyPublished: boolean;
  publishedAt?: string;
  updatedAt?: string;
  resultsByTerm?: Partial<Record<ExamTermType, TermResultSnapshot>>;
}

export interface TermResultSnapshot {
  examTitle?: string;
  classes: Record<string, StudentResultEntry[]>;
  classSubmissions?: Record<string, ClassSubmissionLock>;
  isPublishedToParents?: boolean;
  publishedAt?: string;
  updatedAt?: string;
}

export interface PartnerCourierOrder {
  id: string;
  madrasaName: string;
  regNo: string;
  place: string;
  contactName: string;
  phone: string;
  address: string;
  items: {
    id?: string;
    name: string;
    description?: string;
    qty: string;
    price: number;
  }[];
  printFee: number;
  courierFee: number;
  totalAmount: number;
  isPartnerOrder?: boolean;
  partnerName?: string;
  partnerPhone?: string;
  partnerNotes?: string;
  clientRetailPrice?: number;
  partnerProfit?: number;
  totalSeats?: number;
  totalHalls?: number;
  status: "Pending" | "Printing" | "Couriered" | "Delivered";
  trackingNo?: string;
  courierPartner?: string;
  orderedAt: string;
}

export interface SponsorAdItem {
  id: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  imageUrl?: string;
  targetUrl?: string; // website or wa.me/...
  placement: "all" | "parent_portals" | "admin_usthad" | "print_interstitial";
  isActive: boolean;
  priority: number;
  impressions?: number;
  clicks?: number;
  expiresAt?: string;
}

export interface AdConfig {
  adsEnabled: boolean;
  adMode: "hybrid" | "adsense_only" | "sponsors_only";
  adsensePublisherId?: string;
  adsenseSlots?: {
    bannerTop?: string;
    bannerBottom?: string;
    inCard?: string;
    printInterstitial?: string;
  };
  printInterstitialSeconds: number; // default 3
}

// -------------------------------------------------------------
// TARBIYAH & CONTINUOUS EVALUATION SYSTEM (APP 3)
// -------------------------------------------------------------
export type TarbiyahQuestionTarget = "parent" | "teacher" | "both";
export type TarbiyahAnswerType = "stars" | "scale_10" | "mcq_points" | "checklist_points" | "yes_no" | "slider" | "grade_pills" | "numeric" | "namaz_options";

export interface TarbiyahMcqOption {
  label: string;
  labelMl: string;
  points: number;
}

export type TarbiyahQuestionCadence =
  | "daily"
  | "every_n_days"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "term";

export type TarbiyahCadenceBucketKey =
  | "daily"
  | "every_2_days"
  | "every_3_days"
  | "every_4_days"
  | "every_5_days"
  | "every_6_days"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "term";

export interface TarbiyahBonusConfig {
  enabled: boolean;
  labelMl: string;
  points: number;
}

export interface TarbiyahPublishCheckpoint {
  id: string;
  classLevel: string | "ALL";
  label: string;
  publishedAt: string;
  fromDate?: string;
  toDate?: string;
  isDateLocked?: boolean;
  dateLockRole?: "parent" | "teacher" | "both";
  studentTotals: Record<
    string,
    {
      parentPoints: number;
      teacherPoints: number;
      bonusPoints: number;
      totalScore: number;
      maxTotalScore: number;
    }
  >;
  periodTotals?: Record<
    string,
    {
      parentPoints: number;
      teacherPoints: number;
      bonusPoints: number;
      totalScore: number;
      maxTotalScore: number;
    }
  >;
}

export interface TarbiyahDailySideWindow {
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
}

export type TarbiyahNamazMode = "simple" | "five_waqt" | "five_waqt_rawatib";

export type TarbiyahNamazWaqtId = "subh" | "dhuhr" | "asr" | "maghrib" | "isha";

export const TARBIYAH_NAMAZ_WAQTS: Array<{ id: TarbiyahNamazWaqtId; labelMl: string }> = [
  { id: "subh", labelMl: "സുബ്ഹ്" },
  { id: "dhuhr", labelMl: "ളുഹർ" },
  { id: "asr", labelMl: "അസർ" },
  { id: "maghrib", labelMl: "മഗ്രിബ്" },
  { id: "isha", labelMl: "ഇശാ" },
];

export interface TarbiyahNamazExtraItem {
  id: string;
  labelMl: string;
  points: number;
  waqts: TarbiyahNamazWaqtId[];
}

export type TarbiyahNamazRawatibStyle = "simple_binary" | "detailed_before_after";

export interface TarbiyahNamazConfig {
  mode: TarbiyahNamazMode;
  simplePoints?: {
    yes: number;
    no: number;
  };
  fardPoints?: {
    jamaath: number;
    adaa: number;
    qaza: number;
    missed: number;
  };
  rawatibEnabled?: boolean;
  rawatibStyle?: TarbiyahNamazRawatibStyle;
  rawatibPoints?: number;
  includeAsrRawatib?: boolean;
  dhuhrBeforeDouble?: boolean; // true for 2+2, false for 2
  simpleRawatibWaqts?: Partial<Record<TarbiyahNamazWaqtId, boolean>>;
  rawatibWaqtConfig?: {
    subh?: boolean;
    dhuhrBefore?: boolean;
    dhuhrAfter?: boolean;
    asr?: boolean;
    maghrib?: boolean;
    isha?: boolean;
  };
  extraWaqtItems?: TarbiyahNamazExtraItem[];
}

export interface TarbiyahNamazDetailRecord {
  statuses?: Record<string, string>;
  simpleSunnathChoice?: Record<string, "yes" | "no" | undefined>;
  rawatibMap?: Record<string, boolean>;
  extraMap?: Record<string, boolean>;
}

export interface TarbiyahPeriodLogEntry {
  score: number;
  bonusScore?: number;
  selectedChecklist?: string[];
  namazDetail?: TarbiyahNamazDetailRecord;
  updatedAt: string;
}

export interface TarbiyahQuestionSpecialSideWindow {
  startAt?: string; // YYYY-MM-DDTHH:mm
  endAt?: string;   // YYYY-MM-DDTHH:mm
}

export interface TarbiyahQuestionSpecialWindow {
  enabled?: boolean;
  labelMl?: string; // Visible ONLY to Sadar Usthad
  startAt?: string; // Shared start date-time (YYYY-MM-DDTHH:mm)
  endAt?: string;   // Shared end date-time (YYYY-MM-DDTHH:mm)
  bySide?: {
    parent?: TarbiyahQuestionSpecialSideWindow;
    teacher?: TarbiyahQuestionSpecialSideWindow;
  };
}

export type TarbiyahDateLockScope = "parent" | "teacher" | "both";

export interface TarbiyahDateLockCutoff {
  untilYmd: string; // YYYY-MM-DD inclusive
  role: TarbiyahDateLockScope;
}

export interface TarbiyahQuestion {
  id: string;
  title: string;
  titleMl: string;
  descriptionMl?: string;
  target: TarbiyahQuestionTarget; // "parent", "teacher", or "both"
  answerType: TarbiyahAnswerType; // "stars", "mcq_points", "yes_no", "slider", "grade_pills", "numeric", "namaz_options"
  maxPoints: number;
  cadence?: TarbiyahQuestionCadence; // Question-level frequency: "daily" | "every_n_days" | "weekly" | "biweekly" | "monthly" | "term"
  intervalDays?: number; // Custom day interval (2..6) when cadence === "every_n_days"
  namazConfig?: TarbiyahNamazConfig; // 3-mode Namaz & Rawatib config for namaz_options
  dailyTimeBySide?: {
    parent?: TarbiyahDailySideWindow;
    teacher?: TarbiyahDailySideWindow;
  };
  specialWindow?: TarbiyahQuestionSpecialWindow;
  bonusConfig?: TarbiyahBonusConfig; // Optional bonus sub-action (e.g., Tahiyyatul Masjid +2 pt)
  options?: TarbiyahMcqOption[]; // Custom options for namaz_options, mcq_points, grade_pills, yes_no
  starCount?: number; // For stars: number of stars (1-10)
  pointsPerStar?: number; // For stars: points multiplied per star
  stepSize?: number; // For slider & numeric: increment step size
  quickPresets?: number[]; // For numeric: optional quick-pick point buttons
  tierLabels?: string[]; // For slider: 5 custom descriptive tier labels
  category?: "discipline" | "worship" | "academics" | "habits";
  pinned?: boolean;
  order: number;
  enabled: boolean;
}

export interface StudentTarbiyahRecord {
  studentId: string;
  studentName: string;
  classLevel: string;
  division?: string;
  rollNo?: string;
  admissionNumber?: string;
  dob?: string;
  aadhaar?: string;
  accessPin?: string;
  customPin?: string;
  parentPhone?: string;
  
  // Parent answers: questionId -> numeric points (accumulated total across term)
  parentScores: Record<string, number>;
  parentBonusScores?: Record<string, number>;
  parentChecklistSelections?: Record<string, string[]>;
  parentNamazDetails?: Record<string, TarbiyahNamazDetailRecord>;
  parentEvaluatedAt?: string;
  termEvaluatedAt?: string;
  parentVerified: boolean;
  parentEvaluatorName?: string;

  // Teacher answers: questionId -> numeric points
  teacherScores: Record<string, number>;
  teacherBonusScores?: Record<string, number>;
  teacherChecklistSelections?: Record<string, string[]>;
  teacherNamazDetails?: Record<string, TarbiyahNamazDetailRecord>;
  teacherEvaluatedAt?: string;
  teacherEvaluatorName?: string;

  // Period logs for daily ("YYYY-MM-DD") / weekly ("YYYY-Www") questions:
  // side -> periodKey -> questionId -> entry
  periodLogs?: {
    parent?: Record<string, Record<string, TarbiyahPeriodLogEntry>>;
    teacher?: Record<string, Record<string, TarbiyahPeriodLogEntry>>;
  };
  
  totalParentPoints: number;
  maxParentPoints: number;
  totalTeacherPoints: number;
  maxTeacherPoints: number;
  bonusPointsTotal?: number;
  totalScore: number;
  maxTotalScore: number;
  percentage: number;
  
  rank?: number;
  questionRanks?: Record<string, number>;
  remarks?: string;
}

export interface ParentClassOverride {
  isOpen: boolean;
  extendedUntil?: string;
  unlockedAt?: string;
  unlockedById?: string;
  unlockedByName?: string;
}

export interface ParentStudentOverride {
  unlockedAt: string;
  unlockedUntil?: string;
  unlockedById?: string;
  unlockedByName?: string;
  reason?: string;
  targetPeriodKey?: string; // Optional: specific past date or period unlocked (e.g. "2026-12-10")
}

export interface TarbiyahWeeklyRoleWindow {
  startDay?: number;  // 0=Sun .. 6=Sat
  endDay?: number;    // 0=Sun .. 6=Sat
  startTime?: string; // HH:mm optional
  endTime?: string;   // HH:mm optional
}

export interface TarbiyahWeeklyWeekOverride {
  startYmd?: string;  // YYYY-MM-DD optional exact start date for this week
  endYmd?: string;    // YYYY-MM-DD optional exact end date for this week
  startDay?: number;  // 0=Sun .. 6=Sat fallback
  endDay?: number;    // 0=Sun .. 6=Sat fallback
  startTime?: string; // HH:mm optional
  endTime?: string;   // HH:mm optional
}

export interface TarbiyahCustomSlotOverride {
  startYmd?: string;
  endYmd?: string;
  startTime?: string;
  endTime?: string;
  parent?: TarbiyahWeeklyWeekOverride;
  teacher?: TarbiyahWeeklyWeekOverride;
}

export interface TarbiyahCadenceSchedule {
  enabled?: boolean;
  startDate?: string; // ISO date or YYYY-MM-DDTHH:mm
  endDate?: string; // ISO date or YYYY-MM-DDTHH:mm
  dailyStartTime?: string; // HH:mm legacy shared default
  dailyEndTime?: string; // HH:mm legacy shared default
  parentDailyStartTime?: string; // HH:mm role default for parents
  parentDailyEndTime?: string; // HH:mm role default for parents
  teacherDailyStartTime?: string; // HH:mm role default for teachers/usthads
  teacherDailyEndTime?: string; // HH:mm role default for teachers/usthads
  dueTime?: string; // HH:mm reminder / cutoff reference
  weeklyStartDay?: number; // 0=Sun .. 6=Sat (legacy shared fallback)
  weeklyEndDay?: number; // 0=Sun .. 6=Sat (legacy shared fallback)
  parentWeeklyWindow?: TarbiyahWeeklyRoleWindow;
  teacherWeeklyWindow?: TarbiyahWeeklyRoleWindow;
  weekOverrides?: Record<
    string,
    {
      parent?: TarbiyahWeeklyWeekOverride;
      teacher?: TarbiyahWeeklyWeekOverride;
    }
  >;
  skippedDates?: string[]; // YYYY-MM-DD holidays excluded from daily pending & max
  skippedWeeks?: string[]; // YYYY-Www weeks excluded from weekly pending & max
  lockedDates?: Record<string, TarbiyahDateLockScope>; // YYYY-MM-DD -> blocked role(s) ("parent" | "teacher" | "both")
  dateLockCutoff?: TarbiyahDateLockCutoff; // Bulk cutoff reference applied to lockedDates
  slotPrefixMl?: string; // Custom prefix e.g. "Task", "ആഴ്ച", "ഘട്ടം", "ദിവസം"
  slotLabels?: Record<string, string>; // periodKey -> custom display title e.g. "Task 1"
  slotOverrides?: Record<string, TarbiyahCustomSlotOverride>; // periodKey -> editable dates/times
  skippedSlots?: string[]; // periodKeys excluded for every_n_days, biweekly, monthly
}

export interface TarbiyahPortalVisibility {
  mode: "immediate" | "scheduled" | "hidden";
  visibleFrom?: string;
  visibleUntil?: string;
  showUpcomingCountdown?: boolean;
}

export interface TarbiyahResultPublishConfig {
  mode: "manual" | "scheduled" | "auto_after_deadline";
  scheduledAt?: string;
  showParentPoints?: boolean;
  showTeacherMarks?: boolean;
  showRank?: boolean;
  showRemarks?: boolean;
  showQuestionBreakdown?: boolean;
}

export type TarbiyahLifecycleStatus = "draft" | "scheduled" | "active" | "archived";

export type TarbiyahUiStyle = "classic" | "gamified";

export interface TarbiyahCycle {
  id: string;
  schemaVersion?: number;
  madrasaId: string;
  madrasaName: string;
  academicYear: string;
  cycleNumber?: number; // Optional ordering index (labels remain editable)
  sortOrder?: number;
  termCode?: string;
  status?: TarbiyahLifecycleStatus;
  uiStyle?: TarbiyahUiStyle;
  title: string;
  frequency: "one_time" | "daily" | "2_days" | "weekly" | "biweekly" | "2_weekly" | "monthly" | "bimonthly" | "2_monthly" | "3_monthly" | "6_monthly" | string;
  startDate: string;
  endDate: string;
  teacherStartDate?: string;
  parentStartDate?: string;
  teacherDeadline: string;
  parentDeadline: string;
  isParentWindowOpen: boolean;
  isTeacherWindowOpen: boolean;
  isPublishedBySadar: boolean;
  isArchived?: boolean;
  allowParentEditBeforeDeadline?: boolean;
  portalVisibility?: TarbiyahPortalVisibility;
  cadenceSchedules?: {
    daily?: TarbiyahCadenceSchedule;
    every_2_days?: TarbiyahCadenceSchedule;
    every_3_days?: TarbiyahCadenceSchedule;
    every_4_days?: TarbiyahCadenceSchedule;
    every_5_days?: TarbiyahCadenceSchedule;
    every_6_days?: TarbiyahCadenceSchedule;
    weekly?: TarbiyahCadenceSchedule;
    biweekly?: TarbiyahCadenceSchedule;
    monthly?: TarbiyahCadenceSchedule;
    term?: TarbiyahCadenceSchedule;
    [bucketKey: string]: TarbiyahCadenceSchedule | undefined;
  };
  resultPublishConfig?: TarbiyahResultPublishConfig;
  publishHistory?: TarbiyahPublishCheckpoint[];
  allowUsthadParentUnlock?: boolean;
  classParentOverrides?: Record<string, ParentClassOverride>;
  unlockedParentStudentIds?: Record<string, ParentStudentOverride>;
  includeExamMarksInBestStudent?: boolean;
  teamSpiritEnabled?: boolean;
  parentSecurityEnabled?: boolean;
  parentPinSource?: StudentPinSourceType;
  repeatRule?: boolean;
  applicableClasses?: string[] | "ALL";
  dailyTimeWindow?: {
    startTime: string;
    endTime: string;
    enabled: boolean;
  };
  questions: TarbiyahQuestion[];
  records: Record<string, Record<string, StudentTarbiyahRecord>>; // classLevel -> studentId -> record
  createdAt?: string;
  updatedAt: string;
}

export function normalizeTarbiyahClassName(raw?: string | null): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  const digits = s.match(/\d+/);
  if (digits) return `Class ${parseInt(digits[0], 10)}`;
  return s.startsWith("Class ") ? s : `Class ${s}`;
}

export function buildDefaultClasses1To12(extraClasses: string[] = []): string[] {
  const set = new Set<string>(Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`));
  (extraClasses || []).forEach((raw) => {
    const norm = normalizeTarbiyahClassName(raw);
    if (norm) set.add(norm);
  });
  return Array.from(set).sort((a, b) => {
    const na = parseInt(a.replace(/\D/g, ""), 10);
    const nb = parseInt(b.replace(/\D/g, ""), 10);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    if (!Number.isNaN(na) && Number.isNaN(nb)) return -1;
    if (Number.isNaN(na) && !Number.isNaN(nb)) return 1;
    return a.localeCompare(b);
  });
}

export function isClassApplicableToTarbiyahCycle(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  classLevel?: string | null
): boolean {
  if (!cycle || !classLevel) return true;
  const app = cycle.applicableClasses;
  const isAllToken = (val: unknown): boolean => {
    const u = String(val || "").trim().toUpperCase();
    return u === "ALL" || u === "CLASS ALL" || u === "ALL CLASSES";
  };
  if (!app || isAllToken(app)) return true;
  if (!Array.isArray(app) || app.length === 0) return true;
  if (app.some((c) => isAllToken(c))) return true;
  const target = normalizeTarbiyahClassName(classLevel).toLowerCase();
  return app.some((c) => normalizeTarbiyahClassName(c).toLowerCase() === target);
}

export interface TarbiyahPortalVisibilityEval {
  status: "visible" | "upcoming" | "ended" | "hidden";
  visibleFrom?: string;
  visibleUntil?: string;
  showUpcomingCountdown: boolean;
}

export function evaluateTarbiyahPortalVisibility(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  nowMs: number = Date.now()
): TarbiyahPortalVisibilityEval {
  if (!cycle || cycle.isArchived) {
    return { status: "hidden", showUpcomingCountdown: false };
  }
  const vis = cycle.portalVisibility;
  if (vis?.mode === "hidden") {
    return { status: "hidden", showUpcomingCountdown: false };
  }
  const showUpcoming = vis?.showUpcomingCountdown !== false;

  if (!vis || vis.mode === "immediate") {
    const startTs = cycle.startDate ? parseDeadlineTimestampMs(cycle.startDate) : null;
    if (startTs !== null && nowMs < startTs) {
      return {
        status: showUpcoming ? "upcoming" : "hidden",
        visibleFrom: cycle.startDate,
        visibleUntil: cycle.endDate,
        showUpcomingCountdown: showUpcoming,
      };
    }
    return {
      status: "visible",
      visibleFrom: cycle.startDate,
      visibleUntil: cycle.endDate,
      showUpcomingCountdown: true,
    };
  }

  // Legacy mode === "scheduled" fallback
  const fromTs = vis.visibleFrom
    ? parseDeadlineTimestampMs(vis.visibleFrom)
    : cycle.startDate
      ? parseDeadlineTimestampMs(cycle.startDate)
      : null;
  const untilTs = vis.visibleUntil ? parseDeadlineTimestampMs(vis.visibleUntil) : null;

  if (fromTs !== null && nowMs < fromTs) {
    return {
      status: showUpcoming ? "upcoming" : "hidden",
      visibleFrom: vis.visibleFrom || cycle.startDate,
      visibleUntil: vis.visibleUntil || cycle.endDate,
      showUpcomingCountdown: showUpcoming,
    };
  }
  if (untilTs !== null && nowMs > untilTs) {
    return {
      status: "ended",
      visibleFrom: vis.visibleFrom,
      visibleUntil: vis.visibleUntil,
      showUpcomingCountdown: showUpcoming,
    };
  }
  return {
    status: "visible",
    visibleFrom: vis.visibleFrom || cycle.startDate,
    visibleUntil: vis.visibleUntil || cycle.endDate,
    showUpcomingCountdown: showUpcoming,
  };
}

export interface TarbiyahResultPublishEval {
  isPublished: boolean;
  reason: "manual" | "scheduled" | "auto_after_deadline" | "unpublished";
  scheduledAt?: string;
  showParentPoints: boolean;
  showTeacherMarks: boolean;
  showRank: boolean;
  showRemarks: boolean;
  showQuestionBreakdown: boolean;
}

export function evaluateTarbiyahResultPublished(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  nowMs: number = Date.now()
): TarbiyahResultPublishEval {
  const cfg = cycle?.resultPublishConfig;
  const showParentPoints = cfg?.showParentPoints !== false;
  const privacy = {
    showParentPoints,
    showTeacherMarks: showParentPoints && cfg?.showTeacherMarks !== false,
    showRank: cfg?.showRank !== false,
    showRemarks: cfg?.showRemarks !== false,
    showQuestionBreakdown: showParentPoints && cfg?.showQuestionBreakdown !== false,
  };

  if (!cycle) {
    return { isPublished: false, reason: "unpublished", ...privacy };
  }
  if (cycle.isPublishedBySadar === true) {
    return {
      isPublished: true,
      reason: "manual",
      scheduledAt: cfg?.scheduledAt,
      ...privacy,
    };
  }
  if (cfg?.mode === "scheduled" && cfg.scheduledAt) {
    if (isDeadlineExpired(cfg.scheduledAt, nowMs)) {
      return {
        isPublished: true,
        reason: "scheduled",
        scheduledAt: cfg.scheduledAt,
        ...privacy,
      };
    }
    return {
      isPublished: false,
      reason: "unpublished",
      scheduledAt: cfg.scheduledAt,
      ...privacy,
    };
  }
  if (cfg?.mode === "auto_after_deadline") {
    const endTarget = cycle.endDate || cycle.parentDeadline || cycle.teacherDeadline;
    if (endTarget && isDeadlineExpired(endTarget, nowMs)) {
      return {
        isPublished: true,
        reason: "auto_after_deadline",
        scheduledAt: endTarget,
        ...privacy,
      };
    }
    return {
      isPublished: false,
      reason: "unpublished",
      scheduledAt: endTarget,
      ...privacy,
    };
  }
  return { isPublished: false, reason: "unpublished", ...privacy };
}

export interface TarbiyahCycleMeta {
  id: string;
  cycleNumber: number;
  title: string;
  academicYear: string;
  startDate?: string;
  endDate?: string;
  teacherDeadline?: string;
  parentDeadline?: string;
  isPublishedBySadar: boolean;
  isParentWindowOpen: boolean;
  isTeacherWindowOpen: boolean;
  evaluatedCount?: number;
  totalStudents?: number;
  updatedAt: string;
}

export function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export interface ParentEntryLockEvaluation {
  isLocked: boolean;
  lockReason: "manual_closed" | "deadline_expired" | null;
  unlockSource: "student_override" | "class_override" | "global_window" | null;
  effectiveDeadline?: string;
}

export function evaluateParentEntryLockStatus(
  cycle: Partial<TarbiyahCycle> | null | undefined,
  classLevel?: string | null,
  studentId?: string | null,
  todayYmd?: string
): ParentEntryLockEvaluation {
  if (!cycle) {
    return { isLocked: false, lockReason: null, unlockSource: "global_window" };
  }
  const nowMs =
    todayYmd && todayYmd !== getLocalTodayYmd()
      ? (parseDeadlineTimestampMs(todayYmd) ?? Date.now())
      : Date.now();

  // 1. Per-student explicit unlock override
  if (studentId && cycle.unlockedParentStudentIds?.[studentId]) {
    const ov = cycle.unlockedParentStudentIds[studentId];
    if (!ov.unlockedUntil || !isDeadlineExpired(ov.unlockedUntil, nowMs)) {
      return {
        isLocked: false,
        lockReason: null,
        unlockSource: "student_override",
        effectiveDeadline: ov.unlockedUntil || cycle.parentDeadline,
      };
    }
  }

  // 2. Per-class override
  if (classLevel && cycle.classParentOverrides) {
    const rawCls = String(classLevel).trim();
    const digits = rawCls.match(/\d+/);
    const normCls = digits ? `Class ${parseInt(digits[0], 10)}` : rawCls.startsWith("Class ") ? rawCls : `Class ${rawCls}`;
    const clsOv = cycle.classParentOverrides[normCls] || cycle.classParentOverrides[rawCls];
    if (clsOv) {
      if (clsOv.isOpen && (!clsOv.extendedUntil || !isDeadlineExpired(clsOv.extendedUntil, nowMs))) {
        return {
          isLocked: false,
          lockReason: null,
          unlockSource: "class_override",
          effectiveDeadline: clsOv.extendedUntil || cycle.parentDeadline,
        };
      }
      if (!clsOv.isOpen) {
        return {
          isLocked: true,
          lockReason: "manual_closed",
          unlockSource: null,
          effectiveDeadline: clsOv.extendedUntil || cycle.parentDeadline,
        };
      }
    }
  }

  // 3. Global window + parentDeadline check
  if (cycle.isParentWindowOpen === false) {
    return {
      isLocked: true,
      lockReason: "manual_closed",
      unlockSource: null,
      effectiveDeadline: cycle.parentDeadline,
    };
  }
  if (cycle.parentDeadline && isDeadlineExpired(cycle.parentDeadline, nowMs)) {
    return {
      isLocked: true,
      lockReason: "deadline_expired",
      unlockSource: null,
      effectiveDeadline: cycle.parentDeadline,
    };
  }

  return {
    isLocked: false,
    lockReason: null,
    unlockSource: "global_window",
    effectiveDeadline: cycle.parentDeadline,
  };
}

export function normalizeTarbiyahMadrasaId(
  idOrReg?: string | null,
  fallbackName?: string | null,
  defaultValue: string = "default"
): string {
  const raw = (idOrReg && String(idOrReg).trim()) || (fallbackName && String(fallbackName).trim()) || "";
  if (!raw) return defaultValue;
  return raw.replace(/\s+/g, "_").toLowerCase();
}

export function isTarbiyahTeacherQuestion(q?: Partial<TarbiyahQuestion> | null): boolean {
  return Boolean(q && q.enabled !== false && (q.target === "teacher" || q.target === "both"));
}

export function isTarbiyahParentQuestion(q?: Partial<TarbiyahQuestion> | null): boolean {
  return Boolean(q && q.enabled !== false && (q.target === "parent" || q.target === "both"));
}

const VALID_NAMAZ_WAQT_SET = new Set<string>(["subh", "dhuhr", "asr", "maghrib", "isha"]);

export function computeTarbiyahNamazBreakdown(
  cfg?: TarbiyahNamazConfig | null,
  fallbackOptions?: TarbiyahMcqOption[] | null,
  fallbackMax?: number
): {
  total: number;
  fardTotal: number;
  rawatibTotal: number;
  extraTotal: number;
  rawatibCount: number;
  extraCheckCount: number;
} {
  if (cfg && cfg.mode && cfg.mode !== "simple") {
    const fardPts = cfg.fardPoints || { jamaath: 2, adaa: 1.5, qaza: 1, missed: 0 };
    const jPt = Number(fardPts.jamaath);
    const aPt = Number(fardPts.adaa);
    const qPt = Number(fardPts.qaza);
    const mPt = Number(fardPts.missed);
    const maxFard = Math.max(
      Number.isFinite(jPt) ? jPt : 2,
      Number.isFinite(aPt) ? aPt : 1.5,
      Number.isFinite(qPt) ? qPt : 1,
      Number.isFinite(mPt) ? mPt : 0,
      0
    );
    const fardTotal = Number((5 * maxFard).toFixed(2));
    let rawatibCount = 0;
    let rawatibTotal = 0;
    let extraTotal = 0;
    let extraCheckCount = 0;

    if (cfg.mode === "five_waqt_rawatib") {
      const rawPtNum = Number(cfg.rawatibPoints);
      const rawPt = Number.isFinite(rawPtNum) && rawPtNum >= 0 ? rawPtNum : 1;
      const rwStyle = cfg.rawatibStyle || "detailed_before_after";

      if (rwStyle === "simple_binary") {
        const sWaqts = cfg.simpleRawatibWaqts || {
          subh: true,
          dhuhr: true,
          asr: true,
          maghrib: true,
          isha: true,
        };
        (["subh", "dhuhr", "asr", "maghrib", "isha"] as const).forEach((w) => {
          if (sWaqts[w] !== false) rawatibCount += 1;
        });
      } else {
        const rwCfg = cfg.rawatibWaqtConfig || {
          subh: true,
          dhuhrBefore: true,
          dhuhrAfter: true,
          asr: false,
          maghrib: true,
          isha: true,
        };
        if (rwCfg.subh !== false) rawatibCount += 1;
        if (rwCfg.dhuhrBefore !== false) rawatibCount += cfg.dhuhrBeforeDouble ? 2 : 1;
        if (rwCfg.dhuhrAfter !== false) rawatibCount += 1;
        if (rwCfg.asr === true) rawatibCount += 1;
        if (rwCfg.maghrib !== false) rawatibCount += 1;
        if (rwCfg.isha !== false) rawatibCount += 1;
      }
      rawatibTotal = Number((rawatibCount * rawPt).toFixed(2));

      if (Array.isArray(cfg.extraWaqtItems)) {
        cfg.extraWaqtItems.forEach((item) => {
          if (!item || !String(item.labelMl || "").trim()) return;
          const pt = Number(item.points);
          if (!Number.isFinite(pt) || pt <= 0) return;
          const uniqueWaqts = Array.isArray(item.waqts)
            ? Array.from(new Set(item.waqts.filter((w) => VALID_NAMAZ_WAQT_SET.has(String(w)))))
            : [];
          if (uniqueWaqts.length === 0) return;
          extraCheckCount += uniqueWaqts.length;
          extraTotal += uniqueWaqts.length * pt;
        });
      }
      extraTotal = Number(extraTotal.toFixed(2));
    }

    const total = Number((fardTotal + rawatibTotal + extraTotal).toFixed(2));
    return { total, fardTotal, rawatibTotal, extraTotal, rawatibCount, extraCheckCount };
  }

  if (cfg?.simplePoints) {
    const yesPt = Number.isFinite(Number(cfg.simplePoints.yes)) ? Math.max(0, Number(cfg.simplePoints.yes)) : 10;
    const noPt = Number.isFinite(Number(cfg.simplePoints.no)) ? Math.max(0, Number(cfg.simplePoints.no)) : 0;
    const simpleMax = Math.max(yesPt, noPt, 0);
    return {
      total: simpleMax,
      fardTotal: simpleMax,
      rawatibTotal: 0,
      extraTotal: 0,
      rawatibCount: 0,
      extraCheckCount: 0,
    };
  }

  let optMax = 0;
  if (Array.isArray(fallbackOptions) && fallbackOptions.length > 0) {
    optMax = Math.max(...fallbackOptions.map((o) => Number(o?.points) || 0), 0);
  }
  const simpleMax = optMax > 0 ? optMax : Number(fallbackMax) || 10;
  return {
    total: simpleMax,
    fardTotal: simpleMax,
    rawatibTotal: 0,
    extraTotal: 0,
    rawatibCount: 0,
    extraCheckCount: 0,
  };
}

export function computeTarbiyahQuestionMaxPoints(q?: Partial<TarbiyahQuestion> | null): number {
  if (!q) return 5;
  if (q.answerType === "namaz_options") {
    return computeTarbiyahNamazBreakdown(q.namazConfig, q.options, q.maxPoints).total;
  }
  if (q.answerType === "checklist_points" && Array.isArray(q.options) && q.options.length > 0) {
    const sumOpts = q.options.reduce((s, o) => s + Math.max(0, Number(o?.points) || 0), 0);
    return sumOpts > 0 ? sumOpts : (Number(q.maxPoints) || 5);
  }
  if (
    (q.answerType === "mcq_points" ||
      q.answerType === "grade_pills" ||
      q.answerType === "yes_no") &&
    Array.isArray(q.options) &&
    q.options.length > 0
  ) {
    const maxOpt = Math.max(...q.options.map((o) => Number(o?.points) || 0));
    return maxOpt > 0 ? maxOpt : (Number(q.maxPoints) || 5);
  }
  if (q.answerType === "stars") {
    if (q.pointsPerStar != null) {
      const sc = Math.min(10, Math.max(1, Number(q.starCount) || 5));
      const pps = Math.max(1, Number(q.pointsPerStar) || 1);
      return Number(q.maxPoints) > 0 ? Number(q.maxPoints) : sc * pps;
    }
    return Number(q.maxPoints) > 0 ? Number(q.maxPoints) : (Math.min(10, Math.max(1, Number(q.starCount) || 5)));
  }
  return Number(q.maxPoints) || 5;
}

export function hasTarbiyahTeacherProgress(
  rec: Partial<StudentTarbiyahRecord> | undefined | null,
  questions?: TarbiyahQuestion[] | null
): boolean {
  if (!rec) return false;
  const tScores = rec.teacherScores || {};
  const enabledTeacherQs = Array.isArray(questions) ? questions.filter(isTarbiyahTeacherQuestion) : [];
  if (enabledTeacherQs.length > 0) {
    return enabledTeacherQs.some((q) => typeof tScores[q.id] === "number" && !Number.isNaN(tScores[q.id]));
  }
  return Object.values(tScores).some((v) => Number(v) > 0) || Boolean(rec.teacherEvaluatedAt);
}

export function hasTarbiyahTeacherCompleted(
  rec: Partial<StudentTarbiyahRecord> | undefined | null,
  questions?: TarbiyahQuestion[] | null
): boolean {
  if (!rec) return false;
  const tScores = rec.teacherScores || {};
  const enabledTeacherQs = Array.isArray(questions) ? questions.filter(isTarbiyahTeacherQuestion) : [];
  if (enabledTeacherQs.length === 0) return false;
  return enabledTeacherQs.every((q) => typeof tScores[q.id] === "number" && !Number.isNaN(tScores[q.id]));
}

export function hasTarbiyahParentCompleted(
  rec: Partial<StudentTarbiyahRecord> | undefined | null
): boolean {
  return Boolean(rec && rec.parentVerified);
}

function getInlineBucketForQuestion(q: Partial<TarbiyahQuestion>): TarbiyahCadenceBucketKey {
  const cad = q.cadence;
  if (cad === "every_n_days") {
    const n = Math.max(2, Math.min(6, Math.round(Number(q.intervalDays) || 3)));
    return `every_${n}_days` as TarbiyahCadenceBucketKey;
  }
  if (cad === "daily" || cad === "weekly" || cad === "biweekly" || cad === "monthly" || cad === "term") {
    return cad;
  }
  if (q.id === "p_namaz" || q.answerType === "namaz_options") return "daily";
  return "term";
}

function doesInlinePeriodKeyMatchBucket(bucket: TarbiyahCadenceBucketKey, pk: string): boolean {
  if (!pk) return false;
  if (bucket === "daily") return /^\d{4}-\d{2}-\d{2}$/.test(pk);
  if (bucket === "weekly") return /^\d{4}-W\d{2}$/.test(pk);
  const ndMatch = /^every_([2-6])_days$/.exec(String(bucket));
  if (ndMatch) return new RegExp(`^ND${ndMatch[1]}-\\d{2,}$`).test(pk);
  if (bucket === "biweekly") return /^BW-\d{2,}$/.test(pk);
  if (bucket === "monthly") return /^\d{4}-\d{2}$/.test(pk);
  return pk === "term";
}

export function recalculateStudentTarbiyahRecord(
  rec: StudentTarbiyahRecord,
  questions: TarbiyahQuestion[],
  cycle?: Partial<TarbiyahCycle> | null
): StudentTarbiyahRecord {
  const round2 = (n: number): number => (Number.isFinite(n) ? Number(n.toFixed(2)) : 0);
  const enabledTeacherQs = questions.filter(isTarbiyahTeacherQuestion);
  const enabledParentQs = questions.filter(isTarbiyahParentQuestion);
  const qBonus = (q: TarbiyahQuestion) =>
    q.bonusConfig?.enabled && Number(q.bonusConfig.points) > 0 ? Number(q.bonusConfig.points) : 0;

  const tScores: Record<string, number> = { ...(rec.teacherScores || {}) };
  const pScores: Record<string, number> = { ...(rec.parentScores || {}) };
  const tBonus: Record<string, number> = { ...(rec.teacherBonusScores || {}) };
  const pBonus: Record<string, number> = { ...(rec.parentBonusScores || {}) };

  const parentLogs = rec.periodLogs?.parent;
  const teacherLogs = rec.periodLogs?.teacher;

  const skippedDatesSet = new Set(cycle?.cadenceSchedules?.daily?.skippedDates || []);
  const skippedWeeksSet = new Set(cycle?.cadenceSchedules?.weekly?.skippedWeeks || []);
  const isSlotSkipped = (bucket: TarbiyahCadenceBucketKey, pk: string): boolean => {
    if (bucket === "daily") return skippedDatesSet.has(pk);
    if (bucket === "weekly") return skippedWeeksSet.has(pk);
    const customSkips = cycle?.cadenceSchedules?.[bucket]?.skippedSlots;
    return Array.isArray(customSkips) && customSkips.includes(pk);
  };

  let maxTeacherPoints = 0;
  let totalTeacherPoints = 0;
  let teacherBonusSum = 0;

  enabledTeacherQs.forEach((q) => {
    const bucket = getInlineBucketForQuestion(q);
    const qBaseMax = computeTarbiyahQuestionMaxPoints(q);
    const qBonusMax = qBonus(q);

    if (bucket !== "term" && teacherLogs) {
      let sumBase = 0;
      let sumBon = 0;
      let loggedAllCount = 0;
      let nonSkippedCount = 0;
      Object.entries(teacherLogs).forEach(([pk, qMap]) => {
        if (doesInlinePeriodKeyMatchBucket(bucket, pk) && qMap?.[q.id]) {
          loggedAllCount++;
          if (isSlotSkipped(bucket, pk)) return;
          nonSkippedCount++;
          sumBase += Math.max(0, Number(qMap[q.id].score) || 0);
          if (qBonusMax > 0) {
            sumBon += Math.min(qBonusMax, Math.max(0, Number(qMap[q.id].bonusScore) || 0));
          }
        }
      });
      if (loggedAllCount > 0) {
        tScores[q.id] = round2(sumBase);
        if (qBonusMax > 0) tBonus[q.id] = round2(sumBon);
        else delete tBonus[q.id];
      } else if (qBonusMax === 0) {
        delete tBonus[q.id];
      }
      const effPeriods = Math.max(1, nonSkippedCount);
      maxTeacherPoints += qBaseMax * effPeriods + qBonusMax * effPeriods;
      const earnedB = loggedAllCount > 0 ? sumBase : Math.max(0, Number(tScores[q.id]) || 0);
      const earnedBon =
        qBonusMax > 0
          ? loggedAllCount > 0
            ? sumBon
            : Math.min(qBonusMax, Math.max(0, Number(tBonus[q.id]) || 0))
          : 0;
      totalTeacherPoints += earnedB + earnedBon;
      teacherBonusSum += earnedBon;
    } else {
      if (qBonusMax === 0) delete tBonus[q.id];
      maxTeacherPoints += qBaseMax + qBonusMax;
      const earnedB = typeof tScores[q.id] === "number" ? Math.max(0, Number(tScores[q.id]) || 0) : 0;
      const earnedBon = qBonusMax > 0 ? Math.min(qBonusMax, Math.max(0, Number(tBonus[q.id]) || 0)) : 0;
      totalTeacherPoints += earnedB + earnedBon;
      teacherBonusSum += earnedBon;
    }
  });

  let maxParentPoints = 0;
  let totalParentPoints = 0;
  let parentBonusSum = 0;

  enabledParentQs.forEach((q) => {
    const bucket = getInlineBucketForQuestion(q);
    const qBaseMax = computeTarbiyahQuestionMaxPoints(q);
    const qBonusMax = qBonus(q);

    if (bucket !== "term" && parentLogs) {
      let sumBase = 0;
      let sumBon = 0;
      let loggedAllCount = 0;
      let nonSkippedCount = 0;
      Object.entries(parentLogs).forEach(([pk, qMap]) => {
        if (doesInlinePeriodKeyMatchBucket(bucket, pk) && qMap?.[q.id]) {
          loggedAllCount++;
          if (isSlotSkipped(bucket, pk)) return;
          nonSkippedCount++;
          sumBase += Math.max(0, Number(qMap[q.id].score) || 0);
          if (qBonusMax > 0) {
            sumBon += Math.min(qBonusMax, Math.max(0, Number(qMap[q.id].bonusScore) || 0));
          }
        }
      });
      if (loggedAllCount > 0) {
        pScores[q.id] = round2(sumBase);
        if (qBonusMax > 0) pBonus[q.id] = round2(sumBon);
        else delete pBonus[q.id];
      } else if (qBonusMax === 0) {
        delete pBonus[q.id];
      }
      const effPeriods = Math.max(1, nonSkippedCount);
      maxParentPoints += qBaseMax * effPeriods + qBonusMax * effPeriods;
      const earnedB = loggedAllCount > 0 ? sumBase : Math.max(0, Number(pScores[q.id]) || 0);
      const earnedBon =
        qBonusMax > 0
          ? loggedAllCount > 0
            ? sumBon
            : Math.min(qBonusMax, Math.max(0, Number(pBonus[q.id]) || 0))
          : 0;
      totalParentPoints += earnedB + earnedBon;
      parentBonusSum += earnedBon;
    } else {
      if (qBonusMax === 0) delete pBonus[q.id];
      maxParentPoints += qBaseMax + qBonusMax;
      const earnedB = typeof pScores[q.id] === "number" ? Math.max(0, Number(pScores[q.id]) || 0) : 0;
      const earnedBon = qBonusMax > 0 ? Math.min(qBonusMax, Math.max(0, Number(pBonus[q.id]) || 0)) : 0;
      totalParentPoints += earnedB + earnedBon;
      parentBonusSum += earnedBon;
    }
  });

  const roundedParent = round2(totalParentPoints);
  const roundedMaxParent = round2(maxParentPoints);
  const roundedTeacher = round2(totalTeacherPoints);
  const roundedMaxTeacher = round2(maxTeacherPoints);
  const bonusPointsTotal = round2(teacherBonusSum + parentBonusSum);
  const maxTotalScore = round2(roundedMaxTeacher + roundedMaxParent);
  const totalScore = round2(roundedTeacher + roundedParent);
  const percentage =
    maxTotalScore > 0
      ? Math.min(100, Math.max(0, Math.round((totalScore / maxTotalScore) * 100)))
      : 0;

  return {
    ...rec,
    parentScores: pScores,
    parentBonusScores: pBonus,
    teacherScores: tScores,
    teacherBonusScores: tBonus,
    totalParentPoints: roundedParent,
    maxParentPoints: roundedMaxParent,
    totalTeacherPoints: roundedTeacher,
    maxTeacherPoints: roundedMaxTeacher,
    bonusPointsTotal,
    totalScore,
    maxTotalScore,
    percentage,
  };
}


// -------------------------------------------------------------
// FEES & HADIYA COLLECTION TYPES
// -------------------------------------------------------------
export interface FeeRule {
  id: string;
  title: string;
  amount: number;
  scope: "per_student" | "per_family";
  isHadiya?: boolean;
  academicYear: string;
  mandatoryForExam?: boolean;
  withholdOnPending?: boolean;
  applicableClasses?: string[]; // Empty or ["All"] = applies to all classes
  classAmounts?: Record<string, number>; // e.g. { "Class 1": 100, "Class 5": 150 }
  createdByUsthadId?: string; // If created by a Class Usthad, only visible/editable by that Usthad (+ Sadar)
  createdByName?: string;
}

export interface FeePaymentRecord {
  id: string;
  studentId: string;
  studentName: string;
  classLevel: string;
  division: string;
  familyId?: string;
  feeRuleId: string;
  feeTitle: string;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  status: "paid" | "partial" | "due";
  paymentMode: "cash" | "upi" | "bank";
  collectedById: string;
  collectedByName: string;
  collectedRole: "sadar" | "accountant" | "class_usthad";
  receiptNo: string;
  date: string;
  notes?: string;
  isHadiya?: boolean;
  hadiyaRecipient?: string;
  tenderedAmount?: number;
}

export interface FeeRefundEvent {
  id: string;
  amount: number;
  date: string;
  mode: "cash" | "upi" | "bank";
  handledById: string;
  handledByName: string;
  notes?: string;
}

export interface FeeRefundRecord {
  id: string;
  studentId: string;
  studentName: string;
  classLevel: string;
  division: string;
  receiptNo: string;
  tenderedAmount: number;
  appliedAmount: number;
  changeOwed: number;
  changeReturned: number;
  status: "pending" | "partial" | "returned";
  createdAt: string;
  createdById: string;
  createdByName: string;
  events: FeeRefundEvent[];
}

export function normalizeFeeClassKey(raw?: string | number | null): string {
  const str = String(raw || "").trim();
  if (!str) return "Class 1";
  const digits = str.match(/\d+/);
  if (digits) return `Class ${parseInt(digits[0], 10)}`;
  return str.startsWith("Class ") ? str : `Class ${str}`;
}

export function resolveFeeAmountForClass(rule: FeeRule, classLevel?: string | null): number {
  if (rule.isHadiya) return 0;
  if (classLevel && rule.classAmounts) {
    const key = normalizeFeeClassKey(classLevel);
    const override = rule.classAmounts[key];
    if (typeof override === "number" && !isNaN(override) && override >= 0) {
      return override;
    }
  }
  return Number(rule.amount) || 0;
}

export function isFeeRuleApplicableToClass(rule: FeeRule, classLevel?: string | null): boolean {
  if (!Array.isArray(rule.applicableClasses) || rule.applicableClasses.length === 0) return true;
  if (rule.applicableClasses.includes("All")) return true;
  if (!classLevel) return true;
  const target = normalizeFeeClassKey(classLevel);
  return rule.applicableClasses.some((c) => normalizeFeeClassKey(c) === target);
}

export function isFeeRuleVisibleForUsthad(
  rule: FeeRule,
  usthadId?: string | null,
  usthadClassLevel?: string | null
): boolean {
  if (rule.createdByUsthadId && usthadId && rule.createdByUsthadId !== usthadId) {
    return false;
  }
  if (usthadClassLevel && !isFeeRuleApplicableToClass(rule, usthadClassLevel)) {
    return false;
  }
  return true;
}

export interface AccountantProfile {
  id: string;
  name: string;
  phone: string;
  pin: string;
  canCollectFees: boolean;
  canIssueReceipts: boolean;
  canReleaseWithheld: boolean;
  isActive: boolean;
}

export const DEFAULT_FEE_RULES: FeeRule[] = [
  { id: "fee_monthly", title: "മാസാന്ത വരിസംഖ്യ (Monthly Tuition)", amount: 150, scope: "per_student", academicYear: "2025-2026", mandatoryForExam: true, withholdOnPending: false },
  { id: "fee_exam", title: "പരീക്ഷാ ഫീസ് (Exam Fee)", amount: 100, scope: "per_student", academicYear: "2025-2026", mandatoryForExam: true, withholdOnPending: true },
  { id: "fee_sksbv", title: "SKSBV സമാജ ഫണ്ട്", amount: 50, scope: "per_student", academicYear: "2025-2026", mandatoryForExam: false, withholdOnPending: false },
  { id: "fee_ziyarat", title: "സിയാറത്ത് ടൂർ", amount: 100, scope: "per_student", academicYear: "2025-2026", mandatoryForExam: false, withholdOnPending: false },
  { id: "fee_books", title: "പുസ്തകത്തിന്റെ പൈസ", amount: 250, scope: "per_student", academicYear: "2025-2026", mandatoryForExam: true, withholdOnPending: true },
  { id: "fee_handwriting", title: "കയ്യെഴുത്ത് പൈസ", amount: 30, scope: "per_student", academicYear: "2025-2026", mandatoryForExam: false, withholdOnPending: false },
  { id: "fee_meelad", title: "മീലാദ് ഫെസ്റ്റിവൽ ഫണ്ട്", amount: 100, scope: "per_family", academicYear: "2025-2026", mandatoryForExam: false, withholdOnPending: false },
  { id: "hadiya_general", title: "ഉസ്താദ് ഹദിയ (Open Hadiya / Guruthipooja)", amount: 0, scope: "per_student", isHadiya: true, academicYear: "2025-2026" },
];

export type HifzItemType = "ayah_range" | "check_only";

export interface HifzMonthlySegment {
  monthLabel: string;
  startAyah: number;
  endAyah: number;
}

export interface HifzSurahItem {
  id: string;
  nameAr: string;
  nameMl?: string;
  monthLabel?: string;
  itemType: HifzItemType;
  startAyah: number;
  endAyah: number;
  monthlyTargets?: HifzMonthlySegment[];
  isRevision?: boolean;
  order: number;
}

export interface HifzSyllabusData {
  syllabusTitle: string;
  academicCode: string;
  classes: Record<string, HifzSurahItem[]>;
  updatedAt?: string;
  updatedBy?: string;
}



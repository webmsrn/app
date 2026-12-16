import {
  Student,
  CentralUsthad,
  ExamHall,
  MadrasaExamResult,
  StudentResultEntry,
  TarbiyahCycle,
  StudentTarbiyahRecord,
  StudentSeatingSummary,
  FeeRule,
  FeePaymentRecord,
  FeeRefundRecord,
  ClassSubmissionLock,
  ExamTermType,
  DEFAULT_FEE_RULES,
  isFeeRuleVisibleForUsthad,
  evaluateParentEntryLockStatus,
  evaluateTarbiyahPortalVisibility,
  evaluateTarbiyahResultPublished,
  isClassApplicableToTarbiyahCycle,
  isTarbiyahParentQuestion,
  TarbiyahQuestionCadence,
  TarbiyahCadenceBucketKey,
  TarbiyahNamazDetailRecord,
  getLocalTodayYmd,
} from "../types";
import { isDeadlineExpired } from "./deadlineTime";
import {
  ClassDivisionEntry,
  HUB_KEYS,
  DEFAULT_USTHAD_PERMISSIONS,
  normalizeHubClass,
  normalizeHubDivision,
  getUsthadAssignedClasses,
  getUsthadAssignedCohorts,
  doesStudentBelongToUsthad,
  isCohortInUsthadScope,
  UsthadPortalPublicMeta,
  UsthadPortalScopedState,
  UsthadSyncPatch,
  loadCentralUsthads,
  saveCentralUsthads,
  mergeMasterStudents,
  getDeletedTombstones,
  dispatchHubSyncEvent,
  collectStoredMeeladSnapshot,
  buildDailySeatingSummaryMap,
} from "./centralHubSync";
import {
  DEFAULT_EXAM_SETTINGS,
  calculateStudentOverallResult,
} from "./resultUtils";
import { getDynamicAcademicYear } from "../data/subjectDirectory";
import {
  loadTarbiyahV2Store,
  saveTarbiyahV2StoreLocally,
  getTarbiyahV2StorageKey,
} from "./tarbiyahStore";
import {
  mergeSidePeriodSubmission,
  ALL_TARBIYAH_CADENCE_BUCKETS,
  getQuestionCadence,
  getQuestionCadenceBucket,
  isPeriodicBucket,
  evaluateParentCategorySubmitLock,
} from "./tarbiyahCadence";
import { scrubRecordForParentView } from "./tarbiyahEngine";

function getLocalOffsetYmd(offsetDays: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export const DEMO_SCHEMA_VERSION_KEY = "madrasa_demo_schema_v3";

export const DEMO_MADRASA_OPT_OUT_KEY = "madrasa_demo_opted_out";
export const DEMO_SETUP_DISMISSED_KEY = "madrasa_demo_setup_bar_dismissed";
export const DEMO_MADRASA_ACTIVE_KEY = "madrasa_demo_sandbox_active";

export const DEMO_MADRASA_PROFILE = {
  madrasaName: "ദാറുൽ ഹിദായ സമസ്ത മദ്റസ (ഡെമോ)",
  madrasaRegNo: "DEMO-4092",
  madrasaPlace: "മഞ്ചേരി · മലപ്പുറം",
  madrasaWhatsapp: "9847001122",
  academicYear: getDynamicAcademicYear(),
};

export function getDemoClassDivisionsMap(): Record<string, ClassDivisionEntry[]> {
  return {
    "Class 1": [
      { id: "c1-a", division: "A", boys: 4, girls: 4 },
      { id: "c1-b", division: "B", boys: 2, girls: 2 },
    ],
    "Class 2": [{ id: "c2-a", division: "A", boys: 3, girls: 2 }],
    "Class 3": [
      { id: "c3-a", division: "A", boys: 3, girls: 2 },
      { id: "c3-b", division: "B", boys: 1, girls: 1 },
    ],
    "Class 4": [{ id: "c4-a", division: "A", boys: 2, girls: 2 }],
    "Class 5": [{ id: "c5-a", division: "A", boys: 2, girls: 2 }],
  };
}

export function getDemoUsthads(): CentralUsthad[] {
  return [
    {
      id: "demo-usthad-1",
      name: "ഉസ്താദ് അബ്ദുള്ള ഫൈസി",
      phone: "9847100101",
      classLevel: "Class 1",
      assignedClasses: ["Class 1", "Class 4", "Class 5"],
      division: "A",
      assignedCohorts: [
        { classLevel: "Class 1", division: "A" },
        { classLevel: "Class 4", division: "All" },
        { classLevel: "Class 5", division: "A" },
      ],
      pin: "111111",
      role: "class_usthad",
      isActive: true,
      permissions: {
        canEditStudents: true,
        canResetParentPin: true,
        canEnterMarks: true,
        canManageTarbiyah: true,
        canCollectFees: true,
        canManageWithheld: true,
        canCreateFees: true,
        canEditWorkingDays: true,
        canUnlockParentEntry: true,
        canPrintClassReports: true,
      },
    },
    {
      id: "demo-usthad-2",
      name: "ഉസ്താദ് സൈനുദ്ദീൻ ദാരിമി",
      phone: "9847100102",
      classLevel: "Class 2",
      division: "A",
      pin: "222222",
      role: "class_usthad",
      isActive: true,
      permissions: {
        canEditStudents: true,
        canResetParentPin: true,
        canEnterMarks: true,
        canManageTarbiyah: true,
        canCollectFees: true,
        canManageWithheld: false,
        canCreateFees: false,
        canEditWorkingDays: true,
        canUnlockParentEntry: false,
        canPrintClassReports: false,
      },
    },
    {
      id: "demo-usthad-3",
      name: "ഉസ്താദ് മുഹമ്മദ് അഷ്റഫ് ഹുദവി",
      phone: "9847100103",
      classLevel: "Class 3",
      division: "All",
      pin: "333333",
      role: "class_usthad",
      isActive: true,
      permissions: {
        canEditStudents: true,
        canResetParentPin: true,
        canEnterMarks: true,
        canManageTarbiyah: true,
        canCollectFees: true,
        canManageWithheld: true,
        canCreateFees: true,
        canEditWorkingDays: true,
        canUnlockParentEntry: true,
        canPrintClassReports: true,
      },
    },
  ];
}

export function getDemoStudents(): Student[] {
  const year = getDynamicAcademicYear();
  return [
    // Class 1 - Div A (includes sibling pair 1 & 2)
    {
      id: "demo-stu-1",
      admissionNumber: "DH-101",
      rollNumber: 1,
      rollNo: 1,
      name: "മുഹമ്മദ് മിഷാൽ പി.കെ",
      gender: "Male",
      dob: "2018-05-15",
      fatherName: "അബ്ദുൽ റഹ്മാൻ ഹാജി",
      phone: "9847112233",
      classLevel: "Class 1",
      division: "A",
      shift: "Shift 1",
      familyId: "demo_family_1",
      houseTeam: "സിദ്ദീഖിയ്യ",
      houseTeamId: "team_1",
      festivalCategory: "കിഡ്ഡീസ് (Kiddies)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-2",
      admissionNumber: "DH-102",
      rollNumber: 2,
      rollNo: 2,
      name: "ഫാത്തിമ ഹിബ എം",
      gender: "Female",
      dob: "2018-03-10",
      fatherName: "മുഹമ്മദ് അലി എം",
      phone: "9446223344",
      classLevel: "Class 1",
      division: "A",
      shift: "Shift 1",
      familyId: "demo_family_2",
      houseTeam: "ഫാറൂഖിയ്യ",
      houseTeamId: "team_2",
      festivalCategory: "കിഡ്ഡീസ് (Kiddies)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-3",
      admissionNumber: "DH-103",
      rollNumber: 3,
      rollNo: 3,
      name: "അഹമ്മദ് ഷഹാൻ കെ",
      gender: "Male",
      dob: "2018-07-22",
      fatherName: "ഹംസ കെ",
      phone: "9847334455",
      classLevel: "Class 1",
      division: "A",
      shift: "Shift 1",
      houseTeam: "ഉസ്മാനിയ്യ",
      houseTeamId: "team_3",
      festivalCategory: "കിഡ്ഡീസ് (Kiddies)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-4",
      admissionNumber: "DH-104",
      rollNumber: 4,
      rollNo: 4,
      name: "മറിയം സഫ സി.പി",
      gender: "Female",
      dob: "2018-09-04",
      fatherName: "സിദ്ദീഖ് സി.പി",
      phone: "9847445566",
      classLevel: "Class 1",
      division: "A",
      shift: "Shift 1",
      houseTeam: "സിദ്ദീഖിയ്യ",
      houseTeamId: "team_1",
      festivalCategory: "കിഡ്ഡീസ് (Kiddies)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    // Class 1 - Div B
    {
      id: "demo-stu-5",
      admissionNumber: "DH-105",
      rollNumber: 1,
      rollNo: 1,
      name: "മുഹമ്മദ് റയ്യാൻ വി",
      gender: "Male",
      dob: "2018-11-12",
      fatherName: "അബൂബക്കർ വി",
      phone: "9847556677",
      classLevel: "Class 1",
      division: "B",
      shift: "Shift 1",
      houseTeam: "ഫാറൂഖിയ്യ",
      houseTeamId: "team_2",
      festivalCategory: "കിഡ്ഡീസ് (Kiddies)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-6",
      admissionNumber: "DH-106",
      rollNumber: 2,
      rollNo: 2,
      name: "ആമിന ശസ്‌ന പി",
      gender: "Female",
      dob: "2018-04-19",
      fatherName: "കുഞ്ഞിമുഹമ്മദ് പി",
      phone: "9847667788",
      classLevel: "Class 1",
      division: "B",
      shift: "Shift 1",
      houseTeam: "ഉസ്മാനിയ്യ",
      houseTeamId: "team_3",
      festivalCategory: "കിഡ്ഡീസ് (Kiddies)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    // Class 2 - Div A (includes sibling from family 2)
    {
      id: "demo-stu-7",
      admissionNumber: "DH-201",
      rollNumber: 1,
      rollNo: 1,
      name: "അഹമ്മദ് ഷഹൽ എം",
      gender: "Male",
      dob: "2017-07-12",
      fatherName: "മുഹമ്മദ് അലി എം",
      phone: "9446223344",
      classLevel: "Class 2",
      division: "A",
      shift: "Shift 1",
      familyId: "demo_family_2",
      houseTeam: "ഫാറൂഖിയ്യ",
      houseTeamId: "team_2",
      festivalCategory: "കിഡ്ഡീസ് (Kiddies)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-8",
      admissionNumber: "DH-202",
      rollNumber: 2,
      rollNo: 2,
      name: "ആഇഷ ഫിദ ടി.കെ",
      gender: "Female",
      dob: "2017-02-18",
      fatherName: "ഉമർ ടി.കെ",
      phone: "9446334455",
      classLevel: "Class 2",
      division: "A",
      shift: "Shift 1",
      houseTeam: "സിദ്ദീഖിയ്യ",
      houseTeamId: "team_1",
      festivalCategory: "കിഡ്ഡീസ് (Kiddies)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-9",
      admissionNumber: "DH-203",
      rollNumber: 3,
      rollNo: 3,
      name: "മുഹമ്മദ് അദ്നാൻ എൻ",
      gender: "Male",
      dob: "2017-10-05",
      fatherName: "നൗഷാദ് എൻ",
      phone: "9446445566",
      classLevel: "Class 2",
      division: "A",
      shift: "Shift 1",
      houseTeam: "ഉസ്മാനിയ്യ",
      houseTeamId: "team_3",
      festivalCategory: "കിഡ്ഡീസ് (Kiddies)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-10",
      admissionNumber: "DH-204",
      rollNumber: 4,
      rollNo: 4,
      name: "ഖദീജ നസ്റിൻ കെ",
      gender: "Female",
      dob: "2017-06-27",
      fatherName: "റഫീഖ് കെ",
      phone: "9446556677",
      classLevel: "Class 2",
      division: "A",
      shift: "Shift 1",
      houseTeam: "സിദ്ദീഖിയ്യ",
      houseTeamId: "team_1",
      festivalCategory: "കിഡ്ഡീസ് (Kiddies)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    // Class 3 - Div A (includes sibling from family 1)
    {
      id: "demo-stu-11",
      admissionNumber: "DH-301",
      rollNumber: 1,
      rollNo: 1,
      name: "ആഇഷ മിൻഹ പി.കെ",
      gender: "Female",
      dob: "2016-08-20",
      fatherName: "അബ്ദുൽ റഹ്മാൻ ഹാജി",
      phone: "9847112233",
      classLevel: "Class 3",
      division: "A",
      shift: "Shift 1",
      familyId: "demo_family_1",
      houseTeam: "സിദ്ദീഖിയ്യ",
      houseTeamId: "team_1",
      festivalCategory: "സബ് ജൂനിയർ (Sub-Junior)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-12",
      admissionNumber: "DH-302",
      rollNumber: 2,
      rollNo: 2,
      name: "മുഹമ്മദ് ഫർഹാൻ പി",
      gender: "Male",
      dob: "2016-01-14",
      fatherName: "ഷാഫി പി",
      phone: "9847221100",
      classLevel: "Class 3",
      division: "A",
      shift: "Shift 1",
      houseTeam: "ഫാറൂഖിയ്യ",
      houseTeamId: "team_2",
      festivalCategory: "സബ് ജൂനിയർ (Sub-Junior)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-13",
      admissionNumber: "DH-303",
      rollNumber: 3,
      rollNo: 3,
      name: "സൽമാൻ ഫാരിസ് എം.പി",
      gender: "Male",
      dob: "2016-04-09",
      fatherName: "ബഷീർ എം.പി",
      phone: "9847331100",
      classLevel: "Class 3",
      division: "A",
      shift: "Shift 1",
      houseTeam: "ഉസ്മാനിയ്യ",
      houseTeamId: "team_3",
      festivalCategory: "സബ് ജൂനിയർ (Sub-Junior)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-14",
      admissionNumber: "DH-304",
      rollNumber: 4,
      rollNo: 4,
      name: "ഫാത്തിമ റിഫ എൻ",
      gender: "Female",
      dob: "2016-12-03",
      fatherName: "സലാം എൻ",
      phone: "9847441100",
      classLevel: "Class 3",
      division: "B",
      shift: "Shift 1",
      houseTeam: "ഫാറൂഖിയ്യ",
      houseTeamId: "team_2",
      festivalCategory: "സബ് ജൂനിയർ (Sub-Junior)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    // Class 4 - Div A
    {
      id: "demo-stu-15",
      admissionNumber: "DH-401",
      rollNumber: 1,
      rollNo: 1,
      name: "അബ്ദുല്ല ശാമിൽ വി.കെ",
      gender: "Male",
      dob: "2015-05-11",
      fatherName: "അബ്ദുൽ കരീം വി.കെ",
      phone: "9847551100",
      classLevel: "Class 4",
      division: "A",
      shift: "Shift 1",
      houseTeam: "സിദ്ദീഖിയ്യ",
      houseTeamId: "team_1",
      festivalCategory: "സബ് ജൂനിയർ (Sub-Junior)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-16",
      admissionNumber: "DH-402",
      rollNumber: 2,
      rollNo: 2,
      name: "ജുമൈല നാസ്‌റിൻ ടി",
      gender: "Female",
      dob: "2015-09-25",
      fatherName: "യൂസഫ് ടി",
      phone: "9847661100",
      classLevel: "Class 4",
      division: "A",
      shift: "Shift 1",
      houseTeam: "ഉസ്മാനിയ്യ",
      houseTeamId: "team_3",
      festivalCategory: "സബ് ജൂനിയർ (Sub-Junior)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-17",
      admissionNumber: "DH-403",
      rollNumber: 3,
      rollNo: 3,
      name: "മുഹമ്മദ് ഹാഷിം കെ",
      gender: "Male",
      dob: "2015-02-14",
      fatherName: "ഇസ്മാഈൽ കെ",
      phone: "9847771100",
      classLevel: "Class 4",
      division: "A",
      shift: "Shift 1",
      houseTeam: "ഫാറൂഖിയ്യ",
      houseTeamId: "team_2",
      festivalCategory: "സബ് ജൂനിയർ (Sub-Junior)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    // Class 5 - Div A
    {
      id: "demo-stu-18",
      admissionNumber: "DH-501",
      rollNumber: 1,
      rollNo: 1,
      name: "മുഹമ്മദ് അനസ് സി",
      gender: "Male",
      dob: "2014-06-08",
      fatherName: "ഹസൻ സി",
      phone: "9847881100",
      classLevel: "Class 5",
      division: "A",
      shift: "Shift 1",
      houseTeam: "സിദ്ദീഖിയ്യ",
      houseTeamId: "team_1",
      festivalCategory: "ജൂനിയർ (Junior)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-19",
      admissionNumber: "DH-502",
      rollNumber: 2,
      rollNo: 2,
      name: "ഫാത്തിമ നദ കെ.പി",
      gender: "Female",
      dob: "2014-11-19",
      fatherName: "മുസ്തഫ കെ.പി",
      phone: "9847991100",
      classLevel: "Class 5",
      division: "A",
      shift: "Shift 1",
      houseTeam: "ഉസ്മാനിയ്യ",
      houseTeamId: "team_3",
      festivalCategory: "ജൂനിയർ (Junior)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
    {
      id: "demo-stu-20",
      admissionNumber: "DH-503",
      rollNumber: 3,
      rollNo: 3,
      name: "സഈദ് ഇബ്രാഹീം പി",
      gender: "Male",
      dob: "2014-03-29",
      fatherName: "മജീദ് പി",
      phone: "9847002211",
      classLevel: "Class 5",
      division: "A",
      shift: "Shift 1",
      houseTeam: "ഫാറൂഖിയ്യ",
      houseTeamId: "team_2",
      festivalCategory: "ജൂനിയർ (Junior)",
      academicYear: year,
      isActive: true,
      sourceModule: "hub",
    },
  ];
}

export function getDemoExamHalls(): ExamHall[] {
  return [
    {
      id: "demo-hall-1",
      name: "ഹോൾ 1 (മെയിൻ ബ്ലോക്ക്)",
      benchesCount: 8,
      benchCapacity: 2,
      reservedGender: "None",
      reservedClasses: [],
      reservedShift: "None",
    },
    {
      id: "demo-hall-2",
      name: "ഹോൾ 2 (നോർത്ത് ക്ലാസ്)",
      benchesCount: 6,
      benchCapacity: 2,
      reservedGender: "None",
      reservedClasses: [],
      reservedShift: "None",
    },
    {
      id: "demo-hall-3",
      name: "ഹോൾ 3 (ലൈബ്രറി ബ്ലോക്ക്)",
      benchesCount: 5,
      benchCapacity: 2,
      reservedGender: "None",
      reservedClasses: [],
      reservedShift: "None",
    },
  ];
}

export function getDemoClassTimetables(): Record<string, any[]> {
  return {
    "Class 1": [
      { day: 1, subject: "തഫ്‌ഹീമുൽ ഖുർആൻ" },
      { day: 2, subject: "ഫിഖ്ഹുൽ ഇസ്‌ലാം" },
      { day: 3, subject: "അഖീദത്തുൽ മുഅ്മിൻ" },
      { day: 4, subject: "ലിസാനുൽ ഖുർആൻ" },
      { day: 5, subject: "അഖ്‌ലാഖ് & ദുആ" },
    ],
    "Class 2": [
      { day: 1, subject: "ഖുർആൻ പാരായണം" },
      { day: 2, subject: "ഫിഖ്ഹ്" },
      { day: 3, subject: "അഖീദ" },
      { day: 4, subject: "താരീഖ്" },
      { day: 5, subject: "ദുആ & ദിക്ർ" },
    ],
    "Class 3": [
      { day: 1, subject: "തജ്‌വീദ് & ഖുർആൻ" },
      { day: 2, subject: "ഫിഖ്ഹ്" },
      { day: 3, subject: "അഖീദ" },
      { day: 4, subject: "താരീഖ് & സീറ" },
      { day: 5, subject: "ലിസാനുൽ ഖുർആൻ" },
    ],
    "Class 4": [
      { day: 1, subject: "തഫ്‌സീർ & ഖുർആൻ" },
      { day: 2, subject: "ഫിഖ്ഹ്" },
      { day: 3, subject: "തൗഹീദ് / അഖീദ" },
      { day: 4, subject: "താരീഖ്" },
      { day: 5, subject: "അദബ് & അഖ്‌ലാഖ്" },
    ],
    "Class 5": [
      { day: 1, subject: "ഖുർആൻ & തജ്‌വീദ്" },
      { day: 2, subject: "ഫിഖ്ഹ്" },
      { day: 3, subject: "അഖീദ" },
      { day: 4, subject: "താരീഖ്" },
      { day: 5, subject: "ലിസാൻ" },
    ],
  };
}

export function getDemoExamResults(): MadrasaExamResult {
  const students = getDemoStudents();
  const tts = getDemoClassTimetables();
  const classesMap: Record<string, StudentResultEntry[]> = {};
  const year = getDynamicAcademicYear();

  const scorePresets = [
    [48, 46, 49, 45, 47],
    [44, 42, 46, 43, 45],
    [41, 39, 43, 40, 44],
    [47, 48, 45, 46, 49],
    [36, 38, 35, 39, 40],
  ];

  students.forEach((st, idx) => {
    const cls = normalizeHubClass(st.classLevel);
    const subList = (tts[cls] || tts["Class 1"]).map((item) => item.subject);
    const preset = scorePresets[idx % scorePresets.length];
    const subjectMarks: Record<string, number | null> = {};
    subList.forEach((sub, sIdx) => {
      // Leave realistic pending marks in demo so Pending Tracker works immediately
      if ((st.id === "demo-stu-3" && sIdx >= subList.length - 2) || (st.id === "demo-stu-5" && sIdx === subList.length - 1)) {
        subjectMarks[sub] = null;
      } else {
        subjectMarks[sub] = preset[sIdx % preset.length];
      }
    });
    const evalStats = calculateStudentOverallResult(
      subjectMarks,
      DEFAULT_EXAM_SETTINGS,
      undefined,
      [],
      cls,
      "annual"
    );

    const isDemoWithheld = st.id === "demo-stu-4";

    if (!classesMap[cls]) classesMap[cls] = [];
    classesMap[cls].push({
      studentId: st.id,
      admissionNumber: st.admissionNumber,
      rollNo: st.rollNo ?? st.rollNumber ?? "",
      name: st.name,
      classLevel: cls,
      division: normalizeHubDivision(st.division),
      gender: st.gender,
      dob: st.dob,
      subjectMarks,
      absentSubjects: [],
      totalMarks: evalStats.totalMarks,
      maxTotalMarks: evalStats.maxTotalMarks,
      percentage: evalStats.percentage,
      overallResult: evalStats.overallResult,
      failedSubjects: evalStats.failedSubjects,
      grade: evalStats.gradeMalayalam,
      daysPresent: 168 + (idx % 10),
      totalWorkingDays: 180,
      status: isDemoWithheld ? "withheld" : "published",
      withheldReason: isDemoWithheld ? "ഫീസ് കുടിശ്ശിക (പരീക്ഷാ ഫീസ് അടയ്ക്കാൻ ബാക്കിയുണ്ട്)" : undefined,
      updatedAt: new Date().toISOString(),
    });
  });

  // Quarterly published snapshot (distinct scores so parents can switch terms)
  const quarterlyClasses: Record<string, StudentResultEntry[]> = {};
  Object.entries(classesMap).forEach(([cls, arr]) => {
    quarterlyClasses[cls] = arr.map((e, eIdx) => {
      const qMarks: Record<string, number | null> = {};
      Object.entries(e.subjectMarks || {}).forEach(([sub, val]) => {
        qMarks[sub] = typeof val === "number" ? Math.max(25, val - 3 + (eIdx % 3)) : val;
      });
      const evalQ = calculateStudentOverallResult(qMarks, DEFAULT_EXAM_SETTINGS, undefined, [], cls, "quarterly");
      return {
        ...e,
        subjectMarks: qMarks,
        totalMarks: evalQ.totalMarks,
        maxTotalMarks: evalQ.maxTotalMarks,
        percentage: evalQ.percentage,
        overallResult: evalQ.overallResult,
        failedSubjects: evalQ.failedSubjects,
        grade: evalQ.gradeMalayalam,
        status: "published" as const,
        withheldReason: undefined,
      };
    });
  });

  const nowIso = new Date().toISOString();

  return {
    id: `${DEMO_MADRASA_PROFILE.madrasaRegNo}_annual`,
    madrasaId: DEMO_MADRASA_PROFILE.madrasaRegNo,
    madrasaName: DEMO_MADRASA_PROFILE.madrasaName,
    academicYear: year,
    term: "annual",
    timetableId: "default",
    examTitle: "വാർഷിക പരീക്ഷാ ഫലം (ഡെമോ)",
    isPubliclyPublished: true,
    publishedAt: nowIso,
    settings: {
      ...DEFAULT_EXAM_SETTINGS,
      studentPinSource: "dob",
      publicAccessMode: "student_pin",
      securityMode: "student_pin",
      publishedTerms: {
        quarterly: true,
        half_yearly: false,
        annual: true,
        model: false,
      },
    },
    classes: classesMap,
    classSubmissions: {
      "Class 2": {
        classLevel: "Class 2",
        status: "submitted_locked",
        submittedAt: nowIso,
        submittedByUsthadId: "demo-usthad-2",
        submittedByName: "ഉസ്താദ് സൈനുദ്ദീൻ ദാരിമി",
        note: "മാർക്കുകളും ഹാജരും പരിശോധിച്ച് സമർപ്പിച്ചു.",
      },
    },
    resultsByTerm: {
      quarterly: {
        examTitle: "പാദവാർഷിക പരീക്ഷാ ഫലം (ഡെമോ)",
        classes: quarterlyClasses,
        classSubmissions: {},
        isPublishedToParents: true,
        publishedAt: nowIso,
        updatedAt: nowIso,
      },
      half_yearly: {
        examTitle: "അർദ്ധവാർഷിക പരീക്ഷാ ഫലം (ഡെമോ)",
        classes: {},
        classSubmissions: {},
        isPublishedToParents: false,
        updatedAt: nowIso,
      },
      annual: {
        examTitle: "വാർഷിക പരീക്ഷാ ഫലം (ഡെമോ)",
        classes: classesMap,
        classSubmissions: {
          "Class 2": {
            classLevel: "Class 2",
            status: "submitted_locked",
            submittedAt: nowIso,
            submittedByUsthadId: "demo-usthad-2",
            submittedByName: "ഉസ്താദ് സൈനുദ്ദീൻ ദാരിമി",
            note: "മാർക്കുകളും ഹാജരും പരിശോധിച്ച് സമർപ്പിച്ചു.",
          },
        },
        isPublishedToParents: true,
        publishedAt: nowIso,
        updatedAt: nowIso,
      },
    },
  };
}

export function getDemoTarbiyahCycle(): TarbiyahCycle {
  const students = getDemoStudents();
  const records: Record<string, Record<string, StudentTarbiyahRecord>> = {};

  const sampleQuestions = [
    {
      id: "p_wudu",
      title: "Night Wudu",
      titleMl: "രാത്രി വുളൂഅ് ചെയ്ത് ഉറങ്ങൽ",
      descriptionMl: "ഉറങ്ങുന്നതിന് തൊട്ടുമുമ്പ് വുളൂഅ് ചെയ്യുന്ന ശീലമുണ്ടോ?",
      target: "parent" as const,
      answerType: "stars" as const,
      maxPoints: 5,
      category: "worship" as const,
      order: 1,
      enabled: true,
    },
    {
      id: "p_salah",
      title: "Five Daily Prayers",
      titleMl: "അഞ്ച് വഖ്ത് നിസ്കാരം",
      descriptionMl: "കൃത്യസമയത്ത് നിസ്കാരം നിർവ്വഹിക്കുന്നുണ്ടോ?",
      target: "parent" as const,
      answerType: "stars" as const,
      maxPoints: 5,
      category: "worship" as const,
      order: 2,
      enabled: true,
    },
    {
      id: "p_quran",
      title: "Daily Quran Recitation",
      titleMl: "വീട്ടിലെ ഖുർആൻ പാരായണം",
      descriptionMl: "മദ്റസയ്ക്ക് പുറമെ വീട്ടിൽ ഖുർആൻ ഓതുന്നുണ്ടോ?",
      target: "parent" as const,
      answerType: "stars" as const,
      maxPoints: 5,
      category: "worship" as const,
      order: 3,
      enabled: true,
    },
    {
      id: "p_respect",
      title: "Respect to Parents & Elders",
      titleMl: "മാതാപിതാക്കളോടും മുതിർന്നവരോടുമുള്ള ബഹുമാനം",
      descriptionMl: "വീട്ടിലെ പെരുമാറ്റവും അനുസരണയും എങ്ങനെയാണ്?",
      target: "parent" as const,
      answerType: "stars" as const,
      maxPoints: 5,
      category: "habits" as const,
      order: 4,
      enabled: true,
    },
    {
      id: "t_punctuality",
      title: "Punctuality & Cleanliness",
      titleMl: "കൃത്യനിഷ്ഠയും വൃത്തിയും",
      descriptionMl: "സമയത്തിന് മദ്റസയിൽ എത്തുകയും വൃത്തിയായി വരികയും ചെയ്യുന്നു.",
      target: "teacher" as const,
      answerType: "stars" as const,
      maxPoints: 5,
      category: "discipline" as const,
      order: 5,
      enabled: true,
    },
    {
      id: "t_adab",
      title: "Classroom Adab & Discipline",
      titleMl: "ക്ലാസ്സ് അച്ചടക്കവും അദബും",
      descriptionMl: "ഉസ്താദിനോടും സഹപാഠികളോടുമുള്ള മര്യാദ.",
      target: "teacher" as const,
      answerType: "stars" as const,
      maxPoints: 5,
      category: "habits" as const,
      order: 6,
      enabled: true,
    },
    {
      id: "t_hifz",
      title: "Surah & Dua Memorization",
      titleMl: "സൂറത്ത് & ദുആ മനഃപാഠം",
      descriptionMl: "നിത്യജീവിതത്തിലെ ദുആകളും സൂറത്തുകളും ഓർമ്മിച്ചു പറയുന്നു.",
      target: "teacher" as const,
      answerType: "stars" as const,
      maxPoints: 5,
      category: "academics" as const,
      order: 7,
      enabled: true,
    },
  ];

  students.forEach((st, idx) => {
    const cls = normalizeHubClass(st.classLevel);
    if (!records[cls]) records[cls] = {};
    const parentDone = st.id !== "demo-stu-2" && st.id !== "demo-stu-4" && idx % 4 !== 3;
    const teacherDone = st.id !== "demo-stu-5" && idx % 5 !== 4;
    const pScores: Record<string, number> = parentDone
      ? { p_wudu: 5, p_salah: 4, p_quran: 5, p_respect: 5 }
      : {};
    const tScores: Record<string, number> = teacherDone
      ? {
          t_punctuality: idx % 2 === 0 ? 5 : 4,
          t_adab: 5,
          t_hifz: idx % 3 === 0 ? 4 : 5,
        }
      : {};
    const totalParentPoints = Object.values(pScores).reduce((a, b) => a + b, 0);
    const totalTeacherPoints = Object.values(tScores).reduce((a, b) => a + b, 0);
    const maxParentPoints = 20;
    const maxTeacherPoints = 15;
    const totalScore = totalParentPoints + totalTeacherPoints;
    const maxTotalScore = maxParentPoints + maxTeacherPoints;

    records[cls][st.id] = {
      studentId: st.id,
      studentName: st.name,
      classLevel: cls,
      division: normalizeHubDivision(st.division),
      rollNo: String(st.rollNo ?? st.rollNumber ?? ""),
      admissionNumber: st.admissionNumber,
      dob: st.dob,
      parentPhone: st.phone,
      parentScores: pScores,
      parentVerified: parentDone,
      parentEvaluatorName: parentDone ? st.fatherName || "രക്ഷിതാവ്" : undefined,
      parentEvaluatedAt: parentDone ? new Date().toISOString() : undefined,
      teacherScores: tScores,
      teacherEvaluatedAt: teacherDone ? new Date().toISOString() : undefined,
      teacherEvaluatorName: teacherDone ? "ഉസ്താദ് അബ്ദുള്ള ഫൈസി" : undefined,
      totalParentPoints,
      maxParentPoints,
      totalTeacherPoints,
      maxTeacherPoints,
      totalScore,
      maxTotalScore,
      percentage: Math.round((totalScore / maxTotalScore) * 100),
    };
  });

  const nowIso = new Date().toISOString();
  const todayDate = getLocalTodayYmd();
  const yesterdayDate = getLocalOffsetYmd(-1);
  const plus7Date = getLocalOffsetYmd(7);
  const nextMonthDate = getLocalOffsetYmd(30);

  return {
    id: "demo-tarbiyah-cycle-1",
    schemaVersion: 2,
    sortOrder: 1,
    madrasaId: DEMO_MADRASA_PROFILE.madrasaRegNo,
    madrasaName: DEMO_MADRASA_PROFILE.madrasaName,
    cycleNumber: 1,
    title: "മുഹറം · തർബിയ്യത്ത് റിപ്പോർട്ട് (ഡെമോ)",
    academicYear: getDynamicAcademicYear(),
    frequency: "monthly",
    applicableClasses: ["All"],
    startDate: getLocalOffsetYmd(-45),
    endDate: getLocalOffsetYmd(-16),
    teacherDeadline: getLocalOffsetYmd(-16),
    parentDeadline: getLocalOffsetYmd(-16),
    isParentWindowOpen: false,
    isTeacherWindowOpen: false,
    isPublishedBySadar: true,
    status: "active",
    portalVisibility: { mode: "immediate", showUpcomingCountdown: true },
    resultPublishConfig: {
      mode: "manual",
      showTeacherMarks: true,
      showQuestionBreakdown: true,
      showRank: true,
      showRemarks: true,
    },
    allowUsthadParentUnlock: false,
    allowParentEditBeforeDeadline: false,
    classParentOverrides: {},
    unlockedParentStudentIds: {},
    questions: sampleQuestions,
    records,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function getDemoTarbiyahCyclesList(): TarbiyahCycle[] {
  const cycle1 = getDemoTarbiyahCycle();
  const students = getDemoStudents();
  const nowIso = new Date().toISOString();
  const plus7Date = getLocalOffsetYmd(7);
  const plus14Date = getLocalOffsetYmd(14);
  const records2: Record<string, Record<string, StudentTarbiyahRecord>> = {};

  students.forEach((st, idx) => {
    const cls = normalizeHubClass(st.classLevel);
    if (!records2[cls]) records2[cls] = {};
    // Leave demo-stu-1, demo-stu-2, demo-stu-4 open & unsubmitted so guest demo can preview, verify & submit!
    const parentDone = st.id !== "demo-stu-1" && st.id !== "demo-stu-2" && st.id !== "demo-stu-4" && idx % 3 === 0;
    const teacherDone = idx % 2 === 0;
    const pScores: Record<string, number> = parentDone
      ? { p_wudu: 5, p_salah: 5, p_quran: 4, p_respect: 5 }
      : {};
    const tScores: Record<string, number> = teacherDone
      ? { t_punctuality: 5, t_adab: 4, t_hifz: 5 }
      : {};
    const totalParentPoints = Object.values(pScores).reduce((a, b) => a + b, 0);
    const totalTeacherPoints = Object.values(tScores).reduce((a, b) => a + b, 0);
    const maxParentPoints = 20;
    const maxTeacherPoints = 15;
    const totalScore = totalParentPoints + totalTeacherPoints;
    const maxTotalScore = maxParentPoints + maxTeacherPoints;
    records2[cls][st.id] = {
      studentId: st.id,
      studentName: st.name,
      classLevel: cls,
      division: normalizeHubDivision(st.division),
      rollNo: String(st.rollNo ?? st.rollNumber ?? ""),
      admissionNumber: st.admissionNumber,
      dob: st.dob,
      parentPhone: st.phone,
      parentScores: pScores,
      parentVerified: parentDone,
      parentEvaluatorName: parentDone ? st.fatherName || "രക്ഷിതാവ്" : undefined,
      parentEvaluatedAt: parentDone ? nowIso : undefined,
      teacherScores: tScores,
      teacherEvaluatedAt: teacherDone ? nowIso : undefined,
      teacherEvaluatorName: teacherDone ? "ഉസ്താദ് അബ്ദുള്ള ഫൈസി" : undefined,
      totalParentPoints,
      maxParentPoints,
      totalTeacherPoints,
      maxTeacherPoints,
      totalScore,
      maxTotalScore,
      percentage: Math.round((totalScore / maxTotalScore) * 100),
    };
  });

  const cycle2: TarbiyahCycle = {
    ...cycle1,
    id: "demo-tarbiyah-cycle-2",
    schemaVersion: 2,
    sortOrder: 2,
    cycleNumber: 2,
    title: "സഫർ · തർബിയ്യത്ത് മൂല്യനിർണ്ണയം (ഡെമോ)",
    startDate: getLocalOffsetYmd(-5),
    endDate: plus14Date,
    teacherDeadline: plus14Date,
    parentDeadline: plus7Date,
    isParentWindowOpen: true,
    isTeacherWindowOpen: true,
    isPublishedBySadar: false,
    status: "active",
    portalVisibility: { mode: "immediate", showUpcomingCountdown: true },
    resultPublishConfig: {
      mode: "manual",
      showTeacherMarks: true,
      showQuestionBreakdown: true,
      showRank: true,
      showRemarks: true,
    },
    allowUsthadParentUnlock: false,
    allowParentEditBeforeDeadline: false,
    classParentOverrides: {
      "Class 1": {
        isOpen: true,
        extendedUntil: plus7Date,
        unlockedAt: nowIso,
        unlockedById: "sadar",
        unlockedByName: "സദർ ഉസ്താദ്",
      },
    },
    unlockedParentStudentIds: {},
    records: records2,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return [cycle1, cycle2];
}

export function getDemoMeeladSnapshot() {
  const students = getDemoStudents();
  const teams = [
    { id: "team_1", name: "സിദ്ദീഖിയ്യ", code: "SDQ", color: "#059669" },
    { id: "team_2", name: "ഫാറൂഖിയ്യ", code: "FRQ", color: "#0284c7" },
    { id: "team_3", name: "ഉസ്മാനിയ്യ", code: "USM", color: "#d97706" },
  ];

  const categories = [
    { id: "cat_kiddies", name: "കിഡ്ഡീസ് (Kiddies)", classes: ["1", "2"] },
    { id: "cat_subjr", name: "സബ് ജൂനിയർ (Sub-Junior)", classes: ["3", "4"] },
    { id: "cat_jr", name: "ജൂനിയർ (Junior)", classes: ["5", "6"] },
  ];

  const stages = [
    { id: "stage_1", name: "വേദി 1 · മെയിൻ ഓഡിറ്റോറിയം" },
    { id: "stage_2", name: "വേദി 2 · സീറ ഹാൾ" },
  ];

  const festStudents = students.map((st, idx) => ({
    id: st.id,
    hubStudentId: st.id,
    name: st.name,
    classLevel: st.classLevel,
    division: st.division,
    gender: st.gender,
    chestNo: 1001 + idx,
    teamId: st.houseTeamId || teams[idx % teams.length].id,
    categoryId:
      idx < 10 ? "cat_kiddies" : idx < 17 ? "cat_subjr" : "cat_jr",
    assignedProgramIds: idx < 10 ? ["prog_qiraath", "prog_song"] : ["prog_speech", "prog_quiz"],
  }));

  const programs = [
    {
      id: "prog_qiraath",
      name: "ഖിറാഅത്ത് (ഖുർആൻ പാരായണം)",
      code: "M-101",
      stageId: "stage_1",
      categoryId: "cat_kiddies",
      isGroupItem: false,
      status: "Published",
      isPublished: true,
      participants: [
        { studentId: "demo-stu-1", chestNo: 1001, teamId: "team_1", rank: 1, grade: "A", points: 10 },
        { studentId: "demo-stu-2", chestNo: 1002, teamId: "team_2", rank: 2, grade: "A", points: 8 },
        { studentId: "demo-stu-3", chestNo: 1003, teamId: "team_3", rank: 3, grade: "B", points: 4 },
      ],
    },
    {
      id: "prog_song",
      name: "മാപ്പിളപ്പാട്ട് / ഇസ്‌ലാമിക് സോംഗ്",
      code: "M-102",
      stageId: "stage_2",
      categoryId: "cat_kiddies",
      isGroupItem: false,
      status: "Published",
      isPublished: true,
      participants: [
        { studentId: "demo-stu-7", chestNo: 1007, teamId: "team_2", rank: 1, grade: "A", points: 10 },
        { studentId: "demo-stu-1", chestNo: 1001, teamId: "team_1", rank: 2, grade: "A", points: 8 },
        { studentId: "demo-stu-9", chestNo: 1009, teamId: "team_3", rank: 3, grade: "B", points: 4 },
      ],
    },
    {
      id: "prog_speech",
      name: "മലയാളം പ്രസംഗം",
      code: "M-201",
      stageId: "stage_1",
      categoryId: "cat_subjr",
      isGroupItem: false,
      status: "Published",
      isPublished: true,
      participants: [
        { studentId: "demo-stu-11", chestNo: 1011, teamId: "team_1", rank: 1, grade: "A", points: 10 },
        { studentId: "demo-stu-12", chestNo: 1012, teamId: "team_2", rank: 2, grade: "B", points: 6 },
        { studentId: "demo-stu-13", chestNo: 1013, teamId: "team_3", rank: 3, grade: "B", points: 4 },
      ],
    },
    {
      id: "prog_quiz",
      name: "ഇസ്‌ലാമിക് ക്വിസ് (ഗ്രൂപ്പ്)",
      code: "M-202",
      stageId: "stage_2",
      categoryId: "cat_subjr",
      isGroupItem: true,
      status: "Published",
      isPublished: true,
      participants: [
        { studentId: "demo-stu-16", chestNo: 1016, teamId: "team_3", rank: 1, grade: "A", points: 15 },
        { studentId: "demo-stu-15", chestNo: 1015, teamId: "team_1", rank: 2, grade: "A", points: 10 },
      ],
    },
  ];

  return {
    eventInfo: {
      title: "മീലാദ് കലോത്സവം & സാഹിത്യ സമാജം (ഡെമോ)",
      year: getDynamicAcademicYear(),
    },
    teams,
    categories,
    stages,
    pointSettings: {
      singleRank1: 5,
      singleRank2: 3,
      singleRank3: 1,
      groupRank1: 10,
      groupRank2: 6,
      groupRank3: 3,
      gradeA: 5,
      gradeB: 3,
      gradeC: 1,
    },
    students: festStudents,
    programs,
  };
}

export function getDemoSeatingSummaryMap(): Record<string, StudentSeatingSummary> {
  const students = getDemoStudents();
  const halls = getDemoExamHalls();
  const map: Record<string, StudentSeatingSummary> = {};
  students.forEach((st, idx) => {
    const hall = halls[idx % halls.length];
    const benchNumber = Math.floor(idx / (halls.length * 2)) + 1;
    const seatNumber = (idx % 2) + 1;
    map[st.id] = {
      hallId: hall.id,
      hallName: hall.name,
      benchNumber,
      seatNumber,
      shift: st.shift || "Shift 1",
    };
  });
  return map;
}

export function getDemoDailySeatingMap(): Record<string, Record<number, StudentSeatingSummary>> {
  const students = getDemoStudents();
  const halls = getDemoExamHalls();
  const dailyMap: Record<string, Record<number, StudentSeatingSummary>> = {};
  for (let dayNum = 1; dayNum <= 5; dayNum++) {
    students.forEach((st, idx) => {
      if (!dailyMap[st.id]) dailyMap[st.id] = {};
      const rotatedIdx = (idx + dayNum * 2) % students.length;
      const hall = halls[(idx + dayNum - 1) % halls.length];
      const benchNumber = (Math.floor(rotatedIdx / (halls.length * 2)) % 6) + 1;
      const seatNumber = ((idx + dayNum) % 2) + 1;
      dailyMap[st.id][dayNum] = {
        dayNum,
        hallId: hall.id,
        hallName: hall.name,
        benchNumber,
        seatNumber,
        shift: st.shift || "Shift 1",
      };
    });
  }
  return dailyMap;
}

export function isDemoSandboxActive(): boolean {
  try {
    return localStorage.getItem(DEMO_MADRASA_ACTIVE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setDemoSandboxActive(active: boolean) {
  try {
    if (active) localStorage.setItem(DEMO_MADRASA_ACTIVE_KEY, "1");
    else localStorage.removeItem(DEMO_MADRASA_ACTIVE_KEY);
  } catch {}
}

export function isDemoOnboardingDismissed(): boolean {
  try {
    return localStorage.getItem(DEMO_SETUP_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function setDemoOnboardingDismissed(val: boolean) {
  try {
    if (val) localStorage.setItem(DEMO_SETUP_DISMISSED_KEY, "1");
    else localStorage.removeItem(DEMO_SETUP_DISMISSED_KEY);
  } catch {}
}

export function getDemoOptedOut(): boolean {
  try {
    return localStorage.getItem(DEMO_MADRASA_OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

export function setDemoOptedOut(val: boolean) {
  try {
    if (val) localStorage.setItem(DEMO_MADRASA_OPT_OUT_KEY, "1");
    else localStorage.removeItem(DEMO_MADRASA_OPT_OUT_KEY);
  } catch {}
}

export function getDemoFeePayments(defaultCollectorName = "ഉസ്താദ് അബ്ദുള്ള ഫൈസി", defaultCollectorId = "demo-usthad-1"): FeePaymentRecord[] {
  return [
    {
      id: "demo-pay-1",
      studentId: "demo-stu-1",
      studentName: "മുഹമ്മദ് മിഷാൽ പി.കെ",
      classLevel: "Class 1",
      division: "A",
      feeRuleId: "fee_monthly",
      feeTitle: "മാസാന്ത വരിസംഖ്യ (Monthly Tuition)",
      totalAmount: 150,
      paidAmount: 150,
      balanceAmount: 0,
      status: "paid",
      paymentMode: "cash",
      collectedById: defaultCollectorId,
      collectedByName: defaultCollectorName,
      collectedRole: "class_usthad",
      receiptNo: "REC-104201",
      date: new Date(Date.now() - 3 * 86400000).toISOString(),
      notes: "എല്ലാ മാസവും കൃത്യം",
    },
    {
      id: "demo-pay-2",
      studentId: "demo-stu-1",
      studentName: "മുഹമ്മദ് മിഷാൽ പി.കെ",
      classLevel: "Class 1",
      division: "A",
      feeRuleId: "fee_exam",
      feeTitle: "പരീക്ഷാ ഫീസ് (Exam Fee)",
      totalAmount: 100,
      paidAmount: 100,
      balanceAmount: 0,
      status: "paid",
      paymentMode: "upi",
      collectedById: defaultCollectorId,
      collectedByName: defaultCollectorName,
      collectedRole: "class_usthad",
      receiptNo: "REC-104202",
      date: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
    {
      id: "demo-pay-3",
      studentId: "demo-stu-2",
      studentName: "ഫാത്തിമ ഹിബ എം",
      classLevel: "Class 1",
      division: "A",
      feeRuleId: "fee_monthly",
      feeTitle: "മാസാന്ത വരിസംഖ്യ (Monthly Tuition)",
      totalAmount: 150,
      paidAmount: 100,
      balanceAmount: 50,
      status: "partial",
      paymentMode: "cash",
      collectedById: defaultCollectorId,
      collectedByName: defaultCollectorName,
      collectedRole: "class_usthad",
      receiptNo: "REC-104203",
      date: new Date(Date.now() - 86400000).toISOString(),
      notes: "ബാക്കി 50 അടുത്ത ആഴ്ച",
    },
    {
      id: "demo-pay-4",
      studentId: "demo-stu-1",
      studentName: "മുഹമ്മദ് മിഷാൽ പി.കെ",
      classLevel: "Class 1",
      division: "A",
      feeRuleId: "fee_books",
      feeTitle: "പുസ്തകത്തിന്റെ പൈസ",
      totalAmount: 250,
      paidAmount: 250,
      balanceAmount: 0,
      status: "paid",
      paymentMode: "cash",
      collectedById: defaultCollectorId,
      collectedByName: defaultCollectorName,
      collectedRole: "class_usthad",
      receiptNo: "REC-104204",
      date: new Date().toISOString(),
    },
    {
      id: "demo-pay-5",
      studentId: "demo-stu-2",
      studentName: "ഫാത്തിമ ഹിബ എം",
      classLevel: "Class 1",
      division: "A",
      feeRuleId: "fee_sksbv",
      feeTitle: "SKSBV സമാജ ഫണ്ട്",
      totalAmount: 50,
      paidAmount: 50,
      balanceAmount: 0,
      status: "paid",
      paymentMode: "upi",
      collectedById: defaultCollectorId,
      collectedByName: defaultCollectorName,
      collectedRole: "class_usthad",
      receiptNo: "REC-104205",
      date: new Date().toISOString(),
    },
    {
      id: "demo-pay-6",
      studentId: "demo-stu-3",
      studentName: "അഹമ്മദ് ഷഹാൻ കെ",
      classLevel: "Class 1",
      division: "A",
      feeRuleId: "hadiya_general",
      feeTitle: "ഉസ്താദ് ഹദിയ (Open Hadiya / Guruthipooja)",
      totalAmount: 200,
      paidAmount: 200,
      balanceAmount: 0,
      status: "paid",
      paymentMode: "cash",
      collectedById: defaultCollectorId,
      collectedByName: defaultCollectorName,
      collectedRole: "class_usthad",
      receiptNo: "REC-104206",
      date: new Date().toISOString(),
      isHadiya: true,
      hadiyaRecipient: defaultCollectorName,
    },
    {
      id: "demo-pay-7",
      studentId: "demo-stu-5",
      studentName: "മുഹമ്മദ് റയ്യാൻ വി",
      classLevel: "Class 1",
      division: "B",
      feeRuleId: "fee_monthly",
      feeTitle: "മാസാന്ത വരിസംഖ്യ (Monthly Tuition)",
      totalAmount: 150,
      paidAmount: 150,
      balanceAmount: 0,
      status: "paid",
      paymentMode: "cash",
      collectedById: defaultCollectorId,
      collectedByName: defaultCollectorName,
      collectedRole: "class_usthad",
      receiptNo: "REC-104207",
      tenderedAmount: 1000,
      date: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: "demo-pay-8",
      studentId: "demo-stu-5",
      studentName: "മുഹമ്മദ് റയ്യാൻ വി",
      classLevel: "Class 1",
      division: "B",
      feeRuleId: "fee_exam",
      feeTitle: "പരീക്ഷാ ഫീസ് (Exam Fee)",
      totalAmount: 100,
      paidAmount: 100,
      balanceAmount: 0,
      status: "paid",
      paymentMode: "cash",
      collectedById: defaultCollectorId,
      collectedByName: defaultCollectorName,
      collectedRole: "class_usthad",
      receiptNo: "REC-104207",
      tenderedAmount: 1000,
      date: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: "demo-pay-9",
      studentId: "demo-stu-5",
      studentName: "മുഹമ്മദ് റയ്യാൻ വി",
      classLevel: "Class 1",
      division: "B",
      feeRuleId: "fee_books",
      feeTitle: "പുസ്തകത്തിന്റെ പൈസ",
      totalAmount: 250,
      paidAmount: 250,
      balanceAmount: 0,
      status: "paid",
      paymentMode: "cash",
      collectedById: defaultCollectorId,
      collectedByName: defaultCollectorName,
      collectedRole: "class_usthad",
      receiptNo: "REC-104207",
      tenderedAmount: 1000,
      date: new Date(Date.now() - 86400000).toISOString(),
      notes: "1000 രൂപ തന്നു, ബാക്കി പിന്നെ നൽകാൻ രേഖപ്പെടുത്തി",
    },
  ];
}

export function getDemoFeeRules(): FeeRule[] {
  const year = getDynamicAcademicYear();
  return [
    ...DEFAULT_FEE_RULES.map((r) => {
      if (r.id === "fee_exam") {
        return {
          ...r,
          academicYear: year,
          applicableClasses: ["All"],
          classAmounts: {
            "Class 1": 100,
            "Class 2": 100,
            "Class 3": 120,
            "Class 4": 150,
            "Class 5": 150,
          },
        };
      }
      return { ...r, academicYear: year };
    }),
    {
      id: "fee_demo_class1_notebook",
      title: "ക്ലാസ്സ് 1 സ്പെഷ്യൽ നോട്ട്ബുക്ക്",
      amount: 40,
      scope: "per_student",
      academicYear: year,
      mandatoryForExam: false,
      withholdOnPending: false,
      applicableClasses: ["Class 1"],
      createdByUsthadId: "demo-usthad-1",
      createdByName: "ഉസ്താദ് അബ്ദുള്ള ഫൈസി",
    },
    {
      id: "fee_demo_class3_guide",
      title: "ക്ലാസ്സ് 3 തജ്‌വീദ് വർക്ക്ബുക്ക്",
      amount: 60,
      scope: "per_student",
      academicYear: year,
      mandatoryForExam: false,
      withholdOnPending: false,
      applicableClasses: ["Class 3"],
      createdByUsthadId: "demo-usthad-3",
      createdByName: "ഉസ്താദ് മുഹമ്മദ് അഷ്റഫ് ഹുദവി",
    },
  ];
}

export function getDemoFeeRefunds(
  defaultCollectorName = "ഉസ്താദ് അബ്ദുള്ള ഫൈസി",
  defaultCollectorId = "demo-usthad-1"
): FeeRefundRecord[] {
  return [
    {
      id: "demo-ref-1",
      studentId: "demo-stu-5",
      studentName: "മുഹമ്മദ് റയ്യാൻ വി",
      classLevel: "Class 1",
      division: "B",
      receiptNo: "REC-104207",
      tenderedAmount: 1000,
      appliedAmount: 500,
      changeOwed: 500,
      changeReturned: 300,
      status: "partial",
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      createdById: defaultCollectorId,
      createdByName: defaultCollectorName,
      events: [
        {
          id: "demo-rfev-1",
          amount: 300,
          date: new Date(Date.now() - 43200000).toISOString(),
          mode: "cash",
          handledById: defaultCollectorId,
          handledByName: defaultCollectorName,
          notes: "ആദ്യം ₹300 തിരിച്ചു നൽകി, ബാക്കി ₹200 നൽകാനുണ്ട്",
        },
      ],
    },
  ];
}

function getActiveDemoTimetableId(): string {
  try {
    return localStorage.getItem("madrasa_active_timetable_id") || "default";
  } catch {
    return "default";
  }
}

function readLiveDemoStudents(): Student[] {
  try {
    const raw = localStorage.getItem(HUB_KEYS.STUDENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return getDemoStudents();
}

function readLiveDemoUsthads(): CentralUsthad[] {
  try {
    const loaded = loadCentralUsthads(DEMO_MADRASA_PROFILE.madrasaRegNo);
    if (loaded.length > 0) return loaded;
  } catch {}
  return getDemoUsthads();
}

function readLiveDemoClassDivisionsMap(): Record<string, ClassDivisionEntry[]> {
  try {
    const raw = localStorage.getItem(HUB_KEYS.CLASS_DIVISIONS_MAP);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) return parsed;
    }
  } catch {}
  return getDemoClassDivisionsMap();
}

function readLiveDemoClassTimetables(): Record<string, any[]> {
  try {
    const raw = localStorage.getItem("madrasa_exam_timetable");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) return parsed;
    }
  } catch {}
  return getDemoClassTimetables();
}

export function readLiveDemoResults(): MadrasaExamResult {
  const regNo = DEMO_MADRASA_PROFILE.madrasaRegNo;
  const activeTt = getActiveDemoTimetableId();
  const candidates = [
    `madrasa_exam_results_store_${regNo}_${activeTt}`,
    `madrasa_exam_results_store_${regNo}`,
    "madrasa_exam_results_store_m-default",
    "madrasa_exam_results_store",
  ];
  for (const key of candidates) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as MadrasaExamResult;
        if (parsed && typeof parsed === "object" && Object.keys(parsed.classes || {}).length > 0) {
          return {
            ...parsed,
            settings: parsed.settings || DEFAULT_EXAM_SETTINGS,
            classSubmissions: parsed.classSubmissions || {},
          };
        }
      }
    } catch {}
  }
  return getDemoExamResults();
}

export function writeLiveDemoResults(next: MadrasaExamResult): void {
  const regNo = DEMO_MADRASA_PROFILE.madrasaRegNo;
  const activeTt = next.timetableId || getActiveDemoTimetableId();
  const payload: MadrasaExamResult = {
    ...next,
    madrasaId: regNo,
    timetableId: activeTt,
    updatedAt: new Date().toISOString(),
  };
  try {
    const serialized = JSON.stringify(payload);
    localStorage.setItem(`madrasa_exam_results_store_${regNo}_${activeTt}`, serialized);
    localStorage.setItem(`madrasa_exam_results_store_${regNo}`, serialized);
    localStorage.setItem("madrasa_exam_results_store_m-default", serialized);
  } catch {}
}

export function readLiveDemoTarbiyahCyclesList(): TarbiyahCycle[] {
  const regNo = DEMO_MADRASA_PROFILE.madrasaRegNo;
  const store = loadTarbiyahV2Store(regNo);
  if (store.cycles.length > 0) return store.cycles;
  return getDemoTarbiyahCyclesList();
}

export function readLiveDemoTarbiyah(): TarbiyahCycle {
  const regNo = DEMO_MADRASA_PROFILE.madrasaRegNo;
  const store = loadTarbiyahV2Store(regNo);
  const list = store.cycles.length > 0 ? store.cycles : getDemoTarbiyahCyclesList();
  if (store.activeCycleId) {
    const matched = list.find((c) => c.id === store.activeCycleId);
    if (matched) return matched;
  }
  return list[list.length - 1] || getDemoTarbiyahCycle();
}

export function writeLiveDemoTarbiyah(cycle: TarbiyahCycle): void {
  const regNo = DEMO_MADRASA_PROFILE.madrasaRegNo;
  const store = loadTarbiyahV2Store(regNo);
  const baseList = store.cycles.length > 0 ? [...store.cycles] : getDemoTarbiyahCyclesList();
  const payload: TarbiyahCycle = {
    ...cycle,
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
  };
  const idx = baseList.findIndex((c) => c.id === payload.id);
  if (idx !== -1) {
    baseList[idx] = payload;
  } else {
    baseList.push(payload);
  }
  saveTarbiyahV2StoreLocally(regNo, {
    schemaVersion: 2,
    activeCycleId: store.activeCycleId || payload.id,
    cycles: baseList,
    deletedIds: store.deletedIds,
    updatedAt: payload.updatedAt || new Date().toISOString(),
  });
}

function readLiveDemoFeeRules(): FeeRule[] {
  try {
    const raw = localStorage.getItem(`madrasa_fee_rules_${DEMO_MADRASA_PROFILE.madrasaRegNo}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return getDemoFeeRules();
}

function writeLiveDemoFeeRules(rules: FeeRule[]): void {
  try {
    localStorage.setItem(`madrasa_fee_rules_${DEMO_MADRASA_PROFILE.madrasaRegNo}`, JSON.stringify(rules));
  } catch {}
}

function readLiveDemoFeePayments(): FeePaymentRecord[] {
  try {
    const raw = localStorage.getItem(`madrasa_fee_payments_${DEMO_MADRASA_PROFILE.madrasaRegNo}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return getDemoFeePayments();
}

function writeLiveDemoFeePayments(payments: FeePaymentRecord[]): void {
  try {
    localStorage.setItem(`madrasa_fee_payments_${DEMO_MADRASA_PROFILE.madrasaRegNo}`, JSON.stringify(payments));
  } catch {}
}

function readLiveDemoFeeRefunds(): FeeRefundRecord[] {
  try {
    const raw = localStorage.getItem(`madrasa_fee_refunds_${DEMO_MADRASA_PROFILE.madrasaRegNo}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return getDemoFeeRefunds();
}

function writeLiveDemoFeeRefunds(refunds: FeeRefundRecord[]): void {
  try {
    localStorage.setItem(`madrasa_fee_refunds_${DEMO_MADRASA_PROFILE.madrasaRegNo}`, JSON.stringify(refunds));
  } catch {}
}

function readLiveDemoMeeladSnapshot() {
  try {
    const storedWorkspace = collectStoredMeeladSnapshot();
    if (storedWorkspace && (storedWorkspace.programs?.length > 0 || storedWorkspace.teams?.length > 0)) {
      return storedWorkspace;
    }
    const raw = localStorage.getItem("madrasa_meelad_fest_v1");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && Array.isArray(parsed.programs)) {
        return parsed;
      }
    }
  } catch {}
  return getDemoMeeladSnapshot();
}

function readLiveDemoSeatingSummaryMap(): Record<string, StudentSeatingSummary> {
  try {
    const raw = localStorage.getItem("madrasa_seating_results");
    if (raw) {
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
      const map: Record<string, StudentSeatingSummary> = {};
      list.forEach((shiftRes: any) => {
        (shiftRes?.allocations || []).forEach((alloc: any) => {
          (alloc?.benches || []).forEach((bench: any[], bIdx: number) => {
            (bench || []).forEach((seat: any, sIdx: number) => {
              if (seat?.studentId) {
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
      if (Object.keys(map).length > 0) return map;
    }
  } catch {}
  return getDemoSeatingSummaryMap();
}

function readLiveDemoDailySeatingMap(): Record<string, Record<number, StudentSeatingSummary>> {
  try {
    const raw = localStorage.getItem("madrasa_batch_seating_results");
    if (raw) {
      const parsed = JSON.parse(raw);
      const map = buildDailySeatingSummaryMap(parsed);
      if (Object.keys(map).length > 0) return map;
    }
  } catch {}
  return getDemoDailySeatingMap();
}

function readLiveDemoSeatingPublishAndMode(): {
  seatingPublished: boolean;
  timetablePublished: boolean;
  seatingMode: "fixed" | "daily_shuffle";
} {
  try {
    const sp = localStorage.getItem("madrasa_seating_published");
    const tp = localStorage.getItem("madrasa_timetable_published");
    const sm = localStorage.getItem("madrasa_seating_mode");
    return {
      seatingPublished: sp === null ? true : sp === "true",
      timetablePublished: tp === null ? true : tp === "true",
      seatingMode: sm === "fixed" ? "fixed" : "daily_shuffle",
    };
  } catch {
    return { seatingPublished: true, timetablePublished: true, seatingMode: "daily_shuffle" };
  }
}

/**
 * Seeds & non-destructively backfills Tarbiyah, Result (with active timetable key),
 * Meelad, Fees, and Demo Usthad permissions without wiping user's live demo edits.
 */
export function seedDemoRelatedStores() {
  try {
    const regNo = DEMO_MADRASA_PROFILE.madrasaRegNo;
    const canonicalReg = regNo.replace(/\s+/g, "_").toLowerCase();
    const activeTt = getActiveDemoTimetableId();
    const resKeyPrimary = `madrasa_exam_results_store_${regNo}_${activeTt}`;
    const resKeyLegacy = `madrasa_exam_results_store_${regNo}`;
    const hasSchemaV3 = localStorage.getItem(DEMO_SCHEMA_VERSION_KEY) === "1";

    // 1. Results store (Primary timetable key + Legacy fallback key)
    const demoRes = getDemoExamResults();
    const rawPrimary = localStorage.getItem(resKeyPrimary);
    const rawLegacy = localStorage.getItem(resKeyLegacy);
    const chosenRaw = rawPrimary || rawLegacy;
    if (!chosenRaw) {
      writeLiveDemoResults(demoRes);
    } else {
      try {
        const parsed = JSON.parse(chosenRaw) as MadrasaExamResult;
        const hasClasses = parsed && Object.keys(parsed.classes || {}).length > 0;
        if (!hasClasses) {
          writeLiveDemoResults(demoRes);
        } else {
          let dirty = !rawPrimary || !rawLegacy;
          if (!parsed.timetableId) {
            parsed.timetableId = activeTt;
            dirty = true;
          }
          if (!hasSchemaV3 && parsed.classSubmissions === undefined) {
            parsed.classSubmissions = demoRes.classSubmissions || {};
            dirty = true;
          }
          if (!parsed.resultsByTerm) {
            parsed.resultsByTerm = demoRes.resultsByTerm;
            dirty = true;
          }
          if (dirty) writeLiveDemoResults(parsed);
        }
      } catch {
        writeLiveDemoResults(demoRes);
      }
    }

    // 2. Tarbiyah v2 multi-cycle store (Cycle 1 published report + Cycle 2 active parent window)
    const existingStore = loadTarbiyahV2Store(regNo);
    if (existingStore.cycles.length === 0) {
      const demoCycles = getDemoTarbiyahCyclesList();
      saveTarbiyahV2StoreLocally(regNo, {
        schemaVersion: 2,
        activeCycleId: demoCycles[1]?.id || demoCycles[0]?.id || null,
        cycles: demoCycles,
        deletedIds: [],
        updatedAt: new Date().toISOString(),
      });
    }

    // 3. Fee Rules, Payments, Refunds
    const feeRulesKey = `madrasa_fee_rules_${regNo}`;
    const demoFeeRules = getDemoFeeRules();
    const rawRules = localStorage.getItem(feeRulesKey);
    if (!rawRules) {
      writeLiveDemoFeeRules(demoFeeRules);
    } else if (!hasSchemaV3) {
      try {
        const parsedRules = JSON.parse(rawRules) as FeeRule[];
        if (Array.isArray(parsedRules)) {
          let rulesDirty = false;
          const byId = new Map(parsedRules.map((r) => [r.id, r]));
          demoFeeRules.forEach((dr) => {
            const existing = byId.get(dr.id);
            if (!existing) {
              parsedRules.push(dr);
              rulesDirty = true;
            } else if (dr.id === "fee_exam" && !existing.classAmounts && dr.classAmounts) {
              existing.classAmounts = dr.classAmounts;
              rulesDirty = true;
            }
          });
          if (rulesDirty) writeLiveDemoFeeRules(parsedRules);
        }
      } catch {
        writeLiveDemoFeeRules(demoFeeRules);
      }
    }

    const feePaysKey = `madrasa_fee_payments_${regNo}`;
    if (!localStorage.getItem(feePaysKey)) {
      writeLiveDemoFeePayments(getDemoFeePayments());
    }

    const feeRefundsKey = `madrasa_fee_refunds_${regNo}`;
    if (!localStorage.getItem(feeRefundsKey)) {
      writeLiveDemoFeeRefunds(getDemoFeeRefunds());
    }

    // 4. Demo Usthads permission backfill (without overwriting modified flags)
    if (!hasSchemaV3) {
      const storedUsthads = loadCentralUsthads(regNo);
      if (storedUsthads.length > 0) {
        const demoDefaultsById = new Map(getDemoUsthads().map((u) => [u.id, u]));
        let uDirty = false;
        const upgraded = storedUsthads.map((u) => {
          const def = demoDefaultsById.get(u.id);
          const p = u.permissions || {};
          const needsBackfill =
            p.canEditWorkingDays === undefined ||
            p.canUnlockParentEntry === undefined ||
            p.canPrintClassReports === undefined;
          if (!needsBackfill) return u;
          uDirty = true;
          return {
            ...u,
            permissions: {
              ...DEFAULT_USTHAD_PERMISSIONS,
              ...(def?.permissions || {}),
              ...p,
            },
          };
        });
        if (uDirty) saveCentralUsthads(upgraded, regNo);
      }
    }

    if (!localStorage.getItem("madrasa_meelad_fest_v1")) {
      const snap = getDemoMeeladSnapshot();
      localStorage.setItem("madrasa_meelad_fest_v1", JSON.stringify(snap));
    }

    if (!localStorage.getItem(HUB_KEYS.CLASS_DIVISIONS_MAP)) {
      localStorage.setItem(HUB_KEYS.CLASS_DIVISIONS_MAP, JSON.stringify(getDemoClassDivisionsMap()));
    }

    localStorage.setItem(DEMO_SCHEMA_VERSION_KEY, "1");
  } catch {}
}

export function clearDemoRelatedStores() {
  try {
    const regNo = DEMO_MADRASA_PROFILE.madrasaRegNo;
    const canonicalId = regNo.replace(/\s+/g, "_").toLowerCase();
    localStorage.removeItem(`madrasa_exam_results_store_${regNo}_default`);
    localStorage.removeItem(`madrasa_exam_results_store_${regNo}`);
    localStorage.removeItem("madrasa_exam_results_store_m-default");
    localStorage.removeItem("madrasa_exam_results_store");
    localStorage.removeItem(getTarbiyahV2StorageKey(regNo));
    localStorage.removeItem(`madrasa_tarbiyah_${regNo}`);
    localStorage.removeItem(`madrasa_tarbiyah_${canonicalId}`);
    localStorage.removeItem("madrasa_tarbiyah_default");
    localStorage.removeItem(`tarbiyah_cycles_list_${canonicalId}`);
    localStorage.removeItem(`tarbiyah_active_num_${canonicalId}`);
    for (let i = 1; i <= 12; i++) {
      localStorage.removeItem(`madrasa_tarbiyah_${canonicalId}_cycle_${i}`);
    }
    localStorage.removeItem(`madrasa_fee_rules_${regNo}`);
    localStorage.removeItem(`madrasa_fee_payments_${regNo}`);
    localStorage.removeItem(`madrasa_fee_refunds_${regNo}`);
    localStorage.removeItem("madrasa_meelad_fest_v1");
    localStorage.removeItem(DEMO_SCHEMA_VERSION_KEY);
  } catch {}
}

/**
 * Applies Usthad Portal patches directly into the shared DEMO-4092 localStorage stores
 * so Sadar Hub, ResultManager, TarbiyahManager, FeeHadiyaManager, UsthadPortal, and ParentPortal
 * stay live-synced across Demo mode.
 */
export function applyDemoUsthadSyncPatch(
  usthad: CentralUsthad,
  kind: UsthadSyncPatch["kind"],
  payload: any,
  classKey?: string
): { success: boolean; error?: string; state?: UsthadPortalScopedState } {
  const targetCls = normalizeHubClass(classKey || usthad.classLevel);
  const nowIso = new Date().toISOString();
  const regNo = DEMO_MADRASA_PROFILE.madrasaRegNo;

  let currentRes = readLiveDemoResults();
  const activeStoredTerm = (() => {
    try {
      const t = localStorage.getItem("madrasa_active_exam_term");
      if (t === "quarterly" || t === "half_yearly" || t === "annual" || t === "model") return t;
    } catch {}
    return currentRes.term || "quarterly";
  })();
  const patchTerm: ExamTermType =
    payload?.term === "quarterly" || payload?.term === "half_yearly" || payload?.term === "annual" || payload?.term === "model"
      ? payload.term
      : activeStoredTerm;

  const currentByTerm = { ...(currentRes.resultsByTerm || {}) };
  if (!currentByTerm[currentRes.term || "quarterly"]) {
    currentByTerm[currentRes.term || "quarterly"] = {
      examTitle: currentRes.examTitle,
      classes: currentRes.classes || {},
      classSubmissions: currentRes.classSubmissions || {},
      updatedAt: currentRes.updatedAt || nowIso,
    };
  }
  const termSnap = currentByTerm[patchTerm] || {
    examTitle: currentRes.examTitle,
    classes: patchTerm === (currentRes.term || "quarterly") ? (currentRes.classes || {}) : {},
    classSubmissions: patchTerm === (currentRes.term || "quarterly") ? (currentRes.classSubmissions || {}) : {},
    updatedAt: nowIso,
  };

  const classLock = termSnap.classSubmissions?.[targetCls] || (patchTerm === currentRes.term ? currentRes.classSubmissions?.[targetCls] : undefined);
  const isClassLocked = classLock?.status === "submitted_locked";

  const writeGuardedKinds: UsthadSyncPatch["kind"][] = [
    "result_class_save",
    "working_days_update",
    "result_withhold_update",
    "tarbiyah_class_save",
  ];
  if (isClassLocked && writeGuardedKinds.includes(kind)) {
    return {
      success: false,
      error: "ഈ ക്ലാസ് സദറിന് സബ്മിറ്റ് ചെയ്ത് ലോക്ക് ചെയ്തിരിക്കുന്നു. മാറ്റങ്ങൾ വരുത്താൻ സദർ ഉസ്താദിന്റെ അൺലോക്ക് ആവശ്യമാണ്.",
    };
  }

  if (kind === "students_upsert" && Array.isArray(payload?.students)) {
    const existingStudents = readLiveDemoStudents();
    const merged = mergeMasterStudents(existingStudents, payload.students, getDeletedTombstones());
    try {
      localStorage.setItem(HUB_KEYS.STUDENTS, JSON.stringify(merged));
    } catch {}
    dispatchHubSyncEvent("usthad_portal", "students_updated");
  } else if (kind === "parent_pin_reset" && payload?.studentId && payload?.customPin) {
    const existingStudents = readLiveDemoStudents();
    const nextStudents = existingStudents.map((s) =>
      s.id === payload.studentId
        ? { ...s, customPin: String(payload.customPin).trim(), accessPin: String(payload.customPin).trim(), updatedAt: nowIso }
        : s
    );
    try {
      localStorage.setItem(HUB_KEYS.STUDENTS, JSON.stringify(nextStudents));
    } catch {}
    dispatchHubSyncEvent("usthad_portal", "students_updated");
  } else if (kind === "result_class_save" && Array.isArray(payload?.entries)) {
    const incomingEntries = payload.entries as StudentResultEntry[];
    const existingList = [...(termSnap.classes?.[targetCls] || [])];
    const incomingIds = new Set(incomingEntries.map((e) => e.studentId));
    const mergedList = [
      ...existingList.filter((e) => !incomingIds.has(e.studentId)),
      ...incomingEntries,
    ];
    currentByTerm[patchTerm] = {
      ...termSnap,
      classes: { ...(termSnap.classes || {}), [targetCls]: mergedList },
      updatedAt: nowIso,
    };
    currentRes = {
      ...currentRes,
      classes: patchTerm === (currentRes.term || "quarterly")
        ? { ...(currentRes.classes || {}), [targetCls]: mergedList }
        : currentRes.classes,
      resultsByTerm: currentByTerm,
      updatedAt: nowIso,
    };
    writeLiveDemoResults(currentRes);
    dispatchHubSyncEvent("usthad_portal", "results_updated");
  } else if (kind === "working_days_update" && payload?.totalWorkingDays) {
    if (usthad.permissions?.canEditWorkingDays === false) {
      return { success: false, error: "വർക്കിംഗ് ഡേയ്സ് തിരുത്താൻ സദർ ഉസ്താദിന്റെ അനുമതിയില്ല." };
    }
    const days = Math.round(Number(payload.totalWorkingDays));
    if (days > 0) {
      const existingCls = [...(termSnap.classes?.[targetCls] || [])];
      const nextCls = existingCls.map((entry) => ({
        ...entry,
        totalWorkingDays: days,
        attendance: typeof entry.daysPresent === "number" ? `${entry.daysPresent} / ${days}` : entry.attendance,
        updatedAt: nowIso,
      }));
      currentByTerm[patchTerm] = {
        ...termSnap,
        classes: { ...(termSnap.classes || {}), [targetCls]: nextCls },
        updatedAt: nowIso,
      };
      currentRes = {
        ...currentRes,
        settings: {
          ...(currentRes.settings || DEFAULT_EXAM_SETTINGS),
          classWorkingDays: {
            ...(currentRes.settings?.classWorkingDays || {}),
            [targetCls]: days,
          },
        },
        classes: patchTerm === (currentRes.term || "quarterly")
          ? { ...(currentRes.classes || {}), [targetCls]: nextCls }
          : currentRes.classes,
        resultsByTerm: currentByTerm,
        updatedAt: nowIso,
      };
      writeLiveDemoResults(currentRes);
      dispatchHubSyncEvent("usthad_portal", "results_updated");
    }
  } else if (kind === "result_withhold_update" && Array.isArray(payload?.updates)) {
    const updMap = new Map<string, any>(payload.updates.map((u: any) => [u.studentId, u]));
    const nextCls = (termSnap.classes?.[targetCls] || []).map((entry) => {
      const u = updMap.get(entry.studentId);
      if (!u) return entry;
      return {
        ...entry,
        status: u.status,
        withheldReason: u.status === "withheld" ? u.withheldReason : undefined,
        updatedAt: nowIso,
      };
    });
    currentByTerm[patchTerm] = {
      ...termSnap,
      classes: { ...(termSnap.classes || {}), [targetCls]: nextCls },
      updatedAt: nowIso,
    };
    currentRes = {
      ...currentRes,
      classes: patchTerm === (currentRes.term || "quarterly")
        ? { ...(currentRes.classes || {}), [targetCls]: nextCls }
        : currentRes.classes,
      resultsByTerm: currentByTerm,
      updatedAt: nowIso,
    };
    writeLiveDemoResults(currentRes);
    dispatchHubSyncEvent("usthad_portal", "results_updated");
  } else if (kind === "class_submit_lock") {
    const lockObj: ClassSubmissionLock = payload?.lock || {
      classLevel: targetCls,
      status: "submitted_locked",
      submittedAt: nowIso,
      submittedByUsthadId: usthad.id,
      submittedByName: usthad.name,
      note: payload?.note,
    };
    currentByTerm[patchTerm] = {
      ...termSnap,
      classSubmissions: { ...(termSnap.classSubmissions || {}), [targetCls]: lockObj },
      updatedAt: nowIso,
    };
    currentRes = {
      ...currentRes,
      classSubmissions: patchTerm === (currentRes.term || "quarterly")
        ? { ...(currentRes.classSubmissions || {}), [targetCls]: lockObj }
        : currentRes.classSubmissions,
      resultsByTerm: currentByTerm,
      updatedAt: nowIso,
    };
    writeLiveDemoResults(currentRes);
    dispatchHubSyncEvent("usthad_portal", "results_updated");
  } else if (kind === "result_term_transfer") {
    const sourceTerm = (payload?.sourceTerm || "quarterly") as ExamTermType;
    const targetTerm = (payload?.targetTerm || "half_yearly") as ExamTermType;
    const mode = payload?.mode === "copy" ? "copy" : "move";
    if (!sourceTerm || !targetTerm || sourceTerm === targetTerm) {
      return { success: false, error: "വ്യത്യസ്തമായ സോഴ്‌സും ടാർഗെറ്റ് ടേമും തിരഞ്ഞെടുക്കുക." };
    }
    const srcSnap = currentByTerm[sourceTerm] || { examTitle: currentRes.examTitle, classes: {}, classSubmissions: {} };
    const tgtSnap = currentByTerm[targetTerm] || { examTitle: currentRes.examTitle, classes: {}, classSubmissions: {} };
    if (tgtSnap.classSubmissions?.[targetCls]?.status === "submitted_locked") {
      return { success: false, error: "ലക്ഷ്യ ടേമിലെ ക്ലാസ് ലോക്ക് ചെയ്തിരിക്കുന്നതിനാൽ മാറ്റാനാകില്ല." };
    }
    if (mode === "move" && srcSnap.classSubmissions?.[targetCls]?.status === "submitted_locked") {
      return { success: false, error: "സോഴ്‌സ് ടേമിലെ ക്ലാസ് ലോക്ക് ചെയ്തിരിക്കുന്നതിനാൽ നീക്കം ചെയ്യാനാകില്ല (കോപ്പി മാത്രം ഉപയോഗിക്കാം)." };
    }
    const srcEntries = [...(srcSnap.classes?.[targetCls] || [])];
    const scopedSrc = srcEntries.filter(
      (e) => isCohortInUsthadScope(usthad, targetCls, e.division || "A")
    );
    const tgtExisting = [...(tgtSnap.classes?.[targetCls] || [])];
    const tgtMap = new Map<string, StudentResultEntry>(tgtExisting.map((e) => [e.studentId, e]));
    scopedSrc.forEach((e) => {
      tgtMap.set(e.studentId, { ...e, updatedAt: nowIso });
    });
    currentByTerm[targetTerm] = {
      ...tgtSnap,
      classes: { ...(tgtSnap.classes || {}), [targetCls]: Array.from(tgtMap.values()) },
      updatedAt: nowIso,
    };
    if (mode === "move") {
      const movedIds = new Set(scopedSrc.map((e) => e.studentId));
      const remainingSrc = srcEntries
        .filter((e) => !movedIds.has(e.studentId) || e.status === "withheld")
        .map((e) =>
          movedIds.has(e.studentId)
            ? {
                ...e,
                subjectMarks: {},
                subjectSubMarks: undefined,
                subjectComponentMarks: undefined,
                absentSubjects: [],
                totalMarks: 0,
                percentage: 0,
                overallResult: undefined,
                failedSubjects: [],
                updatedAt: nowIso,
              }
            : e
        );
      currentByTerm[sourceTerm] = {
        ...srcSnap,
        classes: { ...(srcSnap.classes || {}), [targetCls]: remainingSrc },
        updatedAt: nowIso,
      };
    }
    const curT = currentRes.term || "quarterly";
    currentRes = {
      ...currentRes,
      classes: currentByTerm[curT]?.classes || currentRes.classes,
      resultsByTerm: currentByTerm,
      updatedAt: nowIso,
    };
    writeLiveDemoResults(currentRes);
    dispatchHubSyncEvent("usthad_portal", "results_updated");
  } else if (kind === "tarbiyah_class_save" && payload?.records) {
    const allCycles = readLiveDemoTarbiyahCyclesList();
    const tarCycle =
      (payload.cycleId ? allCycles.find((c) => c.id === payload.cycleId) : null) ||
      readLiveDemoTarbiyah();
    const existingClsRecs = tarCycle.records?.[targetCls] || {};
    const nextClsRecs: Record<string, StudentTarbiyahRecord> = { ...existingClsRecs };
    Object.entries(payload.records as Record<string, StudentTarbiyahRecord>).forEach(([sid, rec]) => {
      const prev = existingClsRecs[sid];
      const mergedRec: StudentTarbiyahRecord = {
        ...(prev || rec),
        ...rec,
        parentScores: prev?.parentScores || rec.parentScores || {},
        parentBonusScores: prev?.parentBonusScores || rec.parentBonusScores,
        parentVerified: prev?.parentVerified ?? rec.parentVerified ?? false,
        parentEvaluatedAt: prev?.parentEvaluatedAt || rec.parentEvaluatedAt,
        parentEvaluatorName: prev?.parentEvaluatorName || rec.parentEvaluatorName,
        totalParentPoints: prev?.totalParentPoints ?? rec.totalParentPoints ?? 0,
        maxParentPoints: prev?.maxParentPoints ?? rec.maxParentPoints ?? 0,
        periodLogs: {
          ...(rec.periodLogs || {}),
          ...(prev?.periodLogs?.parent ? { parent: prev.periodLogs.parent } : {}),
        },
      };
      const totalScore = (mergedRec.totalParentPoints || 0) + (mergedRec.totalTeacherPoints || 0);
      const maxTotalScore = (mergedRec.maxParentPoints || 0) + (mergedRec.maxTeacherPoints || 0);
      mergedRec.totalScore = totalScore;
      mergedRec.maxTotalScore = maxTotalScore;
      mergedRec.percentage = maxTotalScore > 0 ? Math.round((totalScore / maxTotalScore) * 100) : 0;
      nextClsRecs[sid] = mergedRec;
    });
    tarCycle.records = {
      ...(tarCycle.records || {}),
      [targetCls]: nextClsRecs,
    };
    writeLiveDemoTarbiyah(tarCycle);
    dispatchHubSyncEvent("usthad_portal", "tarbiyah_updated");
  } else if (kind === "parent_window_override" && payload) {
    const allCycles = readLiveDemoTarbiyahCyclesList();
    const tarCycle =
      (payload.cycleId ? allCycles.find((c) => c.id === payload.cycleId) : null) ||
      readLiveDemoTarbiyah();
    if (usthad.permissions?.canUnlockParentEntry !== true || tarCycle.allowUsthadParentUnlock !== true) {
      return { success: false, error: "പാരന്റ് എൻട്രി അൺലോക്ക് ചെയ്യാൻ സദർ ഉസ്താദിന്റെ അനുമതി ആവശ്യമാണ്." };
    }
    if (payload.scope === "student" && payload.studentId) {
      const nextStudentsMap = { ...(tarCycle.unlockedParentStudentIds || {}) };
      if (payload.isOpen === false) {
        delete nextStudentsMap[String(payload.studentId)];
      } else {
        nextStudentsMap[String(payload.studentId)] = {
          unlockedAt: nowIso,
          unlockedUntil: payload.extendedUntil || undefined,
          unlockedById: usthad.id,
          unlockedByName: usthad.name,
          targetPeriodKey: payload.targetPeriodKey || undefined,
        };
      }
      tarCycle.unlockedParentStudentIds = nextStudentsMap;
    } else {
      const nextClsMap = { ...(tarCycle.classParentOverrides || {}) };
      if (payload.isOpen === false) {
        delete nextClsMap[targetCls];
      } else {
        nextClsMap[targetCls] = {
          isOpen: true,
          extendedUntil: payload.extendedUntil || undefined,
          unlockedAt: nowIso,
          unlockedById: usthad.id,
          unlockedByName: usthad.name,
        };
      }
      tarCycle.classParentOverrides = nextClsMap;
    }
    writeLiveDemoTarbiyah(tarCycle);
    dispatchHubSyncEvent("usthad_portal", "tarbiyah_updated");
  } else if (kind === "fee_payment_record") {
    const incomingPays: FeePaymentRecord[] = Array.isArray(payload?.payments)
      ? payload.payments
      : payload?.payment
      ? [payload.payment]
      : [];
    if (incomingPays.length > 0) {
      const existingPays = readLiveDemoFeePayments();
      const seen = new Set(existingPays.map((p) => p.id));
      writeLiveDemoFeePayments([
        ...incomingPays.filter((p) => !seen.has(p.id)),
        ...existingPays,
      ]);
      if (payload?.refundRecord) {
        const existingRefs = readLiveDemoFeeRefunds();
        if (!existingRefs.some((rf) => rf.id === payload.refundRecord.id)) {
          writeLiveDemoFeeRefunds([payload.refundRecord, ...existingRefs]);
        }
      }
      if (payload?.autoReleaseWithheld && incomingPays[0]?.studentId) {
        const sid = incomingPays[0].studentId;
        const clsList = currentRes.classes?.[targetCls] || [];
        currentRes = {
          ...currentRes,
          classes: {
            ...(currentRes.classes || {}),
            [targetCls]: clsList.map((e) =>
              e.studentId === sid && e.status === "withheld"
                ? { ...e, status: "published" as const, withheldReason: undefined, updatedAt: nowIso }
                : e
            ),
          },
        };
        writeLiveDemoResults(currentRes);
        dispatchHubSyncEvent("usthad_portal", "results_updated");
      }
      dispatchHubSyncEvent("usthad_portal", "fees_updated");
    }
  } else if (kind === "fee_payment_update" && payload?.payment) {
    const upd = payload.payment as FeePaymentRecord;
    const existingPays = readLiveDemoFeePayments();
    writeLiveDemoFeePayments(existingPays.map((p) => (p.id === upd.id ? { ...p, ...upd } : p)));
    dispatchHubSyncEvent("usthad_portal", "fees_updated");
  } else if (kind === "fee_payment_delete" && payload?.paymentId) {
    const existingPays = readLiveDemoFeePayments();
    writeLiveDemoFeePayments(existingPays.filter((p) => p.id !== payload.paymentId));
    dispatchHubSyncEvent("usthad_portal", "fees_updated");
  } else if (kind === "fee_refund_return" && payload?.refundId && payload?.event) {
    const existingRefs = readLiveDemoFeeRefunds();
    writeLiveDemoFeeRefunds(
      existingRefs.map((rf) => {
        if (rf.id !== payload.refundId) return rf;
        const nextEvents = [...(rf.events || []), payload.event];
        const changeReturned = Math.min(
          rf.changeOwed,
          nextEvents.reduce((s, ev) => s + (Number(ev.amount) || 0), 0)
        );
        const status =
          changeReturned >= rf.changeOwed ? "returned" : changeReturned > 0 ? "partial" : "pending";
        return { ...rf, events: nextEvents, changeReturned, status };
      })
    );
    dispatchHubSyncEvent("usthad_portal", "fees_updated");
  } else if (kind === "fee_rule_upsert" && payload?.rule) {
    const rule = payload.rule as FeeRule;
    const existingRules = readLiveDemoFeeRules();
    const idx = existingRules.findIndex((r) => r.id === rule.id);
    if (idx !== -1) existingRules[idx] = rule;
    else existingRules.push(rule);
    writeLiveDemoFeeRules(existingRules);
    dispatchHubSyncEvent("usthad_portal", "fees_updated");
  } else if (kind === "fee_rule_delete" && payload?.ruleId) {
    const ruleId = String(payload.ruleId);
    const existingRules = readLiveDemoFeeRules();
    writeLiveDemoFeeRules(existingRules.filter((r) => r.id !== ruleId));
    if (payload?.cascadePayments) {
      const existingPays = readLiveDemoFeePayments();
      writeLiveDemoFeePayments(
        existingPays.filter(
          (p) => !(p.feeRuleId === ruleId && (!payload.classLevel || normalizeHubClass(p.classLevel) === normalizeHubClass(payload.classLevel)))
        )
      );
    }
    dispatchHubSyncEvent("usthad_portal", "fees_updated");
  }

  return {
    success: true,
    state: buildDemoUsthadPortalState(usthad),
  };
}

/**
 * Persists Parent Portal Tarbiyah submission into the live DEMO-4092 Tarbiyah store.
 */
export function saveDemoParentTarbiyahSubmission(
  studentId: string,
  parentName: string,
  parentScores: Record<string, number>,
  cycleId?: string,
  bonusCheckedMap: Record<string, boolean> = {},
  cadenceFilter?: TarbiyahCadenceBucketKey | TarbiyahQuestionCadence,
  targetPeriodKey?: string,
  checklistSelections?: Record<string, string[]>,
  namazDetails?: Record<string, TarbiyahNamazDetailRecord>
): { success: boolean; error?: string; record?: StudentTarbiyahRecord } {
  const students = readLiveDemoStudents();
  const studentObj = students.find((s) => s.id === studentId);
  if (!studentObj) {
    return { success: false, error: "വിദ്യാർത്ഥിയെ കണ്ടെത്തിയില്ല." };
  }
  const cls = normalizeHubClass(studentObj.classLevel);
  const cyclesList = readLiveDemoTarbiyahCyclesList();
  const tarCycle =
    (cycleId ? cyclesList.find((c) => c.id === cycleId) : null) ||
    readLiveDemoTarbiyah();
  if (tarCycle.isArchived || !isClassApplicableToTarbiyahCycle(tarCycle, cls)) {
    return { success: false, error: "ഈ തർബിയ്യത്ത് ടേം നിങ്ങളുടെ ക്ലാസ്സിന് ബാധകമല്ല." };
  }
  if (evaluateTarbiyahPortalVisibility(tarCycle).status !== "visible") {
    return { success: false, error: "ഈ തർബിയ്യത്ത് ടേം നിലവിൽ തുറന്നിട്ടില്ല." };
  }
  const lockEval = evaluateParentEntryLockStatus(tarCycle, cls, studentObj.id);
  if (lockEval.isLocked) {
    return { success: false, error: "ഈ ടേമിലെ രക്ഷിതാക്കളുടെ മാർക്ക് എൻട്രി സമയം അവസാനിച്ചു (Locked)." };
  }

  const prevRec = tarCycle.records?.[cls]?.[studentObj.id];
  const parentQs = (tarCycle.questions || []).filter(isTarbiyahParentQuestion);
  const cleanTargetPk = typeof targetPeriodKey === "string" ? targetPeriodKey.trim() : "";
  const studentOv = tarCycle.unlockedParentStudentIds?.[studentObj.id];
  const hasExplicitPastUnlock = Boolean(
    cleanTargetPk &&
      studentOv?.unlockedAt &&
      studentOv.targetPeriodKey === cleanTargetPk &&
      (!studentOv.unlockedUntil || Date.now() <= Date.parse(studentOv.unlockedUntil))
  );

  if (cadenceFilter) {
    const catEval = evaluateParentCategorySubmitLock(
      tarCycle,
      parentQs,
      prevRec,
      studentObj.id,
      cadenceFilter,
      Date.now(),
      lockEval.isLocked,
      cleanTargetPk || undefined
    );
    if (!hasExplicitPastUnlock && catEval.fixedOpen.length === 0) {
      return { success: false, error: "ഈ വിഭാഗത്തിൽ നിലവിൽ തുറന്ന ചോദ്യങ്ങളില്ല." };
    }
    if (!hasExplicitPastUnlock && catEval.isCategoryLocked) {
      return {
        success: false,
        error: "സമർപ്പിച്ച തർബിയ്യത്ത് വിഭാഗം ഇതിനകം ലോക്ക് ചെയ്തിരിക്കുന്നു. തിരുത്തലുകൾക്ക് അൺലോക്ക് ആവശ്യമാണ്.",
      };
    }
  } else if (!hasExplicitPastUnlock) {
    const presentCads = ALL_TARBIYAH_CADENCE_BUCKETS.filter((b) =>
      parentQs.some((q) => getQuestionCadenceBucket(q) === b)
    );
    if (presentCads.length > 0) {
      const anyUnlockedOpen = presentCads.some((cad) => {
        const ev = evaluateParentCategorySubmitLock(
          tarCycle,
          parentQs,
          prevRec,
          studentObj.id,
          cad,
          Date.now(),
          lockEval.isLocked,
          cleanTargetPk || undefined
        );
        return ev.fixedOpen.length > 0 && !ev.isCategoryLocked;
      });
      if (!anyUnlockedOpen) {
        return {
          success: false,
          error: "സമർപ്പിച്ച തർബിയ്യത്ത് രേഖ ഇതിനകം പൂർത്തിയാക്കി ഉറപ്പാക്കിയിരിക്കുന്നു. തിരുത്തലുകൾ അനുവദനീയമല്ല.",
        };
      }
    } else if (prevRec?.parentVerified && !(tarCycle.allowParentEditBeforeDeadline && !lockEval.isLocked)) {
      return {
        success: false,
        error: "സമർപ്പിച്ച തർബിയ്യത്ത് രേഖ ഇതിനകം പൂർത്തിയാക്കി ഉറപ്പാക്കിയിരിക്കുന്നു. തിരുത്തലുകൾ അനുവദനീയമല്ല.",
      };
    }
  }

  const nextRec = mergeSidePeriodSubmission({
    questions: tarCycle.questions || [],
    existingRec: prevRec,
    side: "parent",
    periodBaseScores: parentScores,
    periodBonusChecked: bonusCheckedMap,
    periodChecklistSelections: checklistSelections,
    periodNamazDetails: namazDetails,
    cadenceFilter,
    targetPeriodKeyOverride: cleanTargetPk || undefined,
    studentMeta: {
      studentId: studentObj.id,
      studentName: studentObj.name,
      classLevel: cls,
      division: normalizeHubDivision(studentObj.division),
      rollNo: String(studentObj.rollNo ?? studentObj.rollNumber ?? ""),
      admissionNumber: studentObj.admissionNumber || "",
    },
    evaluatorName: parentName.trim() || studentObj.fatherName || "രക്ഷിതാവ്",
    nowIso: new Date().toISOString(),
    cycle: tarCycle,
    skippedDates: tarCycle.cadenceSchedules?.daily?.skippedDates,
    skippedWeeks: tarCycle.cadenceSchedules?.weekly?.skippedWeeks,
  });

  tarCycle.records = tarCycle.records || {};
  tarCycle.records[cls] = {
    ...(tarCycle.records[cls] || {}),
    [studentObj.id]: nextRec,
  };
  writeLiveDemoTarbiyah(tarCycle);
  dispatchHubSyncEvent("parent_portal", "tarbiyah_updated");

  return { success: true, record: nextRec };
}

/**
 * Builds rich Demo Usthad Portal metadata & state from live localStorage DEMO stores
 * so edits in Sadar Workspace, Usthad Portal, and Parent Portal mirror cleanly.
 */
export function buildDemoUsthadPortalMeta(): {
  meta: UsthadPortalPublicMeta;
  usthads: CentralUsthad[];
} {
  const usthads = readLiveDemoUsthads();
  return {
    usthads,
    meta: {
      exists: true,
      madrasaName: DEMO_MADRASA_PROFILE.madrasaName,
      madrasaPlace: DEMO_MADRASA_PROFILE.madrasaPlace,
      madrasaRegNo: DEMO_MADRASA_PROFILE.madrasaRegNo,
      academicYear: DEMO_MADRASA_PROFILE.academicYear,
      usthadList: usthads
        .filter((u) => u?.isActive !== false)
        .map((u) => {
          const cohorts = getUsthadAssignedCohorts(u);
          return {
            id: u.id,
            name: u.name,
            classLevel: cohorts[0]?.classLevel || normalizeHubClass(u.classLevel),
            assignedClasses: getUsthadAssignedClasses(u),
            division: cohorts[0]?.division || u.division || "All",
            assignedCohorts: cohorts,
            role: u.role || "class_usthad",
          };
        }),
    },
  };
}

export function buildDemoUsthadPortalState(usthad: CentralUsthad): UsthadPortalScopedState {
  const allStudents = readLiveDemoStudents();
  const assignedClasses = getUsthadAssignedClasses(usthad);
  const targetCls = normalizeHubClass(usthad.classLevel);

  const scopedStudents = allStudents.filter((s) => doesStudentBelongToUsthad(s, usthad));

  const demoResults = readLiveDemoResults();
  const demoTarbiyah = readLiveDemoTarbiyah();
  const demoTarbiyahCycles = readLiveDemoTarbiyahCyclesList();
  const demoSeating = readLiveDemoSeatingSummaryMap();
  const demoDailySeating = readLiveDemoDailySeatingMap();
  const seatFlags = readLiveDemoSeatingPublishAndMode();

  const demoFeeRules: FeeRule[] = readLiveDemoFeeRules().filter((r) =>
    assignedClasses.some((cls) => isFeeRuleVisibleForUsthad(r, usthad.id, cls))
  );
  const demoFeePayments: FeePaymentRecord[] = readLiveDemoFeePayments().filter((p) =>
    isCohortInUsthadScope(usthad, p.classLevel, p.division || "A")
  );
  const demoFeeRefunds: FeeRefundRecord[] = readLiveDemoFeeRefunds().filter((rf) =>
    isCohortInUsthadScope(usthad, rf.classLevel, rf.division || "A")
  );

  const activeDemoTerm: ExamTermType = (() => {
    try {
      const t = localStorage.getItem("madrasa_active_exam_term");
      if (t === "quarterly" || t === "half_yearly" || t === "annual" || t === "model") return t;
    } catch {}
    return demoResults.term || "quarterly";
  })();

  const demoByTerm: Record<string, any> = {};
  const rawByTerm = { ...(demoResults.resultsByTerm || {}) };
  if (!rawByTerm[demoResults.term || "quarterly"]) {
    rawByTerm[demoResults.term || "quarterly"] = {
      examTitle: demoResults.examTitle,
      classes: demoResults.classes || {},
      classSubmissions: demoResults.classSubmissions || {},
      isPublishedToParents: demoResults.isPubliclyPublished,
      publishedAt: demoResults.publishedAt,
      updatedAt: demoResults.updatedAt,
    };
  }
  Object.entries(rawByTerm).forEach(([tKey, snap]: [string, any]) => {
    if (!snap || typeof snap !== "object") return;
    const filteredClasses: Record<string, StudentResultEntry[]> = {};
    assignedClasses.forEach((cls) => {
      const list: StudentResultEntry[] = Array.isArray(snap.classes?.[cls]) ? snap.classes[cls] : [];
      filteredClasses[cls] = list.filter((e) =>
        isCohortInUsthadScope(usthad, cls, e.division || "A")
      );
    });
    const filteredSubs: Record<string, ClassSubmissionLock> = {};
    assignedClasses.forEach((cls) => {
      if (snap.classSubmissions?.[cls]) filteredSubs[cls] = snap.classSubmissions[cls];
    });
    demoByTerm[tKey] = {
      ...snap,
      classes: filteredClasses,
      classSubmissions: filteredSubs,
    };
  });

  const scopedDemoTarbiyah = {
    ...demoTarbiyah,
    records: Object.fromEntries(
      assignedClasses.map((cls) => {
        const clsRecs = demoTarbiyah.records?.[cls] || {};
        const filteredRecs = Object.fromEntries(
          Object.entries(clsRecs).filter(([, rec]: [string, any]) =>
            isCohortInUsthadScope(usthad, cls, rec?.division || "A")
          )
        );
        return [cls, filteredRecs];
      })
    ),
  };

  const scopedDemoCycles = demoTarbiyahCycles.map((cyc) => ({
    ...cyc,
    records: Object.fromEntries(
      assignedClasses.map((cls) => {
        const clsRecs = cyc.records?.[cls] || {};
        const filteredRecs = Object.fromEntries(
          Object.entries(clsRecs).filter(([, rec]: [string, any]) =>
            isCohortInUsthadScope(usthad, cls, rec?.division || "A")
          )
        );
        return [cls, filteredRecs];
      })
    ),
  }));

  return {
    updatedAt: new Date().toISOString(),
    madrasaProfile: {
      madrasaName: DEMO_MADRASA_PROFILE.madrasaName,
      madrasaRegNo: DEMO_MADRASA_PROFILE.madrasaRegNo,
      madrasaPlace: DEMO_MADRASA_PROFILE.madrasaPlace,
      madrasaWhatsapp: DEMO_MADRASA_PROFILE.madrasaWhatsapp,
      academicYear: DEMO_MADRASA_PROFILE.academicYear,
      autoCalculateMeeladCategory: true,
      siblingSecurityMode: "strict_family_phone",
      studentPinSource: demoResults.settings?.studentPinSource || "dob",
      activeExamTerm: activeDemoTerm,
      seatingPublished: seatFlags.seatingPublished,
      timetablePublished: seatFlags.timetablePublished,
      seatingMode: seatFlags.seatingMode,
    },
    classDivisionsMap: readLiveDemoClassDivisionsMap(),
    classTimetables: readLiveDemoClassTimetables(),
    examTitle: demoResults.examTitle,
    examTerm: activeDemoTerm,
    examSettings: demoResults.settings ?? null,
    students: scopedStudents,
    resultsClasses: demoByTerm[activeDemoTerm]?.classes || {},
    classSubmissions: demoByTerm[activeDemoTerm]?.classSubmissions || {},
    resultsByTerm: demoByTerm,
    tarbiyahCycle: scopedDemoTarbiyah,
    tarbiyahCyclesList: scopedDemoCycles,
    seatingSummary: demoSeating,
    dailySeatingSummary: demoDailySeating,
    feeRules: demoFeeRules,
    feePayments: demoFeePayments,
    feeRefunds: demoFeeRefunds,
  };
}

/**
 * Builds rich Demo Parent Portal directory & per-student payload directly from live DEMO storage.
 */
export function buildDemoParentDirectory() {
  const students = readLiveDemoStudents().filter((s) => s.isActive !== false);
  const divsByCls = readLiveDemoClassDivisionsMap();
  const directoryClasses: Record<
    string,
    Array<{ id: string; name: string; division: string; rollNo?: string | number; hasCustomPin?: boolean }>
  > = {};
  const divisionsByClass: Record<string, string[]> = {};

  students.forEach((s) => {
    const cls = normalizeHubClass(s.classLevel);
    const div = normalizeHubDivision(s.division);
    if (!directoryClasses[cls]) directoryClasses[cls] = [];
    directoryClasses[cls].push({
      id: s.id,
      name: s.name,
      division: div,
      rollNo: s.rollNo ?? s.rollNumber ?? "",
      hasCustomPin: Boolean(s.customPin),
    });
  });

  Object.entries(divsByCls).forEach(([cls, list]) => {
    divisionsByClass[cls] = list.map((d) => normalizeHubDivision(d.division));
  });

  return {
    madrasaMeta: DEMO_MADRASA_PROFILE,
    directoryClasses,
    divisionsByClass,
    students,
  };
}

function hasDemoEnteredMarks(entry: StudentResultEntry | null | undefined): boolean {
  if (!entry) return false;
  if (entry.status === "withheld") return true;
  if (Array.isArray(entry.absentSubjects) && entry.absentSubjects.length > 0) return true;
  const marks = entry.subjectMarks || {};
  return Object.values(marks).some((v) => v !== null && v !== undefined && String(v) !== "");
}

export function buildDemoParentStudentPayload(studentObj: Student) {
  const allStudents = readLiveDemoStudents().filter((s) => s.isActive !== false);
  const cls = normalizeHubClass(studentObj.classLevel);
  const demoResults = readLiveDemoResults();
  const demoCyclesList = readLiveDemoTarbiyahCyclesList();
  const demoMeelad = readLiveDemoMeeladSnapshot();
  const demoTts = readLiveDemoClassTimetables();
  const demoSeating = readLiveDemoSeatingSummaryMap();
  const demoDailySeating = readLiveDemoDailySeatingMap();
  const seatFlags = readLiveDemoSeatingPublishAndMode();
  const today = getLocalTodayYmd();

  // Strictly build publishedResultsByTerm (only published terms & published class & non-empty marks)
  const publishedResultsByTerm: Record<string, any> = {};
  const byTermRaw: Record<string, any> = {
    ...(demoResults.resultsByTerm || {}),
  };
  if (demoResults.term && !byTermRaw[demoResults.term]) {
    byTermRaw[demoResults.term] = {
      examTitle: demoResults.examTitle,
      classes: demoResults.classes || {},
      isPublishedToParents: demoResults.isPubliclyPublished,
      publishedAt: demoResults.publishedAt,
    };
  }

  Object.entries(byTermRaw).forEach(([termKey, snap]: [string, any]) => {
    if (!snap || typeof snap !== "object") return;
    const explicitTermFlag = demoResults.settings?.publishedTerms?.[termKey as ExamTermType];
    const isTermPublished =
      snap.isPublishedToParents === true ||
      explicitTermFlag === true ||
      (snap.isPublishedToParents === undefined &&
        explicitTermFlag === undefined &&
        demoResults.isPubliclyPublished === true &&
        termKey === demoResults.term);
    if (!isTermPublished) return;
    if (demoResults.settings?.publishedClasses?.[cls] === false) return;

    const termClsArr: StudentResultEntry[] = snap.classes?.[cls] || [];
    const found = termClsArr.find((e) => e.studentId === studentObj.id) || null;
    if (!found || found.status === "excluded" || !hasDemoEnteredMarks(found)) return;

    publishedResultsByTerm[termKey] = {
      examTitle: snap.examTitle || demoResults.examTitle,
      examTerm: termKey,
      publishedAt: snap.publishedAt || demoResults.publishedAt,
      entry: found,
    };
  });

  const activeTermKey =
    publishedResultsByTerm[demoResults.term]
      ? demoResults.term
      : Object.keys(publishedResultsByTerm)[0] || demoResults.term;
  const activePub = publishedResultsByTerm[activeTermKey] || null;
  const rawActiveEntry = (demoResults.classes[cls] || []).find((e) => e.studentId === studentObj.id) || null;

  // Build visible tarbiyah cycles + scrub unpublished teacher scores!
  const visibleTarbiyahCycles = demoCyclesList
    .map((tc) => {
      if (!tc || tc.isArchived || tc.status === "draft") return null;
      if (!isClassApplicableToTarbiyahCycle(tc, cls)) return null;
      const visEval = evaluateTarbiyahPortalVisibility(tc);
      if (visEval.status === "hidden") return null;

      const rawRec = tc.records?.[cls]?.[studentObj.id] || null;
      const lockEval = evaluateParentEntryLockStatus(tc, cls, studentObj.id, today);
      const pubEval = evaluateTarbiyahResultPublished(tc);
      const isPublished = pubEval.isPublished;
      const isInvited = visEval.status === "visible" && !lockEval.isLocked;
      const hasSubmitted = Boolean(rawRec?.parentVerified);
      if (!isPublished && !isInvited && !hasSubmitted && visEval.status !== "upcoming") return null;

      const cycleQs = tc.questions || [];
      const parentCycleQs = cycleQs.filter(isTarbiyahParentQuestion);
      const hasPeriodicQuestions = parentCycleQs.some((q) => isPeriodicBucket(getQuestionCadenceBucket(q)));
      const cadencesPresent = ALL_TARBIYAH_CADENCE_BUCKETS.filter((b) =>
        parentCycleQs.some((q) => getQuestionCadenceBucket(q) === b)
      );
      const categoryLocks: Record<string, any> = {};
      cadencesPresent.forEach((cad) => {
        const ev = evaluateParentCategorySubmitLock(
          tc,
          parentCycleQs,
          rawRec,
          studentObj.id,
          cad,
          Date.now(),
          lockEval.isLocked
        );
        categoryLocks[cad] = {
          isSubmittedForPeriod: ev.isSubmittedForPeriod,
          isCategoryLocked: ev.isCategoryLocked,
          hasPostSubmitUnlock: ev.hasPostSubmitUnlock,
          lastSubmittedAt: ev.lastSubmittedAt,
        };
      });
      const anyCategoryUnlock = cadencesPresent.some((cad) => categoryLocks[cad].hasPostSubmitUnlock);
      const allCategoriesLocked =
        cadencesPresent.length > 0
          ? cadencesPresent.every((cad) => categoryLocks[cad].isCategoryLocked)
          : Boolean(
              rawRec?.parentVerified &&
                !(Boolean(tc.allowParentEditBeforeDeadline) && !lockEval.isLocked)
            );

      const studentOv = tc.unlockedParentStudentIds?.[studentObj.id];
      const hasPostSubmitUnlock =
        anyCategoryUnlock ||
        Boolean(
          studentOv?.unlockedAt &&
            (!studentOv.unlockedUntil || !isDeadlineExpired(studentOv.unlockedUntil)) &&
            (!rawRec?.parentEvaluatedAt || new Date(studentOv.unlockedAt).getTime() > new Date(rawRec.parentEvaluatedAt).getTime())
        );

      const safeRec = scrubRecordForParentView(tc, rawRec);

      return {
        id: tc.id,
        cycleNumber: tc.cycleNumber || 1,
        title: tc.title,
        academicYear: tc.academicYear,
        frequency: tc.frequency,
        startDate: tc.startDate,
        endDate: tc.endDate,
        parentStartDate: tc.parentStartDate,
        applicableClasses: tc.applicableClasses,
        dailyTimeWindow: tc.dailyTimeWindow,
        portalVisibility: tc.portalVisibility,
        portalVisibilityStatus: visEval.status,
        cadenceSchedules: tc.cadenceSchedules,
        resultPublishConfig: tc.resultPublishConfig,
        allowParentEditBeforeDeadline: Boolean(tc.allowParentEditBeforeDeadline),
        isParentWindowOpen: visEval.status === "visible" && !lockEval.isLocked,
        isTeacherWindowOpen: tc.isTeacherWindowOpen !== false,
        isPublishedBySadar: isPublished,
        publishHistory: tc.publishHistory,
        hasPeriodicQuestions,
        hasPostSubmitUnlock,
        categoryLocks,
        isPostSubmitLocked: allCategoriesLocked,
        parentDeadline: lockEval.effectiveDeadline || tc.parentDeadline,
        rawParentDeadline: tc.parentDeadline,
        allowUsthadParentUnlock: tc.allowUsthadParentUnlock,
        classParentOverrides: tc.classParentOverrides,
        unlockedParentStudentIds: tc.unlockedParentStudentIds,
        parentLockReason: lockEval.lockReason,
        parentUnlockSource: lockEval.unlockSource,
        questions: visEval.status === "upcoming" ? [] : cycleQs,
        record: safeRec,
      };
    })
    .filter(Boolean) as any[];

  const primaryTarbiyah =
    visibleTarbiyahCycles.find((c) => c.isParentWindowOpen && !c.isPostSubmitLocked) ||
    visibleTarbiyahCycles[visibleTarbiyahCycles.length - 1] ||
    null;

  const matchedFest =
    (demoMeelad.students || []).find((fs: any) => fs.hubStudentId === studentObj.id || fs.id === studentObj.id) || null;
  const myPrograms: any[] = [];
  if (matchedFest) {
    (demoMeelad.programs || []).forEach((p: any) => {
      const isPub = p.isPublished === true || p.status === "Published";
      const part = (p.participants || []).find((pt: any) => pt.studentId === matchedFest.id);
      if (part || (matchedFest.assignedProgramIds || []).includes(p.id)) {
        myPrograms.push({
          id: p.id,
          name: p.name,
          code: p.code,
          stageId: p.stageId,
          categoryId: p.categoryId,
          isGroupItem: p.isGroupItem,
          status: isPub ? "Published" : "Pending",
          isPublished: isPub,
          participant: isPub ? (part || null) : part ? { studentId: part.studentId, chestNo: part.chestNo, teamId: part.teamId } : null,
        });
      }
    });
  }
  const publishedMeeladSummary = (demoMeelad.programs || []).filter((p: any) => p.isPublished === true || p.status === "Published");

  const adminLinkedSiblings = allStudents
    .filter((o) => o.id !== studentObj.id && studentObj.familyId && o.familyId === studentObj.familyId)
    .map((o) => ({
      id: o.id,
      name: o.name,
      classLevel: normalizeHubClass(o.classLevel),
      division: normalizeHubDivision(o.division),
      rollNo: o.rollNo ?? o.rollNumber ?? "",
    }));

  const cleanPhone = String(studentObj.phone || "").replace(/\D/g, "");
  const classWorkingDays =
    demoResults.settings?.classWorkingDays?.[cls] ||
    rawActiveEntry?.totalWorkingDays ||
    180;

  return {
    student: {
      id: studentObj.id,
      name: studentObj.name,
      classLevel: cls,
      division: normalizeHubDivision(studentObj.division),
      rollNo: studentObj.rollNo ?? studentObj.rollNumber ?? "",
      admissionNumber: studentObj.admissionNumber,
      fatherName: studentObj.fatherName || "",
      gender: studentObj.gender,
      festivalCategory: studentObj.festivalCategory || "",
      houseTeam: studentObj.houseTeam || "",
      hasCustomPin: Boolean(studentObj.customPin),
      phoneMasked: cleanPhone.length >= 4 ? `******${cleanPhone.slice(-4)}` : "",
    },
    examResult: {
      examTitle: activePub?.examTitle || demoResults.examTitle,
      examTerm: activePub?.examTerm || demoResults.term,
      academicYear: demoResults.academicYear,
      settings: demoResults.settings,
      entry: activePub?.entry || null,
    },
    publishedResultsByTerm,
    tarbiyah: primaryTarbiyah,
    tarbiyahCycles: visibleTarbiyahCycles,
    meelad: {
      eventInfo: demoMeelad.eventInfo,
      teams: demoMeelad.teams,
      categories: demoMeelad.categories,
      stages: demoMeelad.stages,
      pointSettings: demoMeelad.pointSettings,
      festStudent: matchedFest,
      myPrograms,
      allProgramsSummary: publishedMeeladSummary,
    },
    attendanceAndSchedule: {
      daysPresent: rawActiveEntry?.daysPresent,
      totalWorkingDays: rawActiveEntry?.totalWorkingDays || classWorkingDays,
      attendanceText: rawActiveEntry?.attendance || (rawActiveEntry?.daysPresent ? `${rawActiveEntry.daysPresent} / ${classWorkingDays}` : ""),
      seatingPublished: seatFlags.seatingPublished,
      timetablePublished: seatFlags.timetablePublished,
      seatingMode: seatFlags.seatingMode,
      classTimetable: seatFlags.timetablePublished ? (demoTts[cls] || demoTts["Class 1"] || []) : [],
      seatingSeat: seatFlags.seatingPublished ? (demoSeating[studentObj.id] || null) : null,
      dailySeating: seatFlags.seatingPublished ? (demoDailySeating[studentObj.id] || {}) : {},
    },
    adminLinkedSiblings,
  };
}

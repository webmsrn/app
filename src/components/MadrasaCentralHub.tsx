import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  ArrowLeft,
  Building2,
  Users,
  UserCheck,
  LayoutGrid,
  Plus,
  Search,
  Download,
  Upload,
  Sparkles,
  KeyRound,
  LogOut,
  ShieldCheck,
  Edit3,
  Trash2,
  Archive,
  RotateCcw,
  MessageCircle,
  Cloud,
  Clock,
  RefreshCw,
  CheckCircle2,
  FileSpreadsheet,
  GraduationCap,
  BarChart3,
  HeartHandshake,
  Trophy,
  Wallet,
  X,
  ChevronRight,
  Shuffle,
  Lock,
  Copy,
  Check,
  BookOpen,
  Calendar,
  ChevronDown,
  Flag,
  AlertTriangle,
  Share2,
  QrCode,
  ShieldAlert,
  Unlock,
  Home,
  Save,
  Printer,
} from "lucide-react";
import {
  Student,
  CentralUsthad,
  UsthadCohortAssignment,
  UsthadPermissions,
  TombstoneEntry,
  getEffectiveStudentPinInfo,
  getPasswordFieldMetaMl,
  isStudentPasswordMissing,
  formatDobReadable,
  StudentPinSourceType,
  SiblingSecurityMode,
  isClassApplicableToTarbiyahCycle,
  hasTarbiyahTeacherCompleted,
  hasTarbiyahParentCompleted,
} from "../types";
import { loadTarbiyahV2Store } from "../utils/tarbiyahStore";
import {
  buildWhatsAppShareUrl,
  copyTextToClipboard,
} from "../utils/whatsappReminder";
import {
  ClassDivisionEntry,
  DEFAULT_USTHAD_PERMISSIONS,
  normalizeHubClass,
  normalizeHubDivision,
  normalizeUsthadDivisionScope,
  getUsthadAssignedClasses,
  getUsthadAssignedCohorts,
  getUsthadDivisionsForClass,
  doesStudentBelongToUsthad,
  formatCohortShortLabel,
  formatUsthadAssignmentsSummary,
  downloadMasterStudentExcel,
  isPlaceholderStudent,
  buildUsthadPortalUrl,
  detectAutoSiblingGroups,
  dispatchHubSyncEvent,
} from "../utils/centralHubSync";
import QuickStudentAddSheet from "./QuickStudentAddSheet";
import ParentPortalShareModal, { ParentShareScope } from "./ParentPortalShareModal";
import MeeladTeamSettingsPanel from "./MeeladTeamSettingsPanel";
import {
  getStoredMadrasaTeams,
  getStoredTeamSpiritConfig,
} from "../utils/meeladTeamEngine";
import {
  isDemoOnboardingDismissed,
  setDemoOnboardingDismissed,
} from "../utils/demoMadrasaSandbox";
import { EnterpriseToast } from "./EnterpriseUI";
import LiveCountdownTimer from "./LiveCountdownTimer";
import { loadSheetsConfig } from "../services/googleSheetsDb";

const CLASSES_1_TO_12 = Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`);

export interface MadrasaCentralHubProps {
  students: Student[];
  usthads: CentralUsthad[];
  activeUsthadSession: CentralUsthad | null;
  deletedStudentIds: TombstoneEntry[];
  classDivisionsMap: Record<string, ClassDivisionEntry[]>;
  activeTimetableId?: string;
  madrasaName: string;
  madrasaRegNo: string;
  madrasaPlace: string;
  madrasaWhatsapp: string;
  academicYear: string;
  autoCalculateMeeladCategory?: boolean;
  studentPinSource?: StudentPinSourceType;
  siblingSecurityMode?: SiblingSecurityMode;
  requireParentCaptcha?: boolean;
  onUpdateRequireParentCaptcha?: (enabled: boolean) => void;
  shiftsMode?: string;
  classShiftMap?: Record<string, "Shift 1" | "Shift 2" | "Shift 3">;
  isCloudSyncing?: boolean;
  isCloudSyncPending?: boolean;
  onRetryCloudSync?: () => void;
  lastSyncedTime?: string;
  hasSyncConflict?: boolean;
  onOpenSyncConflict?: () => void;
  isDark?: boolean;

  onBackToLanding: () => void;
  onLaunchSuite: (suite: "tarbiyah") => void;
  onOpenUsthadPortal?: () => void;
  onOpenParentPortal?: () => void;
  sheetsConnected?: boolean;
  sheetsTitle?: string;
  onUpdateMadrasaProfile: (patch: {
    madrasaName?: string;
    madrasaRegNo?: string;
    madrasaPlace?: string;
    madrasaWhatsapp?: string;
    academicYear?: string;
    autoCalculateMeeladCategory?: boolean;
  }) => void;
  onUpdateStudentPinSource?: (source: StudentPinSourceType) => void;
  onUpdateSiblingSecurityMode?: (mode: SiblingSecurityMode) => void;
  onEnsureSnapshotPublished?: () => Promise<boolean | void> | void;
  onUpdateClassDivisions: (nextMap: Record<string, ClassDivisionEntry[]>) => void;
  onUpsertStudents: (upserted: Student[]) => void;
  onDeleteStudent: (studentId: string, permanent?: boolean) => void;
  onBulkDeleteStudents?: (studentIds: string[]) => void;
  onRestoreStudent: (studentId: string) => void;
  onCleanDuplicatesAndPlaceholders: () => {
    removedPlaceholders: number;
    mergedDuplicates: number;
  };
  onSaveUsthads: (nextUsthads: CentralUsthad[]) => void;
  onUsthadSessionChange: (usthad: CentralUsthad | null) => void;
  onOpenSamasthaImporter: () => void;
  onSyncToCloud?: () => void;
  onPullFromCloud?: () => void;
  institutionUid?: string;
  isSadarAuthenticated?: boolean;
  initialTab?: HubTab;
  focusSection?: MadrasaSectionKey;
  focusNonce?: number;
  isDemoMode?: boolean;
  onStartFreshMadrasa?: () => void;
  onSadarLogout?: () => void;
}

export type HubTab = "hub" | "students" | "usthads" | "madrasa";
export type MadrasaSectionKey = "profile" | "divisions" | "security" | "teams";

export default function MadrasaCentralHub({
  students,
  usthads,
  activeUsthadSession,
  deletedStudentIds,
  classDivisionsMap,
  madrasaName,
  madrasaRegNo,
  madrasaPlace,
  madrasaWhatsapp,
  academicYear,
  autoCalculateMeeladCategory = true,
  studentPinSource = "dob",
  siblingSecurityMode = "strict_family_phone",
  requireParentCaptcha: propRequireParentCaptcha,
  onUpdateRequireParentCaptcha,
  shiftsMode,
  classShiftMap,
  isCloudSyncing = false,
  isCloudSyncPending = false,
  onRetryCloudSync,
  lastSyncedTime,
  hasSyncConflict = false,
  onOpenSyncConflict,
  isDark = false,
  onBackToLanding,
  onLaunchSuite,
  onOpenUsthadPortal,
  onOpenParentPortal,
  sheetsConnected = false,
  sheetsTitle = "",
  onUpdateMadrasaProfile,
  onUpdateStudentPinSource,
  onUpdateSiblingSecurityMode,
  onEnsureSnapshotPublished,
  onUpdateClassDivisions,
  onUpsertStudents,
  onDeleteStudent,
  onBulkDeleteStudents,
  onRestoreStudent,
  onCleanDuplicatesAndPlaceholders,
  onSaveUsthads,
  onUsthadSessionChange,
  onOpenSamasthaImporter,
  onSyncToCloud,
  onPullFromCloud,
  institutionUid,
  isSadarAuthenticated = false,
  initialTab = "hub",
  focusSection,
  focusNonce = 0,
  isDemoMode = false,
  onStartFreshMadrasa,
  onSadarLogout,
}: MadrasaCentralHubProps) {
  const [activeTab, setActiveTab] = useState<HubTab>(initialTab);
  const [setupBarDismissed, setSetupBarDismissed] = useState<boolean>(() => isDemoOnboardingDismissed());
  const [requireParentCaptcha, setRequireParentCaptchaState] = useState<boolean>(
    () => {
      if (typeof propRequireParentCaptcha === "boolean") return propRequireParentCaptcha;
      return localStorage.getItem("madrasa_require_parent_captcha") === "true";
    }
  );

  useEffect(() => {
    if (typeof propRequireParentCaptcha === "boolean") {
      setRequireParentCaptchaState(propRequireParentCaptcha);
    }
  }, [propRequireParentCaptcha]);

  const [isLockedAlertDismissed, setIsLockedAlertDismissed] = useState<boolean>(false);

  const profileSectionRef = useRef<HTMLDivElement>(null);
  const divisionsSectionRef = useRef<HTMLDivElement>(null);
  const securitySectionRef = useRef<HTMLDivElement>(null);
  const teamsSectionRef = useRef<HTMLDivElement>(null);

  const jumpToMadrasaSection = (sec: MadrasaSectionKey) => {
    setActiveTab("madrasa");
    setOpenMadrasaSections((prev) => ({ ...prev, [sec]: true }));
    setTimeout(() => {
      const targetRef =
        sec === "profile"
          ? profileSectionRef
          : sec === "divisions"
          ? divisionsSectionRef
          : sec === "security"
          ? securitySectionRef
          : teamsSectionRef;
      targetRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 90);
  };

  useEffect(() => {
    setActiveTab(initialTab);
    if (focusSection && initialTab === "madrasa") {
      setOpenMadrasaSections((prev) => ({ ...prev, [focusSection]: true }));
      const t = setTimeout(() => {
        const targetRef =
          focusSection === "profile"
            ? profileSectionRef
            : focusSection === "divisions"
            ? divisionsSectionRef
            : focusSection === "security"
            ? securitySectionRef
            : teamsSectionRef;
        targetRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 110);
      return () => clearTimeout(t);
    }
  }, [initialTab, focusSection, focusNonce]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedUsthadId, setCopiedUsthadId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 4000);
  };

  const [usthadPinError, setUsthadPinError] = useState<string | null>(null);



  // --- PARENT PORTAL SHARE & AUTO-FAMILY DETECT STATE ---
  const [shareModalConfig, setShareModalConfig] = useState<{
    isOpen: boolean;
    initialScope: ParentShareScope;
    initialClass?: string;
    initialDivision?: string;
    initialStudent?: Student | null;
  }>({
    isOpen: false,
    initialScope: "madrasa",
  });
  const [isAutoDetectFamiliesOpen, setIsAutoDetectFamiliesOpen] = useState(false);
  const [selectedAutoFamilyKeys, setSelectedAutoFamilyKeys] = useState<Record<string, boolean>>({});
  const autoSiblingGroups = useMemo(() => detectAutoSiblingGroups(students), [students]);

  const effectiveInstId = institutionUid || madrasaRegNo || madrasaName || "demo_madrasa";

  // --- QUICK STUDENT SHEET STATE ---
  const [isQuickSheetOpen, setIsQuickSheetOpen] = useState(false);
  const [quickSheetMode, setQuickSheetMode] = useState<"batch_names" | "single" | "excel_csv">("batch_names");
  const [quickEditStudent, setQuickEditStudent] = useState<Student | null>(null);

  // --- STUDENT DIRECTORY FILTERS ---
  const activeUsthadCohorts = useMemo(
    () => (activeUsthadSession ? getUsthadAssignedCohorts(activeUsthadSession) : []),
    [activeUsthadSession]
  );
  const lockedClass = activeUsthadCohorts.length === 1 ? activeUsthadCohorts[0].classLevel : undefined;
  const lockedDiv =
    activeUsthadCohorts.length === 1 && activeUsthadCohorts[0].division !== "All"
      ? activeUsthadCohorts[0].division
      : undefined;

  const [filterClass, setFilterClass] = useState<string>(lockedClass || "All");
  const [filterDivision, setFilterDivision] = useState<string>(lockedDiv || "All");
  const [filterGender, setFilterGender] = useState<"All" | "Male" | "Female">("All");
  const [filterStatus, setFilterStatus] = useState<"active" | "inactive" | "all">("active");
  const [filterMissingPasswordOnly, setFilterMissingPasswordOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [deleteConfirmStudent, setDeleteConfirmStudent] = useState<Student | null>(null);

  // --- USTHAD LOGIN SHEET STATE ---
  const [isUsthadLoginOpen, setIsUsthadLoginOpen] = useState(false);
  const [loginPinInput, setLoginPinInput] = useState("");
  const [loginError, setLoginError] = useState("");

  // --- USTHAD ADD/EDIT & SECURITY UNLOCK SHEET STATE ---
  const [isUsthadEditorOpen, setIsUsthadEditorOpen] = useState(false);
  const [editingUsthadId, setEditingUsthadId] = useState<string | null>(null);
  const [uName, setUName] = useState("");
  const [uPhone, setUPhone] = useState("");
  const [uAssignedCohorts, setUAssignedCohorts] = useState<UsthadCohortAssignment[]>([
    { classLevel: "Class 1", division: "All" },
  ]);
  const [uPin, setUPin] = useState("");
  const [uPermissions, setUPermissions] = useState<UsthadPermissions>({
    ...DEFAULT_USTHAD_PERMISSIONS,
  });

  const [unlockModalUsthad, setUnlockModalUsthad] = useState<CentralUsthad | null>(null);
  const [unlockNewPin, setUnlockNewPin] = useState("");
  const [isUnlockingUsthad, setIsUnlockingUsthad] = useState(false);

  const lockedUsthadsList = useMemo(
    () => usthads.filter((u) => u && u.isActive !== false && u.isPinLocked === true),
    [usthads]
  );

  const generateUnique6DigitPin = (excludeId?: string | null) => {
    const used = new Set(usthads.filter((u) => u.id !== excludeId).map((u) => String(u.pin || "").trim()));
    for (let i = 0; i < 20; i++) {
      const candidate = String(Math.floor(100000 + Math.random() * 900000));
      if (!used.has(candidate)) return candidate;
    }
    return String(Math.floor(100000 + Math.random() * 900000));
  };

  const openUnlockModal = (target: CentralUsthad) => {
    setUnlockModalUsthad(target);
    setUnlockNewPin(generateUnique6DigitPin(target.id));
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const unlockId = params.get("unlockUsthad");
    if (!unlockId || usthads.length === 0) return;
    const found = usthads.find((u) => u.id === unlockId);
    if (found) {
      setActiveTab("usthads");
      openUnlockModal(found);
    }
  }, [usthads]);

  // --- MADRASA PROFILE LOCAL FORM ---
  const [profileForm, setProfileForm] = useState({
    madrasaName,
    madrasaRegNo,
    madrasaPlace,
    madrasaWhatsapp,
    academicYear,
  });
  const [isProfileDirty, setIsProfileDirty] = useState(false);
  const [openMadrasaSections, setOpenMadrasaSections] = useState<
    Record<"profile" | "teams" | "divisions" | "security", boolean>
  >({
    profile: true,
    divisions: false,
    security: false,
    teams: false,
  });
  const toggleMadrasaSection = (
    key: "profile" | "teams" | "divisions" | "security"
  ) => {
    setOpenMadrasaSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };
  const [meeladSyncVersion, setMeeladSyncVersion] = useState(0);
  const handleInPlaceTimerRefresh = async () => {
    try {
      if (onPullFromCloud) {
        await Promise.resolve(onPullFromCloud());
      }
    } finally {
      setMeeladSyncVersion((v) => v + 1);
      dispatchHubSyncEvent("madrasa_central_hub", "countdown_refresh");
    }
  };
  useEffect(() => {
    const bumpSync = () => setMeeladSyncVersion((v) => v + 1);
    window.addEventListener("madrasa_hub_sync", bumpSync);
    window.addEventListener("tarbiyah-hub-updated", bumpSync);
    window.addEventListener("central-hub-updated", bumpSync);
    window.addEventListener("storage", bumpSync);
    return () => {
      window.removeEventListener("madrasa_hub_sync", bumpSync);
      window.removeEventListener("tarbiyah-hub-updated", bumpSync);
      window.removeEventListener("central-hub-updated", bumpSync);
      window.removeEventListener("storage", bumpSync);
    };
  }, []);
  const [pendingHubConfirm, setPendingHubConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel?: string;
    onConfirm: () => void;
  } | null>(null);

  useEffect(() => {
    if (isProfileDirty) return;
    setProfileForm({
      madrasaName,
      madrasaRegNo,
      madrasaPlace,
      madrasaWhatsapp,
      academicYear,
    });
  }, [madrasaName, madrasaRegNo, madrasaPlace, madrasaWhatsapp, academicYear, isProfileDirty]);

  // RBAC capabilities for current actor (Sadar Google Login always retains admin power; Preview Mode only scopes view)
  const canEditStudents = !activeUsthadSession || activeUsthadSession.permissions?.canEditStudents !== false;
  const canResetPin = !activeUsthadSession || activeUsthadSession.permissions?.canResetParentPin !== false;
  const isSadarView = Boolean(isSadarAuthenticated || isDemoMode) && !activeUsthadSession;

  // --- COMPUTED STATS ---
  const stats = useMemo(() => {
    const activeList = students.filter((s) => s.isActive !== false);
    const archivedList = students.filter((s) => s.isActive === false);
    const scopedList = activeList.filter((s) => {
      if (activeUsthadSession && !doesStudentBelongToUsthad(s, activeUsthadSession)) return false;
      return true;
    });
    const boys = scopedList.filter((s) => s.gender === "Male").length;
    const girls = scopedList.filter((s) => s.gender === "Female").length;
    const placeholderCount = scopedList.filter((s) => isPlaceholderStudent(s)).length;
    const meeladReadyCount = scopedList.filter((s) => Boolean(s.dob || s.festivalCategory)).length;
    const activeClasses = Array.from(
      new Set(activeList.map((s) => normalizeHubClass(s.classLevel)))
    ).sort((a, b) => (parseInt(a.replace(/\D/g, ""), 10) || 0) - (parseInt(b.replace(/\D/g, ""), 10) || 0));

    return {
      totalActive: scopedList.length,
      globalActive: activeList.length,
      archivedCount: archivedList.length,
      boys,
      girls,
      placeholderCount,
      meeladReadyCount,
      activeClasses,
      usthadsCount: usthads.filter((u) => u.isActive !== false).length,
    };
  }, [students, usthads, activeUsthadSession]);

  const activePinSource: StudentPinSourceType = studentPinSource || "dob";
  const passwordFieldMeta = useMemo(
    () => getPasswordFieldMetaMl(activePinSource),
    [activePinSource]
  );

  const missingPasswordStudents = useMemo(() => {
    if (activePinSource === "open_access") return [];
    return students.filter((s) => {
      if (!s || s.isActive === false || isPlaceholderStudent(s)) return false;
      if (activeUsthadSession && !doesStudentBelongToUsthad(s, activeUsthadSession)) return false;
      return isStudentPasswordMissing(s, activePinSource);
    });
  }, [students, activePinSource, activeUsthadSession]);

  const tarbiyahStoreKey = useMemo(
    () =>
      institutionUid && institutionUid.trim() && institutionUid !== "default"
        ? institutionUid.trim()
        : madrasaRegNo?.trim() || madrasaName?.trim() || "demo_madrasa",
    [institutionUid, madrasaRegNo, madrasaName]
  );
  const altTarbiyahKey = useMemo(
    () => madrasaRegNo?.trim() || madrasaName?.toLowerCase().replace(/\s+/g, "_") || "demo_madrasa",
    [madrasaRegNo, madrasaName]
  );

  const [tarbiyahTrackerCycleId, setTarbiyahTrackerCycleId] = useState<string>("");
  const [isTarbiyahTrackerHidden, setIsTarbiyahTrackerHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem("madrasa_tarbiyah_tracker_hidden") === "true";
    } catch {
      return false;
    }
  });

  const tarbiyahTrackerData = useMemo(() => {
    void meeladSyncVersion;
    let store = loadTarbiyahV2Store(tarbiyahStoreKey);
    if (store.cycles.length === 0 && altTarbiyahKey && altTarbiyahKey !== tarbiyahStoreKey) {
      const alt = loadTarbiyahV2Store(altTarbiyahKey);
      if (alt.cycles.length > 0) store = alt;
    }

    const activeCycles = store.cycles.filter((c) => c && !c.isArchived);
    const activeCycleId =
      (store.activeCycleId && activeCycles.some((c) => c.id === store.activeCycleId)
        ? store.activeCycleId
        : activeCycles[0]?.id) || "";

    const cycle =
      (tarbiyahTrackerCycleId ? activeCycles.find((c) => c.id === tarbiyahTrackerCycleId) : null) ||
      activeCycles.find((c) => c.id === activeCycleId) ||
      activeCycles[0] ||
      null;

    const effCycleId = cycle?.id || "";
    const records = cycle?.records || {};

    const applicableClasses = cycle
      ? stats.activeClasses.filter((cls) => isClassApplicableToTarbiyahCycle(cycle, cls))
      : stats.activeClasses;

    const classRows = applicableClasses.map((cls) => {
      const clsStudents = students.filter(
        (s) => s && s.isActive !== false && normalizeHubClass(s.classLevel) === cls
      );
      const clsRecords: Record<string, any> = {};
      Object.entries(records).forEach(([k, recMap]) => {
        if (k !== cls && normalizeHubClass(k) === cls && recMap && typeof recMap === "object") {
          Object.assign(clsRecords, recMap);
        }
      });
      if (records[cls]) {
        Object.assign(clsRecords, records[cls]);
      }
      const evaluatedCount = clsStudents.filter((s) => {
        const r = clsRecords[s.id] || records[s.classLevel]?.[s.id];
        return hasTarbiyahTeacherCompleted(r, cycle?.questions) || hasTarbiyahParentCompleted(r);
      }).length;
      const assignedUsthad = usthads.find(
        (u) => u.isActive !== false && getUsthadAssignedClasses(u).includes(cls)
      );
      const pendingCount = Math.max(0, clsStudents.length - evaluatedCount);
      const completionPct = clsStudents.length > 0 ? Math.round((evaluatedCount / clsStudents.length) * 100) : 0;
      return {
        classLevel: cls,
        studentCount: clsStudents.length,
        evaluatedCount,
        pendingCount,
        completionPct,
        assignedUsthad,
      };
    });

    const totalEvaluated = classRows.reduce((acc, r) => acc + r.evaluatedCount, 0);
    const totalStudents = classRows.reduce((acc, r) => acc + r.studentCount, 0);
    const overallPct = totalStudents > 0 ? Math.round((totalEvaluated / totalStudents) * 100) : 0;
    const completedClassesCount = classRows.filter((r) => r.studentCount > 0 && r.pendingCount === 0).length;

    return {
      cycle,
      activeCycleId,
      effCycleId,
      cyclesList: activeCycles,
      classRows,
      totalEvaluated,
      totalStudents,
      overallPct,
      completedClassesCount,
    };
  }, [tarbiyahStoreKey, altTarbiyahKey, tarbiyahTrackerCycleId, stats.activeClasses, students, usthads, meeladSyncVersion]);

  // --- AVAILABLE DIVISIONS FOR FILTER ---
  const availableDivisionsForFilter = useMemo(() => {
    const targetCls = lockedClass || (filterClass !== "All" ? filterClass : "");
    if (activeUsthadSession && targetCls) {
      const divs = getUsthadDivisionsForClass(activeUsthadSession, targetCls);
      if (divs.length > 0 && !divs.includes("All")) {
        return divs.sort();
      }
    }
    const set = new Set<string>();
    if (targetCls && Array.isArray(classDivisionsMap[targetCls])) {
      classDivisionsMap[targetCls].forEach((d) => {
        if (d.division) set.add(normalizeHubDivision(d.division));
      });
    }
    students.forEach((s) => {
      if (targetCls && normalizeHubClass(s.classLevel) !== targetCls) return;
      if (s.division) set.add(normalizeHubDivision(s.division));
    });
    return Array.from(set).sort();
  }, [students, classDivisionsMap, filterClass, lockedClass, activeUsthadSession]);

  // --- FILTERED & NUMERICALLY SORTED STUDENT LIST ---
  const filteredStudents = useMemo(() => {
    const effClass = lockedClass || filterClass;
    const effDiv = lockedDiv || filterDivision;
    const q = searchQuery.trim().toLowerCase();

    return students
      .filter((s) => {
        if (filterStatus === "active" && s.isActive === false) return false;
        if (filterStatus === "inactive" && s.isActive !== false) return false;
        if (activeUsthadSession && !doesStudentBelongToUsthad(s, activeUsthadSession)) return false;

        const cls = normalizeHubClass(s.classLevel);
        const div = normalizeHubDivision(s.division);
        if (effClass !== "All" && cls !== effClass) return false;
        if (effDiv !== "All" && div !== effDiv) return false;
        if (filterGender !== "All" && s.gender !== filterGender) return false;
        if (filterMissingPasswordOnly) {
          if (isPlaceholderStudent(s) || !isStudentPasswordMissing(s, activePinSource)) return false;
        }

        if (q) {
          const hay = [
            s.name,
            s.admissionNumber,
            s.samasthaId,
            s.fatherName,
            s.phone,
            s.aadhaar,
            cls,
            div,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ca = parseInt(normalizeHubClass(a.classLevel).replace(/\D/g, ""), 10) || 0;
        const cb = parseInt(normalizeHubClass(b.classLevel).replace(/\D/g, ""), 10) || 0;
        if (ca !== cb) return ca - cb;
        const da = normalizeHubDivision(a.division).localeCompare(normalizeHubDivision(b.division));
        if (da !== 0) return da;
        if (a.gender !== b.gender) return a.gender === "Male" ? -1 : 1;
        return (a.name || "").localeCompare(b.name || "");
      });
  }, [students, activeUsthadSession, lockedClass, lockedDiv, filterClass, filterDivision, filterGender, filterStatus, filterMissingPasswordOnly, activePinSource, searchQuery]);

  // --- HANDLERS ---
  const handleUsthadPinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = loginPinInput.trim();
    if (!cleanPin) {
      setLoginError("ദയവായി 6 അക്ക PIN നൽകുക");
      return;
    }
    const found = usthads.find((u) => u.isActive !== false && String(u.pin).trim() === cleanPin);
    if (!found) {
      setLoginError("ഈ PIN-ൽ ഉസ്താദ് വിവരങ്ങൾ കണ്ടെത്തിയില്ല. സദർ അഡ്മിനുമായി ബന്ധപ്പെടുക.");
      return;
    }
    if (found.isPinLocked) {
      setLoginError("ഈ ഉസ്താദ് അക്കൗണ്ട് ലോക്ക് ചെയ്തിരിക്കുന്നു. സദർ അഡ്മിനോട് അൺലോക്ക് ചെയ്യാൻ ആവശ്യപ്പെടുക.");
      return;
    }
    onUsthadSessionChange(found);
    const cohorts = getUsthadAssignedCohorts(found);
    if (cohorts.length === 1) {
      setFilterClass(cohorts[0].classLevel);
      setFilterDivision(cohorts[0].division);
    } else {
      setFilterClass("All");
      setFilterDivision("All");
    }
    setIsUsthadLoginOpen(false);
    setLoginPinInput("");
    setLoginError("");
    showToast(`സ്വാഗതം ${found.name} (${formatUsthadAssignmentsSummary(found)})`);
  };

  const openAddUsthadSheet = (existing?: CentralUsthad) => {
    setUsthadPinError(null);
    if (existing) {
      setEditingUsthadId(existing.id);
      setUName(existing.name || "");
      setUPhone(existing.phone || "");
      const cohorts = getUsthadAssignedCohorts(existing);
      setUAssignedCohorts(cohorts.length > 0 ? cohorts : [{ classLevel: "Class 1", division: "All" }]);
      setUPin(existing.pin || "");
      setUPermissions({
        ...DEFAULT_USTHAD_PERMISSIONS,
        ...(existing.permissions || {}),
        canEditWorkingDays: existing.permissions?.canEditWorkingDays ?? true,
        canPrintClassReports: existing.permissions?.canPrintClassReports ?? true,
        canUnlockParentEntry: Boolean(existing.permissions?.canUnlockParentEntry),
      });
    } else {
      setEditingUsthadId(null);
      setUName("");
      setUPhone("");
      setUAssignedCohorts([{ classLevel: "Class 1", division: "All" }]);
      setUPin(generateUnique6DigitPin(null));
      setUPermissions({ ...DEFAULT_USTHAD_PERMISSIONS });
    }
    setIsUsthadEditorOpen(true);
  };

  const handleSaveUsthadForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uName.trim()) {
      showToast("ഉസ്താദിന്റെ പേര് നൽകുക");
      return;
    }
    const cleanPin = uPin.trim();
    if (!cleanPin) {
      const err = "ലോഗിൻ PIN നിർബന്ധമാണ് (6 അക്കം നൽകുക)";
      setUsthadPinError(err);
      showToast(err);
      return;
    }
    if (cleanPin.length !== 6 || !/^\d{6}$/.test(cleanPin)) {
      const err = `ഉസ്താദ് PIN കൃത്യം 6 അക്ക സംഖ്യ ആയിരിക്കണം (ഇപ്പോൾ ${cleanPin.length} അക്കമേ നൽകിയിട്ടുള്ളൂ)`;
      setUsthadPinError(err);
      showToast(err);
      return;
    }
    setUsthadPinError(null);
    const duplicate = usthads.find((u) => u.id !== editingUsthadId && u.pin.trim() === cleanPin);
    if (duplicate) {
      const err = `ഈ 6-അക്ക PIN (${cleanPin}) ${duplicate.name} ഉസ്താദ് ഇതിനകം ഉപയോഗിക്കുന്നുണ്ട്. തനതായ PIN നൽകുക.`;
      setUsthadPinError(err);
      showToast(err);
      return;
    }
    const now = new Date().toISOString();
    const existingObj = editingUsthadId ? usthads.find((u) => u.id === editingUsthadId) : undefined;
    const pinChanged = Boolean(existingObj && existingObj.pin.trim() !== cleanPin);

    const normalizedCohorts = getUsthadAssignedCohorts({
      assignedCohorts: uAssignedCohorts.length > 0 ? uAssignedCohorts : [{ classLevel: "Class 1", division: "All" }],
    }).sort((a, b) => {
      const ca = parseInt(a.classLevel.replace(/\D/g, ""), 10) || 99;
      const cb = parseInt(b.classLevel.replace(/\D/g, ""), 10) || 99;
      if (ca !== cb) return ca - cb;
      if (a.division === "All") return -1;
      if (b.division === "All") return 1;
      return a.division.localeCompare(b.division);
    });
    const finalClasses: string[] = Array.from(new Set(normalizedCohorts.map((c) => c.classLevel)));
    const primaryCohort = normalizedCohorts[0] || { classLevel: "Class 1", division: "All" };

    const record: CentralUsthad = {
      id: editingUsthadId || `ust-${Date.now().toString(36)}`,
      name: uName.trim(),
      phone: uPhone.trim(),
      classLevel: primaryCohort.classLevel,
      assignedClasses: finalClasses,
      division: primaryCohort.division,
      assignedCohorts: normalizedCohorts,
      pin: cleanPin,
      role: existingObj?.role || "class_usthad",
      permissions: uPermissions,
      isActive: existingObj?.isActive !== false,
      isPinLocked: pinChanged ? false : (existingObj?.isPinLocked || false),
      failedPinAttempts: pinChanged ? 0 : (existingObj?.failedPinAttempts || 0),
      pinLockUntil: pinChanged ? null : (existingObj?.pinLockUntil || null),
      pinLockedAt: pinChanged ? null : (existingObj?.pinLockedAt || null),
      lastPinResetAt: pinChanged ? now : (existingObj?.lastPinResetAt || null),
      updatedAt: now,
    };
    const next = editingUsthadId
      ? usthads.map((u) => (u.id === editingUsthadId ? record : u))
      : [...usthads, record];
    onSaveUsthads(next);
    setIsUsthadEditorOpen(false);
    void onEnsureSnapshotPublished?.();
    showToast(`${record.name} ഉസ്താദിന്റെ വിവരങ്ങൾ (${formatUsthadAssignmentsSummary(record)}) സേവ് ചെയ്തു!`);
  };

  const handleConfirmUnlockUsthad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockModalUsthad || !isSadarView) return;
    const cleanPin = unlockNewPin.trim();
    if (cleanPin.length !== 6 || !/^\d{6}$/.test(cleanPin)) {
      showToast("പുതിയ PIN കൃത്യം 6 അക്ക സംഖ്യ ആയിരിക്കണം (ഉദാ: 482019)");
      return;
    }
    const duplicate = usthads.find((u) => u.id !== unlockModalUsthad.id && u.pin.trim() === cleanPin);
    if (duplicate) {
      showToast(`ഈ 6-അക്ക PIN (${cleanPin}) ${duplicate.name} ഉസ്താദ് ഉപയോഗിക്കുന്നുണ്ട്. മറ്റൊരു PIN നൽകുക.`);
      return;
    }
    setIsUnlockingUsthad(true);
    try {
      const now = new Date().toISOString();
      const updatedRecord: CentralUsthad = {
        ...unlockModalUsthad,
        pin: cleanPin,
        role: "class_usthad",
        isPinLocked: false,
        failedPinAttempts: 0,
        pinLockUntil: null,
        pinLockedAt: null,
        lastPinResetAt: now,
        updatedAt: now,
      };
      const next = usthads.map((u) => (u.id === unlockModalUsthad.id ? updatedRecord : u));
      onSaveUsthads(next);
      setUnlockModalUsthad(null);
      if (typeof window !== "undefined" && window.location.search.includes("unlockUsthad=")) {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete("unlockUsthad");
        window.history.replaceState({}, "", nextUrl.pathname + (nextUrl.search || ""));
      }
      await onEnsureSnapshotPublished?.();
      showToast(`${updatedRecord.name} അക്കൗണ്ട് അൺലോക്ക് ചെയ്ത് പുതിയ PIN (${cleanPin}) അപ്‌ഡേറ്റ് ചെയ്തു!`);
    } finally {
      setIsUnlockingUsthad(false);
    }
  };

  const [pendingDivisionAction, setPendingDivisionAction] = useState<{
    type: "add" | "remove";
    cls: string;
    division: string;
  } | null>(null);

  const ALL_POSSIBLE_DIVS = ["A", "B", "C", "D", "E"];
  const getNextSuggestedDivision = (divs: { division: string }[]) => {
    const existingSet = new Set(divs.map((d) => normalizeHubDivision(d.division)));
    for (const l of ALL_POSSIBLE_DIVS) {
      if (!existingSet.has(l)) return l;
    }
    return null;
  };

  const confirmAndAddDivision = (cls: string, divLetter: string) => {
    if (!isSadarView) return;
    const raw = divLetter.trim().toUpperCase();
    if (!raw) return;
    const existing = classDivisionsMap[cls] || [{ id: `${cls}-A`, division: "A", boys: 0, girls: 0 }];
    if (existing.some((d) => normalizeHubDivision(d.division) === raw)) {
      showToast(`${cls} ഡിവിഷൻ ${raw} ഇതിനകം നിലവിലുണ്ട്.`);
      return;
    }
    const nextMap = {
      ...classDivisionsMap,
      [cls]: [...existing, { id: `${cls}-${raw}-${Date.now()}`, division: raw, boys: 0, girls: 0 }],
    };
    onUpdateClassDivisions(nextMap);
    setPendingDivisionAction(null);
    showToast(`${cls} ഡിവിഷൻ ${raw} വിജയകരമായി ചേർത്തു.`);
  };

  const confirmAndRemoveDivision = (
    cls: string,
    div: string,
    studentAction: "move" | "delete" = "move",
    targetDivOverride?: string
  ) => {
    if (!isSadarView) return;
    const normDiv = normalizeHubDivision(div);
    const existing = classDivisionsMap[cls] || [];
    const next = existing.filter((d) => normalizeHubDivision(d.division) !== normDiv);
    const fallbackNext = next.length > 0 ? next : [{ id: `${cls}-A`, division: "A", boys: 0, girls: 0 }];
    const destDiv = (targetDivOverride || (normDiv === "A" ? (next[0]?.division || "B") : "A")).trim().toUpperCase();

    const affected = students.filter(
      (s) =>
        s.isActive !== false &&
        normalizeHubClass(s.classLevel) === cls &&
        normalizeHubDivision(s.division) === normDiv
    );

    if (affected.length > 0) {
      if (studentAction === "delete") {
        if (onBulkDeleteStudents) {
          onBulkDeleteStudents(affected.map((s) => s.id));
        } else {
          affected.forEach((s) => onDeleteStudent(s.id, true));
        }
      } else {
        const now = new Date().toISOString();
        onUpsertStudents(
          affected.map((s) => ({
            ...s,
            division: destDiv,
            updatedAt: now,
          }))
        );
      }
    }

    const finalDivs =
      studentAction === "move" &&
      affected.length > 0 &&
      !fallbackNext.some((d) => normalizeHubDivision(d.division) === destDiv)
        ? [...fallbackNext, { id: `${cls}-${destDiv}`, division: destDiv, boys: 0, girls: 0 }]
        : fallbackNext;

    onUpdateClassDivisions({
      ...classDivisionsMap,
      [cls]: finalDivs,
    });
    setPendingDivisionAction(null);
    if (affected.length > 0) {
      showToast(
        studentAction === "delete"
          ? `${cls} ഡിവിഷൻ ${div}-ഉം ${affected.length} കുട്ടികളെയും നീക്കം ചെയ്തു.`
          : `${cls} ഡിവിഷൻ ${div} നീക്കം ചെയ്ത് ${affected.length} കുട്ടികളെ ഡിവിഷൻ ${destDiv}-ലേക്ക് മാറ്റി.`
      );
    } else {
      showToast(`${cls} ഡിവിഷൻ ${div} നീക്കം ചെയ്തു.`);
    }
  };

  const executeSaveMadrasaSettings = (silent = false) => {
    onUpdateMadrasaProfile({
      madrasaName: profileForm.madrasaName.trim() || madrasaName,
      madrasaRegNo: profileForm.madrasaRegNo.trim(),
      madrasaPlace: profileForm.madrasaPlace.trim(),
      madrasaWhatsapp: profileForm.madrasaWhatsapp.trim(),
      academicYear: profileForm.academicYear.trim() || academicYear,
    });
    setIsProfileDirty(false);
    void onEnsureSnapshotPublished?.();
    if (!silent) {
      showToast("മദ്റസ പ്രൊഫൈൽ സെൻട്രൽ ഹബ്ബിലും തർബിയ്യത്തിലും അപ്‌ഡേറ്റ് ചെയ്തു!");
    }
  };

  const handleSaveMadrasaSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSadarView) return;
    setPendingHubConfirm({
      title: "മദ്റസ പ്രൊഫൈൽ മാറ്റങ്ങൾ സേവ് ചെയ്യണോ?",
      description: "ഈ വിവരങ്ങൾ സെൻട്രൽ ഹബ്ബിലും തർബിയ്യത്ത് പോർട്ടലുകളിലും അപ്‌ഡേറ്റ് ആകും.",
      confirmLabel: "സേവ് ചെയ്യുക",
      onConfirm: executeSaveMadrasaSettings,
    });
  };

  const hasUnsavedProfile = Boolean(
    isProfileDirty && (
      (profileForm.madrasaName || "").trim() !== (madrasaName || "").trim() ||
      (profileForm.madrasaRegNo || "").trim() !== (madrasaRegNo || "").trim() ||
      (profileForm.madrasaPlace || "").trim() !== (madrasaPlace || "").trim() ||
      (profileForm.madrasaWhatsapp || "").trim() !== (madrasaWhatsapp || "").trim() ||
      (profileForm.academicYear || "").trim() !== (academicYear || "").trim()
    )
  );

  const exitUsthadPreview = () => {
    onUsthadSessionChange(null);
    setFilterClass("All");
    setFilterDivision("All");
    showToast("സദർ അഡ്മിൻ മോഡിലേക്ക് മടങ്ങി.");
  };

  const getDirectUsthadLink = (u: CentralUsthad): string | null => {
    if (!institutionUid || institutionUid.startsWith("demo_")) {
      showToast("മറ്റു ഫോണുകളിലേക്ക് ക്ലൗഡ് ലിങ്ക് അയക്കാൻ ആദ്യം സദർ അക്കൗണ്ടിൽ ലോഗിൻ ചെയ്യുക.");
      return null;
    }
    return buildUsthadPortalUrl(institutionUid, u.id);
  };

  const copyUsthadLoginLink = async (u: CentralUsthad) => {
    const directUrl = getDirectUsthadLink(u);
    if (!directUrl) return;
    const scopeSummary = formatUsthadAssignmentsSummary(u);
    const text =
      `*${madrasaName || "Madrasa"} — ഉസ്താദ് ലോഗിൻ*\n` +
      `ഉസ്താദ്: ${u.name} (${scopeSummary})\n` +
      `PIN: ${u.pin}\n` +
      `ലിങ്ക്: ${directUrl}`;
    const copiedUrl = await copyTextToClipboard(directUrl);
    if (copiedUrl) {
      setCopiedUsthadId(u.id);
      setTimeout(() => setCopiedUsthadId((prev) => (prev === u.id ? null : prev)), 2500);
      showToast(`${u.name} ഉസ്താദിന്റെ PIN പോർട്ടൽ ലിങ്ക് കോപ്പി ചെയ്തു!`);
      return;
    }
    const copiedFull = await copyTextToClipboard(text);
    if (copiedFull) {
      setCopiedUsthadId(u.id);
      setTimeout(() => setCopiedUsthadId((prev) => (prev === u.id ? null : prev)), 2500);
      showToast("ലിങ്ക് കോപ്പി ചെയ്തു!");
      return;
    }
    showToast("കോപ്പി ആയില്ല — ലിങ്ക് നേരിട്ട് തിരഞ്ഞെടുക്കുക: " + directUrl);
  };

  const shareUsthadOnWhatsApp = (u: CentralUsthad) => {
    const directUrl = getDirectUsthadLink(u);
    if (!directUrl) return;
    const scopeSummary = formatUsthadAssignmentsSummary(u);
    const msg =
      `*${madrasaName || "Madrasa"} — ഉസ്താദ് PIN പോർട്ടൽ*\n\n` +
      `അസ്സലാമു അലൈക്കും,\n` +
      `ഉസ്താദ്: *${u.name}*\n` +
      `ചുമതല: *${scopeSummary}*\n` +
      `ലോഗിൻ PIN: *${u.pin}*\n\n` +
      `താഴെ കാണുന്ന ലിങ്കിൽ ക്ലിക്ക് ചെയ്ത് ഈ PIN നൽകി നിങ്ങളുടെ ക്ലാസിലെ കുട്ടികൾ, മാർക്ക് എൻട്രി, തർബിയ്യത്ത് എന്നിവ കൈകാര്യം ചെയ്യാം:\n${directUrl}`;
    const waUrl = buildWhatsAppShareUrl(u.phone, msg).url;
    const a = document.createElement("a");
    a.href = waUrl;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.click();
  };

  const getDivisionsOptionsForClass = (cls: string): string[] => {
    const arr = classDivisionsMap[cls] || [];
    const set = new Set<string>(["A", "B", "C"]);
    arr.forEach((d) => d.division && set.add(normalizeHubDivision(d.division)));
    students.forEach((s) => {
      if (normalizeHubClass(s.classLevel) === cls && s.division) {
        set.add(normalizeHubDivision(s.division));
      }
    });
    return Array.from(set).sort();
  };

  return (
    <div
      className={`min-h-screen flex flex-col pb-24 md:pb-10 ${
        isDark ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900"
      }`}
    >
      {/* COMPACT STICKY HEADER */}
      <header
        className={`sticky top-0 z-30 h-13 sm:h-14 border-b px-2.5 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-2 transition ${
          isDark
            ? "bg-slate-900/95 border-slate-800 backdrop-blur-md"
            : "bg-white/95 border-slate-200 backdrop-blur-md"
        }`}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="min-w-0">
            <h1 className="text-xs sm:text-base font-extrabold truncate leading-tight">
              {madrasaName || "മദ്റസ സെൻട്രൽ ഹബ്"}
            </h1>
            <p className={`text-[10px] sm:text-[11px] truncate ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              {activeUsthadSession
                ? `ഉസ്താദ്: ${activeUsthadSession.name} · ${formatUsthadAssignmentsSummary(activeUsthadSession)}`
                : `സെൻട്രൽ കമാൻഡ് ഹബ് · ${academicYear}`}
            </p>
          </div>
        </div>

        {/* Desktop inline navigation tabs */}
        <nav className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          {(
            [
              { id: "hub", label: "ഹബ്" },
              { id: "students", label: "കുട്ടികൾ" },
              { id: "usthads", label: "ഉസ്താദുമാർ" },
              { id: "madrasa", label: "മദ്റസ" },
            ] as { id: HubTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                activeTab === t.id
                  ? isDark
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-white text-slate-900 shadow-xs"
                  : isDark
                  ? "text-slate-300 hover:text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {sheetsConnected && !isDemoMode && onPullFromCloud && (
            <button
              type="button"
              disabled={isCloudSyncing}
              onClick={() => onPullFromCloud()}
              className={`min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 ${
                isDark
                  ? "border-slate-700 bg-slate-900 text-sky-300 hover:bg-slate-800"
                  : "border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100"
              }`}
              title="മറ്റു ഡിവൈസുകളിലെ മാറ്റങ്ങൾ ഇപ്പോൾ ലോഡ് ചെയ്യുക"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isCloudSyncing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">{isCloudSyncing ? "പുതുക്കുന്നു..." : "പുതുക്കുക"}</span>
            </button>
          )}
          {hasSyncConflict && onOpenSyncConflict && (
            <button
              type="button"
              onClick={onOpenSyncConflict}
              className={`min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                isDark
                  ? "border-amber-700 bg-amber-950/60 text-amber-300 hover:bg-amber-900/60"
                  : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
              }`}
              title="സിങ്ക് കോൺഫ്ലിക്റ്റ് വിവരങ്ങൾ കാണുക"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">സിങ്ക് വിവരങ്ങൾ</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBackToLanding}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              isDark
                ? "border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
            title="പ്രധാന പേജിലേക്ക് മടങ്ങുക"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">ഹോം</span>
          </button>
          {!activeUsthadSession && onSadarLogout && (
            <button
              type="button"
              onClick={() => {
                setPendingHubConfirm({
                  title: "സദർ അക്കൗണ്ടിൽ നിന്ന് ലോഗൗട്ട് ചെയ്യണോ?",
                  description: "ലോഗൗട്ട് ചെയ്യുന്നതിന് മുമ്പ് മാറ്റങ്ങൾ ക്ലൗഡ് സെർവറിലേക്ക് സേവ് ചെയ്തിട്ടുണ്ടെന്ന് ഉറപ്പുവരുത്തുക.",
                  confirmLabel: "ലോഗൗട്ട്",
                  onConfirm: () => onSadarLogout(),
                });
              }}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                isDark
                  ? "border-rose-900/60 bg-rose-950/40 text-rose-300 hover:bg-rose-900/60"
                  : "border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100"
              }`}
              title="സദർ ഉസ്താദ് ലോഗൗട്ട്"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">ലോഗൗട്ട്</span>
            </button>
          )}
        </div>
      </header>

      {/* PERSISTENT USTHAD PREVIEW EXIT STRIP (NEVER TRAPS SADAR) */}
      {activeUsthadSession && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-3 sm:px-6 py-2 flex items-center justify-between gap-3">
          <div className="min-w-0 text-xs font-bold text-amber-900 dark:text-amber-200 truncate">
            പ്രിവ്യൂ: {activeUsthadSession.name} · {formatUsthadAssignmentsSummary(activeUsthadSession)}
          </div>
          <button
            type="button"
            onClick={exitUsthadPreview}
            className="min-h-[38px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 cursor-pointer transition whitespace-nowrap"
          >
            സദർ മോഡിലേക്ക് മടങ്ങുക
          </button>
        </div>
      )}

      {/* CONDITIONAL AMBER PENDING CLOUD SYNC BANNER */}
      {isCloudSyncPending && (
        <div className="max-w-6xl mx-auto w-full px-4 pt-3">
          <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
            <div className="flex items-start gap-2.5 min-w-0">
              <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold">
                  ⏳ മാറ്റങ്ങൾ ഫോണിൽ സൂക്ഷിച്ചു · ക്ലൗഡ് സിങ്ക് ബാക്കി
                </p>
                <p className="text-[11px] text-amber-800">
                  നെറ്റ്‌വർക്ക് വരുമ്പോൾ സിങ്ക് ആകും, അല്ലെങ്കിൽ ഉടൻ സിങ്ക് ചെയ്യാൻ ബട്ടൺ അമർത്തുക.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {hasSyncConflict && onOpenSyncConflict && (
                <button
                  type="button"
                  onClick={onOpenSyncConflict}
                  className="min-h-[36px] px-3 rounded-xl border border-amber-400 bg-white hover:bg-amber-100 text-amber-950 text-xs font-extrabold cursor-pointer shrink-0"
                >
                  വിവരങ്ങൾ കാണുക
                </button>
              )}
              {(onRetryCloudSync || onSyncToCloud) && (
                <button
                  type="button"
                  disabled={isCloudSyncing}
                  onClick={() => {
                    if (onRetryCloudSync) onRetryCloudSync();
                    else onSyncToCloud?.();
                  }}
                  className="min-h-[36px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  {isCloudSyncing ? "സിങ്ക് ചെയ്യുന്നു..." : "ഇപ്പോൾ സിങ്ക് ചെയ്യുക"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TOAST FEEDBACK */}
      {toastMsg && (
        <div className="max-w-6xl mx-auto w-full px-4 pt-3">
          <EnterpriseToast
            message={toastMsg}
            type={toastMsg.startsWith("⏳") ? "warning" : "success"}
            onDismiss={() => setToastMsg(null)}
          />
        </div>
      )}

      {/* MAIN SCROLLABLE CONTAINER */}
      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 pt-5 space-y-6 flex-1">
        {/* ==================== TAB 1: HUB OVERVIEW ==================== */}
        {activeTab === "hub" && (
          <div className="space-y-6">
            {/* LOCKED USTHAD SECURITY ALERT BANNER */}
            {isSadarView && lockedUsthadsList.length > 0 && !isLockedAlertDismissed && (
              <section
                className={`p-4 sm:p-5 rounded-3xl border-2 space-y-3.5 ${
                  isDark
                    ? "bg-rose-950/35 border-rose-800/80 text-rose-100"
                    : "bg-rose-50/90 border-rose-300 text-rose-950 shadow-2xs"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                      <ShieldAlert className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-extrabold tabular-nums">
                        സുരക്ഷാ മുന്നറിയിപ്പ്: {lockedUsthadsList.length} ഉസ്താദ് അക്കൗണ്ട് ലോക്ക് ആയിട്ടുണ്ട്
                      </h2>
                      <p className={`text-xs mt-0.5 leading-relaxed ${isDark ? "text-rose-200" : "text-rose-800"}`}>
                        തുടർച്ചയായി തെറ്റായ PIN നൽകിയതിനാൽ അക്കൗണ്ടുകൾ ലോക്ക് ചെയ്തു. താഴെ നിന്ന് അൺലോക്ക് ചെയ്ത് പുതിയ 6 അക്ക PIN നൽകുക.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={() => setActiveTab("usthads")}
                      className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      ഉസ്താദ് പട്ടിക കാണുക
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsLockedAlertDismissed(true)}
                      className="min-h-[42px] px-3 rounded-xl border border-rose-300 dark:border-rose-700 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-xs font-bold text-rose-800 dark:text-rose-200 cursor-pointer flex items-center gap-1"
                      title="മുന്നറിയിപ്പ് തൽക്കാലം മറയ്ക്കുക"
                    >
                      <X className="w-4 h-4" />
                      <span>മറയ്ക്കുക</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {lockedUsthadsList.map((lu) => (
                    <div
                      key={lu.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                        isDark ? "bg-slate-900/90 border-rose-800/60" : "bg-white border-rose-200"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">{lu.name}</p>
                        <p className={`text-[11px] truncate ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                          {lu.classLevel}{lu.division && lu.division !== "All" ? ` · ഡിവിഷൻ ${lu.division}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openUnlockModal(lu)}
                        className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>അൺലോക്ക് & പുതിയ PIN</span>
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {isSadarView && lockedUsthadsList.length > 0 && isLockedAlertDismissed && (
              <div className="flex items-center justify-between p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs">
                <span className="font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{lockedUsthadsList.length} ഉസ്താദ് അക്കൗണ്ട് ലോക്ക് ആണ്</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsLockedAlertDismissed(false)}
                  className="font-extrabold text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  വിവരങ്ങൾ കാണിക്കുക →
                </button>
              </div>
            )}

            {/* FIRST-TIME TOP SETUP BAR & DEMO CONVERSION */}
            {isSadarView && (isDemoMode || !madrasaName.trim() || stats.globalActive === 0) && !setupBarDismissed && (
              <section
                className={`p-4 sm:p-5 rounded-3xl border space-y-3.5 ${
                  isDark
                    ? "bg-emerald-950/35 border-emerald-800/70"
                    : "bg-emerald-50/75 border-emerald-200 shadow-2xs"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                        {isDemoMode
                          ? "ഡെമോ മദ്റസ സജീവമാണ് — പ്രാരംഭ സെറ്റപ്പ് (Let's Start)"
                          : "പ്രാരംഭ സെറ്റപ്പ് — മദ്റസ പ്രൊഫൈൽ സജ്ജീകരിക്കൂ"}
                      </h2>
                      <p className={`text-xs leading-relaxed ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                        {isDemoMode
                          ? "സാമ്പിൾ വിവരങ്ങളിലൂടെ തർബിയ്യത്ത് ടേമുകളും പോർട്ടലുകളും പരീക്ഷിച്ചു നോക്കാം. സ്വന്തം മദ്റസ തുടങ്ങാൻ 01, 02 ക്രമീകരണങ്ങൾ പൂരിപ്പിച്ചാൽ മതി."
                          : "ആദ്യമായി 01 പ്രൊഫൈലും 02 ക്ലാസ് & ഡിവിഷനും സജ്ജമാക്കൂ."}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSetupBarDismissed(true);
                      setDemoOnboardingDismissed(true);
                    }}
                    aria-label="സെറ്റപ്പ് ബാർ മറയ്ക്കുക"
                    className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-white/60 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => jumpToMadrasaSection("profile")}
                    className={`min-h-[44px] px-4 rounded-2xl border text-xs font-extrabold flex items-center gap-2 cursor-pointer transition ${
                      isDark
                        ? "bg-slate-900 border-slate-700 text-white hover:border-emerald-500"
                        : "bg-white border-emerald-200 text-emerald-950 hover:border-emerald-400"
                    }`}
                  >
                    <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>01. മദ്റസ പ്രൊഫൈൽ</span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  {isDemoMode && onStartFreshMadrasa && (
                    <button
                      type="button"
                      onClick={() =>
                        setPendingHubConfirm({
                          title: "ഡെമോ വിവരങ്ങൾ മാറ്റി സ്വന്തം മദ്റസ തുടങ്ങണോ?",
                          description:
                            "സാമ്പിൾ വിദ്യാർത്ഥികളെയും ഉസ്താദുമാരെയും ഒഴിവാക്കി, നിങ്ങളുടെ മദ്റസയുടെ 01 പ്രൊഫൈൽ വിവരങ്ങൾ നൽകാൻ തുടങ്ങാം.",
                          confirmLabel: "അതെ, സ്വന്തം മദ്റസ തുടങ്ങുക",
                          onConfirm: () => {
                            onStartFreshMadrasa();
                            jumpToMadrasaSection("profile");
                            showToast("ഡെമോ നീക്കി! ഇനി നിങ്ങളുടെ മദ്റസ പ്രൊഫൈൽ പൂരിപ്പിക്കുക.");
                          },
                        })
                      }
                      className="min-h-[44px] px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer transition shadow-2xs"
                    >
                      <RotateCcw className="w-4 h-4 shrink-0" />
                      <span>ഡെമോ മാറ്റി സ്വന്തം മദ്റസ തുടങ്ങുക</span>
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* MISSING PASSWORD ATTENTION CARD (HOME TAB) */}
            {missingPasswordStudents.length > 0 && activePinSource !== "open_access" && (
              <section
                className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isDark
                    ? "bg-amber-950/35 border-amber-700/70 text-amber-200"
                    : "bg-amber-50 border-amber-300 text-amber-950"
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs sm:text-sm font-extrabold">
                      പ്രത്യേക ശ്രദ്ധ: {missingPasswordStudents.length} വിദ്യാർത്ഥികളുടെ പാസ്‌വേഡ് ഫീൽഡ് ({passwordFieldMeta.shortFieldMl}) ബ്ലാങ്കാണ്!
                    </p>
                    <p className={`text-[11px] leading-relaxed ${isDark ? "text-amber-300/90" : "text-amber-900/85"}`}>
                      തിരഞ്ഞെടുത്ത പാസ്‌വേഡ് ({passwordFieldMeta.fieldNameMl}) മാത്രമേ ലോഗിനിന് പ്രവർത്തിക്കൂ. വിവരം ബ്ലാങ്കായ കുട്ടികൾക്ക് പോർട്ടലിൽ പ്രവേശിക്കാൻ ഉടൻ തന്നെ വിവരം ചേർക്കുക.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFilterStatus("active");
                    setFilterMissingPasswordOnly(true);
                    setActiveTab("students");
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer transition"
                >
                  <span>ബ്ലാങ്കായ കുട്ടികളെ കാണുക ({missingPasswordStudents.length})</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </section>
            )}

            {/* TOP QUICK LAUNCH RAIL - CENTRAL HUB & TARBIYAH + PORTALS */}
            <section className="space-y-2">
              <div className="grid grid-cols-5 gap-1 sm:gap-2.5 w-full px-0.5">
                <button
                  type="button"
                  onClick={() => onLaunchSuite("tarbiyah")}
                  className="w-full py-2 px-1 sm:py-3 sm:px-2 rounded-xl sm:rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-black flex flex-col items-center justify-center text-center gap-1 shadow-xs border border-sky-700 transition cursor-pointer active:scale-95"
                >
                  <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-white/15 flex items-center justify-center text-white">
                    <HeartHandshake className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-black leading-tight truncate w-full">തർബിയ്യത്ത്</span>
                  <span className="text-[10px] sm:text-[11px] font-bold opacity-90 truncate w-full hidden xs:block">മൂല്യനിർണ്ണയം</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("students")}
                  className={`w-full py-2 px-1 sm:py-3 sm:px-2 rounded-xl sm:rounded-2xl border flex flex-col items-center justify-center text-center gap-1 shadow-xs transition cursor-pointer active:scale-95 ${
                    isDark
                      ? "bg-slate-900 border-slate-800 hover:border-emerald-500 text-white"
                      : "bg-white border-slate-200 hover:border-emerald-400 text-slate-900"
                  }`}
                >
                  <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
                    <Users className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-black leading-tight truncate w-full">കുട്ടികൾ</span>
                  <span className="text-[10px] sm:text-[11px] text-emerald-600 dark:text-emerald-400 font-bold truncate w-full hidden xs:block tabular-nums">{stats.totalActive} പേർ</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("usthads")}
                  className={`w-full py-2 px-1 sm:py-3 sm:px-2 rounded-xl sm:rounded-2xl border flex flex-col items-center justify-center text-center gap-1 shadow-xs transition cursor-pointer active:scale-95 ${
                    isDark
                      ? "bg-slate-900 border-slate-800 hover:border-indigo-500 text-white"
                      : "bg-white border-slate-200 hover:border-indigo-400 text-slate-900"
                  }`}
                >
                  <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center">
                    <UserCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-black leading-tight truncate w-full">ഉസ്താദുമാർ</span>
                  <span className="text-[10px] sm:text-[11px] text-indigo-600 dark:text-indigo-400 font-bold truncate w-full hidden xs:block tabular-nums">{stats.usthadsCount} പേർ</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenUsthadPortal?.()}
                  className={`w-full py-2 px-1 sm:py-3 sm:px-2 rounded-xl sm:rounded-2xl border flex flex-col items-center justify-center text-center gap-1 shadow-xs transition cursor-pointer active:scale-95 ${
                    isDark
                      ? "bg-slate-900 border-slate-800 hover:border-amber-500 text-white"
                      : "bg-white border-slate-200 hover:border-amber-400 text-slate-900"
                  }`}
                >
                  <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-black leading-tight truncate w-full">ഉസ്താദ്</span>
                  <span className="text-[10px] sm:text-[11px] text-amber-600 dark:text-amber-400 font-bold truncate w-full hidden xs:block">പോർട്ടൽ</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenParentPortal?.()}
                  className={`w-full py-2 px-1 sm:py-3 sm:px-2 rounded-xl sm:rounded-2xl border flex flex-col items-center justify-center text-center gap-1 shadow-xs transition cursor-pointer active:scale-95 ${
                    isDark
                      ? "bg-slate-900 border-slate-800 hover:border-teal-500 text-white"
                      : "bg-white border-slate-200 hover:border-teal-400 text-slate-900"
                  }`}
                >
                  <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-600 flex items-center justify-center">
                    <KeyRound className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-black leading-tight truncate w-full">പാരന്റ്</span>
                  <span className="text-[10px] sm:text-[11px] text-teal-600 dark:text-teal-400 font-bold truncate w-full hidden xs:block">പോർട്ടൽ</span>
                </button>
              </div>
            </section>

            {/* 4-COLUMN KPI SUMMARY - COMPACT DENSITY */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setActiveTab("students")}
                className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl border text-left transition cursor-pointer ${
                  isDark ? "bg-slate-900 border-slate-800 hover:border-emerald-700" : "bg-white border-slate-200 hover:border-emerald-300"
                }`}
              >
                <p className={`text-[11px] sm:text-xs font-medium ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  സജീവ വിദ്യാർത്ഥികൾ
                </p>
                <p className="text-xl sm:text-2xl font-black mt-0.5 tabular-nums">{stats.totalActive}</p>
                <p className={`text-[10px] sm:text-[11px] mt-0.5 tabular-nums ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  ആൺ {stats.boys} · പെൺ {stats.girls}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("usthads")}
                className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl border text-left transition cursor-pointer ${
                  isDark ? "bg-slate-900 border-slate-800 hover:border-sky-700" : "bg-white border-slate-200 hover:border-sky-300"
                }`}
              >
                <p className={`text-[11px] sm:text-xs font-medium ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  ക്ലാസ് ഉസ്താദുമാർ
                </p>
                <p className="text-xl sm:text-2xl font-black mt-0.5 tabular-nums">{stats.usthadsCount}</p>
                <p className={`text-[10px] sm:text-[11px] mt-0.5 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  ഏകീകൃത PIN ആക്സസ്
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("madrasa")}
                className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl border text-left transition cursor-pointer ${
                  isDark ? "bg-slate-900 border-slate-800 hover:border-amber-700" : "bg-white border-slate-200 hover:border-amber-300"
                }`}
              >
                <p className={`text-[11px] sm:text-xs font-medium ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  സജീവ ക്ലാസുകൾ
                </p>
                <p className="text-xl sm:text-2xl font-black mt-0.5 tabular-nums">{stats.activeClasses.length}</p>
                <p className={`text-[10px] sm:text-[11px] mt-0.5 truncate ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  {stats.activeClasses.slice(0, 3).join(" · ") || "ക്ലാസ് 1 - 12"}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onSyncToCloud?.()}
                className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl border text-left transition cursor-pointer ${
                  isDark ? "bg-slate-900 border-slate-800 hover:border-sky-700" : "bg-white border-slate-200 hover:border-sky-300"
                }`}
              >
                <p className={`text-[11px] sm:text-xs font-medium ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  ക്ലൗഡ് സിങ്ക് & രജിസ്റ്റർ
                </p>
                <p
                  className={`text-sm sm:text-base font-black mt-1 truncate ${
                    !sheetsConnected
                      ? "text-amber-600 dark:text-amber-400"
                      : isCloudSyncing
                      ? "text-sky-600 dark:text-sky-400"
                      : isCloudSyncPending
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {!sheetsConnected
                    ? "ലോക്കൽ മോഡ്"
                    : isCloudSyncing
                    ? "സിങ്ക് ചെയ്യുന്നു..."
                    : isCloudSyncPending
                    ? "സിങ്ക് ബാക്കി (ടാപ്പ് ചെയ്യുക)"
                    : "സെർവർ സിങ്ക് സജീവം"}
                </p>
                <p className={`text-[10px] sm:text-[11px] mt-0.5 tabular-nums ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  {deletedStudentIds.length} നീക്കം · {stats.archivedCount} ആർക്കൈവ്
                </p>
              </button>
            </section>

            {/* VISUAL CLASS STRENGTH & GENDER DISTRIBUTION CHART */}
            {stats.activeClasses.length > 0 && (() => {
              const classBreakdown = stats.activeClasses.map((cls) => {
                const list = students.filter(
                  (s) => s.isActive !== false && normalizeHubClass(s.classLevel) === cls
                );
                const boys = list.filter((s) => s.gender === "Male").length;
                const girls = list.filter((s) => s.gender === "Female").length;
                return { cls, total: list.length, boys, girls };
              });
              const maxClsCount = Math.max(1, ...classBreakdown.map((c) => c.total));
              return (
                <section
                  className={`p-4 sm:p-5 rounded-3xl border space-y-3.5 ${
                    isDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold">ക്ലാസ് തിരിച്ചുള്ള വിദ്യാർത്ഥി നിലവാരം</h3>
                      <p className={`text-xs mt-0.5 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                        ഓരോ ക്ലാസിലെയും ആൺകുട്ടികളുടെയും പെൺകുട്ടികളുടെയും എണ്ണം (ക്ലിക്ക് ചെയ്താൽ ലിസ്റ്റ് തുറക്കാം)
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-bold">
                      <span className="flex items-center gap-1.5 text-sky-700 dark:text-sky-300">
                        <span className="w-2.5 h-2.5 rounded-xs bg-sky-600 inline-block" />
                        ആൺ ({stats.boys})
                      </span>
                      <span className="flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                        <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                        പെൺ ({stats.girls})
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {classBreakdown.map((item) => {
                      const boysPct = (item.boys / maxClsCount) * 100;
                      const girlsPct = (item.girls / maxClsCount) * 100;
                      return (
                        <button
                          key={item.cls}
                          type="button"
                          onClick={() => {
                            setFilterClass(item.cls);
                            setFilterDivision("All");
                            setActiveTab("students");
                          }}
                          className={`p-3 rounded-2xl border text-left transition cursor-pointer space-y-2 ${
                            isDark
                              ? "bg-slate-950 border-slate-800 hover:border-emerald-700"
                              : "bg-slate-50 border-slate-200 hover:border-emerald-400"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-extrabold">{item.cls}</span>
                            <span className="font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                              {item.total} ({item.boys} ആ · {item.girls} പെ)
                            </span>
                          </div>
                          <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                            {item.boys > 0 && (
                              <div
                                className="h-full bg-sky-600 transition-all"
                                style={{ width: `${boysPct}%` }}
                              />
                            )}
                            {item.girls > 0 && (
                              <div
                                className="h-full bg-rose-500 transition-all"
                                style={{ width: `${girlsPct}%` }}
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })()}

            {/* QUICK ENTRY & DATA HYGIENE BAR */}
            <section
              className={`p-4 sm:p-5 rounded-3xl border space-y-3 ${
                isDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">വേഗത്തിലുള്ള വിദ്യാർത്ഥി എൻട്രി & ഇമ്പോർട്ട്</h3>
                  <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                    സീറ്റിംഗിൽ പോകാതെ തന്നെ നേരിട്ട് കുട്ടികളെ ചേർക്കാം. 17 ഫീൽഡുകൾ അടങ്ങിയ സാമ്പിൾ Excel ലഭ്യമാണ്.
                  </p>
                </div>
                {lastSyncedTime && (
                  <span className={`text-[11px] tabular-nums ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                    അവസാന സിങ്ക്: {lastSyncedTime}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {canEditStudents && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickEditStudent(null);
                      setQuickSheetMode("batch_names");
                      setIsQuickSheetOpen(true);
                    }}
                    className="min-h-[48px] px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span>ക്ലാസ് തിരിച്ച് പേരുകൾ ചേർക്കുക</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenSamasthaImporter}
                  className={`min-h-[48px] px-4 rounded-2xl border font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition ${
                    isDark ? "bg-slate-800 border-slate-700 hover:bg-slate-700" : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Upload className="w-4 h-4 text-sky-500 shrink-0" />
                  <span>സമസ്ത CSV / Excel അപ്‌ലോഡ്</span>
                </button>
              </div>
            </section>

            {/* UNIFIED PARENT PORTAL SHARE & QR CENTER */}
            <section
              className={`p-4 sm:p-5 rounded-3xl border space-y-3 ${
                isDark
                  ? "bg-gradient-to-br from-emerald-950/60 to-slate-900 border-emerald-800/70"
                  : "bg-gradient-to-br from-emerald-50 to-white border-emerald-200"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <QrCode className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold">ഏകീകൃത പാരന്റ് & സ്റ്റുഡന്റ് പോർട്ടൽ — ലിങ്ക് ഷെയർ സെന്റർ</h3>
                    <p className={`text-xs mt-0.5 ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                      തർബിയ്യത്ത് നിരന്തര മൂല്യനിർണ്ണയം — എല്ലാം ഒറ്റ ലിങ്കിൽ. പൊതു ലിങ്ക്, ക്ലാസ് ഗ്രൂപ്പ് ലിങ്ക്, കുട്ടിയുടെ വ്യക്തിഗത ലിങ്ക് (QR സഹിതം).
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setShareModalConfig({
                      isOpen: true,
                      initialScope: "madrasa",
                    })
                  }
                  className="min-h-[46px] px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>മദ്റസ പൊതു ലിങ്ക് & QR</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setShareModalConfig({
                      isOpen: true,
                      initialScope: "class",
                      initialClass: filterClass !== "All" ? filterClass : "Class 1",
                      initialDivision: filterDivision,
                    })
                  }
                  className={`min-h-[46px] px-4 rounded-2xl border font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition ${
                    isDark ? "bg-slate-800 border-slate-700 hover:bg-slate-700" : "bg-white border-emerald-200 hover:bg-emerald-50 text-emerald-900"
                  }`}
                >
                  <Users className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>ക്ലാസ് ഗ്രൂപ്പ് ലിങ്ക്</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setShareModalConfig({
                      isOpen: true,
                      initialScope: "student",
                      initialClass: filterClass !== "All" ? filterClass : "Class 1",
                      initialDivision: filterDivision,
                    })
                  }
                  className={`min-h-[46px] px-4 rounded-2xl border font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition ${
                    isDark ? "bg-slate-800 border-slate-700 hover:bg-slate-700" : "bg-white border-emerald-200 hover:bg-emerald-50 text-emerald-900"
                  }`}
                >
                  <KeyRound className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>കുട്ടിയുടെ വ്യക്തിഗത ലിങ്ക് + PIN</span>
                </button>
              </div>
            </section>

            {/* TARBIYAH 1 TO 12 CYCLES & SADAR PENDING TRACKER (SADAR VIEW) */}
            {isSadarView && (
              <section
                className={`p-4 sm:p-5 rounded-3xl border space-y-4 ${
                  isDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-600 flex items-center justify-center shrink-0">
                        <HeartHandshake className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        തർബിയ്യത്ത് & നിരന്തര മൂല്യനിർണ്ണയ ലൈവ് ട്രാക്കർ
                      </h3>
                      <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
                        · തർബിയ്യത്ത് ടേം
                      </span>
                    </div>
                    <p className={`text-xs mt-1 tabular-nums ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                      {tarbiyahTrackerData.cycle?.title || "തർബിയ്യത്ത് ടേമുകളൊന്നുമില്ല"} · പൂർത്തീകരണം: {tarbiyahTrackerData.totalEvaluated}/{tarbiyahTrackerData.totalStudents} ({tarbiyahTrackerData.overallPct}%) · പൂർത്തിയായ ക്ലാസ്സുകൾ: {tarbiyahTrackerData.completedClassesCount}/{tarbiyahTrackerData.classRows.length}
                    </p>
                    {tarbiyahTrackerData.cycle && (tarbiyahTrackerData.cycle.parentDeadline || tarbiyahTrackerData.cycle.teacherDeadline) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-3">
                        {tarbiyahTrackerData.cycle.isParentWindowOpen !== false &&
                          tarbiyahTrackerData.cycle.parentDeadline && (
                            <LiveCountdownTimer
                              target={tarbiyahTrackerData.cycle.parentDeadline}
                              label="പാരന്റ്:"
                              variant="compact"
                              tone="teal"
                              expiredLabel="സമയം കഴിഞ്ഞു"
                              onRefresh={handleInPlaceTimerRefresh}
                            />
                          )}
                        {tarbiyahTrackerData.cycle.isTeacherWindowOpen !== false &&
                          tarbiyahTrackerData.cycle.teacherDeadline && (
                            <LiveCountdownTimer
                              target={tarbiyahTrackerData.cycle.teacherDeadline}
                              label="ഉസ്താദ്:"
                              variant="compact"
                              tone="indigo"
                              expiredLabel="സമയം കഴിഞ്ഞു"
                              onRefresh={handleInPlaceTimerRefresh}
                            />
                          )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nextHidden = !isTarbiyahTrackerHidden;
                        setIsTarbiyahTrackerHidden(nextHidden);
                        try { localStorage.setItem("madrasa_tarbiyah_tracker_hidden", String(nextHidden)); } catch {}
                      }}
                      className="min-h-[44px] text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-bold px-2.5 cursor-pointer"
                    >
                      {isTarbiyahTrackerHidden ? "കാണിക്കുക" : "ചുരുക്കുക"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onLaunchSuite("tarbiyah")}
                      className="min-h-[44px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-xs shrink-0"
                    >
                      <HeartHandshake className="w-3.5 h-3.5" />
                      <span>തർബിയ്യത്ത് സ്യൂട്ട് തുറക്കുക</span>
                    </button>
                  </div>
                </div>

                {!isTarbiyahTrackerHidden && (
                  <div className="space-y-3">
                    {/* CYCLES SWITCHER BAR */}
                    {tarbiyahTrackerData.cyclesList.length > 0 ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-2xl bg-sky-50/60 dark:bg-slate-800/60 border border-sky-100 dark:border-slate-800">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300 px-2 shrink-0">
                            തർബിയ്യത്ത് ടേം:
                          </span>
                          {tarbiyahTrackerData.cyclesList.map((cy, idx) => {
                            const isCur = tarbiyahTrackerData.effCycleId === cy.id;
                            const termTitle = cy.title?.trim() || (idx === 0 ? "തർബിയ്യത്ത് ടേം" : `തർബിയ്യത്ത് ടേം ${idx + 1}`);
                            return (
                              <button
                                key={cy.id}
                                type="button"
                                onClick={() => setTarbiyahTrackerCycleId(cy.id)}
                                className={`min-h-[40px] px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                                  isCur
                                    ? "bg-sky-600 text-white shadow-xs"
                                    : isDark
                                    ? "text-slate-300 hover:bg-slate-700"
                                    : "text-slate-700 hover:bg-white"
                                }`}
                              >
                                <span className="max-w-[160px] truncate">{termTitle}</span>
                                {cy.id === tarbiyahTrackerData.activeCycleId && (
                                  <span className={`text-[10px] ${isCur ? "text-sky-100" : "text-sky-700 dark:text-sky-300"}`}>
                                    · സജീവം
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-2 tabular-nums">
                          {tarbiyahTrackerData.classRows.length > 0 && (
                            <span>ആകെ പെൻഡിങ്: {tarbiyahTrackerData.totalStudents - tarbiyahTrackerData.totalEvaluated} കുട്ടികൾ</span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
                        നിലവിൽ സജീവ തർബിയ്യത്ത് ടേമുകൾ ഒന്നും നിർമ്മിച്ചിട്ടില്ല. “തർബിയ്യത്ത് സ്യൂട്ട് തുറക്കുക” വഴി പുതിയ ടേം ആരംഭിക്കാം.
                      </div>
                    )}

                    {/* CLASS-BY-CLASS TARBIYAH PROGRESS TABLE */}
                    {tarbiyahTrackerData.cyclesList.length > 0 && (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                      {tarbiyahTrackerData.classRows.map((row) => {
                        const isDone = row.studentCount > 0 && row.pendingCount === 0;
                        const isPartial = row.evaluatedCount > 0 && row.pendingCount > 0;
                        return (
                          <div
                            key={row.classLevel}
                            className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-extrabold">{row.classLevel}</span>
                                <span
                                  className={`text-xs font-bold ${
                                    isDone
                                      ? "text-emerald-700 dark:text-emerald-300"
                                      : isPartial
                                      ? "text-amber-700 dark:text-amber-300"
                                      : "text-slate-500 dark:text-slate-400"
                                  }`}
                                >
                                  · {isDone ? "✓ പൂർത്തിയായി" : isPartial ? `${row.pendingCount} പെൻഡിങ്` : "ആരംഭിച്ചിട്ടില്ല"}
                                </span>
                              </div>

                              <p className={`text-xs tabular-nums ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                                മൂല്യനിർണ്ണയം: {row.evaluatedCount}/{row.studentCount} ({row.completionPct}%)
                                {row.assignedUsthad ? ` · ${row.assignedUsthad.name}` : " · ഉസ്താദിനെ നിശ്ചയിച്ചിട്ടില്ല"}
                              </p>

                              {/* MINI PROGRESS BAR */}
                              <div className="w-48 max-w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                <div
                                  className={`h-full transition-all duration-300 rounded-full ${
                                    isDone ? "bg-emerald-500" : isPartial ? "bg-amber-500" : "bg-slate-300"
                                  }`}
                                  style={{ width: `${row.completionPct}%` }}
                                />
                              </div>
                            </div>

                            {/* ACTIONS */}
                            <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                              {row.pendingCount > 0 && (
                                <a
                                  href={buildWhatsAppShareUrl(
                                    row.assignedUsthad?.phone,
                                    `അസ്സലാമു അലൈകും ${row.assignedUsthad?.name || "ഉസ്താദ്"},\n${madrasaName} തർബിയ്യത്ത് നിരന്തര മൂല്യനിർണ്ണയം (${tarbiyahTrackerData.cycle?.title || "തർബിയ്യത്ത് ടേം"}) - താങ്കളുടെ ക്ലാസിൽ (${row.classLevel}) ${row.pendingCount} കുട്ടികളുടെ എൻട്രി ബാക്കിയുണ്ട്. ദയവായി എത്രയും വേഗം പൂർത്തിയാക്കുമല്ലോ.\n\n- സദർ ഉസ്താദ്`
                                  ).url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-2xs"
                                  title="ക്ലാസ് ഉസ്താദിന് വാട്സാപ്പ് ഓർമ്മപ്പെടുത്തൽ അയക്കുക"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>ഓർമ്മപ്പെടുത്തൽ</span>
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* CONNECTED SUITE LAUNCHERS */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <h3 className="text-sm font-bold">ആപ്പുകളും പോർട്ടലുകളും (Tarbiyah & Portals)</h3>
                <span className={`text-[11px] font-semibold tabular-nums ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  {stats.totalActive} കുട്ടികൾ ·{" "}
                  {!sheetsConnected
                    ? "ലോക്കൽ മോഡ്"
                    : isCloudSyncing
                    ? "സിങ്ക് ചെയ്യുന്നു..."
                    : isCloudSyncPending
                    ? "സിങ്ക് ബാക്കി"
                    : "ക്ലൗഡ് സിങ്ക്ഡ്"}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => onLaunchSuite("tarbiyah")}
                  className={`p-5 rounded-3xl border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                    isDark ? "bg-slate-900 border-slate-800 hover:border-sky-600" : "bg-white border-slate-200 hover:border-sky-400"
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 flex items-center justify-center shrink-0">
                      <HeartHandshake className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-sm truncate">തർബിയ്യത്ത് ട്രാക്കർ (Tarbiyah)</h4>
                      <p className={`text-xs mt-1 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                        ടേം ക്രമീകരണം · രക്ഷിതാവ് & ഉസ്താദ് മൂല്യനിർണ്ണയം · റാങ്ക് പബ്ലിഷ്
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenUsthadPortal?.()}
                  className={`p-5 rounded-3xl border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                    isDark ? "bg-slate-900 border-slate-800 hover:border-amber-600" : "bg-white border-slate-200 hover:border-amber-400"
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-sm truncate">ഉസ്താദ് പോർട്ടൽ (Usthadh Portal)</h4>
                      <p className={`text-xs mt-1 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                        ക്ലാസ് ഉസ്താദ് PIN ലോഗിൻ · തർബിയ്യത്ത് എൻട്രി & കുട്ടികളുടെ വിവരങ്ങൾ
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenParentPortal?.()}
                  className={`p-5 rounded-3xl border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                    isDark ? "bg-slate-900 border-slate-800 hover:border-emerald-600" : "bg-white border-slate-200 hover:border-emerald-400"
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center shrink-0">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-sm truncate">പാരന്റ് പോർട്ടൽ (Parent Portal)</h4>
                      <p className={`text-xs mt-1 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                        രക്ഷിതാക്കളുടെ സ്വയം വിലയിരുത്തൽ · കുട്ടിയുടെ സ്കോർകാർഡ് & റാങ്ക്
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ==================== TAB 2: UNIVERSAL STUDENT DIRECTORY ==================== */}
        {activeTab === "students" && (
          <div className="space-y-4">
            {/* Toolbar & Filters */}
            <section
              className={`p-4 rounded-3xl border space-y-3 ${
                isDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">കേന്ദ്രീകൃത വിദ്യാർത്ഥി ഡയറക്ടറി</h2>
                  <p className={`text-xs tabular-nums ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                    കാണിക്കുന്നത്: {filteredStudents.length} കുട്ടികൾ · എഡിറ്റും ഡിലീറ്റും തർബിയ്യത്തിലും പോർട്ടലുകളിലും ഉടൻ അപ്‌ഡേറ്റ് ആകും
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canEditStudents && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickEditStudent(null);
                        setQuickSheetMode("batch_names");
                        setIsQuickSheetOpen(true);
                      }}
                      className="min-h-[40px] px-3.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>കുട്ടിയെ ചേർക്കുക</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setShareModalConfig({
                        isOpen: true,
                        initialScope: filterClass !== "All" ? "class" : "madrasa",
                        initialClass: filterClass !== "All" ? filterClass : "Class 1",
                        initialDivision: filterDivision,
                      })
                    }
                    className="min-h-[40px] px-3 rounded-xl border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>പാരന്റ് ലിങ്ക് & QR</span>
                  </button>
                  {isSadarView && (
                    <button
                      type="button"
                      onClick={() => {
                        const initSel: Record<string, boolean> = {};
                        autoSiblingGroups.forEach((g) => {
                          initSel[g.familyKey] = true;
                        });
                        setSelectedAutoFamilyKeys(initSel);
                        setIsAutoDetectFamiliesOpen(true);
                      }}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                        isDark ? "bg-slate-800 border-slate-700 text-indigo-300" : "bg-indigo-50 border-indigo-200 text-indigo-800 hover:bg-indigo-100"
                      }`}
                    >
                      <Users className="w-4 h-4" />
                      <span>സഹോദരങ്ങളെ കണ്ടെത്തുക ({autoSiblingGroups.length})</span>
                    </button>
                  )}
                </div>
              </div>

              {missingPasswordStudents.length > 0 && activePinSource !== "open_access" && (
                <div
                  className={`px-3.5 py-2.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    isDark
                      ? "bg-amber-950/35 border-amber-700/70 text-amber-200"
                      : "bg-amber-50 border-amber-300 text-amber-950"
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p className="text-xs font-bold leading-snug">
                      {missingPasswordStudents.length} വിദ്യാർത്ഥികളുടെ <span className="underline">{passwordFieldMeta.shortFieldMl}</span> ബ്ലാങ്കാണ് — ലോഗിൻ ചെയ്യുന്നതിന് ഇവരുടെ വിവരം ചേർക്കുക.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterStatus("active");
                      setFilterMissingPasswordOnly((prev) => !prev);
                    }}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold cursor-pointer shrink-0 transition ${
                      filterMissingPasswordOnly
                        ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                        : "bg-amber-600 hover:bg-amber-500 text-white"
                    }`}
                  >
                    {filterMissingPasswordOnly
                      ? "എല്ലാ കുട്ടികളെയും കാണുക"
                      : `ബ്ലാങ്കായവർ മാത്രം (${missingPasswordStudents.length})`}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div className="col-span-2 sm:col-span-2 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="പേര്, അഡ്മിഷൻ, ഫോൺ തിരയുക..."
                    className={`w-full min-h-[44px] pl-9 pr-3 rounded-xl border text-xs outline-none ${
                      isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200"
                    }`}
                  />
                </div>

                <select
                  value={lockedClass || filterClass}
                  disabled={Boolean(lockedClass)}
                  onChange={(e) => {
                    setFilterClass(e.target.value);
                    setFilterDivision("All");
                  }}
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold outline-none ${
                    isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  {!lockedClass && <option value="All">എല്ലാ ക്ലാസുകളും</option>}
                  {(activeUsthadSession ? getUsthadAssignedClasses(activeUsthadSession) : CLASSES_1_TO_12).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <select
                  value={lockedDiv || filterDivision}
                  disabled={Boolean(lockedDiv)}
                  onChange={(e) => setFilterDivision(e.target.value)}
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold outline-none ${
                    isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  {!lockedDiv && <option value="All">എല്ലാ ഡിവിഷനും</option>}
                  {availableDivisionsForFilter.map((d) => (
                    <option key={d} value={d}>
                      ഡിവിഷൻ {d}
                    </option>
                  ))}
                </select>

                <select
                  value={filterGender}
                  onChange={(e) => setFilterGender(e.target.value as any)}
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold outline-none ${
                    isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <option value="All">ആൺ & പെൺ</option>
                  <option value="Male">ആൺകുട്ടികൾ</option>
                  <option value="Female">പെൺകുട്ടികൾ</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  {(
                    [
                      { id: "active", label: `സജീവം (${stats.globalActive})` },
                      { id: "inactive", label: `ആർക്കൈവ് (${stats.archivedCount})` },
                      { id: "all", label: "എല്ലാം" },
                    ] as { id: "active" | "inactive" | "all"; label: string }[]
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setFilterStatus(st.id)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                        filterStatus === st.id
                          ? isDark
                            ? "bg-slate-950 text-white"
                            : "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                {canEditStudents && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickEditStudent(null);
                      setQuickSheetMode("batch_names");
                      setIsQuickSheetOpen(true);
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>വരിവരിയായി / ഒരാളെ ചേർക്കുക</span>
                  </button>
                )}
              </div>
            </section>

            {/* STUDENT ROWS */}
            <section
              className={`rounded-3xl border overflow-hidden divide-y ${
                isDark
                  ? "bg-slate-900 border-slate-800 divide-slate-800"
                  : "bg-white border-slate-200 divide-slate-100"
              }`}
            >
              {filteredStudents.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <Users className="w-10 h-10 mx-auto text-slate-400" />
                  <p className="text-sm font-bold">ഈ വിഭാഗത്തിൽ വിദ്യാർത്ഥികളെ കണ്ടെത്തിയില്ല</p>
                  {canEditStudents && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickEditStudent(null);
                        setQuickSheetMode("batch_names");
                        setIsQuickSheetOpen(true);
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>വിദ്യാർത്ഥികളെ ചേർക്കുക</span>
                    </button>
                  )}
                </div>
              ) : (
                filteredStudents.map((st) => {
                  const pinInfo = getEffectiveStudentPinInfo(st, activePinSource);
                  const isPlaceholder = isPlaceholderStudent(st);
                  const hasMissingPwd =
                    !isPlaceholder &&
                    st.isActive !== false &&
                    activePinSource !== "open_access" &&
                    pinInfo.missingPrimaryField;
                  return (
                    <div
                      key={st.id}
                      className="px-4 py-3.5 min-h-[64px] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 tabular-nums ${
                            st.gender === "Female"
                              ? "bg-rose-50 dark:bg-rose-950/50 text-rose-600"
                              : "bg-sky-50 dark:bg-sky-950/50 text-sky-600"
                          }`}
                        >
                          {st.rollNo || st.rollNumber || (st.name ? st.name.charAt(0).toUpperCase() : "?")}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-sm truncate">{st.name}</p>
                            {isPlaceholder && (
                              <span className="text-[11px] font-semibold text-amber-600 shrink-0">
                                · പ്ലേസ്‌ഹോൾഡർ
                              </span>
                            )}
                            {st.isActive === false && (
                              <span className="text-[11px] font-semibold text-rose-500 shrink-0">
                                · ആർക്കൈവ്
                              </span>
                            )}
                            {hasMissingPwd && (
                              <span className="text-[11px] font-extrabold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 px-2 py-0.5 rounded-md shrink-0">
                                ⚠️ {passwordFieldMeta.shortFieldMl} ബ്ലാങ്കാണ്
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-xs truncate mt-0.5 tabular-nums ${
                              isDark ? "text-slate-400" : "text-slate-500"
                            }`}
                          >
                            {normalizeHubClass(st.classLevel)} · ഡിവിഷൻ {normalizeHubDivision(st.division)} ·{" "}
                            {st.gender === "Female" ? "പെൺ" : "ആൺ"}
                            {st.admissionNumber ? ` · Adm ${st.admissionNumber}` : ""}
                            {st.dob ? ` · DOB ${formatDobReadable(st.dob)}` : ""}
                            {pinInfo.pinValue ? ` · PIN ${pinInfo.pinValue}` : ""}
                            {st.festivalCategory ? ` · ${st.festivalCategory}` : ""}
                            {st.familyId ? ` · Family ${st.familyId}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setShareModalConfig({
                              isOpen: true,
                              initialScope: "student",
                              initialStudent: st,
                            })
                          }
                          className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1 text-xs font-bold cursor-pointer transition ${
                            isDark ? "hover:bg-slate-800 text-sky-400" : "hover:bg-sky-50 text-sky-700"
                          }`}
                          title="പാരന്റ് പോർട്ടൽ ലിങ്ക് & QR ഷെയർ"
                        >
                          <Share2 className="w-4 h-4" />
                          <span className="hidden md:inline">ലിങ്ക്</span>
                        </button>

                        {(canEditStudents || canResetPin) && (
                          <button
                            type="button"
                            onClick={() => {
                              setQuickEditStudent(st);
                              setQuickSheetMode("single");
                              setIsQuickSheetOpen(true);
                            }}
                            className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer transition ${
                              isDark ? "hover:bg-slate-800 text-emerald-400" : "hover:bg-emerald-50 text-emerald-700"
                            }`}
                            title="വിവരങ്ങൾ എഡിറ്റ് / PIN റീസെറ്റ്"
                          >
                            <Edit3 className="w-4 h-4" />
                            <span className="hidden sm:inline">എഡിറ്റ് / PIN</span>
                          </button>
                        )}

                        {canEditStudents && st.isActive === false && (
                          <button
                            type="button"
                            onClick={() => {
                              onRestoreStudent(st.id);
                              showToast(`${st.name} പുനഃസ്ഥാപിച്ചു.`);
                            }}
                            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                            title="തിരികെ സജീവമാക്കുക"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}

                        {canEditStudents && (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmStudent(st)}
                            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                            title="നീക്കം ചെയ്യുക / ആർക്കൈവ്"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </div>
        )}

        {/* ==================== TAB 3: CENTRAL USTHAD DIRECTORY ==================== */}
        {activeTab === "usthads" && (
          <div className="space-y-4">
            {isSadarView && lockedUsthadsList.length > 0 && (
              <section
                className={`p-4 sm:p-5 rounded-3xl border-2 space-y-3 ${
                  isDark
                    ? "bg-rose-950/35 border-rose-800/80 text-rose-100"
                    : "bg-rose-50/90 border-rose-300 text-rose-950"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold tabular-nums">
                      ലോക്കായ അക്കൗണ്ടുകൾ ({lockedUsthadsList.length})
                    </h3>
                    <p className={`text-xs mt-0.5 ${isDark ? "text-rose-200" : "text-rose-800"}`}>
                      തുടർച്ചയായി 5 തവണ തെറ്റായ PIN നൽകിയതിനാൽ താഴെയുള്ള അക്കൗണ്ടുകൾ ലോക്കാണ്. അൺലോക്ക് ചെയ്ത് പുതിയ 6 അക്ക PIN നൽകുക.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {lockedUsthadsList.map((lu) => (
                    <button
                      key={lu.id}
                      type="button"
                      onClick={() => openUnlockModal(lu)}
                      className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>{lu.name} അൺലോക്ക് ചെയ്യുക</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section
              className={`p-4 sm:p-5 rounded-3xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                isDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
              }`}
            >
              <div>
                <h2 className="text-base font-bold">കേന്ദ്രീകൃത ഉസ്താദ് & ചുമതല ഡയറക്ടറി</h2>
                <p className={`text-xs mt-0.5 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  ഇവിടെ ചേർക്കുന്ന ക്ലാസ് ഉസ്താദുമാരും PIN-ഉം ഹബ്, റിസൾട്ട്, തർബിയ്യത്ത്, ഫീസ് ആപ്പുകളിലെല്ലാം ഒരേപോലെ പ്രവർത്തിക്കും.
                </p>
              </div>
              {isSadarView && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isDemoMode && activeUsthadSession && (
                    <button
                      type="button"
                      onClick={exitUsthadPreview}
                      className="min-h-[44px] px-3.5 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>പ്രിവ്യൂ നിർത്തുക</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openAddUsthadSheet()}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>ഉസ്താദിനെ ചേർക്കുക</span>
                  </button>
                </div>
              )}
            </section>

            <section
              className={`rounded-3xl border overflow-hidden divide-y ${
                isDark
                  ? "bg-slate-900 border-slate-800 divide-slate-800"
                  : "bg-white border-slate-200 divide-slate-100"
              }`}
            >
              {usthads.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <UserCheck className="w-10 h-10 mx-auto text-slate-400" />
                  <p className="text-sm font-bold">ഇതുവരെ ഉസ്താദുമാരെ ചേർത്തിട്ടില്ല</p>
                  <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                    ഓരോ ക്ലാസിനും ഡിവിഷനും ചുമതലയുള്ള ഉസ്താദുമാരെ ചേർത്ത് PIN നൽകുക.
                  </p>
                  {isSadarView && (
                    <button
                      type="button"
                      onClick={() => openAddUsthadSheet()}
                      className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>ആദ്യ ഉസ്താദിനെ ചേർക്കുക</span>
                    </button>
                  )}
                </div>
              ) : (
                usthads.map((u) => {
                  const perms = u.permissions || DEFAULT_USTHAD_PERMISSIONS;
                  const permLabels = [
                    perms.canEditStudents ? "കുട്ടികൾ എഡിറ്റ്" : null,
                    perms.canResetParentPin ? "PIN റീസെറ്റ്" : null,
                    perms.canManageTarbiyah ? "തർബിയ്യത്ത്" : null,
                    perms.canUnlockParentEntry ? "പാരന്റ് അൺലോക്ക്" : null,
                    (perms.canPrintClassReports ?? true) ? "പ്രിന്റ്/PDF" : null,
                  ].filter(Boolean);

                  const isPreviewingThis = activeUsthadSession?.id === u.id;

                  return (
                    <div key={u.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-bold text-sm truncate">{u.name}</h4>
                          <span className="text-xs font-mono font-bold text-emerald-600 tabular-nums">
                            · PIN {u.pin}
                          </span>
                          {u.isPinLocked && (
                            <span className="text-[11px] font-extrabold text-rose-600 flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              · അക്കൗണ്ട് ലോക്കാണ്
                            </span>
                          )}
                        </div>
                        <p className={`text-xs tabular-nums ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {formatUsthadAssignmentsSummary(u)}
                          </span>
                          {u.phone ? ` · ${u.phone}` : ""}
                        </p>
                        <p className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                          അനുമതികൾ: {permLabels.join(" · ") || "അടിസ്ഥാന വ്യൂ"}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {isSadarView && u.isPinLocked && (
                          <button
                            type="button"
                            onClick={() => openUnlockModal(u)}
                            className="min-h-[44px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <Unlock className="w-4 h-4" />
                            <span>അൺലോക്ക്</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => shareUsthadOnWhatsApp(u)}
                          className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => copyUsthadLoginLink(u)}
                          className={`min-h-[44px] px-3 rounded-xl border font-bold text-xs flex items-center gap-1.5 cursor-pointer ${
                            isDark ? "bg-slate-800 border-slate-700 text-slate-200" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                          }`}
                          title="ഉസ്താദ് PIN പോർട്ടൽ ലിങ്ക് കോപ്പി ചെയ്യുക"
                        >
                          {copiedUsthadId === u.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                          <span>{copiedUsthadId === u.id ? "കോപ്പി ചെയ്തു" : "ലിങ്ക്"}</span>
                        </button>
                        {isDemoMode && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isPreviewingThis) {
                                exitUsthadPreview();
                              } else {
                                onUsthadSessionChange(u);
                                const cohorts = getUsthadAssignedCohorts(u);
                                if (cohorts.length === 1) {
                                  setFilterClass(cohorts[0].classLevel);
                                  setFilterDivision(cohorts[0].division);
                                } else {
                                  setFilterClass("All");
                                  setFilterDivision("All");
                                }
                                showToast(`${u.name} (${formatUsthadAssignmentsSummary(u)}) പ്രിവ്യൂ ഓൺ ചെയ്തു. മുകളിൽ നിന്ന് എപ്പോൾ വേണമെങ്കിലും സദർ മോഡിലേക്ക് മടങ്ങാം.`);
                              }
                            }}
                            className={`min-h-[44px] px-3 rounded-xl border font-bold text-xs flex items-center gap-1.5 cursor-pointer ${
                              isPreviewingThis
                                ? "bg-amber-100 border-amber-300 text-amber-900"
                                : isDark
                                ? "bg-slate-800 border-slate-700"
                                : "bg-slate-100 border-slate-200"
                            }`}
                          >
                            <KeyRound className="w-4 h-4" />
                            <span>{isPreviewingThis ? "പ്രിവ്യൂ നിർത്തുക" : "പ്രിവ്യൂ"}</span>
                          </button>
                        )}
                        {isSadarView && (
                          <>
                            <button
                              type="button"
                              onClick={() => openAddUsthadSheet(u)}
                              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-sky-600 hover:bg-sky-50 cursor-pointer"
                              title="എഡിറ്റ്"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onSaveUsthads(usthads.filter((item) => item.id !== u.id));
                                void onEnsureSnapshotPublished?.();
                                showToast(`${u.name} നീക്കം ചെയ്തു.`);
                              }}
                              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-rose-500 hover:bg-rose-50 cursor-pointer"
                              title="നീക്കം ചെയ്യുക"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </div>
        )}

        {/* ==================== TAB 4: MADRASA SETTINGS ACCORDION SECTIONS ==================== */}
        {activeTab === "madrasa" && (() => {
          void meeladSyncVersion;
          const teamsCfg = getStoredMadrasaTeams();
          const spiritCfg = getStoredTeamSpiritConfig();
          const sheetsCfgLocal = loadSheetsConfig();
          const pinLabelMl =
            studentPinSource === "aadhaar_last6"
              ? "ആധാർ അവസാന 6"
              : studentPinSource === "aadhaar_last4"
              ? "ആധാർ അവസാന 4"
              : studentPinSource === "adm_no"
              ? "അഡ്മിഷൻ നമ്പർ"
              : studentPinSource === "custom_pin"
              ? "കസ്റ്റം PIN"
              : studentPinSource === "open_access"
              ? "ഓപ്പൺ (PIN ഇല്ല)"
              : "ജനനത്തീയതി (DOB)";
          const totalDivCount = CLASSES_1_TO_12.reduce(
            (sum, c) => sum + ((classDivisionsMap[c] || [{ division: "A" }]).length),
            0
          );

          return (
          <div className="space-y-3.5">
            {!isSadarView && (
              <div
                className={`p-3.5 rounded-2xl border flex items-center gap-3 ${
                  isDark
                    ? "bg-amber-950/30 border-amber-800/70 text-amber-200"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <Lock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <p className="text-xs font-bold leading-snug">
                  ഉസ്താദ് പ്രിവ്യൂ മോഡ്: മദ്റസ സെറ്റിംഗ്സുകൾ കാണാൻ മാത്രമേ സാധിക്കൂ. മാറ്റങ്ങൾ വരുത്താൻ സദർ അഡ്മിൻ ലോഗിൻ ആവശ്യമാണ്.
                </p>
              </div>
            )}

            <div className="px-1 pt-1">
              <p className={`text-xs font-extrabold uppercase tracking-wider ${isDark ? "text-emerald-400" : "text-emerald-800"}`}>
                അടിസ്ഥാന ക്രമീകരണങ്ങൾ (ആദ്യം പൂർത്തിയാക്കേണ്ടത്)
              </p>
            </div>

            {/* SECTION 01: MADRASA PROFILE & SYLLABUS */}
            <div
              ref={profileSectionRef}
              className={`rounded-3xl border overflow-hidden transition-colors scroll-mt-20 ${
                isDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200 shadow-2xs"
              }`}
            >
              <button
                type="button"
                onClick={() => toggleMadrasaSection("profile")}
                aria-expanded={openMadrasaSections.profile}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold truncate">
                      01. മദ്റസ പ്രൊഫൈൽ
                    </h2>
                    <p className={`text-xs truncate mt-0.5 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                      {profileForm.madrasaName || madrasaName} · {profileForm.academicYear || academicYear}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-slate-400 shrink-0 transition-transform duration-200 ${
                    openMadrasaSections.profile ? "rotate-180 text-emerald-600" : ""
                  }`}
                />
              </button>

              {openMadrasaSections.profile && (
              <form
                onSubmit={handleSaveMadrasaSettings}
                className="px-5 pb-5 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-4"
              >

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold mb-1">മദ്റസയുടെ പേര്</label>
                  <input
                    type="text"
                    value={profileForm.madrasaName}
                    onChange={(e) => {
                      setIsProfileDirty(true);
                      setProfileForm((p) => ({ ...p, madrasaName: e.target.value }));
                    }}
                    disabled={!isSadarView}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl border text-sm font-medium outline-none disabled:opacity-70 disabled:cursor-not-allowed ${
                      isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200"
                    }`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">രജിസ്റ്റർ നമ്പർ</label>
                    <input
                      type="text"
                      value={profileForm.madrasaRegNo}
                      onChange={(e) => {
                        setIsProfileDirty(true);
                        setProfileForm((p) => ({ ...p, madrasaRegNo: e.target.value }));
                      }}
                      disabled={!isSadarView}
                      className={`w-full min-h-[44px] px-3.5 rounded-xl border text-sm font-medium outline-none tabular-nums disabled:opacity-70 disabled:cursor-not-allowed ${
                        isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200"
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">അധ്യയന വർഷം</label>
                    <input
                      type="text"
                      value={profileForm.academicYear}
                      onChange={(e) => {
                        setIsProfileDirty(true);
                        setProfileForm((p) => ({ ...p, academicYear: e.target.value }));
                      }}
                      disabled={!isSadarView}
                      placeholder="2025-2026"
                      className={`w-full min-h-[44px] px-3.5 rounded-xl border text-sm font-medium outline-none tabular-nums disabled:opacity-70 disabled:cursor-not-allowed ${
                        isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200"
                      }`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">സ്ഥലം / മഹല്ല്</label>
                    <input
                      type="text"
                      value={profileForm.madrasaPlace}
                      onChange={(e) => {
                        setIsProfileDirty(true);
                        setProfileForm((p) => ({ ...p, madrasaPlace: e.target.value }));
                      }}
                      disabled={!isSadarView}
                      className={`w-full min-h-[44px] px-3.5 rounded-xl border text-sm font-medium outline-none disabled:opacity-70 disabled:cursor-not-allowed ${
                        isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200"
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">സദർ WhatsApp നമ്പർ</label>
                    <input
                      type="tel"
                      value={profileForm.madrasaWhatsapp}
                      onChange={(e) => {
                        setIsProfileDirty(true);
                        setProfileForm((p) => ({ ...p, madrasaWhatsapp: e.target.value }));
                      }}
                      disabled={!isSadarView}
                      className={`w-full min-h-[44px] px-3.5 rounded-xl border text-sm font-medium outline-none tabular-nums disabled:opacity-70 disabled:cursor-not-allowed ${
                        isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200"
                      }`}
                    />
                  </div>
                </div>

                {isSadarView && hasUnsavedProfile && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                    >
                      മാറ്റങ്ങൾ സേവ് ചെയ്യുക
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileDirty(false);
                        setProfileForm({
                          madrasaName,
                          madrasaRegNo,
                          madrasaPlace,
                          madrasaWhatsapp,
                          academicYear,
                        });
                      }}
                      className={`min-h-[40px] px-4 rounded-xl border text-xs font-bold cursor-pointer ${
                        isDark
                          ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                          : "border-slate-300 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      റദ്ദാക്കുക
                    </button>
                  </div>
                )}

              </div>



              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                {isCloudSyncPending ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 px-3.5 py-2.5 rounded-2xl">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 shrink-0 text-amber-700" />
                      <span>മാറ്റങ്ങൾ ഫോണിൽ സൂക്ഷിച്ചു · ക്ലൗഡ് സിങ്ക് ബാക്കി</span>
                    </div>
                    {(onRetryCloudSync || onSyncToCloud) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (onRetryCloudSync) onRetryCloudSync();
                          else onSyncToCloud?.();
                        }}
                        className="px-3 py-1 rounded-xl bg-amber-600 text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        ഇപ്പോൾ സിങ്ക് ചെയ്യുക
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 rounded-2xl">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>മാറ്റങ്ങൾ ക്ലൗഡിലും ഈ ഉപകരണത്തിലും സുരക്ഷിതമാണ്</span>
                  </div>
                )}
              </div>
              </form>
              )}
            </div>

            <div className="px-1 pt-3">
              <p className={`text-xs font-extrabold uppercase tracking-wider ${isDark ? "text-slate-400" : "text-slate-600"}`}>
                ആപ്പുകളുടെ അധിക ക്രമീകരണങ്ങൾ (ആവശ്യമുള്ളപ്പോൾ മാറ്റാം)
              </p>
            </div>

            {/* SECTION 03: PARENT LOGIN PIN SECURITY */}
            <div
              ref={securitySectionRef}
              className={`rounded-3xl border overflow-hidden transition-colors scroll-mt-20 ${
                isDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200 shadow-2xs"
              }`}
            >
              <button
                type="button"
                onClick={() => toggleMadrasaSection("security")}
                aria-expanded={openMadrasaSections.security}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold truncate">
                      03. പാരന്റ് ലോഗിൻ പിൻ സുരക്ഷ
                    </h2>
                    <p className={`text-xs truncate mt-0.5 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                      നിലവിലെ രീതി: {pinLabelMl} · റിസൾട്ട്, തർബിയ്യത്ത്, പാരന്റ് പോർട്ടൽ
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-slate-400 shrink-0 transition-transform duration-200 ${
                    openMadrasaSections.security ? "rotate-180 text-emerald-600" : ""
                  }`}
                />
              </button>

              {openMadrasaSections.security && (
                <div className="px-5 pb-5 pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
                  <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                    റിസൾട്ട് സ്യൂട്ട്, തർബിയ്യത്ത് സ്യൂട്ട്, പാരന്റ് പോർട്ടൽ എന്നിവയിലെ ലോഗിൻ PIN സെൻട്രൽ ഹബ്ബ് വഴിയാണ് ഏകീകൃതമായി നിയന്ത്രിക്കുന്നത്.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {[
                      { id: "dob" as StudentPinSourceType, label: "ജനനത്തീയതി (DOB)", badge: "ഡിഫോൾട്ട്", desc: "കലണ്ടർ Date Picker വഴി ജനനത്തീയതി" },
                      { id: "aadhaar_last6" as StudentPinSourceType, label: "ആധാർ അവസാന 6 അക്കം", desc: "Aadhaar Last 6 Digits" },
                      { id: "aadhaar_last4" as StudentPinSourceType, label: "ആധാർ അവസാന 4 അക്കം", desc: "Aadhaar Last 4 Digits" },
                      { id: "adm_no" as StudentPinSourceType, label: "അഡ്മിഷൻ നമ്പർ", desc: "Admission Number" },
                      { id: "custom_pin" as StudentPinSourceType, label: "വ്യക്തിഗത കസ്റ്റം PIN", desc: "ഓരോ കുട്ടിക്കും പ്രത്യേക PIN" },
                      { id: "open_access" as StudentPinSourceType, label: "പാസ്‌വേഡ് ആവശ്യമില്ല", badge: "ഓപ്പൺ", desc: "സെക്യൂരിറ്റി PIN ഇല്ലാതെ നേരിട്ട് ഫലം കാണാം" },
                    ].map((opt) => {
                      const isSelected = (studentPinSource || "dob") === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={!isSadarView}
                          onClick={() => {
                            if (!isSadarView || (studentPinSource || "dob") === opt.id) return;
                            setPendingHubConfirm({
                              title: `പാരന്റ് ലോഗിൻ പിൻ പോളിസി "${opt.label}" ആക്കണോ?`,
                              description:
                                "റിസൾട്ട് സ്യൂട്ടിലും തർബിയ്യത്ത് പാരന്റ് പോർട്ടലിലും ഈ പുതിയ PIN നിയമം ബാധകമാകും.",
                              confirmLabel: "സ്ഥിരീകരിച്ച് മാറ്റുക",
                              onConfirm: () => {
                                if (onUpdateStudentPinSource) {
                                  onUpdateStudentPinSource(opt.id);
                                  showToast(`ലോഗിൻ പിൻ പോളിസി "${opt.label}" ആയി മാറ്റി.`);
                                }
                              },
                            });
                          }}
                          className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between ${
                            !isSadarView ? "opacity-75 cursor-not-allowed" : "cursor-pointer"
                          } ${
                            isSelected
                              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-950 dark:text-emerald-200 font-bold shadow-2xs ring-1 ring-emerald-500/30"
                              : isDark
                              ? "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                              : "bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="text-xs font-bold flex items-center gap-1.5">
                              <span>{opt.label}</span>
                              {opt.badge && (
                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                                  opt.id === "dob"
                                    ? "bg-emerald-600 text-white"
                                    : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                                }`}>
                                  {opt.badge}
                                </span>
                              )}
                            </span>
                            {isSelected && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                          </div>
                          <span className="text-[11px] opacity-75 font-normal mt-1.5">{opt.desc}</span>
                        </button>
                      );
                    })}
                  </div>

                  <p className={`text-[11px] italic ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                    * ഇവിടെ വരുത്തുന്ന മാറ്റങ്ങൾ റിസൾട്ട് സ്യൂട്ടിലും തർബിയ്യത്ത് സ്യൂട്ടിലും പാരന്റ് പോർട്ടലിലും തനിയെ പ്രതിഫലിക്കും.
                  </p>

                  {/* SIBLING SWITCHER ANTI-IMPERSONATION SECURITY POLICY */}
                  <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-indigo-600 shrink-0" />
                      <div>
                        <h3 className="text-xs sm:text-sm font-extrabold">
                          സഹോദരങ്ങളെ ബന്ധിപ്പിക്കുന്നതിനുള്ള സുരക്ഷാ നയം (Sibling Security Mode)
                        </h3>
                        <p className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                          രക്ഷിതാവ് സ്വന്തം കുട്ടികളെ മാത്രം Switch ചെയ്യുന്നുവെന്ന് ഉറപ്പാക്കാൻ — അഡ്മിൻ ലിങ്ക്, ഒരേ ഫോൺ നമ്പർ, അല്ലെങ്കിൽ ഇരട്ട സ്ഥിരീകരണം തിരഞ്ഞെടുക്കാം.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        {
                          id: "strict_family_phone" as SiblingSecurityMode,
                          label: "കർശന ഫോൺ & ഫാമിലി മാച്ച്",
                          badge: "ശുപാർശ",
                          desc: "സദർ നൽകിയ Family ID അല്ലെങ്കിൽ ഒരേ രക്ഷിതാവിന്റെ ഫോൺ നമ്പർ + PIN നിർബന്ധം",
                        },
                        {
                          id: "admin_linked_only" as SiblingSecurityMode,
                          label: "സദർ അഡ്മിൻ ലിങ്ക് മാത്രം",
                          badge: "അതീവ സുരക്ഷ",
                          desc: "ഹബ്ബിൽ Family ID / Auto-Detect വഴി ബന്ധിപ്പിച്ച കുട്ടികളെ മാത്രം കാണിക്കും",
                        },
                        {
                          id: "dual_factor" as SiblingSecurityMode,
                          label: "ഇരട്ട സ്ഥിരീകരണം (2-Factor)",
                          desc: "മറ്റൊരു കുട്ടിയെ ചേർക്കാൻ ആ കുട്ടിയുടെ PIN + രക്ഷിതാവിന്റെ ഫോൺ അവസാന 4 അക്കവും നൽകണം",
                        },
                      ].map((modeOpt) => {
                        const isModeSel = (siblingSecurityMode || "strict_family_phone") === modeOpt.id;
                        return (
                          <button
                            key={modeOpt.id}
                            type="button"
                            disabled={!isSadarView}
                            onClick={() => {
                              if (!isSadarView || (siblingSecurityMode || "strict_family_phone") === modeOpt.id) return;
                              setPendingHubConfirm({
                                title: `സഹോദര സുരക്ഷാ നയം "${modeOpt.label}" ആക്കണോ?`,
                                description:
                                  "പാരന്റ് പോർട്ടലിൽ സഹോദരങ്ങളെ Switch ചെയ്യുന്നതിനുള്ള നിയമം ഉടൻ അപ്‌ഡേറ്റ് ആകും.",
                                confirmLabel: "സ്ഥിരീകരിച്ച് മാറ്റുക",
                                onConfirm: () => {
                                  if (onUpdateSiblingSecurityMode) {
                                    onUpdateSiblingSecurityMode(modeOpt.id);
                                    showToast(`സഹോദര സുരക്ഷാ നയം "${modeOpt.label}" ആയി ക്രമീകരിച്ചു.`);
                                  }
                                },
                              });
                            }}
                            className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between ${
                              !isSadarView ? "opacity-75 cursor-not-allowed" : "cursor-pointer"
                            } ${
                              isModeSel
                                ? "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-500 text-indigo-950 dark:text-indigo-200 font-bold ring-1 ring-indigo-500/30"
                                : isDark
                                ? "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                                : "bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300"
                            }`}
                          >
                            <div className="flex items-center justify-between w-full gap-1">
                              <span className="text-xs font-bold">{modeOpt.label}</span>
                              {modeOpt.badge && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white shrink-0">
                                  {modeOpt.badge}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] opacity-80 font-normal mt-1.5 leading-snug">
                              {modeOpt.desc}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* SIMPLE CAPTCHA ON PARENT LOGIN */}
                  <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                      <div className="flex items-start gap-2.5">
                        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <h3 className="text-xs sm:text-sm font-extrabold flex items-center gap-2">
                            <span>ലോഗിൻ ക്യാപ്ച (Simple Captcha)</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              requireParentCaptcha
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400"
                            }`}>
                              {requireParentCaptcha ? "സജീവം (Active)" : "ഓഫ് (Disabled)"}
                            </span>
                          </h3>
                          <p className={`text-[11px] mt-0.5 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                            പാരന്റ് ലോഗിൻ പേജിൽ ലളിതമായ കണക്ക് (Math Challenge) നൽകി പ്രവേശനം കൂടുതൽ സുരക്ഷിതമാക്കുക.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!isSadarView}
                        onClick={() => {
                          if (!isSadarView) return;
                          const nextVal = !requireParentCaptcha;
                          setPendingHubConfirm({
                            title: nextVal ? "ലോഗിൻ ക്യാപ്ച സജീവമാക്കണോ?" : "ലോഗിൻ ക്യാപ്ച ഒഴിവാക്കണോ?",
                            description: nextVal
                              ? "പാരന്റ് ലോഗിൻ ചെയ്യുമ്പോൾ ലളിതമായ കണക്ക് ഉത്തരം നൽകേണ്ടി വരും."
                              : "പാരന്റ് ലോഗിൻ പേജിൽ ക്യാപ്ച പരിശോധന ഒഴിവാക്കപ്പെടും.",
                            confirmLabel: nextVal ? "അതെ, സജീവമാക്കുക" : "ഒഴിവാക്കുക",
                            onConfirm: () => {
                              setRequireParentCaptchaState(nextVal);
                              localStorage.setItem("madrasa_require_parent_captcha", String(nextVal));
                              onUpdateRequireParentCaptcha?.(nextVal);
                              showToast(nextVal ? "ലോഗിൻ ക്യാപ്ച സജീവമാക്കി!" : "ലോഗിൻ ക്യാപ്ച ഒഴിവാക്കി.");
                            },
                          });
                        }}
                        className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition shrink-0 ${
                          requireParentCaptcha
                            ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-2xs"
                            : isDark
                            ? "bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700"
                            : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-300"
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${requireParentCaptcha ? "bg-white" : "bg-slate-400"}`} />
                        <span>{requireParentCaptcha ? "സജീവം (Enabled)" : "ഓഫ് (Disabled)"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* SECTION 04: TEAM STUDIO & SCOREBOARD */}
            <div
              ref={teamsSectionRef}
              className={`rounded-3xl border overflow-hidden transition-colors scroll-mt-20 ${
                isDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200 shadow-2xs"
              }`}
            >
              <button
                type="button"
                onClick={() => toggleMadrasaSection("teams")}
                aria-expanded={openMadrasaSections.teams}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                    <Flag className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold truncate">
                      04. ടീം സ്റ്റുഡിയോ & തർബിയ്യത്ത് സ്കോർബോർഡ്
                    </h2>
                    <p className={`text-xs truncate mt-0.5 tabular-nums ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                      {spiritCfg.separateGenderTeams ? "ആൺ/പെൺ വെവ്വേറെ ടീമുകൾ" : `${teamsCfg.filter((t) => !t.genderScope || t.genderScope === "all").length} പൊതു ടീമുകൾ`} · തർബിയ്യത്ത്: {spiritCfg.enableInTarbiyah ? "ഓൺ" : "ഓഫ്"}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-slate-400 shrink-0 transition-transform duration-200 ${
                    openMadrasaSections.teams ? "rotate-180 text-emerald-600" : ""
                  }`}
                />
              </button>

              {openMadrasaSections.teams && (
                <div className="px-5 pb-5 pt-4 border-t border-slate-200/80 dark:border-slate-800">
                  <MeeladTeamSettingsPanel
                    students={students}
                    onUpsertStudents={onUpsertStudents}
                    onUpdateAutoMeeladFlag={(enabled) =>
                      onUpdateMadrasaProfile({ autoCalculateMeeladCategory: enabled })
                    }
                    showToast={showToast}
                    section="teams"
                    embedded
                    isDark={isDark}
                    readOnly={!isSadarView}
                  />
                </div>
              )}
            </div>
          </div>
          );
        })()}
      </main>

      {/* DIVISION ACTION CONFIRMATION MODAL */}
      {pendingDivisionAction && (() => {
        const normTargetDiv = normalizeHubDivision(pendingDivisionAction.division);
        const affectedStudentCount =
          pendingDivisionAction.type === "remove"
            ? students.filter(
                (s) =>
                  s.isActive !== false &&
                  normalizeHubClass(s.classLevel) === pendingDivisionAction.cls &&
                  normalizeHubDivision(s.division) === normTargetDiv
              ).length
            : 0;
        const remainingDivs = (classDivisionsMap[pendingDivisionAction.cls] || []).filter(
          (d) => normalizeHubDivision(d.division) !== normTargetDiv
        );
        const moveDestDiv = (normTargetDiv === "A" ? (remainingDivs[0]?.division || "B") : "A").trim().toUpperCase();

        return (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setPendingDivisionAction(null)}
        >
          <div
            className={`rounded-3xl max-w-md w-full border p-6 space-y-4 shadow-2xl ${
              isDark ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  pendingDivisionAction.type === "add" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                }`}
              >
                {pendingDivisionAction.type === "add" ? <Sparkles className="w-5 h-5" /> : <Trash2 className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="font-bold text-sm">
                  {pendingDivisionAction.type === "add"
                    ? `${pendingDivisionAction.cls}-ലേക്ക് ഡിവിഷൻ ${pendingDivisionAction.division} ചേർക്കണോ?`
                    : `${pendingDivisionAction.cls}-ൽ നിന്ന് ഡിവിഷൻ ${pendingDivisionAction.division} ഒഴിവാക്കണോ?`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {pendingDivisionAction.type === "add"
                    ? "സീറ്റിംഗ്, റിസൾട്ട്, പാരന്റ് പോർട്ടൽ എന്നിവയിൽ ഈ ഡിവിഷൻ ലഭ്യമാകും."
                    : "ഈ ഡിവിഷനിലെ കുട്ടികളെ എന്ത് ചെയ്യണമെന്ന് താഴെ തിരഞ്ഞെടുക്കുക."}
                </p>
              </div>
            </div>

            {pendingDivisionAction.type === "remove" && affectedStudentCount > 0 && (
              <div
                className={`p-3 rounded-2xl border flex items-start gap-2.5 text-xs ${
                  isDark
                    ? "bg-amber-950/35 border-amber-800/70 text-amber-200"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span className="font-semibold leading-snug tabular-nums">
                  ഈ ഡിവിഷനിൽ നിലവിൽ {affectedStudentCount} കുട്ടികൾ ഉണ്ട്. ഡിവിഷൻ മാത്രം ഒഴിവാക്കിയാൽ പിന്നീട് വീണ്ടും ചേർക്കുമ്പോൾ പഴയ പേരുകൾ തിരിച്ചുവരാൻ സാധ്യതയുണ്ട്; അതിനാൽ കുട്ടികളെ മാറ്റുകയോ പൂർണ്ണമായി നീക്കം ചെയ്യുകയോ തിരഞ്ഞെടുക്കുക.
                </span>
              </div>
            )}

            {pendingDivisionAction.type === "remove" && affectedStudentCount > 0 ? (
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    confirmAndRemoveDivision(
                      pendingDivisionAction.cls,
                      pendingDivisionAction.division,
                      "move",
                      moveDestDiv
                    )
                  }
                  className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  കുട്ടികളെ ഡിവിഷൻ {moveDestDiv}-ലേക്ക് മാറ്റുക ({affectedStudentCount} കുട്ടികൾ)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    confirmAndRemoveDivision(
                      pendingDivisionAction.cls,
                      pendingDivisionAction.division,
                      "delete"
                    )
                  }
                  className="w-full min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  ഡിവിഷനും {affectedStudentCount} കുട്ടികളെയും ഡിലീറ്റ് ചെയ്യുക
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDivisionAction(null)}
                  className="w-full min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  റദ്ദാക്കുക
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingDivisionAction(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  റദ്ദാക്കുക
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pendingDivisionAction.type === "add") {
                      confirmAndAddDivision(pendingDivisionAction.cls, pendingDivisionAction.division);
                    } else {
                      confirmAndRemoveDivision(pendingDivisionAction.cls, pendingDivisionAction.division, "delete");
                    }
                  }}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-bold text-white cursor-pointer ${
                    pendingDivisionAction.type === "add" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"
                  }`}
                >
                  {pendingDivisionAction.type === "add" ? "സ്ഥിരീകരിച്ച് ചേർക്കുക" : "ഒഴിവാക്കുക"}
                </button>
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* MADRASA SETTINGS ACTION CONFIRMATION MODAL */}
      {pendingHubConfirm && (
        <div
          className="fixed inset-0 z-[115] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => setPendingHubConfirm(null)}
        >
          <div
            className={`rounded-3xl max-w-sm w-full border p-6 space-y-4 shadow-2xl ${
              isDark ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Check className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm">{pendingHubConfirm.title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {pendingHubConfirm.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingHubConfirm(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                റദ്ദാക്കുക
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = pendingHubConfirm.onConfirm;
                  setPendingHubConfirm(null);
                  fn();
                }}
                className="min-h-[40px] px-4 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
              >
                {pendingHubConfirm.confirmLabel || "സ്ഥിരീകരിക്കുക"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FLOATING BOTTOM NAVIGATION BAR (MOBILE) */}
      <div className="print:hidden md:hidden fixed bottom-3 left-2.5 right-2.5 z-40 flex items-center gap-2 pointer-events-none">
        <nav
          aria-label="മദ്റസ സെൻട്രൽ ഹബ് ടാബുകൾ"
          className={`pointer-events-auto flex-1 min-w-0 backdrop-blur-md border shadow-2xl rounded-2xl px-1.5 py-1 flex items-center justify-between gap-0.5 overflow-x-hidden ${
            isDark ? "bg-slate-900/95 border-slate-800" : "bg-white/95 border-slate-200/90"
          }`}
        >
          {(
            [
              { id: "hub", label: "ഹോം", icon: Home },
              { id: "students", label: "കുട്ടികൾ", icon: Users },
              { id: "usthads", label: "ഉസ്താദുമാർ", icon: UserCheck },
              { id: "madrasa", label: "മദ്റസ", icon: Building2 },
            ] as { id: HubTab; label: string; icon: any }[]
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-label={tab.label}
                title={tab.label}
                className={`min-h-[44px] rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                  isActive
                    ? "flex-[1.9] min-w-0 px-3 bg-emerald-600 text-white shadow-sm font-extrabold gap-1.5"
                    : isDark
                    ? "flex-1 min-w-0 px-1 text-slate-400 hover:text-white"
                    : "flex-1 min-w-0 px-1 text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {isActive && (
                  <span className="text-[11px] leading-tight whitespace-nowrap truncate">{tab.label}</span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* QUICK STUDENT ADD / EDIT BOTTOM SHEET */}
      <QuickStudentAddSheet
        isOpen={isQuickSheetOpen}
        onClose={() => {
          setIsQuickSheetOpen(false);
          setQuickEditStudent(null);
        }}
        students={students}
        classDivisionsMap={classDivisionsMap}
        madrasaName={madrasaName}
        madrasaPlace={madrasaPlace}
        shiftsMode={shiftsMode}
        classShiftMap={classShiftMap}
        autoCalculateMeeladCategory={autoCalculateMeeladCategory}
        initialMode={quickSheetMode}
        initialStudentToEdit={quickEditStudent}
        defaultClass={filterClass !== "All" ? filterClass : "Class 1"}
        defaultDivision={filterDivision !== "All" ? filterDivision : "A"}
        lockedClassLevel={lockedClass}
        lockedDivision={lockedDiv}
        onUpsertStudents={(upserted) => {
          onUpsertStudents(upserted);
          showToast(
            sheetsConnected
              ? `${upserted.length} വിദ്യാർത്ഥികളുടെ വിവരങ്ങൾ സേവ് ചെയ്തു · ക്ലൗഡിലേക്ക് അപ്‌ഡേറ്റ് ചെയ്യുന്നു...`
              : `${upserted.length} വിദ്യാർത്ഥികളുടെ വിവരങ്ങൾ ഈ ഉപകരണത്തിൽ സേവ് ചെയ്തു!`
          );
        }}
        onUpdateClassDivisions={onUpdateClassDivisions}
        onOpenSamasthaImporter={() => {
          setIsQuickSheetOpen(false);
          onOpenSamasthaImporter();
        }}
        studentPinSource={studentPinSource}
        onUpdateStudentPinSource={onUpdateStudentPinSource}
        instId={effectiveInstId}
        isDark={isDark}
      />

      {/* PARENT PORTAL SHARE MODAL */}
      <ParentPortalShareModal
        isOpen={shareModalConfig.isOpen}
        onClose={() => setShareModalConfig((prev) => ({ ...prev, isOpen: false }))}
        instId={effectiveInstId}
        madrasaName={madrasaName || "Madrasa"}
        madrasaRegNo={madrasaRegNo}
        studentPinSource={studentPinSource}
        students={students}
        classDivisionsMap={classDivisionsMap}
        initialScope={shareModalConfig.initialScope}
        initialClass={shareModalConfig.initialClass}
        initialDivision={shareModalConfig.initialDivision}
        initialStudent={shareModalConfig.initialStudent}
        onEnsureSnapshotPublished={onEnsureSnapshotPublished}
        onOpenPinSecuritySettings={() => {
          setShareModalConfig((prev) => ({ ...prev, isOpen: false }));
          jumpToMadrasaSection("security");
        }}
        isDark={isDark}
      />

      {/* AUTO-DETECT & CONFIRM SIBLING FAMILIES MODAL */}
      {isAutoDetectFamiliesOpen && (
        <div
          className="fixed inset-0 z-[105] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsAutoDetectFamiliesOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full sm:max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden ${
              isDark ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold">സഹോദരങ്ങളെ ഓട്ടോ-കണ്ടെത്തൽ (Auto-Detect Families)</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ഒരേ ഫോൺ നമ്പറും പിതാവിന്റെ പേരും ഉള്ള കുട്ടികളെ ഗ്രൂപ്പുകളാക്കി. സ്ഥിരീകരിച്ചാൽ അവർക്ക് ഒരേ Family ID ലഭിക്കും.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAutoDetectFamiliesOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
              {autoSiblingGroups.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Users className="w-9 h-9 mx-auto text-slate-400" />
                  <p className="text-sm font-bold">ഒരേ ഫോൺ നമ്പറിലുള്ള സഹോദര ഗ്രൂപ്പുകൾ കണ്ടെത്തിയില്ല</p>
                  <p className="text-xs text-slate-500">
                    കുട്ടികളുടെ പ്രൊഫൈലിൽ രക്ഷിതാവിന്റെ ഫോൺ നമ്പറോ ഫാമിലി ID-യോ നൽകിയ ശേഷം വീണ്ടും ശ്രമിക്കുക.
                  </p>
                </div>
              ) : (
                autoSiblingGroups.map((grp) => {
                  const isChecked = selectedAutoFamilyKeys[grp.familyKey] !== false;
                  return (
                    <label
                      key={grp.familyKey}
                      className={`p-3.5 rounded-2xl border flex items-start gap-3 cursor-pointer transition ${
                        isChecked
                          ? isDark
                            ? "bg-indigo-950/35 border-indigo-700"
                            : "bg-indigo-50/70 border-indigo-300"
                          : isDark
                          ? "bg-slate-950 border-slate-800 opacity-75"
                          : "bg-slate-50 border-slate-200 opacity-75"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) =>
                          setSelectedAutoFamilyKeys((prev) => ({ ...prev, [grp.familyKey]: e.target.checked }))
                        }
                        className="mt-1 w-4 h-4 accent-indigo-600 shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold">
                            {grp.fatherNames.join(", ") || "രക്ഷിതാവ്"} · ഫോൺ {grp.phoneNormalized}
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-600 text-white">
                            {grp.familyKey}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {grp.students.map((st) => (
                            <span
                              key={st.id}
                              className={`text-[11px] px-2 py-0.5 rounded-lg border font-medium ${
                                isDark ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"
                              }`}
                            >
                              {st.name} ({normalizeHubClass(st.classLevel)} {normalizeHubDivision(st.division)})
                            </span>
                          ))}
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAutoDetectFamiliesOpen(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                അടയ്ക്കുക
              </button>
              {autoSiblingGroups.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const updated: Student[] = [];
                    let confirmedGroupCount = 0;
                    autoSiblingGroups.forEach((grp) => {
                      if (selectedAutoFamilyKeys[grp.familyKey] === false) return;
                      confirmedGroupCount += 1;
                      const famId =
                        grp.students.find((s) => s.familyId)?.familyId || grp.familyKey;
                      grp.students.forEach((st) => {
                        updated.push({
                          ...st,
                          familyId: famId,
                          updatedAt: new Date().toISOString(),
                        });
                      });
                    });
                    if (updated.length > 0) {
                      onUpsertStudents(updated);
                      showToast(
                        `${confirmedGroupCount} കുടുംബങ്ങളിലായി ${updated.length} സഹോദരങ്ങളെ സുരക്ഷിതമായി ബന്ധിപ്പിച്ചു!`
                      );
                    }
                    setIsAutoDetectFamiliesOpen(false);
                  }}
                  className="min-h-[42px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  തിരഞ്ഞെടുത്ത കുടുംബങ്ങൾ സ്ഥിരീകരിക്കുക
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DELETE / ARCHIVE CONFIRMATION BOTTOM SHEET */}
      {deleteConfirmStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className={`w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 space-y-4 border ${
              isDark ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="space-y-1">
              <h3 className="text-base font-bold">{deleteConfirmStudent.name}</h3>
              <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                ഈ വിദ്യാർത്ഥിയെ ആർക്കൈവ് ചെയ്യണോ അതോ പൂർണ്ണമായും നീക്കം ചെയ്യണോ? പൂർണ്ണമായി നീക്കിയാൽ സീറ്റിംഗ്, റിസൾട്ട്, തർബിയ്യത്ത് എന്നിവയിൽ നിന്ന് ഒഴിവാകും (Ghost തിരിച്ചുവരില്ല).
              </p>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onDeleteStudent(deleteConfirmStudent.id, false);
                  showToast(`${deleteConfirmStudent.name} ആർക്കൈവിലേക്ക് മാറ്റി.`);
                  setDeleteConfirmStudent(null);
                }}
                className="w-full min-h-[48px] rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Archive className="w-4 h-4" />
                <span>ആർക്കൈവ് ചെയ്യുക (ഡാറ്റ സൂക്ഷിക്കുക)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteStudent(deleteConfirmStudent.id, true);
                  showToast(`${deleteConfirmStudent.name} എല്ലാ ആപ്പുകളിൽ നിന്നും പൂർണ്ണമായി നീക്കം ചെയ്തു.`);
                  setDeleteConfirmStudent(null);
                }}
                className="w-full min-h-[48px] rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>എല്ലാ ആപ്പിൽ നിന്നും പൂർണ്ണമായി ഡിലീറ്റ്</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteConfirmStudent(null)}
                className={`w-full min-h-[44px] rounded-2xl font-bold text-xs cursor-pointer ${
                  isDark ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-700"
                }`}
              >
                റദ്ദാക്കുക
              </button>
            </div>
          </div>
        </div>
      )}

      {/* USTHAD PIN LOGIN SHEET */}
      {isUsthadLoginOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleUsthadPinSubmit}
            className={`w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 space-y-4 border ${
              isDark ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold">ക്ലാസ് ഉസ്താദ് PIN ലോഗിൻ</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsUsthadLoginOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              സദർ അഡ്മിൻ നൽകിയ 6 അക്ക PIN നൽകുക. നിങ്ങളുടെ ക്ലാസിലെ കുട്ടികളുടെ വിവരങ്ങൾ, മാർക്ക്, തർബിയ്യത്ത്, പാരന്റ് PIN എന്നിവ കൈകാര്യം ചെയ്യാം.
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={loginPinInput}
              onChange={(e) => {
                setLoginPinInput(e.target.value.replace(/[^0-9]/g, "").slice(0, 6));
                setLoginError("");
              }}
              placeholder="PIN നൽകുക (ഉദാ: 482019)"
              autoFocus
              className={`w-full min-h-[48px] px-4 rounded-2xl border text-center text-lg font-mono font-bold tracking-widest outline-none tabular-nums ${
                isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-slate-50 border-slate-200"
              }`}
            />
            {loginError && <p className="text-xs font-bold text-rose-500">{loginError}</p>}
            <button
              type="submit"
              className="w-full min-h-[48px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer"
            >
              ലോഗിൻ ചെയ്യുക
            </button>
          </form>
        </div>
      )}

      {/* USTHAD ADD / EDIT SHEET (MOBILE-FIRST BOTTOM SHEET / LAPTOP 0-SCROLL) */}
      {isUsthadEditorOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveUsthadForm}
            className={`w-full sm:max-w-xl md:max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden ${
              isDark ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            {/* Mobile Drag Pill */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
              <div className={`w-10 h-1.5 rounded-full ${isDark ? "bg-slate-700" : "bg-slate-300"}`} />
            </div>

            {/* Pinned Header */}
            <div className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
              isDark ? "border-slate-800" : "border-slate-200"
            }`}>
              <h3 className="text-base font-bold">
                {editingUsthadId ? "ഉസ്താദ് വിവരങ്ങൾ എഡിറ്റ്" : "പുതിയ ക്ലാസ് ഉസ്താദിനെ ചേർക്കുക"}
              </h3>
              <button
                type="button"
                onClick={() => setIsUsthadEditorOpen(false)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body (Scrolls on Phone; Fits 0-Scroll on Laptop) */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">ഉസ്താദിന്റെ പേര് *</label>
                  <input
                    type="text"
                    required
                    value={uName}
                    onChange={(e) => setUName(e.target.value)}
                    placeholder="ഉദാ: അബ്ദുറഹ്മാൻ ഉസ്താദ്"
                    className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-medium outline-none ${
                      isDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">WhatsApp / ഫോൺ</label>
                  <input
                    type="tel"
                    value={uPhone}
                    onChange={(e) => setUPhone(e.target.value)}
                    placeholder="9847012345"
                    className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-medium outline-none font-mono tabular-nums ${
                      isDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">ലോഗിൻ PIN (6 അക്കം) *</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={uPin}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^0-9]/g, "").slice(0, 6);
                        setUPin(val);
                        if (val.length === 6 && /^\d{6}$/.test(val)) {
                          setUsthadPinError(null);
                        } else {
                          setUsthadPinError("PIN കൃത്യം 6 അക്ക സംഖ്യ ആയിരിക്കണം");
                        }
                      }}
                      placeholder="123456"
                      className={`flex-1 min-w-0 min-h-[44px] px-3 rounded-xl border text-sm font-mono font-bold outline-none tabular-nums ${
                        usthadPinError ? "border-rose-500 ring-1 ring-rose-500" : isDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const p = generateUnique6DigitPin(editingUsthadId);
                        setUPin(p);
                        setUsthadPinError(null);
                      }}
                      className={`min-h-[44px] px-3 rounded-xl border cursor-pointer shrink-0 ${
                        isDark ? "bg-slate-800 border-slate-700" : "bg-slate-100 border-slate-200"
                      }`}
                      title="പുതിയ റാൻഡം 6 അക്ക PIN"
                    >
                      <Shuffle className="w-4 h-4" />
                    </button>
                  </div>
                  {usthadPinError && (
                    <p className="text-[11px] font-bold text-rose-600 mt-1">{usthadPinError}</p>
                  )}
                </div>

                <div className="space-y-2 sm:col-span-2 md:col-span-3 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-bold">
                        ചുമതലയുള്ള ക്ലാസ്സും ഡിവിഷനും (ക്ലാസ് ടിക്ക് ചെയ്ത് അവിടെത്തന്നെ ഡിവിഷൻ തിരഞ്ഞെടുക്കാം) *
                      </label>
                      <p className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                        ഉദാഹരണം: ക്ലാസ് 1-ൽ A-യും ക്ലാസ് 5-ൽ B-യും തിരഞ്ഞെടുക്കാം (1A · 5B)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const selectedClassCount = new Set(uAssignedCohorts.map((x) => x.classLevel)).size;
                        if (selectedClassCount === CLASSES_1_TO_12.length) {
                          setUAssignedCohorts([{ classLevel: "Class 1", division: "All" }]);
                        } else {
                          setUAssignedCohorts(
                            CLASSES_1_TO_12.map((cls) => ({ classLevel: cls, division: "All" }))
                          );
                        }
                      }}
                      className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 underline cursor-pointer shrink-0"
                    >
                      {new Set(uAssignedCohorts.map((x) => x.classLevel)).size === CLASSES_1_TO_12.length
                        ? "സെലക്ഷൻ ക്ലിയർ ചെയ്യുക"
                        : "എല്ലാ ക്ലാസ്സും (All)"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {CLASSES_1_TO_12.map((cls) => {
                      const clsCohorts = uAssignedCohorts.filter((item) => item.classLevel === cls);
                      const isSelected = clsCohorts.length > 0;
                      const divOptions = getDivisionsOptionsForClass(cls);
                      const hasAllDiv = clsCohorts.some((item) => item.division === "All");
                      const selectedDivs = clsCohorts.map((item) => item.division);

                      const toggleClassChecked = (checked: boolean) => {
                        if (checked) {
                          setUAssignedCohorts((prev) => [
                            ...prev.filter((item) => item.classLevel !== cls),
                            { classLevel: cls, division: "All" },
                          ]);
                        } else {
                          const uniqueClasses = new Set(uAssignedCohorts.map((item) => item.classLevel));
                          if (uniqueClasses.size <= 1) {
                            showToast("കുറഞ്ഞത് ഒരു ക്ലാസ്സ് നിർബന്ധമാണ്");
                            return;
                          }
                          setUAssignedCohorts((prev) => prev.filter((item) => item.classLevel !== cls));
                        }
                      };

                      const toggleDivisionForClass = (divChoice: string) => {
                        setUAssignedCohorts((prev) => {
                          const others = prev.filter((item) => item.classLevel !== cls);
                          if (divChoice === "All") {
                            return [...others, { classLevel: cls, division: "All" }];
                          }
                          const currentForCls = prev
                            .filter((item) => item.classLevel === cls && item.division !== "All")
                            .map((item) => item.division);
                          const already = currentForCls.includes(divChoice);
                          let nextDivs: string[];
                          if (already) {
                            nextDivs = currentForCls.filter((d) => d !== divChoice);
                            if (nextDivs.length === 0) {
                              return [...others, { classLevel: cls, division: "All" }];
                            }
                          } else {
                            nextDivs = [...currentForCls, divChoice].sort();
                          }
                          return [
                            ...others,
                            ...nextDivs.map((d) => ({ classLevel: cls, division: d })),
                          ];
                        });
                      };

                      return (
                        <div
                          key={cls}
                          className={`rounded-xl border p-2.5 transition ${
                            isSelected
                              ? isDark
                                ? "bg-emerald-950/40 border-emerald-500/80"
                                : "bg-emerald-50/70 border-emerald-500"
                              : isDark
                              ? "bg-slate-950 border-slate-800 hover:border-slate-700"
                              : "bg-slate-50 border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <label className="flex items-center justify-between gap-2 cursor-pointer select-none min-h-[28px]">
                            <span className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => toggleClassChecked(e.target.checked)}
                                className="w-4 h-4 accent-emerald-600 rounded shrink-0"
                              />
                              <span className="text-xs font-extrabold truncate">
                                {cls.replace("Class ", "ക്ലാസ് ")}
                              </span>
                            </span>
                            {isSelected && (
                              <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                                {clsCohorts.map(formatCohortShortLabel).join(", ")}
                              </span>
                            )}
                          </label>

                          {isSelected && (
                            <div className="mt-2 pt-2 border-t border-emerald-500/20 flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => toggleDivisionForClass("All")}
                                className={`min-h-[30px] px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                  hasAllDiv
                                    ? "bg-emerald-600 border-emerald-600 text-white"
                                    : isDark
                                    ? "bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500"
                                    : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                                }`}
                              >
                                All
                              </button>
                              {divOptions.map((d) => {
                                const isDivOn = !hasAllDiv && selectedDivs.includes(d);
                                return (
                                  <button
                                    key={d}
                                    type="button"
                                    onClick={() => toggleDivisionForClass(d)}
                                    className={`min-h-[30px] min-w-[32px] px-2 rounded-lg text-[11px] font-mono font-bold border transition cursor-pointer ${
                                      isDivOn
                                        ? "bg-emerald-600 border-emerald-600 text-white"
                                        : isDark
                                        ? "bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500"
                                        : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                                    }`}
                                  >
                                    {d}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <p className={`text-xs font-bold tabular-nums ${isDark ? "text-emerald-300" : "text-emerald-800"}`}>
                    തിരഞ്ഞെടുത്ത ചുമതലകൾ:{" "}
                    {uAssignedCohorts
                      .slice()
                      .sort((a, b) => {
                        const ca = parseInt(a.classLevel.replace(/\D/g, ""), 10) || 99;
                        const cb = parseInt(b.classLevel.replace(/\D/g, ""), 10) || 99;
                        return ca !== cb ? ca - cb : a.division.localeCompare(b.division);
                      })
                      .map(formatCohortShortLabel)
                      .join(" · ")}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold">ഉസ്താദിനുള്ള അനുമതികൾ (Permissions)</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                  {(
                    [
                      { key: "canEditStudents", label: "കുട്ടികളെ ചേർക്കലും തിരുത്തലും" },
                      { key: "canResetParentPin", label: "രക്ഷിതാക്കളുടെ PIN റീസെറ്റ്" },
                      { key: "canManageTarbiyah", label: "തർബിയ്യത്ത് മൂല്യനിർണ്ണയം" },
                      { key: "canUnlockParentEntry", label: "ലോക്കായ തർബിയ്യത്ത് പാരന്റ് എൻട്രി അൺലോക്ക്" },
                      { key: "canPrintClassReports", label: "തർബിയ്യത്ത് റിപ്പോർട്ട് & സ്കോർകാർഡ് പ്രിന്റ്/PDF" },
                    ] as { key: keyof UsthadPermissions; label: string }[]
                  ).map((item) => (
                    <label
                      key={item.key}
                      className={`min-h-[44px] px-3 rounded-xl border flex items-center gap-2.5 cursor-pointer ${
                        isDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(uPermissions[item.key])}
                        onChange={(e) =>
                          setUPermissions((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                        className="w-4 h-4 accent-emerald-600 shrink-0"
                      />
                      <span className="font-medium leading-tight">{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Pinned Footer */}
            <div className={`px-5 py-3 border-t flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 shrink-0 ${
              isDark ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-slate-50"
            }`}>
              <button
                type="button"
                onClick={() => setIsUsthadEditorOpen(false)}
                className={`w-full sm:w-auto min-h-[44px] px-4 rounded-xl text-xs font-bold cursor-pointer ${
                  isDark ? "bg-slate-800 hover:bg-slate-700 text-slate-300" : "bg-slate-200 hover:bg-slate-300 text-slate-700"
                }`}
              >
                റദ്ദാക്കുക
              </button>
              <button
                type="submit"
                className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer whitespace-nowrap"
              >
                സേവ് ചെയ്യുക
              </button>
            </div>
          </form>
        </div>
      )}

      {/* UNLOCK USTHAD & ISSUE NEW 6-DIGIT PIN MODAL */}
      {unlockModalUsthad && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleConfirmUnlockUsthad}
            className={`w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 border shadow-2xl ${
              isDark ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-600 flex items-center justify-center shrink-0">
                  <Unlock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold">ഉസ്താദ് അക്കൗണ്ട് അൺലോക്ക് & പുതിയ PIN</h3>
                  <p className={`text-xs mt-0.5 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                    {unlockModalUsthad.name} · {unlockModalUsthad.classLevel}
                    {unlockModalUsthad.division && unlockModalUsthad.division !== "All"
                      ? ` (${unlockModalUsthad.division})`
                      : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUnlockModalUsthad(null)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`p-3 rounded-2xl border text-xs leading-relaxed ${
              isDark ? "bg-amber-950/30 border-amber-800/70 text-amber-200" : "bg-amber-50 border-amber-200 text-amber-950"
            }`}>
              പുതിയ 6 അക്ക PIN സേവ് ചെയ്യുന്നതോടെ പഴയ PIN-ൽ ലോഗിൻ ചെയ്തിരുന്ന എല്ലാ ഫോണുകളും സുരക്ഷയ്ക്കായി സ്വയം ലോഗ് ഔട്ട് ആകും.
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold">പുതിയ 6 അക്ക PIN നൽകുക *</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={unlockNewPin}
                  onChange={(e) => setUnlockNewPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                  placeholder="6 അക്ക PIN (ഉദാ: 482019)"
                  className={`flex-1 min-h-[48px] px-4 rounded-xl border text-center text-lg font-mono font-extrabold tracking-widest outline-none tabular-nums ${
                    isDark ? "bg-slate-950 border-slate-700 text-white" : "bg-slate-50 border-slate-200 text-slate-900"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setUnlockNewPin(generateUnique6DigitPin(unlockModalUsthad.id))}
                  className={`min-h-[48px] px-3.5 rounded-xl border flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 ${
                    isDark ? "bg-slate-800 border-slate-700 hover:bg-slate-700" : "bg-slate-100 border-slate-200 hover:bg-slate-200"
                  }`}
                >
                  <Shuffle className="w-4 h-4" />
                  <span>പുതിയത്</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="submit"
                disabled={isUnlockingUsthad}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold text-xs cursor-pointer"
              >
                {isUnlockingUsthad ? "അപ്‌ഡേറ്റ് ചെയ്യുന്നു..." : "അൺലോക്ക് & പുതിയ PIN സേവ് ചെയ്യുക"}
              </button>
              <button
                type="button"
                onClick={() => setUnlockModalUsthad(null)}
                className={`min-h-[48px] px-4 rounded-xl text-xs font-bold cursor-pointer ${
                  isDark ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-700"
                }`}
              >
                റദ്ദാക്കുക
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

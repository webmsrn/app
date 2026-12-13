import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  X,
  Plus,
  Users,
  UserPlus,
  FileSpreadsheet,
  Download,
  Upload,
  CheckCircle2,
  KeyRound,
  Shuffle,
  MessageCircle,
  Sparkles,
  Calendar,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import {
  Student,
  StudentPinSourceType,
  sanitizeAadhaarLast6,
  calculateMeeladCategory,
  getEffectiveStudentPinInfo,
  formatDobReadable,
  toDobDateInputValue,
} from "../types";
import { parseBatchStudentLine } from "../arabicConverter";
import {
  ClassDivisionEntry,
  normalizeHubClass,
  normalizeHubDivision,
  sanitizeStudentRecord,
  buildDeterministicStudentId,
  downloadMasterStudentExcel,
  buildParentPortalUrl,
} from "../utils/centralHubSync";
import {
  evaluateStudentMeeladCategory,
  getCategoryOptionsForGender,
  getStoredMadrasaTeams,
  getStoredMeeladRuleConfig,
  getStoredTeamSpiritConfig,
  getTeamsForStudentGender,
  MadrasaTeam,
  MeeladRuleConfig,
} from "../utils/meeladTeamEngine";

const CLASSES_1_TO_12 = Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`);

export interface QuickStudentAddSheetProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  classDivisionsMap?: Record<string, ClassDivisionEntry[]>;
  madrasaName?: string;
  madrasaPlace?: string;
  shiftsMode?: string;
  classShiftMap?: Record<string, "Shift 1" | "Shift 2" | "Shift 3">;
  autoCalculateMeeladCategory?: boolean;
  initialMode?: "batch_names" | "single" | "excel_csv";
  initialStudentToEdit?: Student | null;
  defaultClass?: string;
  defaultDivision?: string;
  lockedClassLevel?: string;
  lockedDivision?: string; // If Usthad is locked to e.g. "A" (not "All")
  studentPinSource?: StudentPinSourceType;
  onUpdateStudentPinSource?: (newSource: StudentPinSourceType) => void;
  onUpsertStudents: (upserted: Student[]) => void;
  onUpdateClassDivisions?: (nextMap: Record<string, ClassDivisionEntry[]>) => void;
  onOpenSamasthaImporter?: () => void;
  onOpenCentralHub?: () => void;
  instId?: string;
  isDark?: boolean;
}

export default function QuickStudentAddSheet({
  isOpen,
  onClose,
  students,
  classDivisionsMap = {},
  madrasaName = "Madrasa",
  madrasaPlace = "",
  shiftsMode = "single",
  classShiftMap = {},
  autoCalculateMeeladCategory = true,
  initialMode = "batch_names",
  initialStudentToEdit = null,
  defaultClass = "Class 1",
  defaultDivision = "A",
  lockedClassLevel,
  lockedDivision,
  studentPinSource,
  onUpdateStudentPinSource,
  onUpsertStudents,
  onUpdateClassDivisions,
  onOpenSamasthaImporter,
  onOpenCentralHub,
  instId,
  isDark = false,
}: QuickStudentAddSheetProps) {
  const effectiveDefaultClass = normalizeHubClass(lockedClassLevel || initialStudentToEdit?.classLevel || defaultClass);
  const effectiveDefaultDiv =
    lockedDivision && lockedDivision !== "All"
      ? normalizeHubDivision(lockedDivision)
      : normalizeHubDivision(initialStudentToEdit?.division || defaultDivision);

  const [activeTab, setActiveTab] = useState<"batch_names" | "single" | "excel_csv">(
    initialStudentToEdit ? "single" : initialMode
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isSavedConfirmation, setIsSavedConfirmation] = useState<boolean>(false);
  const [showPolicySelector, setShowPolicySelector] = useState<boolean>(false);
  const [showPolicyBanner, setShowPolicyBanner] = useState<boolean>(false);
  const [showCustomPinReset, setShowCustomPinReset] = useState<boolean>(
    Boolean(initialStudentToEdit?.customPin || studentPinSource === "custom_pin")
  );

  // --- TAB 1: BATCH LINE-BY-LINE ENTRY STATE (Class -> Boys/Girls -> Division -> Names) ---
  const [batchClass, setBatchClass] = useState<string>(effectiveDefaultClass);
  const [batchGender, setBatchGender] = useState<"Male" | "Female">("Male");
  const [batchDivision, setBatchDivision] = useState<string>(effectiveDefaultDiv);
  const [batchNamesText, setBatchNamesText] = useState<string>("");

  // --- TAB 2: SINGLE STUDENT ADD / EDIT / PIN RESET FORM STATE ---
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formClass, setFormClass] = useState(effectiveDefaultClass);
  const [formDivision, setFormDivision] = useState(effectiveDefaultDiv);
  const [formGender, setFormGender] = useState<"Male" | "Female">("Male");
  const [formAdmNo, setFormAdmNo] = useState("");
  const [formRollNo, setFormRollNo] = useState("");
  const [formSamasthaId, setFormSamasthaId] = useState("");
  const [formDob, setFormDob] = useState("");
  const [formAadhaar, setFormAadhaar] = useState("");
  const [formFather, setFormFather] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formAddress, setFormAddress] = useState("");
  const [formCustomPin, setFormCustomPin] = useState("");
  const [formHouseTeam, setFormHouseTeam] = useState("");
  const [formHouseTeamId, setFormHouseTeamId] = useState("");
  const [formFestivalCat, setFormFestivalCat] = useState("");
  const [formFestivalCatManual, setFormFestivalCatManual] = useState(false);
  const [formFamilyId, setFormFamilyId] = useState("");
  const [formIsActive, setFormIsActive] = useState(true);
  const [pendingWaConfirm, setPendingWaConfirm] = useState<{
    url: string;
    studentName: string;
    pin: string;
    portalLink: string;
  } | null>(null);
  const [madrasaTeams, setMadrasaTeams] = useState<MadrasaTeam[]>(() => getStoredMadrasaTeams());
  const [meeladRuleConfig, setMeeladRuleConfig] = useState<MeeladRuleConfig>(() => getStoredMeeladRuleConfig());
  const [separateGenderTeams, setSeparateGenderTeams] = useState<boolean>(
    () => getStoredTeamSpiritConfig().separateGenderTeams
  );

  useEffect(() => {
    if (!isOpen) return;
    setStatusMsg(null);
    setIsSavedConfirmation(false);
    const freshTeams = getStoredMadrasaTeams();
    const freshRules = getStoredMeeladRuleConfig();
    const freshSpirit = getStoredTeamSpiritConfig();
    setMadrasaTeams(freshTeams);
    setMeeladRuleConfig(freshRules);
    setSeparateGenderTeams(Boolean(freshSpirit.separateGenderTeams));

    if (initialStudentToEdit) {
      setActiveTab("single");
      setEditingId(initialStudentToEdit.id);
      setFormName(initialStudentToEdit.name || "");
      setFormClass(normalizeHubClass(initialStudentToEdit.classLevel));
      setFormDivision(normalizeHubDivision(initialStudentToEdit.division));
      setFormGender(initialStudentToEdit.gender === "Female" ? "Female" : "Male");
      setFormAdmNo(initialStudentToEdit.admissionNumber || "");
      setFormRollNo(String(initialStudentToEdit.rollNo ?? initialStudentToEdit.rollNumber ?? ""));
      setFormSamasthaId(initialStudentToEdit.samasthaId || "");
      setFormDob(initialStudentToEdit.dob || "");
      setFormAadhaar(sanitizeAadhaarLast6(initialStudentToEdit.aadhaar));
      setFormFather(initialStudentToEdit.fatherName || "");
      setFormPhone(initialStudentToEdit.phone || "");
      setFormAddress(initialStudentToEdit.address || "");
      setFormCustomPin(initialStudentToEdit.customPin || "");
      setFormHouseTeam(initialStudentToEdit.houseTeam || "");
      setFormHouseTeamId(initialStudentToEdit.houseTeamId || "");
      setFormFestivalCat(initialStudentToEdit.festivalCategory || "");
      setFormFestivalCatManual(Boolean(initialStudentToEdit.festivalCategoryManual));
      setFormFamilyId(initialStudentToEdit.familyId || "");
      setFormIsActive(initialStudentToEdit.isActive !== false);
    } else {
      setActiveTab(initialMode || "batch_names");
      setEditingId(null);
      setBatchClass(effectiveDefaultClass);
      setBatchDivision(effectiveDefaultDiv);
      setFormName("");
      setFormClass(effectiveDefaultClass);
      setFormDivision(effectiveDefaultDiv);
      setFormGender("Male");
      setFormAdmNo("");
      setFormRollNo("");
      setFormSamasthaId("");
      setFormDob("");
      setFormAadhaar("");
      setFormFather("");
      setFormPhone("");
      setFormAddress("");
      setFormCustomPin("");
      setFormHouseTeam("");
      setFormHouseTeamId("");
      setFormFamilyId("");
      const initEval = evaluateStudentMeeladCategory(
        { dob: "", classLevel: effectiveDefaultClass, gender: "Male" },
        freshRules
      );
      setFormFestivalCat(
        autoCalculateMeeladCategory && freshRules.mode !== "manual"
          ? initEval.resolvedCategory || calculateMeeladCategory("", effectiveDefaultClass, true)
          : ""
      );
      setFormFestivalCatManual(false);
      setFormIsActive(true);
    }
  }, [isOpen, initialStudentToEdit, initialMode, effectiveDefaultClass, effectiveDefaultDiv, autoCalculateMeeladCategory]);

  const liveMeeladEval = useMemo(
    () =>
      evaluateStudentMeeladCategory(
        { dob: formDob, classLevel: formClass, gender: formGender },
        meeladRuleConfig
      ),
    [formDob, formClass, formGender, meeladRuleConfig]
  );

  const meeladCategoryOptions = useMemo(
    () => getCategoryOptionsForGender(meeladRuleConfig, formGender),
    [meeladRuleConfig, formGender]
  );

  const availableTeamsForForm = useMemo(
    () => getTeamsForStudentGender(madrasaTeams, separateGenderTeams, formGender),
    [madrasaTeams, separateGenderTeams, formGender]
  );

  const matchingPhoneSiblings = useMemo(() => {
    const cleanP = (formPhone || "").replace(/\D/g, "");
    if (!cleanP || cleanP.length < 6) return [];
    return students.filter((s) => {
      if (!s || s.id === editingId || s.isActive === false) return false;
      const otherClean = String(s.phone || "").replace(/\D/g, "");
      return otherClean && otherClean === cleanP;
    });
  }, [formPhone, students, editingId]);

  // Cohort divisions available for batchClass
  const divisionsForBatchClass = useMemo(() => {
    const mapDivs = classDivisionsMap[batchClass] || [];
    const set = new Set<string>(mapDivs.map((d) => normalizeHubDivision(d.division)));
    students
      .filter((s) => normalizeHubClass(s.classLevel) === batchClass)
      .forEach((s) => set.add(normalizeHubDivision(s.division)));
    if (set.size === 0) set.add("A");
    if (lockedDivision && lockedDivision !== "All") {
      return [normalizeHubDivision(lockedDivision)];
    }
    return Array.from(set).sort();
  }, [classDivisionsMap, students, batchClass, lockedDivision]);

  // Divisions available for formClass
  const divisionsForFormClass = useMemo(() => {
    const mapDivs = classDivisionsMap[formClass] || [];
    const set = new Set<string>(mapDivs.map((d) => normalizeHubDivision(d.division)));
    students
      .filter((s) => normalizeHubClass(s.classLevel) === formClass)
      .forEach((s) => set.add(normalizeHubDivision(s.division)));
    if (set.size === 0) set.add("A");
    if (lockedDivision && lockedDivision !== "All") {
      return [normalizeHubDivision(lockedDivision)];
    }
    return Array.from(set).sort();
  }, [classDivisionsMap, students, formClass, lockedDivision]);

  // Auto-load cohort names into textarea when cohort changes
  const cohortStudents = useMemo(() => {
    return students
      .filter(
        (s) =>
          s.isActive !== false &&
          normalizeHubClass(s.classLevel) === batchClass &&
          normalizeHubDivision(s.division) === normalizeHubDivision(batchDivision) &&
          s.gender === batchGender
      )
      .sort((a, b) => {
        const ra = parseInt(String(a.rollNo ?? a.rollNumber ?? a.admissionNumber ?? "0").replace(/\D/g, ""), 10) || 0;
        const rb = parseInt(String(b.rollNo ?? b.rollNumber ?? b.admissionNumber ?? "0").replace(/\D/g, ""), 10) || 0;
        if (ra !== rb) return ra - rb;
        return a.name.localeCompare(b.name);
      });
  }, [students, batchClass, batchDivision, batchGender]);

  const cohortKeyRef = useRef<string>("");
  useEffect(() => {
    if (!isOpen || activeTab !== "batch_names") return;
    const currentKey = `${batchClass}_${batchDivision}_${batchGender}`;
    if (cohortKeyRef.current === currentKey && batchNamesText.trim().length > 0) return;
    cohortKeyRef.current = currentKey;

    if (cohortStudents.length === 0) {
      setBatchNamesText("");
      return;
    }
    const text = cohortStudents
      .map((s, idx) => {
        const prefix = s.rollNo || s.rollNumber || s.admissionNumber || String(idx + 1);
        return `${prefix}. ${s.name}`;
      })
      .join("\n");
    setBatchNamesText(text);
  }, [isOpen, activeTab, batchClass, batchDivision, batchGender]);

  const handleAddDivision = (targetClass: string, setter: (div: string) => void) => {
    if (lockedDivision && lockedDivision !== "All") return;
    const existingDivs = classDivisionsMap[targetClass] || [{ id: `c-${targetClass}-A`, division: "A", boys: 0, girls: 0 }];
    const candidates = ["A", "B", "C", "D", "E", "F", "G", "H"];
    const used = new Set(existingDivs.map((d) => normalizeHubDivision(d.division)));
    students
      .filter((s) => normalizeHubClass(s.classLevel) === targetClass)
      .forEach((s) => used.add(normalizeHubDivision(s.division)));
    const nextLetter = candidates.find((c) => !used.has(c)) || `D${used.size + 1}`;
    const nextMap = {
      ...classDivisionsMap,
      [targetClass]: [
        ...existingDivs,
        { id: `c-${targetClass}-${nextLetter}-${Date.now()}`, division: nextLetter, boys: 0, girls: 0 },
      ],
    };
    if (onUpdateClassDivisions) onUpdateClassDivisions(nextMap);
    setter(nextLetter);
    setStatusMsg(`✅ ${targetClass}-ലേക്ക് ഡിവിഷൻ ${nextLetter} ചേർത്തു.`);
  };

  const handleSaveBatchNames = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = batchNamesText
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) {
      setStatusMsg("⚠️ ദയവായി കുറഞ്ഞത് ഒരു കുട്ടിയുടെ പേരെങ്കിലും ടൈപ്പ് ചെയ്യുക.");
      return;
    }

    const shift = shiftsMode === "single" ? "Shift 1" : classShiftMap[batchClass] || "Shift 1";
    const cleanDiv = normalizeHubDivision(batchDivision);

    const upsertedList: Student[] = lines.map((rawLine, idx) => {
      const existing = cohortStudents[idx];
      const parsed = parseBatchStudentLine(rawLine, idx + 1);
      const hasExplicitNo = /^(\d+)[\.\,\:\s\-]+(.+)$/.test(rawLine);
      const rollVal = hasExplicitNo ? parsed.admNo : existing?.rollNo || existing?.rollNumber || String(idx + 1);

      const base: Partial<Student> = existing
        ? {
            ...existing,
            name: parsed.studentName,
            gender: batchGender,
            classLevel: batchClass,
            division: cleanDiv,
            rollNo: rollVal,
            rollNumber: rollVal,
            isPlaceholder: false,
            updatedAt: new Date().toISOString(),
          }
        : {
            id: buildDeterministicStudentId({
              classLevel: batchClass,
              division: cleanDiv,
              name: parsed.studentName,
              rollNo: rollVal,
            }),
            admissionNumber: "", // Not mandatory!
            rollNo: rollVal,
            rollNumber: rollVal,
            name: parsed.studentName,
            gender: batchGender,
            classLevel: batchClass,
            division: cleanDiv,
            shift,
            address: madrasaPlace || "",
            isActive: true,
            isPlaceholder: false,
            sourceModule: "hub",
            updatedAt: new Date().toISOString(),
          };
      return sanitizeStudentRecord(base, { autoCalculateMeeladCategory });
    });

    onUpsertStudents(upsertedList);
    setIsSavedConfirmation(true);
    setStatusMsg(
      `✅ ${batchClass} (Div ${cleanDiv} · ${batchGender === "Male" ? "ആൺ" : "പെൺ"}) — ${upsertedList.length} കുട്ടികളെ എല്ലാ ആപ്പുകളിലേക്കും സേവ് & സിങ്ക് ചെയ്തു!`
    );
  };

  const handleSaveSingleStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setStatusMsg("⚠️ വിദ്യാർത്ഥിയുടെ പേര് നിർബന്ധമാണ്.");
      return;
    }

    const cleanCls = normalizeHubClass(formClass);
    const cleanDiv = normalizeHubDivision(formDivision);
    const cleanAadhaar = sanitizeAadhaarLast6(formAadhaar);
    const shift = shiftsMode === "single" ? "Shift 1" : classShiftMap[cleanCls] || "Shift 1";

    const existingObj = editingId ? students.find((s) => s.id === editingId) : undefined;
    const record = sanitizeStudentRecord(
      {
        ...(existingObj || {}),
        id:
          editingId ||
          buildDeterministicStudentId({
            samasthaId: formSamasthaId,
            admissionNumber: formAdmNo,
            classLevel: cleanCls,
            division: cleanDiv,
            name: formName,
            rollNo: formRollNo,
          }),
        name: formName.trim(),
        classLevel: cleanCls,
        division: cleanDiv,
        gender: formGender,
        admissionNumber: formAdmNo.trim(), // Optional — can be ""
        rollNo: formRollNo.trim() || existingObj?.rollNo || "",
        rollNumber: formRollNo.trim() || existingObj?.rollNumber || "",
        samasthaId: formSamasthaId.trim() || undefined,
        dob: formDob.trim(),
        aadhaar: cleanAadhaar, // Strictly last 6 digits
        fatherName: formFather.trim(),
        phone: formPhone.trim(),
        address: formAddress.trim() || madrasaPlace || "",
        customPin: formCustomPin.trim() || undefined,
        shift: existingObj?.shift || shift,
        houseTeam: formHouseTeam.trim() || undefined,
        houseTeamId: formHouseTeamId || undefined,
        festivalCategory:
          formFestivalCat.trim() ||
          (autoCalculateMeeladCategory && meeladRuleConfig.mode !== "manual"
            ? liveMeeladEval.resolvedCategory || calculateMeeladCategory(formDob, cleanCls, true)
            : ""),
        festivalCategoryManual: formFestivalCatManual || undefined,
        familyId: formFamilyId.trim() || undefined,
        isActive: formIsActive,
        isPlaceholder: false,
        sourceModule: "hub",
        updatedAt: new Date().toISOString(),
      },
      { autoCalculateMeeladCategory }
    );

    onUpsertStudents([record]);
    setIsSavedConfirmation(true);
    setStatusMsg(`✅ ${record.name} (${record.classLevel} · Div ${record.division}) എല്ലാ ആപ്പുകളിലേക്കും സിങ്ക് ചെയ്തു!`);
    if (!editingId) {
      setFormName("");
      setFormAdmNo("");
      setFormSamasthaId("");
      setFormDob("");
      setFormAadhaar("");
      setFormFather("");
      setFormPhone("");
      setFormCustomPin("");
      setFormFamilyId("");
      const nextRoll = parseInt(formRollNo, 10);
      setFormRollNo(!isNaN(nextRoll) ? String(nextRoll + 1) : "");
    }
  };

  const handleGenerateRandomPin = () => {
    const pin = String(Math.floor(1000 + Math.random() * 9000));
    setFormCustomPin(pin);
    setIsSavedConfirmation(false);
  };

  const handleShareStudentPinWhatsApp = () => {
    const activePinInfo = getEffectiveStudentPinInfo(
      {
        aadhaar: sanitizeAadhaarLast6(formAadhaar),
        dob: formDob,
        admissionNumber: formAdmNo,
        rollNo: formRollNo,
        customPin: formCustomPin,
      },
      studentPinSource || "dob"
    );
    const pinToShare = formCustomPin.trim() || activePinInfo.pinValue || activePinInfo.pin || "";
    const shareMadrasaId =
      (typeof window !== "undefined" ? (localStorage.getItem("madrasa_reg_no") || "").trim() : "") ||
      (madrasaName || "").trim() ||
      (typeof window !== "undefined" ? (localStorage.getItem("madrasa_name") || "").trim() : "");
    const portalLink = buildParentPortalUrl(instId || shareMadrasaId || "demo_madrasa", {
      madrasa: shareMadrasaId || undefined,
      classLevel: formClass,
      division: formDivision,
      studentId: editingId || undefined,
    });
    const msg =
      `📢 *${madrasaName || "മദ്റസ"} — പാരന്റ് & സ്റ്റുഡന്റ് പോർട്ടൽ*\n\n` +
      `അസ്സലാമു അലൈക്കും,\n` +
      `*${formName || "വിദ്യാർത്ഥി"}* (${formClass} · Div ${formDivision}) പരീക്ഷാ ഫലം, തർബിയ്യത്ത്, മീലാദ് വിവരങ്ങൾ, ഹാജർ & ടൈംടേബിൾ എന്നിവ പരിശോധിക്കാനുള്ള ലിങ്ക്:\n\n` +
      (pinToShare ? `🔑 *ലോഗിൻ PIN:* *${pinToShare}*\n` : "") +
      `🔗 *പോർട്ടൽ ലിങ്ക്:* ${portalLink}`;
    const cleanPhone = formPhone.replace(/\D/g, "");
    const targetUrl =
      cleanPhone.length >= 10
        ? `https://wa.me/${cleanPhone.length === 10 ? "91" + cleanPhone : cleanPhone}?text=${encodeURIComponent(msg)}`
        : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
    setPendingWaConfirm({
      url: targetUrl,
      studentName: formName || "വിദ്യാർത്ഥി",
      pin: pinToShare,
      portalLink,
    });
  };

  if (!isOpen) return null;

  const surface = isDark ? "bg-slate-900 text-slate-100 border-slate-800" : "bg-white text-slate-900 border-slate-200";
  const inputCls = isDark
    ? "bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 focus:border-emerald-500"
    : "bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white";

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full sm:max-w-2xl lg:max-w-4xl max-h-[92vh] sm:max-h-[94vh] flex flex-col rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden ${surface}`}
      >
        {/* Mobile Drag Pill */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className={`w-10 h-1.5 rounded-full ${isDark ? "bg-slate-700" : "bg-slate-300"}`} />
        </div>

        {/* Sticky Sheet Header */}
        <div
          className={`px-4 sm:px-6 py-3 border-b flex items-center justify-between gap-3 shrink-0 ${
            isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-white"
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <UserPlus className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm sm:text-base truncate">
                  {editingId ? "വിദ്യാർത്ഥി എഡിറ്റ് & PIN റീസെറ്റ്" : "വിദ്യാർത്ഥികളെ ചേർക്കുക (Universal Sync)"}
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {lockedClassLevel
                    ? `സ്കോപ്പ്: ${lockedClassLevel}${lockedDivision && lockedDivision !== "All" ? ` · Div ${lockedDivision}` : ""} · എല്ലാ ആപ്പുകളിലേക്കും ഓട്ടോ സിങ്ക്`
                    : "Seating · Result · Tarbiyah · Meelad — ഒരൊറ്റ ഡാറ്റാബേസ്"}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenCentralHub && !lockedClassLevel && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCentralHub();
                }}
                className={`hidden sm:inline-flex items-center gap-1 px-2.5 min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer whitespace-nowrap ${
                  isDark
                    ? "bg-slate-800 hover:bg-slate-700 border-slate-700 text-emerald-300"
                    : "bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800"
                }`}
              >
                <span>സെൻട്രൽ ഹബ്</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className={`w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer transition ${
                isDark ? "bg-slate-800 hover:bg-slate-700 text-slate-300" : "bg-slate-100 hover:bg-slate-200 text-slate-600"
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 3-Tab Switcher (Mobile-friendly 44px+ buttons) */}
        <div
          className={`px-4 sm:px-6 py-2 border-b shrink-0 ${
            isDark ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-slate-50"
          }`}
        >
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setIsSavedConfirmation(false);
                setActiveTab("batch_names");
              }}
              className={`min-h-[42px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === "batch_names"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : isDark
                  ? "bg-slate-900 text-slate-300 border border-slate-800"
                  : "bg-white text-slate-700 border border-slate-200"
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">വരിവരിയായി പേര്</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsSavedConfirmation(false);
                setActiveTab("single");
              }}
              className={`min-h-[42px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === "single"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : isDark
                  ? "bg-slate-900 text-slate-300 border border-slate-800"
                  : "bg-white text-slate-700 border border-slate-200"
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{editingId ? "എഡിറ്റ് & PIN" : "ഒരാൾ / PIN"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsSavedConfirmation(false);
                setActiveTab("excel_csv");
              }}
              className={`min-h-[42px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === "excel_csv"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : isDark
                  ? "bg-emerald-950/40 text-emerald-300 border border-emerald-700/80"
                  : "bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-2xs font-extrabold"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">⭐ Excel / സമസ്ത CSV</span>
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Body (Scrolls on Phone if needed; Fits 0-Scroll on Laptop) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 lg:px-6 lg:py-3.5 space-y-3">
          {/* CENTRAL HUB MASTER POLICY GUIDANCE BANNER (COMPACT COLLAPSIBLE) */}
          {(() => {
            const pinSourceLabelsMl: Record<StudentPinSourceType, { label: string; desc: string }> = {
              dob: { label: "ജനനത്തീയതി (DOB) - ഡിഫോൾട്ട്", desc: "കലണ്ടർ Date Picker വഴി ജനനത്തീയതി തിരഞ്ഞെടുത്ത് ലോഗിൻ ചെയ്യാം" },
              aadhaar_last6: { label: "ആധാർ അവസാന 6 അക്കം", desc: "ആധാർ നമ്പറിന്റെ അവസാന 6 അക്കം വഴി ലോഗിൻ ചെയ്യാം" },
              aadhaar_last4: { label: "ആധാർ അവസാന 4 അക്കം", desc: "ആധാർ നമ്പറിന്റെ അവസാന 4 അക്കം വഴി ലോഗിൻ ചെയ്യാം" },
              adm_no: { label: "അഡ്മിഷൻ നമ്പർ", desc: "മദ്റസ അഡ്മിഷൻ നമ്പർ വഴി ലോഗിൻ ചെയ്യാം" },
              custom_pin: { label: "വ്യക്തിഗത കസ്റ്റം PIN", desc: "ഓരോ കുട്ടിക്കും ഉസ്താദ് നൽകുന്ന പ്രത്യേക PIN" },
              open_access: { label: "ഓപ്പൺ ആക്സസ്", desc: "പാസ്‌വേഡ് ആവശ്യമില്ലാതെ നേരിട്ട് ഫലം കാണാം" },
            };
            const activePinSource = studentPinSource || "dob";
            const currentInfo = pinSourceLabelsMl[activePinSource] || pinSourceLabelsMl.dob;

            return (
              <div className={`px-3 py-2 rounded-2xl border text-xs ${
                isDark ? "bg-slate-900 border-slate-800 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-700"
              }`}>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPolicyBanner(prev => !prev)}
                    className="font-bold flex items-center gap-1.5 text-[11px] cursor-pointer hover:underline text-left truncate"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>മാസ്റ്റർ PIN പോളിസി: <strong className="text-emerald-600">{currentInfo.label}</strong></span>
                    <span className="text-[10px] text-slate-400 shrink-0">({showPolicyBanner ? "മടക്കുക ▲" : "വിവരങ്ങൾ ▼"})</span>
                  </button>
                  {onUpdateStudentPinSource && (
                    <button
                      type="button"
                      onClick={() => setShowPolicySelector(prev => !prev)}
                      className="px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {showPolicySelector ? "പോളിസി മടക്കുക" : "⚙️ മാറ്റുക"}
                    </button>
                  )}
                </div>

                {showPolicyBanner && (
                  <p className="text-[11px] leading-relaxed mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 opacity-90">
                    സെൻട്രൽ ഹബ്ബിൽ സെറ്റ് ചെയ്തിരിക്കുന്ന മാസ്റ്റർ പോളിസി പ്രകാരം കുട്ടികളുടെ ഡാറ്റയിൽ നിന്ന് സിസ്റ്റം <strong>സ്വയം (Automatic)</strong> ലോഗിൻ PIN എടുത്തുകൊള്ളും. അധ്യാപകർ പുതിയതായി PIN ടൈപ്പ് ചെയ്യേണ്ടതില്ല. സമസ്ത CSV വഴി ഡാറ്റ ലഭിക്കും.
                  </p>
                )}

                {showPolicySelector && onUpdateStudentPinSource && (
                  <div className={`p-3 rounded-xl border space-y-2 mt-2 ${
                    isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-white border-emerald-300 text-slate-900"
                  }`}>
                    <div className="font-extrabold text-[11px] text-emerald-700 dark:text-emerald-400">
                      1-സ്റ്റെപ്പ് പോളിസി മാറ്റുക (മാസ്റ്റർ കൺട്രോൾ):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {(["dob", "aadhaar_last6", "aadhaar_last4", "adm_no", "custom_pin", "open_access"] as StudentPinSourceType[]).map(src => {
                        const isSel = activePinSource === src;
                        const info = pinSourceLabelsMl[src];
                        return (
                          <button
                            key={src}
                            type="button"
                            onClick={() => {
                              onUpdateStudentPinSource(src);
                              setShowPolicySelector(false);
                            }}
                            className={`p-2 rounded-xl text-left border text-[11px] font-bold flex items-center justify-between gap-1 cursor-pointer transition ${
                              isSel
                                ? "bg-emerald-600 border-emerald-700 text-white"
                                : isDark ? "bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-300" : "bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700"
                            }`}
                          >
                            <span>{info.label}</span>
                            {isSel && <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/20">Active</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {statusMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {/* TAB 1: EXACT LINE-BY-LINE COHORT ENTRY (1-COL MOBILE -> 2-COL LAPTOP 0-SCROLL) */}
          {activeTab === "batch_names" && (
            <form
              id="quick-student-batch-form"
              onSubmit={handleSaveBatchNames}
              onChangeCapture={() => {
                if (isSavedConfirmation) setIsSavedConfirmation(false);
              }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:gap-4 items-start text-xs"
            >
              <div className="lg:col-span-5 space-y-3">
                <div>
                  <label className="block font-bold mb-1 text-slate-600 dark:text-slate-300">
                    ക്ലാസ് തിരഞ്ഞെടുക്കുക *
                  </label>
                  <select
                    value={batchClass}
                    disabled={Boolean(lockedClassLevel)}
                    onChange={(e) => {
                      const nextCls = e.target.value;
                      setBatchClass(nextCls);
                      const divs = classDivisionsMap[nextCls] || [];
                      if (divs.length > 0) setBatchDivision(normalizeHubDivision(divs[0].division));
                      else setBatchDivision("A");
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-xl border font-bold outline-none ${inputCls} disabled:opacity-70`}
                  >
                    {CLASSES_1_TO_12.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1 text-slate-600 dark:text-slate-300">
                    ആൺ / പെൺ *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setBatchGender("Male")}
                      className={`min-h-[44px] rounded-xl border font-bold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                        batchGender === "Male"
                          ? "bg-blue-600 border-blue-700 text-white"
                          : isDark
                          ? "bg-slate-950 border-slate-700 text-slate-300"
                          : "bg-slate-50 border-slate-300 text-slate-700"
                      }`}
                    >
                      <span>👦 ആൺകുട്ടികൾ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBatchGender("Female")}
                      className={`min-h-[44px] rounded-xl border font-bold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                        batchGender === "Female"
                          ? "bg-pink-600 border-pink-700 text-white"
                          : isDark
                          ? "bg-slate-950 border-slate-700 text-slate-300"
                          : "bg-slate-50 border-slate-300 text-slate-700"
                      }`}
                    >
                      <span>👧 പെൺകുട്ടികൾ</span>
                    </button>
                  </div>
                </div>

                {/* Division Selector + Add Division */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-bold text-slate-600 dark:text-slate-300">ഡിവിഷൻ (Division)</label>
                    {(!lockedDivision || lockedDivision === "All") && (
                      <button
                        type="button"
                        onClick={() => handleAddDivision(batchClass, setBatchDivision)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>ഡിവിഷൻ</span>
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {divisionsForBatchClass.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setBatchDivision(d)}
                        className={`min-h-[40px] px-3.5 rounded-xl border font-bold cursor-pointer transition ${
                          batchDivision === d
                            ? "bg-slate-900 text-white border-slate-900 dark:bg-emerald-600 dark:border-emerald-500"
                            : isDark
                            ? "bg-slate-950 border-slate-700 text-slate-300"
                            : "bg-slate-50 border-slate-300 text-slate-700"
                        }`}
                      >
                        Div {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column on Laptop: Multiline Names Textarea */}
              <div className="lg:col-span-7 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700 dark:text-slate-200">
                    കുട്ടികളുടെ പേരുകൾ (ഒരു വരിയിൽ ഒരാൾ):
                  </label>
                  <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {batchNamesText.split("\n").filter((l) => l.trim()).length} പേർ
                  </span>
                </div>
                <textarea
                  rows={8}
                  value={batchNamesText}
                  onChange={(e) => setBatchNamesText(e.target.value)}
                  placeholder={"ഉദാ:\n1. Muhammed Shafi\n2. Abdulla K\n3. Rizwan P\n(അല്ലെങ്കിൽ പേര് മാത്രം വരിവരിയായി ടൈപ്പ് ചെയ്യുക)"}
                  className={`w-full p-3 rounded-2xl border outline-none text-sm leading-relaxed font-medium ${inputCls}`}
                />
                <p className="text-[11px] text-slate-500">
                  അഡ്മിഷൻ നമ്പർ നിർബന്ധമില്ല · Seating, Result, Tarbiyah ആപ്പുകളിലെല്ലാം ഉടൻ അപ്‌ഡേറ്റ് ആകും.
                </p>
              </div>
            </form>
          )}

          {/* TAB 2: SINGLE ADD / FULL EDIT / PARENT PIN RESET (1-COL MOBILE -> 3/4-COL LAPTOP 0-SCROLL) */}
          {activeTab === "single" && (
            <form
              id="quick-student-single-form"
              onSubmit={handleSaveSingleStudent}
              onChangeCapture={() => {
                if (isSavedConfirmation) setIsSavedConfirmation(false);
              }}
              className="space-y-2.5 text-xs"
            >
              {/* Row 1: Name + Class + Division */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="sm:col-span-2 lg:col-span-2">
                  <label className="block font-bold mb-1">വിദ്യാർത്ഥിയുടെ പേര് *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="ഉദാ: Muhammed Shafi"
                    className={`w-full min-h-[42px] px-3 rounded-xl border font-bold outline-none ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">ക്ലാസ് *</label>
                  <select
                    value={formClass}
                    disabled={Boolean(lockedClassLevel)}
                    onChange={(e) => {
                      const cls = e.target.value;
                      setFormClass(cls);
                      if (autoCalculateMeeladCategory && !formFestivalCat) {
                        setFormFestivalCat(calculateMeeladCategory(formDob, cls, true));
                      }
                    }}
                    className={`w-full min-h-[42px] px-2.5 rounded-xl border font-bold outline-none ${inputCls} disabled:opacity-70`}
                  >
                    {CLASSES_1_TO_12.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">ഡിവിഷൻ</label>
                  <select
                    value={formDivision}
                    disabled={Boolean(lockedDivision && lockedDivision !== "All")}
                    onChange={(e) => setFormDivision(e.target.value)}
                    className={`w-full min-h-[42px] px-2.5 rounded-xl border font-bold outline-none ${inputCls} disabled:opacity-70`}
                  >
                    {divisionsForFormClass.map((d) => (
                      <option key={d} value={d}>
                        Div {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 2: Gender + Roll + Adm No + Samastha ID */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">ആൺ / പെൺ *</label>
                  <select
                    value={formGender}
                    onChange={(e) => setFormGender(e.target.value as any)}
                    className={`w-full min-h-[42px] px-2.5 rounded-xl border font-bold outline-none ${inputCls}`}
                  >
                    <option value="Male">👦 ആൺ</option>
                    <option value="Female">👧 പെൺ</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">റോൾ നമ്പർ</label>
                  <input
                    type="text"
                    value={formRollNo}
                    onChange={(e) => setFormRollNo(e.target.value)}
                    placeholder="1"
                    className={`w-full min-h-[42px] px-3 rounded-xl border font-mono font-bold outline-none tabular-nums ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">അഡ്മിഷൻ നം</label>
                  <input
                    type="text"
                    value={formAdmNo}
                    onChange={(e) => setFormAdmNo(e.target.value)}
                    placeholder="നിർബന്ധമില്ല"
                    className={`w-full min-h-[42px] px-3 rounded-xl border font-mono outline-none tabular-nums ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">സമസ്ത ID</label>
                  <input
                    type="text"
                    value={formSamasthaId}
                    onChange={(e) => setFormSamasthaId(e.target.value)}
                    placeholder="F0166..."
                    className={`w-full min-h-[42px] px-3 rounded-xl border font-mono outline-none ${inputCls}`}
                  />
                </div>
              </div>

              {/* Row 3: DOB + Aadhaar + Father + Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">ജനനത്തീയതി (DOB)</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={formDob}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormDob(val);
                        if (autoCalculateMeeladCategory) {
                          const suggested = calculateMeeladCategory(val, formClass, true);
                          if (suggested) setFormFestivalCat(suggested);
                        }
                      }}
                      placeholder="DD/MM/YYYY"
                      className={`flex-1 min-w-0 min-h-[42px] px-2.5 rounded-xl border font-mono outline-none tabular-nums ${inputCls}`}
                    />
                    <input
                      type="date"
                      value={toDobDateInputValue(formDob)}
                      onChange={(e) => {
                        const formatted = formatDobReadable(e.target.value) || e.target.value;
                        setFormDob(formatted);
                        if (autoCalculateMeeladCategory) {
                          const suggested = calculateMeeladCategory(formatted, formClass, true);
                          if (suggested) setFormFestivalCat(suggested);
                        }
                      }}
                      title="കലണ്ടറിൽ നിന്നും തീയതി തിരഞ്ഞെടുക്കുക"
                      className={`w-10 min-h-[42px] px-1 rounded-xl border cursor-pointer shrink-0 ${inputCls}`}
                    />
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold mb-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">ആധാർ (അവസാന 6 അക്കം)</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={formAadhaar}
                    onChange={(e) => setFormAadhaar(sanitizeAadhaarLast6(e.target.value))}
                    placeholder="482910"
                    className={`w-full min-h-[42px] px-3 rounded-xl border font-mono tracking-widest font-bold outline-none tabular-nums ${inputCls}`}
                  />
                </div>

                <div>
                  <label className="block font-bold mb-1">വാപ്പ / രക്ഷിതാവിന്റെ പേര്</label>
                  <input
                    type="text"
                    value={formFather}
                    onChange={(e) => setFormFather(e.target.value)}
                    placeholder="Father / Guardian Name"
                    className={`w-full min-h-[42px] px-3 rounded-xl border outline-none ${inputCls}`}
                  />
                </div>

                <div>
                  <label className="block font-bold mb-1">രക്ഷിതാവിന്റെ WhatsApp / ഫോൺ</label>
                  <input
                    type="tel"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="10 digit phone number"
                    className={`w-full min-h-[42px] px-3 rounded-xl border font-mono outline-none tabular-nums ${inputCls}`}
                  />
                </div>
              </div>

              {/* Smart Phone Number Detection & Sibling Recommendation Box */}
              {matchingPhoneSiblings.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-xs space-y-2">
                  <div className="flex items-center gap-2 font-black text-emerald-950">
                    <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>📱 ഒരേ ഫോൺ നമ്പർ ഉള്ള മറ്റ് കുട്ടികൾ കണ്ടെത്തി (Smart Sibling Suggestion):</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {matchingPhoneSiblings.map((sib) => {
                      const cleanP = (formPhone || "").replace(/\D/g, "");
                      const targetFam = formFamilyId || sib.familyId || `fam_${cleanP}`;
                      const isLinked = formFamilyId && sib.familyId === formFamilyId;
                      return (
                        <button
                          key={sib.id}
                          type="button"
                          onClick={() => {
                            setFormFamilyId(targetFam);
                          }}
                          className={`min-h-[36px] px-3 rounded-xl font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                            isLinked
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-100"
                          }`}
                        >
                          <span>{sib.name} ({sib.classLevel})</span>
                          <span className="text-[10px] opacity-80">{isLinked ? "✓ ലിങ്ക് ചെയ്തു" : "+ കുടുംബമായി ലിങ്ക് ചെയ്യുക"}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-relaxed">
                    <strong>പ്രയോജനങ്ങൾ (Benefits):</strong> ഒരേ രക്ഷിതാവിന്റെ ഫോൺ നമ്പർ പങ്കിടുന്ന സഹോദരങ്ങളെ ഒറ്റ ക്ലിക്കിൽ Family ID വഴി ലിങ്ക് ചെയ്യാം. രക്ഷിതാക്കൾക്ക് പാരന്റ് പോർട്ടലിൽ ലോഗിൻ ചെയ്യുമ്പോൾ ഈ കുട്ടികളെല്ലാം ഒരേ പ്രൊഫൈലിൽ ലഭ്യമാവുകയും എളുപ്പത്തിൽ സ്വിച്ച് ചെയ്യാൻ സാധിക്കുകയും ചെയ്യും.
                  </p>
                </div>
              )}

              {/* Row 4: House/Team + Meelad Category + Optional Active Switch */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 items-end">
                <div>
                  <label className="flex items-center justify-between font-bold mb-1">
                    <span>
                      ഹൗസ് / ടീം
                      {separateGenderTeams && (
                        <span className="ml-1 text-[10px] font-semibold text-slate-500">
                          ({formGender === "Female" ? "പെൺ" : "ആൺ"})
                        </span>
                      )}
                    </span>
                    {formHouseTeam && (
                      <span
                        className="w-3 h-3 rounded-full inline-block border border-black/15"
                        style={{
                          backgroundColor:
                            availableTeamsForForm.find(
                              (t) => t.id === formHouseTeamId || t.name === formHouseTeam
                            )?.flagColor ||
                            madrasaTeams.find(
                              (t) => t.id === formHouseTeamId || t.name === formHouseTeam
                            )?.flagColor ||
                            "#059669",
                        }}
                      />
                    )}
                  </label>
                  <select
                    value={
                      availableTeamsForForm.find(
                        (t) => t.id === formHouseTeamId || t.name === formHouseTeam
                      )?.id || ""
                    }
                    onChange={(e) => {
                      const picked = availableTeamsForForm.find((t) => t.id === e.target.value);
                      if (picked) {
                        setFormHouseTeamId(picked.id);
                        setFormHouseTeam(picked.name);
                      } else {
                        setFormHouseTeamId("");
                        setFormHouseTeam("");
                      }
                    }}
                    className={`w-full min-h-[42px] px-3 rounded-xl border font-bold outline-none ${inputCls}`}
                  >
                    <option value="">-- ടീം തിരഞ്ഞെടുക്കുക --</option>
                    {availableTeamsForForm.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="flex items-center justify-between font-bold mb-1">
                    <span>മീലാദ് കാറ്റഗറി</span>
                    <span className="text-[10px] font-normal text-slate-500">
                      {meeladRuleConfig.mode === "manual"
                        ? "മാനുവൽ"
                        : formFestivalCatManual
                        ? "സദർ ലോക്ക്"
                        : "ഓട്ടോ"}
                    </span>
                  </label>
                  <select
                    value={formFestivalCat}
                    onChange={(e) => {
                      setFormFestivalCat(e.target.value);
                      setFormFestivalCatManual(Boolean(e.target.value));
                    }}
                    className={`w-full min-h-[42px] px-3 rounded-xl border font-bold outline-none ${inputCls}`}
                  >
                    <option value="">-- ബാധകമല്ല / None --</option>
                    {meeladCategoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    {formFestivalCat && !meeladCategoryOptions.includes(formFestivalCat) && (
                      <option value={formFestivalCat}>{formFestivalCat}</option>
                    )}
                  </select>
                </div>

                <div>
                  {editingId ? (
                    <label className={`flex items-center gap-2 min-h-[42px] px-3 rounded-xl border cursor-pointer ${
                      isDark ? "border-slate-700 bg-slate-950" : "border-slate-200 bg-slate-50"
                    }`}>
                      <input
                        type="checkbox"
                        checked={formIsActive}
                        onChange={(e) => setFormIsActive(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600"
                      />
                      <span className="font-bold">വിദ്യാർത്ഥി സജീവമാണ് (Active)</span>
                    </label>
                  ) : null}
                </div>
              </div>

              {liveMeeladEval.isCutoffException && (
                <p className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold">
                  ⚠️ {liveMeeladEval.exceptionReasonMl} → നിർദ്ദേശിക്കുന്ന കാറ്റഗറി: {liveMeeladEval.suggestedNextCategory}
                </p>
              )}

              {/* Parent Custom PIN Reset & WhatsApp Share Card (Active ONLY when studentPinSource === "custom_pin") */}
              {studentPinSource === "custom_pin" && (
                <div
                  className={`p-3 rounded-2xl border space-y-2 ${
                    isDark ? "bg-indigo-950/40 border-indigo-800/60" : "bg-indigo-50/70 border-indigo-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-extrabold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-indigo-600" />
                      <span>രക്ഷിതാവിന്റെ കസ്റ്റം PIN (PIN Reset)</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        maxLength={8}
                        value={formCustomPin}
                        onChange={(e) => setFormCustomPin(e.target.value)}
                        placeholder="ഉദാ: 2468"
                        className={`w-32 min-h-[38px] px-3 rounded-xl border font-mono font-black tracking-widest outline-none ${
                          isDark ? "bg-slate-900 border-slate-700 text-white" : "bg-white border-indigo-300 text-indigo-950"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={handleGenerateRandomPin}
                        className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-indigo-700 dark:text-indigo-300 font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>പുതിയ PIN</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleShareStudentPinWhatsApp}
                        className="min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>വാട്സ്ആപ്പ്</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Optional Family Group ID for Sibling Switcher */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center pt-0.5">
                <div>
                  <label className="block font-bold mb-1 text-[11px]">
                    ഫാമിലി ഗ്രൂപ്പ് ID (സഹോദരങ്ങളെ ബന്ധിപ്പിക്കാൻ - ഓപ്ഷണൽ)
                  </label>
                  <input
                    type="text"
                    value={formFamilyId}
                    onChange={(e) => setFormFamilyId(e.target.value)}
                    placeholder="ഉദാ: fam_101 (ഒരേ വീട്ടിലെ കുട്ടികൾക്ക് ഒരേ ID)"
                    className={`w-full min-h-[38px] px-3 rounded-xl border font-mono text-xs outline-none ${inputCls}`}
                  />
                </div>
                <p className="text-[10px] text-slate-500 leading-snug sm:pt-4">
                  സെൻട്രൽ ഹബ്ബിലെ Auto-Detect Families വഴിയും സഹോദരങ്ങളെ ഒറ്റ ക്ലിക്കിൽ ഗ്രൂപ്പ് ചെയ്യാം.
                </p>
              </div>
            </form>
          )}

          {/* TAB 3: EXCEL SAMPLE DOWNLOAD / UPLOAD / SAMASTHA CSV (SIDE-BY-SIDE ON LAPTOP) */}
          {activeTab === "excel_csv" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 text-xs items-stretch">
              {onOpenSamasthaImporter && (
                <div className={`p-4 rounded-3xl border flex flex-col justify-between gap-3 ${
                  isDark ? "bg-emerald-950/50 border-emerald-700 text-emerald-200" : "bg-emerald-50 border-emerald-300 text-emerald-950"
                }`}>
                  <div className="space-y-1.5">
                    <div className="font-extrabold text-sm flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span>സമസ്ത CSV / Excel സ്മാർട്ട് ഇംപോർട്ട്</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-[11px]">
                      സമസ്തയിൽ നിന്നുള്ള CSV ഫയലോ മാസ്റ്റർ Excel ഷീറ്റോ ഒറ്റ ക്ലിക്കിൽ അപ്‌ലോഡ് ചെയ്ത് മുഴുവൻ കുട്ടികളെയും ക്ലാസുകളെയും സെൻട്രൽ ഹബ്ബിലേക്ക് ഇംപോർട്ട് ചെയ്യുക.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSamasthaImporter();
                    }}
                    className="w-full min-h-[50px] bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold rounded-2xl text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer transition"
                  >
                    <Upload className="w-5 h-5" />
                    <span>📥 സമസ്ത CSV / Excel അപ്‌ലോഡ്</span>
                  </button>
                </div>
              )}

              <div
                className={`p-4 rounded-3xl border flex flex-col justify-between gap-3 ${
                  isDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="font-extrabold text-sm flex items-center gap-2">
                    <Download className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>17-ഫീൽഡ് മാസ്റ്റർ Excel (.xlsx)</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[11px]">
                    കുട്ടികളുടെ പേര്, ക്ലാസ്, ഡിവിഷൻ, റോൾ നമ്പർ, അഡ്മിഷൻ നം, DOB, ആധാർ, വാട്സ്ആപ്പ്, ഹൗസ് ടീം എന്നിവ ഉൾക്കൊള്ളുന്ന ഷീറ്റ് ഡൗൺലോഡ് ചെയ്യാം.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => downloadMasterStudentExcel("sample", students, madrasaName)}
                    className={`min-h-[46px] p-2.5 rounded-2xl border font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      isDark
                        ? "bg-slate-800 hover:bg-slate-700 border-slate-700 text-emerald-300"
                        : "bg-slate-50 hover:bg-emerald-50 border-emerald-300 text-emerald-900"
                    }`}
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>സാമ്പിൾ Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => downloadMasterStudentExcel("export", students, madrasaName)}
                    disabled={students.length === 0}
                    className={`min-h-[46px] p-2.5 rounded-2xl border font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-50 ${
                      isDark
                        ? "bg-slate-800 hover:bg-slate-700 border-slate-700 text-sky-300"
                        : "bg-slate-50 hover:bg-sky-50 border-sky-300 text-sky-900"
                    }`}
                  >
                    <FileSpreadsheet className="w-4 h-4 shrink-0" />
                    <span>എക്സ്പോർട്ട് ({students.length})</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer (Includes Pinned Form Submit Action so Laptop needs 0 Scrolling!) */}
        <div
          className={`px-4 sm:px-6 py-3 border-t flex flex-wrap items-center justify-between gap-2 shrink-0 ${
            isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-slate-50"
          }`}
        >
          <div className="min-w-0">
            {isSavedConfirmation ? (
              <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>മാറ്റങ്ങൾ സേവ് ചെയ്തു — തുടർന്ന് എഡിറ്റ് ചെയ്യാം അല്ലെങ്കിൽ അടയ്ക്കുക</span>
              </span>
            ) : (
              <span className="text-[11px] text-slate-500 font-medium">
                ആകെ വിദ്യാർത്ഥികൾ: <strong className="font-mono tabular-nums">{students.filter((s) => s.isActive !== false).length}</strong>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                isDark ? "bg-slate-800 hover:bg-slate-700 text-slate-200" : "bg-slate-200 hover:bg-slate-300 text-slate-800"
              }`}
            >
              അടയ്ക്കുക
            </button>
            {activeTab === "batch_names" && (
              <button
                type="submit"
                form="quick-student-batch-form"
                className={`min-h-[44px] px-5 font-extrabold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer whitespace-nowrap transition-colors ${
                  isSavedConfirmation
                    ? "bg-emerald-600 hover:bg-emerald-500 text-white ring-2 ring-emerald-400/50"
                    : isDark
                    ? "bg-sky-600 hover:bg-sky-500 text-white"
                    : "bg-slate-900 hover:bg-slate-800 text-white"
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isSavedConfirmation
                    ? "സേവ് ചെയ്തു ✓"
                    : `${batchClass} (Div ${batchDivision} · ${batchGender === "Male" ? "ആൺ" : "പെൺ"}) സേവ്`}
                </span>
              </button>
            )}
            {activeTab === "single" && (
              <button
                type="submit"
                form="quick-student-single-form"
                className={`min-h-[44px] px-5 font-extrabold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer whitespace-nowrap transition-colors ${
                  isSavedConfirmation
                    ? "bg-emerald-600 hover:bg-emerald-500 text-white ring-2 ring-emerald-400/50"
                    : isDark
                    ? "bg-sky-600 hover:bg-sky-500 text-white"
                    : "bg-slate-900 hover:bg-slate-800 text-white"
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isSavedConfirmation
                    ? "സേവ് ചെയ്തു ✓"
                    : editingId
                    ? "മാറ്റങ്ങൾ സേവ് ചെയ്യുക"
                    : "വിദ്യാർത്ഥിയെ ചേർക്കുക"}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Gate before sharing Student Portal Link + PIN */}
      {pendingWaConfirm && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPendingWaConfirm(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`max-w-sm w-full rounded-3xl border p-5 space-y-4 shadow-2xl ${surface}`}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold">പാരന്റ് പോർട്ടൽ ലിങ്ക് ഷെയർ ചെയ്യണോ?</h4>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  <strong>{pendingWaConfirm.studentName}</strong> എന്ന വിദ്യാർത്ഥിയുടെ പോർട്ടൽ ലിങ്കും
                  {pendingWaConfirm.pin ? ` രഹസ്യ PIN (${pendingWaConfirm.pin})` : ""} വാട്സാപ്പ് വഴി രക്ഷിതാവിന് അയക്കുകയാണ്. ഉറപ്പാണോ?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingWaConfirm(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                റദ്ദാക്കുക
              </button>
              <button
                type="button"
                onClick={() => {
                  const u = pendingWaConfirm.url;
                  setPendingWaConfirm(null);
                  const a = document.createElement("a");
                  a.href = u;
                  a.target = "_blank";
                  a.rel = "noopener noreferrer";
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                ഉറപ്പാണ്, വാട്സാപ്പ് തുറക്കുക
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

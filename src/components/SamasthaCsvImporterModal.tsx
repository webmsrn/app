import React, { useState, useMemo, useEffect } from "react";
import {
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  X,
  AlertTriangle,
  Users,
  ClipboardList,
  Sparkles,
  Layers,
  Download,
  Trash2,
  RotateCcw,
} from "lucide-react";
import {
  Student,
  sanitizeAadhaarLast6,
  formatDobReadable,
  calculateMeeladCategory,
} from "../types";
import {
  buildDeterministicStudentId,
  downloadMasterStudentExcel,
  getAutoMeeladCategorySetting,
  normalizeHubDivision,
  normalizeHubGender,
} from "../utils/centralHubSync";

interface SamasthaCsvImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportStudents: (importedStudents: Student[]) => void;
  defaultClass?: string;
  defaultDivision?: string;
  lockedClassLevel?: string;
  lockedDivision?: string;
  madrasaName?: string;
  existingStudentsCount?: number;
  existingStudents?: Student[];
  isDark?: boolean;
  initialMode?: "admission_register" | "class_wise";
}

// Mojibake decoder to restore genuine Arabic text from UTF-8 / Windows-1256 misinterpretations
export function fixArabicMojibake(str: string): string {
  if (!str) return "";
  const trimmed = str.trim();
  try {
    if (/[ØÙ]/i.test(trimmed)) {
      const bytes = new Uint8Array(trimmed.split("").map((c) => c.charCodeAt(0) & 0xff));
      const decoded = new TextDecoder("utf-8").decode(bytes);
      if (decoded && !decoded.includes("\ufffd")) {
        return decoded.trim();
      }
    }
  } catch (e) {}
  return trimmed;
}

// Robust CSV row splitter that handles quoted commas, tabs, or semicolons
export function parseCSVLine(line: string, delimiter: string = ","): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim().replace(/^"(.*)"$/, "$1"));
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim().replace(/^"(.*)"$/, "$1"));
  return result;
}

function detectDelimiter(firstLine: string): string {
  const commas = (firstLine.match(/,/g) || []).length;
  const tabs = (firstLine.match(/\t/g) || []).length;
  const semicolons = (firstLine.match(/;/g) || []).length;
  if (tabs > commas && tabs > semicolons) return "\t";
  if (semicolons > commas) return ";";
  return ",";
}

export function normalizeClassLevel(raw: string | number | undefined | null): string {
  if (!raw && raw !== 0) return "Class 1";
  const str = String(raw).trim();
  const digitMatch = str.match(/\d+/);
  if (digitMatch) {
    return `Class ${parseInt(digitMatch[0], 10)}`;
  }
  const romanMap: Record<string, number> = {
    i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6,
    vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12,
  };
  const lower = str.toLowerCase().replace(/[^a-z]/g, "");
  if (romanMap[lower]) {
    return `Class ${romanMap[lower]}`;
  }
  return str.startsWith("Class ") ? str : `Class ${str}`;
}

export function getClassBadgeStyle(classLevel: string) {
  const digits = classLevel.match(/\d+/);
  const num = digits ? parseInt(digits[0], 10) : 0;
  switch (num) {
    case 1: return "bg-blue-100 text-blue-900 border-blue-300";
    case 2: return "bg-emerald-100 text-emerald-900 border-emerald-300";
    case 3: return "bg-purple-100 text-purple-900 border-purple-300";
    case 4: return "bg-amber-100 text-amber-900 border-amber-300";
    case 5: return "bg-rose-100 text-rose-900 border-rose-300";
    case 6: return "bg-cyan-100 text-cyan-900 border-cyan-300";
    case 7: return "bg-indigo-100 text-indigo-900 border-indigo-300";
    case 8: return "bg-teal-100 text-teal-900 border-teal-300";
    case 9: return "bg-orange-100 text-orange-900 border-orange-300";
    case 10: return "bg-red-100 text-red-900 border-red-300";
    case 11: return "bg-violet-100 text-violet-900 border-violet-300";
    case 12: return "bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300";
    default: return "bg-slate-100 text-slate-900 border-slate-300";
  }
}

export default function SamasthaCsvImporterModal({
  isOpen,
  onClose,
  onImportStudents,
  defaultClass = "Class 1",
  defaultDivision = "A",
  lockedClassLevel,
  lockedDivision,
  madrasaName = "Madrasa",
  existingStudents = [],
  isDark = false,
  initialMode = "admission_register",
}: SamasthaCsvImporterModalProps) {
  const [activeTab, setActiveTab] = useState<"admission_register" | "class_wise">(
    "class_wise"
  );

  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [rawText, setRawText] = useState<string>("");

  const [targetClass, setTargetClass] = useState<string>(lockedClassLevel || defaultClass);
  const [targetDivision, setTargetDivision] = useState<string>(
    lockedDivision && lockedDivision !== "All" ? lockedDivision : defaultDivision
  );
  const [parsedStudents, setParsedStudents] = useState<Student[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const [detectedMultipleClasses, setDetectedMultipleClasses] = useState<string[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);

  useEffect(() => {
    if (lockedClassLevel) {
      setTargetClass(lockedClassLevel);
      setActiveTab("class_wise");
    }
    if (lockedDivision && lockedDivision !== "All") {
      setTargetDivision(lockedDivision);
    }
  }, [lockedClassLevel, lockedDivision]);

  const parseTextContent = (
    text: string,
    _sourceName: string,
    mode: "admission_register" | "class_wise"
  ) => {
    if (!text || !text.trim()) {
      setErrorMsg("ഫയലിൽ വിവരങ്ങൾ ഒന്നും കണ്ടെത്താൻ കഴിഞ്ഞില്ല.");
      setIsProcessing(false);
      return;
    }

    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      setErrorMsg(
        "ഈ ഡാറ്റയിൽ ആവശ്യമായ വരികൾ ഇല്ല. കുറഞ്ഞത് തലക്കെട്ടും (Header) ഒരു വിദ്യാർത്ഥിയുടെ വിവരവും വേണം."
      );
      setIsProcessing(false);
      return;
    }

    const delimiter = detectDelimiter(lines[0]);
    const headerCols = parseCSVLine(lines[0], delimiter).map((h) =>
      h.toLowerCase().replace(/[^a-z0-9]/g, "")
    );

    // Smart column index matcher covering BOTH Samastha CSV AND 17-Field Master Excel
    const explicitIdIdx = headerCols.findIndex(
      (h) =>
        h === "samasthaid" ||
        h === "studentid" ||
        h === "regid" ||
        h === "registrationid" ||
        h === "id"
    );
    const uidIdx = headerCols.findIndex((h) => h === "uid");
    const explicitAadhaarIdx = headerCols.findIndex(
      (h) => h.includes("adhaar") || h.includes("aadhaar") || h.includes("adhar")
    );

    let uidLooksLikeAadhaar = false;
    if (uidIdx !== -1 && explicitAadhaarIdx === -1) {
      const sampleUidVals: string[] = [];
      for (let s = 1; s < Math.min(lines.length, 16); s++) {
        const sRow = parseCSVLine(lines[s], delimiter);
        const val = (sRow[uidIdx] || "").trim();
        if (val) sampleUidVals.push(val);
      }
      if (
        sampleUidVals.length > 0 &&
        sampleUidVals.every(
          (val) => !/[a-zA-Z]/.test(val) && val.replace(/\D/g, "").length >= 10
        )
      ) {
        uidLooksLikeAadhaar = true;
      }
    }

    const idIdx = explicitIdIdx !== -1 ? explicitIdIdx : !uidLooksLikeAadhaar ? uidIdx : -1;
    const rollNoIdx = headerCols.findIndex(
      (h) =>
        h === "rollno" ||
        h === "roll" ||
        h === "rollnumber" ||
        h === "classrollno" ||
        h.includes("rollno") ||
        h.includes("rollnum")
    );
    const nameIdx = headerCols.findIndex(
      (h) =>
        (h === "name" || h === "studentname" || h.includes("studentname") || h.includes("name")) &&
        !h.includes("arabic") &&
        !h.includes("father") &&
        !h.includes("mother") &&
        !h.includes("guardian")
    );
    const fatherIdx = headerCols.findIndex(
      (h) =>
        (h === "father" ||
          h.includes("father") ||
          h.includes("guardian") ||
          h.includes("parentname")) &&
        !h.includes("arabic") &&
        !h.includes("phone")
    );
    const dobIdx = headerCols.findIndex((h) => h === "dob" || h.includes("dob") || h.includes("birth"));
    const aadhaarIdx = explicitAadhaarIdx !== -1 ? explicitAadhaarIdx : uidLooksLikeAadhaar ? uidIdx : -1;
    const genderIdx = headerCols.findIndex(
      (h) => h === "gender" || h.includes("gender") || h.includes("sex")
    );
    const addressIdx = headerCols.findIndex(
      (h) =>
        h.includes("permanentaddress") ||
        h.includes("address") ||
        h.includes("place")
    );
    const mobileIdx = headerCols.findIndex(
      (h) =>
        h.includes("mobile") ||
        h.includes("phone") ||
        h.includes("contact") ||
        h.includes("whatsapp")
    );
    const admNoIdx = headerCols.findIndex(
      (h) =>
        (h === "admno" || h === "adno" || h.includes("adm") || h.includes("admission")) &&
        !h.includes("date") &&
        !h.includes("roll")
    );
    const classIdx = headerCols.findIndex(
      (h) => h === "class" || h === "std" || h === "standard" || h.startsWith("class")
    );
    const divIdx = headerCols.findIndex(
      (h) => h === "division" || h === "div" || h === "section"
    );
    const shiftIdx = headerCols.findIndex((h) => h === "shift" || h.includes("shift"));
    const customPinIdx = headerCols.findIndex(
      (h) =>
        h.includes("custompin") ||
        h.includes("parentpin") ||
        h.includes("customparentpin") ||
        h === "pin"
    );
    const houseIdx = headerCols.findIndex(
      (h) => h.includes("house") || h.includes("team") || h.includes("group")
    );
    const categoryIdx = headerCols.findIndex(
      (h) => h.includes("meelad") || h.includes("category") || h.includes("festival")
    );
    const statusIdx = headerCols.findIndex((h) => h === "status" || h.includes("status"));

    const autoCalcMeelad = getAutoMeeladCategorySetting();
    const studentsList: Student[] = [];
    const classesSeen = new Set<string>();

    for (let i = 1; i < lines.length; i++) {
      const row = parseCSVLine(lines[i], delimiter);
      if (row.length < 2) continue;

      const rawName = (nameIdx !== -1 ? row[nameIdx] : row[0] || row[2]) || "";
      if (!rawName.trim()) continue;

      // Admission Number is OPTIONAL (never mandatory!)
      const rawAdm = (admNoIdx !== -1 ? row[admNoIdx] : "") || "";
      const admissionNumber = rawAdm.trim();

      const rawRoll = (rollNoIdx !== -1 ? row[rollNoIdx] : "") || "";
      const rawDob = (dobIdx !== -1 ? row[dobIdx] : "") || "";
      const formattedDob = formatDobReadable(rawDob) || rawDob.trim();

      // Strictly retain only last 6 digits for privacy
      const rawAadhaar = (aadhaarIdx !== -1 ? row[aadhaarIdx] : "") || "";
      const cleanAadhaarLast6 = sanitizeAadhaarLast6(rawAadhaar);

      const rawGender = (genderIdx !== -1 ? row[genderIdx] : "Male") || "Male";
      const gender = normalizeHubGender(rawGender);

      const rawFather = (fatherIdx !== -1 ? row[fatherIdx] : "") || "";
      const rawPhone = (mobileIdx !== -1 ? row[mobileIdx] : "") || "";
      const rawAddress = (addressIdx !== -1 ? row[addressIdx] : "") || "";
      const rawSamasthaId =
        (idIdx !== -1
          ? row[idIdx]
          : headerCols.length > 1 && headerCols[1] === "id"
          ? row[1]
          : "") || "";

      const rawShift = (shiftIdx !== -1 ? row[shiftIdx] : "") || "Shift 1";
      const rawCustomPin = (customPinIdx !== -1 ? row[customPinIdx] : "") || "";
      const rawHouse = (houseIdx !== -1 ? row[houseIdx] : "") || "";
      const rawCategory = (categoryIdx !== -1 ? row[categoryIdx] : "") || "";
      const rawStatus = (statusIdx !== -1 ? row[statusIdx] : "") || "Active";
      const isActive = !/inactive|archived|disabled/i.test(rawStatus);

      // Class & Division resolution
      let studentClass = targetClass;
      let studentDiv = targetDivision || "A";

      if (mode === "admission_register") {
        if (classIdx !== -1 && row[classIdx]) {
          studentClass = normalizeClassLevel(row[classIdx]);
        }
        // Respect Division column if present! Never overwrite non-empty division with "A"
        if (divIdx !== -1 && row[divIdx] && row[divIdx].trim()) {
          studentDiv = normalizeHubDivision(row[divIdx]);
        } else {
          studentDiv = "A";
        }
      } else {
        studentClass = lockedClassLevel || targetClass;
        studentDiv =
          lockedDivision && lockedDivision !== "All"
            ? lockedDivision
            : targetDivision || "A";
        if (divIdx !== -1 && row[divIdx] && row[divIdx].trim() && (!lockedDivision || lockedDivision === "All")) {
          studentDiv = normalizeHubDivision(row[divIdx]);
        }
      }

      if (lockedClassLevel && normalizeClassLevel(studentClass) !== normalizeClassLevel(lockedClassLevel)) {
        continue;
      }

      if (studentClass) classesSeen.add(studentClass);

      const pin =
        rawCustomPin.trim() ||
        (cleanAadhaarLast6.length >= 4 ? cleanAadhaarLast6.slice(-4) : "") ||
        admissionNumber.replace(/\D/g, "").slice(-4) ||
        rawRoll.replace(/\D/g, "").slice(-4) ||
        "1234";

      const festivalCategory =
        rawCategory.trim() ||
        (autoCalcMeelad ? calculateMeeladCategory(formattedDob, studentClass, true) : "");

      const deterministicId = buildDeterministicStudentId({
        samasthaId: rawSamasthaId.trim(),
        admissionNumber,
        classLevel: studentClass,
        division: studentDiv,
        name: rawName.trim(),
        rollNo: rawRoll.trim(),
      });

      studentsList.push({
        id: deterministicId,
        admissionNumber,
        rollNo: rawRoll.trim() || undefined,
        rollNumber: rawRoll.trim() || undefined,
        name: rawName.trim(),
        gender,
        classLevel: studentClass,
        division: studentDiv,
        shift: rawShift.trim() || "Shift 1",
        dob: formattedDob,
        fatherName: rawFather.trim(),
        phone: rawPhone.trim(),
        address: rawAddress.trim(),
        aadhaar: cleanAadhaarLast6,
        samasthaId: rawSamasthaId.trim() || undefined,
        customPin: rawCustomPin.trim() || undefined,
        accessPin: pin,
        houseTeam: rawHouse.trim() || undefined,
        festivalCategory,
        isActive,
        isPlaceholder: false,
        sourceModule: "import",
        updatedAt: new Date().toISOString(),
      });
    }

    if (studentsList.length === 0) {
      setErrorMsg(
        "ഫയലിൽ സാധുവായ വിദ്യാർത്ഥികളുടെ വിവരങ്ങൾ കണ്ടെത്താനായില്ല. ശരിയായ CSV അല്ലെങ്കിൽ 17-Column Master Excel ഫയൽ തന്നെയെന്ന് ഉറപ്പാക്കുക."
      );
    } else {
      const sortedClasses = Array.from(classesSeen).sort((a, b) => {
        const numA = parseInt(a.replace(/\D/g, "") || "0", 10);
        const numB = parseInt(b.replace(/\D/g, "") || "0", 10);
        return numA - numB;
      });

      setParsedStudents(studentsList);
      setDetectedMultipleClasses(sortedClasses);
      setSelectedClasses(sortedClasses);
      setErrorMsg(null);
    }
    setIsProcessing(false);
  };

  const processFile = async (selectedFile: File, mode = activeTab) => {
    setFile(selectedFile);
    setFileName(selectedFile.name);
    setErrorMsg(null);
    setIsProcessing(true);

    try {
      const lowerName = selectedFile.name.toLowerCase();
      if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")) {
        const [arrayBuffer, XLSX] = await Promise.all([
          selectedFile.arrayBuffer(),
          import("xlsx"),
        ]);
        const workbook = XLSX.read(arrayBuffer, { type: "array", cellDates: true });
        // Prefer "Students_Data" sheet if present, otherwise first sheet
        const targetSheetName =
          workbook.SheetNames.find((n) => n.toLowerCase().includes("student")) ||
          workbook.SheetNames[0];
        const worksheet = workbook.Sheets[targetSheetName];
        const csvText = XLSX.utils.sheet_to_csv(worksheet, { dateNF: "dd/mm/yyyy" });
        setRawText(csvText);
        parseTextContent(csvText, selectedFile.name, mode);
        return;
      }

      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const text = event.target?.result as string;
          setRawText(text || "");
          if (text && (text.startsWith("PK\x03\x04") || text.includes("\x00\x00"))) {
            const [arrayBuffer, XLSX] = await Promise.all([
              selectedFile.arrayBuffer(),
              import("xlsx"),
            ]);
            const workbook = XLSX.read(arrayBuffer, { type: "array", cellDates: true });
            const targetSheetName =
              workbook.SheetNames.find((n) => n.toLowerCase().includes("student")) ||
              workbook.SheetNames[0];
            const worksheet = workbook.Sheets[targetSheetName];
            const csvText = XLSX.utils.sheet_to_csv(worksheet, { dateNF: "dd/mm/yyyy" });
            setRawText(csvText);
            parseTextContent(csvText, selectedFile.name, mode);
          } else {
            parseTextContent(text, selectedFile.name, mode);
          }
        } catch (innerErr: any) {
          console.error("File text parse error:", innerErr);
          setErrorMsg("ഫയൽ വായിച്ചപ്പോൾ തടസ്സമുണ്ടായി: " + (innerErr.message || "Invalid file"));
          setIsProcessing(false);
        }
      };
      reader.onerror = () => {
        setErrorMsg("ഫയൽ തുറക്കാൻ സാധിച്ചില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.");
        setIsProcessing(false);
      };
      reader.readAsText(selectedFile);
    } catch (err: any) {
      console.error("General file processing error:", err);
      setErrorMsg("ഫയൽ പ്രോസസ്സ് ചെയ്യുന്നതിൽ തടസ്സമുണ്ടായി: " + (err.message || "Failed"));
      setIsProcessing(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;
    processFile(uploadedFile, activeTab);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files?.[0];
    if (!droppedFile) return;
    processFile(droppedFile, activeTab);
  };

  const handleClearFile = () => {
    setFile(null);
    setFileName("");
    setRawText("");
    setParsedStudents([]);
    setDetectedMultipleClasses([]);
    setSelectedClasses([]);
    setErrorMsg(null);
    setIsProcessing(false);
    const inputEl = document.getElementById("samastha-file-input") as HTMLInputElement | null;
    if (inputEl) inputEl.value = "";
  };

  const handleSwitchTab = (newTab: "admission_register" | "class_wise") => {
    if (lockedClassLevel && newTab === "admission_register") return;
    setActiveTab(newTab);
    if (rawText) {
      setIsProcessing(true);
      setTimeout(() => {
        parseTextContent(rawText, fileName, newTab);
      }, 50);
    }
  };

  const classBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    parsedStudents.forEach((st) => {
      const cls = st.classLevel || "Class 1";
      counts[cls] = (counts[cls] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => {
      const numA = parseInt(a[0].replace(/\D/g, "") || "0", 10);
      const numB = parseInt(b[0].replace(/\D/g, "") || "0", 10);
      return numA - numB;
    });
  }, [parsedStudents]);

  const filteredStudents = useMemo(() => {
    if (activeTab === "admission_register") {
      if (selectedClasses.length === 0) return [];
      return parsedStudents.filter((st) => selectedClasses.includes(st.classLevel || "Class 1"));
    }
    return parsedStudents;
  }, [activeTab, parsedStudents, selectedClasses]);

  const boysCount = filteredStudents.filter((s) => s.gender === "Male").length;
  const girlsCount = filteredStudents.filter((s) => s.gender === "Female").length;

  const handleApplyImport = () => {
    if (filteredStudents.length === 0) return;

    if (activeTab === "admission_register") {
      const updated = filteredStudents.map((st) => ({
        ...st,
        classLevel: st.classLevel || "Class 1",
        division: normalizeHubDivision(st.division),
      }));
      onImportStudents(updated);
      onClose();
    } else {
      const updated = parsedStudents.map((st) => ({
        ...st,
        classLevel: lockedClassLevel || targetClass,
        division:
          lockedDivision && lockedDivision !== "All"
            ? lockedDivision
            : st.division || targetDivision || "A",
      }));
      onImportStudents(updated);
      onClose();
    }
  };

  const allDetectedClassesList = classBreakdown.map(([cls]) => cls);
  const isAllClassesSelected =
    allDetectedClassesList.length > 0 && selectedClasses.length === allDetectedClassesList.length;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in">
      <div
        className={`rounded-t-3xl sm:rounded-3xl border shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden ${
          isDark
            ? "bg-slate-900 border-slate-800 text-slate-100"
            : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        {/* Mobile Sheet Drag Handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* MODAL HEADER */}
        <div
          className={`p-4 sm:p-5 border-b flex items-center justify-between gap-3 shrink-0 ${
            isDark ? "bg-emerald-950/40 border-slate-800" : "bg-emerald-50/70 border-slate-200"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base truncate">
                സമസ്ത CSV & മാസ്റ്റർ Excel ഇമ്പോർട്ട്
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                17-Column Master Excel അല്ലെങ്കിൽ സമസ്ത പോർട്ടൽ CSV അപ്‌ലോഡ് ചെയ്യാം
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* MODE SELECTOR TABS */}
        <div
          className={`p-2.5 border-b grid grid-cols-2 gap-2 shrink-0 ${
            isDark ? "bg-slate-950/40 border-slate-800" : "bg-slate-100/80 border-slate-200"
          }`}
        >
          <button
            type="button"
            disabled={Boolean(lockedClassLevel)}
            onClick={() => handleSwitchTab("admission_register")}
            className={`min-h-[44px] p-2.5 rounded-2xl font-bold transition flex items-center justify-center gap-2 text-xs border ${
              lockedClassLevel
                ? "opacity-50 cursor-not-allowed border-transparent text-slate-400"
                : activeTab === "admission_register"
                ? "bg-white dark:bg-slate-800 text-emerald-900 dark:text-emerald-300 border-emerald-500 shadow-sm cursor-pointer"
                : "bg-transparent text-slate-600 dark:text-slate-400 border-transparent hover:bg-white/60 cursor-pointer"
            }`}
          >
            <ClipboardList className="w-4 h-4 shrink-0" />
            <div className="text-left">
              <div className="font-extrabold leading-tight">എല്ലാ ക്ലാസ്സുകളും / Excel</div>
              <p className="text-[10px] opacity-75 font-normal hidden sm:block">
                Master Excel & Admission Register
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchTab("class_wise")}
            className={`min-h-[44px] p-2.5 rounded-2xl font-bold transition flex items-center justify-center gap-2 text-xs cursor-pointer border ${
              activeTab === "class_wise"
                ? "bg-white dark:bg-slate-800 text-emerald-900 dark:text-emerald-300 border-emerald-500 shadow-sm"
                : "bg-transparent text-slate-600 dark:text-slate-400 border-transparent hover:bg-white/60"
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <div className="text-left">
              <div className="font-extrabold leading-tight">ക്ലാസ്സ് & ഡിവിഷൻ ലിസ്റ്റ്</div>
              <p className="text-[10px] opacity-75 font-normal hidden sm:block">
                ഒരു ക്ലാസ്സ് & ഡിവിഷൻ ഫയൽ
              </p>
            </div>
          </button>
        </div>

        {/* MODAL BODY */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {activeTab === "admission_register" && (
            <div className="space-y-3">
              {/* 17-FIELD SAMPLE DOWNLOAD BANNER (ONLY ON MASTER EXCEL TAB) */}
              <div
                className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5 ${
                  isDark
                    ? "bg-slate-950/60 border-slate-800"
                    : "bg-amber-50/80 border-amber-200/80"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                    17-Column Master Excel ടെംപ്ലേറ്റ് ലഭ്യമാണ്
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Adm No നിർബന്ധമില്ല · DOB ഏത് ഫോർമാറ്റിലും · ആധാർ അവസാന 6 അക്കം മാത്രം
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadMasterStudentExcel("sample", existingStudents, madrasaName)}
                    className="min-h-[44px] px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>സാമ്പിൾ Excel (.xlsx)</span>
                  </button>
                  {existingStudents.length > 0 && (
                    <button
                      type="button"
                      onClick={() => downloadMasterStudentExcel("export", existingStudents, madrasaName)}
                      className="min-h-[44px] px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-bold rounded-xl text-xs transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4 shrink-0 text-emerald-600" />
                      <span className="hidden sm:inline">നിലവിലെ ലിസ്റ്റ് എക്സ്പോർട്ട്</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>1 മുതൽ 12 വരെയുള്ള എല്ലാ ക്ലാസ്സുകളും ഒറ്റ മാസ്റ്റർ Excel / സമസ്ത CSV ഫയലിൽ ഇമ്പോർട്ട് ചെയ്യാം</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    ഫയലിൽ Class, Division കോളങ്ങൾ ഉണ്ടെങ്കിൽ മുഴുവൻ വിദ്യാർത്ഥികളും അതത് ക്ലാസ്സുകളിലേക്ക് ഒന്നിച്ച് ചേർക്കപ്പെടും.
                  </p>
                </div>
                <a
                  href="https://online.samastha.info/madrasa/students.php"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl transition flex items-center justify-center gap-1.5 shrink-0 shadow-xs text-xs"
                >
                  <span>സമസ്ത പോർട്ടൽ (പുതിയ ടാബിൽ)</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}

          {activeTab === "class_wise" && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-700">
                  <div className="space-y-0.5">
                    <p className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                        1
                      </span>
                      <span>സമസ്ത പോർട്ടലിൽ നിന്ന് ക്ലാസ്സ് & ഡിവിഷൻ തിരിച്ച് CSV ഡൗൺലോഡ് ചെയ്യുക</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      സമസ്ത പോർട്ടലിൽ ക്ലാസ്സ് വൈസ് CSV ലഭ്യമാണ്. അവിടെ നിന്ന് ഡൗൺലോഡ് ചെയ്ത് ഇവിടെ നൽകുക.
                    </p>
                  </div>
                  <a
                    href="https://online.samastha.info/madrasa/students.php"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl transition flex items-center justify-center gap-1.5 shrink-0 shadow-xs text-xs"
                  >
                    <span>സമസ്ത പോർട്ടൽ</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                      <span>ക്ലാസ്സ് (Target Class):</span>
                      <span className="text-[10px] text-emerald-600 font-semibold">Smart Label</span>
                    </label>
                    <select
                      value={targetClass}
                      disabled={Boolean(lockedClassLevel)}
                      onChange={(e) => setTargetClass(e.target.value)}
                      className="w-full min-h-[44px] p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-xs outline-none focus:border-emerald-600 disabled:opacity-60"
                    >
                      {[
                        "Class 1", "Class 2", "Class 3", "Class 4", "Class 5", "Class 6",
                        "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12",
                      ].map((c) => {
                        const countInC = existingStudents.filter(
                          (s) => s.isActive !== false && normalizeClassLevel(s.classLevel) === c
                        ).length;
                        return (
                          <option key={c} value={c}>
                            {c} {countInC > 0 ? `· ${countInC} കുട്ടികൾ` : ""}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                      <span>ഡിവിഷൻ (Division):</span>
                      <span className="text-[10px] text-emerald-600 font-semibold">Smart Select</span>
                    </label>
                    <select
                      value={targetDivision}
                      disabled={Boolean(lockedDivision && lockedDivision !== "All")}
                      onChange={(e) => setTargetDivision(e.target.value)}
                      className="w-full min-h-[44px] p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-xs outline-none focus:border-emerald-600 disabled:opacity-60"
                    >
                      {["A", "B", "C", "D", "E", "General"].map((d) => {
                        const countInDiv = existingStudents.filter(
                          (s) =>
                            s.isActive !== false &&
                            normalizeClassLevel(s.classLevel) === targetClass &&
                            normalizeHubDivision(s.division || "A") === d
                        ).length;
                        return (
                          <option key={d} value={d}>
                            Division {d} {countInDiv > 0 ? `(${countInDiv} കുട്ടികൾ)` : ""}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              </div>

              {detectedMultipleClasses.length > 1 && !lockedClassLevel && (
                <div className="p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="space-y-0.5">
                    <p className="font-extrabold text-xs flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-sky-600" />
                      <span>ഈ ഫയലിൽ {detectedMultipleClasses.length} ക്ലാസ്സുകൾ കണ്ടെത്തി!</span>
                    </p>
                    <p className="text-[11px] opacity-85">
                      എല്ലാ ക്ലാസ്സുകളെയും അവരവരുടെ ക്ലാസ്സിലേക്ക് ഇമ്പോർട്ട് ചെയ്യാൻ Multi-Class മോഡിലേക്ക് മാറാം.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSwitchTab("admission_register")}
                    className="min-h-[44px] px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white font-extrabold rounded-xl transition text-xs shrink-0 cursor-pointer"
                  >
                    Multi-Class-ലേക്ക് മാറുക
                  </button>
                </div>
              )}
            </div>
          )}

          {/* FILE DROPZONE */}
          <div className="space-y-3">
            <input
              id="samastha-file-input"
              type="file"
              accept=".csv,.xlsx,.xls,.tsv,.txt,text/csv,text/plain,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,*/*"
              onChange={handleFileUpload}
              className="hidden"
            />

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => document.getElementById("samastha-file-input")?.click()}
              className={`border-2 border-dashed rounded-3xl p-5 sm:p-6 text-center transition cursor-pointer ${
                file
                  ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30"
                  : "border-slate-300 dark:border-slate-700 hover:border-emerald-500 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              }`}
            >
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto mb-2.5">
                <Upload className="w-6 h-6" />
              </div>

              {fileName ? (
                <div className="space-y-2">
                  <p className="font-extrabold text-sm text-emerald-900 dark:text-emerald-200 flex items-center justify-center gap-1.5 break-all">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{fileName}</span>
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                      മറ്റൊരു ഫയൽ മാറ്റാൻ ടാപ്പ് ചെയ്യുക
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleClearFile();
                      }}
                      className="min-h-[36px] px-3 py-1 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700 rounded-xl text-[11px] font-extrabold transition flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>ഫയൽ ക്ലിയർ ചെയ്യുക (Clear)</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="font-bold text-sm">
                    Excel (.xlsx / .xls) അല്ലെങ്കിൽ സമസ്ത CSV ഫയൽ അപ്‌ലോഡ് ചെയ്യുക
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Android / iPhone / Desktop എന്നിവയിൽ നേരിട്ട് ഫയൽ തിരഞ്ഞെടുക്കാം
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <button
                type="button"
                onClick={() => document.getElementById("samastha-file-input")?.click()}
                className="flex-1 min-h-[48px] px-5 py-3 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-extrabold rounded-2xl transition flex items-center justify-center gap-2 cursor-pointer shadow-md text-xs sm:text-sm"
              >
                <FileSpreadsheet className="w-5 h-5 shrink-0" />
                <span>{fileName ? "മറ്റൊരു ഫയൽ തിരഞ്ഞെടുക്കുക" : "ഫയൽ തിരഞ്ഞെടുക്കുക (Select Excel / CSV)"}</span>
              </button>

              {(fileName || parsedStudents.length > 0 || errorMsg) && (
                <button
                  type="button"
                  onClick={handleClearFile}
                  className="min-h-[48px] px-4 py-3 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-extrabold rounded-2xl transition flex items-center justify-center gap-1.5 cursor-pointer text-xs shrink-0"
                  title="അപ്‌ലോഡ് ചെയ്ത ഫയൽ ക്ലിയർ ചെയ്യുക"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>ക്ലിയർ (Clear)</span>
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {parsedStudents.length > 0 && (
            <div className="space-y-3 pt-1">
              {activeTab === "admission_register" && classBreakdown.length > 0 && (
                <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-black text-xs sm:text-sm">
                      <Layers className="w-4 h-4 text-emerald-600" />
                      <span>ക്ലാസ്സുകൾ തിരഞ്ഞെടുക്കുക:</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedClasses(allDetectedClassesList)}
                        className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-black transition cursor-pointer border ${
                          isAllClassesSelected
                            ? "bg-emerald-700 text-white border-emerald-800"
                            : "bg-white dark:bg-slate-800 text-emerald-900 dark:text-emerald-300 border-emerald-300"
                        }`}
                      >
                        ✓ എല്ലാം ({parsedStudents.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedClasses([])}
                        className="min-h-[36px] px-2.5 py-1 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        ഒഴിവാക്കുക
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                    {classBreakdown.map(([cls, count]) => {
                      const isSelected = selectedClasses.includes(cls);
                      return (
                        <button
                          type="button"
                          key={cls}
                          onClick={() => {
                            if (isSelected) {
                              setSelectedClasses(selectedClasses.filter((c) => c !== cls));
                            } else {
                              setSelectedClasses([...selectedClasses, cls]);
                            }
                          }}
                          className={`min-h-[44px] p-2 rounded-xl text-xs font-black transition flex items-center justify-between gap-2 cursor-pointer border ${
                            isSelected
                              ? `${getClassBadgeStyle(cls)} ring-2 ring-emerald-500/40`
                              : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-700 opacity-60"
                          }`}
                        >
                          <span className="truncate">{cls}</span>
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono bg-white/90 text-slate-900">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span className="font-black text-sm">
                    {filteredStudents.length} കുട്ടികൾ ഇമ്പോർട്ടിനായി തയ്യാർ!
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                  ആൺ: {boysCount} · പെൺ: {girlsCount}
                </div>
              </div>

              {activeTab === "admission_register" && selectedClasses.length === 0 && (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>കുറഞ്ഞത് ഒരു ക്ലാസ്സെങ്കിലും തിരഞ്ഞെടുക്കുക.</span>
                </div>
              )}

              {filteredStudents.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden max-h-56 overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px] font-extrabold border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="p-2.5">റോൾ / Adm</th>
                        <th className="p-2.5">പേര്</th>
                        <th className="p-2.5">ക്ലാസ്സ് · ഡിവിഷൻ</th>
                        <th className="p-2.5">ലിംഗം</th>
                        <th className="p-2.5">DOB / ആധാർ (Last 6)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredStudents.slice(0, 20).map((st, idx) => {
                        const previewCls = activeTab === "class_wise" ? (lockedClassLevel || targetClass) : st.classLevel;
                        const previewDiv = activeTab === "class_wise"
                          ? (lockedDivision && lockedDivision !== "All" ? lockedDivision : st.division || targetDivision || "A")
                          : st.division;
                        return (
                          <tr key={st.admissionNumber ? `${st.admissionNumber}-${idx}` : `csv-st-${idx}`}>
                            <td className="p-2 font-mono text-[11px] font-bold">
                              {st.rollNo || st.admissionNumber || "-"}
                            </td>
                            <td className="p-2 font-bold">{st.name}</td>
                            <td className="p-2 text-[11px] font-bold">
                              {previewCls} · Div {previewDiv}
                            </td>
                            <td className="p-2 text-[11px]">
                              {st.gender === "Male" ? "ആൺ" : "പെൺ"}
                            </td>
                            <td className="p-2 font-mono text-[11px] text-slate-500">
                              {st.dob || "-"} {st.aadhaar ? `· ***${st.aadhaar}` : ""}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* STICKY MODAL FOOTER */}
        <div
          className={`p-4 border-t flex items-center justify-between gap-2 shrink-0 ${
            isDark ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-300 font-bold rounded-xl border border-slate-300 dark:border-slate-700 transition cursor-pointer text-xs"
          >
            റദ്ദാക്കുക
          </button>

          <button
            type="button"
            disabled={filteredStudents.length === 0 || isProcessing}
            onClick={handleApplyImport}
            className="min-h-[48px] flex-1 sm:flex-initial px-5 sm:px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-50 text-xs sm:text-sm"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {activeTab === "admission_register"
                ? `${filteredStudents.length} കുട്ടികളെ ഇമ്പോർട്ട് ചെയ്യുക`
                : `${targetClass} (${targetDivision}) · ${parsedStudents.length} കുട്ടികളെ ചേർക്കുക`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

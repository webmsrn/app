import React, { useState, useEffect, useMemo } from "react";
import QRCode from "qrcode";
import {
  X,
  Share2,
  Copy,
  Check,
  MessageCircle,
  QrCode,
  ShieldCheck,
  KeyRound,
  AlertTriangle,
  Download,
  Users,
  UserCheck,
  CheckCircle2,
} from "lucide-react";
import {
  Student,
  StudentPinSourceType,
  getEffectiveStudentPinInfo,
} from "../types";
import {
  buildParentPortalUrl,
  ClassDivisionEntry,
  normalizeHubClass,
  normalizeHubDivision,
} from "../utils/centralHubSync";

export type ParentShareScope = "madrasa" | "class" | "student";

interface ParentPortalShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  instId: string;
  madrasaName: string;
  madrasaRegNo?: string;
  studentPinSource: StudentPinSourceType;
  students: Student[];
  classDivisionsMap?: Record<string, ClassDivisionEntry[]>;
  initialScope?: ParentShareScope;
  initialClass?: string;
  initialDivision?: string;
  initialStudent?: Student | null;
  onEnsureSnapshotPublished?: () => Promise<boolean | void> | void;
  onOpenPinSecuritySettings?: () => void;
  isDark?: boolean;
}

const CLASSES_1_TO_12 = Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`);

export default function ParentPortalShareModal({
  isOpen,
  onClose,
  instId,
  madrasaName,
  madrasaRegNo = "",
  studentPinSource,
  students,
  classDivisionsMap = {},
  initialScope = "madrasa",
  initialClass = "Class 1",
  initialDivision = "All",
  initialStudent = null,
  onEnsureSnapshotPublished,
  onOpenPinSecuritySettings,
  isDark = false,
}: ParentPortalShareModalProps) {
  const [scope, setScope] = useState<ParentShareScope>(initialScope);
  const [selectedClass, setSelectedClass] = useState<string>(initialClass || "Class 1");
  const [selectedDivision, setSelectedDivision] = useState<string>(initialDivision || "All");
  const [selectedStudentId, setSelectedStudentId] = useState<string>(initialStudent?.id || "");
  const [includePinInMsg, setIncludePinInMsg] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copiedType, setCopiedType] = useState<"url" | "msg" | null>(null);
  const [pendingAction, setPendingAction] = useState<null | {
    type: "copy_url" | "copy_msg" | "whatsapp" | "download_qr";
    label: string;
  }>(null);
  const [isPublishingSnapshot, setIsPublishingSnapshot] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setScope(initialScope);
    if (initialStudent) {
      setSelectedClass(normalizeHubClass(initialStudent.classLevel));
      setSelectedDivision(normalizeHubDivision(initialStudent.division));
      setSelectedStudentId(initialStudent.id);
      setIncludePinInMsg(false);
    } else {
      setSelectedClass(initialClass || "Class 1");
      setSelectedDivision(initialDivision || "All");
      setSelectedStudentId("");
      setIncludePinInMsg(false);
    }
    setPendingAction(null);
    setCopiedType(null);
  }, [isOpen, initialScope, initialClass, initialDivision, initialStudent]);

  const activeStudents = useMemo(
    () => (students || []).filter((s) => s && s.isActive !== false),
    [students]
  );

  const availableClasses = useMemo(() => {
    const set = new Set<string>(
      activeStudents.map((s) => normalizeHubClass(s.classLevel))
    );
    const list = Array.from(set);
    return list.length > 0
      ? list.sort((a, b) => (parseInt(a.replace(/\D/g, ""), 10) || 0) - (parseInt(b.replace(/\D/g, ""), 10) || 0))
      : CLASSES_1_TO_12;
  }, [activeStudents]);

  const availableDivisions = useMemo(() => {
    const set = new Set<string>();
    activeStudents
      .filter((s) => normalizeHubClass(s.classLevel) === normalizeHubClass(selectedClass))
      .forEach((s) => set.add(normalizeHubDivision(s.division)));
    (classDivisionsMap[normalizeHubClass(selectedClass)] || []).forEach((d) => {
      if (d?.division) set.add(normalizeHubDivision(d.division));
    });
    return Array.from(set).sort();
  }, [activeStudents, classDivisionsMap, selectedClass]);

  const studentsInSelectedScope = useMemo(() => {
    return activeStudents.filter((s) => {
      if (normalizeHubClass(s.classLevel) !== normalizeHubClass(selectedClass)) return false;
      if (selectedDivision !== "All" && normalizeHubDivision(s.division) !== normalizeHubDivision(selectedDivision)) {
        return false;
      }
      return true;
    });
  }, [activeStudents, selectedClass, selectedDivision]);

  const targetStudent = useMemo(() => {
    if (scope !== "student") return null;
    return (
      activeStudents.find((s) => s.id === selectedStudentId) ||
      studentsInSelectedScope[0] ||
      null
    );
  }, [scope, activeStudents, selectedStudentId, studentsInSelectedScope]);

  const effectivePinInfo = useMemo(() => {
    if (!targetStudent) return null;
    return getEffectiveStudentPinInfo(targetStudent, studentPinSource || "dob");
  }, [targetStudent, studentPinSource]);

  const generatedUrl = useMemo(() => {
    const safeInst = instId || madrasaRegNo || madrasaName || "demo_madrasa";
    if (scope === "madrasa") {
      return buildParentPortalUrl(safeInst, {
        madrasa: madrasaRegNo || undefined,
      });
    }
    if (scope === "class") {
      return buildParentPortalUrl(safeInst, {
        madrasa: madrasaRegNo || undefined,
        classLevel: selectedClass,
        division: selectedDivision !== "All" ? selectedDivision : undefined,
      });
    }
    return buildParentPortalUrl(safeInst, {
      madrasa: madrasaRegNo || undefined,
      classLevel: targetStudent ? normalizeHubClass(targetStudent.classLevel) : selectedClass,
      division: targetStudent ? normalizeHubDivision(targetStudent.division) : undefined,
      studentId: targetStudent?.id,
    });
  }, [scope, instId, madrasaRegNo, madrasaName, selectedClass, selectedDivision, targetStudent]);

  useEffect(() => {
    if (!isOpen || !generatedUrl) return;
    QRCode.toDataURL(generatedUrl, {
      width: 240,
      margin: 2,
      color: { dark: "#064e3b", light: "#ffffff" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [isOpen, generatedUrl]);

  const pinHintTextMl = useMemo(() => {
    if (studentPinSource === "open_access") return "PIN ആവശ്യമില്ല (ഓപ്പൺ ആക്സസ്)";
    if (studentPinSource === "custom_pin") return "മദ്റസ നൽകിയ കസ്റ്റം PIN";
    if (studentPinSource === "aadhaar_last4") return "കുട്ടിയുടെ ആധാറിന്റെ അവസാന 4 അക്കം";
    if (studentPinSource === "aadhaar_last6") return "കുട്ടിയുടെ ആധാറിന്റെ അവസാന 6 അക്കം";
    if (studentPinSource === "adm_no") return "കുട്ടിയുടെ അഡ്മിഷൻ നമ്പർ";
    return "കുട്ടിയുടെ ജനനത്തീയതി (കലണ്ടറിൽ നിന്ന് തിരഞ്ഞെടുക്കുക)";
  }, [studentPinSource]);

  const whatsappMessage = useMemo(() => {
    const mName = madrasaName || "മദ്റസ";
    if (scope === "student" && targetStudent) {
      const clsDiv = `${normalizeHubClass(targetStudent.classLevel)}${
        normalizeHubDivision(targetStudent.division)
          ? ` - ഡിവിഷൻ ${normalizeHubDivision(targetStudent.division)}`
          : ""
      }`;
      const pinLine =
        includePinInMsg && effectivePinInfo?.pinValue
          ? `\n🔑 *ലോഗിൻ PIN:* *${effectivePinInfo.pinValue}* (${effectivePinInfo.sourceLabelMl})`
          : `\n🔑 *PIN നിർദ്ദേശം:* ${pinHintTextMl}`;
      return (
        `🕌 *${mName} — പാരന്റ് & സ്റ്റുഡന്റ് പോർട്ടൽ*\n\n` +
        `അസ്സലാമു അലൈക്കും,\n` +
        `*${targetStudent.name}* (${clsDiv}) വിദ്യാർത്ഥിയുടെ പരീക്ഷാ ഫലം, തർബിയ്യത്ത് എൻട്രി, മീലാദ് ഫെസ്റ്റ് പോയിന്റുകൾ, ഹാജർ & പരീക്ഷാ ടൈംടേബിൾ എന്നിവ കാണാനുള്ള പോർട്ടൽ ലിങ്ക് താഴെ നൽകുന്നു:\n\n` +
        `🔗 *പോർട്ടൽ ലിങ്ക്:* ${generatedUrl}` +
        pinLine +
        `\n\n(സുരക്ഷയ്ക്കായി ആദ്യ ലോഗിന് ശേഷം ആവശ്യമെങ്കിൽ PIN സ്വയം മാറ്റാവുന്നതാണ്)`
      );
    }

    const scopeLine =
      scope === "class"
        ? `*${normalizeHubClass(selectedClass)}${
            selectedDivision !== "All" ? ` (ഡിവിഷൻ ${selectedDivision})` : ""
          }* ക്ലാസ്സിലെ`
        : "എല്ലാ ക്ലാസ്സുകളിലെയും";

    return (
      `🕌 *${mName} — ഔദ്യോഗിക പാരന്റ് പോർട്ടൽ*\n\n` +
      `അസ്സലാമു അലൈക്കും രക്ഷിതാക്കളെ,\n` +
      `${scopeLine} വിദ്യാർത്ഥികളുടെ പരീക്ഷാ ഫലം, തർബിയ്യത്ത് മാർക്ക് എൻട്രി, മീലാദ് ഫെസ്റ്റ്, ഹാജർ, പരീക്ഷാ ടൈംടേബിൾ എന്നിവയെല്ലാം ഇനി ഒറ്റ ലിങ്കിൽ കാണാം.\n\n` +
      `📋 *പ്രവേശിക്കേണ്ട വിധം:*\n` +
      `1️⃣ ലിങ്ക് തുറന്ന് ക്ലാസ്സ്, ഡിവിഷൻ, കുട്ടിയുടെ പേര് തിരഞ്ഞെടുക്കുക\n` +
      `2️⃣ PIN ആയി *${pinHintTextMl}* നൽകുക\n\n` +
      `🔗 *പോർട്ടൽ ലിങ്ക്:* ${generatedUrl}`
    );
  }, [
    madrasaName,
    scope,
    targetStudent,
    selectedClass,
    selectedDivision,
    includePinInMsg,
    effectivePinInfo,
    pinHintTextMl,
    generatedUrl,
  ]);

  if (!isOpen) return null;

  const executeConfirmedAction = async () => {
    if (!pendingAction) return;
    setIsPublishingSnapshot(true);
    try {
      if (onEnsureSnapshotPublished) {
        await onEnsureSnapshotPublished();
      }
      if (pendingAction.type === "copy_url") {
        await navigator.clipboard.writeText(generatedUrl);
        setCopiedType("url");
        setTimeout(() => setCopiedType(null), 2500);
      } else if (pendingAction.type === "copy_msg") {
        await navigator.clipboard.writeText(whatsappMessage);
        setCopiedType("msg");
        setTimeout(() => setCopiedType(null), 2500);
      } else if (pendingAction.type === "download_qr" && qrDataUrl) {
        const a = document.createElement("a");
        a.href = qrDataUrl;
        a.download = `${(madrasaName || "madrasa").replace(/\s+/g, "_")}_parent_portal_qr.png`;
        a.click();
      } else if (pendingAction.type === "whatsapp") {
        const cleanPhone =
          scope === "student" && targetStudent?.phone
            ? targetStudent.phone.replace(/\D/g, "")
            : "";
        const waUrl =
          cleanPhone.length >= 10
            ? `https://wa.me/${cleanPhone.length === 10 ? "91" + cleanPhone : cleanPhone}?text=${encodeURIComponent(
                whatsappMessage
              )}`
            : `https://api.whatsapp.com/send?text=${encodeURIComponent(whatsappMessage)}`;
        const a = document.createElement("a");
        a.href = waUrl;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.click();
      }
    } finally {
      setIsPublishingSnapshot(false);
      setPendingAction(null);
    }
  };

  const surfaceCls = isDark
    ? "bg-slate-900 text-slate-100 border-slate-800"
    : "bg-white text-slate-900 border-slate-200";
  const subSurfaceCls = isDark
    ? "bg-slate-950 border-slate-800 text-slate-200"
    : "bg-slate-50 border-slate-200 text-slate-800";

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden ${surfaceCls}`}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate">
                പാരന്റ് പോർട്ടൽ ലിങ്ക് ഷെയർ ചെയ്യുക
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                ക്ലാസ്സ് ഗ്രൂപ്പ് ലിങ്ക്, QR കോഡ് & വ്യക്തിഗത ലിങ്ക്
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="അടയ്ക്കുക"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Scope Selector */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
            {[
              { id: "madrasa" as const, label: "പൊതു ലിങ്ക്", icon: QrCode },
              { id: "class" as const, label: "ക്ലാസ്സ് ഗ്രൂപ്പ്", icon: Users },
              { id: "student" as const, label: "വ്യക്തിഗത ലിങ്ക്", icon: UserCheck },
            ].map((item) => {
              const Icon = item.icon;
              const active = scope === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScope(item.id)}
                  className={`min-h-[42px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    active
                      ? isDark
                        ? "bg-slate-950 text-white shadow-2xs"
                        : "bg-white text-emerald-700 shadow-2xs"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Scope Filters */}
          {scope !== "madrasa" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-slate-300">
                  ക്ലാസ്സ് തിരഞ്ഞെടുക്കുക
                </label>
                <select
                  value={selectedClass}
                  onChange={(e) => {
                    setSelectedClass(e.target.value);
                    setSelectedDivision("All");
                    setSelectedStudentId("");
                  }}
                  className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-bold outline-none ${subSurfaceCls}`}
                >
                  {availableClasses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-slate-300">
                  ഡിവിഷൻ
                </label>
                <select
                  value={selectedDivision}
                  onChange={(e) => {
                    setSelectedDivision(e.target.value);
                    setSelectedStudentId("");
                  }}
                  className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-bold outline-none ${subSurfaceCls}`}
                >
                  <option value="All">എല്ലാ ഡിവിഷനും</option>
                  {availableDivisions.map((d) => (
                    <option key={d} value={d}>
                      ഡിവിഷൻ {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {scope === "student" && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-slate-300">
                  വിദ്യാർത്ഥിയെ തിരഞ്ഞെടുക്കുക ({studentsInSelectedScope.length})
                </label>
                <select
                  value={targetStudent?.id || ""}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-bold outline-none ${subSurfaceCls}`}
                >
                  {studentsInSelectedScope.length === 0 ? (
                    <option value="">ഈ ക്ലാസ്സിൽ വിദ്യാർത്ഥികളില്ല</option>
                  ) : (
                    studentsInSelectedScope.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} (Div {normalizeHubDivision(st.division)}
                        {st.rollNo ? ` · Roll ${st.rollNo}` : ""})
                      </option>
                    ))
                  )}
                </select>
              </div>

              {targetStudent && (
                <div className={`p-3.5 rounded-2xl border space-y-2.5 ${subSurfaceCls}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <KeyRound className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>
                        സെറ്റ് ചെയ്ത PIN:{" "}
                        <span className="font-mono font-black text-indigo-700 dark:text-indigo-300">
                          {effectivePinInfo?.pinValue || "സെറ്റ് ചെയ്തിട്ടില്ല"}
                        </span>
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {effectivePinInfo?.sourceLabelMl}
                    </span>
                  </div>

                  <label className="min-h-[40px] flex items-center gap-2.5 cursor-pointer text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={includePinInMsg}
                      onChange={(e) => setIncludePinInMsg(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 cursor-pointer"
                    />
                    <span>
                      വാട്സ്ആപ്പ് സന്ദേശത്തിൽ കുട്ടിയുടെ PIN കൂടി ഉൾപ്പെടുത്തുക (രക്ഷിതാവിന് നേരിട്ട് അയക്കുമ്പോൾ മാത്രം)
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* QR Code & Link Preview Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch">
            <div className={`p-3.5 rounded-2xl border flex flex-col items-center justify-center gap-2 ${subSurfaceCls}`}>
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Parent Portal QR Code"
                  className="w-28 h-28 rounded-xl border border-slate-200 bg-white p-1"
                />
              ) : (
                <div className="w-28 h-28 rounded-xl bg-slate-200/60 flex items-center justify-center text-xs text-slate-500">
                  QR...
                </div>
              )}
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={() =>
                  setPendingAction({
                    type: "download_qr",
                    label: "QR കോഡ് ചിത്രം ഡൗൺലോഡ് ചെയ്യുക",
                  })
                }
                className="min-h-[36px] px-3 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>QR സേവ്</span>
              </button>
            </div>

            <div className={`sm:col-span-2 p-3.5 rounded-2xl border flex flex-col justify-between gap-2.5 ${subSurfaceCls}`}>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-500">
                    സന്ദേശത്തിന്റെ പ്രിവ്യൂ (Message Preview)
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      PIN സുരക്ഷിതം
                    </span>
                    {onOpenPinSecuritySettings && (
                      <button
                        type="button"
                        onClick={onOpenPinSecuritySettings}
                        className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                      >
                        PIN രീതി മാറ്റുക (03) →
                      </button>
                    )}
                  </div>
                </div>
                <pre className="text-[11px] leading-relaxed whitespace-pre-wrap font-sans max-h-36 overflow-y-auto bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800">
                  {whatsappMessage}
                </pre>
              </div>
              <div className="text-[10px] font-mono text-slate-500 truncate">
                {generatedUrl}
              </div>
            </div>
          </div>

          {/* Inline Confirmation Prompt Step */}
          {pendingAction && (
            <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/50 dark:border-amber-700 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="font-extrabold text-amber-950 dark:text-amber-200">
                    ഷെയർ കൺഫർമേഷൻ: "{pendingAction.label}"
                  </p>
                  <p className="text-amber-900/90 dark:text-amber-300/90 leading-relaxed">
                    {scope === "student" && includePinInMsg
                      ? `മുന്നറിയിപ്പ്: ഈ സന്ദേശത്തിൽ കുട്ടിയുടെ (${targetStudent?.name}) രഹസ്യ PIN കൂടി ഉൾപ്പെടുത്തിയിട്ടുണ്ട്. ശരിയായ രക്ഷിതാവിന് തന്നെയാണ് അയക്കുന്നതെന്ന് ഉറപ്പാക്കുക.`
                      : "പോർട്ടൽ ലിങ്ക് പബ്ലിഷ് ചെയ്ത് തിരഞ്ഞെടുത്ത വിവരങ്ങൾ ഷെയർ ചെയ്യാൻ ഉറപ്പാണോ?"}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  റദ്ദാക്കുക
                </button>
                <button
                  type="button"
                  disabled={isPublishingSnapshot}
                  onClick={executeConfirmedAction}
                  className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isPublishingSnapshot ? "സിങ്ക് ചെയ്യുന്നു..." : "ഉറപ്പാണ്, തുടരുക"}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Action Buttons */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              setPendingAction({
                type: "copy_url",
                label: "പോർട്ടൽ ലിങ്ക് മാത്രം കോപ്പി ചെയ്യുക",
              })
            }
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {copiedType === "url" ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copiedType === "url" ? "ലിങ്ക് കോപ്പി ചെയ്തു" : "ലിങ്ക് കോപ്പി"}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setPendingAction({
                type: "copy_msg",
                label: "പൂർണ്ണ സന്ദേശം കോപ്പി ചെയ്യുക",
              })
            }
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {copiedType === "msg" ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copiedType === "msg" ? "സന്ദേശം കോപ്പി ചെയ്തു" : "സന്ദേശം കോപ്പി"}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setPendingAction({
                type: "whatsapp",
                label:
                  scope === "student" && targetStudent?.phone
                    ? `${targetStudent.name}-ന്റെ രക്ഷിതാവിന് വാട്സ്ആപ്പിൽ അയക്കുക`
                    : "വാട്സ്ആപ്പിലേക്ക് ഷെയർ ചെയ്യുക",
              })
            }
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <MessageCircle className="w-4 h-4" />
            <span>WhatsApp-ൽ അയക്കുക</span>
          </button>
        </div>
      </div>
    </div>
  );
}

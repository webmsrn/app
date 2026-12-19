import React from "react";
import {
  ExamResultSettings,
  Student,
  StudentResultEntry,
  StudentTarbiyahRecord,
} from "../types";
import {
  calculateStudentOverallResult,
  getSubjectMarkRules,
} from "../utils/resultUtils";

interface UsthadTabulationRegisterSheetProps {
  madrasaName: string;
  madrasaPlace?: string;
  madrasaRegNo?: string;
  academicYear?: string;
  examTitle: string;
  examTerm: string;
  assignedClass: string;
  assignedDiv: string;
  usthadName: string;
  students: Student[];
  resultEntries: StudentResultEntry[];
  classSubjects: string[];
  examSettings: ExamResultSettings;
  marksDraftMap: Record<
    string,
    {
      subjectMarks: Record<string, number | null>;
      absentSubjects: string[];
      daysPresent?: number;
      totalWorkingDays?: number;
    }
  >;
}

export function UsthadTabulationRegisterSheet({
  madrasaName,
  madrasaPlace,
  madrasaRegNo,
  academicYear,
  examTitle,
  examTerm,
  assignedClass,
  assignedDiv,
  usthadName,
  students,
  resultEntries,
  classSubjects,
  examSettings,
  marksDraftMap,
}: UsthadTabulationRegisterSheetProps) {
  const entryMap = new Map<string, StudentResultEntry>();
  resultEntries.forEach((e) => entryMap.set(e.studentId, e));

  const rows = students.map((st) => {
    const existing = entryMap.get(st.id);
    const draft = marksDraftMap[st.id];
    const subjectMarks = draft?.subjectMarks || existing?.subjectMarks || {};
    const absentSubjects = draft?.absentSubjects || existing?.absentSubjects || [];
    const daysPresent = draft?.daysPresent ?? existing?.daysPresent;
    const totalWorkingDays = draft?.totalWorkingDays ?? existing?.totalWorkingDays;
    const evalRes = calculateStudentOverallResult(
      subjectMarks,
      examSettings,
      existing?.maxMarks,
      absentSubjects,
      assignedClass,
      examTerm
    );
    return {
      student: st,
      existing,
      subjectMarks,
      absentSubjects,
      daysPresent,
      totalWorkingDays,
      evalRes,
      isWithheld: existing?.status === "withheld",
    };
  });

  const boysCount = students.filter((s) => s.gender === "Male").length;
  const girlsCount = students.filter((s) => s.gender === "Female").length;
  let appeared = 0;
  let passed = 0;
  let failed = 0;
  let withheld = 0;

  rows.forEach((r) => {
    if (r.isWithheld) {
      withheld++;
      return;
    }
    const hasAnyMark = classSubjects.some(
      (sub) =>
        r.absentSubjects.includes(sub) || typeof r.subjectMarks[sub] === "number"
    );
    if (hasAnyMark) appeared++;
    if (r.evalRes.overallResult === "passed") passed++;
    else if (!r.evalRes.isPending) failed++;
  });
  const passPct = appeared > 0 ? Math.round((passed / appeared) * 100) : 0;

  return (
    <div className="bg-white text-slate-900 border border-slate-300 rounded-3xl p-4 sm:p-8 space-y-5 print:p-2 print:border-none print:rounded-none">
      {/* Official Madrasa Header */}
      <div className="text-center border-b-2 border-slate-800 pb-4 space-y-1">
        <p className="text-[10px] font-black text-slate-600 uppercase tracking-widest">
          OFFICIAL EXAMINATION TABULATION REGISTER
        </p>
        <h2 className="text-xl sm:text-2xl font-black text-slate-950 font-display">
          {madrasaName}
        </h2>
        <p className="text-xs text-slate-700 font-bold">
          {madrasaPlace ? `${madrasaPlace} • ` : ""}
          {madrasaRegNo ? `Reg: ${madrasaRegNo} • ` : ""}
          {examTitle}
          {academicYear ? ` • അധ്യയന വർഷം: ${academicYear}` : ""}
        </p>
        <p className="text-xs font-extrabold text-slate-800 pt-1 tabular-nums">
          ക്ലാസ്സ്: {assignedClass}
          {assignedDiv !== "All" ? ` · ഡിവിഷൻ ${assignedDiv}` : ""} • ആൺ {boysCount} · പെൺ {girlsCount} · ആകെ {students.length}
        </p>
      </div>

      {/* Tabulation Table */}
      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full text-left border-collapse text-xs border border-slate-400">
          <thead>
            <tr className="bg-slate-100 text-slate-900 font-extrabold border-b border-slate-400 text-[11px]">
              <th className="p-2 border border-slate-300 text-center w-8">#</th>
              <th className="p-2 border border-slate-300 text-center w-16">അഡ്മിഷൻ / റോൾ</th>
              <th className="p-2 border border-slate-300 min-w-[140px]">വിദ്യാർത്ഥിയുടെ പേര്</th>
              {classSubjects.map((sub) => {
                const { maxMark, passMark } = getSubjectMarkRules(
                  sub,
                  examSettings,
                  undefined,
                  assignedClass,
                  examTerm
                );
                return (
                  <th key={sub} className="p-2 border border-slate-300 text-center min-w-[66px]">
                    <span className="block font-bold">{sub}</span>
                    <span className="text-[9px] font-mono text-slate-600 block tabular-nums">
                      ({maxMark}|P:{passMark})
                    </span>
                  </th>
                );
              })}
              <th className="p-2 border border-slate-300 text-center w-16">ആകെ</th>
              <th className="p-2 border border-slate-300 text-center w-12">%</th>
              <th className="p-2 border border-slate-300 text-center w-20">ഫലം</th>
              <th className="p-2 border border-slate-300 text-center w-20">ഗ്രേഡ്</th>
              <th className="p-2 border border-slate-300 text-center w-16">ഹാജർ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => (
              <tr key={r.student.id} className="hover:bg-slate-50 border-b border-slate-300">
                <td className="p-2 border border-slate-300 text-center font-mono text-slate-600 tabular-nums">
                  {idx + 1}
                </td>
                <td className="p-2 border border-slate-300 text-center font-mono font-bold tabular-nums">
                  {r.student.admissionNumber || r.student.rollNo || r.student.rollNumber || idx + 1}
                </td>
                <td className="p-2 border border-slate-300 font-extrabold text-slate-900">
                  {r.student.name}
                </td>
                {classSubjects.map((sub) => {
                  const { passMark } = getSubjectMarkRules(
                    sub,
                    examSettings,
                    undefined,
                    assignedClass,
                    examTerm
                  );
                  const mark = r.subjectMarks[sub];
                  const isAbs = r.absentSubjects.includes(sub);
                  const isFail = !isAbs && typeof mark === "number" && mark < passMark;
                  return (
                    <td
                      key={sub}
                      className={`p-2 border border-slate-300 text-center font-mono font-bold tabular-nums ${
                        isAbs
                          ? "bg-rose-50/70 text-rose-700"
                          : isFail
                          ? "bg-rose-50 text-rose-700"
                          : "text-slate-900"
                      }`}
                    >
                      {isAbs ? "AB" : mark === undefined || mark === null ? "—" : mark}
                      {isFail && <span className="block text-[8px] font-bold">FAIL</span>}
                    </td>
                  );
                })}
                <td className="p-2 border border-slate-300 text-center font-mono font-extrabold tabular-nums">
                  {r.evalRes.totalMarks}
                </td>
                <td className="p-2 border border-slate-300 text-center font-mono font-bold tabular-nums">
                  {r.evalRes.percentage}%
                </td>
                <td className="p-2 border border-slate-300 text-center font-extrabold">
                  {r.isWithheld ? (
                    <span className="text-amber-700">തടഞ്ഞു</span>
                  ) : r.evalRes.isPending ? (
                    <span className="text-slate-500">ബാക്കി</span>
                  ) : r.evalRes.overallResult === "passed" ? (
                    <span className="text-emerald-700">വിജയിച്ചു</span>
                  ) : (
                    <span className="text-rose-700">തോറ്റു</span>
                  )}
                </td>
                <td className="p-2 border border-slate-300 text-center font-bold text-slate-700">
                  {r.evalRes.gradeMalayalam || r.evalRes.grade || "—"}
                </td>
                <td className="p-2 border border-slate-300 text-center font-mono text-[11px] tabular-nums">
                  {r.daysPresent !== undefined
                    ? `${r.daysPresent}/${r.totalWorkingDays || "—"}`
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Summary Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 border border-slate-400 p-3.5 rounded-xl text-xs bg-slate-50 tabular-nums">
        <div>
          <span className="text-slate-600 block text-[10px]">ആകെ കുട്ടികൾ</span>
          <strong className="font-mono text-sm">{students.length}</strong>
        </div>
        <div>
          <span className="text-slate-600 block text-[10px]">എഴുതിയവർ</span>
          <strong className="font-mono text-sm">{appeared}</strong>
        </div>
        <div>
          <span className="text-slate-600 block text-[10px]">ജയിച്ചവർ / തോറ്റവർ</span>
          <strong className="font-mono text-sm">
            <span className="text-emerald-700">{passed} ജയിച്ചു</span> /{" "}
            <span className="text-rose-700">{failed} തോറ്റു</span>
          </strong>
        </div>
        <div>
          <span className="text-slate-600 block text-[10px]">വിത്ത്ഹെൽഡ്</span>
          <strong className="font-mono text-sm text-amber-700">{withheld}</strong>
        </div>
        <div>
          <span className="text-slate-600 block text-[10px]">വിജയ ശതമാനം</span>
          <strong className="font-mono text-base text-slate-950">{passPct}%</strong>
        </div>
      </div>

      {/* Signatures */}
      <div className="pt-8 grid grid-cols-3 gap-4 text-xs text-slate-800">
        <div className="text-center pt-6">
          <div className="border-t-2 border-slate-700 pt-1 font-bold">
            ക്ലാസ് ഉസ്താദ് ({usthadName})
          </div>
        </div>
        <div className="text-center pt-6">
          <div className="border-t-2 border-slate-700 pt-1 font-bold">പരീക്ഷാ കൺട്രോളർ</div>
        </div>
        <div className="text-center pt-6">
          <div className="border-t-2 border-slate-700 pt-1 font-bold">സദർ മുഅല്ലിം</div>
        </div>
      </div>
    </div>
  );
}

interface TarbiyahRankRow {
  student: Student;
  teacherPts: number;
  parentPts: number;
  totalScore: number;
  maxTotalScore: number;
  percentage: number;
  rank?: number;
  parentDone: boolean;
  teacherDone: boolean;
  record?: StudentTarbiyahRecord;
  previousPublishedScore?: number;
  newSinceLastPublish?: number;
}

export function UsthadTarbiyahReportSheet({
  madrasaName,
  madrasaPlace,
  madrasaRegNo,
  academicYear,
  cycleTitle,
  assignedClass,
  assignedDiv,
  usthadName,
  rankedRows,
  hasCheckpoints = false,
}: {
  madrasaName: string;
  madrasaPlace?: string;
  madrasaRegNo?: string;
  academicYear?: string;
  cycleTitle: string;
  assignedClass: string;
  assignedDiv: string;
  usthadName: string;
  rankedRows: TarbiyahRankRow[];
  hasCheckpoints?: boolean;
}) {
  return (
    <div
      id="usthad-tarbiyah-rank-sheet"
      className="bg-white text-slate-900 border border-slate-300 rounded-2xl p-4 sm:p-8 space-y-5 print:p-2 print:border-none print:rounded-none"
    >
      <div className="text-center border-b-2 border-slate-800 pb-4 space-y-1">
        <p className="text-[11px] font-black text-emerald-800 tracking-wider">
          ക്ലാസ് തർബിയ്യത്ത് റാങ്ക് പട്ടിക
        </p>
        <h2 className="text-xl sm:text-2xl font-black text-slate-950 font-display">
          {madrasaName}
        </h2>
        <p className="text-xs text-slate-700 font-bold">
          {madrasaPlace ? `${madrasaPlace} • ` : ""}
          {madrasaRegNo ? `Reg: ${madrasaRegNo} • ` : ""}
          {cycleTitle}
          {academicYear ? ` • ${academicYear}` : ""}
        </p>
        <p className="text-xs font-extrabold text-slate-800 pt-1 tabular-nums">
          ക്ലാസ്സ്: {assignedClass}
          {assignedDiv !== "All" ? ` · ഡിവിഷൻ ${assignedDiv}` : ""} • ആകെ കുട്ടികൾ: {rankedRows.length}
        </p>
      </div>

      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full text-left border-collapse text-xs border border-slate-400">
          <thead>
            <tr className="bg-slate-100 text-slate-900 font-extrabold border-b border-slate-400">
              <th className="p-2 border border-slate-300 text-center w-12">റാങ്ക്</th>
              <th className="p-2 border border-slate-300 min-w-[150px]">വിദ്യാർത്ഥി</th>
              <th className="p-2 border border-slate-300 text-center">ഉസ്താദ്</th>
              <th className="p-2 border border-slate-300 text-center">രക്ഷിതാവ്</th>
              {hasCheckpoints && (
                <>
                  <th className="p-2 border border-slate-300 text-center">മുൻ പബ്ലിഷ്</th>
                  <th className="p-2 border border-slate-300 text-center">പുതിയ മാർക്ക്</th>
                </>
              )}
              <th className="p-2 border border-slate-300 text-center">ആകെ ടോട്ടൽ</th>
              <th className="p-2 border border-slate-300 text-center">%</th>
            </tr>
          </thead>
          <tbody>
            {(() => {
              let lastRank = 0;
              let prevPct = -1;
              let prevTotal = -1;
              return rankedRows.map((item, idx) => {
                if (idx === 0 || item.percentage !== prevPct || item.totalScore !== prevTotal) {
                  lastRank = idx + 1;
                  prevPct = item.percentage;
                  prevTotal = item.totalScore;
                }
                const displayRank = typeof item.rank === "number" && item.rank > 0 ? item.rank : lastRank;
                return (
              <tr
                key={item.student.id}
                style={{ "--stagger-i": idx } as React.CSSProperties}
                className="border-b border-slate-300 print:animate-none animate-stagger-item hover:bg-slate-50/70 transition-colors"
              >
                <td className="p-2 border border-slate-300 text-center font-mono font-black tabular-nums">
                  #{displayRank}
                </td>
                <td className="p-2 border border-slate-300">
                  <div className="font-extrabold text-slate-900">{item.student.name}</div>
                  {item.student.fatherName && (
                    <div className="text-[10px] text-slate-500">
                      {item.student.fatherName}
                    </div>
                  )}
                </td>
                <td className="p-2 border border-slate-300 text-center font-mono font-bold text-emerald-700 tabular-nums">
                  {item.teacherPts} pt
                </td>
                <td className="p-2 border border-slate-300 text-center font-mono font-bold text-purple-700 tabular-nums">
                  {item.parentPts} pt
                </td>
                {hasCheckpoints && (
                  <>
                    <td className="p-2 border border-slate-300 text-center font-mono font-bold text-slate-600 tabular-nums">
                      {item.previousPublishedScore ?? 0} pt
                    </td>
                    <td className="p-2 border border-slate-300 text-center font-mono font-bold text-emerald-700 tabular-nums">
                      +{(item.newSinceLastPublish ?? 0)} pt
                    </td>
                  </>
                )}
                <td className="p-2 border border-slate-300 text-center font-mono font-black tabular-nums">
                  {item.totalScore} / {item.maxTotalScore}
                </td>
                <td className="p-2 border border-slate-300 text-center font-mono font-black tabular-nums">
                  {item.percentage}%
                </td>
              </tr>
                );
              });
            })()}
          </tbody>
        </table>
      </div>

      <div className="pt-8 grid grid-cols-2 gap-4 text-xs text-slate-800">
        <div className="text-center pt-6">
          <div className="border-t-2 border-slate-700 pt-1 font-bold">
            ക്ലാസ് ഉസ്താദ് ({usthadName})
          </div>
        </div>
        <div className="text-center pt-6">
          <div className="border-t-2 border-slate-700 pt-1 font-bold">സദർ മുഅല്ലിം</div>
        </div>
      </div>
    </div>
  );
}

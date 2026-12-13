import React, { useState } from "react";
import { Flag, Trophy } from "lucide-react";
import { TeamStandingRow } from "../utils/meeladTeamEngine";

interface TeamSpiritScoreboardProps {
  mode: "results" | "tarbiyah";
  standings: TeamStandingRow[];
  isDark?: boolean;
}

export default function TeamSpiritScoreboard({
  mode,
  standings,
  isDark = false,
}: TeamSpiritScoreboardProps) {
  const hasSeparateGenderTeams = standings.some(
    (r) => r.genderScope === "male" || r.genderScope === "female"
  );
  const [genderFilter, setGenderFilter] = useState<"male" | "female">("male");

  if (standings.length === 0) return null;

  const visibleStandings = hasSeparateGenderTeams
    ? standings.filter((r) => r.genderScope === genderFilter)
    : standings;

  const totalAssigned = visibleStandings.reduce((s, r) => s + r.studentCount, 0);

  return (
    <div
      className={`p-4 sm:p-5 rounded-3xl border space-y-3 transition-colors ${
        isDark
          ? "bg-slate-900/90 border-slate-800 text-white"
          : "bg-white border-slate-200 text-slate-900 shadow-2xs"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-extrabold flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {mode === "results"
                ? "ടീം സ്പിരിറ്റ് പരീക്ഷാ സ്കോർബോർഡ്"
                : "തർബിയ്യത്ത് ടീം ലീഡർബോർഡ്"}
            </span>
          </h3>
          <p className={`text-[11px] mt-0.5 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
            {mode === "results"
              ? "ഓരോ ടീമിന്റെയും ശരാശരി മാർക്ക് ശതമാനവും വിജയശതമാനവും (സെൻട്രൽ ഹബ് ടീം സ്പിരിറ്റ്)"
              : "ഓരോ ടീമിന്റെയും ശരാശരി തർബിയ്യത്ത് സ്കോറും ആകെ പോയിന്റും (സെൻട്രൽ ഹബ് ടീം സ്പിരിറ്റ്)"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasSeparateGenderTeams && (
            <div
              className={`inline-flex p-0.5 rounded-xl border text-[11px] font-bold ${
                isDark ? "bg-slate-950 border-slate-800" : "bg-slate-100 border-slate-200"
              }`}
            >
              <button
                type="button"
                onClick={() => setGenderFilter("male")}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  genderFilter === "male"
                    ? "bg-emerald-600 text-white"
                    : isDark
                    ? "text-slate-300"
                    : "text-slate-600"
                }`}
              >
                👦 ആൺകുട്ടികൾ
              </button>
              <button
                type="button"
                onClick={() => setGenderFilter("female")}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  genderFilter === "female"
                    ? "bg-rose-600 text-white"
                    : isDark
                    ? "text-slate-300"
                    : "text-slate-600"
                }`}
              >
                👧 പെൺകുട്ടികൾ
              </button>
            </div>
          )}
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            {visibleStandings.length} ടീമുകൾ · {totalAssigned} കുട്ടികൾ
          </span>
        </div>
      </div>

      {totalAssigned === 0 ? (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            isDark
              ? "bg-slate-950 border-slate-800 text-slate-400"
              : "bg-slate-50 border-slate-200 text-slate-600"
          }`}
        >
          <Flag className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            ടീം സ്കോർബോർഡ് കാണാൻ സെൻട്രൽ ഹബ്ബിൽ നിന്ന് കുട്ടികൾക്ക് ടീം തിരഞ്ഞെടുക്കുക.
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {visibleStandings.map((row, idx) => (
            <div
              key={row.teamId}
              className={`p-3.5 rounded-2xl border space-y-2 min-w-0 ${
                isDark
                  ? "bg-slate-950 border-slate-800"
                  : "bg-slate-50/80 border-slate-200"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center text-white font-mono font-extrabold text-xs"
                    style={{ backgroundColor: row.flagColor }}
                  >
                    #{idx + 1}
                  </span>
                  <span className="text-xs font-extrabold truncate">
                    {row.teamName}
                  </span>
                </div>
                <span className="text-sm font-mono font-black tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                  {row.averagePercent}%
                </span>
              </div>

              <div
                className={`w-full h-1.5 rounded-full overflow-hidden ${
                  isDark ? "bg-slate-800" : "bg-slate-200"
                }`}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(0, row.averagePercent))}%`,
                    backgroundColor: row.flagColor,
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <span>
                  {row.evaluatedCount}/{row.studentCount} കുട്ടികൾ
                </span>
                {mode === "results" ? (
                  <span>വിജയം: {row.passPercent ?? 0}%</span>
                ) : (
                  <span>
                    {row.totalPoints} / {row.maxPoints} pt
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

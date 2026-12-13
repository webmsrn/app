import React, { useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Award,
  CheckCircle2,
  Copy,
  FolderOpen,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  Student,
  TarbiyahCycle,
  evaluateTarbiyahPortalVisibility,
  evaluateTarbiyahResultPublished,
} from "../../types";
import {
  computeCycleMaxPoints,
  computeCycleOverviewStats,
  deriveCycleLifecycleStatus,
} from "../../utils/tarbiyahEngine";
import { summarizeCycleQuestionCadences } from "../../utils/tarbiyahCadence";

export interface TermCardHubProps {
  cycles: TarbiyahCycle[];
  activeCycleId: string | null;
  students: Student[];
  onOpenWorkspace: (cycleId: string, initialTab?: "entry" | "reminders" | "ranks" | "questions" | "settings") => void;
  onCreateNew: () => void;
  onEditCycle: (cycle: TarbiyahCycle) => void;
  onResumeDraft?: (cycle: TarbiyahCycle) => void;
  onDuplicate: (cycle: TarbiyahCycle) => void;
  onArchiveToggle: (cycle: TarbiyahCycle) => void;
  onRequestDelete: (cycle: TarbiyahCycle) => void;
  onOpenMasterSummary: () => void;
  highlightedCycleId?: string | null;
  hubFeedback?: { title: string; subtitle: string } | null;
  onDismissHubFeedback?: () => void;
  themeDark?: boolean;
}

type StatusFilter = "all" | "active" | "scheduled" | "draft" | "archived";

export default function TermCardHub({
  cycles,
  activeCycleId,
  students,
  onOpenWorkspace,
  onCreateNew,
  onEditCycle,
  onResumeDraft,
  onDuplicate,
  onArchiveToggle,
  onRequestDelete,
  onOpenMasterSummary,
  highlightedCycleId = null,
  hubFeedback = null,
  onDismissHubFeedback,
  themeDark = false,
}: TermCardHubProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const enrichedCycles = useMemo(() => {
    const nowMs = Date.now();
    return cycles.map((cycle) => {
      const lifecycle = deriveCycleLifecycleStatus(cycle, nowMs);
      const visEval = evaluateTarbiyahPortalVisibility(cycle, nowMs);
      const pubEval = evaluateTarbiyahResultPublished(cycle, nowMs);
      const stats = computeCycleOverviewStats(cycle, students);
      const maxPts = computeCycleMaxPoints(cycle.questions);
      const cadenceSummary = summarizeCycleQuestionCadences(cycle.questions);
      return {
        cycle,
        lifecycle,
        visEval,
        pubEval,
        stats,
        maxPts,
        cadenceSummary,
      };
    });
  }, [cycles, students]);

  const counts = useMemo(() => {
    const c = { all: enrichedCycles.length, active: 0, scheduled: 0, draft: 0, archived: 0 };
    enrichedCycles.forEach((item) => {
      c[item.lifecycle]++;
    });
    return c;
  }, [enrichedCycles]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return enrichedCycles.filter((item) => {
      if (statusFilter !== "all" && item.lifecycle !== statusFilter) return false;
      if (q && !item.cycle.title.toLowerCase().includes(q) && !item.cycle.academicYear.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [enrichedCycles, searchTerm, statusFilter]);

  const surfaceCls = themeDark
    ? "bg-slate-900 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";
  const subSurfaceCls = themeDark
    ? "bg-slate-950 border-slate-800 text-slate-300"
    : "bg-slate-50 border-slate-200 text-slate-700";

  const statusLabel = (s: "active" | "scheduled" | "draft" | "archived") => {
    if (s === "active") return "സജീവം";
    if (s === "scheduled") return "ഷെഡ്യൂൾഡ്";
    if (s === "draft") return "ഡ്രാഫ്റ്റ്";
    return "ആർക്കൈവ്";
  };

  const statusToneCls = (s: "active" | "scheduled" | "draft" | "archived") => {
    if (s === "active") return "text-emerald-700 dark:text-emerald-400";
    if (s === "scheduled") return "text-amber-700 dark:text-amber-400";
    if (s === "draft") return "text-slate-600 dark:text-slate-400";
    return "text-slate-500 dark:text-slate-500";
  };

  const visibilityLabel = (status: string) => {
    if (status === "visible") return "പോർട്ടലിൽ തുറന്നത്";
    if (status === "upcoming") return "ഉടൻ തുറക്കും";
    if (status === "ended") return "സമയം കഴിഞ്ഞു";
    return "മറച്ചത്";
  };

  const formatClassScope = (cycle: TarbiyahCycle) => {
    if (!cycle.applicableClasses || cycle.applicableClasses === "ALL" || cycle.applicableClasses.length === 0) {
      return "എല്ലാ ക്ലാസുകളും";
    }
    if (cycle.applicableClasses.length <= 3) return cycle.applicableClasses.join(", ");
    return `${cycle.applicableClasses.length} ക്ലാസുകൾ`;
  };

  return (
    <div className="space-y-4">
      {hubFeedback && (
        <div
          role="status"
          className={`p-3.5 sm:p-4 rounded-2xl border flex items-start justify-between gap-3 ${
            themeDark
              ? "bg-emerald-950/50 border-emerald-700/80 text-emerald-100"
              : "bg-emerald-50 border-emerald-300 text-emerald-950"
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black">{hubFeedback.title}</div>
              <div className="text-[11px] sm:text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                {hubFeedback.subtitle}
              </div>
            </div>
          </div>
          {onDismissHubFeedback && (
            <button
              type="button"
              onClick={onDismissHubFeedback}
              aria-label="സന്ദേശം അടയ്ക്കുക"
              className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Header & Action Bar */}
      <div className={`p-4 sm:p-5 rounded-2xl border ${surfaceCls}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight">
              തർബിയ്യത്ത് ടേമുകൾ
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              ആകെ {counts.all} ടേമുകൾ · {counts.active} സജീവം · {counts.archived} ആർക്കൈവ്
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {cycles.length >= 2 && (
              <button
                type="button"
                onClick={onOpenMasterSummary}
                className={`min-h-[44px] px-3.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  themeDark
                    ? "bg-slate-950 border-slate-700 text-slate-200 hover:bg-slate-800"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Award className="w-4 h-4 text-amber-500" />
                <span>മാസ്റ്റർ സമ്മറി</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCreateNew}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition"
            >
              <Plus className="w-4 h-4" />
              <span>പുതിയ തർബിയ്യത്ത്</span>
            </button>
          </div>
        </div>

        {/* Search & Status Filter Strip */}
        <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ടേമിന്റെ പേര് തിരയുക..."
              className={`w-full min-h-[44px] pl-9 pr-3 rounded-xl border text-sm outline-none transition ${
                themeDark
                  ? "bg-slate-950 border-slate-800 text-white focus:border-emerald-500"
                  : "bg-slate-50 border-slate-200 text-slate-900 focus:border-emerald-600 focus:bg-white"
              }`}
            />
          </div>
          <div className={`flex items-center gap-1 p-1 rounded-xl border overflow-x-auto ${subSurfaceCls}`}>
            {(
              [
                { id: "all", label: `എല്ലാം (${counts.all})` },
                { id: "active", label: `സജീവം (${counts.active})` },
                { id: "scheduled", label: `ഷെഡ്യൂൾഡ് (${counts.scheduled})` },
                { id: "draft", label: `ഡ്രാഫ്റ്റ് (${counts.draft})` },
                { id: "archived", label: `ആർക്കൈവ് (${counts.archived})` },
              ] as Array<{ id: StatusFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition tabular-nums ${
                  statusFilter === tab.id
                    ? "bg-emerald-600 text-white"
                    : themeDark
                      ? "text-slate-300 hover:bg-slate-900"
                      : "text-slate-600 hover:bg-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {cycles.length === 0 ? (
        <div className={`p-8 sm:p-12 rounded-2xl border text-center space-y-4 ${surfaceCls}`}>
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-base sm:text-lg font-black">
              തർബിയ്യത്ത് ടേമുകൾ ഇതുവരെ നിർമ്മിച്ചിട്ടില്ല
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              പുതിയ തർബിയ്യത്ത് ടേം നിർമ്മിച്ച് രക്ഷിതാക്കൾക്കും ഉസ്താദുമാർക്കും ചോദ്യങ്ങളും സമയക്രമവും നൽകുക.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer transition"
          >
            <Plus className="w-4 h-4" />
            <span>ആദ്യത്തെ തർബിയ്യത്ത് നിർമ്മിക്കുക</span>
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className={`p-8 rounded-2xl border text-center text-sm text-slate-500 ${surfaceCls}`}>
          തിരഞ്ഞെടുത്ത വിഭാഗത്തിൽ ടേമുകൾ ഒന്നും കണ്ടെത്തിയില്ല.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(({ cycle, lifecycle, visEval, pubEval, stats, maxPts, cadenceSummary }) => {
            const isSelected = cycle.id === activeCycleId;
            const isHighlighted = Boolean(highlightedCycleId && cycle.id === highlightedCycleId);
            return (
              <div
                key={cycle.id}
                className={`p-4 sm:p-5 rounded-2xl border flex flex-col justify-between gap-4 transition ${
                  isHighlighted
                    ? themeDark
                      ? "bg-slate-900 border-emerald-500 ring-2 ring-emerald-500/25"
                      : "bg-white border-emerald-500 ring-2 ring-emerald-500/20"
                    : isSelected
                      ? themeDark
                        ? "bg-slate-900 border-emerald-500"
                        : "bg-white border-emerald-600"
                      : surfaceCls
                }`}
              >
                <div className="space-y-3">
                  {/* Card Top Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold tabular-nums">
                        <span className={statusToneCls(lifecycle)}>● {statusLabel(lifecycle)}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400 font-mono">
                          {cycle.academicYear}
                        </span>
                        {isHighlighted && (
                          <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                            · ഇപ്പോൾ സേവ് ചെയ്തത്
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-black mt-1 leading-snug line-clamp-2">
                        {cycle.title}
                      </h3>
                    </div>
                  </div>

                  {/* Flat Dot-Separated Metadata (No Pills) */}
                  <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 tabular-nums">
                    <div>
                      {formatClassScope(cycle)} · {cadenceSummary.total} ചോദ്യങ്ങൾ ({maxPts.totalMax} pt)
                    </div>
                    <div>
                      {visibilityLabel(visEval.status)} ·{" "}
                      <span className={pubEval.isPublished ? "text-emerald-600 dark:text-emerald-400 font-bold" : ""}>
                        {pubEval.isPublished ? "ഫലം പ്രസിദ്ധീകരിച്ചു" : "ഫലം ഡ്രാഫ്റ്റിൽ"}
                      </span>
                      {cycle.uiStyle === "gamified" && (
                        <span className="text-amber-600 dark:text-amber-400 font-bold">
                          {" "}· ഗെയിമിംഗ് സ്റ്റൈൽ
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {cycle.startDate || "—"} → {cycle.endDate || "—"}
                    </div>
                  </div>

                  {/* Completion Progress */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                      <span className="text-slate-500 dark:text-slate-400">
                        രക്ഷിതാവ് {stats.parentCompleted}/{stats.totalStudents} · ഉസ്താദ് {stats.teacherCompleted}/{stats.totalStudents}
                      </span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">{stats.completionPct}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all"
                        style={{ width: `${Math.min(100, Math.max(0, stats.completionPct))}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      lifecycle === "draft" && onResumeDraft
                        ? onResumeDraft(cycle)
                        : onOpenWorkspace(cycle.id, "entry")
                    }
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                  >
                    <FolderOpen className="w-4 h-4 shrink-0" />
                    <span>{lifecycle === "draft" ? "ഡ്രാഫ്റ്റ് തുടരുക" : "തുറക്കുക"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditCycle(cycle)}
                    title="ഈ തർബിയ്യത്ത് എഡിറ്റ് ചെയ്യുക"
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                      themeDark
                        ? "border-slate-700 text-slate-100 hover:bg-slate-800"
                        : "border-slate-300 text-slate-800 hover:bg-slate-50"
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                    <span>എഡിറ്റ്</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicate(cycle)}
                    title="ഡ്യൂപ്ലിക്കേറ്റ് ചെയ്യുക"
                    className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl border flex items-center justify-center cursor-pointer transition ${
                      themeDark
                        ? "border-slate-800 text-slate-300 hover:bg-slate-800"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onArchiveToggle(cycle)}
                    title={cycle.isArchived ? "ആർക്കൈവിൽ നിന്ന് മാറ്റുക" : "ആർക്കൈവ് ചെയ്യുക"}
                    className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl border flex items-center justify-center cursor-pointer transition ${
                      themeDark
                        ? "border-slate-800 text-amber-400 hover:bg-slate-800"
                        : "border-slate-200 text-amber-600 hover:bg-amber-50"
                    }`}
                  >
                    {cycle.isArchived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDelete(cycle)}
                    title="ഡിലീറ്റ് ചെയ്യുക"
                    className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl border flex items-center justify-center cursor-pointer transition ${
                      themeDark
                        ? "border-slate-800 text-rose-400 hover:bg-rose-950/50"
                        : "border-slate-200 text-rose-600 hover:bg-rose-50"
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

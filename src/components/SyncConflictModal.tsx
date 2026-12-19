import React from "react";
import { AlertTriangle, Clock, RefreshCw, Download, X, WifiOff, ShieldAlert } from "lucide-react";
import type { SyncConflictReport } from "../utils/multiDeviceSync";

interface SyncConflictModalProps {
  report: SyncConflictReport | null;
  isBusy?: boolean;
  onClose: () => void;
  onRetryPush?: () => void;
  onPullCloud?: () => void;
}

export default function SyncConflictModal({
  report,
  isBusy = false,
  onClose,
  onRetryPush,
  onPullCloud,
}: SyncConflictModalProps) {
  if (!report) return null;

  const isPaused =
    report.kind === "paused_prepull" ||
    report.kind === "tarbiyah_paused" ||
    report.kind === "server_busy";
  const isClock = report.kind === "clock_skew";

  const accent = isClock
    ? {
        iconBg: "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300",
        badge: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800",
        border: "border-rose-200 dark:border-rose-900/70",
      }
    : isPaused
    ? {
        iconBg: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
        badge: "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800",
        border: "border-amber-200 dark:border-amber-900/70",
      }
    : {
        iconBg: "bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300",
        badge: "bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:border-sky-800",
        border: "border-sky-200 dark:border-sky-900/70",
      };

  const formattedTime = (() => {
    try {
      return new Date(report.timestamp).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return "";
    }
  })();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-conflict-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border ${accent.border} shadow-2xl overflow-hidden`}
      >
        <div className="p-5 space-y-4">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${accent.iconBg}`}
              >
                {isClock ? (
                  <Clock className="w-5 h-5" />
                ) : report.kind === "paused_prepull" || report.kind === "tarbiyah_paused" ? (
                  <WifiOff className="w-5 h-5" />
                ) : report.kind === "server_busy" ? (
                  <ShieldAlert className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h3
                  id="sync-conflict-modal-title"
                  className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug"
                >
                  {report.title}
                </h3>
                {formattedTime && (
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    സമയം: {formattedTime}
                    {typeof report.retriesUsed === "number" && report.retriesUsed > 0
                      ? ` · ${report.retriesUsed} തവണ വീണ്ടും ശ്രമിച്ചു`
                      : ""}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="പോപ്പ്-അപ്പ് അടയ്ക്കുക"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Summary */}
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {report.summary}
          </p>

          {/* Affected Scopes */}
          {report.affectedScopes.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
                ബാധിച്ച വിഭാഗങ്ങൾ
              </p>
              <div className="flex flex-wrap gap-1.5">
                {report.affectedScopes.map((scopeLabel) => (
                  <span
                    key={scopeLabel}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${accent.badge}`}
                  >
                    {scopeLabel}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Detailed breakdown */}
          {report.details.length > 0 && (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 space-y-1.5 max-h-44 overflow-y-auto">
              {report.details.map((line, idx) => (
                <div
                  key={`${idx}-${line.slice(0, 12)}`}
                  className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200 leading-relaxed"
                >
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0" />
                  <span>{line}</span>
                </div>
              ))}
            </div>
          )}

          {/* Clock skew warning strip */}
          {typeof report.clockSkewMinutes === "number" && report.clockSkewMinutes >= 5 && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <p className="text-[11px] font-bold text-rose-900 dark:text-rose-200 leading-relaxed">
                ഈ ഫോണിന്റെ തീയതി/സമയം ക്ലൗഡ് സമയത്തേക്കാൾ ഏകദേശം {report.clockSkewMinutes} മിനിറ്റ് പിന്നിലാണ്. ശരിയായ തീയതി/സമയം (Automatic Date & Time) സെറ്റ് ചെയ്താൽ സിങ്ക് കോൺഫ്ലിക്റ്റുകൾ ഒഴിവാക്കാം.
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            {report.canRetryPush && onRetryPush && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  onClose();
                  onRetryPush();
                }}
                className="flex-1 min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? "animate-spin" : ""}`} />
                <span>ഇപ്പോൾ വീണ്ടും ശ്രമിക്കുക</span>
              </button>
            )}
            {report.canPull && onPullCloud && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  onClose();
                  onPullCloud();
                }}
                className="flex-1 min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ക്ലൗഡ് ഡാറ്റ ലോഡ് ചെയ്യുക</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`min-h-[42px] px-4 rounded-xl text-xs font-bold cursor-pointer transition ${
                (report.canRetryPush && onRetryPush) || (report.canPull && onPullCloud)
                  ? "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  : "flex-1 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 font-extrabold"
              }`}
            >
              {isPaused ? "പിന്നീട്" : "ശരി"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

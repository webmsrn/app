import React from "react";
import { AlertCircle, AlertTriangle, ArrowUpRight, RotateCw, Wrench, X } from "lucide-react";
import { TarbiyahValidationError } from "../../utils/tarbiyahValidation";

interface TarbiyahSaveErrorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRetry?: () => void;
  onNavigateToSettings?: () => void;
  onFixValidationError?: (err: TarbiyahValidationError) => void;
  validationErrors?: TarbiyahValidationError[];
  serverError?: string | null;
  themeDark?: boolean;
}

function getServerErrorHints(serverError: string): string[] {
  const lower = serverError.toLowerCase();
  if (lower.includes("സെഷൻ") || lower.includes("401") || lower.includes("unauthorized") || lower.includes("ലോഗിൻ")) {
    return [
      "നിങ്ങളുടെ സൈൻ-ഇൻ സെഷൻ കാലഹരണപ്പെട്ടിരിക്കാം — പേജ് റീഫ്രഷ് ചെയ്ത് വീണ്ടും ലോഗിൻ ചെയ്യുക.",
      "ഇന്റർനെറ്റ് കണക്ഷൻ സ്ഥിരമാണോ എന്ന് ഉറപ്പുവരുത്തുക.",
    ];
  }
  if (lower.includes("അനുമതി") || lower.includes("403") || lower.includes("permission") || lower.includes("forbidden")) {
    return [
      "ഈ മദ്റസ അക്കൗണ്ടിന്റെ സദർ ലോഗിനിൽ തന്നെയാണോ കയറിയതെന്ന് പരിശോധിക്കുക.",
      "അനുമതി പ്രശ്നം തുടർന്നാൽ സൈൻ ഔട്ട് ചെയ്ത് വീണ്ടും സൈൻ ഇൻ ചെയ്യുക.",
    ];
  }
  if (lower.includes("ഇന്റർനെറ്റ്") || lower.includes("network") || lower.includes("offline") || lower.includes("unavailable")) {
    return [
      "മൊബൈൽ ഡാറ്റ / വൈഫൈ കണക്ഷൻ പരിശോധിച്ച ശേഷം 'വീണ്ടും ശ്രമിക്കുക' അമർത്തുക.",
      "മാറ്റങ്ങൾ തൽക്കാലം ഈ ഫോണിൽ സുരക്ഷിതമാണ് — കണക്ഷൻ വന്നാൽ സേവ് ആകും.",
    ];
  }
  return [
    "ഇന്റർനെറ്റ് കണക്ഷൻ വിച്ഛേദിക്കപ്പെട്ടിട്ടുണ്ടാകാം — കണക്ഷൻ പരിശോധിക്കുക.",
    "ലോഗിൻ സെഷൻ കാലഹരണപ്പെട്ടിരിക്കാം — വീണ്ടും സൈൻ ഇൻ ചെയ്യുക.",
  ];
}

export default function TarbiyahSaveErrorModal({
  isOpen,
  onClose,
  onRetry,
  onNavigateToSettings,
  onFixValidationError,
  validationErrors = [],
  serverError,
  themeDark = false,
}: TarbiyahSaveErrorModalProps) {
  if (!isOpen) return null;

  const hasValidationErrors = validationErrors.length > 0;

  const modalBg = themeDark ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900";
  const cardBg = themeDark ? "bg-slate-950/80 border-rose-900/60" : "bg-rose-50/70 border-rose-200";
  const firstError = validationErrors[0];

  const handleFixError = (err: TarbiyahValidationError) => {
    onClose();
    if (onFixValidationError) {
      onFixValidationError(err);
    } else if (onNavigateToSettings) {
      onNavigateToSettings();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
      <div
        className={`w-full max-w-lg rounded-2xl border shadow-2xl p-5 sm:p-6 space-y-4 ${modalBg}`}
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-rose-700 dark:text-rose-400">
                സേവ് ചെയ്യുന്നതിൽ തടസ്സം നേരിട്ടു
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                {hasValidationErrors
                  ? `${validationErrors.length} സമയ/തീയതി പൊരുത്തക്കേട് കണ്ടെത്തി`
                  : "സെർവറിലേക്ക് ഡാറ്റ കൈമാറുന്നതിൽ പിശക് സംഭവിച്ചു"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            aria-label="അടയ്ക്കുക"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content: Validation Errors */}
        {hasValidationErrors && (
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
              താഴെ പറയുന്ന കാരണങ്ങൾ തിരുത്തിയ ശേഷം വീണ്ടും സേവ് ചെയ്യുക:
            </div>
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {validationErrors.map((err, idx) => (
                <div key={`${err.targetId}_${idx}`} className={`p-3.5 rounded-xl border space-y-2.5 ${cardBg}`}>
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="text-xs font-black text-rose-800 dark:text-rose-300">
                        {err.fieldLabelMl}
                      </div>
                      <div className="text-xs text-rose-700 dark:text-rose-400 font-semibold leading-relaxed">
                        കാരണം: {err.messageMl}
                      </div>
                    </div>
                  </div>

                  <div className="pl-6 pt-2 border-t border-rose-200/60 dark:border-rose-900/50 space-y-2">
                    <div className="flex items-start gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                      <Wrench className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">പരിഹാരം: </span>
                        <span>{err.resolutionMl}</span>
                      </div>
                    </div>
                    {(onFixValidationError || onNavigateToSettings) && (
                      <button
                        type="button"
                        onClick={() => handleFixError(err)}
                        className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        <span>തിരുത്താൻ ഇവിടെ ക്ലിക്ക് ചെയ്യുക</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Content: Server or Network Error */}
        {!hasValidationErrors && serverError && (
          <div className={`p-4 rounded-xl border space-y-2.5 ${cardBg}`}>
            <div className="text-xs font-black text-rose-800 dark:text-rose-300">
              പിശക് വിവരണം:
            </div>
            <div className="text-xs font-semibold bg-white dark:bg-slate-900 p-3 rounded-lg border border-rose-200 dark:border-slate-800 text-rose-700 dark:text-rose-300 break-words leading-relaxed">
              {serverError}
            </div>
            <div className="pt-1 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <p className="font-bold">പരിഹാര നിർദ്ദേശങ്ങൾ:</p>
              <ul className="list-disc pl-4 space-y-1 text-[11px] leading-relaxed">
                {getServerErrorHints(serverError).map((hint, i) => (
                  <li key={i}>{hint}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          {hasValidationErrors && firstError && (onFixValidationError || onNavigateToSettings) && (
            <button
              type="button"
              onClick={() => handleFixError(firstError)}
              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>ആദ്യ പിശക് തിരുത്താൻ പോവുക</span>
            </button>
          )}

          {!hasValidationErrors && serverError && (serverError.includes("401") || serverError.includes("സെഷൻ") || serverError.includes("ലോഗിൻ") || serverError.includes("Unauthorized")) && (
            <button
              type="button"
              onClick={() => {
                onClose();
                window.dispatchEvent(new CustomEvent("madrasa-open-auth-modal"));
              }}
              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
            >
              <span>ഇപ്പോൾ Login ചെയ്യുക</span>
            </button>
          )}

          {!hasValidationErrors && onRetry && (!serverError || !serverError.includes("401")) && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRetry();
              }}
              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>വീണ്ടും ശ്രമിക്കുക</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 transition cursor-pointer"
          >
            മനസ്സിലായി
          </button>
        </div>
      </div>
    </div>
  );
}


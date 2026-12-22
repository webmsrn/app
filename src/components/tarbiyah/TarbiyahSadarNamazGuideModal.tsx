import React, { useState } from "react";
import { X, BookOpen, Smartphone, Sparkles } from "lucide-react";
import { TarbiyahNamazMode } from "../../types";

interface TarbiyahSadarNamazGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang?: "ml" | "en";
}

export const TarbiyahSadarNamazGuideModal: React.FC<TarbiyahSadarNamazGuideModalProps> = ({
  isOpen,
  onClose,
  lang = "ml",
}) => {
  const [previewMode, setPreviewMode] = useState<TarbiyahNamazMode>("five_waqt_rawatib");

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-4xl w-full text-slate-900 dark:text-slate-100 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Sticky Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 p-4 sm:px-6 sm:py-4">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="p-2 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 rounded-xl shrink-0">
              <BookOpen className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-black leading-snug">
                {lang === "ml"
                  ? "സദർ ഗൈഡ്: നിസ്കാര മോഡുകൾ & പ്രിവ്യൂ"
                  : "Sadar Guide & Live Preview: Namaz Modes"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === "ml"
                  ? "ഓരോ മോഡും രക്ഷിതാക്കളുടെ ഫോണിൽ എങ്ങനെ കാണപ്പെടുന്നു എന്ന് മനസ്സിലാക്കി തിരഞ്ഞെടുക്കുക."
                  : "Understand how each mode appears on parents' phones before configuring."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="അടയ്ക്കുക"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-xl cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: 3 Mode Explanations */}
            <div className="lg:col-span-7 space-y-3.5">
              <h3 className="text-xs sm:text-sm font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{lang === "ml" ? "3 നിസ്കാര രീതികളുടെ വിശദീകരണം" : "3 Prayer Tracking Modes Explained"}</span>
              </h3>

              {[
                {
                  id: "simple" as const,
                  title: "1. ലളിതമായ രീതി (Simple Mode)",
                  desc: "കുട്ടി അന്നേദിവസം നിസ്കരിച്ചോ ഇല്ലയോ എന്ന് മാത്രം രക്ഷിതാക്കൾക്ക് ഒറ്റ ക്ലിക്കിൽ രേഖപ്പെടുത്താം. തിരക്കുള്ള മദ്റസകൾക്കും പ്രൈമറി ക്ലാസുകൾക്കും ഏറ്റവും അനുയോജ്യമാണ്.",
                },
                {
                  id: "five_waqt" as const,
                  title: "2. 5 വക്ത് ഫർദ് നിസ്കാരം (5-Waqt Fard)",
                  desc: "സുബ്ഹ്, ളുഹർ, അസർ, മഗ്രിബ്, ഇശാ എന്നീ 5 ഫർദ് നിസ്കാരങ്ങളും ജമാഅത്തായിട്ടാണോ, സമയത്ത് (അദാഅ്) ആണോ, അതോ ഖളാഅ് വീട്ടിയിട്ടാണോ എന്ന് രക്ഷിതാക്കൾക്ക് ഓരോ വക്തിലേക്കും പ്രത്യേകം തിരഞ്ഞെടുക്കാം.",
                },
                {
                  id: "five_waqt_rawatib" as const,
                  title: "3. 5 വക്ത് ഫർദ് + റവാത്തിബ് സുന്നത്തുകൾ",
                  desc: "ഫർദ് നിസ്കാരങ്ങൾക്ക് പുറമെ സുന്നത്ത് നിസ്കാരവും (ലളിതമായി നിസ്കരിച്ചു/ഇല്ല എന്നോ, ആവശ്യമെങ്കിൽ മുമ്പ്/ശേഷം വെവ്വേറെയോ) ദിക്ർ & ദുആ പോലുള്ള അധിക ഇനങ്ങളും രക്ഷിതാക്കൾക്ക് ട്രാക്ക് ചെയ്യാം.",
                },
              ].map((m) => (
                <div
                  key={m.id}
                  className={`p-3.5 sm:p-4 rounded-2xl border transition space-y-2 ${
                    previewMode === m.id
                      ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20"
                      : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="font-bold text-sm text-emerald-800 dark:text-emerald-300 leading-snug">
                      {m.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewMode(m.id)}
                      className={`min-h-[44px] sm:min-h-[38px] px-3.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0 transition ${
                        previewMode === m.id
                          ? "bg-emerald-700 text-white"
                          : "bg-emerald-600 text-white hover:bg-emerald-500"
                      }`}
                    >
                      {previewMode === m.id ? "പ്രദർശിപ്പിക്കുന്നു" : "പ്രിവ്യൂ കാണുക"}
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {m.desc}
                  </p>
                </div>
              ))}
            </div>

            {/* Right Column: Live Parent Phone Preview Card */}
            <div className="lg:col-span-5">
              <div className="bg-slate-900 text-slate-100 rounded-2xl p-4 sm:p-5 shadow-xl border border-slate-800 space-y-4">
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-emerald-400">
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === "ml" ? "രക്ഷിതാവിന്റെ ഫോൺ പ്രിവ്യൂ" : "Parent Phone Preview"}</span>
                </div>

                <div className="text-center pb-2.5 border-b border-slate-800">
                  <h4 className="font-bold text-sm text-emerald-300">അബ്ദുല്ല (ക്ലാസ് 5-A)</h4>
                  <p className="text-[11px] text-slate-400">തർബിയ്യത്ത് നിസ്കാര ഡയറി</p>
                </div>

                {previewMode === "simple" && (
                  <div className="space-y-3 py-3 text-center">
                    <p className="text-xs text-slate-300 font-bold">
                      ഇന്നത്തെ 5 വക്ത് നിസ്കാരങ്ങൾ പൂർത്തിയാക്കിയോ?
                    </p>
                    <div className="flex justify-center gap-2.5">
                      <span className="min-h-[40px] px-4 inline-flex items-center bg-emerald-600 text-white font-bold rounded-xl text-xs">
                        നിസ്കരിച്ചു
                      </span>
                      <span className="min-h-[40px] px-4 inline-flex items-center bg-slate-800 text-slate-300 font-bold rounded-xl text-xs">
                        ഇല്ല
                      </span>
                    </div>
                  </div>
                )}

                {previewMode === "five_waqt" && (
                  <div className="space-y-2 py-1 text-xs">
                    {["സുബ്ഹ്", "ളുഹർ", "അസർ", "മഗ്രിബ്", "ഇശാ"].map((w, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-2 bg-slate-800/80 p-2.5 rounded-xl"
                      >
                        <span className="font-bold">{w}</span>
                        <span className="text-[11px] text-emerald-300 font-bold">ജമാഅത്ത്</span>
                      </div>
                    ))}
                  </div>
                )}

                {previewMode === "five_waqt_rawatib" && (
                  <div className="space-y-2 py-1 text-xs">
                    {["സുബ്ഹ്", "ളുഹർ", "അസർ", "മഗ്രിബ്", "ഇശാ"].map((name, i) => (
                      <div key={i} className="bg-slate-800/80 p-2.5 rounded-xl space-y-1">
                        <div className="flex justify-between items-center font-bold">
                          <span>{name} ഫർദ്</span>
                          <span className="text-[11px] text-emerald-300 font-bold">ജമാഅത്ത്</span>
                        </div>
                        <div className="text-[11px] text-slate-300 flex items-center justify-between">
                          <span>സുന്നത്ത്: നിസ്കരിച്ചു / ഇല്ല</span>
                          <span className="text-emerald-400 font-bold">നിസ്കരിച്ചു</span>
                        </div>
                        <div className="text-[11px] text-slate-300 flex items-center justify-between">
                          <span>ദിക്ർ & ദുആ</span>
                          <span className="text-emerald-400 font-bold">+1 pt</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2.5 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 tabular-nums">
                  <span>ലഭിച്ച പോയിന്റുകൾ:</span>
                  <span className="font-black text-emerald-400">10 / 10 pt</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 flex justify-end p-4 sm:px-6 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px] px-6 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs sm:text-sm cursor-pointer"
          >
            മനസ്സിലായി
          </button>
        </div>
      </div>
    </div>
  );
};

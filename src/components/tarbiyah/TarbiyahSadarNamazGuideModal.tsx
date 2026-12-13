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
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-4xl w-full p-6 space-y-6 text-slate-900 dark:text-slate-100 max-h-[92vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <span className="p-2.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 rounded-2xl">
              <BookOpen className="w-6 h-6" />
            </span>
            <div>
              <h2 className="text-xl font-black font-display">
                {lang === "ml" ? "സദർ ഗൈഡ്: നിസ്കാര ട്രാക്കിംഗ് മോഡുകൾ & ലൈവ് പ്രിവ്യൂ" : "Sadar Guide & Live Preview: Namaz Modes"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === "ml"
                  ? "ഓരോ മോഡും രക്ഷിതാക്കളുടെ ഫോണിൽ എങ്ങനെ കാണപ്പെടുന്നു എന്ന് മനസ്സിലാക്കി തിരഞ്ഞെടുക്കുക."
                  : "Understand how each mode appears on parents' phones before configuring."}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Grid layout: Explanations left, Interactive Parent Preview right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Column: 3 Mode Explanations (Malayalam) */}
          <div className="lg:col-span-7 space-y-4">
            <h3 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              {lang === "ml" ? "3 നിസ്കാര രീതികളുടെ വിശദീകരണം" : "3 Prayer Tracking Modes Explained"}
            </h3>

            {/* Mode 1 */}
            <div className={`p-4 rounded-2xl border transition ${previewMode === "simple" ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20" : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50"}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-sm text-emerald-800 dark:text-emerald-300">
                  1. ലളിതമായ രീതി (Simple Mode)
                </span>
                <button
                  onClick={() => setPreviewMode("simple")}
                  className="px-3 py-1 bg-emerald-600 text-white text-xs font-bold rounded-xl cursor-pointer hover:bg-emerald-500"
                >
                  {previewMode === "simple" ? "പ്രദർശിപ്പിക്കുന്നു" : "പ്രിവ്യൂ ചെയ്യുക"}
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                കുട്ടി അന്നേദിവസം നിസ്കരിച്ചോ ഇല്ലയോ എന്ന് മാത്രം രക്ഷിതാക്കൾക്ക് ഒറ്റ ക്ലിക്കിൽ രേഖപ്പെടുത്താം. തിരക്കുള്ള മദ്റസകൾക്കും പ്രൈമറി ക്ലാസുകൾക്കും ഏറ്റവും അനുയോജ്യമാണ്.
              </p>
            </div>

            {/* Mode 2 */}
            <div className={`p-4 rounded-2xl border transition ${previewMode === "five_waqt" ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20" : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50"}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-sm text-emerald-800 dark:text-emerald-300">
                  2. 5 വക്ത് ഫർദ് നിസ്കാരം (5-Waqt Fard)
                </span>
                <button
                  onClick={() => setPreviewMode("five_waqt")}
                  className="px-3 py-1 bg-emerald-600 text-white text-xs font-bold rounded-xl cursor-pointer hover:bg-emerald-500"
                >
                  {previewMode === "five_waqt" ? "പ്രദർശിപ്പിക്കുന്നു" : "പ്രിവ്യൂ ചെയ്യുക"}
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                സുബ്ഹ്, ളുഹർ, അസർ, മഗ്രിബ്, ഇശാ എന്നീ 5 ഫർദ് നിസ്കാരങ്ങളും ജമാഅത്തായിട്ടാണോ, സമയത്ത് (അദാഅ്) ആണോ, അതോ ഖളാഅ് വീട്ടിയിട്ടാണോ എന്ന് രക്ഷിതാക്കൾക്ക് ഓരോ വക്തിലേക്കും പ്രത്യേകം തിരഞ്ഞെടുക്കാം.
              </p>
            </div>

            {/* Mode 3 */}
            <div className={`p-4 rounded-2xl border transition ${previewMode === "five_waqt_rawatib" ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20" : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50"}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-sm text-emerald-800 dark:text-emerald-300">
                  3. 5 വക്ത് ഫർദ് + റവാത്തിബ് സുന്നത്തുകൾ (Muakkadah Rawatib)
                </span>
                <button
                  onClick={() => setPreviewMode("five_waqt_rawatib")}
                  className="px-3 py-1 bg-emerald-600 text-white text-xs font-bold rounded-xl cursor-pointer hover:bg-emerald-500"
                >
                  {previewMode === "five_waqt_rawatib" ? "പ്രദർശിപ്പിക്കുന്നു" : "പ്രിവ്യൂ ചെയ്യുക"}
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                ഫർദ് നിസ്കാരങ്ങൾക്ക് പുറമെ സുന്നത്ത് നിസ്കാരവും (ലളിതമായി നിസ്കരിച്ചു/ഇല്ല എന്നോ, ആവശ്യമെങ്കിൽ മുമ്പ്/ശേഷം വെവ്വേറെയോ) ദിക്ർ & ദുആ പോലുള്ള അധിക ഇനങ്ങളും രക്ഷിതാക്കൾക്ക് ട്രാക്ക് ചെയ്യാം.
              </p>
            </div>
          </div>

          {/* Right Column: Live Parent Phone Preview Card */}
          <div className="lg:col-span-5">
            <div className="bg-slate-900 text-slate-100 rounded-3xl p-5 shadow-xl border border-slate-800 space-y-4 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-emerald-600/30 text-emerald-400 px-3 py-1 rounded-bl-2xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                <Smartphone className="w-3 h-3" />
                {lang === "ml" ? "രക്ഷിതാവിന്റെ ഫോൺ പ്രിവ്യൂ" : "Parent Phone Preview"}
              </div>

              <div className="text-center pb-2 border-b border-slate-800">
                <h4 className="font-bold text-sm text-emerald-300">അബ്ദുല്ല (ക്ലാസ് 5-A)</h4>
                <p className="text-[11px] text-slate-400">തർബിയ്യത്ത് നിസ്കാര ഡയറി</p>
              </div>

              {/* Mode 1 Preview */}
              {previewMode === "simple" && (
                <div className="space-y-3 py-4 text-center">
                  <p className="text-xs text-slate-300 font-bold">ഇന്നത്തെ 5 വക്ത് നിസ്കാരങ്ങൾ പൂർത്തിയാക്കിയോ?</p>
                  <div className="flex justify-center gap-3">
                    <button className="px-5 py-2.5 bg-emerald-600 text-white font-bold rounded-2xl text-xs">
                      നിസ്കരിച്ചു ✓
                    </button>
                    <button className="px-5 py-2.5 bg-slate-800 text-slate-300 font-bold rounded-2xl text-xs">
                      ഇല്ല
                    </button>
                  </div>
                </div>
              )}

              {/* Mode 2 Preview */}
              {previewMode === "five_waqt" && (
                <div className="space-y-2.5 py-2 text-xs">
                  {["സുബ്ഹ്", "ളുഹർ", "അസർ", "മഗ്രിബ്", "ഇശാ"].map((w, i) => (
                    <div key={i} className="flex items-center justify-between bg-slate-800/80 p-2.5 rounded-xl">
                      <span className="font-bold">{w}</span>
                      <span className="text-[10px] bg-emerald-600/30 text-emerald-300 px-2 py-0.5 rounded-lg font-bold">ജമാഅത്ത് (Jamath)</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Mode 3 Preview */}
              {previewMode === "five_waqt_rawatib" && (
                <div className="space-y-2 py-1 text-xs max-h-[260px] overflow-y-auto pr-1">
                  {[
                    { name: "സുബ്ഹ്", rawatib: "സുന്നത്ത്: നിസ്കരിച്ചു / ഇല്ല", extra: "ദിക്ർ & ദുആ" },
                    { name: "ളുഹർ", rawatib: "സുന്നത്ത്: നിസ്കരിച്ചു / ഇല്ല", extra: "ദിക്ർ & ദുആ" },
                    { name: "അസർ", rawatib: "സുന്നത്ത്: നിസ്കരിച്ചു / ഇല്ല", extra: "ദിക്ർ & ദുആ" },
                    { name: "മഗ്രിബ്", rawatib: "സുന്നത്ത്: നിസ്കരിച്ചു / ഇല്ല", extra: "ദിക്ർ & ദുആ" },
                    { name: "ഇശാ", rawatib: "സുന്നത്ത്: നിസ്കരിച്ചു / ഇല്ല", extra: "ദിക്ർ & ദുആ" },
                  ].map((w, i) => (
                    <div key={i} className="bg-slate-800/80 p-2 rounded-xl space-y-1">
                      <div className="flex justify-between items-center font-bold">
                        <span>{w.name} ഫർദ്</span>
                        <span className="text-[10px] bg-emerald-500 text-slate-950 px-2 py-0.5 rounded font-black">ജമാഅത്ത്</span>
                      </div>
                      <div className="text-[10px] text-emerald-300 flex items-center justify-between">
                        <span>{w.rawatib}</span>
                        <span className="text-emerald-400 font-bold">✓ നിസ്കരിച്ചു</span>
                      </div>
                      <div className="text-[10px] text-slate-300 flex items-center justify-between">
                        <span>{w.extra}</span>
                        <span className="text-emerald-400 font-bold">✓ +1pt</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                <span>ലഭിച്ച പോയിന്റുകൾ:</span>
                <span className="font-black text-emerald-400">10 / 10 ⭐️</span>
              </div>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={onClose}
            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs cursor-pointer shadow-lg"
          >
            മനസ്സിലായി (Done)
          </button>
        </div>

      </div>
    </div>
  );
};

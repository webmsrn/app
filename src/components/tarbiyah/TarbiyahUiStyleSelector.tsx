import React, { useState } from "react";
import { Award, CheckCircle2, LayoutList, Sparkles, Star, Volume2 } from "lucide-react";
import { TarbiyahUiStyle } from "../../types";
import { playTarbiyahPointSound, triggerTarbiyahHaptic } from "../../utils/tarbiyahGamifiedFeedback";

interface TarbiyahUiStyleSelectorProps {
  value: TarbiyahUiStyle;
  onChange: (next: TarbiyahUiStyle) => void;
  themeDark?: boolean;
}

export const TarbiyahUiStyleSelector: React.FC<TarbiyahUiStyleSelectorProps> = ({
  value,
  onChange,
  themeDark = false,
}) => {
  const [previewCollected, setPreviewCollected] = useState(false);

  const cardBase = (selected: boolean, accent: "emerald" | "amber") => {
    if (selected) {
      return accent === "amber"
        ? themeDark
          ? "bg-amber-950/35 border-amber-500 text-white ring-2 ring-amber-500/20"
          : "bg-amber-50/70 border-amber-500 text-slate-900 ring-2 ring-amber-500/15"
        : themeDark
          ? "bg-emerald-950/35 border-emerald-500 text-white ring-2 ring-emerald-500/20"
          : "bg-emerald-50/70 border-emerald-600 text-slate-900 ring-2 ring-emerald-600/15";
    }
    return themeDark
      ? "bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-700"
      : "bg-white border-slate-200 text-slate-800 hover:border-slate-300";
  };

  const handlePreviewTap = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const next = !previewCollected;
    setPreviewCollected(next);
    if (next) {
      playTarbiyahPointSound(2, { forcePlay: true });
      triggerTarbiyahHaptic("collect", true);
    } else {
      playTarbiyahPointSound(0, { forcePlay: true });
      triggerTarbiyahHaptic("tap", true);
    }
  };

  return (
    <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-extrabold flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>രക്ഷിതാവിന്റെ പോർട്ടൽ ഡിസൈൻ സ്റ്റൈൽ</span>
        </label>
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          ഡിഫോൾട്ട്: ക്ലാസിക് · ആവശ്യമെങ്കിൽ ഗെയിമിംഗ് ആക്കാം
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {/* Option 1: Classic (Default) */}
        <button
          type="button"
          onClick={() => onChange("classic")}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between gap-2.5 ${cardBase(
            value !== "gamified",
            "emerald"
          )}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  value !== "gamified"
                    ? "bg-emerald-600 text-white"
                    : themeDark
                      ? "bg-slate-900 text-slate-400"
                      : "bg-slate-100 text-slate-500"
                }`}
              >
                <LayoutList className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black truncate">ക്ലാസിക് സ്റ്റൈൽ</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  നിലവിലെ ശാന്തവും ലളിതവുമായ രൂപം
                </div>
              </div>
            </div>
            {value !== "gamified" && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
          </div>

          <div
            className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-2 ${
              themeDark
                ? "bg-slate-900/90 border-slate-800 text-slate-300"
                : "bg-slate-50 border-slate-200 text-slate-700"
            }`}
          >
            <span>ജമാഅത്ത് (2pt)</span>
            <span className="font-mono text-[10px] text-slate-500">ഡിഫോൾട്ട്</span>
          </div>
        </button>

        {/* Option 2: Gamified & Competitive */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onChange("gamified")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onChange("gamified");
            }
          }}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between gap-2.5 ${cardBase(
            value === "gamified",
            "amber"
          )}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  value === "gamified"
                    ? "bg-amber-500 text-white"
                    : themeDark
                      ? "bg-slate-900 text-amber-400"
                      : "bg-amber-100 text-amber-700"
                }`}
              >
                <Award className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black truncate">ഗെയിമിംഗ് & മത്സര സ്റ്റൈൽ</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  ഫ്ലോട്ടിംഗ് സ്കോർ, പറക്കുന്ന പോയിന്റ്, ശബ്ദം, കോൺഫെറ്റി
                </div>
              </div>
            </div>
            {value === "gamified" && <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePreviewTap}
              className={`flex-1 min-h-[38px] px-2.5 rounded-xl border text-xs font-extrabold flex items-center justify-between gap-2 transition active:scale-[0.97] cursor-pointer ${
                previewCollected
                  ? "bg-emerald-600 text-white border-emerald-500 shadow-xs"
                  : themeDark
                    ? "bg-slate-900 text-slate-200 border-slate-700 hover:border-amber-500/70"
                    : "bg-white text-slate-800 border-amber-200 hover:border-amber-400"
              }`}
              title="ശബ്ദവും പോയിന്റ് ബാഡ്ജും പരീക്ഷിച്ചു നോക്കുക"
            >
              <span className="truncate flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span>{previewCollected ? "ലഭിച്ചു! (ടാപ്പ്)" : "ടാപ്പ് ചെയ്ത് കേൾക്കൂ"}</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-mono text-[11px] font-black tabular-nums shrink-0 ${
                  previewCollected
                    ? "bg-amber-400 text-slate-950"
                    : themeDark
                      ? "bg-amber-950/70 text-amber-300 border border-amber-700/60"
                      : "bg-amber-100 text-amber-800 border border-amber-300"
                }`}
              >
                <Star className="w-3 h-3 fill-current" />
                <span>+2</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
